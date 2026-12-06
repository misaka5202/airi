import { effectScope, watch } from 'vue'

import { useSettingsAudioDevice } from '../stores/settings/audio-device'
import { useSpeechOutputVoicing } from './use-speech-output-voicing'

/**
 * Stops AIRI from listening while it talks.
 *
 * The microphone hears the speaker output, so without this gate every reply
 * transcribes itself and cancels the turn that is still being spoken. `voicing`
 * turns true only while audio is actually playing, so the microphone reopens as
 * soon as the last sentence ends.
 *
 * `continuousAllowed` is runtime state of one window, so the gate leaves the
 * stored hearing and microphone preferences alone.
 */
export function useDshHalfDuplex() {
  const device = useSettingsAudioDevice()
  const scope = effectScope(true)

  scope.run(() => {
    const { voicing } = useSpeechOutputVoicing()
    watch(voicing, speaking => device.continuousAllowed = !speaking, { immediate: true })
  })

  return () => scope.stop()
}
