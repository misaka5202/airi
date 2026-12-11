/**
 * Install the bridge package into the harness profile.
 *
 * The profile node_modules is watched by the running harness: overwriting files
 * there while the harness is up triggers a plugin reload, and a reload that
 * lands mid-flight leaves client sessions released and the UI stuck. So this
 * script refuses to run while the bridge answers on its port.
 *
 * Usage:
 *   node dsh-bridge/scripts/install.mjs           # refuses when DSH is up
 *   node dsh-bridge/scripts/install.mjs --force   # documented override only
 */

import fs from 'node:fs'
import nodePath from 'node:path'
import { homedir } from 'node:os'

const PROFILE = nodePath.join(homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', '@airi-dsh', 'bridge')
const HERE = nodePath.resolve(nodePath.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const FILES = ['index.js', 'observe.js', 'inner.js', 'openai.js', 'client.js', 'speech.js', 'voices.js', 'session.js', 'tools-session.js', 'media.js', 'search.js', 'factorio.js', 'timeline.js', 'asr.js', 'cordis.patch.yml', 'package.json', 'icon.svg', 'docs/OBSERVE.md', 'docs/INNER.md']
const PORT = Number(process.env.AIRI_BRIDGE_PORT || 5199)
const force = process.argv.includes('--force')

async function bridgeIsUp() {
  try {
    const response = await fetch(`http://127.0.0.1:${PORT}/health`, { signal: AbortSignal.timeout(1500) })
    return response.ok
  }
  catch {
    return false
  }
}

if (!force && await bridgeIsUp()) {
  console.error('[install] the harness is running (bridge answers on ' + PORT + ').')
  console.error('[install] close DeepSeek Harness first, then run this again.')
  console.error('[install] writing into the profile while it runs causes a plugin reload loop.')
  process.exit(1)
}

let copied = 0
for (const name of FILES) {
  const from = nodePath.join(HERE, name)
  if (!fs.existsSync(from))
    continue
  const to = nodePath.join(PROFILE, name)
  fs.mkdirSync(nodePath.dirname(to), { recursive: true })
  fs.copyFileSync(from, to)
  copied += 1
}

const version = JSON.parse(fs.readFileSync(nodePath.join(HERE, 'package.json'), 'utf8')).version
console.log(`[install] ${copied} files -> ${PROFILE} (bridge ${version})`)
