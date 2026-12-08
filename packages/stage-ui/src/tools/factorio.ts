import type { Tool } from '@xsai/shared-chat'

import { rawTool } from '@xsai/tool'
import { array, boolean, description, literal, number, optional, pipe, safeParse, strictObject, string, union } from 'valibot'
import { toJsonSchema } from 'xsschema'

export const FACTORIO_OPS_TOOL_NAME = 'factorio_ops'
export const FACTORIO_STATUS_TOOL_NAME = 'factorio_status'
export const FACTORIO_SAY_TOOL_NAME = 'factorio_say'
export const FACTORIO_PRESENCE_TOOL_NAME = 'factorio_presence'

/** Operations the mod exposes. The model names one and its arguments. */
const OPERATIONS = [
  "walk_to_entity(name, count) — walk to the nearest entity of that prototype, for example 'iron-ore'",
  "mine_entity(name, count) — mine that entity type, for example 'iron-ore'",
  "place_entity(name) — place a building of that item name, for example 'transport-belt'",
  "move_items(item, target, count) — move items into a building or a chest",
  "craft_item(name, count) — craft an item the character can craft, for example 'iron-gear-wheel'",
  "attack_nearest_enemy(radius) — shoot the nearest enemy",
  "research_technology(name) — start a research, for example 'automation'",
  "log_player_info() — log where the player is",
  "cancel_all_tasks() — stop the current task",
  "wait(seconds) — wait before the next step",
]

const opsParameters = strictObject({
  calls: pipe(
    array(strictObject({
      fn: pipe(string(), description(`The operation name: ${OPERATIONS.join('; ')}`)),
      args: pipe(array(union([string(), number(), boolean()])), description('The arguments of the operation, in order.')),
    })),
    description('One to six operations. They run in order, and a failure stops the rest.'),
  ),
})

const statusParameters = strictObject({})

const presenceParameters = strictObject({
  action: pipe(
    union([literal('join'), literal('leave')]),
    description('"join" starts the second client that plays beside the user, "leave" closes it.'),
  ),
  address: pipe(
    optional(string()),
    description('The address of the game to join, for example "127.0.0.1:34197". Leave it out to use the configured one.'),
  ),
})

const sayParameters = strictObject({
  text: pipe(string(), description('The line to say in the game chat.')),
})

/**
 * The part of the system prompt that tells the model it can act in Factorio.
 * Without it the tool list alone rarely gets called.
 */
export function composeFactorioPrompt() {
  return [
    '',
    '',
    `Factorio. When ${FACTORIO_OPS_TOOL_NAME} is in your tools, the user is playing Factorio next to you, and your words are spoken aloud.`,
    'Call the status tool before you act, so you know who is in the game and what the character carries.',
    'Act only on what the user asked for. Do not start a factory on your own.',
    'Keep one turn to a few operations. Say what you are about to do in your reply text, then call the tool, then report the result.',
    'Ask before something destructive: attacking, removing buildings, or spending a rare item.',
    `When the user asks you to come into the game, call ${FACTORIO_PRESENCE_TOOL_NAME} with "join". When they ask you to leave, call it with "leave".`,
    `The only valid operation names are: ${['walk_to_entity', 'mine_entity', 'place_entity', 'move_items', 'craft_item', 'attack_nearest_enemy', 'research_technology', 'log_player_info', 'cancel_all_tasks', 'wait'].join(', ')}. Never invent another name; an unknown name fails.`,
  ].join('\n')
}

function apiRoot(baseUrl: string) {
  const trimmed = baseUrl.replace(/\/+$/, '')
  return trimmed.endsWith('/v1') ? trimmed.slice(0, -3) : trimmed
}

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
}

/**
 * Creates the tools that act in Factorio. Every call goes through the local
 * bridge, so the browser never builds Lua and never talks to RCON.
 */
export async function createFactorioTools(baseUrl: string): Promise<Tool[]> {
  const root = apiRoot(baseUrl)
  const [opsSchema, statusSchema, saySchema, presenceSchema] = await Promise.all([
    toJsonSchema(opsParameters),
    toJsonSchema(statusParameters),
    toJsonSchema(sayParameters),
    toJsonSchema(presenceParameters),
  ])

  return [
    rawTool({
      name: FACTORIO_OPS_TOOL_NAME,
      description: [
        'Runs operations in Factorio as the character you control: walk, mine, place, craft, fight, research.',
        `Available operations: ${OPERATIONS.join('; ')}.`,
        'The result reports each operation. When one fails, the rest do not run.',
      ].join('\n'),
      parameters: opsSchema,
      execute: async (rawInput) => {
        const parsed = safeParse(opsParameters, rawInput)
        if (!parsed.success)
          return JSON.stringify({ ok: false, error: 'calls must be an array of { fn, args }' })
        return JSON.stringify(await postJson(`${root}/panel/factorio/ops`, { calls: parsed.output.calls }))
      },
    }),
    rawTool({
      name: FACTORIO_STATUS_TOOL_NAME,
      description: 'Reads who is in the game and what the character carries. Call it before acting.',
      parameters: statusSchema,
      execute: async () => JSON.stringify(await (await fetch(`${root}/panel/factorio/state`)).json().catch(() => ({ ok: false, error: 'the bridge did not answer' }))),
    }),
    rawTool({
      name: FACTORIO_PRESENCE_TOOL_NAME,
      description: [
        'Joins or leaves the Factorio game the user is hosting.',
        '"join" starts a second instance that connects to that host, so the character you control is not the user one.',
        '"leave" closes that instance.',
      ].join(String.fromCharCode(10)),
      parameters: presenceSchema,
      execute: async (rawInput) => {
        const parsed = safeParse(presenceParameters, rawInput)
        if (!parsed.success)
          return JSON.stringify({ ok: false, error: 'action must be "join" or "leave"' })
        if (parsed.output.action === 'leave')
          return JSON.stringify(await postJson(`${root}/panel/factorio/leave`, {}))
        return JSON.stringify(await postJson(`${root}/panel/factorio/join`, { address: parsed.output.address }))
      },
    }),
    rawTool({
      name: FACTORIO_SAY_TOOL_NAME,
      description: 'Says one line in the game chat, for a player who reads the game window.',
      parameters: saySchema,
      execute: async (rawInput) => {
        const parsed = safeParse(sayParameters, rawInput)
        if (!parsed.success)
          return JSON.stringify({ ok: false, error: 'text is required' })
        return JSON.stringify(await postJson(`${root}/panel/factorio/say`, { text: parsed.output.text }))
      },
    }),
  ]
}
