/**
 * Factorio control for the AIRI chat tools.
 *
 * The mod `autorio` exposes the operations the agent may run, and
 * `factorio-rcon-api` turns RCON into HTTP. This module is the only place that
 * knows both, so a tool call becomes one HTTP request instead of a Lua string
 * built somewhere else.
 */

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

export function createFactorio({ config, log }) {
  const settings = config.factorio ?? {}
  const base = String(settings.rconUrl ?? '').replace(/\/+$/, '')

  function enabled() {
    return settings.enabled !== false && base !== ''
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
        return { ok: false, error: detail }
      }

      return { ok: true, output: typeof body?.output === 'string' ? body.output : '' }
    }
    catch (error) {
      log?.(`[factorio] command failed: ${error?.message ?? error}`)
      return { ok: false, error: `${error?.name === 'TimeoutError' ? 'the game did not answer in time' : error?.message ?? error}` }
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

    const connectedIndex = parsed.find(player => player.connected)?.index ?? null

    const inventory = await rawCommand(`/c rcon.print(serpent.line(remote.call("autorio_tools", "get_inventory_items", ${connectedIndex ?? 1})))`)
    return {
      ok: true,
      players: parsed,
      agentIndex: connectedIndex ?? (parsed[0]?.index ?? 1),
      inventory: inventory.ok ? (inventory.output ?? '').trim() : '',
    }
  }

  async function health(timeoutMs = 800) {
    if (!enabled())
      return { enabled: false, reachable: false }
    const probe = await rawCommand('/c rcon.print(1)', timeoutMs)
    return { enabled: true, reachable: probe.ok }
  }

  return { command: rawCommand, ops, say, state, health }
}
