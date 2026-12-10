import type { CaptionChannelEvent, HearingInputChannelEvent } from '@proj-airi/stage-shared'
import type { Ref } from 'vue'

import { hearingInputChannelName } from '@proj-airi/stage-shared'
import { useStreamingTranscriptionInput } from '@proj-airi/stage-ui/composables/use-streaming-transcription-input'
import { useBroadcastChannel } from '@vueuse/core'
import { toValue, watch } from 'vue'

/**
 * Applies cross-window Hearing updates to one editable chat input.
 *
 * The transcript is always mirrored to the caption overlay. Whether it also
 * lands in the composer is the host's choice: with the presence overlay off, a
 * draft box in a transparent window is noise, and the caption line already
 * shows the same words.
 */
export function useHearingInputChannel(input: Ref<string>, options: { mirrorToInput?: boolean | Ref<boolean> } = {}) {
  const shouldMirror = () => toValue(options.mirrorToInput ?? true)
  const streamingInput = useStreamingTranscriptionInput(input)
  // The caption overlay is the only place the speaker's words are shown while the
  // microphone is open, so every transcript update is mirrored there.
  const { post: postCaption } = useBroadcastChannel<CaptionChannelEvent, CaptionChannelEvent>({
    name: 'airi-caption-overlay',
  })
  const { data } = useBroadcastChannel<HearingInputChannelEvent, HearingInputChannelEvent>({
    name: hearingInputChannelName,
  })
  let activeSourceId: string | undefined

  watch(data, (event) => {
    if (!event)
      return

    if (event.operation === 'replace') {
      if (!event.text.trim())
        return

      if (activeSourceId && activeSourceId !== event.sourceId)
        streamingInput.clear()

      activeSourceId = event.sourceId
      if (shouldMirror())
        streamingInput.replace(event.text)
      postCaption({ type: 'caption-speaker', text: event.text })
      return
    }

    if (event.sourceId !== activeSourceId)
      return

    if (shouldMirror())
      streamingInput.clear()
    activeSourceId = undefined
    postCaption({ type: 'caption-speaker', text: '' })
  })
}
