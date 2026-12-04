import type { ProviderDefinition } from './types'

/**
 * Provider ids the trimmed stage app offers.
 *
 * The DeepSeek Harness bridge owns chat model selection, so the client keeps
 * one chat provider (`dsh`) plus the local runtimes a user controls. Speech
 * and transcription stay because the pet speaks and listens in the browser.
 *
 * Add an id here when a build must show another provider. The catalogue, the
 * settings navigation, and every model picker read the same scope.
 */
const TRIMMED_PROVIDER_IDS = new Set<string>([
  // Chat: the Harness bridge is the only cloud route.
  'dsh',
  'ollama',
  'lm-studio',
  'openai-compatible',
  // Speech and transcription: local or browser runtimes only.
  'speech-noop',
  'browser-web-speech-api',
  'app-local-audio-speech',
  'app-local-audio-transcription',
  'browser-local-audio-speech',
  'browser-local-audio-transcription',
  'kokoro-local',
  'index-tts-vllm',
  'player2-speech',
])

/**
 * Keeps only the providers this build offers.
 *
 * Filtering here reaches every consumer at once: the catalogue store, the
 * settings routes that read its metadata, and the model pickers.
 */
export function scopeProviderDefinitions<TConfig>(definitions: readonly ProviderDefinition<TConfig>[]): ProviderDefinition<TConfig>[] {
  return definitions.filter(definition => TRIMMED_PROVIDER_IDS.has(definition.id))
}
