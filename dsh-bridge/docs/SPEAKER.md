# Speaker bridge

The bundle exposes an OpenAI-compatible endpoint, so a speaker bridge that can
target a custom base URL needs no adapter code. Both known projects take the
shape below.

Endpoints:

| Route | Method | Body | Answer |
| --- | --- | --- | --- |
| `/airi-pet/api/v1/models` | GET | — | `{ object: 'list', data: [{ id, owned_by }] }` |
| `/airi-pet/api/v1/chat/completions` | POST | OpenAI chat body | completion or SSE stream |
| `/airi-pet/api/voice` | POST | `{ "text": "..." }` | `{ "ok": true, "reply": "..." }` |

Get the base URL and the current model from the bundle:

```sh
curl -s http://127.0.0.1:<port>/airi-pet/api/state | jq '{bridgeBaseUrl, model}'
```

## 小爱音箱 with xiaogpt

`xiaogpt` accepts any OpenAI-compatible service through `--api_base` and
`--api_format chat`:

```sh
xiaogpt --hardware LX06 --mute_xiaoai \
  --model openai:deepseek-v4.1-flash \
  --api_format chat \
  --api_base http://127.0.0.1:<port>/airi-pet/api/v1 \
  --api_key unused
```

`--api_key` must be non-empty even when the bundle has no `bridgeToken`. Set
`bridgeToken` on the bundle (`plugins: airi-pet: bridgeToken: ...`) to require
the value instead.

`--mute_xiaoai` removes the speaker's own answer. The reply length is whatever
the bundle's `persona` asks for, so a short persona keeps latency low.

## 小爱音箱 with mi-gpt

`mi-gpt` reads the endpoint from the environment:

```sh
OPENAI_BASE_URL=http://127.0.0.1:<port>/airi-pet/api/v1
OPENAI_API_KEY=unused
OPENAI_MODEL=deepseek-v4.1-flash
```

`mi-gpt` wants streaming, and `/chat/completions` streams when the request sets
`stream: true`.

## Plain text bridge

A speaker that cannot speak HTTP directly posts its recognized text:

```sh
curl -s -X POST http://127.0.0.1:<port>/airi-pet/api/voice \
  -H 'content-type: application/json' \
  -d '{"text":"今天天气怎么样"}'
```

The answer is plain text, ready for a TTS engine.

## Limits

- The bundle forwards one turn per request. Conversation memory lives on the
  speaker bridge, not here.
- The port changes between Harness launches. Read it from `/state` each time the
  bridge restarts.
- Speech recognition stays on the speaker side. The bundle does not accept
  audio, only text and OpenAI chat bodies.

## Local speech backend

`POST /v1/audio/speech` forwards to a GPT-SoVITS server on `127.0.0.1:9880`.
Start it once per session:

```bat
D:iun_tts.bat
```

The section's voice list holds the registered voices. A request with
`"voice": "default"`, or no voice at all, uses the voice the section selected.
`text_lang: auto` is the default: the bridge sends it first and retries with a
detected language when the server rejects it, so a mixed Chinese and English
line still speaks.

A fresh install needs the reference clip and the weight paths for a voice.
Register them once in the section, then AIRI synthesizes without any further
setup.

### First-sound latency

Two costs sit between an answer and the first sound.

- The backend cold start. Loading the weights is not enough: GPT-SoVITS encodes
  the reference audio and fills its solver caches on the *first synthesis*,
  measured at 27 s on an RTX 3060 Laptop. The bridge therefore speaks one short
  phrase at boot (`speech.warm()`), and `GET /panel/tts/warm` repeats that on
  demand. A phrase that fails is logged and reported as `ok: false`; the loaded
  weights still stand.
- Sentence length. Synthesis costs about 2 s per piece and playback waits for the
  whole piece, so the client cuts its first piece at a comma rather than a full
  stop (`packages/stage-ui` `libs/voice/spoken-sentences.ts`). Later pieces wait
  for a real terminator so an answer is not chopped up, and a piece that reaches
  48 characters is cut anyway.

`GET /panel/tts/stats` lists recent syntheses with `waitMs` and `synthMs`, which
separates queue delay from model time.
