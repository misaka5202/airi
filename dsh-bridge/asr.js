/**
 * Speech-to-text through a local FunASR service.
 *
 * The stage app can transcribe in the browser, but a WASM model runs one
 * thread and reloads per utterance. This module forwards to a small Python
 * service (`asr_server.py`) that keeps the streaming Paraformer resident and
 * answers in a few hundred milliseconds.
 *
 * It speaks the OpenAI `/audio/transcriptions` shape, so any client that
 * already talks to that route keeps working.
 */

const DEFAULT_BASE = 'http://127.0.0.1:9881'

/** Strip trailing slashes so route paths concatenate cleanly. */
const clean = value => String(value ?? '').replace(/\/+$/u, '')

export function createAsr({ config, fetchImpl = fetch }) {
  const backend = () => {
    const asr = config.asr ?? {}
    const baseUrl = clean(asr.baseUrl ?? DEFAULT_BASE) || DEFAULT_BASE
    return {
      baseUrl,
      enabled: (asr.backend ?? 'funasr') !== 'off',
      timeoutMs: Number(asr.timeoutMs ?? 60000),
      device: String(asr.device ?? 'cuda'),
    }
  }

  /** Report whether the Python service answers, for the panel overview. */
  async function health() {
    const { baseUrl, enabled } = backend()
    if (!enabled)
      return { enabled: false, reachable: false, baseUrl }
    try {
      const response = await fetchImpl(`${baseUrl}/health`, { signal: AbortSignal.timeout(3000) })
      const body = await response.json().catch(() => ({}))
      return { enabled: true, reachable: response.ok, baseUrl, status: response.status, model: body?.model ?? null, device: body?.device ?? null }
    }
    catch (error) {
      return { enabled: true, reachable: false, baseUrl, error: error?.message ?? String(error) }
    }
  }

  /** Send one clip and return the transcript. */
  async function transcribe(bytes, { filename = 'clip.wav', model = '' } = {}) {
    const { baseUrl, enabled, timeoutMs } = backend()
    if (!enabled)
      throw Object.assign(new Error('asr backend disabled'), { status: 503 })
    const form = new FormData()
    form.set('file', new Blob([bytes], { type: 'audio/wav' }), filename)
    if (model)
      form.set('model', model)
    const response = await fetchImpl(`${baseUrl}/transcribe`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    })
    const text = await response.text()
    if (!response.ok) {
      throw Object.assign(new Error(`asr backend answered HTTP ${response.status}: ${text.slice(0, 300)}`), { status: 502 })
    }
    let payload = {}
    try {
      payload = JSON.parse(text)
    }
    catch {
      throw Object.assign(new Error('asr backend returned malformed JSON'), { status: 502 })
    }
    return { text: String(payload?.text ?? ''), ms: payload?.ms ?? null }
  }

  return { backend, health, transcribe }
}
