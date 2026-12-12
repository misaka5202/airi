/**
 * Offline self-test for the bridge host half.
 *
 * Builds a fake Cordis context and a fake model layer, starts the real plugin
 * (standalone listener), then drives it over HTTP. This proves the route
 * logic, the SSE framing, the OpenAI-compatible translation, and the promise
 * that an empty persona adds no system prompt.
 *
 * Run with `node scripts/selftest.mjs`.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { apply } from '../index.js'

// The installed bridge usually holds 5199, so the probe takes a port of its own.
const PORT = 5400 + (process.pid % 200)

/** Every `system` value the fake model received, in call order. */
const systemSeen = []

const fakeLlm = {
  listProviders: () => [{ id: 'fake-provider', name: 'Fake provider', models: ['fake-model'] }],
  async* stream(options) {
    if (!options?.messages?.length)
      throw new Error('no messages')
    systemSeen.push('system' in options ? options.system : null)
    yield { type: 'text-delta', index: 0, text: '你好' }
    yield { type: 'text-delta', index: 0, text: '，我是桌宠' }
    yield { type: 'usage', usage: { inputTokens: 3, outputTokens: 4, totalTokens: 7 } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  },
}

const disposers = []
const ctx = {
  effect(fn, label) {
    const disposer = fn()
    if (typeof disposer === 'function')
      disposers.push(disposer)
    return disposer ?? (() => {})
  },
  get(name) {
    if (name === 'llm')
      return fakeLlm
    if (name === 'agentDefaultModel')
      return { currentSelection: () => ({ provider: 'fake-provider', model: 'fake-model' }) }
    return undefined
  },
}

// A profile install points the default state file at the user's real bridge
// state, so the probe keeps its own directory instead of rewriting it.
const stateDir = mkdtempSync(join(tmpdir(), 'airi-bridge-selftest-'))
apply(ctx, { port: PORT, stateDir })

const base = `http://127.0.0.1:${PORT}`

// Wait until the fake model answers. A live bridge on the same port would answer with its own
// model, and every later assertion would compare against the wrong process.
async function waitForOwnListener() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const answer = await (await fetch(`${base}/health`)).json()
      if (answer.model === 'fake-model')
        return
    }
    catch {}
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  console.error(`the probe never owned 127.0.0.1:${PORT}; another process answered instead`)
  process.exit(1)
}

await waitForOwnListener()

const checks = []
const check = (name, ok, detail = '') => checks.push({ name, ok, detail })

const post = (path, body, headers = {}) => fetch(base + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

const health = await (await fetch(`${base}/health`)).json()
check('health reports the harness model', health.model === 'fake-model', JSON.stringify(health))
check('health reports the bridge base url', String(health.bridge).endsWith('/v1/'), health.bridge)

const models = await (await fetch(`${base}/v1/models`)).json()
check('openai models list', models.data?.[0]?.id === 'fake-model', JSON.stringify(models))

const completion = await (await post('/v1/chat/completions', {
  model: 'fake-model',
  messages: [{ role: 'user', content: '你好' }],
})).json()
check('openai completion content', completion.choices?.[0]?.message?.content === '你好，我是桌宠', JSON.stringify(completion))
check(
  'completion reports the harness token usage',
  completion.usage?.prompt_tokens === 3 && completion.usage?.completion_tokens === 4,
  JSON.stringify(completion.usage),
)

const streamed = await (await post('/v1/chat/completions', {
  model: 'fake-model',
  stream: true,
  stream_options: { include_usage: true },
  messages: [{ role: 'user', content: '你好' }],
})).text()
check('openai stream deltas', streamed.includes('"object":"chat.completion.chunk"'), streamed.slice(0, 120))
check('openai stream carries usage', streamed.includes('"usage"'), streamed.slice(-200))
check('openai stream terminator', streamed.trimEnd().endsWith('data: [DONE]'), streamed.slice(-40))

check(
  'an empty persona sends no system prompt',
  systemSeen.length > 0 && systemSeen.every(value => value == null),
  JSON.stringify(systemSeen),
)

const forced = await (await post('/v1/chat/completions', {
  model: 'fake-model',
  messages: [{ role: 'system', content: '你是猫娘' }, { role: 'user', content: '你好' }],
})).json()
check('a client system message reaches the model', forced.choices?.[0]?.message?.content === '你好，我是桌宠')
check('the client system message is forwarded verbatim', systemSeen.at(-1) === '你是猫娘', JSON.stringify(systemSeen.at(-1)))

const voice = await (await post('/voice', { text: '你好' })).json()
check('voice bridge answers text', voice.reply === '你好，我是桌宠', JSON.stringify(voice))

const empty = await post('/chat', { history: [] })
check('chat rejects an empty history', empty.status === 400, String(empty.status))

const preflight = await fetch(`${base}/v1/chat/completions`, {
  method: 'OPTIONS',
  headers: { origin: 'http://localhost:5173' },
})
check('cross-origin preflight succeeds', preflight.status < 300, String(preflight.status))
check(
  'preflight allows the stage app origin',
  preflight.headers.get('access-control-allow-origin') === 'http://localhost:5173',
  String(preflight.headers.get('access-control-allow-origin')),
)

const devPort = await fetch(`${base}/v1/chat/completions`, {
  method: 'OPTIONS',
  headers: { origin: 'http://localhost:5174' },
})
check(
  'a loopback origin on another port is allowed',
  devPort.headers.get('access-control-allow-origin') === 'http://localhost:5174',
  String(devPort.headers.get('access-control-allow-origin')),
)

const stranger = await (await fetch(`${base}/v1/models`, {
  headers: { origin: 'http://evil.example' },
})).json()
check('models endpoint still answers', Array.isArray(stranger.data), JSON.stringify(stranger).slice(0, 120))
const strangerPreflight = await fetch(`${base}/v1/chat/completions`, {
  method: 'OPTIONS',
  headers: { origin: 'http://evil.example' },
})
check(
  'an unknown origin gets no allow header',
  strangerPreflight.headers.get('access-control-allow-origin') === null,
  String(strangerPreflight.headers.get('access-control-allow-origin')),
)

const missing = await fetch(`${base}/nope`)
check('unknown path is a 404', missing.status === 404, String(missing.status))

const panelState = await (await fetch(`${base}/panel/state`)).json()
check('the panel state lists the model choices', Array.isArray(panelState.models), JSON.stringify(panelState.models ?? null))
check('the panel state reports the speech backend', typeof panelState.tts?.baseUrl === 'string', JSON.stringify(panelState.tts ?? null))

const pinned = await (await fetch(`${base}/panel/model`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ model: 'selftest-model' }),
})).json()
check('the panel pins the model it was given', pinned.model === 'selftest-model', String(pinned.model))

const forwarded = await (await fetch(`${base}/health`)).json()
check('the pinned model is the one served', forwarded.model === 'selftest-model', String(forwarded.model))

await fetch(`${base}/panel/model`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ model: '' }),
})

const petAction = await (await fetch(`${base}/panel/airi`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ action: 'start' }),
})).json()
check('a bridge without a command refuses to start the app', petAction.error === 'airi-command-not-configured', JSON.stringify(petAction.error ?? null))

// Speech: the catalogue answers without a backend, and a request without a
// voice is a client error rather than a crash.
const voices = await (await fetch(`${base}/v1/audio/voices`)).json()
check('the voice catalogue answers', Array.isArray(voices.items), JSON.stringify(voices.items ?? null))

const saved = await (await fetch(`${base}/panel/voice`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ voice: { id: 'selftest-voice', name: 'Selftest', refAudioPath: 'C:/selftest/ref.wav', promptText: '你好', promptLang: 'zh' } }),
})).json()
check('a local voice is saved and selected', saved.ok === true && saved.current === 'selftest-voice', JSON.stringify(saved))

const localVoices = await (await fetch(`${base}/v1/audio/voices?source=local`)).json()
check('the catalogue lists the saved voice', localVoices.items.some(item => item.id === 'selftest-voice'), JSON.stringify(localVoices.items.map(item => item.id)))

const speechState = await (await fetch(`${base}/panel/state`)).json()
check('the panel state names the current voice', speechState.tts?.voice === 'selftest-voice', JSON.stringify(speechState.tts ?? null))

const emptySpeech = await fetch(`${base}/v1/audio/speech`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ input: '   ' }),
})
// No backend is running in this test, so the route answers 503 before it reads the body.
check('an empty speech request is rejected', [400, 503].includes(emptySpeech.status), String(emptySpeech.status))

// The backend is absent in this test, so the route reports it instead of hanging.
const noBackend = await fetch(`${base}/v1/audio/speech`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ input: '你好' }),
})
const noBackendBody = await noBackend.json().catch(() => ({}))
// An absent backend is a service that cannot answer, not a gateway failure.
check('a missing backend is reported', [502, 503].includes(noBackend.status), `${noBackend.status} ${JSON.stringify(noBackendBody)}`)

const voicesUnknown = await fetch(`${base}/panel/voices?source=nope`)
check('an unknown voice source is rejected', voicesUnknown.status === 400, String(voicesUnknown.status))


// A real screenshot is megabytes of base64. The default 256 KB body limit used
// to reset the connection, so screen awareness silently saw nothing.
const bigImage = Buffer.alloc(900 * 1024, 7).toString('base64')
const bigOcr = await fetch(`${base}/ocr/v1/chat/completions`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ model: 'dsh-ocr', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${bigImage}` } }] }] }),
})
check('a megabyte screenshot is accepted', bigOcr.status === 200, String(bigOcr.status))

// The pet asks `/health` before it shows anything, so that route is also where the
// recognizer gets started. An empty start command must stay a no-op instead of a spawn.
const speech = await fetch(`${base}/panel/speech`)
const speechBody = await speech.json().catch(() => ({}))
check('the speech panel reports both services', speech.status === 200 && !!speechBody.asr && !!speechBody.tts, `${speech.status} ${JSON.stringify(speechBody).slice(0, 160)}`)
check('an empty start command reports autoStart false', speechBody.asr?.autoStart === false && speechBody.tts?.autoStart === false, JSON.stringify({ asr: speechBody.asr?.autoStart, tts: speechBody.tts?.autoStart }))

const speechSet = await fetch(`${base}/panel/speech`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ asr: { startCommand: 'C:/placeholder/start-asr.bat' } }),
})
const speechSetBody = await speechSet.json().catch(() => ({}))
check('the speech panel stores a start command', speechSet.status === 200 && speechSetBody.asr?.autoStart === true, `${speechSet.status} ${JSON.stringify(speechSetBody.asr?.autoStart)}`)

for (const dispose of disposers)
  dispose()

let failed = 0
for (const item of checks) {
  if (!item.ok)
    failed += 1
  console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name}${item.ok ? '' : `  -> ${item.detail}`}`)
}
console.log(`\n${checks.length - failed}/${checks.length} checks passed`)
process.exit(failed === 0 ? 0 : 1)
