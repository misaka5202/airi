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
      // `ready: false` means the service is up and loading weights: a second
      // copy would fight it for the GPU, so the caller must wait, not spawn.
      return {
        enabled: true,
        listening: true,
        ready: body?.ready !== false,
        reachable: response.ok,
        baseUrl,
        status: response.status,
        model: body?.model ?? null,
        device: body?.device ?? null,
        error: body?.error ?? null,
      }
    }
    catch (error) {
      const code = error?.cause?.code ?? error?.code ?? ''
      // A refused connection is the only state that justifies a spawn.
      const refused = String(code) === 'ECONNREFUSED' || /ECONNREFUSED/u.test(String(error?.message ?? ''))
      // A timed-out probe says nothing about readiness: the service may be busy
      // transcribing, and waiting twenty seconds for weights that are already
      // loaded turns one slow clip into a frozen microphone.
      return {
        enabled: true,
        listening: refused ? false : true,
        ready: null,
        reachable: false,
        reason: refused ? 'refused' : 'probe-timeout',
        baseUrl,
        error: error?.message ?? String(error),
      }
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

  /**
   * Wait for the service to finish loading its weights.
   *
   * A cold service binds its port first and then loads for half a minute.
   * Answering "unreachable" in that window shows the player a red toast for what
   * is really a slow start, so callers wait instead.
   */
  async function waitReady(budgetMs = 45000) {
    const deadline = Date.now() + budgetMs
    let last = await health()
    while (Date.now() < deadline) {
      if (last.reachable && last.ready !== false)
        return last
      if (last.reason === 'refused' || last.enabled === false)
        return last
      await new Promise(resolve => setTimeout(resolve, 700))
      last = await health()
    }
    return last
  }

  return { backend, health, transcribe, waitReady }
}
