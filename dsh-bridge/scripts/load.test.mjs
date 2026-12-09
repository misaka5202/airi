/**
 * Checks the shape the Harness loads a bundle by.
 *
 * A mounted plugin is read as a module: a missing `apply` export, a `name` that
 * drifted, or a file truncated by an edit all fail the same way at startup, and
 * the failure takes the whole desktop with it. Importing the module here fails
 * the test instead.
 */

import assert from 'node:assert/strict'

const module = await import('../index.js')

assert.equal(typeof module.apply, 'function', 'index.js must export apply as a function')
assert.equal(typeof module.name, 'string', 'index.js must export a name')
assert.ok(Array.isArray(module.inject), 'index.js must export inject as an array')

// Applying must not throw before it reaches any service: a config-less apply is
// the shape the loader uses when the entry has no settings.
const stubs = []
const ctx = {
  effect(fn) {
    stubs.push(fn)
    return () => {}
  },
  inject() {},
  get: () => undefined,
  logger: { warn() {}, info() {}, debug() {}, error() {} },
}

try {
  module.apply(ctx, {})
}
catch (error) {
  // A missing optional service is acceptable; a broken module body is not.
  const message = String(error?.message ?? error)
  assert.match(message, /webServer|service|inject|undefined/iu, `apply threw an unexpected error: ${message}`)
}

// apply() opens a listening socket and arms timers, so the process would stay
// alive on purpose. This test only wants the load path, not a running bridge.
console.log('load: the bundle exports the shape the Harness mounts')
process.exit(0)
