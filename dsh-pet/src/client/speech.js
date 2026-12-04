/**
 * Browser speech helpers: wake word + dictation through the Web Speech API and
 * replies through `speechSynthesis`. Everything degrades to text when the
 * browser has no recognizer (for example a desktop host without a speech
 * service).
 */

const RecognitionCtor = () => globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition

/** True when this browser can dictate. */
export function speechSupported() {
  return typeof RecognitionCtor() === 'function'
}

/** True when this browser can talk back. */
export function synthesisSupported() {
  return typeof globalThis.speechSynthesis?.speak === 'function'
}

/**
 * Start a continuous dictation session.
 * @param {object} options
 * @param {string} options.lang - BCP-47 language tag.
 * @param {(text: string, isFinal: boolean) => void} options.onText
 * @param {(state: 'listening' | 'idle' | 'error') => void} options.onState
 * @returns {{ stop: () => void, supported: boolean }}
 */
export function startDictation({ lang = 'zh-CN', onText, onState }) {
  const Ctor = RecognitionCtor()
  if (typeof Ctor !== 'function')
    return { supported: false, stop() {} }

  const recognition = new Ctor()
  recognition.lang = lang
  recognition.continuous = true
  recognition.interimResults = true
  recognition.maxAlternatives = 1

  let stopped = false
  let restartTimer

  const scheduleRestart = () => {
    if (stopped)
      return
    clearTimeout(restartTimer)
    restartTimer = setTimeout(() => {
      if (stopped)
        return
      try {
        recognition.start()
      }
      catch {
        // Chrome throws when a session is already active; the next
        // `onend` retry covers it.
      }
    }, 320)
  }

  recognition.onresult = (event) => {
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index]
      const text = result?.[0]?.transcript?.trim() ?? ''
      if (text === '')
        continue
      onText(text, Boolean(result.isFinal))
    }
  }
  recognition.onstart = () => onState?.('listening')
  recognition.onerror = (event) => {
    // `no-speech` and `aborted` are routine in continuous mode.
    if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed')
      onState?.('error')
  }
  recognition.onend = () => {
    if (stopped) {
      onState?.('idle')
      return
    }
    scheduleRestart()
  }

  try {
    recognition.start()
  }
  catch {
    onState?.('error')
  }

  return {
    supported: true,
    stop() {
      stopped = true
      clearTimeout(restartTimer)
      try {
        recognition.stop()
      }
      catch { /* already stopped */ }
      onState?.('idle')
    },
  }
}

/** Cancel any queued or active utterance. */
export function stopSpeaking() {
  try {
    globalThis.speechSynthesis?.cancel()
  }
  catch { /* synthesis unavailable */ }
}

/**
 * Speak one reply and resolve when the utterance ends.
 * @param {string} text
 * @param {{ lang?: string, onEnd?: () => void }} options
 */
export function speak(text, { lang = 'zh-CN', onEnd } = {}) {
  if (!synthesisSupported() || text.trim() === '') {
    onEnd?.()
    return
  }
  const synthesis = globalThis.speechSynthesis
  synthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang
  utterance.rate = 1.04
  utterance.pitch = 1.06
  utterance.onend = () => onEnd?.()
  utterance.onerror = () => onEnd?.()
  synthesis.speak(utterance)
}
