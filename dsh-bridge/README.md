# @airi-dsh/bridge

Exposes the model that DeepSeek Harness already selected as an OpenAI-compatible
endpoint. The AIRI stage app uses that endpoint, so AIRI runs with no model
configuration and no API key.

The bridge has no user interface. AIRI keeps its own avatar, settings pages, chat,
wake word, and speech.

See [docs/QUICKSTART.md](docs/QUICKSTART.md) for the install path and the AIRI
setup, and [docs/SPEAKER.md](docs/SPEAKER.md) for a 小爱音箱 or mi-gpt bridge.

## Layout

| File | Role |
| --- | --- |
| `index.js` | Harness half. Streams Harness replies, serves the routes, opens the loopback port. |
| `openai.js` | OpenAI-compatible route handlers. Also imported by the self test. |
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
| `POST /voice` | `{ "text": "..." }` | `{ ok, reply, provider, model }` for a speaker |
| `GET /debug/requests` | none | last 40 requests, for diagnostics |

`/models`, `/chat`, and `/state` stay as short aliases of the same handlers.

## Persona

`persona` in the plugin config is empty by default. The bridge then sends no system
prompt, so the AIRI character card owns the personality. Set `persona` only for the
speaker bridge, where no card exists.

## Origin control

`allowedOrigins` lists the origins that may call the bridge from a browser. The
default lists the AIRI dev and preview ports. A request from another origin gets no
CORS header, and the browser discards the answer.

## AIRI side

`packages/stage-ui/src/libs/dsh-bridge.ts` probes the bridge and writes the provider
entry. `packages/stage-ui/src/composables/use-dsh-bridge.ts` runs that probe at
startup and marks the provider steps of onboarding as done.
