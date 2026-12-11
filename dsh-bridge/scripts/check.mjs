/**
 * One-shot health check for the pet stack.
 *
 * Every failure today fell into the same shape: one service was simply absent.
 * This prints the whole chain in one screen so the missing link is obvious.
 *
 * Usage:
 *   node dsh-bridge/scripts/check.mjs
 */

import net from 'node:net'
import { execFileSync } from 'node:child_process'

const tcp = (port, host = '127.0.0.1') => new Promise<boolean>((resolve) => {
  const socket = net.connect({ port, host })
  const done = (ok) => { socket.destroy(); resolve(ok) }
  socket.setTimeout(1200)
  socket.once('connect', () => done(true))
  socket.once('timeout', () => done(false))
  socket.once('error', () => done(false))
})

async function httpJson(url, timeout = 2500) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeout) })
    return await response.json()
  }
  catch {
    return null
  }
}

function electronProcesses() {
  try {
    const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq electron.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8' })
    return out.split('\n').filter(line => line.toLowerCase().includes('electron.exe')).length
  }
  catch {
    return 0
  }
}

async function petDebugPort() {
  for (let port = 9400; port <= 9420; port += 1) {
    const version = await httpJson(`http://127.0.0.1:${port}/json/version`, 700)
    if (version)
      return port
  }
  return null
}

const rows = []

const health = await httpJson('http://127.0.0.1:5199/health')
rows.push(['bridge 5199', health?.ok ? `ok ${health.version}` : 'down', health?.model ?? ''])

const asr = await tcp(9881)
rows.push(['asr 9881', asr ? 'ok' : 'down', asr ? 'paraformer streaming' : 'run ~/.dsh-asr/start-asr.bat'])

const tts = await tcp(9880)
rows.push(['tts 9880', tts ? 'ok' : 'down', tts ? 'gpt-sovits' : 'run ~/.dsh-asr/start-speech.bat'])

const electrons = electronProcesses()
const debugPort = await petDebugPort()
rows.push(['pet', electrons ? `running (${electrons} processes)` : 'not running', debugPort ? `debug ${debugPort}` : 'no debug port'])

const timeline = await httpJson('http://127.0.0.1:5199/debug/timeline')
rows.push(['turns', String(timeline?.entries?.length ?? 0), 'since bridge start'])

const width = Math.max(...rows.map(row => row[0].length))
for (const [name, state, detail] of rows)
  console.warn(`${name.padEnd(width)}  ${state.padEnd(22)} ${detail}`)

const missing = rows.filter(([, state]) => /down|not running/.test(state))
console.warn(missing.length ? `\n${missing.length} component(s) missing` : '\nall components present')
process.exitCode = missing.length ? 1 : 0
