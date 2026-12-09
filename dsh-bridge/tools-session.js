/**
 * The tools the pet can call during a turn. Each one runs inside the bridge, so
 * the model reaches the game, the screen and the memory file without any host
 * privilege.
 */

import { existsSync, mkdirSync, readFileSync, appendFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const MEMORY_FILE = join(homedir(), '.airi-bridge', 'memory', 'profile.md')

function readMemory() {
  try {
    if (!existsSync(MEMORY_FILE))
      return ''
    return readFileSync(MEMORY_FILE, 'utf8')
  }
  catch {
    return ''
  }
}

function writeMemory(line) {
  const text = String(line ?? '').trim()
  if (text === '')
    return false
  mkdirSync(dirname(MEMORY_FILE), { recursive: true })
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
  appendFileSync(MEMORY_FILE, `- [${stamp}] ${text}${String.fromCharCode(10)}`, 'utf8')
  return true
}

function schema(properties, required = []) {
  return { type: 'object', properties, required, additionalProperties: false }
}

const OPERATIONS = ['attack_nearest_enemy', 'cancel_all_tasks', 'craft_item', 'log_player_info', 'mine_entity', 'move_items', 'place_entity', 'research_technology', 'wait', 'walk_to_entity']

export function createSessionTools({ factorio, media, log }) {
  const definitions = [
    {
      type: 'function',
      function: {
        name: 'factorio_status',
        description: 'Reads the Factorio state: players, who is online, the inventory of the character she drives.',
        parameters: schema({}),
      },
    },
    {
      type: 'function',
      function: {
        name: 'factorio_ops',
        description: `Runs one Factorio operation for the character. Valid names: ${OPERATIONS.join(', ')}.`,
        parameters: schema({
          fn: { type: 'string', enum: OPERATIONS, description: 'The operation name.' },
          args: { type: 'array', items: { type: 'string' }, description: 'Arguments, all strings. mine_entity(name, count), walk_to_entity(name|tag, radius), craft_item(name, count), place_entity(name), research_technology(name), attack_nearest_enemy(radius), move_items(item, count, from, to), log_player_info(), wait(seconds), cancel_all_tasks().' },
        }, ['fn']),
      },
    },
    {
      type: 'function',
      function: {
        name: 'factorio_say',
        description: 'Writes one line into the game chat.',
        parameters: schema({ text: { type: 'string', description: 'The line to say.' } }, ['text']),
      },
    },
    {
      type: 'function',
      function: {
        name: 'factorio_presence',
        description: 'Joins or leaves the hosted game as her own client. join opens a client that then hides its window.',
        parameters: schema({
          action: { type: 'string', enum: ['join', 'leave'], description: 'Join or leave.' },
          address: { type: 'string', description: 'Optional host address, for example 127.0.0.1:34197.' },
        }, ['action']),
      },
    },
    {
      type: 'function',
      function: {
        name: 'remember',
        description: 'Writes one lasting fact about the user or about how she should behave into the memory file.',
        parameters: schema({ text: { type: 'string', description: 'One fact, one line.' } }, ['text']),
      },
    },
    {
      type: 'function',
      function: {
        name: 'recall',
        description: 'Reads the memory file: earlier facts, preferences and plans.',
        parameters: schema({}),
      },
    },
    {
      type: 'function',
      function: {
        name: 'screen_look',
        description: 'Reads the text she saw on screen most recently.',
        parameters: schema({}),
      },
    },
  ]

  let lastScreen = ''
  let lastAudio = null

  async function handle(name, args) {
    switch (name) {
      case 'factorio_status':
        return JSON.stringify(await factorio.state())
      case 'factorio_ops':
        return JSON.stringify(await factorio.ops(args?.fn, Array.isArray(args?.args) ? args.args : []))
      case 'factorio_say':
        return JSON.stringify(await factorio.say(args?.text))
      case 'factorio_presence':
        return JSON.stringify(args?.action === 'leave'
          ? await factorio.leave()
          : await factorio.join({ address: args?.address }))
      case 'remember':
        return JSON.stringify({ ok: writeMemory(args?.text), file: MEMORY_FILE })
      case 'recall': {
        const text = readMemory()
        return JSON.stringify({ ok: true, text: text.slice(-4000) })
      }
      case 'screen_look':
        return JSON.stringify({ ok: true, text: lastScreen })
      default:
        return JSON.stringify({ ok: false, error: `unknown tool: ${name}` })
    }
  }

  return {
    definitions,
    handle,
    /** The screen loop keeps the latest OCR text here, so the tool stays cheap. */
    noticeScreen(text) {
      lastScreen = String(text ?? '').slice(0, 4000)
    },
    noticeAudio(summary) {
      lastAudio = summary
    },
    audio: () => lastAudio,
    memoryFile: MEMORY_FILE,
    writeMemory,
    log,
  }
}
