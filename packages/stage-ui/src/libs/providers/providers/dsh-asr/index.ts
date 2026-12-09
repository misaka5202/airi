import { errorMessageFrom } from '@moeru/std'
import { z } from 'zod'

import { defineProvider } from '../registry'

/** Default entry point of the local bridge that fronts FunASR. */
export const DSH_ASR_BASE_URL = 'http://127.0.0.1:5199/airi-pet/api/v1/'

/** Model id the bridge forwards; the bridge decides the real backend model. */
const DEFAULT_MODEL = 'funasr'

/** Trailing slash, so the OpenAI transcription path joins correctly. */
function normalizeBaseUrl(baseUrl: string) {
  const trimmed = baseUrl.trim()
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`
}

/** The bridge panel answers at the sibling of the `/v1/` surface. */
function panelUrl(baseUrl: string) {
  return `${normalizeBaseUrl(baseUrl)}panel/asr`
}

/**
 * Speech-to-text through the Harness bridge.
 *
 * The bridge forwards `POST /v1/audio/transcriptions` to a resident FunASR
 * service, so the app gets a transcript in a few hundred milliseconds instead
 * of loading a WASM model per utterance.
 */
export const providerDshAsr = defineProvider({
  id: 'dsh-asr',
  name: 'Local ASR (FunASR)',
  nameLocalize: ({ t }) => t('settings.pages.providers.provider.dsh-asr.title'),
  description: 'Local speech-to-text through FunASR behind the Harness bridge.',
  descriptionLocalize: ({ t }) => t('settings.pages.providers.provider.dsh-asr.description'),
  tasks: ['speech-to-text', 'automatic-speech-recognition', 'asr', 'stt'],
  icon: 'i-lobe-icons:microphone',
  requiresCredentials: false,
  capabilities: {
    transcription: {
      protocol: 'http',
      generateOutput: true,
      streamOutput: false,
      streamInput: false,
    },
  },
  createProviderConfig: () => z.object({
    baseUrl: z.string().default(DSH_ASR_BASE_URL),
    model: z.string().default(DEFAULT_MODEL),
  }),
  createProvider(config) {
    const baseURL = normalizeBaseUrl(config.baseUrl || DSH_ASR_BASE_URL)
    return {
      transcription: (model: string) => ({
        baseURL: new URL(baseURL),
        model: model || config.model || DEFAULT_MODEL,
      }),
    }
  },
  validationRequiredWhen: () => false,
  validators: {
    validateConfig: [
      ({ t }) => ({
        id: 'dsh-asr:check-config',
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
            const response = await fetch(panelUrl(config.baseUrl))
            if (!response.ok)
              throw new Error(`HTTP ${response.status}`)
            const body = await response.json() as { health?: { reachable?: boolean }, error?: string }
            if (!body?.health?.reachable)
              throw new Error('the ASR service is not running')
          }
          catch (error) {
            const reason = `The bridge did not report a working ASR service: ${errorMessageFrom(error) ?? 'unknown error'}`
            return { errors: [{ error: new Error(reason) }], reason, reasonKey: '', valid: false }
          }
          return { errors: [], reason: '', reasonKey: '', valid: true }
        },
      }),
    ],
  },
  extraMethods: {
    listModels: async (): Promise<{ id: string, name: string, provider: string, description: string }[]> => [
      {
        id: DEFAULT_MODEL,
        name: 'FunASR streaming Paraformer',
        provider: 'dsh-asr',
        description: 'Chinese and English speech, resident on the local machine',
      },
    ],
  },
})
