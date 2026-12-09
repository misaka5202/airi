// Checks the keep-open conversation without a model: a fake turn streams three
// deltas, and a second input arrives while it is still talking.
import assert from 'node:assert/strict'
import { createSessionService } from '../session.js'

function fakeTurn(delays) {
  return async function* turn() {
    for (const [text, delay] of delays) {
      await new Promise(resolve => setTimeout(resolve, delay))
      yield { type: 'text-delta', text }
    }
  }
}

const created = []
const sessions = createSessionService({
  resolveRoute: () => ({ llm: {}, provider: 'p', model: 'm' }),
  runTurn: fakeTurn([['你好', 5], ['呀，', 5], ['我在。', 400]]),
  persona: 'persona',
  log: () => {},
})

const entry = sessions.create({ system: '' })
const events = []
entry.listeners.add(event => events.push(event))

const first = await sessions.append(entry, '伊噜')
assert.equal(first.ok, true)
assert.equal(first.queued, false)

await new Promise(resolve => setTimeout(resolve, 20))
assert.equal(entry.state, 'speaking')

// Speaking again cuts the answer and queues the new text.
const second = await sessions.append(entry, '你在干嘛')
assert.equal(second.queued, true)
assert.ok(events.some(event => event.type === 'cut'))

// The queued text starts its own turn, so wait for that one to finish too.
await new Promise(resolve => setTimeout(resolve, 1200))
const roles = entry.messages.map(message => message.role)
assert.deepEqual(roles, ['user', 'assistant', 'user', 'assistant'])
assert.equal(entry.state, 'idle')
assert.ok(entry.messages[1].content[0].text.length > 0)
assert.ok(entry.messages[3].content[0].text.length > 0)
created.push(sessions.summary(entry))

// Interrupting an idle session is a no-op and stays honest about it.
assert.equal(sessions.interrupt(entry).interrupted, false)

// An unknown session is not invented on demand.
assert.equal(sessions.session('s_missing'), undefined)

sessions.close()
console.log('PASS streams deltas and reports speaking')
console.log('PASS cuts the answer when a new input arrives')
console.log('PASS keeps the truncated answer in the history')
console.log('session: all checks passed')
void created
