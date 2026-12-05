<script setup lang="ts">
import type { SpeechProvider } from '@xsai-ext/providers/utils'

import { SpeechPlaygroundOpenAICompatible, SpeechProviderSettings } from '@proj-airi/stage-ui/components'
import { useProviderValidation } from '@proj-airi/stage-ui/composables/use-provider-validation'
import { DSH_SPEECH_BASE_URL } from '@proj-airi/stage-ui/libs/providers/providers/dsh-speech'
import { useSpeechStore } from '@proj-airi/stage-ui/stores/modules/speech'
import { useProviderConfigStore } from '@proj-airi/stage-ui/stores/providers/config'
import { useProviderStore } from '@proj-airi/stage-ui/stores/providers/provider'
import { Alert, Button, FieldInput } from '@proj-airi/ui'
import { storeToRefs } from 'pinia'
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

const speechStore = useSpeechStore()
const providersStore = useProviderStore()
const providerStore = useProviderConfigStore()
const { configs: providers } = storeToRefs(providerStore)
const { t } = useI18n()

const providerId = 'dsh-speech'
const defaultModel = 'gpt-sovits'

const model = computed({
  get: () => (providers.value[providerId]?.model as string | undefined | null) ?? defaultModel,
  set: (value) => {
    if (!providers.value[providerId])
      providers.value[providerId] = {}
    providers.value[providerId].model = value
  },
})

const baseUrl = computed({
  get: () => (providers.value[providerId]?.baseUrl as string | undefined | null) ?? DSH_SPEECH_BASE_URL,
  set: (value) => {
    if (!providers.value[providerId])
      providers.value[providerId] = {}
    providers.value[providerId].baseUrl = value
  },
})

const voice = computed({
  get: () => {
    const raw = providers.value[providerId]?.voice as string | undefined | null
    return raw ?? ''
  },
  set: (value) => {
    if (!providers.value[providerId])
      providers.value[providerId] = {}
    providers.value[providerId].voice = value
  },
})

onMounted(() => {
  providers.value[providerId] ??= {}
  providers.value[providerId].model ??= defaultModel
  providers.value[providerId].baseUrl ??= DSH_SPEECH_BASE_URL
})

/**
 * The bridge answers the OpenAI speech request, so the provider instance it
 * builds here is only used for the playground connection test.
 */
async function handleGenerateSpeech(input: string, voiceId: string, _useSSML: boolean, modelId?: string) {
  const provider = await providersStore.getProviderInstance<SpeechProvider<string>>(providerId)
  if (!provider) {
    throw new Error('Failed to initialize speech provider')
  }
  const providerConfig = providerStore.getProviderConfig(providerId)
  const modelToUse = modelId || model.value || defaultModel
  return await speechStore.speech(provider, modelToUse, input, voiceId || voice.value, { ...providerConfig })
}

const {
  isValidating,
  isValid,
  validationMessage,
  forceValid,
} = useProviderValidation(providerId)
</script>

<template>
  <SpeechProviderSettings
    :provider-id="providerId"
    :default-model="defaultModel"
  >
    <template #voice-settings>
      <FieldInput
        v-model="baseUrl"
        :label="t('settings.pages.providers.provider.dsh-speech.baseUrlLabel')"
        :description="t('settings.pages.providers.provider.dsh-speech.baseUrlDescription')"
        :placeholder="DSH_SPEECH_BASE_URL"
      />
      <FieldInput
        v-model="model"
        :label="t('settings.pages.providers.provider.dsh-speech.modelLabel')"
        :description="t('settings.pages.providers.provider.dsh-speech.modelDescription')"
        placeholder="gpt-sovits"
      />
      <FieldInput
        v-model="voice"
        :label="t('settings.pages.providers.provider.dsh-speech.voiceLabel')"
        :description="t('settings.pages.providers.provider.dsh-speech.voiceDescription')"
        :placeholder="t('settings.pages.providers.provider.dsh-speech.voicePlaceholder')"
      />
    </template>

    <template #playground>
      <SpeechPlaygroundOpenAICompatible
        v-model:model-value="model"
        v-model:voice="voice as any"
        :generate-speech="handleGenerateSpeech"
        :api-key-configured="true"
        default-text="你好，这是一句本地声线的测试。"
      />
    </template>

    <template #advanced-settings>
      <Alert v-if="!isValid && isValidating === 0 && validationMessage" tone="danger" :title="t('settings.dialogs.onboarding.validationFailed')">
        <div :class="['whitespace-pre-wrap break-all']">
          {{ validationMessage }}
        </div>
        <template #actions>
          <Button size="sm" color="red" @click="forceValid">
            {{ t('settings.pages.providers.common.continueAnyway') }}
          </Button>
        </template>
      </Alert>
      <Alert v-if="isValid && isValidating === 0" tone="success" :title="t('settings.dialogs.onboarding.validationSuccess')" />
    </template>
  </SpeechProviderSettings>
</template>

<route lang="yaml">
meta:
  layout: settings
  stageTransition:
    name: slide
</route>
