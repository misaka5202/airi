/**
 * Start-up wiring that connects the app to a local DeepSeek Harness bridge.
 *
 * Call once per window after Pinia is installed. It is deliberately quiet: the
 * app stays usable when the Harness is not running, and every failure only
 * lands in the console.
 */

import { alignDshModel, probeDshBridge, wireDshProvider } from '../libs/dsh-bridge'
import { kwsVocabularyModel } from '../libs/voice/kws-model'
import { useAiriCardStore } from '../stores/modules/airi-card'
import { useConsciousnessStore } from '../stores/modules/consciousness'
import { sharedOnboardingSteps, useOnboardingStore } from '../stores/onboarding'
import { useProviderConfigStore } from '../stores/providers/config'
import { useWakeWordsStore } from '../stores/wake-words'
import { useDshHalfDuplex } from './use-dsh-half-duplex'

/**
 * The wake word the bridge installs on a fresh character.
 * Tokens are phonemes of the pinned keyword model, so the card validates without a conversion step.
 */
const DEFAULT_WAKE_WORD = { text: '小爱', tokens: ['x', 'iao', 'ai'] } as const

const CARD_WAIT_ATTEMPTS = 60
const CARD_WAIT_INTERVAL_MS = 1000

/**
 * Give the active character a wake word when no character has one.
 *
 * AIRI ships cards without wake words, and a pet that answers only after a settings visit is not a pet.
 * The card store hydrates after the first paint and answers "unavailable" until then, so this runs in the
 * background and stops at the first success.
 */
async function ensureDefaultWakeWord() {
  const wakeWords = useWakeWordsStore()
  const cardStore = useAiriCardStore()

  for (let attempt = 0; attempt < CARD_WAIT_ATTEMPTS; attempt++) {
    if (wakeWords.catalog.active.length > 0 || wakeWords.catalog.conflicts.length > 0)
      return

    const cardId = cardStore.activeCardId || [...cardStore.cards.keys()][0]
    if (cardId) {
      const card = cardStore.getCard(cardId)
      if (card?.extensions.airi.wakeWords?.length)
        return
      try {
        await wakeWords.setWords(cardId, [{
          text: DEFAULT_WAKE_WORD.text,
          modelId: kwsVocabularyModel.id,
          pronunciations: [[...DEFAULT_WAKE_WORD.tokens]],
        }], kwsVocabularyModel)
        return
      }
      catch {
        // The card is not readable yet. The next attempt sees the hydrated store.
      }
    }

    await new Promise(resolve => setTimeout(resolve, CARD_WAIT_INTERVAL_MS))
  }
}

/**
 * Settings that let the pet hear on a fresh install.
 *
 * The hearing store builds the provider store, which calls `useI18n` and therefore only runs inside a
 * component setup. This startup path runs after an `await`, so it writes the persisted keys instead.
 * A key that a user already set stays untouched.
 */
/** A model id that no transcription provider defines, kept only to repair stored records. */
const INVALID_TRANSCRIBER_MODEL = 'sherpaw'

/** Earlier defaults whose stored value is replaced by a faster one. */
/**
 * A stored value that an earlier default wrote, replaced once.
 *
 * `always-on` keeps the microphone open and waits for a stream, and the bridge
 * provider answers a finished utterance only. Holding the key gives that end.
 */
const MIGRATED_DEFAULTS: Record<string, [string, string]> = {
  'settings/hearing/input-mode': ['always-on', 'push-to-talk'],
}

const SHORTENED_DEFAULTS: Record<string, [string, string]> = {
  'settings/hearing/auto-send-delay': ['2000', '400'],
  'settings/hearing/rephrase-enabled': ['true', 'false'],
  'settings/hearing/end-judge-enabled': ['true', 'false'],
}

/** Transcription provider that forwards to the local FunASR service through the bridge. */
const DSH_ASR_PROVIDER_ID = 'dsh-asr'
const DSH_ASR_MODEL_ID = 'funasr'

/** Speech provider that forwards to the local GPT-SoVITS server through the bridge. */
const DSH_SPEECH_PROVIDER_ID = 'dsh-speech'
const DSH_SPEECH_MODEL_ID = 'gpt-sovits'
const DSH_SPEECH_BASE_URL = 'http://127.0.0.1:5199/airi-pet/api/v1/'

const AUDIO_DEFAULTS: Record<string, string> = {
  'settings/hearing/enabled': 'true',
  'settings/hearing/active-provider': DSH_ASR_PROVIDER_ID,
  'settings/hearing/active-model': DSH_ASR_MODEL_ID,
  // The bridge transcribes a whole utterance, so an input needs a definite end.
  // Continuous mode waits for a stream that a one-shot transcript never sends,
  // and the window stops answering. Holding the key gives the recording its end.
  'settings/hearing/input-mode': 'push-to-talk',
  'settings/hearing/auto-send-enabled': 'true',
  // Every extra model round trip adds seconds before AIRI starts talking, so a
  // transcript goes to the model as it was transcribed.
  'settings/hearing/rephrase-enabled': 'false',
  'settings/hearing/end-judge-enabled': 'false',
  'settings/hearing/auto-send-delay': '1200',
  // The speaker's words belong in the caption overlay, where the character's own
  // speech already appears, so no floating card covers the stage.
  'settings/hearing/presence-overlay': 'off',
  // Speech runs on a local GPT-SoVITS server that the bridge reaches, so the page
  // loads no weights and the browser needs no GPU adapter.
  'settings/speech/enabled': 'true',
  'settings/speech/active-provider': DSH_SPEECH_PROVIDER_ID,
  'settings/speech/active-model': DSH_SPEECH_MODEL_ID,
  // `default` asks the bridge for the voice its panel selected.
  'settings/speech/voice': 'default',
}

/**
 * Provider rows the audio modules need, written as persisted records.
 *
 * A row carries the config the provider reads, so a model picker has something to resolve.
 * The speech row points at the loopback bridge, which forwards to GPT-SoVITS.
 */
const AUDIO_PROVIDER_ROWS: Record<string, { config: Record<string, unknown> }> = {
  [DSH_SPEECH_PROVIDER_ID]: { config: { baseUrl: DSH_SPEECH_BASE_URL, model: DSH_SPEECH_MODEL_ID, voice: 'default' } },
  [DSH_ASR_PROVIDER_ID]: { config: { baseUrl: DSH_SPEECH_BASE_URL, model: DSH_ASR_MODEL_ID } },
  'sherpaw-transcription': { config: { model: 'paraformer-zh-en', modelLanguageFilter: 'zh', baseUrl: '' } },
}

const PROVIDER_ROWS_KEY = 'settings/providers/configured'
/** Only added providers load a model list and appear in the module pickers. */
const ADDED_PROVIDERS_KEY = 'settings/providers/added'

/** Rows left by an earlier wiring that no longer has a provider to answer them. */
const STALE_PROVIDER_ROWS = ['vision-dsh']

/**
 * Speak to the pet without a speech provider account.
 *
 * Sherpaw recognizes on the device and the bridge forwards speech to a local GPT-SoVITS
 * server, so a fresh install listens and speaks. Existing keys and rows stay untouched.
 */
export function useDefaultTranscriber() {
  try {
    const storage = globalThis.localStorage
    if (!storage)
      return

    for (const [key, value] of Object.entries(AUDIO_DEFAULTS)) {
      if (!storage.getItem(key))
        storage.setItem(key, value)
    }
    // An earlier default named a model the transcriber does not offer, and the
    // provider rejects the whole record, so the value is repaired in place.
    for (const [key, value] of Object.entries(AUDIO_DEFAULTS)) {
      if (storage.getItem(key) === INVALID_TRANSCRIBER_MODEL)
        storage.setItem(key, value)
    }
    for (const [key, value] of Object.entries(MIGRATED_DEFAULTS)) {
      if (storage.getItem(key) === value[0])
        storage.setItem(key, value[1])
    }
    // A 2000 ms wait after the last word delays every voice turn, so an earlier
    // default is shortened in place.
    for (const [key, value] of Object.entries(SHORTENED_DEFAULTS)) {
      if (storage.getItem(key) === value[0])
        storage.setItem(key, value[1])
    }

    // The microphone preference stores one device id. A record written as an
    // object becomes the string `[object InputDeviceInfo]`, which matches no
    // device and opens a silent default, so the broken value is dropped.
    const inputDevice = storage.getItem('settings/audio/input')
    if (inputDevice && (inputDevice.startsWith('[object ') || inputDevice === 'undefined'))
      storage.removeItem('settings/audio/input')

    const rows = JSON.parse(storage.getItem(PROVIDER_ROWS_KEY) || '{}') as Record<string, unknown>
    let changed = false
    for (const id of STALE_PROVIDER_ROWS) {
      if (id in rows) {
        delete rows[id]
        changed = true
      }
    }
    for (const [id, row] of Object.entries(AUDIO_PROVIDER_ROWS)) {
      const current = rows[id] as { config?: Record<string, unknown>, status?: string } | undefined
      if (current?.status === 'configured' && current.config?.model !== INVALID_TRANSCRIBER_MODEL)
        continue
      rows[id] = { ...current, id, definitionId: id, config: { ...current?.config, ...row.config }, status: 'configured', configuredBy: 'user' }
      changed = true
    }
    // Streaming recognition emits a partial every few hundred milliseconds, and
    // every partial that reaches the chat opens its own turn. The bridge answers a
    // whole utterance instead, so a stored streaming choice is replaced once.
    for (const [key, value] of Object.entries({
      'settings/hearing/active-provider': DSH_ASR_PROVIDER_ID,
      'settings/hearing/active-model': DSH_ASR_MODEL_ID,
    })) {
      const stored = storage.getItem(key)
      if (stored === 'sherpaw-transcription' || stored === 'paraformer-zh-en')
        storage.setItem(key, value)
    }

    // The on-device engine is gone, so a record naming it has no provider to answer.
    if ('kokoro-local' in rows) {
      delete rows['kokoro-local']
      changed = true
    }
    if (storage.getItem('settings/speech/active-provider') === 'kokoro-local')
      storage.setItem('settings/speech/active-provider', DSH_SPEECH_PROVIDER_ID)
    if (changed)
      storage.setItem(PROVIDER_ROWS_KEY, JSON.stringify(rows))

    const added = JSON.parse(storage.getItem(ADDED_PROVIDERS_KEY) || '{}') as Record<string, boolean>
    let addedChanged = false
    for (const id of [DSH_SPEECH_PROVIDER_ID, DSH_ASR_PROVIDER_ID, 'sherpaw-transcription']) {
      if (!added[id]) {
        added[id] = true
        addedChanged = true
      }
    }
    if (addedChanged)
      storage.setItem(ADDED_PROVIDERS_KEY, JSON.stringify(added))
  }
  catch (error) {
    console.warn('[dsh-bridge] transcription setup skipped:', error)
  }
}

/** Reads the reachability flag from either the boolean or the object shape. */
function factorioReachable(value: unknown) {
  if (value === true)
    return true
  return typeof value === 'object' && value !== null && (value as { reachable?: boolean }).reachable === true
}

/** Where the outcome of the probe lands, for the settings page to read. */
export interface DshBridgeStatus {
  connected: boolean
  baseUrl?: string
  model?: string
  label?: string
  /** Whether a Factorio is reachable through the bridge. */
  factorio?: boolean
}

let status: DshBridgeStatus = { connected: false }
const listeners = new Set<(next: DshBridgeStatus) => void>()

/** Current connection status, updated by `connectDshBridge`. */
export function getDshBridgeStatus(): DshBridgeStatus {
  return status
}

/**
 * Origin of a connected bridge, with a trailing slash.
 *
 * Endpoints outside the OpenAI surface, such as the presence session, are relative to this origin.
 */
export function getDshBridgeBaseUrl(): string | undefined {
  if (!status.connected || !status.baseUrl)
    return undefined
  return status.baseUrl.endsWith('/') ? status.baseUrl : `${status.baseUrl}/`
}

/** Subscribe to status changes. Returns the unsubscribe function. */
export function onDshBridgeStatus(listener: (next: DshBridgeStatus) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function publish(next: DshBridgeStatus) {
  status = next
  // NOTICE: the pet window has no devtools entry point, so the last probe stays
  // readable from a debugging session. Removal condition: the settings page shows it.
  ;(globalThis as Record<string, unknown>).__dshBridgeStatus = next
  for (const listener of listeners)
    listener(next)
}

/**
 * Probe the bridge, then register the `dsh` provider when it answers.
 *
 * Idempotent: a second call re-probes and re-writes the same row.
 */
export async function connectDshBridge(): Promise<DshBridgeStatus> {
  try {
    const bridge = await probeDshBridge()
    if (!bridge) {
      publish({ connected: false })
      return status
    }

    const providerStore = useProviderConfigStore()
    const consciousness = useConsciousnessStore()

    await wireDshProvider(bridge, {
      providerStore,
      activeProvider: consciousness.activeProvider,
      selectProvider: (providerId: string) => {
        consciousness.activeProvider = providerId
      },
      selectModel: (model: string) => {
        consciousness.activeModel = model
      },
    })

    // A stale chat model survives the switch to this provider and the bridge
    // answers it with an empty reply, so the served model wins here.
    alignDshModel(bridge, consciousness.activeModel, (model) => {
      consciousness.activeModel = model
    })

    // The microphone hears the speaker, so it must stop while AIRI talks.
    useDshHalfDuplex()

    void ensureDefaultWakeWord()
    useDefaultTranscriber()

    // The bridge is already wired, so the provider pages of the first-run flow
    // have nothing to ask. Device steps stay untouched.
    const onboarding = useOnboardingStore()
    await onboarding.recordSteps(
      sharedOnboardingSteps.filter(step => step.scope === 'provider-setup'),
      'done',
    )

    publish({
      connected: true,
      baseUrl: bridge.baseUrl,
      model: bridge.model,
      label: bridge.label,
      // The payload arrived as an object with `reachable`, yet the type says boolean,
      // so accept both shapes instead of trusting either one.
      factorio: factorioReachable(bridge.factorio),
    })
    return status
  }
  catch (error) {
    // A missing bridge is a normal state, not a fault of the app.
    console.warn('[dsh-bridge] wiring skipped:', error)
    publish({ connected: false })
    return status
  }
}
