/**
 * Runs the new keep-warm code against the real speech backend on a spare port.
 *
 * The loaded bridge in the running daemon is older than the source, so a claim
 * about the fix cannot be measured through `127.0.0.1:5199`. This starts the
 * current source on its own port against the same backend and the same voice the
 * live bridge uses, then checks the two numbers that matter: does a beat speak,
 * and is a real sentence fast right after one.
 *
 * Nothing here writes the live state file; the state directory is a temp copy.
 *
 * Run with `node scripts/keepwarm-real.mjs` with AIRI_BRIDGE_KEEP_WARM_MS set.
 */

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const LIVE = 'http://127.0.0.1:5199'
const TTS = 'http://127.0.0.1:9880'
const PORT = 5800 + (process.pid % 150)
process.env.AIRI_BRIDGE_KEEP_WARM_MS = process.env.AIRI_BRIDGE_KEEP_WARM_MS || '30000'
// A real model needs seconds per phrase, so the guards need room.
process.env.AIRI_BRIDGE_SPEECH_SLOT_MS = '120000'
// The recency guard would swallow every beat while a real sentence is minutes away.
process.env.AIRI_BRIDGE_WARM_SKIP_MS = '1'

const voices = await fetch(`${LIVE}/panel/voices`).then(response => response.json())
const current = (voices.items ?? []).find(entry => entry.id === voices.current)
if (!current?.refAudioPath) {
  console.error('FAIL the live bridge reports no usable voice')
  process.exit(1)
}
console.log(`voice ${current.id} weights ${current.gptWeightsPath ? 'set' : 'default'}`)

const hits = []
// `createSpeech` takes its fetch from the global at construction time, so wrapping
// it before `apply` lets this probe count the phrases the warm-up and the beat send.
// `/panel/tts/stats` cannot show it: that ring records HTTP requests, and `warm`
// calls `synthesize` directly.
const nativeFetch = globalThis.fetch
globalThis.fetch = async (url, init) => {
  if (String(url).endsWith('/tts')) {
    let spoken = ''
    try {
      spoken = JSON.parse(init?.body ?? '{}')?.text ?? ''
    }
    catch {}
    hits.push({ at: Date.now(), spoken })
  }
  return nativeFetch(url, init)
}
const stateDir = mkdtempSync(join(tmpdir(), 'airi-keepwarm-real-'))
mkdirSync(stateDir, { recursive: true })
writeFileSync(join(stateDir, 'state.json'), `${JSON.stringify({
  asr: { startCommand: 'C:/placeholder/never-runs.bat' },
  voices: [current],
  currentVoice: current.id,
  ttsStart: '',
}, null, 2)}
`, 'utf8')

const { apply } = await import('../index.js')
const disposers = []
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
  tts: { backend: 'gpt-sovits', baseUrl: TTS, keepWarm: true, timeoutMs: 120000, idleStopMinutes: 15 },
})

const synth = async (text) => {
  const started = Date.now()
  const response = await nativeFetch(`http://127.0.0.1:${PORT}/v1/audio/speech`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ input: text, voice: current.id }),
  })
  const bytes = (await response.arrayBuffer()).byteLength
  return { ms: Date.now() - started, bytes, status: response.status }
}

// Boot warm-up lands around 4 s after apply.
await new Promise(resolve => setTimeout(resolve, 12000))
const first = await synth('伊噜在呢。')
hits.push({ kind: 'sentence-after-boot', ...first })
console.log(`sentence right after the boot warm-up: ${first.ms}ms ${first.bytes}B`)

await new Promise(resolve => setTimeout(resolve, Number(process.env.AIRI_BRIDGE_KEEP_WARM_MS) + 4000))
const phrases = hits.filter(entry => entry.spoken === '你好。')
const second = await synth('外面的世界，伊噜还没真的看见过呢。')
console.log(`warm phrases so far: ${phrases.length}`)
console.log(`longer sentence after a beat: ${second.ms}ms ${second.bytes}B`)

for (const dispose of disposers) {
  try { dispose() } catch {}
}

const failures = []
if (phrases.length < 2)
  failures.push(`only ${phrases.length} warm phrase(s) reached the backend; the beat did not repeat`)
if (first.ms > 8000)
  failures.push(`the sentence after the boot warm-up took ${first.ms}ms`)
if (second.ms > 8000)
  failures.push(`the sentence after a beat took ${second.ms}ms`)

if (failures.length > 0) {
  console.error(`FAIL ${failures.join('; ')}`)
  process.exit(1)
}
console.log('PASS the beat repeats against the real backend and a sentence stays fast')
process.exit(0)
