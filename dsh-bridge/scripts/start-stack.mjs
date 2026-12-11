/**
 * Start the pet stack with no console windows.
 *
 * The .bat launchers inherit a console: start-pet.bat shows the findstr port
 * probe, start-asr.bat shows the FunASR log. Spawning the executables directly
 * with windowsHide keeps the desktop clean and still writes the same logs.
 *
 * Usage:
 *   node dsh-bridge/scripts/start-stack.mjs            # asr + pet
 *   node dsh-bridge/scripts/start-stack.mjs --asr-only
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import nodePath from 'node:path'
import { homedir } from 'node:os'

const ASR_DIR = nodePath.join(homedir(), '.dsh-asr')
const REPO = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const ELECTRON = nodePath.join(REPO, 'node_modules/.pnpm/electron@43.8.4_supports-color@10.2.2/node_modules/electron/dist/electron.exe')
const LOG_DIR = nodePath.join(REPO, '..', 'logs')

function logStream(name) {
  fs.mkdirSync(LOG_DIR, { recursive: true })
  return fs.openSync(nodePath.join(LOG_DIR, `${name}.log`), 'a')
}

function launch(name, command, args, options) {
  const out = logStream(name)
  const child = spawn(command, args, {
    cwd: options.cwd,
    env: options.env,
    // detached on Windows gives the child its own console window, which is exactly
    // what we are avoiding. A console child still outlives this parent.
    detached: false,
    stdio: ['ignore', out, out],
    windowsHide: true,
  })
  child.unref()
  console.warn(`[start-stack] ${name} -> pid ${child.pid}`)
  return child
}

// Recognition and synthesis share one interpreter and one CUDA context.
// python.exe with windowsHide and stdio bound to a log file stays windowless.
// pythonw is not usable here: it leaves sys.stdout as None, so the first tqdm or
// print in speech_server.py raises and the process exits without any trace.
const python = 'D:/ai/GPT-SoVITS/.venv/Scripts/python.exe'
const asrEnv = { ...process.env, PATH: `D:\\ai\\ffmpeg\\bin;${process.env.PATH ?? ''}` }

launch('speech', python, ['-X', 'utf8', nodePath.join(ASR_DIR, 'speech_server.py'), '--host', '127.0.0.1', '--asr-port', '9881', '--tts-port', '9880', '--device', 'cuda'], { cwd: ASR_DIR, env: asrEnv })

if (!process.argv.includes('--asr-only')) {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  launch('pet', ELECTRON, ['apps/stage-tamagotchi', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=9400'], { cwd: REPO, env })
}

// The app opens its settings surfaces fullscreen, which covers the desktop. Reshape
// the window once it exists, and keep the caption layer transparent to the mouse.
const shaper = nodePath.join(REPO, '..', 'scripts', 'pet-window.ps1')
if (!process.argv.includes('--asr-only') && fs.existsSync(shaper)) {
  setTimeout(() => {
    const shaperLog = logStream('pet-window')
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', shaper, '-Mode', 'clickthrough', '-RestoreCaption'], {
      stdio: ['ignore', shaperLog, shaperLog],
      windowsHide: true,
    })
    child.unref()
  }, 12000).unref?.()
}

console.warn(`[start-stack] logs: ${LOG_DIR}`)
