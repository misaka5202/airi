/**
 * Factorio control for the AIRI chat tools.
 *
 * The mod `autorio` exposes the operations the agent may run, and
 * `factorio-rcon-api` turns RCON into HTTP. This module is the only place that
 * knows both, so a tool call becomes one HTTP request instead of a Lua string
 * built somewhere else.
 */

import { execFileSync, spawn } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const REQUEST_TIMEOUT_MS = 15000

/** A command the tools may forward verbatim. Anything else is refused. */
const ALLOWED_PREFIX = /^(silent-command |\/c )/

function luaString(value) {
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

function luaValue(value) {
  if (typeof value === 'number' && Number.isFinite(value))
    return String(value)
  if (typeof value === 'boolean')
    return value ? 'true' : 'false'
  if (value === null || value === undefined)
    return 'nil'
  return luaString(value)
}

/** `[==[ text ]==]` with the closing sequence defused. */
function luaLongString(text) {
  return `[==[${String(text).replaceAll(']==]', ']=]=]')}]==]`
}

/** A window can appear late, so the hider keeps watching for several minutes. */
function hideWindow(pid) {
  if (!Number.isInteger(pid) || pid <= 0)
    return
  // PowerShell parses a multi line `-Command` argument badly: a here string
  // does not survive the trip, Add-Type then throws and the hider exits
  // before it hides anything. Ship the script as a file instead.
  const script = [
    "$code = @'",
    'using System;',
    'using System.Runtime.InteropServices;',
    'public class Hider {',
    '  delegate bool EnumProc(IntPtr h, IntPtr l);',
    '  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);',
    '  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);',
    '  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);',
    '  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);',
    '  public static int Hide(uint pid) {',
    '    int hidden = 0;',
    '    EnumWindows((h, l) => { uint owner; GetWindowThreadProcessId(h, out owner);',
    '      if (owner == pid && IsWindowVisible(h) && ShowWindow(h, 0)) hidden++; return true; }, IntPtr.Zero);',
    '    return hidden;',
    '  }',
    '}',
    "'@",
    'Add-Type -TypeDefinition $code',
    'for ($i = 0; $i -lt 7200; $i++) {',
    `  $n = [Hider]::Hide(${pid})`,
    '  Start-Sleep -Milliseconds 500',
    '}',
  ].join(String.fromCharCode(10))
  const dir = process.env.TEMP || process.env.TMP || '.'
  const path = join(dir, `airi-hide-${pid}.ps1`)
  try {
    writeFileSync(path, script, 'utf8')
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path], { detached: true, stdio: 'ignore', windowsHide: true })
    child.unref()
  }
  catch (error) {
    log(`cannot hide the client window: ${error?.message ?? String(error)}`)
  }
}

/** A `/c` reply carries the command echo, so the value is the last real line. */
function valueOf(output) {
  const lines = String(output ?? '')
    .split(String.fromCharCode(10))
    .map(line => line.trim())
    .filter(line => line !== '' && !line.includes('[COMMAND]') && !line.startsWith('[WARNING]'))
  return lines.length > 0 ? lines[lines.length - 1] : ''
}

export function createFactorio({ config, log, store }) {
  const settings = config.factorio ?? {}
  const base = String(settings.rconUrl ?? '').replace(/\/+$/, '')

  function enabled() {
    return settings.enabled !== false && base !== ''
  }

  /**
   * Turns a transport failure into the next step the caller can take.
   *
   * The RCON bridge reports a dropped socket two ways: as a fetch rejection and
   * as a 4xx body whose detail carries the raw winsock text. Both mean the same
   * thing to anyone reading it, so both get the same sentence.
   */
  function explain(detail, error) {
    const disconnected = /forcibly closed|ECONNREFUSED|fetch failed|socket hang up|ECONNRESET/iu.test(detail)
    if (disconnected)
      return 'the Factorio bridge is not connected: start the game, then restart factorio-rcon-api'
    if (error?.name === 'TimeoutError')
      return 'the game did not answer in time'
    return detail
  }

  async function rawCommand(input, timeoutMs = REQUEST_TIMEOUT_MS) {
    if (!enabled())
      return { ok: false, error: 'the Factorio bridge is disabled' }

    if (!ALLOWED_PREFIX.test(input))
      return { ok: false, error: 'a command must start with "silent-command " or "/c "' }

    try {
      const response = await fetch(`${base}/api/v2/factorio/console/command/raw`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ input }),
        signal: AbortSignal.timeout(timeoutMs),
      })

      const body = await response.json().catch(() => null)
      if (!response.ok) {
        const detail = body?.errors?.[0]?.detail ?? `HTTP ${response.status}`
        return { ok: false, error: explain(detail) }
      }

      return { ok: true, output: typeof body?.output === 'string' ? body.output : '' }
    }
    catch (error) {
      log?.(`[factorio] command failed: ${error?.message ?? error}`)
      const detail = String(error?.message ?? error)
      return { ok: false, error: explain(detail, error) }
    }
  }

  /**
   * Run operations through the mod. Each call names a function and its
   * arguments, so a tool never assembles Lua by hand.
   */
  async function ops(calls) {
    const list = Array.isArray(calls) ? calls.slice(0, 6) : []
    if (list.length === 0)
      return { ok: false, error: 'no operation was given' }

    const results = []
    for (const call of list) {
      const name = typeof call?.fn === 'string' ? call.fn.trim() : ''
      if (name === '' || !/^[a-z0-9_]+$/.test(name)) {
        results.push({ fn: name, ok: false, error: 'invalid operation name' })
        continue
      }

      const args = Array.isArray(call?.args) ? call.args : []
      const input = `silent-command remote.call("autorio_operations", ${luaString(name)}${args.map(a => `, ${luaValue(a)}`).join('')})`
      const result = await rawCommand(input)
      results.push({ fn: name, ok: result.ok, ...(result.ok ? {} : { error: result.error }) })
      if (!result.ok)
        break
    }

    return { ok: results.every(r => r.ok), results }
  }

  /** Say a line in the game chat. */
  async function say(text) {
    const value = String(text ?? '').trim()
    if (value === '')
      return { ok: false, error: 'nothing to say' }
    return rawCommand(`silent-command remote.call("autorio_tools", "say", ${luaLongString(value)})`)
  }

  /**
   * Read the players and the agent inventory.
   *
   * `silent-command` swallows `rcon.print`, so a read has to go through `/c`,
   * which the game echoes into chat. Reads are on demand and rare.
   */
  async function state() {
    if (!enabled())
      return { ok: false, error: 'the Factorio bridge is disabled' }

    const players = await rawCommand('/c for i,p in pairs(game.players) do rcon.print("P"..i.."="..p.name.."/"..tostring(p.connected)) end')
    if (!players.ok)
      return players

    const parsed = (players.output ?? '')
      .split('\n')
      .map(line => line.trim())
      .filter(line => /^P\d+=/.test(line))
      .map(entry => {
        const [, index, name, connected] = entry.match(/^P(\d+)=(.*)\/(true|false)$/) ?? []
        return { index: Number(index), name, connected: connected === 'true' }
      })
      .filter(player => Number.isInteger(player.index))

    // An unnamed player is the idle client the room runs for the agent, so it
    // beats the save's own player even while it is reconnecting.
    const agent = parsed.find(player => player.connected)
      ?? parsed.find(player => player.name === '')
      ?? parsed[0]
    const connectedIndex = agent?.index ?? null

    const inventory = await rawCommand(`/c rcon.print(serpent.line(remote.call("autorio_tools", "get_inventory_items", ${connectedIndex ?? 1})))`)
    return {
      ok: true,
      players: parsed,
      agentIndex: connectedIndex ?? (parsed[0]?.index ?? 1),
      inventory: inventory.ok ? valueOf(inventory.output) : '',
      client: await presence(),
    }
  }

  async function health(timeoutMs = 800) {
    if (!enabled())
      return { enabled: false, reachable: false }
    const probe = await rawCommand('/c rcon.print(1)', timeoutMs)
    return { enabled: true, reachable: probe.ok }
  }

  const client = settings.client ?? {}
  const memory = { pid: 0, address: '' }

  function clientState() {
    const saved = typeof store?.read === 'function' ? (store.read().factorioClient ?? {}) : memory
    return { pid: Number(saved.pid ?? 0) || 0, address: String(saved.address ?? '') }
  }

  /**
   * Reinstalling the bundle drops the saved panel options, and a join that then
   * answers "set the client executable" is a dead end for a user who already
   * did it once. Fall back to the environment and to the usual Factorio
   * locations before reporting the option missing.
   */
  function clientDefaults() {
    const appData = process.env.APPDATA ?? ''
    return {
      exe: process.env.FACTORIO_EXE ?? 'D:/Games/Factorio/bin/x64/factorio.exe',
      config: process.env.FACTORIO_CONFIG ?? (appData === '' ? '' : join(appData, 'Factorio', 'config', 'config.ini')),
      modDirectory: process.env.FACTORIO_MODS ?? (appData === '' ? '' : join(appData, 'Factorio', 'mods')),
    }
  }

  /** The panel keeps the executable here, so no private path lives in the repo. */
  function clientOptions() {
    const saved = typeof store?.read === 'function' ? (store.read().factorioClientOptions ?? {}) : {}
    const fallback = clientDefaults()
    const pick = (value, other, derived) => {
      const chosen = String(value ?? other ?? '').trim()
      if (chosen !== '')
        return chosen
      return derived !== undefined && existsSync(derived) ? derived : ''
    }
    return {
      exe: pick(saved.exe, client.exe, fallback.exe),
      config: pick(saved.config, client.config, fallback.config),
      modDirectory: pick(saved.modDirectory, client.modDirectory, fallback.modDirectory),
      address: String(saved.address ?? client.address ?? '127.0.0.1:34197').trim(),
    }
  }

  function saveClientOptions(payload = {}) {
    const merged = { ...clientOptions(), ...payload }
    const next = {
      exe: String(merged.exe ?? '').trim(),
      config: String(merged.config ?? '').trim(),
      modDirectory: String(merged.modDirectory ?? '').trim(),
      address: String(merged.address ?? '127.0.0.1:34197').trim(),
      hidden: merged.hidden !== false,
    }
    if (typeof store?.write === 'function')
      store.write({ factorioClientOptions: next })
    return next
  }

  function saveClientState(next) {
    if (typeof store?.write === 'function')
      store.write({ factorioClient: next })
    else
      Object.assign(memory, next)
  }

  function alive(pid) {
    if (!pid)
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
   * Starts the second install of Factorio that plays the role of a joining
   * player. The host is the copy the user runs, so this process only connects.
   */
  async function join(payload = {}) {
    const options = clientOptions()
    const exe = options.exe
    const configFile = options.config
    const modDirectory = options.modDirectory
    const address = String(payload.address ?? options.address).trim()

    const current = clientState()
    if (alive(current.pid))
      return { ok: true, joined: true, already: true, pid: current.pid, address: current.address }

    if (exe === '')
      return { ok: false, error: 'set the client executable ((factorio) clientExe) in the panel first' }
    if (!existsSync(exe))
      return { ok: false, error: `the client executable does not exist: ${exe}` }

    const args = []
    if (configFile !== '')
      args.push('--config', configFile)
    if (modDirectory !== '')
      args.push('--mod-directory', modDirectory)
    // A client she never looks at does not need audio, big textures, or a
    // large framebuffer; the flags roughly halve its resident memory.
    args.push('--disable-audio', '--max-texture-size', '2048', '--video-memory-usage', 'low', '--low-vram', '--window-size', '320x180')
    args.push('--mp-connect', address)

    try {
      const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false })
      child.unref()
      if (options.hidden !== false)
        hideWindow(child.pid ?? 0)
      saveClientState({ pid: child.pid ?? 0, address })
      log(`joining the game at ${address} as pid ${child.pid}`)
      return { ok: true, joined: true, pid: child.pid ?? 0, address }
    }
    catch (error) {
      return { ok: false, error: `cannot start the client: ${error?.message ?? String(error)}` }
    }
  }

  async function leave() {
    const current = clientState()
    if (!alive(current.pid)) {
      saveClientState({ pid: 0, address: current.address })
      return { ok: true, joined: false }
    }
    try {
      execFileSync('taskkill', ['/PID', String(current.pid), '/T', '/F'], { stdio: 'ignore' })
    }
    catch {}
    saveClientState({ pid: 0, address: current.address })
    return { ok: true, joined: false }
  }

  async function presence() {
    const current = clientState()
    return { ok: true, joined: alive(current.pid), pid: current.pid, address: current.address }
  }

  return { command: rawCommand, ops, say, state, health, join, leave, presence, clientOptions, saveClientOptions }
}
