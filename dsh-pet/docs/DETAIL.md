# AIRI desktop pet

A floating AIRI companion for DeepSeek Harness. It reuses the model this
Harness already selected, so the pet asks for no provider, no base URL, and no
API key.

## What it does

- Shows a pet orb above the chat frame. Open it for a compact conversation.
- Streams answers from the current Harness model. The header names the model.
- Listens for a wake word in the browser speech recognizer. The default wake
  word is 小爱 and the row config changes it.
- Dictates one sentence after wake-up, then sends it.
- Reads replies aloud with the system speech synthesizer.
- Keeps the last 40 turns in browser storage.
- Answers a speaker bridge over `POST /airi-pet/api/voice`, so a Xiaoai speaker
  bridge can forward text and get plain text back.

## Requirements

- A working model in DeepSeek Harness. The plugin reads
  `agentDefaultModel.currentSelection()` and falls back to the first provider
  model when no default is set.
- Chrome or Edge for the wake word and dictation. Browsers without the Web
  Speech API keep the text chat and the spoken replies.

## Limits

- The browser owns the microphone permission. Deny it and voice input stops.
- The pet keeps its own short conversation. It does not read or write Harness
  sessions.
- The speaker bridge is a text endpoint. Audio decoding for a speaker happens
  in the bridge process, not here.
- Wake words come from continuous recognition. Background noise can send an
  empty transcript and costs one round trip at most.

## Verified end to end

- `GET /airi-pet/api/v1/models` returns the model that DeepSeek Harness has
  selected, with no provider settings in the client.
- `POST /airi-pet/api/v1/chat/completions` answers with the Harness model and
  reports the real token counts, 84 prompt and 5 completion in one measured
  call.
- A streaming request with `stream_options.include_usage` ends with a usage
  chunk and `[DONE]`.
- A browser page on another origin reaches both routes once its origin is in
  `allowedOrigins`, which the bundle answers with a preflight.

## Mounting

The overlay renders through a portal to `document.body`. A slot container that
carries a transform or a clip makes a fixed child position against that
container, so the pet would drift or disappear. The portal keeps it anchored to
the viewport. A loader without `react-dom` falls back to rendering in place.

