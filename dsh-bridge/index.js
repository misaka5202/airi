/**
 * @airi-dsh/bridge — host half.
 *
 * Exposes the model the Harness already has selected over an
 * OpenAI-compatible HTTP surface, so an AIRI stage app reaches it with no
 * provider or API-key configuration of its own.
 *
 * Two transports serve the same routes:
 * - a standalone loopback server on a fixed port, because the desktop Harness
 *   picks a random web port on every launch and the stage app needs a stable
 *   base URL;
 * - the Harness web server, so a page already inside the Harness UI can use
 *   same-origin paths.
 *
 * Runtime dependencies: none. The host imports nothing from the Harness
 * packages so the bundle resolves in any profile.
 *
 * @module @airi-dsh/bridge
 */

import { execFile, spawn } from 'node:child_process'
import { closeSync, createWriteStream, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'

import { note, timeline } from './timeline.js'
import { corsHeaders, createChatCompletions, createModels, isLoopbackOrigin, runTurn, streamStats } from './openai.js'
import { createSessionService } from './session.js'
import { analyzeSamples, createMedia } from './media.js'
import { createSessionTools } from './tools-session.js'
import { snapshot as observeSnapshot } from './observe.js'
import { createInner } from './inner.js'
import { createFactorio } from './factorio.js'
import { createSearch } from './search.js'
import { createAsr } from './asr.js'
import { createSpeech } from './speech.js'
import { createCatalog } from './voices.js'

/** Plugin id, must match the bundle row id in cordis.patch.yml. */
export const name = 'airi-bridge'

/**
 * `webServer` is optional: the plugin still works through the standalone
 * listener when a profile has no web server. `llm` and `agentDefaultModel` are
 * resolved lazily, so a profile without a model layer still loads.
 */
export const inject = []

const ROUTE_BASE = '/airi-pet/api'
/** Reported by the panel so a stale module is obvious. */
const PACKAGE_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version ?? '0.0.0'
  }
  catch {
    return '0.0.0'
  }
})()
/**
 * Bridge logging for error paths.
 *
 * Six call sites in `apply` and the speech launcher reported through this name,
 * which was never defined: the factories take a `log:` option, and that inline
 * arrow is not a module binding. On Windows a failed spawn of a `.bat` raises no
 * `error` event, so this stayed invisible until a Linux runner hit ENOENT and the
 * resulting ReferenceError escaped inside a child_process callback, where nothing
 * can catch it. An error reporter must never throw; keep it console-only.
 */
function log(message) {
  console.warn(message)
}

/**
 * Re-reads the manifest.
 *
 * Replacing files in node_modules does not reload a mounted plugin, so the
 * loaded string can lag the disk by several versions. Reporting both makes the
 * stale case visible instead of silent.
 */
function versionOnDisk() {
  try {
    return JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version ?? '0.0.0'
  }
  catch {
    return '0.0.0'
  }
}

/** Null when the loaded code matches the manifest, otherwise both versions. */
function versionDrift() {
  const disk = versionOnDisk()
  return disk === PACKAGE_VERSION ? null : { loaded: PACKAGE_VERSION, disk }
}

const MAX_BODY_BYTES = 256 * 1024
// A base64 screenshot is megabytes, not kilobytes. The small default suits the
// control-plane JSON, so the image routes raise it instead of truncating.
const IMAGE_BODY_BYTES = 16 * 1024 * 1024

/** Origins the stage app runs on in development and in a preview build. */
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]

const DEFAULT_CONFIG = {
  /** Standalone listener port. 0 disables the standalone transport. */
  port: 5199,
  /** Standalone listener address. Keep loopback so the model stays local. */
  host: '127.0.0.1',
  /**
   * Personality line prepended to a conversation. Empty by default: AIRI owns
   * characters, memory and system prompts, and the bridge must not add a
   * second voice on top of them.
   */
  persona: '',
  /**
   * Local text-to-speech backend. AIRI speaks the OpenAI `/audio/speech`
   * protocol and GPT-SoVITS answers `POST /tts`, so the bridge translates.
   * `backend: 'off'` disables the route entirely.
   */
  tts: {
    backend: 'gpt-sovits',
    baseUrl: 'http://127.0.0.1:9880',
    textLang: 'auto',
    promptLang: 'auto',
    timeoutMs: 60000,
    /**
     * Shell command that brings the backend up. The control panel sets it, and
     * the persisted copy wins, so no machine-specific path lives in the repo.
     */
    startCommand: '',
    /** Wait this long for a freshly started backend to answer. */
    startTimeoutMs: 180000,
    /** Where imported voices land. Empty means next to the state file. */
    voicesDir: '',
    /** Proxy used for weight downloads. Empty means a direct connection. */
    proxy: '',
    /** ffmpeg used to cut the reference audio. Empty searches PATH. */
    ffmpeg: '',
    /**
     * Stop a backend this bridge started after this many idle minutes. Zero
     * keeps it resident. A backend the operator started is never touched.
     */
    idleStopMinutes: 15,
    /**
     * Speak one short phrase every few minutes so the synthesis caches stay warm.
     * A cold backend costs the player: a short sentence takes 9.3 s after half an
     * hour of silence against 1.3-2.9 s when the card saw recent traffic.
     */
    keepWarm: true,
  },
  /**
   * Local speech-to-text backend. The stage app can transcribe in the browser
   * with a WASM model, but that runs one thread per utterance and reloads the
   * model every time; a resident FunASR service answers in a few hundred
   * milliseconds. `backend: 'off'` disables the route.
   */
  asr: {
    backend: 'funasr',
    baseUrl: 'http://127.0.0.1:9881',
    device: 'cuda',
    timeoutMs: 60000,
  },
  /** How many earlier turns a stateless caller may replay. */
  maxHistory: 20,
  /** Shared secret for `POST /voice`. Empty accepts loopback requests. */
  bridgeToken: '',
  /** Reject non-loopback callers of the speaker bridge. */
  bridgeLoopbackOnly: true,
  /** Extra origins allowed to call the OpenAI-compatible surface. */
  allowedOrigins: [...DEFAULT_ALLOWED_ORIGINS],
  /**
   * Model this bridge forwards instead of the one the Harness has selected.
   * Empty follows the Harness selection; the control panel rewrites this value
   * at runtime and the persisted copy wins on the next start.
   */
  model: '',
  /** Where the runtime state file lives. Empty means the Harness profile dir. */
  stateDir: '',
  /**
   * Factorio control for the chat tools. AIRI calls the mod through this
   * bridge, so the browser never talks to RCON itself.
   */
  factorio: {
    enabled: true,
    rconUrl: 'http://127.0.0.1:24180',
  },
  /**
   * The stage app this bridge starts on request. Disabled until a command is
   * given, so a profile that never edits the config spawns nothing.
   */
  airi: {
    enabled: false,
    proxy: '',
    command: '',
    args: [],
    cwd: '',
  },
}

/* ------------------------------------------------------------------ helpers */

function readConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const config = { ...DEFAULT_CONFIG, allowedOrigins: [...DEFAULT_ALLOWED_ORIGINS] }

  if (Number.isFinite(source.port))
    config.port = Math.max(0, Math.trunc(source.port))
  if (typeof source.host === 'string' && source.host.trim() !== '')
    config.host = source.host.trim()
  if (typeof source.persona === 'string')
    config.persona = source.persona.trim()
  if (Number.isFinite(source.maxHistory))
    config.maxHistory = Math.min(60, Math.max(0, Math.trunc(source.maxHistory)))
  if (typeof source.bridgeToken === 'string')
    config.bridgeToken = source.bridgeToken.trim()
  if (typeof source.bridgeLoopbackOnly === 'boolean')
    config.bridgeLoopbackOnly = source.bridgeLoopbackOnly
  if (typeof source.model === 'string')
    config.model = source.model.trim()
  if (typeof source.stateDir === 'string')
    config.stateDir = source.stateDir.trim()
  if (source.tts && typeof source.tts === 'object') {
    const tts = source.tts
    config.tts = { ...config.tts }
    if (typeof tts.backend === 'string')
      config.tts.backend = tts.backend.trim() === 'off' ? 'off' : 'gpt-sovits'
    if (typeof tts.baseUrl === 'string')
      config.tts.baseUrl = tts.baseUrl.trim()
    if (typeof tts.textLang === 'string')
      config.tts.textLang = tts.textLang.trim() || 'auto'
    if (typeof tts.promptLang === 'string')
      config.tts.promptLang = tts.promptLang.trim() || 'auto'
    if (Number.isFinite(tts.timeoutMs))
      config.tts.timeoutMs = Math.min(300000, Math.max(5000, Math.trunc(tts.timeoutMs)))
    if (typeof tts.startCommand === 'string')
      config.tts.startCommand = tts.startCommand.trim()
    if (Number.isFinite(tts.startTimeoutMs))
      config.tts.startTimeoutMs = Math.min(600000, Math.max(10000, Math.trunc(tts.startTimeoutMs)))
    if (typeof tts.voicesDir === 'string')
      config.tts.voicesDir = tts.voicesDir.trim()
    if (typeof tts.proxy === 'string')
      config.tts.proxy = tts.proxy.trim()
    if (typeof tts.ffmpeg === 'string')
      config.tts.ffmpeg = tts.ffmpeg.trim()
    if (Number.isFinite(tts.idleStopMinutes))
      config.tts.idleStopMinutes = Math.min(1440, Math.max(0, Math.trunc(tts.idleStopMinutes)))
    if (typeof tts.keepWarm === 'boolean')
      config.tts.keepWarm = tts.keepWarm
  }
  if (source.factorio && typeof source.factorio === 'object') {
    const factorio = source.factorio
    config.factorio = { ...config.factorio }
    if (typeof factorio.enabled === 'boolean')
      config.factorio.enabled = factorio.enabled
    if (typeof factorio.rconUrl === 'string')
      config.factorio.rconUrl = factorio.rconUrl.trim()
  }
  if (source.airi && typeof source.airi === 'object') {
    const airi = source.airi
    config.airi = { ...config.airi }
    if (typeof airi.enabled === 'boolean')
      config.airi.enabled = airi.enabled
    if (typeof airi.command === 'string')
      config.airi.command = airi.command.trim()
    if (typeof airi.cwd === 'string')
      config.airi.cwd = airi.cwd.trim()
    if (Array.isArray(airi.args))
      config.airi.args = airi.args.filter((item) => typeof item === 'string')
  }
  if (config.airi.command === '')
    config.airi.enabled = false
  if (Array.isArray(source.allowedOrigins)) {
    const extra = source.allowedOrigins.filter((item) => typeof item === 'string')
    config.allowedOrigins = [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra])]
  }

  return config
}

function sendJson(res, status, value, extraHeaders) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.byteLength),
    'cache-control': 'no-store',
    ...extraHeaders,
  })
  res.end(body)
}

/** An image or a PCM blob arrives as bytes, not JSON. */
function readRaw(req, limit = 16 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('body-too-large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
    req.on('close', () => {
      if (!req.complete)
        reject(new Error('client closed the request'))
    })
  })
}
function readBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('body-too-large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'))
      }
      catch {
        reject(new Error('invalid-json'))
      }
    })
    req.on('error', reject)
    // A client that disconnects mid-body never fires `end`, so the promise must
    // settle on `close` or the handler waits forever.
    req.on('close', () => {
      if (!req.complete)
        reject(new Error('client-closed'))
    })
  })
}

function isLoopback(req) {
  const address = req.socket?.remoteAddress ?? ''
  return address === '127.0.0.1'
    || address === '::1'
    || address === '::ffff:127.0.0.1'
}

/** Normalize a client-supplied transcript into llm message blocks. */
function toMessages(history, limit) {
  if (!Array.isArray(history))
    return []
  const messages = []
  for (const item of history.slice(-limit * 2)) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant'))
      continue
    const text = typeof item.text === 'string'
      ? item.text
      : Array.isArray(item.content)
        ? item.content.filter((part) => part?.type === 'text').map((part) => part.text).join('')
        : ''
    const trimmed = text.trim()
    if (trimmed === '')
      continue
    messages.push({ role: item.role, content: [{ type: 'text', text: trimmed.slice(0, 8000) }] })
  }
  return messages
}

/** Read the model the Harness currently uses; never writes host configuration. */
/**
 * Whether a provider can serve a model name.
 *
 * The registry lookup is authoritative. A provider that declares no list still
 * accepts the name, because this bundle must stay usable on a profile whose
 * registry is sparse.
 */
function modelAccepted(harness, providerId, model) {
  const llm = harness.llm
  if (typeof model !== 'string' || model === '')
    return false
  try {
    // A registry that answers with nothing means "no such model", so the value
    // itself decides, not just the absence of an error.
    return Boolean(modelInfo(llm, providerId, model))
  }
  catch {
    return false
  }
}

function modelInfo(llm, providerId, model) {
  const resolve = llm?.resolveModelInfo
  if (typeof resolve !== 'function')
    return declaredModelInfo(llm, providerId, model)
  return resolve.call(llm, providerId, model)
}

function declaredModelInfo(llm, providerId, model) {
  const provider = llm?.listProviders?.().find(entry => entry?.id === providerId)
  const models = Array.isArray(provider?.models) ? provider.models : []
  const match = models.find(entry => (typeof entry === 'string' ? entry : entry?.id) === model)
  if (!match)
    throw new Error(`unknown model: ${model}`)
  return typeof match === 'string' ? { id: match } : match
}

/** Model ids one provider declares, used to reject a name it cannot serve. */
function knownModels(harness, providerId) {
  try {
    const provider = harness.llm?.listProviders?.().find(entry => entry?.id === providerId)
    const models = Array.isArray(provider?.models) ? provider.models : []
    return models.map(model => (typeof model === 'string' ? model : model?.id)).filter(Boolean)
  }
  catch {
    return []
  }
}

/**
 * Which provider and model a request uses.
 *
 * `trusted` marks a name this bridge owns, the panel pin or the Harness
 * selection. An untrusted name comes from a client and must exist on the
 * provider, because some clients copy the speech model id into chat and the
 * provider then answers `UNKNOWN_MODEL` with no text at all.
 */
function currentRoute(harness, modelOverride, trusted = true) {
  const llm = harness.llm
  if (!llm || typeof llm.stream !== 'function')
    return { error: 'llm-unavailable' }

  let selection
  try {
    selection = harness.defaultModel?.currentSelection?.()
  }
  catch {
    selection = undefined
  }

  if (selection?.provider && selection.model) {
    const wanted = typeof modelOverride === 'string' ? modelOverride.trim() : ''
    const declared = knownModels(harness, selection.provider)
    const accepted = trusted || wanted === '' || declared.length === 0 || declared.includes(wanted) || modelAccepted(harness, selection.provider, wanted)
    const usable = accepted ? wanted : ''
    const model = usable !== '' ? usable : selection.model
    return { llm, provider: selection.provider, model, selectionModel: selection.model, substituted: wanted !== '' && usable === '', source: 'harness' }
  }

  // Fallback for a profile whose default-model service knows nothing yet: ask
  // the provider registry for its first entry and first declared model.
  let provider
  try {
    provider = llm.listProviders?.().find((entry) => entry?.id) ?? undefined
  }
  catch {
    provider = undefined
  }
  if (!provider)
    return { error: 'no-model-selected' }

  const selectionModel = firstModelOf(provider)
  const model = selectionModel
  if (!model)
    return { error: 'no-model-selected' }
  return { llm, provider: provider.id, model, source: 'provider-registry' }
}

function firstModelOf(provider) {
  const models = provider?.models
  if (!Array.isArray(models) || models.length === 0)
    return undefined
  const first = models[0]
  if (typeof first === 'string')
    return first
  return typeof first?.id === 'string' ? first.id : undefined
}

function modelSummary(harness, modelOverride) {
  const route = currentRoute(harness, modelOverride)
  if (route.error)
    return { ok: false, error: route.error }
  let label = route.model
  try {
    const provider = harness.llm?.listProviders?.().find((entry) => entry?.id === route.provider)
    if (provider?.name)
      label = `${provider.name} · ${route.model}`
  }
  catch { /* keep the bare model id */ }
  return { ok: true, provider: route.provider, model: route.model, label, source: route.source }
}

/* ------------------------------------------------- runtime state, pet control */

/** Persistent slice: the model override and the pid this bridge started. */
function stateFileOf(config) {
  const dir = config.stateDir !== ''
    ? config.stateDir
    : (process.env.DSH_PROFILE_DIR
        ? join(process.env.DSH_PROFILE_DIR, 'airi-bridge')
        // A temp directory is cleared by the system, and the catalogue of
        // downloaded voices must survive a reboot.
        : join(homedir(), '.airi-bridge'))
  return join(dir, 'state.json')
}

export function loadState(config) {
  const file = stateFileOf(config)
  const empty = { model: config.model, asr: {}, pid: null, airi: null, voices: [], currentVoice: '', ttsStart: '', voicesDir: '', proxy: '', ffmpeg: '', updatedAt: null }
  try {
    if (!existsSync(file))
      return empty
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return {
      model: typeof parsed?.model === 'string' ? parsed.model : empty.model,
      pid: Number.isInteger(parsed?.pid) ? parsed.pid : null,
      airi: parsed?.airi && typeof parsed.airi === 'object' ? parsed.airi : null,
      // The recognizer launcher lives here; dropping it made every restart deaf.
      asr: parsed?.asr && typeof parsed.asr === 'object' ? parsed.asr : {},
      voices: Array.isArray(parsed?.voices) ? parsed.voices : [],
      currentVoice: typeof parsed?.currentVoice === 'string' ? parsed.currentVoice : '',
      ttsStart: typeof parsed?.ttsStart === 'string' ? parsed.ttsStart : '',
      voicesDir: typeof parsed?.voicesDir === 'string' ? parsed.voicesDir : '',
      proxy: typeof parsed?.proxy === 'string' ? parsed.proxy : '',
      ffmpeg: typeof parsed?.ffmpeg === 'string' ? parsed.ffmpeg : '',
      updatedAt: parsed?.updatedAt ?? null,
    }
  }
  catch {
    return empty
  }
}

function saveState(config, next) {
  const file = stateFileOf(config)
  const value = { ...next, updatedAt: new Date().toISOString() }
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, `${JSON.stringify(value, null, 2)}
`, 'utf8')
  }
  catch (error) {
    console.warn(`[airi-bridge] cannot persist state to ${file}: ${error?.message ?? error}`)
  }
  return value
}

/**
 * A log file nothing else holds open.
 *
 * A launch that already exited can leave the previous file locked on Windows,
 * and a redirection into a locked file makes `cmd` fail before it runs anything.
 */
/**
 * Copies the persisted recognizer settings into the live config.
 *
 * `loadState` returns the saved slice, but nothing merged it back before the boot
 * warm-up, so a restart always started with an empty launcher.
 */
export function applySavedAsr(config, saved) {
  if (!saved?.asr || typeof saved.asr !== 'object')
    return config
  Object.assign(config.asr, saved.asr)
  return config
}

/**
 * Splits a Windows launcher into an executable and its arguments.
 *
 * `spawn(command, { shell: true })` cannot handle a quoted executable path: cmd
 * stops at the closing quote and the trailing `-X utf8` becomes an argument of
 * nothing. Quoted segments therefore travel through argv instead of the shell.
 */
export function parseLauncher(command) {
  const parts = []
  const pattern = /"([^"]*)"|(\S+)/g
  let match
  while ((match = pattern.exec(String(command ?? ''))) !== null)
    parts.push(match[1] ?? match[2])
  return parts
}

function pickLogFile(stateDir) {
  for (let index = 0; index < 10; index += 1) {
    const candidate = join(stateDir, index === 0 ? 'airi.log' : `airi-${index}.log`)
    try {
      // A log that already reached the cap is retired instead of growing forever;
      // a long run would otherwise fill the disk and slow every write.
      if (existsSync(candidate) && statSync(candidate).size > 8 * 1024 * 1024)
        continue
      const fd = openSync(candidate, 'a')
      closeSync(fd)
      return candidate
    }
    catch {
      continue
    }
  }
  return join(stateDir, `airi-${Date.now()}.log`)
}

/** One-line description of how a child ended. */
function describeExit(code, signal) {
  if (signal)
    return `signal:${signal}`
  return `code:${code}`
}

/**
 * Resolve the command the panel saved into an executable path.
 *
 * A bare `electron` is looked up in the checkout's pnpm store, because the app
 * is started without a shell and PATH resolution does not apply.
 */
function resolveExecutable(app, config) {
  const command = app.command
  if (process.platform !== 'win32' || command === '')
    return command
  if (/^[a-z]:[\/]/i.test(command) || command.startsWith('\\'))
    return command
  const base = app.cwd || process.env.DSH_PROFILE_DIR || process.cwd()
  if (/^electron(\.exe)?$/i.test(command)) {
    const store = join(base, 'node_modules', '.pnpm')
    try {
      const hit = readdirSync(store).filter(name => name.startsWith('electron@')).sort().pop()
      if (hit) {
        const binary = join(store, hit, 'node_modules', 'electron', 'dist', 'electron.exe')
        if (existsSync(binary))
          return binary
      }
    }
    catch { /* fall through to the raw command */ }
  }
  return join(base, command)
}

/** Quote one argument for `cmd.exe /c`, which splits on spaces. *//** Quote one argument for `cmd.exe /c`, which splits on spaces. */
function quoteCommand(command, args) {
  const wrap = (value) => (/[\s"&<>|^]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)
  return [command, ...args].map(wrap).join(' ')
}

/** True when a pid still names a live process. */
function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0)
    return false
  try {
    process.kill(pid, 0)
    return true
  }
  catch {
    return false
  }
}

/**
 * Stream one conversation as SSE frames.
 *
 * `system` is passed through only when the caller supplied one, so a bridge
 * with an empty persona adds nothing to the prompt.
 */
async function streamReply(res, route, messages, system, signal) {
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  })
  const write = (frame) => res.write(`data: ${JSON.stringify(frame)}\n\n`)

  try {
    write({ type: 'start', provider: route.provider, model: route.model })
    let answer = ''
    const seen = new Set()

    for await (const chunk of route.llm.stream({
      provider: route.provider,
      model: route.model,
      ...(system ? { system } : {}),
      messages,
      signal,
    })) {
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
        seen.add(chunk.index ?? 0)
        answer += chunk.text
        write({ type: 'delta', text: chunk.text })
      }
      else if (chunk?.type === 'block-end' && chunk.block?.type === 'text') {
        const index = chunk.index ?? 0
        if (!seen.has(index) && typeof chunk.block.text === 'string') {
          answer += chunk.block.text
          write({ type: 'delta', text: chunk.block.text })
        }
      }
      else if (chunk?.type === 'finish') {
        const kind = chunk.reason?.kind
        if (kind === 'error' || kind === 'aborted') {
          const detail = chunk.reason?.failure?.message ?? chunk.reason?.failure ?? kind
          write({ type: 'error', message: String(detail) })
          res.end()
          return
        }
      }
      else if (chunk?.type === 'usage') {
        write({ type: 'usage', usage: chunk.usage ?? null })
      }
    }

    write({ type: 'done', text: answer })
    res.end()
  }
  catch (error) {
    const message = signal?.aborted ? 'aborted' : (error instanceof Error ? error.message : String(error))
    try {
      write({ type: 'error', message })
      res.end()
    }
    catch { /* client already gone */ }
  }
}

/** Non-streaming completion, used by the speaker bridge. */
async function complete(route, messages, system) {
  let answer = ''
  const seen = new Set()
  for await (const chunk of route.llm.stream({
    provider: route.provider,
    model: route.model,
    ...(system ? { system } : {}),
    messages,
  })) {
    if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
      seen.add(chunk.index ?? 0)
      answer += chunk.text
    }
    else if (chunk?.type === 'block-end' && chunk.block?.type === 'text') {
      if (!seen.has(chunk.index ?? 0))
        answer += chunk.block.text ?? ''
    }
    else if (chunk?.type === 'finish') {
      const kind = chunk.reason?.kind
      if (kind === 'error' || kind === 'aborted')
        throw new Error(String(chunk.reason?.failure?.message ?? kind))
    }
  }
  return answer.trim()
}

/* -------------------------------------------------------------------- plugin */

/**
 * Register the bridge routes.
 * @param ctx - Cordis context of the bundle row.
 * @param rawConfig - Row config from `cordis.patch.yml`.
 */
export function apply(ctx, rawConfig) {
  const config = readConfig(rawConfig)

  const harness = { llm: undefined, defaultModel: undefined }
  const resolveHarness = () => {
    if (!harness.llm)
      harness.llm = ctx.get?.('llm') ?? ctx.llm
    if (!harness.defaultModel)
      harness.defaultModel = ctx.get?.('agentDefaultModel') ?? ctx.agentDefaultModel
    return harness
  }

  // Cordis refuses a property read that a plugin did not declare, and this
  // bundle must load in a profile that has no web server at all, so the service
  // is looked up defensively instead of being added to `inject`.
  let webServer
  try {
    webServer = ctx.get?.('webServer') ?? undefined
  }
  catch {
    webServer = undefined
  }

  /**
   * A profile can load this bundle before its web server exists. Cordis then
   * rejects the later property read, so the routes are attached through
   * `ctx.inject(['webServer'], ...)` as well, and any route mounted earlier is
   * replayed once the service appears.
   */
  let routesComplete
  const attach = (server) => {
    if (!server?.register || attached)
      return
    attached = true
    webServer = server
    for (const entry of routes) {
      try {
        ctx.effect(() => server.register({ kind: 'exact', path: entry.path, handler: entry.handler }), `airi-bridge: ${entry.path}`)
      }
      catch (error) {
        console.warn(`[airi-bridge] cannot mount ${entry.path} on the Harness web server: ${error?.message ?? error}`)
      }
    }
  }
  let attached = false

  /** Runtime overrides: the control panel owns these, the config seeds them. */
  let saved = loadState(config)
  // The launcher the panel saved must reach `config` before the boot warm-up runs,
  // otherwise a cold start sees an empty command and never spawns the recognizer.
  applySavedAsr(config, saved)
  const setModel = (model) => {
    saved = saveState(config, { ...saved, model })
    return saved
  }

  /** @type {Array<{ path: string, handler: (req: any, res: any) => any }>} */
  const routes = []
  /** Route failures, so a swallowed handler error is still visible. */
  const routeFailures = []
  const recordRouteFailure = (req, res, error) => {
    const detail = { at: new Date().toISOString(), path: req.url, method: req.method, error: String(error?.message ?? error), stack: String(error?.stack ?? '').slice(0, 800) }
    routeFailures.push(detail)
    if (routeFailures.length > 20)
      routeFailures.shift()
    console.warn(`[airi-bridge] route failed: ${detail.error}`)
    try {
      sendJson(res, 500, { ok: false, error: detail.error })
    }
    catch {}
  }

  /**
   * A page on another origin must not reach the control plane.
   *
   * The loopback allow-list exists so the stage app can call the model surface;
   * it also made every local page able to spawn Electron or run a game command.
   * The browser states the relationship itself, so only that header decides.
   */
  const foreignControlCall = (req, path) => {
    if (!String(path).includes('/panel/'))
      return false
    if (req.method === 'GET' || req.method === 'OPTIONS')
      return false
    const site = req.headers?.['sec-fetch-site']
    return typeof site === 'string' && site !== 'same-origin' && site !== 'none'
  }

  const mount = (path, handler) => {
    const guarded = (req, res) => {
      if (foreignControlCall(req, path)) {
        sendJson(res, 403, { ok: false, error: 'a cross-origin page cannot use the control plane' })
        return undefined
      }
      try {
        const outcome = handler(req, res)
        if (outcome && typeof outcome.catch === 'function')
          outcome.catch(error => recordRouteFailure(req, res, error))
        return outcome
      }
      catch (error) {
        recordRouteFailure(req, res, error)
        return undefined
      }
    }
    routes.push({ path, handler: guarded })
    if (!webServer?.register)
      return
    try {
      ctx.effect(() => webServer.register({ kind: 'exact', path, handler: guarded }), `airi-bridge: ${path}`)
    }
    catch (error) {
      console.warn(`[airi-bridge] cannot mount ${path} on the Harness web server: ${error?.message ?? error}`)
    }
  }

  if (webServer?.register) {
    // Deferred: every route is replayed once the table is complete.
    routesComplete = () => attach(webServer)
  }
  try {
    ctx.inject?.(['webServer'], (webCtx) => {
      attach(webCtx.webServer ?? webCtx.get?.('webServer'))
    })
  }
  catch {
    // A profile without a web server simply keeps the standalone listener.
  }

  mount(`${ROUTE_BASE}/state`, (req, res) => {
    if (req.method !== 'GET')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    const model = modelSummary(resolveHarness(), saved.model)
    sendJson(res, 200, {
      ok: true,
      model,
      bridgeBaseUrl: `http://${config.host}:${boundPort}/v1/`,
      persona: config.persona === '' ? null : config.persona,
    })
  })

  /**
   * P0 + P1: the inner loop. It diffs two observation snapshots, and every few
   * minutes asks the same model the chat uses for two sentences about what the
   * user is doing. It never speaks — the pet reads `/inner/thoughts`.
   */
  let modelIdCache = { at: 0, id: null }
  const resolveBridgeModel = async () => {
    if (modelIdCache.id && Date.now() - modelIdCache.at < 60_000)
      return modelIdCache.id
    try {
      const list = await fetch(`http://127.0.0.1:${boundPort}${ROUTE_BASE}/models`).then(res => res.json())
      modelIdCache = { at: Date.now(), id: list?.data?.[0]?.id ?? null }
      return modelIdCache.id
    }
    catch {
      return null
    }
  }

  const inner = createInner({
    reflectMs: Number(process.env.AIRI_INNER_REFLECT_MS) || 8 * 60_000,
    pollMs: Number(process.env.AIRI_INNER_POLL_MS) || 60_000,
    ask: async ({ system, user }) => {
      const model = await resolveBridgeModel()
      if (!model)
        return ''
      const response = await fetch(`http://127.0.0.1:${boundPort}${ROUTE_BASE}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, stream: false, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
      })
      const json = await response.json().catch(() => null)
      return json?.choices?.[0]?.message?.content ?? ''
    },
  })
  const knownThoughts = inner.load()
  if (knownThoughts)
    console.info(`[airi-bridge] restored ${knownThoughts} earlier thoughts`)
  inner.start()
  try {
    ctx.effect(() => () => inner.stop(), 'airi-bridge: inner loop')
  }
  catch {}

  mount(`${ROUTE_BASE}/inner/state`, (req, res) => {
    sendJson(res, 200, { ok: true, ...inner.state() })
  })

  mount(`${ROUTE_BASE}/inner/thoughts`, (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.get('limit')) || 20))
    sendJson(res, 200, { ok: true, thoughts: inner.recent(limit), state: inner.state() })
  })

  /** Manual poke, useful while tuning the prompt. */
  mount(`${ROUTE_BASE}/inner/tick`, async (req, res) => {
    const outcome = await inner.tick()
    sendJson(res, 200, { ok: true, observed: outcome.observed, thought: outcome.thought, state: inner.state() })
  })

  /** The stage app reports whether the screen is off, so reflection can lean on disk only. */
  mount(`${ROUTE_BASE}/inner/screen`, async (req, res) => {
    const query = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams
    inner.setScreenPaused(query.get('active') === '0')
    sendJson(res, 200, { ok: true, ...inner.state() })
  })

  /**
   * Ambient, read-only observation. The pet polls this to know what changed on
   * the machine lately: files with fresh mtimes, processes started recently and
   * whatever is on the clipboard. Results are cached because the PowerShell
   * probe costs a few seconds.
   */
  let observeCache = { at: 0, value: null }
  mount(`${ROUTE_BASE}/observe/snapshot`, async (req, res) => {
    const query = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams
    const horizon = Math.min(1440, Math.max(10, Number(query.get('horizon')) || 240))
    const fresh = query.get('fresh') === '1'
    if (!fresh && observeCache.value && Date.now() - observeCache.at < 30_000) {
      sendJson(res, 200, { ok: true, cached: true, ...observeCache.value })
      return
    }
    const value = await observeSnapshot({ horizon })
    observeCache = { at: Date.now(), value }
    sendJson(res, 200, { ok: true, cached: false, ...value })
  })

  mount(`${ROUTE_BASE}/models`, (req, res) => {
    if (req.method !== 'GET')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    const current = modelSummary(resolveHarness(), saved.model)
    let providers = []
    try {
      providers = (harness.llm?.listProviders?.() ?? []).map((entry) => ({
        id: entry?.id,
        name: entry?.name ?? entry?.id,
        models: Array.isArray(entry?.models)
          ? entry.models.map((model) => (typeof model === 'string' ? model : model?.id)).filter(Boolean)
          : [],
      }))
    }
    catch { /* registry stays empty */ }
    sendJson(res, 200, { ok: true, current, providers })
  })

  mount(`${ROUTE_BASE}/chat`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })

    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }

    const messages = toMessages(body?.history, config.maxHistory)
    if (messages.length === 0 || messages[messages.length - 1].role !== 'user')
      return sendJson(res, 400, { ok: false, error: 'last-message-must-be-user' })

    const route = currentRoute(resolveHarness(), saved.model)
    if (route.error)
      return sendJson(res, 503, { ok: false, error: route.error })

    const controller = new AbortController()
    res.on('close', () => controller.abort())
    const system = typeof body?.persona === 'string' && body.persona.trim() !== ''
      ? body.persona.trim()
      : config.persona
    await streamReply(res, route, messages, system, controller.signal)
  })

  mount(`${ROUTE_BASE}/voice`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    if (config.bridgeLoopbackOnly && !isLoopback(req))
      return sendJson(res, 403, { ok: false, error: 'loopback-only' })
    if (config.bridgeToken !== '' && req.headers['x-airi-dsh-token'] !== config.bridgeToken)
      return sendJson(res, 401, { ok: false, error: 'bad-token' })

    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }

    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    if (text === '')
      return sendJson(res, 400, { ok: false, error: 'empty-text' })

    const route = currentRoute(resolveHarness(), saved.model)
    if (route.error)
      return sendJson(res, 503, { ok: false, error: route.error })

    // The speaker keeps its own persona setting; the bridge adds none.
    const system = typeof body?.persona === 'string' && body.persona.trim() !== ''
      ? body.persona.trim()
      : config.persona

    try {
      const reply = await complete(route, toMessages([{ role: 'user', text }], config.maxHistory), system)
      sendJson(res, 200, { ok: true, reply, provider: route.provider, model: route.model })
    }
    catch (error) {
      sendJson(res, 502, { ok: false, error: error instanceof Error ? error.message : String(error) })
    }
  })

  // Local process control for the stage app. A bridge without a configured
  // command stays passive: it never spawns anything on its own.
  let petChild
  /**
   * Launch settings, with a value the panel saved winning over the static row
   * config so a checkout path never has to live in the repository.
   */
  const airiConfig = () => {
    const merged = { ...config.airi, ...saved.airi }
    merged.args = Array.isArray(merged.args) ? merged.args.filter((item) => typeof item === 'string') : []
    merged.cwd = typeof merged.cwd === 'string' ? merged.cwd : ''
    merged.command = typeof merged.command === 'string' ? merged.command : ''
    merged.enabled = merged.command !== '' && merged.enabled !== false
    return merged
  }

  const petLivePid = () => {
    if (petChild && petChild.exitCode === null && petChild.pid)
      return petChild.pid
    if (isAlive(saved.pid))
      return saved.pid
    return null
  }

  const petStatus = () => {
    const pid = petLivePid()
    const app = airiConfig()
    return {
      enabled: app.enabled,
      running: pid !== null,
      pid,
      command: app.command || null,
      args: app.args,
      cwd: app.cwd || null,
    }
  }

  /** The pid listening on a TCP port, or null when the port is free. */
  const listenerPid = async (port) => {
    try {
      const { stdout } = await promisify(execFile)('netstat', ['-ano', '-p', 'TCP'], { timeout: 15000 })
      const hit = stdout
        .split(String.fromCharCode(10))
        .find(line => line.includes(':' + port + ' ') && /LISTENING/i.test(line))
      const pid = hit?.trim().split(/[ ]+/).pop()
      return pid && pid !== '0' ? Number(pid) : null
    }
    catch {
      return null
    }
  }

  /** A debug port that no other process holds, so tooling never talks to a stale app. */
  const freeDebugPort = async (wanted) => {
    for (let port = wanted; port < wanted + 20; port += 1) {
      if ((await listenerPid(port)) === null)
        return port
    }
    return wanted
  }

  const startPet = async () => {
    const app = airiConfig()
    if (petLivePid() !== null)
      return { ok: true, already: true }
    // A pet the panel did not start still owns the window and the debug port.
    // Adopting it beats launching a second copy that silently quits on the
    // single-instance lock.
    const debugArg = app.args.find(arg => arg.startsWith('--remote-debugging-port='))
    const wantedPort = debugArg ? Number(debugArg.split('=')[1]) : null
    if (wantedPort) {
      const holder = await listenerPid(wantedPort)
      // A restart kills the old window and then asks to start again: the port
      // outlives the process for a moment, and adopting that corpse leaves the
      // user with no pet at all.
      if (holder !== null && isAlive(holder) && holder !== saved.pid)
        return { ok: true, already: true, pid: holder, debugPort: wantedPort }
    }
    if (!app.enabled)
      throw new Error('airi-command-not-configured')

    const stateDir = dirname(stateFileOf(config))
    mkdirSync(stateDir, { recursive: true })
    const logFile = pickLogFile(stateDir)
    const env = { ...process.env }
    // The launched app downloads models at runtime, and it does not inherit a
    // system proxy, so the panel can pass one in.
    if (app.proxy)
      Object.assign(env, { HTTP_PROXY: app.proxy, HTTPS_PROXY: app.proxy, http_proxy: app.proxy, https_proxy: app.proxy })
    // Electron refuses to expose its own module when this is inherited.
    delete env.ELECTRON_RUN_AS_NODE

    // The executable is started directly, with piped output like the desktop
    // pet does: a detached child without pipes is reaped by the host.
    // An async stream keeps the host event loop free: a synchronous write blocks
    // every bridge route while the disk answers, and the child then blocks on its
    // full pipe, which freezes both processes.
    const logStream = createWriteStream(logFile, { flags: 'a' })
    logStream.on('error', () => {})
    // A heap cap or in-process GPU, saved by an older panel session, stalls the
    // whole app: the main process collects garbage on its own thread.
    const args = app.args.filter(arg => !arg.startsWith('--js-flags') && arg !== '--in-process-gpu')
    let debugPort = wantedPort
    if (debugArg) {
      // An occupied port would leave the new window without a debugging endpoint.
      debugPort = await freeDebugPort(wantedPort)
      const index = args.indexOf(debugArg)
      args[index] = '--remote-debugging-port=' + debugPort
    }
    const child = spawn(resolveExecutable(app, config), args, {
      cwd: app.cwd || undefined,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    child.stdout?.on('data', chunk => logStream.write(chunk))
    child.stderr?.on('data', chunk => logStream.write(chunk))
    child.once('exit', (code, signal) => {
      try { logStream.end() } catch { /* already closed */ }
      if (petChild === child)
        petChild = null
      saved = saveState(config, { ...saved, pid: null, lastExit: describeExit(code, signal), lastExitAt: new Date().toISOString() })
    })

    const spawnError = await new Promise((resolve) => {
      child.once('error', resolve)
      setTimeout(() => resolve(null), 1200)
    })
    if (spawnError)
      throw new Error(`cannot start ${app.command}: ${spawnError.message}`)
    if (child.pid === undefined)
      throw new Error(`cannot start ${app.command}: no process id`)

    child.unref?.()
    petChild = child
    saved = saveState(config, { ...saved, pid: child.pid })
    return { ok: true, pid: child.pid, log: logFile, debugPort: debugPort ?? null }
  }

  const stopPet = () => {
    const pid = petLivePid()
    if (pid === null)
      return { ok: true, running: false }
    try {
      if (process.platform === 'win32')
        execFile('taskkill', ['/PID', String(pid), '/T', '/F'], () => {})
      else
        process.kill(-pid, 'SIGTERM')
    }
    catch (error) {
      console.warn(`[airi-bridge] cannot stop ${pid}: ${error?.message ?? error}`)
    }
    petChild = undefined
    saved = saveState(config, { ...saved, pid: null })
    return { ok: true, running: false }
  }

  /**
   * Providers the registry knows, plus every model id it can name.
   *
   * A provider loads its model list on demand, so the registry often reports an
   * empty array. The panel therefore accepts a typed id as well as a listed one.
   */
  const modelChoices = () => {
    const llm = harness.llm
    const choices = []
    let providers = []
    try {
      providers = typeof llm?.listProviders === 'function' ? (llm.listProviders() ?? []) : []
    }
    catch {
      providers = []
    }
    for (const provider of providers) {
      const providerName = provider?.name ?? provider?.id
      for (const model of Array.isArray(provider?.models) ? provider.models : []) {
        const id = typeof model === 'string' ? model : model?.id
        if (id)
          choices.push({ id, label: providerName ? `${providerName} · ${id}` : id, provider: provider?.id ?? null })
      }
    }
    return { providers: providers.map((entry) => ({ id: entry?.id ?? null, name: entry?.name ?? entry?.id ?? null })), choices }
  }

  const readSaved = () => saved
  const writeSaved = (patch) => {
    saved = saveState(config, { ...saved, ...patch })
    return saved
  }
  const catalog = createCatalog({ readState: readSaved, writeState: writeSaved })
  const speech = createSpeech({ config, catalog })
  const asr = createAsr({ config })
  const factorio = createFactorio({ config, log: message => console.warn(`[airi-bridge] ${message}`), store: { read: readSaved, write: writeSaved } })

  /**
   * The backend is a separate process on this machine. The panel stores the
   * command that starts it, and a speech request starts it on demand instead of
   * failing with an empty voice, so a restarted machine recovers by itself.
   */
  const ttsStartCommand = () => String(saved.ttsStart ?? config.tts.startCommand ?? '').trim()
  const idleStopMs = () => {
    const minutes = Number.isFinite(saved.idleStopMinutes) ? saved.idleStopMinutes : config.tts.idleStopMinutes
    return Math.max(0, minutes) * 60000
  }
  let ttsStarting = null
  /** Process this bridge started, so an operator's own server is never stopped. */
  let ttsChild = null
  let ttsLastUse = Date.now()
  const waitTts = async (deadline) => {
    for (;;) {
      const health = await speech.health()
      if (health?.reachable || Date.now() >= deadline)
        return health
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  }
  const stopTts = async (force = false) => {
    const child = ttsChild
    ttsChild = null
    if (!child?.pid) {
      if (!force)
        return false
      // A backend the operator started is still stoppable from the panel.
      const port = Number(new URL(config.tts.baseUrl).port || 80)
      try {
        const { stdout } = await promisify(execFile)('netstat', ['-ano', '-p', 'TCP'], { timeout: 15000 })
        const hit = stdout.split(String.fromCharCode(10)).find(line => line.includes(':' + port + ' ') && /LISTENING/i.test(line))
        const pid = hit?.trim().split(/[ ]+/).pop()
        if (!pid || pid === '0')
          return false
        await promisify(execFile)('taskkill', ['/PID', pid, '/T', '/F'], { timeout: 30000 })
        console.info(`[airi-bridge] stopped the TTS backend on port ${port} (pid ${pid})`)
        return true
      }
      catch (error) {
        console.warn(`[airi-bridge] cannot stop the TTS backend: ${error?.message ?? error}`)
        return false
      }
    }
    try {
      // The command runs through a shell, so the whole tree goes down.
      if (process.platform === 'win32')
        await promisify(execFile)('taskkill', ['/PID', String(child.pid), '/T', '/F'], { timeout: 30000 })
      else
        process.kill(child.pid, 'SIGTERM')
      console.info('[airi-bridge] stopped the idle TTS backend')
      return true
    }
    catch (error) {
      console.warn(`[airi-bridge] cannot stop the TTS backend: ${error?.message ?? error}`)
      return false
    }
  }

  const ensureTts = async () => {
    ttsLastUse = Date.now()
    const health = await speech.health()
    if (!health?.enabled || health.reachable)
      return health
    const command = ttsStartCommand()
    // Recognition and synthesis share one process, so an empty synthesizer
    // launcher means the recognizer launcher is the only way to bring speech up.
    // Without this the panel's start button and the idle restart do nothing.
    if (command === '') {
      if (String(config.asr.startCommand ?? '').trim() === '')
        return health
      return await ensureAsr(90000)
    }
    if (ttsStarting)
      return await ttsStarting
    ttsStarting = (async () => {
      try {
        // On Windows `detached: true` gives the child its own console window, so a
        const child = spawn(command, { shell: true, stdio: 'ignore', windowsHide: true })
        child.unref()
        ttsChild = child
        console.info(`[airi-bridge] starting the TTS backend: ${command}`)
      }
      catch (error) {
        console.warn(`[airi-bridge] cannot start the TTS backend: ${error?.message ?? error}`)
      }
      const result = await waitTts(Date.now() + config.tts.startTimeoutMs)
      ttsStarting = null
      return result
    })()
    return await ttsStarting
  }

  /** Launch the backend but never hold the request longer than the caller allows. */
  const ensureTtsWithin = async (ms) => {
    let timer
    const fallback = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), ms)
      timer.unref?.()
    })
    try {
      return await Promise.race([ensureTts(), fallback])
    }
    finally {
      if (timer)
        clearTimeout(timer)
    }
  }

  /**
   * Start the ASR service at most once, and never while it is still booting.
   *
   * Every spawn loads 881 MB of weights onto the GPU. Two at once exhaust the
   * card and the whole desktop stops answering, so a second caller waits for
   * the first attempt instead of starting its own.
   */
  let asrStartJob = null
  let asrStartAt = 0
  const ASR_START_COOLDOWN_MS = 60000

  const waitForAsr = async (first, deadlineMs) => {
    const deadline = Date.now() + deadlineMs
    let health = first
    for (;;) {
      if (health.reachable || Date.now() >= deadline)
        return health
      await new Promise(resolve => setTimeout(resolve, 700))
      health = await asr.health()
      if (!health.enabled)
        return health
    }
  }

  const ensureAsr = async (deadlineMs) => {
    const health = await asr.health()
    if (!health.enabled || health.reachable)
      return health
    // The socket answered `ready: false`, so the weights are loading: wait it out.
    // A probe that timed out must fall through instead, or a busy service turns
    // every utterance into a twenty-second stall.
    if (health.ready === false && health.listening)
      return waitForAsr(health, deadlineMs)
    if (asrStartJob !== null)
      return asrStartJob
    const command = String(config.asr.startCommand ?? '').trim()
    if (command === '')
      return health
    if (Date.now() - asrStartAt < ASR_START_COOLDOWN_MS)
      return health
    asrStartAt = Date.now()
    asrStartJob = (async () => {
      try {
        const [file, ...args] = parseLauncher(command)
        if (!file)
          return health
        // The second token is the script, so the service starts in its own folder
        // and finds its relative weights and voices.
        const script = args.find(arg => /\.py$/i.test(arg) && !arg.startsWith('-'))
        const child = spawn(file, args, {
          stdio: 'ignore',
          windowsHide: true,
          cwd: script ? dirname(script) : process.cwd(),
          detached: false,
        })
        child.on('error', error => log(`[airi-bridge] cannot start the ASR service: ${error?.message ?? error}`))
        child.unref()
      }
      catch (error) {
        log(`[airi-bridge] cannot start the ASR service: ${error?.message ?? error}`)
        return health
      }
      return waitForAsr(health, deadlineMs)
    })()
    try {
      return await asrStartJob
    }
    finally {
      asrStartJob = null
    }
  }

  /**
   * Brings the speech service up when a client connects.
   *
   * The pet asks for `/health` first, so this hook makes the recognizer start with
   * the pet instead of with the first utterance. The start cooldown inside
   * `ensureAsr` keeps a polling client from spawning a second copy.
   */
  const warmAsrOnConnect = () => {
    if ((config.asr.backend ?? 'funasr') === 'off' || String(config.asr.startCommand ?? '').trim() === '')
      return
    asr.health().then((health) => {
      if (!health.enabled || health.reachable || health.listening)
        return
      void ensureAsr(45000).catch(error => log(`[airi-bridge] cannot warm the ASR service: ${error?.message ?? error}`))
    }).catch(() => {})
  }

  const uiState = () => ({
    ok: true,
    version: PACKAGE_VERSION,
    ...(versionDrift() === null ? {} : { versionDrift: versionDrift() }),
    model: saved.model,
    providers: modelChoices().providers,
    models: modelChoices().choices,
    current: modelSummary(resolveHarness(), saved.model),
    persona: config.persona === '' ? null : config.persona,
    bridgeBaseUrl: `http://${config.host}:${boundPort}/v1/`,
    airi: petStatus(),
    tts: {
      backend: config.tts.backend,
      baseUrl: config.tts.baseUrl,
      voice: catalog.current()?.id ?? null,
      startCommand: ttsStartCommand(),
    },
  })

  /**
   * Answer the preflight of a browser page and mark every reply with its origin.
   * A route writes its own headers, so they arrive as `setHeader` before that.
   */
  const withCors = handler => (req, res) => {
    const cors = corsHeaders(req, config.allowedOrigins)
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors ?? {})
      res.end()
      return
    }
    if (cors) {
      for (const [key, value] of Object.entries(cors))
        res.setHeader(key, value)
    }
    return handler(req, res)
  }

  // The panel is a Harness settings slot, so these routes carry JSON only.
  mount(`${ROUTE_BASE}/panel/state`, (req, res) => {
    if (req.method !== 'GET')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    sendJson(res, 200, uiState())
  })

  mount(`${ROUTE_BASE}/panel/model`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    const requested = typeof body?.model === 'string' ? body.model.trim() : ''
    setModel(requested)
    sendJson(res, 200, uiState())
  })

  mount(`${ROUTE_BASE}/panel/airi`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    const action = body?.action
    if (action === 'configure') {
      const command = typeof body?.command === 'string' ? body.command.trim() : ''
      if (command === '')
        return sendJson(res, 400, { ok: false, error: 'empty-command' })
      const args = Array.isArray(body?.args) ? body.args.filter((item) => typeof item === 'string') : []
      const cwd = typeof body?.cwd === 'string' ? body.cwd.trim() : ''
      const proxy = typeof body?.proxy === 'string' ? body.proxy.trim() : (saved.airi?.proxy ?? '')
      saved = saveState(config, { ...saved, airi: { enabled: true, command, args, cwd, proxy, source: 'panel' } })
      return sendJson(res, 200, uiState())
    }

    try {
      if (action === 'start')
        await startPet()
      else if (action === 'stop')
        stopPet()
      else if (action === 'restart') {
        stopPet()
        // The app holds a single-instance lock, so a new launch must wait until the old process is gone.
        const deadline = Date.now() + 15000
        while (Date.now() < deadline) {
          const port = saved.airi?.args?.find(arg => arg.startsWith('--remote-debugging-port='))
          const busy = port ? await listenerPid(Number(port.split('=')[1])) : null
          if (!(saved.pid && isAlive(saved.pid)) && busy === null)
            break
          await new Promise((resolve) => setTimeout(resolve, 300))
        }
        await startPet()
      }
      else
        return sendJson(res, 400, { ok: false, error: 'unknown-action' })
    }
    catch (error) {
      return sendJson(res, 409, { ok: false, error: error instanceof Error ? error.message : String(error) })
    }
    await new Promise((resolve) => setTimeout(resolve, 300))
    sendJson(res, 200, uiState())
  })

  /** The catalogue scans disk and a remote index, so a page render must not pay for it. */
  const voicesCache = new Map()
  const VOICES_TTL_MS = 60_000
  mount(`${ROUTE_BASE}/panel/voices`, async (req, res) => {
    if (req.method !== 'GET')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let query
    try {
      query = new URL(req.url, 'http://127.0.0.1').searchParams
    }
    catch {
      return sendJson(res, 400, { ok: false, error: 'bad-url' })
    }
    const source = query.get('source') ?? 'all'
    if (source !== 'all' && source !== 'local' && source !== 'huggingface')
      return sendJson(res, 400, { ok: false, error: 'unknown-source' })
    const q = query.get('q') ?? ''
    const key = `${source}|${q}`
    const now = Date.now()
    const hit = voicesCache.get(key)
    if (hit && now - hit.at < VOICES_TTL_MS)
      return sendJson(res, 200, { ok: true, current: catalog.current()?.id ?? null, source, items: hit.items, cached: true })
    const items = await catalog.list({ q, source })
    voicesCache.set(key, { at: now, items })
    sendJson(res, 200, { ok: true, current: catalog.current()?.id ?? null, source, items })
  })

  /** Imported weights are large, so one job at a time and a polled report. */
  let importJob = null
  const voicesDir = () => {
    const savedDir = typeof saved.voicesDir === 'string' ? saved.voicesDir.trim() : ''
    if (savedDir !== '')
      return savedDir
    return config.tts.voicesDir !== '' ? config.tts.voicesDir : join(dirname(stateFileOf(config)), 'voices')
  }
  const downloadProxy = () => {
    const savedProxy = typeof saved.proxy === 'string' ? saved.proxy.trim() : ''
    return savedProxy !== '' ? savedProxy : config.tts.proxy
  }
  const ffmpegBin = () => {
    const savedFfmpeg = typeof saved.ffmpeg === 'string' ? saved.ffmpeg.trim() : ''
    return savedFfmpeg !== '' ? savedFfmpeg : config.tts.ffmpeg
  }

  mount(`${ROUTE_BASE}/panel/voice/config`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    const patch = {}
    if (typeof body?.voicesDir === 'string')
      patch.voicesDir = body.voicesDir.trim()
    if (typeof body?.proxy === 'string')
      patch.proxy = body.proxy.trim()
    if (typeof body?.ffmpeg === 'string')
      patch.ffmpeg = body.ffmpeg.trim()
    saved = saveState(config, { ...saved, ...patch })
    sendJson(res, 200, { ok: true, dir: voicesDir(), proxy: downloadProxy(), ffmpeg: ffmpegBin() })
  })

  mount(`${ROUTE_BASE}/panel/voice/import`, async (req, res) => {
    if (req.method === 'GET')
      return sendJson(res, 200, { ok: true, job: importJob, dir: voicesDir(), proxy: downloadProxy(), ffmpeg: ffmpegBin() })
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    const repo = typeof body?.repo === 'string' ? body.repo.trim() : ''
    if (repo === '')
      return sendJson(res, 400, { ok: false, error: 'repo-required' })
    if (importJob && importJob.phase !== 'done' && importJob.phase !== 'failed')
      return sendJson(res, 409, { ok: false, error: 'an import is already running', job: importJob })
    const job = { repo, phase: 'listing', startedAt: Date.now() }
    importJob = job
    const dir = voicesDir()
    void catalog.import(repo, dir, report => Object.assign(job, report), { proxy: downloadProxy(), ffmpeg: ffmpegBin() })
      .then(entry => Object.assign(job, { phase: 'done', voice: entry, dir }))
      .catch(error => Object.assign(job, { phase: 'failed', error: error?.message ?? String(error) }))
    sendJson(res, 202, { ok: true, job })
  })

  mount(`${ROUTE_BASE}/panel/voice`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    try {
      if (typeof body?.id === 'string' && body.id !== '') {
        catalog.select(body.id)
      }
      else if (body?.voice && typeof body.voice === 'object') {
        catalog.save(body.voice)
      }
      else {
        return sendJson(res, 400, { ok: false, error: 'empty-voice' })
      }
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) })
    }
    sendJson(res, 200, { ok: true, current: catalog.current()?.id ?? null, tts: await speech.health() })
  })

  mount(`${ROUTE_BASE}/panel/tts`, async (req, res) => {
    if (req.method !== 'GET')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    sendJson(res, 200, { ok: true, tts: await speech.health(), config: { backend: config.tts.backend, baseUrl: config.tts.baseUrl, textLang: config.tts.textLang, keepWarm: config.tts.keepWarm !== false } })
  })

  // OpenAI-compatible surface: any OpenAI client reaches the Harness model
  // through one base URL, so no client keeps its own provider settings.
  /** Last chat calls, so an empty reply can be traced without a debugger. */
  const chatTrace = []
  const openAiDeps = {
    resolveRoute: (modelOverride) => {
      const clientModel = typeof modelOverride === 'string' ? modelOverride.trim() : ''
      const route = clientModel === ''
        ? currentRoute(resolveHarness(), saved.model)
        : currentRoute(resolveHarness(), clientModel, false)
      if (route.error)
        return route
      return {
        ...route,
        record: (info) => {
          chatTrace.push({ at: new Date().toISOString(), ...info })
          if (chatTrace.length > 20)
            chatTrace.shift()
        },
      }
    },
    persona: config.persona,
    allowedOrigins: config.allowedOrigins,
  }


  // Local probes for the pet's eyes and ears; no model call is involved.
  const media = createMedia({ config, log: message => console.warn(`[airi-bridge] ${message}`) })

  // The tools a turn may call: the game, the screen, the memory file.
  const sessionTools = createSessionTools({
    factorio,
    media,
    log: message => console.warn(`[airi-bridge] ${message}`),
  })

  // A caller that keeps a conversation open sends transcript chunks and reads
  // one event stream back. The model work stays on the Harness.
  const sessions = createSessionService({
    resolveRoute: openAiDeps.resolveRoute,
    runTurn,
    persona: config.persona,
    tools: sessionTools,
    memoryText: () => {
      try {
        return existsSync(sessionTools.memoryFile) ? readFileSync(sessionTools.memoryFile, 'utf8') : ''
      }
      catch {
        return ''
      }
    },
    log: message => console.warn(`[airi-bridge] ${message}`),
  })
  ctx.effect(() => () => sessions.close())
  mount(`${ROUTE_BASE}/v1/models`, createModels(openAiDeps))
  mount(`${ROUTE_BASE}/v1/chat/completions`, createChatCompletions(openAiDeps))
  const webSearch = createSearch({ log: message => console.warn(`[airi-bridge] search: ${message}`) })
  mount(`${ROUTE_BASE}/v1/search`, withCors(async (req, res) => {
    if (req.method === 'OPTIONS')
      return sendJson(res, 204, {})
    let query = ''
    let count = 8
    if (req.method === 'POST') {
      const body = await readBody(req).catch(() => ({}))
      query = String(body?.query ?? body?.q ?? '')
      count = Math.min(20, Math.max(1, Number(body?.max_results ?? body?.count) || 8))
    }
    else {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      query = url.searchParams.get('q') ?? url.searchParams.get('query') ?? ''
      count = Math.min(20, Math.max(1, Number(url.searchParams.get('count')) || 8))
    }
    const result = await webSearch.search(query, { count })
    return sendJson(res, 200, { query: result.query, results: result.results })
  }))

  /** Recent transcription attempts: the clip size, the wait, and the text. */
  const asrRecent = []
  const recordAsr = entry => {
    note('asr', { bytes: entry.bytes, ms: entry.ms, text: entry.text?.slice(0, 40), error: entry.error })
    asrRecent.push({ at: new Date().toISOString(), ...entry })
    if (asrRecent.length > 12)
      asrRecent.shift()
  }

  mount(`${ROUTE_BASE}/v1/audio/transcriptions`, withCors(async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    const type = String(req.headers['content-type'] ?? '')
    let bytes
    let filename = 'clip.wav'
    try {
      if (type.includes('multipart/form-data')) {
        // Node's undici parses the multipart body straight off the request stream.
        const request = new Request('http://127.0.0.1/transcribe', {
          method: 'POST',
          headers: req.headers,
          body: Readable.toWeb(req),
          duplex: 'half',
        })
        const form = await request.formData()
        const file = form.get('file') ?? form.get('audio')
        if (file === null || typeof file === 'string')
          return sendJson(res, 400, { ok: false, error: 'multipart-body-needs-a-file-field' })
        bytes = Buffer.from(await file.arrayBuffer())
        if (typeof file.name === 'string' && file.name !== '')
          filename = file.name
      }
      else {
        const body = await readBody(req, 32 * 1024 * 1024)
        const encoded = String(body?.audio_base64 ?? body?.audio ?? '')
        if (encoded === '')
          return sendJson(res, 400, { ok: false, error: 'body-needs-audio_base64' })
        bytes = Buffer.from(encoded, 'base64')
        if (typeof body?.filename === 'string' && body.filename !== '')
          filename = body.filename
      }
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error?.message ?? String(error) })
    }
    if (bytes.length === 0)
      return sendJson(res, 400, { ok: false, error: 'empty-audio' })
    const startedAt = Date.now()
    try {
      // A cold service starts once and answers a few seconds later; the route
      // gives it a short window instead of failing the first utterance.
      const started = await ensureAsr(20000)
      // `reachable` only means the socket answered. The weights are still loading
      // for the first half minute, and reporting that as unreachable turns a slow
      // start into a red toast in the pet.
      const ready = started.reachable && started.ready === false
        ? await asr.waitReady(45000)
        : started
      if (!ready.reachable || ready.ready === false) {
        recordAsr({ bytes: bytes.length, ms: Date.now() - startedAt, filename, error: ready.ready === false ? 'asr-loading' : 'asr-unreachable' })
        return sendJson(res, 503, {
          ok: false,
          error: ready.ready === false ? 'asr-loading' : 'asr-unreachable',
          baseUrl: ready.baseUrl,
          retryAfterMs: ready.ready === false ? 5000 : 0,
        })
      }
      const result = await asr.transcribe(bytes, { filename })
      recordAsr({ bytes: bytes.length, ms: Date.now() - startedAt, filename, text: result.text })
      return sendJson(res, 200, { text: result.text, ms: result.ms })
    }
    catch (error) {
      recordAsr({ bytes: bytes.length, ms: Date.now() - startedAt, filename, error: error?.message ?? String(error) })
      return sendJson(res, error?.status ?? 500, { ok: false, error: error?.message ?? String(error) })
    }
  }))

  mount(`${ROUTE_BASE}/panel/asr`, async (req, res) => {
    if (req.method === 'GET') {
      const health = await asr.health()
      return sendJson(res, 200, { ok: true, config: config.asr, health, recent: asrRecent, command: config.asr.startCommand ?? '' })
    }
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    if (typeof body?.baseUrl === 'string' || typeof body?.device === 'string' || typeof body?.backend === 'string' || typeof body?.startCommand === 'string') {
      saved = saveState(config, {
        ...saved,
        asr: {
          ...saved.asr,
          ...(typeof body?.baseUrl === 'string' ? { baseUrl: body.baseUrl.trim() } : {}),
          ...(typeof body?.device === 'string' ? { device: body.device.trim() } : {}),
          ...(typeof body?.backend === 'string' ? { backend: body.backend.trim() } : {}),
          ...(typeof body?.startCommand === 'string' ? { startCommand: body.startCommand.trim() } : {}),
        },
      })
      Object.assign(config.asr, saved.asr)
    }
    const health = await asr.health()
    sendJson(res, 200, { ok: true, config: config.asr, health })
  })

  /**
   * One read for the whole speech stack. The control panel shows both services, and
   * an empty start command means `autoStart: false`, so the panel can say why a
   * service stays down instead of implying that it is broken.
   */
  mount(`${ROUTE_BASE}/panel/speech`, async (req, res) => {
    const description = async () => {
      const [asrHealth, ttsHealth] = await Promise.all([
        asr.health().catch(error => ({ enabled: false, reachable: false, error: error?.message ?? String(error) })),
        speech.health().catch(error => ({ enabled: false, reachable: false, error: error?.message ?? String(error) })),
      ])
      return {
        asr: { ...config.asr, autoStart: String(config.asr.startCommand ?? '').trim() !== '', health: asrHealth },
        tts: { ...config.tts, autoStart: ttsStartCommand() !== '', health: ttsHealth },
      }
    }
    if (req.method === 'GET')
      return sendJson(res, 200, { ok: true, ...(await description()) })
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    const next = { ...saved }
    // The two sections persist differently: recognition keeps its own record, while the
    // synthesizer stores its launcher in `ttsStart`, which is the field the older panel
    // endpoint writes and the field `ttsStartCommand()` reads first.
    if (typeof body?.asr?.startCommand === 'string')
      next.asr = { ...next.asr, startCommand: body.asr.startCommand.trim() }
    if (typeof body?.tts?.startCommand === 'string')
      next.ttsStart = body.tts.startCommand.trim()
    saved = saveState(config, next)
    if (next.asr)
      Object.assign(config.asr, next.asr)
    config.tts.startCommand = String(saved.ttsStart ?? '').trim()
    sendJson(res, 200, { ok: true, ...(await description()) })
  })

  mount(`${ROUTE_BASE}/v1/audio/speech`, withCors(async (req, res) => {
    if (req.method === 'POST') {
      const health = await speech.health()
      if (!health?.enabled)
        return sendJson(res, 503, { ok: false, error: 'tts-disabled' })
      if (!health.reachable) {
        // A cold backend gets a short launch window. Waiting for the whole start
        // budget makes every later turn queue behind a synth that cannot run, and
        // the pet looks frozen with the mouth never moving.
        const started = await ensureTtsWithin(8000)
        if (!started?.reachable)
          return sendJson(res, 503, { ok: false, error: 'tts-unreachable', baseUrl: config.tts.baseUrl })
      }
    }
    return speech.handler(req, res)
  }))

  mount(`${ROUTE_BASE}/panel/tts/config`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    const body = await readBody(req).catch(() => ({}))
    if (Number.isFinite(body?.idleStopMinutes)) {
      saved = saveState(config, { ...saved, idleStopMinutes: Math.min(1440, Math.max(0, Math.trunc(body.idleStopMinutes))) })
      console.info(`[airi-bridge] idle stop set to ${saved.idleStopMinutes} minutes`)
    }
    sendJson(res, 200, { ok: true, idleStopMinutes: Number.isFinite(saved.idleStopMinutes) ? saved.idleStopMinutes : config.tts.idleStopMinutes })
  })

  mount(`${ROUTE_BASE}/panel/tts/warm`, async (req, res) => {
    try {
      // The button exists so an operator can force the phrase before a test, which
      // is the one case the recent-sentence and busy guards must not veto.
      sendJson(res, 200, { ok: await speech.warm({ force: true }) })
    }
    catch (error) {
      sendJson(res, 200, { ok: false, error: String(error?.message ?? error) })
    }
  })

  mount(`${ROUTE_BASE}/panel/tts/stats`, async (req, res) => {
    sendJson(res, 200, { ok: true, stats: speech.stats() })
  })

  mount(`${ROUTE_BASE}/panel/tts/stop`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    const stopped = await stopTts(true)
    sendJson(res, 200, { ok: true, stopped, tts: await speech.health() })
  })

  mount(`${ROUTE_BASE}/panel/tts/start`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    if (typeof body?.command === 'string')
      saved = saveState(config, { ...saved, ttsStart: body.command.trim() })
    const health = await ensureTts()
    sendJson(res, 200, { ok: true, command: ttsStartCommand(), tts: health })
  })

  mount(`${ROUTE_BASE}/v1/audio/voices`, withCors(async (req, res) => {
    if (req.method !== 'GET')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let query
    try {
      query = new URL(req.url, 'http://127.0.0.1').searchParams
    }
    catch {
      return sendJson(res, 400, { ok: false, error: 'bad-url' })
    }
    const items = await catalog.list({ q: query.get('q') ?? '', source: query.get('source') ?? 'all' })
    sendJson(res, 200, { ok: true, current: catalog.current()?.id ?? null, items })
  }))

  if (config.port <= 0) {
    console.info('[airi-bridge] standalone listener disabled (port 0)')
    return
  }

  // Short paths on the standalone listener, so a client configures
  // `http://127.0.0.1:5199/v1/` and nothing else.
  // Factorio control. AIRI calls these through the chat tools, so a tool call
  // becomes one HTTP request and never builds Lua itself.
  mount(`${ROUTE_BASE}/panel/factorio/state`, withCors(async (req, res) => {
    sendJson(res, 200, await factorio.state())
  }))

  mount(`${ROUTE_BASE}/panel/factorio/command`, withCors(async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    sendJson(res, 200, await factorio.command(String(body?.input ?? '')))
  }))

  mount(`${ROUTE_BASE}/panel/factorio/ops`, withCors(async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    sendJson(res, 200, await factorio.ops(body?.calls))
  }))

  mount(`${ROUTE_BASE}/panel/factorio/say`, withCors(async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    sendJson(res, 200, await factorio.say(body?.text))
  }))

  mount(`${ROUTE_BASE}/panel/factorio/config`, withCors(async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    sendJson(res, 200, { ok: true, client: factorio.saveClientOptions(body ?? {}) })
  }))

  mount(`${ROUTE_BASE}/panel/factorio/join`, withCors(async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }
    sendJson(res, 200, await factorio.join(body ?? {}))
  }))

  mount(`${ROUTE_BASE}/panel/factorio/leave`, withCors(async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    sendJson(res, 200, await factorio.leave())
  }))

  const aliases = new Map([
    ['/v1/models', `${ROUTE_BASE}/v1/models`],
    ['/v1/chat/completions', `${ROUTE_BASE}/v1/chat/completions`],
    ['/voice', `${ROUTE_BASE}/voice`],
    ['/models', `${ROUTE_BASE}/models`],
    ['/chat', `${ROUTE_BASE}/chat`],
    ['/state', `${ROUTE_BASE}/state`],
    ['/v1/audio/speech', `${ROUTE_BASE}/v1/audio/speech`],
    ['/v1/audio/voices', `${ROUTE_BASE}/v1/audio/voices`],
    ['/panel/state', `${ROUTE_BASE}/panel/state`],
    ['/panel/model', `${ROUTE_BASE}/panel/model`],
    ['/panel/airi', `${ROUTE_BASE}/panel/airi`],
    ['/panel/factorio/state', `${ROUTE_BASE}/panel/factorio/state`],
    ['/panel/factorio/command', `${ROUTE_BASE}/panel/factorio/command`],
    ['/panel/factorio/ops', `${ROUTE_BASE}/panel/factorio/ops`],
    ['/panel/factorio/say', `${ROUTE_BASE}/panel/factorio/say`],
    ['/panel/factorio/config', `${ROUTE_BASE}/panel/factorio/config`],
    ['/panel/factorio/join', `${ROUTE_BASE}/panel/factorio/join`],
    ['/panel/factorio/leave', `${ROUTE_BASE}/panel/factorio/leave`],
    ['/panel/voices', `${ROUTE_BASE}/panel/voices`],
    ['/panel/voice', `${ROUTE_BASE}/panel/voice`],
    ['/panel/tts', `${ROUTE_BASE}/panel/tts`],
    ['/panel/tts/stats', `${ROUTE_BASE}/panel/tts/stats`],
    ['/panel/tts/warm', `${ROUTE_BASE}/panel/tts/warm`],
    ['/panel/tts/start', `${ROUTE_BASE}/panel/tts/start`],
    ['/panel/tts/config', `${ROUTE_BASE}/panel/tts/config`],
    ['/panel/tts/stop', `${ROUTE_BASE}/panel/tts/stop`],
    ['/panel/voice/import', `${ROUTE_BASE}/panel/voice/import`],
    ['/panel/voice/config', `${ROUTE_BASE}/panel/voice/config`],
  ])

  const recentRequests = []
  // The route table is complete here, so a server seen at apply time can take
  // every route now, and a later arrival replays them through `attach`.
  routesComplete?.()

  // The backend holds more than a gigabyte while it waits, so an idle stop keeps
  // the machine usable and the next utterance starts it again.
  const idleWatchdog = setInterval(() => {
    const limit = idleStopMs()
    if (limit === 0 || ttsChild === null || ttsStarting !== null)
      return
    if (Date.now() - ttsLastUse < limit)
      return
    void stopTts()
  }, 60000)
  idleWatchdog.unref?.()
  ctx.effect(() => () => clearInterval(idleWatchdog))

  // A failing request leaves only a status code at the caller, so the last
  // failures keep their stacks for /debug/failures.
  const recentFailures = []

  const server = createServer((req, res) => {
    try {
      // An async handler rejects instead of throwing, and a rejection here
      // would end the app the same way a throw does.
      Promise.resolve(handleStandalone(req, res)).catch((error) => {
        console.warn(`[airi-bridge] request failed: ${error?.message ?? error}`)
        recentFailures.push({ at: new Date().toISOString(), path: req.url, origin: req.headers?.origin ?? null, error: String(error?.message ?? error), stack: String(error?.stack ?? '') })
        if (recentFailures.length > 20)
          recentFailures.splice(0, recentFailures.length - 20)
        try {
          sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
        }
        catch {}
      })
      return
    }
    catch (error) {
      // A throw here escapes into the host event loop and ends the app.
      console.warn(`[airi-bridge] request failed: ${error?.message ?? error}`)
      try {
        sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
      }
      catch {}
    }
  })

  /** The keep-open conversation: create, push a transcript chunk, read, cut. */
  const handleSession = async (req, res, id, action) => {
    const cors = corsHeaders(req, config.allowedOrigins)
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors ?? {})
      res.end()
      return
    }

    if (!id) {
      if (req.method !== 'POST')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, cors)
      const body = await readBody(req).catch(() => ({}))
      const entry = sessions.create({ system: body?.system, model: body?.model })
      return sendJson(res, 200, { ok: true, ...sessions.summary(entry) }, cors)
    }

    const entry = sessions.session(id)
    if (!entry)
      return sendJson(res, 404, { ok: false, error: 'unknown-session' }, cors)

    if (action === 'stream') {
      res.writeHead(200, {
        ...cors,
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'connection': 'keep-alive',
      })
      const blankLine = String.fromCharCode(10, 10)
      const push = event => res.write('data: ' + JSON.stringify(event) + blankLine)
      entry.listeners.add(push)
      push({ type: 'hello', ...sessions.summary(entry) })
      const beat = setInterval(() => res.write(`: ${sessions.summary(entry).state}${String.fromCharCode(10)}`), 15000)
      beat.unref?.()
      req.on('close', () => {
        clearInterval(beat)
        entry.listeners.delete(push)
      })
      return
    }

    if (action === 'input') {
      if (req.method !== 'POST')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, cors)
      const body = await readBody(req).catch(() => ({}))
      const result = await sessions.append(entry, body?.text)
      return sendJson(res, 200, { ...result, ...sessions.summary(entry) }, cors)
    }

    if (action === 'interrupt') {
      if (req.method !== 'POST')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, cors)
      return sendJson(res, 200, { ...sessions.interrupt(entry), ...sessions.summary(entry) }, cors)
    }

    return sendJson(res, 200, { ok: true, ...sessions.summary(entry) }, cors)
  }
  const handleStandalone = async (req, res) => {
    let path
    try {
      path = new URL(req.url, 'http://127.0.0.1').pathname
    }
    catch {
      return sendJson(res, 400, { ok: false, error: 'bad-url' })
    }

    if (path === '/v1/memory/profile' || path === `${ROUTE_BASE}/v1/memory/profile`) {
      const cors = corsHeaders(req, config.allowedOrigins)
      const file = sessionTools.memoryFile
      if (req.method === 'POST') {
        // The `remember` tool writes the same file. A route makes it reachable
        // from the panel, so a fact can be corrected without a chat turn.
        const body = await readBody(req).catch(() => ({}))
        const text = typeof body?.text === 'string' ? body.text.trim() : ''
        if (text === '')
          return sendJson(res, 400, { ok: false, error: 'body-needs-text' }, cors)
        const written = sessionTools.writeMemory(text)
        const stored = existsSync(file) ? readFileSync(file, 'utf8') : ''
        return sendJson(res, 200, { ok: true, written, file, text: stored }, cors)
      }
      if (req.method !== 'GET')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, cors)
      const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
      return sendJson(res, 200, { ok: true, file, text }, cors)
    }
    // AIRI talks to Ollama for vision, so the same OCR runs behind Ollama's chat
    // shape. That lets the stage app read on-screen text with no model download.
    if (path === '/api/chat' || path === `${ROUTE_BASE}/api/chat`) {
      const cors = corsHeaders(req, config.allowedOrigins)
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors ?? {})
        res.end()
        return
      }
      if (req.method !== 'POST')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, cors)
      const body = await readBody(req).catch(() => ({}))
      const messages = Array.isArray(body?.messages) ? body.messages : []
      const images = []
      for (const message of messages) {
        if (!Array.isArray(message?.images))
          continue
        for (const image of message.images) {
          if (typeof image !== 'string' || image.length === 0)
            continue
          const comma = image.indexOf(',')
          const payload = image.startsWith('data:') && comma >= 0 ? image.slice(comma + 1) : image
          images.push(Buffer.from(payload, 'base64'))
        }
      }
      const texts = []
      for (const image of images) {
        const result = await media.ocr(image)
        if (result?.ok && result.text)
          texts.push(String(result.text))
      }
      const content = texts.join('\n').trim() || (images.length > 0 ? '(这段画面里没有可识别的文字)' : '(没有收到画面)')
      return sendJson(res, 200, { model: body?.model ?? 'dsh-ocr', created_at: new Date().toISOString(), message: { role: 'assistant', content }, done: true }, cors)
    }

    // Model discovery for the OCR endpoint. AIRI validates a vision provider by
    // listing its models first, so this route has to answer before any read runs.
    if (path === '/ocr/v1/models' || path === `${ROUTE_BASE}/ocr/v1/models`) {
      const cors = corsHeaders(req, config.allowedOrigins)
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors ?? {})
        res.end()
        return
      }
      return sendJson(res, 200, {
        object: 'list',
        data: [{ id: 'dsh-ocr', object: 'model', created: Math.floor(Date.now() / 1000), owned_by: 'dsh-bridge' }],
      }, cors)
    }

    // Ollama clients probe the native routes, so answer them with the same model.
    if (path === '/api/tags' || path === `${ROUTE_BASE}/api/tags`) {
      const cors = corsHeaders(req, config.allowedOrigins)
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors ?? {})
        res.end()
        return
      }
      return sendJson(res, 200, {
        models: [{ name: 'dsh-ocr', model: 'dsh-ocr', modified_at: new Date().toISOString(), size: 0, digest: 'dsh-ocr', details: { family: 'ocr', parameter_size: '0', quantization_level: 'none' } }],
      }, cors)
    }

    if (path === '/api/version' || path === `${ROUTE_BASE}/api/version`) {
      const cors = corsHeaders(req, config.allowedOrigins)
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors ?? {})
        res.end()
        return
      }
      return sendJson(res, 200, { version: '0.0.0-dsh-ocr' }, cors)
    }

    // The same OCR behind the chat-completions shape, so any OpenAI-compatible
    // vision provider can point at this bridge and read text off the screen.
    if (path === '/ocr/v1/chat/completions' || path === `${ROUTE_BASE}/ocr/v1/chat/completions`) {
      const cors = corsHeaders(req, config.allowedOrigins)
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors ?? {})
        res.end()
        return
      }
      if (req.method !== 'POST')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, cors)
      let body
      try {
        body = await readBody(req, IMAGE_BODY_BYTES)
      }
      catch (error) {
        // The 256 KB default dropped every real screenshot, and the caller saw a
        // reset instead of a reason.
        return sendJson(res, error?.message === 'body-too-large' ? 413 : 400, { ok: false, error: error?.message ?? String(error) }, cors)
      }
      const messages = Array.isArray(body?.messages) ? body.messages : []
      const pictures = []
      for (const message of messages) {
        const parts = Array.isArray(message?.content) ? message.content : []
        for (const part of parts) {
          if (part?.type !== 'image_url')
            continue
          const raw = part?.image_url?.url ?? part?.image_url
          if (typeof raw !== 'string' || raw.length === 0)
            continue
          const comma = raw.indexOf(',')
          pictures.push(Buffer.from(raw.startsWith('data:') && comma >= 0 ? raw.slice(comma + 1) : raw, 'base64'))
        }
      }
      const texts = []
      for (const picture of pictures) {
        const result = await media.ocr(picture)
        if (result?.ok && result.text)
          texts.push(String(result.text))
      }
      const content = texts.join('\n').trim()
      return sendJson(res, 200, {
        id: `chatcmpl-ocr-${Date.now()}`,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: body?.model ?? 'dsh-ocr',
        choices: [{ index: 0, message: { role: 'assistant', content: content || '(no text on this screen)' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      }, cors)
    }

    if (path === '/v1/vision/ocr' || path === `${ROUTE_BASE}/v1/vision/ocr`) {
      const cors = corsHeaders(req, config.allowedOrigins)
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors ?? {})
        res.end()
        return
      }
      if (req.method !== 'POST')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, cors)
      let image
      try {
        if (String(req.headers['content-type'] ?? '').startsWith('image/')) {
          image = await readRaw(req)
        }
        else {
          const body = await readBody(req, IMAGE_BODY_BYTES)
          image = typeof body?.image === 'string' ? Buffer.from(body.image, 'base64') : Buffer.alloc(0)
        }
      }
      catch (error) {
        return sendJson(res, 400, { ok: false, error: error.message }, cors)
      }
      return sendJson(res, 200, await media.ocr(image), cors)
    }

    if (path === '/v1/audio/analyze' || path === `${ROUTE_BASE}/v1/audio/analyze`) {
      const cors = corsHeaders(req, config.allowedOrigins)
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors ?? {})
        res.end()
        return
      }
      if (req.method !== 'POST')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, cors)
      let body
      try {
        body = await readBody(req)
      }
      catch (error) {
        return sendJson(res, 400, { ok: false, error: error.message }, cors)
      }
      const raw = typeof body?.pcm === 'string' ? Buffer.from(body.pcm, 'base64') : Buffer.alloc(0)
      const rate = Number.isFinite(body?.sampleRate) ? Math.trunc(body.sampleRate) : 16000
      const count = Math.floor(raw.length / 2)
      const samples = new Int16Array(count)
      for (let index = 0; index < count; index++)
        samples[index] = raw.readInt16LE(index * 2)
      return sendJson(res, 200, analyzeSamples(samples, rate), cors)
    }
    const sessionPath = path.match(/^\/(?:airi-pet\/api\/)?v1\/session(?:\/([A-Za-z0-9_]+))?(?:\/(input|stream|interrupt))?$/)
    if (sessionPath)
      return handleSession(req, res, sessionPath[1], sessionPath[2] ?? '')
    if (path === '/debug/timeline') {
      return sendJson(res, 200, { ok: true, entries: timeline() })
    }
    if (path === '/debug/services') {
      // Which host services this profile actually exposes, so a reuse attempt
      // starts from an answer instead of a guess.
      const names = ['agent', 'agents', 'session', 'sessions', 'conversation', 'llm', 'agentDefaultModel', 'tools', 'skills', 'compaction', 'memory', 'mcp']
      const report = {}
      for (const name of names) {
        let value
        try {
          value = ctx.get?.(name)
        }
        catch (error) {
          report[name] = `throws: ${error?.message ?? error}`
          continue
        }
        if (!value) {
          report[name] = null
          continue
        }
        const keys = []
        for (const key in value) {
          if (keys.length >= 18)
            break
          keys.push(key)
        }
        report[name] = { type: typeof value, keys }
      }
      const wanted = new URL(req.url, 'http://127.0.0.1').searchParams.get('name')
      if (wanted) {
        // A deep read lists every own member, so a reuse attempt can name a method.
        let value
        try {
          value = ctx.get?.(wanted)
        }
        catch (error) {
          return sendJson(res, 200, { name: wanted, error: String(error?.message ?? error) })
        }
        if (!value)
          return sendJson(res, 200, { name: wanted, value: null })
        const members = {}
        for (const key of Object.getOwnPropertyNames(value)) {
          if (key === 'ctx')
            continue
          let member
          try {
            member = value[key]
          }
          catch {
            members[key] = 'unreadable'
            continue
          }
          members[key] = typeof member === 'function'
            ? `function/${String(member.length)}`
            : `${typeof member}${Array.isArray(member) ? '[]' : ''}`
        }
        return sendJson(res, 200, { name: wanted, members })
      }
      return sendJson(res, 200, { services: report })
    }
    if (path === '/debug/failures') {
      return sendJson(res, 200, { failures: recentFailures })
    }

    if (path === '/debug/failures') {
      return sendJson(res, 200, { ok: true, failures: recentFailures, routes: routeFailures })
    }
    if (path === '/debug/requests') {
      return sendJson(res, 200, { requests: recentRequests, chats: chatTrace, streams: streamStats })
    }
    recentRequests.push({ at: new Date().toISOString(), method: req.method, path, origin: req.headers?.origin ?? null })
    if (recentRequests.length > 40)
      recentRequests.splice(0, recentRequests.length - 40)

    if (path === '/' || path === '/health' || path === `${ROUTE_BASE}/health`) {
      const model = modelSummary(resolveHarness(), saved.model)
      const drift = versionDrift()
      const origin = req.headers?.origin
      const headers = origin && (config.allowedOrigins.includes(origin) || isLoopbackOrigin(origin))
        ? {
            'access-control-allow-origin': origin,
            'access-control-allow-credentials': 'true',
            'vary': 'origin',
          }
        : {}
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          ...headers,
          'access-control-allow-methods': 'GET,POST,OPTIONS',
          'access-control-allow-headers': 'content-type,authorization',
          'access-control-max-age': '600',
        })
        res.end()
        return
      }
      warmAsrOnConnect()
      const factorioHealth = await factorio.health()
      return sendJson(res, 200, {
        ok: true,
        bridge: `http://${config.host}:${boundPort}/v1/`,
        version: PACKAGE_VERSION,
        ...(drift === null ? {} : { versionDrift: drift }),
        ...model,
        factorio: factorioHealth,
      }, headers)
    }

    const target = aliases.get(path) ?? path
    const route = routes.find((entry) => entry.path === target)
      // Accept the Harness-prefixed paths on the standalone port too.
      ?? routes.find((entry) => entry.path === `${ROUTE_BASE}${path}`)

    if (!route)
      return sendJson(res, 404, { ok: false, error: 'not-found', path })

    return route.handler(req, res)
  }

  /** Port the listener actually owns, which a stale instance can move up. */
  let boundPort = config.port

  const describe = () => {
    const model = modelSummary(resolveHarness(), saved.model)
    if (model.ok)
      console.info(`[airi-bridge] serving model ${model.label}`)
    else
      console.info(`[airi-bridge] no model selected yet: ${model.error}`)
  }

  // A reload can leave the previous listener holding the port for a moment, so
  // the bridge moves to the next one instead of disappearing.
  const attemptListen = (port, attempt) => {
    server.once('error', (error) => {
      if (error?.code === 'EADDRINUSE' && attempt < 9) {
        console.warn(`[airi-bridge] port ${port} is taken, trying ${port + 1}`)
        attemptListen(port + 1, attempt + 1)
        return
      }
      console.warn(`[airi-bridge] cannot listen on ${config.host}:${port}: ${error?.message ?? error}`)
    })
    server.listen(port, config.host, () => {
      boundPort = server.address()?.port ?? port
      console.info(`[airi-bridge] OpenAI-compatible bridge: http://${config.host}:${boundPort}/v1/`)
      console.info(`[airi-bridge] control panel lives in the Harness settings, section airi-bridge`)
      describe()
    })
  }

  attemptListen(config.port, 0)

  // Warm the speech service once at boot. The first utterance after a restart
  // otherwise waits for the weights while the player is already talking, which
  // looks like a broken microphone.
  if (String(config.asr.startCommand ?? '').trim() !== '' && (config.asr.backend ?? 'funasr') !== 'off') {
    setTimeout(() => {
      ensureAsr(45000).catch(error => log(`[airi-bridge] cannot warm the ASR service: ${error?.message ?? error}`))
    }, 2500).unref?.()
  }

  // A synthesizer launcher is not the only way to bring speech up. This machine
  // runs one python process that serves both ports, so `tts.startCommand` is empty
  // and `asr.startCommand` is the launcher; `ensureTts` already falls back that way.
  // Gating the warm-up on the synthesizer command alone left both the boot warm-up
  // and the keep-warm beat switched off, which is why a cold first sentence stayed
  // at 9.3 s on a machine that has the fast path available.
  const speechLauncher = () => ttsStartCommand() !== '' || String(config.asr?.startCommand ?? '').trim() !== ''

  // Synthesis is the longer of the two cold starts, and its cost lands right
  // after the first reply, which reads as the pet ignoring the player.
  //
  // Bringing the backend up is not enough. The weights, the reference-audio
  // encoding and the solver caches all warm on the first synthesis, measured at
  // 27 s on this card, so the phrase itself is spoken here while nobody waits.
  if (speechLauncher() && config.tts.backend !== 'off') {
    setTimeout(async () => {
      try {
        const health = await speech.health()
        const ready = health?.reachable ? health : await ensureTtsWithin(90000)
        if (ready?.reachable)
          await speech.warm()
      }
      catch (error) {
        log(`[airi-bridge] cannot warm the speech service: ${error?.message ?? error}`)
      }
    }, 4000).unref?.()
  }

  // The card cools down while the player is quiet, and a cold sentence is the one
  // she is asked to speak first. Measured on this machine: a short sentence costs
  // 1.3-2.9 s when the backend saw traffic within a few minutes, and 9.3 s after
  // roughly half an hour of silence. A beat every few minutes keeps her answers
  // at the fast number, and `warm` skips the beat when the pet already spoke.
  if (speechLauncher() && config.tts.backend !== 'off' && config.tts.keepWarm !== false) {
    const intervalMs = Number(process.env.AIRI_BRIDGE_KEEP_WARM_MS ?? '') || 180000
    const beat = setInterval(async () => {
      try {
        const health = await speech.health()
        if (!health?.reachable)
          return
        // The beat counts as use: an idle stop that fires 15 minutes in would
        // freeze the backend the beat exists to keep warm, and the next sentence
        // would pay a full service start instead of a cold cache. Turning
        // `keepWarm` off, or dropping `idleStopMinutes` to a smaller number,
        // gives the card back to the machine.
        ttsLastUse = Date.now()
        await speech.warm()
      }
      catch (error) {
        log(`[airi-bridge] speech keep-warm beat failed: ${error?.message ?? error}`)
      }
    }, intervalMs)
    beat.unref?.()
    // The effect body runs when it is registered, so the disposer must be returned
    // from it. Written as `ctx.effect(() => clearInterval(beat))` this cleared the
    // timer the moment it started, and the beat never fired even once.
    ctx.effect(() => () => clearInterval(beat), 'airi-bridge: speech keep-warm')
  }

  ctx.effect(() => () => {
    try {
      server.closeAllConnections?.()
      server.close()
    }
    catch { /* already closed */ }
  }, 'airi-bridge: standalone listener')
}
