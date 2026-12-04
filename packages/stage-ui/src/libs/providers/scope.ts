import type { ProviderDefinition } from './types'

import { getProviderCategory } from './metadata'

/**
 * Chat providers the trimmed stage app offers.
 *
 * The DeepSeek Harness bridge owns chat model selection, so the client keeps
 * one cloud route (`dsh`) plus the local runtimes a user runs themselves.
 * Speech, transcription, and vision definitions stay untouched: the pet
 * listens and speaks through them, and none of them carries a paid catalogue.
 *
 * Add an id here when a build must show another cloud chat provider. The
 * catalogue, the settings navigation, and every model picker read the same
 * scope, so one entry reaches all of them.
 */
export const CHAT_PROVIDER_IDS: ReadonlySet<string> = new Set<string>([
  'dsh',
  'ollama',
  'lm-studio',
  'openai-compatible',
])

/**
 * Drops cloud chat providers that the Harness bridge replaces.
 *
 * Category comes from {@link getProviderCategory}, the same function the
 * catalogue uses to group cards. Reading the task list directly is not enough:
 * the official provider declares `text-generation`, which that function maps
 * to `chat`.
 *
 * Every non-chat definition passes through, so the local speech and
 * transcription runtimes keep working.
 */
export function scopeProviderDefinitions<TConfig>(definitions: readonly ProviderDefinition<TConfig>[]): ProviderDefinition<TConfig>[] {
  return definitions.filter((definition) => {
    const isChat = getProviderCategory(definition.tasks) === 'chat'
    return !isChat || CHAT_PROVIDER_IDS.has(definition.id)
  })
}
