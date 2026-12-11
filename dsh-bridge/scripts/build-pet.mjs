/**
 * Build the pet renderer, but only while the harness is down.
 *
 * Rebuilding while DeepSeek Harness runs has twice been followed by a client
 * plugin reload storm: the sidebar keeps reopening released sessions and the
 * API chunk requests 404. The harness owns its plugin table, so the build waits.
 *
 * Usage:
 *   node dsh-bridge/scripts/build-pet.mjs [--force]
 */

import { execFileSync } from 'node:child_process'

const PORT = Number(process.env.AIRI_BRIDGE_PORT || 5199)
const force = process.argv.includes('--force')

async function harnessIsUp() {
  try {
    const response = await fetch(`http://127.0.0.1:${PORT}/health`, { signal: AbortSignal.timeout(1500) })
    return response.ok
  }
  catch {
    return false
  }
}

if (!force && await harnessIsUp()) {
  console.error('[build-pet] DeepSeek Harness is running (bridge answers on ' + PORT + ').')
  console.error('[build-pet] close it first; rebuilding beside a live harness triggers plugin reloads.')
  process.exit(1)
}

execFileSync('pnpm', ['-F', '@proj-airi/stage-tamagotchi', 'exec', 'electron-vite', 'build'], {
  stdio: 'inherit',
  cwd: new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
})
console.log('[build-pet] renderer rebuilt')
