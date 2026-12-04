import { createChatProvider, createModelProvider, merge } from '@xsai-ext/providers/utils'
import { z } from 'zod'

import { ProviderValidationCheck } from '../../../types'
import { createOpenAICompatibleValidators } from '../../../validators'
import { defineProvider } from '../../registry'

/**
 * Default bridge URL of the `@airi-dsh/pet` bundle inside DeepSeek Harness.
 * The Harness web port changes per launch, so the user edits `baseUrl` when
 * the printed URL differs.
 */
const DSH_BASE_URL = 'http://127.0.0.1:54282/airi-pet/api/v1/'

const dshConfigSchema = z.object({
  apiKey: z
    .string('Token')
    .optional(),
  baseUrl: z
    .string('Base URL')
    .optional()
    .default(DSH_BASE_URL),
})

type DshConfig = z.input<typeof dshConfigSchema>

/**
 * The Harness bridge keeps no model list of its own: it answers with the model
 * the Harness already selected, so this provider needs one base URL and no key.
 */
export const providerDsh = defineProvider<DshConfig, 'dsh'>({
  id: 'dsh',
  order: 1,
  name: 'DeepSeek Harness',
  nameLocalize: ({ t }) => t('settings.pages.providers.provider.dsh.title'),
  description: 'Use the model selected in DeepSeek Harness',
  descriptionLocalize: ({ t }) => t('settings.pages.providers.provider.dsh.description'),
  tasks: ['chat'],
  icon: 'i-lobe-icons:deepseek',
  iconColor: 'i-lobe-icons:deepseek',

  createProviderConfig: ({ t }) => dshConfigSchema.extend({
    apiKey: dshConfigSchema.shape.apiKey.meta({
      labelLocalized: t('settings.pages.providers.catalog.edit.config.common.fields.field.api-key.label'),
      descriptionLocalized: t('settings.pages.providers.catalog.edit.config.common.fields.field.api-key.description'),
      placeholderLocalized: t('settings.pages.providers.catalog.edit.config.common.fields.field.api-key.placeholder'),
      type: 'password',
    }),
    baseUrl: dshConfigSchema.shape.baseUrl.meta({
      labelLocalized: t('settings.pages.providers.catalog.edit.config.common.fields.field.base-url.label'),
      descriptionLocalized: t('settings.pages.providers.catalog.edit.config.common.fields.field.base-url.description'),
      placeholderLocalized: t('settings.pages.providers.catalog.edit.config.common.fields.field.base-url.placeholder'),
    }),
  }),
  createProvider(config) {
    const apiKey = config.apiKey?.trim() ?? ''
    return merge(
      createChatProvider({ apiKey, baseURL: config.baseUrl! }),
      createModelProvider({ apiKey, baseURL: config.baseUrl! }),
    )
  },

  validationRequiredWhen(config) {
    return !!config.baseUrl?.trim()
  },
  validators: {
    ...createOpenAICompatibleValidators({
      checks: [ProviderValidationCheck.Connectivity, ProviderValidationCheck.ModelList, ProviderValidationCheck.ChatCompletions],
      skipApiKeyCheck: true,
      schedule: {
        mode: 'interval',
        intervalMs: 15_000,
      },
      connectivityFailureReason: ({ errorMessage }) =>
        `Failed to reach the DeepSeek Harness bridge, error: ${errorMessage} occurred.\n\nStart DeepSeek Harness, install the AIRI pet bundle, and open the printed web URL. The bridge answers at /airi-pet/api/v1/.\n\nWhen the stage app runs on another origin, add that origin to the bundle row's allowedOrigins, otherwise the browser blocks the call.`,
      modelListFailureReason: ({ errorMessage }) =>
        `Failed to read the model list from the DeepSeek Harness bridge, error: ${errorMessage} occurred.\n\nMake sure a model is selected in DeepSeek Harness.`,
    }),
  },
})
