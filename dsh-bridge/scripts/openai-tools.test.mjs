/**
 * Checks that tools and tool calls survive the OpenAI translation.
 *
 * The bridge sits between clients that drive tools (a Factorio agent) and the
 * Harness stream, so a dropped declaration or a dropped tool-call delta breaks
 * them silently. The fake stream returns a tool call and the test reads the
 * frames the handler writes.
 */

import { EventEmitter } from 'node:events'

import { createChatCompletions } from '../openai.js'

const seen = []
const fake = {
  stream(options) {
    seen.push(options)
    return (async function* () {
      yield { type: 'text-delta', index: 0, text: 'Checking.' }
      yield { type: 'tool-call-delta', index: 1, id: 'call_1', name: 'probe_weather', argumentsDelta: '{"city":' }
      yield { type: 'tool-call-delta', index: 1, id: 'call_1', argumentsDelta: '"Shanghai"}' }
      yield { type: 'block-end', index: 1, block: { type: 'tool-call', id: 'call_1', name: 'probe_weather', arguments: '{"city":"Shanghai"}' } }
      yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 4, totalTokens: 14 } }
      yield { type: 'finish', reason: { kind: 'tool-calls' } }
    })()
  },
}

const handler = createChatCompletions({
  resolveRoute: () => ({ llm: fake, provider: 'fake', model: 'fake-model' }),
  persona: '',
  allowedOrigins: [],
})

const body = {
  model: 'fake-model',
  stream: true,
  messages: [
    { role: 'user', content: 'weather in Shanghai?' },
    { role: 'assistant', content: null, tool_calls: [{ id: 'call_0', type: 'function', function: { name: 'probe_weather', arguments: '{"city":"Beijing"}' } }] },
    { role: 'tool', tool_call_id: 'call_0', content: 'sunny' },
    { role: 'user', content: 'and in Shanghai?' },
  ],
  tools: [{ type: 'function', function: { name: 'probe_weather', description: 'weather', parameters: { type: 'object', properties: { city: { type: 'string' } } } } }],
}

function run(payload) {
  return new Promise((resolve) => {
    const req = new EventEmitter()
    req.method = 'POST'
    req.complete = true
    req.socket = { remoteAddress: '127.0.0.1' }
    req.headers = {}
    const chunks = []
    const res = new EventEmitter()
    res.status = 0
    res.headersSent = false
    res.writeHead = (status) => {
      res.status = status
      res.headersSent = true
    }
    res.write = (text) => {
      chunks.push(text)
      return true
    }
    res.end = (chunk) => {
      if (chunk !== undefined && chunk !== null)
        chunks.push(String(chunk))
      resolve({ status: res.status, text: chunks.join('') })
    }
    handler(req, res)
    setImmediate(() => {
      req.emit('data', Buffer.from(JSON.stringify(payload)))
      req.emit('end')
    })
  })
}

const failures = []
const streamed = await run(body)
if (!streamed.text.includes('"tool_calls"'))
  failures.push('the stream dropped the tool calls')
if (!streamed.text.includes('"finish_reason":"tool_calls"'))
  failures.push('the stream reported the wrong finish reason')
if (!streamed.text.includes('data: [DONE]'))
  failures.push('the stream did not terminate')
if (seen[0]?.tools?.[0]?.parameters?.type !== 'object')
  failures.push('the tool declaration did not reach the Harness')
if (seen[0]?.tools?.[0]?.inputSchema !== undefined)
  failures.push('the declaration kept an unexpected schema field')
const history = seen[0]?.messages ?? []
if (!history.some(message => message.role === 'tool' && message.toolCallId === 'call_0'))
  failures.push('the tool result did not reach the Harness')
if (!history.some(message => message.role === 'assistant' && message.source?.kind === 'model'))
  failures.push('the assistant tool turn did not reach the Harness')

const plain = await run({ model: 'fake-model', stream: false, messages: [{ role: 'user', content: 'hi' }] })
if (plain.status !== 200 || !plain.text.includes('"tool_calls"'))
  failures.push('a non-streaming tool call was not reported')

if (failures.length > 0) {
  console.error(`FAIL ${failures.join('; ')}`)
  process.exit(1)
}
console.log('PASS tools, tool results, and tool calls round-trip through the bridge')
