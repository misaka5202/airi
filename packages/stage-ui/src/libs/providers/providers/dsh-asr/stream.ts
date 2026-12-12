import type { AIRIStreamTranscriptionDelta, AIRIStreamTranscriptionResult, StreamTranscriptionOptions } from '../../stream-transcription'

/**
 * Recognition service socket for the resident FunASR model.
 *
 * A POST response would need the server to answer before the speaker stops, and
 * an HTTP response cannot carry both directions at once. The service therefore
 * speaks WebSocket: control frames select an utterance and binary frames carry
 * 16 kHz mono PCM16.
 */
export const DSH_ASR_WS_URL = 'ws://127.0.0.1:9881/ws'

type AudioChunk = ArrayBuffer | ArrayBufferView

interface PartialMessage {
  type?: string
  text?: string
  full?: string
  error?: string
}

function toBytes(chunk: AudioChunk): Uint8Array {
  if (ArrayBuffer.isView(chunk))
    return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength)
  return new Uint8Array(chunk)
}

/**
 * Streams microphone audio to the local recogniser and republishes its partials.
 *
 * Hearing consumes snapshots, so every server partial becomes one snapshot that
 * replaces the previous text. The socket closes when the input ends, which is
 * what continuous mode waits for.
 */
export function executeDshAsrStream(options: StreamTranscriptionOptions): AIRIStreamTranscriptionResult {
  const input = options.inputAudioStream ?? options.inputStream
  if (!input)
    throw new TypeError('Local ASR streaming needs a live microphone stream.')

  const url = (() => {
    const base = options.baseURL
    if (base instanceof URL && base.protocol.startsWith('ws'))
      return base.toString()
    return DSH_ASR_WS_URL
  })()

  const socket = new WebSocket(url)
  socket.binaryType = 'arraybuffer'

  let text = ''
  let resolveText: (value: string) => void = () => {}
  let rejectText: (reason: unknown) => void = () => {}
  const finalText = new Promise<string>((resolve, reject) => {
    resolveText = resolve
    rejectText = reject
  })

  let fullController: ReadableStreamDefaultController<AIRIStreamTranscriptionDelta> | undefined
  let textController: ReadableStreamDefaultController<string> | undefined

  const fullStream = new ReadableStream<AIRIStreamTranscriptionDelta>({
    start(controller) {
      fullController = controller
    },
  })
  const textStream = new ReadableStream<string>({
    start(controller) {
      textController = controller
    },
  })

  let settled = false
  const publish = (value: string) => {
    if (settled)
      return
    settled = true
    text = value
    const snapshot: AIRIStreamTranscriptionDelta = {
      durationMilliseconds: 0,
      isFinal: true,
      locale: 'zh-CN',
      startMilliseconds: 0,
      text: value,
      type: 'transcript.text.snapshot',
    }
    try {
      fullController?.enqueue(snapshot)
      textController?.enqueue(value)
      fullController?.close()
      textController?.close()
    }
    catch {}
    resolveText(value)
  }

  const fail = (error: unknown) => {
    if (settled)
      return
    settled = true
    try {
      fullController?.error(error)
      textController?.error(error)
    }
    catch {}
    rejectText(error)
    socket.close()
  }

  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ type: 'start' }))
    void (async () => {
      const reader = input.getReader()
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done)
            break
          if (value)
            // A copy pins the bytes to a plain ArrayBuffer the socket accepts.
            socket.send(toBytes(value).slice().buffer as ArrayBuffer)
        }
        socket.send(JSON.stringify({ type: 'stop' }))
      }
      catch (error) {
        fail(error)
      }
      finally {
        reader.releaseLock()
      }
    })()
  })

  socket.addEventListener('message', (event) => {
    if (typeof event.data !== 'string')
      return
    let message: PartialMessage
    try {
      message = JSON.parse(event.data) as PartialMessage
    }
    catch {
      return
    }
    if (message.type === 'partial') {
      const current = message.full ?? `${text}${message.text ?? ''}`
      if (current === text)
        return
      text = current
      try {
        fullController?.enqueue({
          durationMilliseconds: 0,
          isFinal: false,
          locale: 'zh-CN',
          startMilliseconds: 0,
          text,
          type: 'transcript.text.snapshot',
        })
        textController?.enqueue(text)
      }
      catch {}
      return
    }
    if (message.type === 'final') {
      publish(message.text ?? text)
      return
    }
    if (message.type === 'error')
      fail(new Error(message.error ?? 'speech recognition failed'))
  })

  socket.addEventListener('error', () => fail(new Error('the local ASR socket failed')))
  socket.addEventListener('close', () => {
    // A socket that closes without a final frame still delivers what it heard.
    publish(text)
  })

  const abort = () => {
    fail(options.abortSignal?.reason ?? new Error('aborted'))
  }
  options.abortSignal?.addEventListener('abort', abort, { once: true })

  return {
    fullStream,
    text: finalText,
    textStream,
  }
}
