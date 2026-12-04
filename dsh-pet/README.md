# @airi-dsh/pet

AIRI desktop pet as a DeepSeek Harness bundle. The pet talks through the model
the Harness already selected, so it needs no model configuration.

See [docs/QUICKSTART.md](docs/QUICKSTART.md) for the install path and the stage
app wiring, and [docs/SPEAKER.md](docs/SPEAKER.md) for a 小爱音箱 or mi-gpt bridge.
## Layout

| File | Role |
| --- | --- |
| `index.js` | Host half. Registers `/airi-pet/api/state`, `/models`, `/chat`, `/voice` on the Harness web server. |
| `src/client/*` | Browser half source: overlay component, speech helpers, styles. |
| `scripts/build.mjs` | esbuild bundle that emits the `window.__ModuleLoader__` frame into `client.js`. |
| `client.js` | Built browser artifact. Rebuild after editing `src/client`. |
| `cordis.patch.yml` | Inserts the `airi-pet` host row. |
| `locale/*.json` | Plugin Manager title, description, and detail pointer. |

## Build

```sh
npm install
npm run build
npm run check
```

`npm pack` runs both steps plus `npm test` and writes `airi-dsh-pet-0.1.0.tgz`.
`npm test` drives the real handlers against a fake model layer, so it needs no
profile and no network.

## Install

Plugins > Add plugin accepts this directory or the packed tarball. The profile
then loads the pet overlay on the next page load.

## HTTP surface

| Route | Body | Answer |
| --- | --- | --- |
| `GET /airi-pet/api/state` | none | wake word, current model, bridge flag |
| `GET /airi-pet/api/models` | none | current route and the provider list |
| `POST /airi-pet/api/chat` | `{ "history": [{ "role": "user", "text": "..." }] }` | server-sent events with `delta`, `usage`, `done`, `error` |
| `POST /airi-pet/api/voice` | `{ "text": "..." }` | `{ "reply": "..." }`, loopback only by default |
| `GET /airi-pet/api/v1/models` | none | OpenAI model list with the selected model |
| `POST /airi-pet/api/v1/chat/completions` | OpenAI chat body | OpenAI completion, streaming when `stream` is true |

Send `x-airi-pet-token` when the row sets `bridgeToken`.

## Speaker bridge

Point a Xiaoai bridge at `/airi-pet/api/voice` with the recognized sentence.
The bridge owns speaker discovery and audio, the pet owns the model call.
Projects that do this today include `mi-gpt` and `xiaogpt`. Both keep the
speaker protocol inside their own process, so a small adapter is needed:

```
mic text -> POST /airi-pet/api/voice {"text": "..."} -> {"reply": "..."} -> TTS
```
