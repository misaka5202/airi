import assert from 'node:assert/strict'
import fs from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { applySavedAsr, loadState, parseLauncher } from '../index.js'

// The launch chain, in the order the bridge walks it at boot:
// state.json on disk -> loadState -> applySavedAsr -> parseLauncher -> argv.
// Every hop has failed at least once, so the test starts from the real file.
function profileStateDir() {
  const candidates = [
    process.env.DSH_PROFILE_DIR ? join(process.env.DSH_PROFILE_DIR, 'airi-bridge') : '',
    join(homedir(), '.dsh', 'profiles', 'desktop', 'airi-bridge'),
    join(homedir(), '.airi-bridge'),
  ].filter(Boolean)
  return candidates.find(dir => fs.existsSync(join(dir, 'state.json'))) ?? null
}

test('loadState keeps the recognizer launcher', () => {
  const dir = profileStateDir()
  if (!dir)
    return
  const saved = loadState({ stateDir: dir, model: '' })
  assert.ok(saved.asr, 'loadState dropped the asr slice')
  assert.ok(String(saved.asr.startCommand ?? '').trim() !== '', 'loadState dropped startCommand')
})

test('the saved launcher reaches the config and points at real files', () => {
  const dir = profileStateDir()
  if (!dir)
    return
  const saved = loadState({ stateDir: dir, model: '' })
  const config = { asr: { backend: 'funasr', baseUrl: 'http://127.0.0.1:9881', device: 'cuda', timeoutMs: 60000 } }
  applySavedAsr(config, saved)
  const command = String(config.asr.startCommand ?? '').trim()
  assert.ok(command !== '', 'the boot merge left an empty launcher')
  const [exe, ...args] = parseLauncher(command)
  assert.ok(fs.existsSync(exe), `missing interpreter ${exe}`)
  const script = args.find(arg => /\.py$/i.test(arg))
  assert.ok(script && fs.existsSync(script), `missing script ${script}`)
  assert.ok(args.includes('--asr-port') && args.includes('--tts-port'), 'one process must serve both ports')
})

test('applySavedAsr ignores a state without a recognizer slice', () => {
  const config = { asr: { backend: 'funasr' } }
  applySavedAsr(config, { model: 'x' })
  applySavedAsr(config, null)
  assert.equal(config.asr.startCommand, undefined)
})

test('parseLauncher keeps a quoted executable intact', () => {
  const command = '"D:/ai/GPT-SoVITS/.venv/Scripts/python.exe" -X utf8 "C:/Users/misaka/.dsh-asr/speech_server.py" --host 127.0.0.1 --asr-port 9881 --tts-port 9880 --device cuda'
  const [exe, ...args] = parseLauncher(command)
  assert.equal(exe, 'D:/ai/GPT-SoVITS/.venv/Scripts/python.exe')
  assert.equal(args[0], '-X')
  assert.equal(args[1], 'utf8')
  assert.equal(args.length, 11)
})

test('parseLauncher returns nothing for an empty command', () => {
  assert.deepEqual(parseLauncher(''), [])
  assert.deepEqual(parseLauncher(undefined), [])
})
