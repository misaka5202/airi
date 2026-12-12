/**
 * Guards the keep-warm beat so it never takes a slot from a real sentence.
 *
 * The card cools while the player is quiet, and the first sentence of the next
 * answer pays for it: measured 9.3 s after roughly half an hour of silence
 * against 1.3-2.9 s with recent traffic. A beat every few minutes removes that,
 * but a beat must never delay actual speech, so it drops rather than queues.
 */

import { EventEmitter } from 'node:events'

const { createSpeech } = await import('../speech.js')

const wav = Buffer.alloc(64)

/**
 * A speech surface over a fake backend.
 *
 * @param options.holdMs - how long the backend keeps a synthesis busy.
 */
function build(options = {}) {
  const calls = []
  const speech = createSpeech({
    config: { tts: { backend: 'gpt-sovits', baseUrl: 'http://127.0.0.1:9', timeoutMs: 2000 } },
    catalog: {
      current: () => ({ id: 'test', refAudioPath: '/tmp/ref.wav', promptLang: 'zh' }),
      resolve: async () => ({ id: 'test', refAudioPath: '/tmp/ref.wav', promptLang: 'zh' }),
    },
    fetchImpl: async (url, init) => {
      if (String(url).endsWith('/tts') && options.holdMs)
        await new Promise(resolve => setTimeout(resolve, options.holdMs))
      calls.push(String(url))
      return new Response(wav, { status: 200, headers: { 'content-type': 'audio/wav' } })
    },
  })
  return { speech, calls, ttsCalls: () => calls.filter(call => call.endsWith('/tts')).length }
}

function makeRequest(body) {
  const req = new EventEmitter()
  req.method = 'POST'
  req.complete = true
  req.socket = { remoteAddress: '127.0.0.1' }
  setTimeout(() => {
    req.emit('data', Buffer.from(JSON.stringify(body)))
    req.emit('end')
  }, 0)
  return req
}

/** Speaks one sentence through the real handler and waits for it to finish. */
function speak(speech, text) {
  return new Promise((resolve) => {
    const res = new EventEmitter()
    res.status = 0
    res.headersSent = false
    res.writeHead = (status) => {
      res.status = status
      res.headersSent = true
    }
    res.end = () => resolve(res)
    speech.handler(makeRequest({ input: text }), res)
  })
}

const failures = []

// A beat that follows a real sentence is wasted work: the card is warm, and the
// phrase would only hold the single synthesis slot.
const afterSpeech = build()
await speak(afterSpeech.speech, '刚才说过话')
const skipped = await afterSpeech.speech.warm()
if (skipped !== 'skipped')
  failures.push(`warm after a real sentence returned ${skipped}, expected "skipped"`)
if (afterSpeech.ttsCalls() !== 1)
  failures.push(`a skipped beat synthesized ${afterSpeech.ttsCalls() - 1} extra phrase(s)`)

// A beat that arrives while a sentence holds the slot drops instead of queueing,
// so the player is never delayed behind the warm-up. A fresh module instance is
// needed here: the recency guard above records its own sentence time, and that
// case must win first. The query string busts the module cache.
const { createSpeech: createFresh } = await import('../speech.js?keepwarm-busy-case')
function buildBusy(options = {}) {
  const calls = []
  const speech = createFresh({
    config: { tts: { backend: 'gpt-sovits', baseUrl: 'http://127.0.0.1:9', timeoutMs: 2000 } },
    catalog: {
      current: () => ({ id: 'busy', refAudioPath: '/tmp/ref.wav', promptLang: 'zh' }),
      resolve: async () => ({ id: 'busy', refAudioPath: '/tmp/ref.wav', promptLang: 'zh' }),
    },
    fetchImpl: async (url) => {
      if (String(url).endsWith('/tts') && options.holdMs)
        await new Promise(resolve => setTimeout(resolve, options.holdMs))
      calls.push(String(url))
      return new Response(wav, { status: 200, headers: { 'content-type': 'audio/wav' } })
    },
  })
  return { speech, ttsCalls: () => calls.filter(call => call.endsWith('/tts')).length }
}

const busy = buildBusy({ holdMs: 400 })
const held = speak(busy.speech, '正在说话')
// Give the handler a tick to take the slot before the beat checks it.
await new Promise(resolve => setTimeout(resolve, 50))
const dropped = await busy.speech.warm()
if (dropped !== 'busy')
  failures.push(`warm during a held slot returned ${dropped}, expected "busy"`)
// Counted after the held sentence resolves: the fake backend only records a call
// once its hold elapses, so a mid-flight count would miss the real sentence too.
await held
if (busy.ttsCalls() !== 1)
  failures.push(`a dropped beat left ${busy.ttsCalls()} synthesis(es), expected only the live sentence`)

// The panel button forces the phrase, past both guards, so a manual test speaks.
const forced = build()
await speak(forced.speech, '说过一句')
const forcedResult = await forced.speech.warm({ force: true })
if (forcedResult !== true)
  failures.push(`a forced warm returned ${forcedResult}, expected true`)
if (forced.ttsCalls() !== 2)
  failures.push(`a forced warm synthesized ${forced.ttsCalls() - 1} extra phrase(s), expected 1`)

if (failures.length > 0) {
  console.error(`FAIL ${failures.join('; ')}`)
  process.exit(1)
}
console.log('PASS keep-warm skips a warm card, drops behind a live sentence, and force still speaks')
