import assert from 'node:assert/strict'
import fs from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { applySavedAsr, parseLauncher } from '../index.js'

/**
 * Walks the real cold-start inputs: the state file the panel writes, the merge the
 * bridge runs at boot, and the launcher it hands to `spawn`. Skips silently on a
 * machine that never configured a recognizer.
 */
function stateFile() {
  const candidates = [
    process.env.DSH_PROFILE_DIR ? join(process.env.DSH_PROFILE_DIR, 'airi-bridge', 'state.json') : '',
    join(homedir(), '.dsh', 'profiles', 'desktop', 'airi-bridge', 'state.json'),
    join(homedir(), '.airi-bridge', 'state.json'),
  ].filter(Boolean)
  return candidates.find(file => fs.existsSync(file)) ?? null
}

test('the saved launcher survives the boot merge and starts an existing file', () => {
  const file = stateFile()
  if (!file)
    return
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
  const config = { asr: { backend: 'funasr', baseUrl: 'http://127.0.0.1:9881', device: 'cuda', timeoutMs: 60000 } }
  applySavedAsr(config, saved)
  const command = String(config.asr.startCommand ?? '').trim()
  assert.ok(command !== '', `${file} carries no recognizer launcher`)
  const [exe, ...args] = parseLauncher(command)
  assert.ok(fs.existsSync(exe), `missing interpreter ${exe}`)
  const script = args.find(arg => /\.py$/i.test(arg))
  assert.ok(script && fs.existsSync(script), `missing script ${script}`)
  assert.ok(args.includes('--asr-port') && args.includes('--tts-port'), 'the launcher must serve both ports')
})
