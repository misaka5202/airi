/**
 * OpenAI-compatible speech surface in front of a local GPT-SoVITS server.
 *
 * AIRI speaks the OpenAI `/audio/speech` protocol, while GPT-SoVITS exposes
 * `POST /tts` with its own field names. This module translates one into the
 * other and keeps the model loading state of each voice.
 */

import { splitMixedText } from './segments.js'
import { detectLang, resolveTextLang } from './voices.js'

/** Field names GPT-SoVITS accepts for the segmentation strategy. */
const SPLIT_METHOD = 'cut5'

/** Voices whose weights this process already loaded, by voice id. */
const loadedWeights = new Set()

/** How many syntheses may run at once. Two slots add GPU contention on this card. */
const CONCURRENCY = 1

/** Phrase the boot warm-up speaks so the first real sentence is not the cold one. */
const WARM_PHRASE = '你好。'

/**
 * How recently a real sentence must have been spoken for a warm-up to skip.
 *
 * The card answers a short sentence in about 1.3-2.9 s while it stays busy, and
 * 9.3 s for the first one after roughly half an hour of silence. A keep-warm beat
 * that fires right after the pet already spoke buys nothing and takes a synthesis
 * slot, so a recent real sentence counts as the warm-up.
 *
 * Removal condition: when the backend keeps its caches warm on its own.
 */
const WARM_SKIP_MS = Number(process.env.AIRI_BRIDGE_WARM_SKIP_MS ?? '') || 120000

/** Longest a single synthesis may hold the slot. The test suite shortens it. */
const TASK_TIMEOUT_MS = Number(process.env.AIRI_BRIDGE_SPEECH_SLOT_MS ?? '') || 60000

/** Recent syntheses with their latency, newest last. */
const speechStats = []

/** Keep the latency ring bounded; the panel reads the tail, not the history. */
function trimSpeechStats() {
  if (speechStats.length > 40)
    speechStats.splice(0, speechStats.length - 40)
}

/** One synthesis at a time: a 6 GB card cannot run two reliably. */
let running = 0
const waiting = []

/**
 * Start a task once a slot is free.
 *
 * Two slots let AIRI synthesize the next sentence while the previous one is
 * still being written, which removes most of the silence between sentences.
 * Loading weights is guarded separately, so slots never race on them.
 */
function serial(task) {
  const start = () => {
    running += 1
    const done = () => {
      running -= 1
      const next = waiting.shift()
      if (next)
        next()
    }
    // A request whose client vanished must not hold the only slot forever. The
    // timer is cleared when the task settles, because a leftover timer rejects a
    // guard promise nobody listens to, and the host treats that unhandled
    // rejection as a fatal load failure.
    let timer
    const guard = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error('speech slot timed out'), { status: 504 })), TASK_TIMEOUT_MS)
      timer.unref?.()
    })
    guard.catch(() => {})
    const work = Promise.resolve().then(task)
    return Promise.race([work, guard]).finally(() => clearTimeout(timer))
      .then((value) => {
        done()
        return value
      }, (error) => {
        done()
        throw error
      })
  }
  if (running < CONCURRENCY)
    return start()
  return new Promise((resolve, reject) => {
    waiting.push(() => start().then(resolve, reject))
  })
}

/** Whether a synthesis holds the slot or waits for it. Keep-warm beats skip then. */
function speechBusy() {
  return running > 0 || waiting.length > 0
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
 * Where the samples start inside a RIFF wav, or -1 while the header is still incomplete.
 *
 * A non-RIFF payload answers 0, because some backends stream raw samples straight away.
 */
function dataOffset(bytes) {
  if (bytes.length < 12)
    return -1
  if (bytes.toString('latin1', 0, 4) !== 'RIFF')
    return 0
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const id = bytes.toString('latin1', offset, offset + 4)
    const size = bytes.readUInt32LE(offset + 4)
    if (id === 'data')
      return offset + 8
    offset += 8 + size + (size % 2)
  }
  return -1
}

/** Split one wav into its samples and the format a re-assembled file needs. */
function pcmOfWav(bytes) {
  let sampleRate = 32000
  let channels = 1
  let bits = 16
  if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF') {
    let offset = 12
    while (offset + 8 <= bytes.length) {
      const id = bytes.toString('latin1', offset, offset + 4)
      const size = bytes.readUInt32LE(offset + 4)
      if (id === 'fmt ' && offset + 24 <= bytes.length) {
        channels = bytes.readUInt16LE(offset + 10)
        sampleRate = bytes.readUInt32LE(offset + 12)
        bits = bytes.readUInt16LE(offset + 22)
        break
      }
      offset += 8 + size + (size % 2)
    }
  }
  const start = Math.max(dataOffset(bytes), 0)
  return { pcm: bytes.subarray(start), sampleRate, channels, bits }
}

/** Wrap concatenated samples in one RIFF header. */
function wavFromPcm(parts, { sampleRate, channels, bits }) {
  const pcm = Buffer.concat(parts)
  const blockAlign = (channels * bits) / 8
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'latin1')
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8, 'latin1')
  header.write('fmt ', 12, 'latin1')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * blockAlign, 28)
  header.writeUInt16LE(blockAlign, 32)
  header.writeUInt16LE(bits, 34)
  header.write('data', 36, 'latin1')
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

/**
 * Runs that need their own frontend, or an empty list to keep the single-request path.
 *
 * Only a Japanese run triggers the split. English inside a Chinese sentence already reads correctly
 * through the Chinese frontend, so splitting there would add a seam for nothing.
 */
function mixedRuns(text, textLang) {
  // `auto` is not a language. Reading the whole text here would answer `ja` for a Chinese
  // sentence that quotes one Japanese word, which merges every run back into one.
  const fallback = textLang === 'ja' ? 'ja' : 'zh'
  const runs = splitMixedText(text, fallback)
  if (runs.length < 2 || !runs.some(run => run.lang === 'ja'))
    return []
  return runs
}

/** Build the GPT-SoVITS body for one run. */
function runBody({ run, resolved, promptLang, streaming }) {
  return {
    text: run.text,
    text_lang: run.lang,
    ref_audio_path: resolved.refAudioPath,
    prompt_text: resolved.promptText ?? '',
    prompt_lang: resolveTextLang(promptLang === 'auto' ? resolved.promptLang : promptLang, resolved.promptText || run.text),
    text_split_method: SPLIT_METHOD,
    batch_size: 1,
    media_type: 'wav',
    streaming_mode: streaming ? 1 : false,
    speed_factor: 1,
  }
}

/** Synthesize every run and return one wav, so a caller that does not stream still hears both. */
async function synthesizeRuns({ runs, resolved, baseUrl, timeoutMs, promptLang, fetchImpl }) {
  const parts = []
  let format = { sampleRate: 32000, channels: 1, bits: 16 }
  for (const run of runs) {
    const body = runBody({ run, resolved, promptLang, streaming: false })
    const result = await requestSpeech(baseUrl, body, { timeoutMs, fetchImpl })
    if (!result.ok)
      throw Object.assign(new Error(`backend answered HTTP ${result.status}: ${result.text}`), { status: 502 })
    const pcm = pcmOfWav(result.body)
    format = { sampleRate: pcm.sampleRate, channels: pcm.channels, bits: pcm.bits }
    parts.push(pcm.pcm)
  }
  return { body: wavFromPcm(parts, format), contentType: 'audio/wav', voice: resolved }
}

/**
 * Stream every run back to back as one wav.
 *
 * Only the first response carries a header, and the samples that follow are appended as they arrive,
 * so playback starts on the first run instead of after the whole sentence is synthesised.
 */
async function* mixedSpeechChunks({ runs, resolved, baseUrl, timeoutMs, promptLang, fetchImpl }) {
  for (const [index, run] of runs.entries()) {
    const body = runBody({ run, resolved, promptLang, streaming: true })
    const response = await fetchImpl(`${baseUrl}/tts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw Object.assign(new Error(`backend answered HTTP ${response.status}: ${detail.slice(0, 300)}`), { status: 502 })
    }

    const reader = response.body.getReader()
    /** Bytes held back while the header of a later run is still incomplete. */
    let carry = index === 0 ? null : Buffer.alloc(0)
    for (;;) {
      const { value, done } = await reader.read()
      if (done)
        break
      if (!carry) {
        yield value
        continue
      }
      carry = Buffer.concat([carry, Buffer.from(value)])
      const offset = dataOffset(carry)
      if (offset < 0) {
        // A header this long is not a wav header. Forward what arrived instead of stalling.
        if (carry.length > 65536) {
          const pending = carry
          carry = null
          yield pending
        }
        continue
      }
      const rest = carry.subarray(offset)
      carry = null
      if (rest.length > 0)
        yield rest
    }
  }
}

/**
 * Create the two speech routes.
 * @param options - Config, catalogue and an optional fetch override.
 */
export function createSpeech({ config, catalog, fetchImpl = fetch }) {
  /** When the last real sentence finished, so a keep-warm beat can skip. */
  let lastSpeechAt = 0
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
      // GPT-SoVITS answers 404 on `/`, which reads as a broken bridge in the
      // panel. `/docs` exists on its FastAPI server, so probe that first.
      let response = await fetchImpl(`${baseUrl}/docs`, { signal: AbortSignal.timeout(3000) })
      let probe = '/docs'
      if (response.status === 404) {
        response = await fetchImpl(`${baseUrl}/`, { signal: AbortSignal.timeout(3000) })
        probe = '/'
      }
      return { enabled: true, reachable: response.ok || response.status < 500, baseUrl, status: response.status, probe, voice: catalog.current()?.id ?? null }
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
    let resolved = await catalog.resolve(voice)
    if (!resolved) {
      // AIRI keeps whatever voice id it saved last, and that id outlives a
      // replaced catalog. Falling back to the current voice keeps her speaking
      // instead of answering 400 and going silent.
      const fallback = await catalog.resolve('default')
      if (!fallback)
        throw Object.assign(new Error('voice not found'), { status: 400 })
      resolved = fallback
    }
    if (!resolved.refAudioPath)
      throw Object.assign(new Error('voice needs a reference audio file; download the model and set its paths in the panel'), { status: 400 })

    await ensureWeights(baseUrl, resolved, fetchImpl)

    // The language is decided here and sent as a constant, never as `auto`: the backend
    // detects per segment, so one borrowed Japanese word made part of a Chinese answer
    // use the Japanese frontend and she switched language mid-sentence.
    const text = String(input ?? '')
    const runs = mixedRuns(text, textLang)
    if (runs.length > 1)
      return synthesizeRuns({ runs, resolved, baseUrl, timeoutMs, promptLang, fetchImpl })
    const body = {
      text,
      text_lang: resolveTextLang(textLang, text),
      ref_audio_path: resolved.refAudioPath,
      prompt_text: resolved.promptText ?? '',
      prompt_lang: resolveTextLang(promptLang === 'auto' ? resolved.promptLang : promptLang, resolved.promptText || text),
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

  /**
   * Stream one synthesis.
   *
   * GPT-SoVITS answers `streaming_mode` as a WAV header followed by raw PCM
   * chunks, so the caller can start playing before the sentence ends. Level 3
   * trades a little quality for the fastest first chunk.
   */
  async function stream({ input, voice, textLang, promptLang }) {
    const { enabled, baseUrl, timeoutMs = 60000 } = backend()
    if (!enabled)
      throw Object.assign(new Error('tts backend disabled'), { status: 503 })
    let resolved = await catalog.resolve(voice)
    if (!resolved)
      resolved = await catalog.resolve('default')
    if (!resolved)
      throw Object.assign(new Error('voice not found'), { status: 400 })
    if (!resolved.refAudioPath)
      throw Object.assign(new Error('voice needs a reference audio file; download the model and set its paths in the panel'), { status: 400 })
    await ensureWeights(baseUrl, resolved, fetchImpl)

    // The language is decided here and sent as a constant, never as `auto`: the backend
    // detects per segment, so one borrowed Japanese word made part of a Chinese answer
    // use the Japanese frontend and she switched language mid-sentence.
    const text = String(input ?? '')
    const runs = mixedRuns(text, textLang)
    if (runs.length > 1) {
      const chunks = mixedSpeechChunks({ runs, resolved, baseUrl, timeoutMs, promptLang, fetchImpl })
      const iterator = chunks[Symbol.asyncIterator]()
      return {
        stream: new ReadableStream({
          async pull(controller) {
            const { value, done } = await iterator.next()
            if (done) {
              controller.close()
              return
            }
            controller.enqueue(value)
          },
        }),
        contentType: 'audio/wav',
        voice: resolved,
      }
    }
    const body = {
      text,
      text_lang: resolveTextLang(textLang, text),
      ref_audio_path: resolved.refAudioPath,
      prompt_text: resolved.promptText ?? '',
      prompt_lang: resolveTextLang(promptLang === 'auto' ? resolved.promptLang : promptLang, resolved.promptText || text),
      text_split_method: SPLIT_METHOD,
      batch_size: 1,
      media_type: 'wav',
      // Level 1 over level 3: measured on this card with one repeated sentence,
      // the first samples arrive at the same moment (744 ms against 708 ms) while
      // the whole sentence finishes sooner (3889 ms against 4875 ms), so the
      // slower quality level buys nothing here.
      streaming_mode: 1,
      speed_factor: 1,
    }
    const response = await fetchImpl(`${baseUrl}/tts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) {
      const text = await response.text().catch(() => '')
      throw Object.assign(new Error(`backend answered HTTP ${response.status}: ${text.slice(0, 300)}`), { status: 502 })
    }
    return { stream: response.body, contentType: response.headers.get('content-type') ?? 'audio/wav', voice: resolved }
  }

  /**
   * Take the cold start out of the first sentence.
   *
   * Loading the weights is only part of it. GPT-SoVITS also encodes the
   * reference audio and builds its encoder caches on the first synthesis, so a
   * warm-up that stops at the weights still cost over twenty seconds on this
   * card, measured as `speech headers` at 27000 ms after the answer finished.
   * Synthesizing one short phrase spends that cost while nobody is waiting.
   *
   * The phrase is spoken with the current voice so the encoded reference matches
   * what the next real request will use. A backend that is down is not an error
   * here; the caller reports it through `health`.
   *
   * A beat that runs right after the pet spoke is skipped: the card is already
   * warm, and the phrase would only hold the single synthesis slot. Pass
   * `force` from the panel button, which the player clicks to make her talk.
   *
   * @returns `true` when the backend is warm for the next sentence, `false` when
   * the phrase failed, and `'skipped'` when a real sentence covered it already.
   */
  async function warm({ force = false } = {}) {
    const voice = catalog.current()
    if (!voice)
      return false
    if (!force && lastSpeechAt !== 0 && Date.now() - lastSpeechAt < WARM_SKIP_MS)
      return 'skipped'
    // A beat that arrives while a real sentence holds the slot would queue in
    // front of the next one, so it is dropped instead. The next beat follows.
    if (!force && speechBusy())
      return 'busy'
    await ensureWeights(backend().baseUrl, voice, fetchImpl)
    try {
      // One synthesis at a time: the warm-up must not overlap a real sentence on a
      // 6 GB card, or both slow down.
      await serial(() => synthesize({ input: WARM_PHRASE, voice: voice.id }))
    }
    catch (error) {
      // The weights are loaded even when this one phrase fails, which is most of
      // the saving. Report it without turning a cold backend into a warm-up error.
      console.warn(`[airi-bridge] speech warm-up phrase failed: ${error?.message ?? error}`)
      return false
    }
    return true
  }

  return {
    health,
    warm,
    stream,
    /** Recent syntheses, for diagnosing a slow reply. */
    stats: () => speechStats,
    /** Handler for `POST /v1/audio/speech`. */
    handler(req, res) {
      if (req.method !== 'POST') {
        res.writeHead(405, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ error: 'method-not-allowed' }))
      }
      const queuedAt = Date.now()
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
        const startedAt = Date.now()
        const wantsStream = body?.stream === true || /[?&]stream=1/u.test(req.url ?? '')
        try {
          if (wantsStream) {
            // The first chunk leaves before the sentence finishes, so the app can
            // start playing while the rest renders.
            const live = await stream({ input, voice: body?.voice, textLang: body?.text_lang, promptLang: body?.prompt_lang })
            res.writeHead(200, { 'content-type': live.contentType, 'cache-control': 'no-store' })
            // A player that closes must not hold the only synthesis slot: without
            // this the loop keeps waiting on a socket nobody reads, and every
            // later sentence queues behind it until the slot timer fires.
            let gone = false
            res.on('close', () => { gone = true })
            const deadline = setTimeout(() => { gone = true }, backend().timeoutMs ?? 60000)
            try {
              for await (const chunk of live.stream) {
                if (gone)
                  break
                res.write(Buffer.from(chunk))
              }
            }
            finally {
              clearTimeout(deadline)
              res.end()
            }
            speechStats.push({
              at: new Date().toISOString(),
              chars: input.length,
              bytes: 0,
              waitMs: startedAt - queuedAt,
              synthMs: Date.now() - startedAt,
              streamed: true,
              text: input.slice(0, 40),
            })
            lastSpeechAt = Date.now()
            trimSpeechStats()
            return
          }
          const result = await synthesize({ input, voice: body?.voice, textLang: body?.text_lang, promptLang: body?.prompt_lang })
          speechStats.push({
            at: new Date().toISOString(),
            chars: input.length,
            bytes: result.body.byteLength,
            waitMs: startedAt - queuedAt,
            synthMs: Date.now() - startedAt,
            text: input.slice(0, 40),
          })
          lastSpeechAt = Date.now()
          trimSpeechStats()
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
      }).catch((error) => {
        // The slot watchdog rejects outside the block above. The host exits on an
        // unhandled rejection, so the failure is answered and logged here.
        if (!res.headersSent) {
          res.writeHead(error?.status ?? 502, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: error?.message ?? String(error) }))
        }
        console.warn(`[airi-bridge] speech slot failed: ${error?.message ?? error}`)
      })
    },
  }
}
