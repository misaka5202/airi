import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applySavedAsr, parseLauncher } from '../index.js'

// A cold start used to pick up an empty launcher because the saved slice never
// reached the live config, and the spawn dropped the quoted executable.
const LAUNCHER = '"D:/ai/GPT-SoVITS/.venv/Scripts/python.exe" -X utf8 "C:/Users/misaka/.dsh-asr/speech_server.py" --host 127.0.0.1 --asr-port 9881 --tts-port 9880 --device cuda'

test('applySavedAsr copies the persisted launcher into the live config', () => {
  const config = { asr: { backend: 'funasr', baseUrl: 'http://127.0.0.1:9881', device: 'cuda', timeoutMs: 60000 } }
  applySavedAsr(config, { asr: { startCommand: LAUNCHER } })
  assert.equal(config.asr.startCommand, LAUNCHER)
  assert.equal(config.asr.device, 'cuda')
})

test('applySavedAsr ignores a state without a recognizer slice', () => {
  const config = { asr: { backend: 'funasr' } }
  applySavedAsr(config, { model: 'x' })
  applySavedAsr(config, null)
  assert.equal(config.asr.startCommand, undefined)
})

test('parseLauncher keeps a quoted executable intact', () => {
  const [exe, ...args] = parseLauncher(LAUNCHER)
  assert.equal(exe, 'D:/ai/GPT-SoVITS/.venv/Scripts/python.exe')
  assert.equal(args[0], '-X')
  assert.equal(args[1], 'utf8')
  assert.ok(args.includes('--asr-port'))
  assert.ok(args.includes('9881'))
  assert.equal(args.length, 11)
})

test('parseLauncher returns nothing for an empty command', () => {
  assert.deepEqual(parseLauncher(''), [])
  assert.deepEqual(parseLauncher(undefined), [])
})
