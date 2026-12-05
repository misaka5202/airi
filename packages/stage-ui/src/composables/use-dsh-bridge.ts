/**
 * Start-up wiring that connects the app to a local DeepSeek Harness bridge.
 *
 * Call once per window after Pinia is installed. It is deliberately quiet: the
 * app stays usable when the Harness is not running, and every failure only
 * lands in the console.
 */

import { probeDshBridge, wireDshProvider } from '../libs/dsh-bridge'
import { useConsciousnessStore } from '../stores/modules/consciousness'
import { sharedOnboardingSteps, useOnboardingStore } from '../stores/onboarding'
import { useProviderConfigStore } from '../stores/providers/config'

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
