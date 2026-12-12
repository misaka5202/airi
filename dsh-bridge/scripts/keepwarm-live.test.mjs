/**
 * Proves the keep-warm beat actually runs on a one-process speech setup.
 *
 * The live bridge gates both the boot warm-up and the beat on `tts.startCommand`.
 * This machine runs a single python process for both ports, so that field is empty
 * and `asr.startCommand` is the real launcher: the gate was wrong and the beat never
 * fired. A unit test cannot show this, because it points `tts.baseUrl` straight at a
 * reachable fake and skips the gate. This probe starts the plugin the way the host
 * does, with only the recognizer launcher set, and counts the phrases the beat
 * speaks into a local fake backend.
 *
 * Run with `node scripts/keepwarm-live.test.mjs`. It needs no GPU and no real model.
 */

import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// A beat every second keeps the probe under ten seconds. The production default is
// 180 s; only the interval is shortened here, never the guards.
process.env.AIRI_BRIDGE_KEEP_WARM_MS = process.env.AIRI_BRIDGE_KEEP_WARM_MS || '1000'
const WARM_PHRASE_MS = Number(process.env.AIRI_BRIDGE_KEEP_WARM_MS)

const PORT = 5700 + (process.pid % 200)
const ttsHits = []
const weightCalls = []
const healthHits = []

// A stand-in for the resident speech process: it answers /tts with a short wav and
// records what came in.
const fakeTts = createServer((req, res) => {
  if (req.url?.startsWith('/tts')) {
    let size = 0
    req.on('data', chunk => (size += chunk.length))
    req.on('end', () => {
      ttsHits.push({ at: Date.now(), size })
      const header = Buffer.alloc(44)
      header.write('RIFF', 0)
      header.write('WAVE', 8)
      res.writeHead(200, { 'content-type': 'audio/wav' })
      res.end(Buffer.concat([header, Buffer.alloc(2048)]))
    })
    return
  }
  if (req.url?.startsWith('/set_gpt_weights') || req.url?.startsWith('/set_sovits_weights'))
    weightCalls.push(req.url)
  if (req.url?.startsWith('/docs') || req.url === '/')
    healthHits.push(Date.now())
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ ok: true }))
})
await new Promise(resolve => fakeTts.listen(PORT, '127.0.0.1', resolve))

const { apply } = await import('../index.js')

const disposers = []
const logs = []
const ctx = {
  effect(fn) {
    const disposer = fn()
    if (typeof disposer === 'function')
      disposers.push(disposer)
    return disposer ?? (() => {})
  },
  get(name) {
    if (name === 'llm')
      return { async* stream() { yield { type: 'text-delta', text: 'x', index: 0 } } }
    return undefined
  },
  logger: { info: line => logs.push(line), warn: line => logs.push(line), error: line => logs.push(line) },
}

const stateDir = mkdtempSync(join(tmpdir(), 'airi-keepwarm-'))
mkdirSync(stateDir, { recursive: true })
// The catalogue reads its entries from the persisted state, and `warm` needs a
// current voice to speak with. The launcher is persisted too: `apply` merges the
// saved asr slice back into the config, which is how this machine really runs.
writeFileSync(join(stateDir, 'state.json'), `${JSON.stringify({
  asr: { startCommand: 'C:/placeholder/speech-server.bat' },
  voices: [{
    id: 'probe-voice',
    name: 'Probe',
    refAudioPath: '/home/user/ref.wav',
    promptText: '这是一段参考音频。',
    promptLang: 'zh',
  }],
  currentVoice: 'probe-voice',
  ttsStart: '',
}, null, 2)}
`, 'utf8')

apply(ctx, {
  port: PORT + 1000,
  stateDir,
  tts: {
    // The whole point: no synthesizer launcher, only the recognizer one.
    startCommand: '',
    baseUrl: `http://127.0.0.1:${PORT}`,
    keepWarm: true,
    idleStopMinutes: 15,
  },
})

// The boot warm-up fires 4 s after apply; the beat follows on the short interval.
// The beat calls `speech.health()` first, which probes `/docs`, so the number of
// health hits shows whether the timer runs at all, separate from what `warm` decides.
await new Promise(resolve => setTimeout(resolve, Math.max(9000, WARM_PHRASE_MS * 2.5)))

const failures = []
if (ttsHits.length < 2)
  failures.push(`the fake backend got ${ttsHits.length} synthesis(es); expected a boot warm-up plus at least one beat (health probes seen: ${healthHits.length})`)

for (const dispose of disposers) {
  try { dispose() } catch {}
}
fakeTts.close()

if (failures.length > 0) {
  console.error(`FAIL ${failures.join('; ')}`)
  console.error(`logs: ${logs.slice(-6).join(' | ')}`)
  process.exit(1)
}
const gaps = ttsHits.slice(1).map((hit, index) => hit.at - ttsHits[index].at)
console.log(`PASS the beat speaks with only the recognizer launcher set: ${ttsHits.length} phrases, gaps ${gaps.map(gap => `${gap}ms`).join(', ')}`)
process.exit(0)
