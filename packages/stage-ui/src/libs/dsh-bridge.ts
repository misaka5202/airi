/**
 * Zero-configuration wiring for a local DeepSeek Harness bridge.
 *
 * The bridge plugin in the Harness serves the model that Harness has selected
 * on a fixed loopback port. On start-up the stage app probes that port and, if
 * it answers, registers the `dsh` provider with the bridge base URL, selects it
 * when the user has no provider yet, and marks the first-run provider steps as
 * done.
 *
 * Nothing here throws: a Harness that is not running must not block the app.
 */

import type { useProviderConfigStore } from '../stores/providers/config'

/** Ports the bridge may listen on, in probe order. */
const CANDIDATE_PORTS = [5199, 5200]

/** The bridge answers in milliseconds or not at all. */
const PROBE_TIMEOUT_MS = 800

/** Provider id used on the wire and in the provider store. */
export const DSH_PROVIDER_ID = 'dsh'

/** Definition id of the provider in `provider-inference`. */
const DSH_DEFINITION_ID = 'dsh'

export interface DshBridgeInfo {
  /** OpenAI-compatible base URL, with a trailing slash. */
  baseUrl: string
  /** Model id the Harness currently uses. */
  model?: string
  /** Human-readable model label, when the bridge reports one. */
  label?: string
  /** Model ids the bridge serves, used to reject a stale chat selection. */
  models?: string[]
  /** Whether the bridge can reach a running Factorio. */
  factorio?: boolean
}

interface BridgeHealth {
  ok?: boolean
  provider?: string
  model?: string
  label?: string
  bridge?: string
  factorio?: { enabled?: boolean, reachable?: boolean }
}

async function probeModels(baseUrl: string, signal: AbortSignal): Promise<string[] | undefined> {
  try {
    const response = await fetch(`${baseUrl}models`, { signal })
    if (!response.ok)
      return undefined
    const body = await response.json() as { data?: Array<{ id?: string }> }
    const ids = (body?.data ?? []).map(entry => entry?.id).filter((id): id is string => typeof id === 'string' && id !== '')
    return ids.length > 0 ? ids : undefined
  }
  catch {
    return undefined
  }
}

async function probePort(port: number, signal: AbortSignal): Promise<DshBridgeInfo | undefined> {
  const origin = `http://127.0.0.1:${port}`

  try {
    const response = await fetch(`${origin}/health`, { signal })
    if (!response.ok)
      return undefined

    const health = await response.json() as BridgeHealth
    if (health?.ok !== true)
      return undefined

    // The bridge reports the exact base URL, which already carries the port it
    // really bound. Fall back to the probed origin when it stays silent.
    const reported = typeof health.bridge === 'string' ? health.bridge : ''
    const baseUrl = reported.startsWith('http') ? reported : `${origin}/v1/`

    const resolved = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`

    return {
      baseUrl: resolved,
      model: typeof health.model === 'string' && health.model !== '' ? health.model : undefined,
      label: typeof health.label === 'string' && health.label !== '' ? health.label : undefined,
      models: await probeModels(resolved, signal),
      factorio: health?.factorio?.reachable === true,
    }
  }
  catch {
    return undefined
  }
}

/**
 * Find a running Harness bridge.
 *
 * @param options.ports ports to probe, defaults to 5199 then 5200
 * @returns bridge info, or `undefined` when no bridge answers
 */
export async function probeDshBridge(options: { ports?: number[] } = {}): Promise<DshBridgeInfo | undefined> {
  if (typeof fetch !== 'function')
    return undefined

  const ports = options.ports ?? CANDIDATE_PORTS
  const results = await Promise.all(ports.map(async (port) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
    try {
      return await probePort(port, controller.signal)
    }
    finally {
      clearTimeout(timer)
    }
  }))

  return results.find(result => result !== undefined)
}

interface WireOptions {
  /** Provider config store, so the wiring goes through the store's own actions. */
  providerStore: ReturnType<typeof useProviderConfigStore>
  /** Currently selected provider id, when the app already has one. */
  activeProvider?: string
  /** Selects the model once the provider is wired. */
  selectModel?: (model: string) => void
  /** Selects the provider once it is wired. */
  selectProvider?: (providerId: string) => void
}

/**
 * Register and select the `dsh` provider for a live bridge.
 *
 * An existing user choice is preserved: the provider row is always written so
 * the settings page shows it, but selection only happens when the app has no
 * provider yet.
 *
 * @returns the provider id that was written
 */
export async function wireDshProvider(bridge: DshBridgeInfo, options: WireOptions): Promise<string> {
  const { providerStore } = options
  const config = { baseUrl: bridge.baseUrl }

  providerStore.ensureProvider(DSH_PROVIDER_ID, DSH_DEFINITION_ID, config)
  await providerStore.updateProviderConfig(DSH_PROVIDER_ID, config, 'configured')
  providerStore.markProviderAdded(DSH_PROVIDER_ID)

  const hasChoice = typeof options.activeProvider === 'string' && options.activeProvider !== ''
  if (!hasChoice) {
    options.selectProvider?.(DSH_PROVIDER_ID)
    if (bridge.model)
      options.selectModel?.(bridge.model)
  }
  return DSH_PROVIDER_ID
}

/**
 * Replace a chat model the bridge cannot serve.
 *
 * A stored selection survives the switch to this provider, so an app that once
 * used another model keeps its id. That id is not a Harness model, and the
 * bridge answers an unknown name with an empty reply. The bridge reports the
 * model it serves, so the seat is corrected instead of left dead.
 *
 * @returns true when the selection changed
 */
export function alignDshModel(bridge: DshBridgeInfo, activeModel: string | undefined, selectModel: (model: string) => void): boolean {
  const model = bridge.model
  if (!model || model === activeModel)
    return false
  // Only a name the bridge does not serve is replaced; a working choice stays.
  const served = bridge.models ?? []
  if (activeModel && served.includes(activeModel))
    return false
  selectModel(model)
  return true
}
