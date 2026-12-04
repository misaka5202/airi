/**
 * Offline self-test for the host half.
 *
 * Builds a fake Cordis context and a fake model layer, then drives the real
 * handlers over HTTP. This proves the route logic, the SSE framing, and the
 * OpenAI-compatible translation without touching a live profile.
 *
 * Run with `node scripts/selftest.mjs`.
 */
import { createServer } from 'node:http'
import { apply } from '../index.js'

const routes = new Map()

const fakeLlm = {
  listProviders: () => [{ id: 'fake-provider', name: 'Fake provider', models: ['fake-model'] }],
  async* stream(options) {
    if (!options?.messages?.length)
      throw new Error('no messages')
    yield { type: 'text-delta', index: 0, text: '你好' }
    yield { type: 'text-delta', index: 0, text: '，我是桌宠' }
    yield { type: 'usage', usage: { inputTokens: 3, outputTokens: 4, totalTokens: 7 } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  },
}

const ctx = {
  effect(fn) {
    fn()
  },
  get(name) {
    if (name === 'llm')
      return fakeLlm
    if (name === 'agentDefaultModel')
      return { currentSelection: () => ({ provider: 'fake-provider', model: 'fake-model' }) }
    return undefined
  },
  webServer: {
    register(route) {
      routes.set(route.path, route.handler)
      return () => routes.delete(route.path)
    },
  },
}

apply(ctx, { wakeWord: '小爱', persona: '测试人格', allowedOrigins: ['http://localhost:5173'] })

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  const handler = routes.get(path)
  if (!handler) {
    res.writeHead(404).end('not found')
    return
  }
  await handler(req, res)
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}`
const checks = []
const check = (name, ok, detail = '') => checks.push({ name, ok, detail })

const post = (path, body) => fetch(base + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

const state = await (await fetch(`${base}/airi-pet/api/state`)).json()
check('state reports the harness route', state.model?.model === 'fake-model', JSON.stringify(state.model))
check('state reports the wake word', state.wakeWord === '小爱')
check(
  'state reports the bridge base url',
  typeof state.bridgeBaseUrl === 'string' && state.bridgeBaseUrl.endsWith('/airi-pet/api/v1/'),
  state.bridgeBaseUrl,
)

const chat = await (await post('/airi-pet/api/chat', { history: [{ role: 'user', text: '你好' }] })).text()
check('chat streams deltas', chat.includes('"type":"delta"'), chat.slice(0, 120))
check('chat ends with done', chat.includes('"type":"done"'), chat.slice(-120))

const models = await (await fetch(`${base}/airi-pet/api/v1/models`)).json()
check('openai models list', models.data?.[0]?.id === 'fake-model', JSON.stringify(models))

const completion = await (await post('/airi-pet/api/v1/chat/completions', {
  model: 'fake-model',
  messages: [{ role: 'user', content: '你好' }],
})).json()
check('openai completion content', completion.choices?.[0]?.message?.content === '你好，我是桌宠', JSON.stringify(completion.choices))

const streamed = await (await post('/airi-pet/api/v1/chat/completions', {
  model: 'fake-model',
  stream: true,
  messages: [{ role: 'user', content: '你好' }],
})).text()
check('openai stream deltas', streamed.includes('"object":"chat.completion.chunk"'), streamed.slice(0, 120))
check('openai stream terminator', streamed.trimEnd().endsWith('data: [DONE]'), streamed.slice(-40))

const voice = await (await post('/airi-pet/api/voice', { text: '你好' })).json()
check('voice bridge answers text', voice.reply === '你好，我是桌宠', JSON.stringify(voice))

const empty = await post('/airi-pet/api/chat', { history: [] })
const preflight = await fetch(`${base}/airi-pet/api/v1/chat/completions`, {
  method: 'OPTIONS',
  headers: { origin: 'http://localhost:5173' },
})
const usageProbe = await (await post('/airi-pet/api/v1/chat/completions', {
  messages: [{ role: 'user', content: '你好' }],
})).json()
check('completion reports the harness token usage', usageProbe.usage?.prompt_tokens === 3 && usageProbe.usage?.completion_tokens === 4, JSON.stringify(usageProbe.usage))

check('cross-origin preflight succeeds', preflight.status < 300, String(preflight.status))
check(
  'preflight allows the configured origin',
  preflight.headers.get('access-control-allow-origin') === 'http://localhost:5173',
  String(preflight.headers.get('access-control-allow-origin')),
)

check('chat rejects an empty history', empty.status === 400, String(empty.status))

server.close()

let failed = 0
for (const item of checks) {
  if (!item.ok)
    failed += 1
  console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name}${item.ok ? '' : `  -> ${item.detail}`}`)
}
console.log(`\n${checks.length - failed}/${checks.length} checks passed`)
process.exit(failed === 0 ? 0 : 1)
