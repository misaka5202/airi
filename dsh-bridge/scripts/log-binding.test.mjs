/**
 * Guards the bridge error reporter against throwing.
 *
 * Six call sites reported through a bare `log(...)`, and that name had no binding:
 * the factories accept a `log:` option, which is not a module function. On Windows a
 * `.bat` launcher that does not exist still reports through `spawn`'s own path, so this
 * stayed hidden; a Linux runner hit ENOENT, the handler threw a ReferenceError inside a
 * child_process callback, and nothing there can catch it. Uncaught work in the plugin
 * process takes the host down with it.
 *
 * The launcher name below fails to spawn on every platform, and the backend port is
 * closed, so the code must reach the error path on purpose and stay alive.
 */

import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 5600 + (process.pid % 200)

const caught = []
process.on('uncaughtException', error => caught.push(error))
process.on('unhandledRejection', reason => caught.push(reason))

const { apply } = await import('../index.js')

const disposers = []
// readConfig ignores an `asr` block passed in config; the launcher reaches the live
// config through the persisted state slice, which is how a real install sets it.
const stateDir = mkdtempSync(join(tmpdir(), 'airi-log-regress-'))
writeFileSync(join(stateDir, 'state.json'), JSON.stringify({
  asr: { startCommand: 'airi-bridge-no-such-binary-xyz', baseUrl: 'http://127.0.0.1:1' },
}), 'utf8')

apply({
  effect(fn) {
    const disposer = fn()
    if (typeof disposer === 'function')
      disposers.push(disposer)
    return disposer ?? (() => {})
  },
  get(name) {
    if (name === 'llm')
      return { async* stream() { yield { type: 'text-delta', text: 'x', index: 0 } } }
    if (name === 'agentDefaultModel')
      return { currentSelection: () => ({ provider: 'fake', model: 'fake' }) }
    return undefined
  },
}, {
  port: PORT,
  stateDir,
  tts: { baseUrl: 'http://127.0.0.1:1' },
})

const base = `http://127.0.0.1:${PORT}`
await fetch(`${base}/asr/v1/models`).catch(() => {})
// The boot warm-up schedules the launcher 2500 ms after apply, so the wait has to
// clear that plus the spawn error, which arrives asynchronously.
await new Promise(resolve => setTimeout(resolve, 9000))

for (const dispose of disposers) {
  try { dispose() } catch {}
}

const referenceErrors = caught.filter(error => String(error?.message ?? error).includes('log is not defined'))
if (referenceErrors.length > 0) {
  console.error(`FAIL the bridge error reporter threw ${referenceErrors.length} time(s): ${referenceErrors[0]?.stack?.split('\n')[0]}`)
  process.exit(1)
}
if (caught.length > 0) {
  console.error(`FAIL unexpected escape from the launcher path: ${caught.map(e => e?.message ?? e).join('; ')}`)
  process.exit(1)
}
console.log('PASS an unspawnable launcher is reported without throwing inside the plugin process')
process.exit(0)
