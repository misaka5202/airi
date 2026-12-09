import { useLocalStorageManualReset } from '@proj-airi/stage-shared/composables'
import { defineStore } from 'pinia'

/**
 * Presence inputs of the desktop pet.
 *
 * Both inputs are off by default because they read the screen and the system
 * sound. The user turns each one on in the system settings page.
 */
export const useSettingsPresence = defineStore('settings-presence', () => {
  /** Reads new on-screen text and sends it as ambient context. */
  const screenAwarenessEnabled = useLocalStorageManualReset<boolean>('settings/presence/screen-awareness', false)
  /** Reads loopback audio and sends what it hears as ambient context. */
  const ambientAudioEnabled = useLocalStorageManualReset<boolean>('settings/presence/ambient-audio', false)

  function resetState() {
    screenAwarenessEnabled.reset()
    ambientAudioEnabled.reset()
  }

  return { screenAwarenessEnabled, ambientAudioEnabled, resetState }
})
