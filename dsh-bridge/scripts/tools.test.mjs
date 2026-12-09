// A turn that asks for a tool must run it, hand the result back, and answer.
import assert from 'node:assert/strict'
import { createSessionService } from '../session.js'

const calls = []
const toolSet = {
  definitions: [{ type: 'function', function: { name: 'remember', description: 'x', parameters: { type: 'object', properties: {} } } }],
  async handle(name, args) {
    calls.push({ name, args })
    return JSON.stringify({ ok: true, stored: args.text })
  },
}

let round = 0
async function* runTurn() {
  round += 1
  if (round === 1) {
    yield { type: 'text-delta', text: '我记一下。' }
    yield { type: 'block-end', block: { type: 'tool-call', id: 'c1', name: 'remember', arguments: '{"text":"他喜欢红茶"}' } }
    return
  }
  yield { type: 'text-delta', text: '记好了。' }
}

const sessions = createSessionService({
  resolveRoute: () => ({ llm: {}, provider: 'p', model: 'm' }),
  runTurn,
  persona: 'p',
  tools: toolSet,
  log: () => {},
})

const entry = sessions.create({})
const events = []
entry.listeners.add(event => events.push(event))
await sessions.append(entry, '记住我喜欢红茶')
await new Promise(resolve => setTimeout(resolve, 300))

assert.equal(calls.length, 1)
assert.deepEqual(calls[0], { name: 'remember', args: { text: '他喜欢红茶' } })
assert.deepEqual(entry.messages.map(message => message.role), ['user', 'assistant', 'tool', 'assistant'])
assert.equal(entry.messages[2].toolCallId, 'c1')
assert.ok(entry.messages[3].content[0].text.includes('记好了'))
assert.ok(events.some(event => event.type === 'tool' && event.name === 'remember'))
assert.equal(entry.state, 'idle')

sessions.close()
console.log('PASS runs the tool a turn asked for')
console.log('PASS hands the result back and answers again')
console.log('PASS keeps the tool exchange in the history')
console.log('tools: all checks passed')
