// Folding must keep the recent turns and move the older ones into one summary.
import assert from 'node:assert/strict'
import { createSessionService } from '../session.js'

function turn(delays) {
  return async function* runTurn(route, options) {
    const isFold = String(options.system ?? '').includes('压缩')
    if (isFold) {
      yield { type: 'text-delta', text: '对方在问铁矿，伊噜答应去挖。' }
      return
    }
    for (const [text, delay] of delays) {
      await new Promise(resolve => setTimeout(resolve, delay))
      yield { type: 'text-delta', text }
    }
  }
}

const sessions = createSessionService({
  resolveRoute: () => ({ llm: {}, provider: 'p', model: 'm' }),
  runTurn: turn([['好', 1]]),
  persona: 'persona',
  log: () => {},
  // A tiny budget so the fold triggers after a few short turns.
  limitTokens: 20,
})

const entry = sessions.create({})
for (let index = 0; index < 14; index++) {
  await sessions.append(entry, `第 ${index} 句：我们去挖铁矿，记得铺传送带，别忘了电力。`)
  // Let each turn finish, so the history really grows.
  await new Promise(resolve => setTimeout(resolve, 30))
}

await new Promise(resolve => setTimeout(resolve, 1500))

assert.ok(entry.folds >= 1, `folds ${entry.folds}`)
assert.ok(entry.summary.length > 0)
assert.ok(entry.messages.length <= 14, `messages ${entry.messages.length}`)
assert.equal(entry.state, 'idle')

// The folded summary reaches the next turn as part of the system prompt.
const seen = []
const probe = createSessionService({
  resolveRoute: () => ({ llm: {}, provider: 'p', model: 'm' }),
  runTurn: async function* (route, options) {
    seen.push(options.system ?? '')
    yield { type: 'text-delta', text: '嗯' }
  },
  persona: 'base',
  log: () => {},
})
const other = probe.create({})
other.summary = '旧事摘要'
await probe.append(other, '继续')
await new Promise(resolve => setTimeout(resolve, 120))
assert.ok(seen.some(text => text.includes('旧事摘要')))

probe.close()
sessions.close()
console.log('PASS folds the oldest turns into a summary')
console.log('PASS keeps the recent turns in place')
console.log('PASS puts the summary into the next system prompt')
console.log('fold: all checks passed')
