/**
 * HTTP client for the host half. Every call is same-origin, so the Harness
 * session cookie and admission checks apply unchanged.
 */

const BASE = '/airi-pet/api'

async function getJson(path) {
  const response = await fetch(`${BASE}${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || payload?.ok === false)
    throw new Error(payload?.error ?? `HTTP ${response.status}`)
  return payload
}

/** Current wake word, model route, and bridge availability. */
export function fetchPetState() {
  return getJson('/state')
}

/** Providers and models the Harness knows, for the picker. */
export function fetchPetModels() {
  return getJson('/models')
}

/**
 * Stream one turn.
 * @param {{ role: 'user' | 'assistant', text: string }[]} history
 * @param {object} handlers
 * @param {(text: string) => void} handlers.onDelta
 * @param {(text: string) => void} handlers.onDone
 * @param {(message: string) => void} handlers.onError
 * @param {AbortSignal} [handlers.signal]
 */
export async function streamChat(history, { onDelta, onDone, onError, signal }) {
  let response
  try {
    response = await fetch(`${BASE}/chat`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ history }),
      signal,
    })
  }
  catch (error) {
    if (signal?.aborted)
      return
    onError?.(error instanceof Error ? error.message : String(error))
    return
  }

  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => null)
    onError?.(payload?.error ?? `HTTP ${response.status}`)
    return
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let answer = ''

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done)
        break
      buffer += decoder.decode(value, { stream: true })
      let boundary = buffer.indexOf('\n\n')
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary).trim()
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')
        if (!frame.startsWith('data:'))
          continue
        let event
        try {
          event = JSON.parse(frame.slice(5).trim())
        }
        catch {
          continue
        }
        if (event.type === 'delta' && typeof event.text === 'string') {
          answer += event.text
          onDelta?.(event.text)
        }
        else if (event.type === 'error') {
          onError?.(String(event.message ?? 'unknown error'))
        }
      }
    }
  }
  catch (error) {
    if (!signal?.aborted)
      onError?.(error instanceof Error ? error.message : String(error))
    return
  }

  if (!signal?.aborted)
    onDone?.(answer)
}
