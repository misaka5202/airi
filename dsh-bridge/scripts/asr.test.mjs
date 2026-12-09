/**
 * Checks the ASR client against a fake FunASR service, so the request shape and
 * the failure codes stay pinned without a running Python process.
 */

import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createAsr } from '../asr.js'

let reply = { text: '你好世界', ms: 120 }
let status = 200
const seen = []

const server = createServer((req, res) => {
  const chunks = []
  req.on('data', chunk => chunks.push(chunk))
  req.on('end', () => {
    const body = Buffer.concat(chunks)
    seen.push({ url: req.url, type: req.headers['content-type'] ?? '', size: body.length })
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(status === 200 ? reply : { ok: false, error: 'bad-audio' }))
  })
})

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address()

const config = { asr: { backend: 'funasr', baseUrl: `http://127.0.0.1:${port}`, timeoutMs: 5000 } }
const asr = createAsr({ config })

// One clip becomes one multipart request and the transcript comes back whole.
const result = await asr.transcribe(Buffer.from('RIFF-fake'), { filename: 'clip.wav' })
assert.equal(result.text, '你好世界')
assert.equal(seen.length, 1)
assert.equal(seen[0].url, '/transcribe')
assert.match(seen[0].type, /^multipart\/form-data/u)
assert.ok(seen[0].size > 100)

// An unhealthy backend reports unreachable and does not throw.
const broken = createAsr({ config: { asr: { backend: 'funasr', baseUrl: 'http://127.0.0.1:1', timeoutMs: 500 } } })
const health = await broken.health()
assert.equal(health.reachable, false)
assert.equal(health.enabled, true)

// A disabled backend refuses immediately.
const off = createAsr({ config: { asr: { backend: 'off' } } })
await assert.rejects(() => off.transcribe(Buffer.from('x')), /asr backend disabled/u)

// A backend error surfaces as a 502 with its message.
status = 400
await assert.rejects(() => asr.transcribe(Buffer.from('x')), /HTTP 400/u)

server.close()
console.log('asr: PASS')
