# @airi-dsh/bridge

Exposes the model that DeepSeek Harness already selected as an OpenAI-compatible
endpoint. The AIRI stage app uses that endpoint, so AIRI runs with no model
configuration and no API key.

The bridge owns one settings section, `AIRI bridge`, inside this Harness. That
section chooses the forwarded model, registers local voices, and starts or stops
the AIRI window. AIRI keeps its own avatar, chat, wake word, and settings.

See [docs/QUICKSTART.md](docs/QUICKSTART.md) for the install path and the AIRI
setup, and [docs/SPEAKER.md](docs/SPEAKER.md) for a 小爱音箱 or mi-gpt bridge.

## Layout

| File | Role |
| --- | --- |
| `index.js` | Harness half. Streams Harness replies, serves the routes, opens the loopback port. |
| `openai.js` | OpenAI-compatible chat handlers. Also imported by the self test. |
| `speech.js` | OpenAI `/audio/speech` translated into a GPT-SoVITS `/tts` request. |
| `voices.js` | Voice catalogue: local entries plus public Hugging Face repositories. |
| `client.js` | The settings section, built from `src/client` by `scripts/build-client.mjs`. |
| `scripts/selftest.mjs` | Drives the real handlers on a spare port with a fake model layer. |
| `cordis.patch.yml` | Inserts the `airi-bridge` host row. |
| `locale/*.json` | Plugin Manager title, description, and detail pointer. |

## Build

```sh
npm run check
npm test
npm pack --ignore-scripts
```

`npm test` starts the bridge on ports 5319 to 5323 with a stub Harness model, so it
needs no profile and no network.

## Install

Plugins > Add plugin accepts this directory or the packed tarball. The bridge
starts on `127.0.0.1:5199` and also mounts under `/airi-pet/api` on the Harness
web server.

## HTTP surface

| Route | Body | Answer |
| --- | --- | --- |
| `GET /health` | none | bridge base URL, provider, model, label |
| `GET /v1/models` | none | one entry for the selected model |
| `POST /v1/chat/completions` | OpenAI chat body | streaming or plain completion |
| `POST /v1/audio/speech` | OpenAI speech body | wav bytes from the local GPT-SoVITS server |
| `GET /v1/audio/voices` | `?q=&source=local\|huggingface` | catalogue for the panel and AIRI |
| `POST /voice` | `{ "text": "..." }` | `{ ok, reply, provider, model }` for a speaker |
| `GET /panel/state` | none | model, providers, AIRI window, speech backend |
| `POST /panel/model` | `{ "model": "..." }` | pins a forwarded model, empty follows the Harness |
| `POST /panel/airi` | `{ "action": "start\|stop\|restart\|configure" }` | runs the configured launch command |
| `POST /panel/voice` | `{ "id": "..." }` or `{ "voice": {...} }` | selects or registers a local voice |
| `GET /panel/tts` | none | speech backend reachability |
| `GET /debug/requests` | none | last 40 requests, for diagnostics |

`/models`, `/chat`, and `/state` stay as short aliases of the same handlers.

## Tools

`POST /v1/chat/completions` carries OpenAI tool declarations through to the
Harness and returns the tool calls it makes, in both the streaming and the plain
form. Tool results come back as `role: "tool"` messages. A client that drives
another program, such as the Factorio agent, needs nothing else: point its
`baseURL` at `http://127.0.0.1:5199/v1/` and its model at the id from
`/v1/models`.

## Persona

`persona` in the plugin config is empty by default. The bridge then sends no system
prompt, so the AIRI character card owns the personality. Set `persona` only for the
speaker bridge, where no card exists.

## Origin control

`allowedOrigins` lists the origins that may call the bridge from a browser. The
default lists the AIRI dev and preview ports. A request from another origin gets no
CORS header, and the browser discards the answer.

## Speech

`POST /v1/audio/speech` forwards to a local GPT-SoVITS server, by default
`http://127.0.0.1:9880`. A request names a voice id from the catalogue, or no
voice at all to use the section's selection. `speech.js` sends
`text_lang: auto` first and retries with a detected language when the backend
rejects it, so mixed Chinese and English lines work on both server versions.

The panel registers a local voice by its reference clip and weight paths. A
Hugging Face entry is a repository, not a ready voice: it needs the downloaded
weights before it can synthesize.

## AIRI side

`packages/stage-ui/src/libs/dsh-bridge.ts` probes the bridge and writes the provider
entry. `packages/stage-ui/src/composables/use-dsh-bridge.ts` runs that probe at
startup and marks the provider steps of onboarding as done.
