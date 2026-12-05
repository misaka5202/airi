# Quickstart

Two halves work together. The bundle in this directory is the Harness half: it
serves the pet overlay inside the Harness web shell and exposes the model layer
over OpenAI-compatible HTTP. The AIRI stage app is the other half: it renders
the avatar, the chat, and the wake word.

## 1. Load the bundle

```sh
dsh plugin install --dir <path to this directory>
dsh restart
```

The bundle registers one client entry on `shell.overlay`, so the pet floats over
every Harness page. It needs no configuration: the model comes from whichever
model the Harness already has selected.

Check the bridge:

```sh
curl -s http://127.0.0.1:<port>/airi-pet/api/state
```

The response carries `model`, `wakeWord`, and `bridgeBaseUrl`. Copy
`bridgeBaseUrl` for step 2. The Harness prints the same URL on load:

```
[airi-pet] OpenAI-compatible bridge for the AIRI stage app: http://127.0.0.1:<port>/airi-pet/api/v1/
```

The port changes between launches. Always copy it from the state payload or the
load line instead of remembering the last one.

## 2. Point the stage app at the bridge

```sh
pnpm install
pnpm -F @proj-airi/stage-web build
```

The bundle answers on its own origin only. When the stage app runs on a
different origin, such as a dev server on `http://localhost:5173`, list that
origin in the bundle before starting the app:

```yaml
plugins:
  airi-pet:
    allowedOrigins:
      - http://localhost:5173
```

Cross-origin calls fail with `Failed to fetch` until the origin is listed.

Open the built app, then go to **Settings → Providers → DeepSeek Harness** and
paste `bridgeBaseUrl`. Leave the API key empty when the bridge has no
`bridgeToken`. The model picker in chat then lists every model the Harness can
reach, and the picker for the pet voice lists the local speech runtimes.

The provider catalogue holds `dsh`, `ollama`, `lm-studio`, and
`openai-compatible` only. Other cloud providers are hidden: the Harness owns
model selection, so a second login there would duplicate it.

## 3. Wake the pet

Say the wake word (default `小爱`). The pet listens through the Web Speech API
and answers with `speechSynthesis`. When the browser has no recognizer, type
into the pet input instead.

Drag the orb to move the pet away from its corner. The position persists, and
the panel opens only when the pointer stays within a few pixels. While the panel
is collapsed, the last answer sits in a bubble above the orb. Configure the wake word on the bundle:

```yaml
plugins:
  airi-pet:
    wakeWord: 小爱
```

## Optional: a speaker such as 小爱音箱

`POST /airi-pet/api/voice` takes `{"text": "..."}` and answers
`{"reply": "..."}`. Set `bridgeToken` on the bundle and send
`Authorization: Bearer <token>` to require the header. A speaker that runs
`xiaogpt` or `mi-gpt` posts the recognized text to that route and plays the
reply.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `curl` answers `404` on `/airi-pet/api/*` | The Harness runs a module generation from before the install | Restart the Harness |
| Provider validation fails | Port recorded in the stage app is stale | Recopy `bridgeBaseUrl` |
| No voice reply | Browser lacks a recognizer or a synthesis voice | Type the message, or install a system voice |
| Overlay invisible | The page is not the Harness web shell | Open the Harness web URL |
