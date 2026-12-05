import type { VoiceInfo } from '../../types'

import { z } from 'zod'

import { defineProvider } from '../registry'

/** Default entry point of the local bridge that fronts GPT-SoVITS. */
export const DSH_SPEECH_BASE_URL = 'http://127.0.0.1:5199/airi-pet/api/v1/'

/** Voice id that asks the bridge for whatever the panel selected. */
const DEFAULT_VOICE = 'default'

/** Model id the bridge forwards; the bridge decides the real backend model. */
const DEFAULT_MODEL = 'gpt-sovits'

/** Trailing slash, so the OpenAI speech path joins correctly. */
function normalizeBaseUrl(baseUrl: string) {
  const trimmed = baseUrl.trim()
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`
}

/** One voice entry as the bridge catalogue reports it. */
interface BridgeVoice {
  id?: string
  name?: string
  source?: string
  refAudioPath?: string
  downloads?: number
}

export const providerDshSpeech = defineProvider({
  id: 'dsh-speech',
  name: 'Local TTS (GPT-SoVITS)',
  nameLocalize: ({ t }) => t('settings.pages.providers.provider.dsh-speech.title'),
  description: 'Local text-to-speech through GPT-SoVITS behind the Harness bridge.',
  descriptionLocalize: ({ t }) => t('settings.pages.providers.provider.dsh-speech.description'),
  tasks: ['text-to-speech', 'tts'],
  icon: 'i-lobe-icons:speaker',
  requiresCredentials: false,
  createProviderConfig: () => z.object({
    baseUrl: z.string().default(DSH_SPEECH_BASE_URL),
    model: z.string().default(DEFAULT_MODEL),
    voice: z.string().default('default'),
  }),
  createProvider(config) {
    const baseURL = normalizeBaseUrl(config.baseUrl || DSH_SPEECH_BASE_URL)
    return {
      speech: () => ({
        baseURL,
        model: config.model || DEFAULT_MODEL,
        // The bridge answers the OpenAI speech request, so the voice travels
        // with the body instead of a provider-specific client.
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
          let body: Record<string, unknown> = {}
          if (typeof init?.body === 'string') {
            try {
              body = JSON.parse(init.body) as Record<string, unknown>
            }
            catch {
              body = {}
            }
          }
          const voice = typeof body.voice === 'string' && body.voice !== '' ? body.voice : (config.voice || DEFAULT_VOICE)
          const next = { ...body, ...(voice ? { voice } : {}) }
          const response = await fetch(input, { ...init, body: JSON.stringify(next) })
          if (!response.ok) {
            const detail = await response.text().catch(() => '')
            throw new Error(`Local TTS answered ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`)
          }
          return response
        },
      }),
    }
  },
  validationRequiredWhen: () => false,
  validators: {
    validateConfig: [
      ({ t }) => ({
        id: 'dsh-speech:check-config',
        name: t('settings.pages.providers.catalog.edit.validators.openai-compatible.check-config.title'),
        validator: async (config) => {
          if (!config.baseUrl || config.baseUrl.trim() === '') {
            return {
              errors: [{ error: new Error('No bridge address') }],
              reason: 'Set the bridge address, for example http://127.0.0.1:5199/airi-pet/api/v1/',
              reasonKey: '',
              valid: false,
            }
          }
          try {
            const response = await fetch(`${normalizeBaseUrl(config.baseUrl)}audio/voices`)
            if (!response.ok)
              throw new Error(`HTTP ${response.status}`)
          }
          catch (error) {
            const reason = `The bridge did not answer: ${error instanceof Error ? error.message : String(error)}`
            return { errors: [{ error: new Error(reason) }], reason, reasonKey: '', valid: false }
          }
          return { errors: [], reason: '', reasonKey: '', valid: true }
        },
      }),
    ],
  },
  extraMethods: {
    voiceCatalogConfig: ({ model }) => ({ model }),
    listVoices: async (config): Promise<VoiceInfo[]> => {
      try {
        const response = await fetch(`${normalizeBaseUrl(config.baseUrl || DSH_SPEECH_BASE_URL)}audio/voices`)
        if (!response.ok)
          return []
        const body = await response.json() as { items?: BridgeVoice[] }
        return (body.items ?? [])
          // A Hugging Face entry is a repository, not a loaded voice: it needs
          // the downloaded weights before it can synthesize.
          .filter(voice => typeof voice.id === 'string' && (voice.source !== 'huggingface' || (voice.refAudioPath ?? '') !== ''))
          .map(voice => ({
            id: String(voice.id),
            name: String(voice.name ?? voice.id),
            provider: 'dsh-speech',
            // The bridge does not report a language, and the speech list only
            // groups by language when a provider supplies one.
            languages: [],
          }))
      }
      catch {
        // The bridge can be down while the page renders. An empty list is safe.
        return []
      }
    },
  },
})
