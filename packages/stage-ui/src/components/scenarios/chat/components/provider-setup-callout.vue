<script setup lang="ts">
import { isCustomProvidersDisabled } from '@proj-airi/stage-shared'
import { Alert, Button } from '@proj-airi/ui'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const emit = defineEmits<{
  /** The host opens the provider settings. Each host has its own way to open them. */
  configure: []
}>()

const { t } = useI18n()

const customProvidersEnabled = !isCustomProvidersDisabled()

// The stage app talks to the DeepSeek Harness bridge, so a hosted account is not
// part of this build. The callout always points at the provider settings, which
// list the Harness bridge and the local runtimes.
const title = computed(() => t('stage.chat.provider-configuration.title'))
const description = computed(() => customProvidersEnabled
  ? t('stage.chat.provider-configuration.description')
  : t('stage.chat.provider-configuration.sign-in-description-official-only'))
</script>

<template>
  <Alert tone="warning" :title="title">
    {{ description }}
    <template #actions>
      <Button size="sm" color="amber" variant="primary" @click="emit('configure')">
        {{ t('stage.chat.provider-configuration.action') }}
      </Button>
    </template>
  </Alert>
</template>
