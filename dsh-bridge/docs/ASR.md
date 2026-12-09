# Speech to text

The stage app can transcribe in the browser, but that model runs on one WASM
thread and reloads for every utterance. The bridge can forward the OpenAI
transcription route to a resident FunASR service instead.

## What runs where

| Piece | Port | Started by |
| --- | --- | --- |
| `asr_server.py`, FunASR streaming Paraformer | 9881 | `C:\Users\<user>\.dsh-asr\start-asr.bat` |
| Bridge route `/v1/audio/transcriptions` | 5199 | the Harness plugin |
| Stage app provider `dsh-asr` | - | Settings > Providers > Speech-to-text |

The bridge holds no model. It forwards one multipart clip and returns
`{ text }`, the same shape OpenAI clients expect.

## Setup

1. Create the virtual environment once, with Python 3.11:

   ```
   py -3.11 -m venv C:\Users\<user>\.dsh-asr\venv
   C:\Users\<user>\.dsh-asr\venv\Scripts\pip install torch torchaudio --index-url https://mirror.nju.edu.cn/pytorch/whl/cu121
   C:\Users\<user>\.dsh-asr\venv\Scripts\pip install funasr modelscope fastapi uvicorn soundfile numpy
   ```

   The download is about 2.4 GB and needs a working proxy. `download.pytorch.org`
   drops the connection on a slow line; the NJU mirror resumes.

2. Start the service. The first run downloads the model from ModelScope.

   ```
   C:\Users\<user>\.dsh-asr\start-asr.bat
   ```

3. Check it:

   ```
   curl http://127.0.0.1:9881/health
   ```

4. Select `Local ASR (FunASR)` in the stage app under Settings > Providers >
   Speech-to-text, then set the model to `funasr`.

## Endpoints

| Route | Body | Answer |
| --- | --- | --- |
| `GET /health` | - | model, device, sample rate |
| `POST /transcribe` | multipart `file` | `{ ok, text, ms }` |
| `WS /ws` | PCM16 frames, plus `{"type":"start"}` / `{"type":"stop"}` | `{ type, text }` |
| Bridge `POST /v1/audio/transcriptions` | multipart `file` or `{ audio_base64 }` | `{ text, ms }` |
| Bridge `GET /panel/asr` | - | config and health |

The WebSocket route sends one partial per 600 ms chunk and one `final` when the
caller says stop. The bridge does not proxy it yet; the app posts whole clips.

## Numbers measured on this machine

| Path | 3 second clip |
| --- | --- |
| Browser WASM model, first utterance | 1.5-2 s |
| Browser WASM model, after the Worker cache | 0.9-1.2 s |
| FunASR behind the bridge, GPU | see `POST /transcribe` `ms` |

The device is an RTX 3060 Laptop with 6 GB. `--device cpu` also works and keeps
the GPU free for GPT-SoVITS.

## Pitfalls

- The model expects 16 kHz mono. Resample before you post, or the transcript is
  noise.
- `paraformer-zh-streaming` needs fixed 600 ms windows. Feeding a whole file to
  `generate(is_final=False)` once produces an empty string.
- A first request after boot loads the model and takes several seconds. Poll
  `/health` before you treat a slow answer as a failure.
- The virtual environment cannot be created with Python 3.14. Use 3.11.
