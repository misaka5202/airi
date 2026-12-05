/**
 * Start-up wiring that connects the app to a local DeepSeek Harness bridge.
 *
 * Call once per window after Pinia is installed. It is deliberately quiet: the
 * app stays usable when the Harness is not running, and every failure only
 * lands in the console.
 */

import { probeDshBridge, wireDshProvider } from '../libs/dsh-bridge'
import { kwsVocabularyModel } from '../libs/voice/kws-model'
import { useAiriCardStore } from '../stores/modules/airi-card'
import { useConsciousnessStore } from '../stores/modules/consciousness'
import { sharedOnboardingSteps, useOnboardingStore } from '../stores/onboarding'
import { useProviderConfigStore } from '../stores/providers/config'
import { useWakeWordsStore } from '../stores/wake-words'

/**
 * The wake word the bridge installs on a fresh character.
 * Tokens are phonemes of the pinned keyword model, so the card validates without a conversion step.
 */
const DEFAULT_WAKE_WORD = { text: '小爱', tokens: ['x', 'iao', 'ai'] } as const

/**
 * Give the active character a wake word when no character has one.
 * AIRI ships cards without wake words, and a pet that answers only after a settings visit is not a pet.
 */
async function ensureDefaultWakeWord() {
  const wakeWords = useWakeWordsStore()
  if (wakeWords.catalog.active.length > 0 || wakeWords.catalog.conflicts.length > 0)
    return

  const cardStore = useAiriCardStore()
  const cardId = cardStore.activeCardId || [...cardStore.cards.keys()][0]
  if (!cardId)
    return
  const card = cardStore.getCard(cardId)
  if (card?.extensions.airi.wakeWords?.length)
    return

  await wakeWords.setWords(cardId, [{
    text: DEFAULT_WAKE_WORD.text,
    modelId: kwsVocabularyModel.id,
    pronunciations: [[...DEFAULT_WAKE_WORD.tokens]],
  }], kwsVocabularyModel)
}

/** Where the outcome of the probe lands, for the settings page to read. */
export interface DshBridgeStatus {
  connected: boolean
  baseUrl?: string
  model?: string
  label?: string
}

let status: DshBridgeStatus = { connected: false }
const listeners = new Set<(next: DshBridgeStatus) => void>()

/** Current connection status, updated by `connectDshBridge`. */
export function getDshBridgeStatus(): DshBridgeStatus {
  return status
}

/** Subscribe to status changes. Returns the unsubscribe function. */
export function onDshBridgeStatus(listener: (next: DshBridgeStatus) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function publish(next: DshBridgeStatus) {
  status = next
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

    await ensureDefaultWakeWord().catch(error => console.warn('[dsh-bridge] wake word skipped:', error))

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
