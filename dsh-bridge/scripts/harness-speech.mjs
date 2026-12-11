// Standalone harness: mount the patched speech handler on a spare port so the
// synthesis path can be measured without restarting DSH.
import http from 'node:http'
import { createSpeech } from '../speech.js'

const voice = {
  id: 'nene-local',
  name: 'GPT-SoVITS_KusanagiNene',
  refAudioPath: 'D:/ai/voices/test.ref.wav',
  promptText: '',
  promptLang: 'zh',
  gptWeightsPath: 'D:/ai/voices/GPT_weights_nene30-e15.ckpt',
  sovitsWeightsPath: 'D:/ai/voices/SoVITS_weights_nene30_e8_s328.pth',
  source: 'local',
  repo: '',
}

const catalog = {
  current: () => voice,
  resolve: async id => (id === '' || id === 'default' || id === voice.id ? voice : null),
  list: async () => ({ items: [voice] }),
}

const speech = createSpeech({ config: { tts: { backend: 'gpt-sovits', baseUrl: 'http://127.0.0.1:9880', textLang: 'auto', promptLang: 'auto', timeoutMs: 60000 } }, catalog })

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/v1/audio/speech'))
    return speech.handler(req, res)
  res.writeHead(404).end()
})

server.listen(5210, '127.0.0.1', () => console.log('harness on 5210'))

const script = [
  { text: '第一句话。', stream: false },
  { text: '第二句话也说出来。', stream: false },
  { text: '第三句流式。', stream: true },
  { text: '第四句紧接着。', stream: false },
]

for (const item of script) {
  const started = Date.now()
  try {
    const response = await fetch('http://127.0.0.1:5210/v1/audio/speech', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: item.text, voice: voice.id, stream: item.stream }),
      signal: AbortSignal.timeout(70000),
    })
    const bytes = Buffer.from(await response.arrayBuffer()).byteLength
    console.log(`${item.stream ? 'stream' : 'plain '} "${item.text}" http=${response.status} total=${((Date.now() - started) / 1000).toFixed(2)}s bytes=${bytes}`)
  }
  catch (error) {
    console.log(`FAILED "${item.text}": ${error.name} ${error.message} after ${((Date.now() - started) / 1000).toFixed(1)}s`)
  }
}

console.log('stats', JSON.stringify(speech.stats().slice(-4)))
server.close()
