# Quickstart

Two halves work together. The bundle in this directory is the Harness half: it
serves the model that the Harness selected as an OpenAI-compatible endpoint. The
AIRI stage app is the other half: it owns the avatar, the settings pages, the
chat, and the wake word.

## Speech

AIRI speaks through the bridge, and the bridge forwards to a local GPT-SoVITS
server on `127.0.0.1:9880`. Start it before chatting:

```bat
D:iun_tts.bat
```

Register a voice in the AIRI bridge section (reference clip plus weight paths),
and the speech module uses it. The default row in AIRI is `dsh-speech` with the
voice `default`, which asks the bridge for the selected voice.

## 1. Load the bundle

```sh
dsh plugin install --dir <path to this directory>
```

The bundle starts a listener on `127.0.0.1:5199` and also mounts the same routes
under `/airi-pet/api` on the Harness web server. It needs no configuration.

Check the bridge:

```sh
curl -s http://127.0.0.1:5199/health
```

The answer carries `provider`, `model`, and `label`. `GET /debug/requests` lists
the last 40 requests, which tells a caller whether the stage app reached the
bridge at all.

## 2. Run AIRI

```sh
pnpm install
pnpm -F @proj-airi/stage-web dev
```

Open `http://localhost:5173/`. At startup the stage app probes the bridge, writes
the `dsh` provider entry, and marks the provider steps of onboarding as done. The
composer then talks to the Harness model with no API key and no provider login.

The provider catalogue holds `dsh`, `ollama`, `lm-studio`, and
`openai-compatible` only. Other cloud providers are hidden: the Harness owns
model selection, so a second login there would duplicate it.

The first send needs one real click in the page. The stage app starts an audio
context for lip sync, and a browser keeps it suspended until a user gesture
arrives. A synthetic key event from a script never counts as a gesture, so the
turn waits forever in that case.

## 3. Talk to the avatar

Type into the composer, or use the microphone and the wake word. The reply
renders in the chat area and drives the avatar motion.

## Optional: a speaker such as 小爱音箱

`POST /voice` takes `{"text": "..."}` and answers `{"reply": "..."}`. Set
`bridgeToken` on the bundle and send `Authorization: Bearer <token>` to require
the header. See [SPEAKER.md](SPEAKER.md) for `xiaogpt` and `mi-gpt` settings.

Any page on `localhost` or `127.0.0.1` may call the bridge, whatever its port, because the bridge
listens on loopback only. A dev server that takes another port therefore needs no configuration.

## Persona

`persona` is empty by default, so the bridge sends no system prompt and the AIRI
character card owns the personality. Set `persona` only for a speaker bridge that
has no card:

```yaml
plugins:
  airi-bridge:
    persona: 你是一个简洁的中文语音助手。
```

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Failed to fetch` in the console | A non-loopback origin is not in `allowedOrigins` | List the origin in the plugin config |
| A turn never answers, and `/debug/requests` stays empty | The audio context is suspended | Click in the page, then send |
| Provider validation fails | The bridge listens on another port | Check `CANDIDATE_PORTS` in `packages/stage-ui/src/libs/dsh-bridge.ts` |
| `404` on `/airi-pet/api/*` | The Harness runs a module generation from before the install | Restart the Harness |
