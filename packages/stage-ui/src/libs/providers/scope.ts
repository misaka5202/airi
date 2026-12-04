import type { ProviderDefinition } from './types'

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
const CHAT_PROVIDER_IDS = new Set<string>([
  'dsh',
  'ollama',
  'lm-studio',
  'openai-compatible',
])

/**
 * Drops cloud chat providers that the Harness bridge replaces.
 *
 * A definition that declares `chat` outside {@link CHAT_PROVIDER_IDS} is the
 * catalogue the trim removes. Every other definition passes through, so the
 * local speech and transcription runtimes keep working.
 */
export function scopeProviderDefinitions<TConfig>(definitions: readonly ProviderDefinition<TConfig>[]): ProviderDefinition<TConfig>[] {
  return definitions.filter(definition => !definition.tasks.includes('chat') || CHAT_PROVIDER_IDS.has(definition.id))
}
