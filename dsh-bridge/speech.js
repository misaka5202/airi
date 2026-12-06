/**
 * OpenAI-compatible speech surface in front of a local GPT-SoVITS server.
 *
 * AIRI speaks the OpenAI `/audio/speech` protocol, while GPT-SoVITS exposes
 * `POST /tts` with its own field names. This module translates one into the
 * other and keeps the model loading state of each voice.
 */

import { detectLang } from './voices.js'

/** Field names GPT-SoVITS accepts for the segmentation strategy. */
const SPLIT_METHOD = 'cut5'

/** Voices whose weights this process already loaded, by voice id. */
const loadedWeights = new Set()

/** One synthesis at a time: a 6 GB card cannot run two reliably. */
let queue = Promise.resolve()

/** Serialise work so a second request cannot start while one is loading. */
function serial(task) {
  const next = queue.then(task, task)
  queue = next.catch(() => {})
  return next
}

/** Read a whole request body as text. */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      }
      catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
    // A client that disconnects mid-body never fires `end`. Without this the
    // promise stays pending and wedges the one-at-a-time synthesis queue.
    req.on('close', () => {
      if (!req.complete)
        reject(Object.assign(new Error('client closed the request'), { status: 499 }))
    })
  })
}

/** Ask GPT-SoVITS to load the weights a local voice entry names. */
async function ensureWeights(baseUrl, voice, fetchImpl) {
  if (!voice || loadedWeights.has(voice.id))
    return
  if (voice.gptWeightsPath) {
    const url = `${baseUrl}/set_gpt_weights?weights_path=${encodeURIComponent(voice.gptWeightsPath)}`
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(120000) })
    if (!response.ok)
      throw new Error(`set_gpt_weights failed: HTTP ${response.status}`)
  }
  if (voice.sovitsWeightsPath) {
    const url = `${baseUrl}/set_sovits_weights?weights_path=${encodeURIComponent(voice.sovitsWeightsPath)}`
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(120000) })
    if (!response.ok)
      throw new Error(`set_sovits_weights failed: HTTP ${response.status}`)
  }
  loadedWeights.add(voice.id)
}

/** Send one synthesis request and return the wav bytes. */
async function requestSpeech(baseUrl, body, { timeoutMs, fetchImpl }) {
  const response = await fetchImpl(`${baseUrl}/tts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const payload = Buffer.from(await response.arrayBuffer())
  if (!response.ok)
    return { ok: false, status: response.status, text: payload.toString('utf8').slice(0, 400), body: payload }
  return { ok: true, body: payload, contentType: response.headers.get('content-type') ?? 'audio/wav' }
}

/**
 * Create the two speech routes.
 * @param options - Config, catalogue and an optional fetch override.
 */
export function createSpeech({ config, catalog, fetchImpl = fetch }) {
  const backend = () => {
    const tts = config.tts ?? {}
    const baseUrl = String(tts.baseUrl ?? '').replace(/\/+$/u, '')
    return { ...tts, baseUrl, enabled: tts.backend !== 'off' && baseUrl !== '' }
  }

  /** Report whether the backend answers, for the panel overview. */
  async function health() {
    const { enabled, baseUrl } = backend()
    if (!enabled)
      return { enabled: false, reachable: false, baseUrl, voice: catalog.current()?.id ?? null }
    try {
      const response = await fetchImpl(`${baseUrl}/`, { signal: AbortSignal.timeout(3000) })
      return { enabled: true, reachable: response.ok || response.status < 500, baseUrl, status: response.status, voice: catalog.current()?.id ?? null }
    }
    catch (error) {
      return { enabled: true, reachable: false, baseUrl, error: error?.message ?? String(error), voice: catalog.current()?.id ?? null }
    }
  }

  /** Synthesize one text through the configured backend, returning wav bytes. */
  async function synthesize({ input, voice, textLang, promptLang }) {
    const { enabled, baseUrl, timeoutMs = 60000 } = backend()
    if (!enabled)
      throw Object.assign(new Error('tts backend disabled'), { status: 503 })
    const resolved = await catalog.resolve(voice)
    if (!resolved)
      throw Object.assign(new Error('voice not found'), { status: 400 })
    if (!resolved.refAudioPath)
      throw Object.assign(new Error('voice needs a reference audio file; download the model and set its paths in the panel'), { status: 400 })

    await ensureWeights(baseUrl, resolved, fetchImpl)

    const body = {
      text: String(input ?? ''),
      text_lang: textLang === 'auto' ? 'auto' : (textLang ?? 'auto'),
      ref_audio_path: resolved.refAudioPath,
      prompt_text: resolved.promptText ?? '',
      prompt_lang: promptLang === 'auto' ? (resolved.promptLang ?? 'auto') : (promptLang ?? 'auto'),
      text_split_method: SPLIT_METHOD,
      batch_size: 1,
      media_type: 'wav',
      streaming_mode: false,
      speed_factor: 1,
    }

    let result = await requestSpeech(baseUrl, body, { timeoutMs, fetchImpl })
    // Older backends reject `auto`, and a per-sentence guess keeps mixed text working.
    if (!result.ok && /text_lang|prompt_lang|auto/iu.test(result.text)) {
      const retry = {
        ...body,
        text_lang: detectLang(body.text),
        prompt_lang: resolved.promptLang && resolved.promptLang !== 'auto' ? resolved.promptLang : detectLang(resolved.promptText ?? body.text),
      }
      console.warn(`[airi-bridge] backend rejected text_lang=auto, retrying with ${retry.text_lang}`)
      result = await requestSpeech(baseUrl, retry, { timeoutMs, fetchImpl })
    }
    if (!result.ok)
      throw Object.assign(new Error(`backend answered HTTP ${result.status}: ${result.text}`), { status: 502 })
    return { body: result.body, contentType: result.contentType, voice: resolved }
  }

  return {
    health,
    /** Handler for `POST /v1/audio/speech`. */
    handler(req, res) {
      if (req.method !== 'POST') {
        res.writeHead(405, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ error: 'method-not-allowed' }))
      }
      serial(async () => {
        let body
        try {
          body = await readBody(req)
        }
        catch {
          res.writeHead(400, { 'content-type': 'application/json' })
          return res.end(JSON.stringify({ error: 'invalid-json' }))
        }
        const input = String(body?.input ?? body?.text ?? '').trim()
        if (input === '') {
          res.writeHead(400, { 'content-type': 'application/json' })
          return res.end(JSON.stringify({ error: 'empty input' }))
        }
        try {
          const result = await synthesize({ input, voice: body?.voice, textLang: body?.text_lang, promptLang: body?.prompt_lang })
          res.writeHead(200, {
            'content-type': result.contentType,
            'content-length': String(result.body.byteLength),
            'cache-control': 'no-store',
          })
          res.end(result.body)
        }
        catch (error) {
          console.warn(`[airi-bridge] speech failed: ${error?.message ?? error}`)
          res.writeHead(error?.status ?? 502, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: error?.message ?? String(error), backend: backend().baseUrl }))
        }
      })
    },
  }
}
