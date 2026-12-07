/**
 * Guards the synthesis slot against unhandled rejections.
 *
 * The host exits when a promise rejects and nobody listens. Two cases matter:
 * a timer that fires after its task already finished, and a task that outlives
 * the slot so the watchdog rejects while the caller is not awaiting.
 */

import { EventEmitter } from 'node:events'

process.env.AIRI_BRIDGE_SPEECH_SLOT_MS = '200'

const { createSpeech } = await import('../speech.js')

const rejections = []
process.on('unhandledRejection', (reason) => {
  rejections.push(reason)
})

const wav = Buffer.alloc(64)

function build(fetchImpl) {
  return createSpeech({
    config: { tts: { backend: 'gpt-sovits', baseUrl: 'http://127.0.0.1:9', timeoutMs: 50 } },
    catalog: {
      current: () => ({ id: 'test', refAudioPath: '/tmp/ref.wav', promptLang: 'zh' }),
      resolve: async () => ({ id: 'test', refAudioPath: '/tmp/ref.wav', promptLang: 'zh' }),
    },
    fetchImpl,
  })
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

function makeResponse() {
  const res = new EventEmitter()
  res.status = 0
  res.headersSent = false
  res.writeHead = (status, headers) => {
    res.status = status
    res.headers = headers
    res.headersSent = true
  }
  res.end = () => {}
  return res
}

const fast = build(async () => new Response(wav, { status: 200, headers: { 'content-type': 'audio/wav' } }))
for (const text of ['第一句', '第二句', '第三句'])
  fast.handler(makeRequest({ input: text }), makeResponse())

await new Promise(resolve => setTimeout(resolve, 600))

// A backend that never answers reaches the watchdog with nobody awaiting it.
const hanging = build(() => new Promise(() => {}))
const slowResponse = makeResponse()
hanging.handler(makeRequest({ input: '永远不会回答' }), slowResponse)

await new Promise(resolve => setTimeout(resolve, 600))

const failures = []
if (rejections.length > 0)
  failures.push(`${rejections.length} unhandled rejection(s): ${rejections.map(r => r?.message ?? r).join(', ')}`)
if (slowResponse.status !== 504 && slowResponse.status !== 502)
  failures.push(`a stalled synthesis answered ${slowResponse.status}, expected a timeout status`)

if (failures.length > 0) {
  console.error(`FAIL ${failures.join('; ')}`)
  process.exit(1)
}
console.log('PASS a finished and a stalled synthesis both leave no unhandled rejection')
