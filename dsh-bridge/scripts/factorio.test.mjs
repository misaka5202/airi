/**
 * Checks the Factorio bridge against a fake RCON HTTP server, so the shapes it
 * sends are pinned without a running game.
 */

import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createFactorio } from '../factorio.js'

const seen = []
let reply = { output: 'ok\n' }
let fail = false

const server = createServer((req, res) => {
  let body = ''
  req.on('data', (chunk) => { body += chunk })
  req.on('end', () => {
    const input = JSON.parse(body || '{}').input ?? ''
    seen.push(input)

    if (fail) {
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ errors: [{ detail: 'no such player' }] }))
      return
    }

    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(reply))
  })
})

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address()
const factorio = createFactorio({
  config: { factorio: { enabled: true, rconUrl: `http://127.0.0.1:${port}` } },
  log: () => {},
})

// A command without the allowed prefix is refused before any request.
seen.length = 0
const refused = await factorio.command('remote.call("autorio_operations", "kill_all")')
assert.equal(refused.ok, false)
assert.match(refused.error, /must start with/)
assert.equal(seen.length, 0)
console.log('PASS rejects a command without an allowed prefix')

seen.length = 0
const forwarded = await factorio.command('silent-command rcon.print(1)')
assert.equal(forwarded.ok, true)
assert.equal(forwarded.output, 'ok\n')
assert.deepEqual(seen, ['silent-command rcon.print(1)'])
console.log('PASS forwards an allowed command')

seen.length = 0
const operated = await factorio.ops([
  { fn: 'walk_to_entity', args: ['iron-ore', 50] },
  { fn: 'mine_entity', args: ['iron-ore', 8] },
])
assert.equal(operated.ok, true)
assert.equal(seen.length, 2)
assert.equal(seen[0], `silent-command remote.call("autorio_operations", 'walk_to_entity', 'iron-ore', 50)`)
console.log('PASS serializes operations as remote calls')

seen.length = 0
const rejectedName = await factorio.ops([{ fn: 'walk();os.exit()', args: [] }])
assert.equal(rejectedName.ok, false)
assert.equal(seen.length, 0)
console.log('PASS refuses an operation name that is not an identifier')

seen.length = 0
fail = true
const failure = await factorio.command('silent-command rcon.print(1)')
fail = false
assert.equal(failure.ok, false)
assert.equal(failure.error, 'no such player')
console.log('PASS reports the game error')

seen.length = 0
const spoken = await factorio.say('hello ]==] world')
assert.equal(spoken.ok, true)
assert.match(seen[0], /hello \]=?\]=\]? world|hello \]= \]=\]/)
assert.ok(!seen[0].includes('hello ]==] world'))
console.log('PASS defuses the long-bracket terminator')

reply = { output: 'P1=misaka/false\nP2=/true\n' }
const state = await factorio.state()
assert.equal(state.ok, true)
assert.equal(state.players.length, 2)
assert.equal(state.agentIndex, 2)
console.log('PASS reads the players and picks the connected one')

const disabled = createFactorio({ config: { factorio: { enabled: false, rconUrl: '' } } })
const blocked = await disabled.command('silent-command rcon.print(1)')
assert.equal(blocked.ok, false)
console.log('PASS refuses to run while disabled')

const health = await factorio.health(500)
assert.equal(health.reachable, true)
console.log('PASS reports reachability')

server.close()
console.log('\nfactorio: all checks passed')

// A dropped RCON socket reaches the caller as raw winsock text, either as a
// rejected fetch or as a 4xx body. Both must name the next step instead.
fail = true
reply = { output: '' }
const raw = await factorio.command('/c print(1)')
assert.equal(raw.ok, false)
assert.ok(raw.error, 'a failed command must carry an error')

const mapped = createFactorio({
  config: { factorio: { enabled: true, rconUrl: 'http://127.0.0.1:1' } },
  log: () => {},
})
const dropped = await mapped.command('/c print(1)')
assert.equal(dropped.ok, false)
assert.match(dropped.error, /Factorio bridge is not connected/u, `unexpected: ${dropped.error}`)

fail = false

