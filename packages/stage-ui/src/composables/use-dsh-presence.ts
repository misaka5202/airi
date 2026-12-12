/**
 * Keeps one Harness presence session open for the desktop pet.
 *
 * The pet stays quiet until a transcript or an ambient note arrives. The bridge
 * answers on a stream, and a finished answer is spoken through the voice store.
 * The composable owns no UI. It only pushes text and reads state.
 */

import type { TurnRef } from '@proj-airi/core-agent'

import { ref } from 'vue'

import { splitSpokenSentences } from '../libs/voice/spoken-sentences'
import { useVoiceStore } from '../stores/voice'
import { getDshBridgeBaseUrl } from './use-dsh-bridge'

/** Bridge conversation states that the pet shows. `offline` means no session. */
export type DshPresenceState = 'idle' | 'thinking' | 'speaking' | 'folding' | 'offline'

interface SessionResponse {
  ok?: boolean
  id?: string
  state?: string
}

interface StreamFrame {
  type?: string
  text?: string
  state?: string
}

const SILENCE_TOKEN = '<|SILENCE|>'

const state = ref<DshPresenceState>('offline')
const lastText = ref('')

let sessionId: string | undefined
let streamController: AbortController | undefined
let starting: Promise<void> | undefined
let speakingTurn: TurnRef | undefined
let turnCounter = 0

function normalizeState(value: string | undefined): DshPresenceState {
  if (value === 'idle' || value === 'thinking' || value === 'speaking' || value === 'folding')
    return value
  return 'offline'
}

/** Removes a silence marker and returns the text that can be spoken. */
function spokenText(value: string | undefined): string {
  return (value ?? '').replaceAll(SILENCE_TOKEN, '').trim()
}

function cancelSpeech() {
  const turn = speakingTurn
  if (!turn)
    return
  speakingTurn = undefined
  useVoiceStore().getSpeech(turn)?.cancel('Presence interrupted')
}

/**
 * Speaks one answer through the voice store.
 *
 * The stream, synthesis, and playback stay in the voice pipeline, so lip sync
 * and speaking state follow the answer like any chat reply.
 */
async function speak(text: string) {
  const voice = useVoiceStore()
  const turn: TurnRef = { sessionId: 'dsh-presence', turnId: `presence-${++turnCounter}` }
  try {
    voice.startResponse(turn)
    const speech = voice.getSpeech(turn)
    if (!speech)
      return
    speakingTurn = turn
    state.value = 'speaking'
    speech.write(text)
    speech.end()
  }
  catch (error) {
    speakingTurn = undefined
    console.warn('[dsh-presence] speech is unavailable:', error)
    return
  }

  await voice.finishResponse(turn).then(() => {
    if (speakingTurn !== turn)
      return
    speakingTurn = undefined
    if (state.value === 'speaking')
      state.value = 'idle'
  }).catch((error: unknown) => {
    console.warn('[dsh-presence] speech playback failed:', error)
  })
}

/**
 * Sentences are queued the moment they are complete. Waiting for `done` made the
 * first word arrive after the whole answer had been generated, which is the lag
 * the user feels right after they stop talking.
 *
 * The first piece is cut further than a sentence: synthesis costs about two
 * seconds per piece on this machine, so the shorter the first piece, the sooner
 * the pet is heard. `splitSpokenSentences` holds that rule.
 */
let pendingText = ''
let speakChain: Promise<unknown> = Promise.resolve()
let eagerFirstPiece = true

function queueSpeak(text: string) {
  const chunk = spokenText(text)
  if (!chunk)
    return
  lastText.value = chunk
  speakChain = speakChain.then(() => speak(chunk)).catch(() => {})
}

function flushSentences(final = false) {
  const { pieces, rest, tookEager } = splitSpokenSentences(pendingText, {
    final,
    eager: eagerFirstPiece,
  })
  pendingText = rest
  if (tookEager || pieces.length > 0)
    eagerFirstPiece = false
  for (const piece of pieces)
    queueSpeak(piece)
}

function applyFrame(frame: StreamFrame) {
  if (frame.type === 'hello' || frame.type === 'state') {
    state.value = normalizeState(frame.state)
    // `thinking` opens a new answer. The eager first cut applies once per answer,
    // and text left over from an interrupted answer must not ride into this one.
    if (state.value === 'thinking') {
      pendingText = ''
      eagerFirstPiece = true
    }
    return
  }
  if (frame.type === 'delta') {
    pendingText += frame.text ?? ''
    flushSentences()
    return
  }
  if (frame.type === 'done') {
    state.value = 'idle'
    if (!pendingText)
      pendingText = frame.text ?? ''
    flushSentences(true)
    return
  }
  if (frame.type === 'cut') {
    state.value = 'idle'
    pendingText = ''
    eagerFirstPiece = true
    cancelSpeech()
    return
  }
  if (frame.type === 'error') {
    state.value = 'idle'
  }
}

/** Reads one SSE block and applies every `data: ` frame in it. */
function handleBlock(block: string) {
  for (const line of block.split('\n')) {
    if (!line.startsWith('data:'))
      continue
    const raw = line.slice(5).trim()
    if (!raw)
      continue
    try {
      applyFrame(JSON.parse(raw) as StreamFrame)
    }
    catch {
      // A partial or non-JSON frame carries no state, so it is skipped.
    }
  }
}

async function readStream(base: string, id: string) {
  const controller = new AbortController()
  streamController = controller
  try {
    const response = await fetch(`${base}session/${id}/stream`, {
      headers: { accept: 'text/event-stream' },
      signal: controller.signal,
    })
    const body = response.body
    if (!response.ok || !body)
      throw new Error(`Presence stream failed with status ${response.status}`)

    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done)
        break
      buffer += decoder.decode(value, { stream: true }).replaceAll('\r\n', '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        handleBlock(block)
        boundary = buffer.indexOf('\n\n')
      }
    }
  }
  catch (error) {
    if (!controller.signal.aborted)
      console.warn('[dsh-presence] stream ended:', error)
  }
  finally {
    if (streamController === controller)
      streamController = undefined
    if (!controller.signal.aborted)
      state.value = 'offline'
  }
}

async function createSession() {
  const base = getDshBridgeBaseUrl()
  if (!base) {
    state.value = 'offline'
    return
  }
  try {
    const response = await fetch(`${base}session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    const payload = await response.json() as SessionResponse
    if (!response.ok || payload.ok !== true || typeof payload.id !== 'string' || !payload.id)
      throw new Error(`Presence session was refused with status ${response.status}`)

    sessionId = payload.id
    state.value = normalizeState(payload.state)
    void readStream(base, payload.id)
  }
  catch (error) {
    state.value = 'offline'
    console.warn('[dsh-presence] no session:', error)
  }
}

/** Opens the session once. A later call reuses the open session. */
function start(): Promise<void> {
  if (sessionId)
    return Promise.resolve()
  if (starting)
    return starting
  starting = createSession().finally(() => {
    starting = undefined
  })
  return starting
}

async function sendInput(text: string) {
  const base = getDshBridgeBaseUrl()
  if (!base || !sessionId)
    return
  try {
    await fetch(`${base}session/${sessionId}/input`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
    })
  }
  catch (error) {
    console.warn('[dsh-presence] input was not delivered:', error)
  }
}

/** Sends a transcript. Speech during an answer cuts that answer first. */
function pushSpeech(text: string): Promise<void> {
  const trimmed = text.trim()
  if (!trimmed)
    return Promise.resolve()
  if (state.value === 'speaking')
    void interrupt()
  return sendInput(trimmed)
}

/** Sends context that the pet reads without answering it as speech. */
function pushAmbient(text: string): Promise<void> {
  const trimmed = text.trim()
  if (!trimmed)
    return Promise.resolve()
  return sendInput(trimmed)
}

/** Cuts the answer in the bridge and in the local audio queue. */
async function interrupt(): Promise<void> {
  cancelSpeech()
  const base = getDshBridgeBaseUrl()
  if (!base || !sessionId)
    return
  try {
    await fetch(`${base}session/${sessionId}/interrupt`, { method: 'POST' })
  }
  catch (error) {
    console.warn('[dsh-presence] interrupt was not delivered:', error)
  }
}

/** Closes the stream and forgets the session. A later `start` opens a new one. */
function stop() {
  streamController?.abort()
  streamController = undefined
  cancelSpeech()
  sessionId = undefined
  state.value = 'offline'
}

/** Presence controls. Every window shares one session and one stream. */
export function useDshPresence() {
  return { state, lastText, pushSpeech, pushAmbient, interrupt, start, stop }
}
