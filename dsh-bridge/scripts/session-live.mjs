// Drives a keep-open conversation against a running bridge.
// Usage: node scripts/session-live.mjs [baseUrl]
const base = (process.argv[2] ?? 'http://127.0.0.1:5199').replace(/\/$/, '')

async function json(path, body) {
  const answer = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  return answer.json()
}

const created = await json('/v1/session', { system: '你是伊噜，回答要短。' })
if (!created.ok) {
  console.error('create failed:', created)
  process.exit(1)
}
const id = created.id
console.log('session', id)

const controller = new AbortController()
const stream = await fetch(`${base}/v1/session/${id}/stream`, { signal: controller.signal })
const reader = stream.body.getReader()
const decoder = new TextDecoder()
let deltas = 0
let cutSent = false

void (async () => {
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done)
        break
      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split(String.fromCharCode(10, 10))
      buffer = frames.pop() ?? ''
      for (const frame of frames) {
        const line = frame.split(String.fromCharCode(10)).find(part => part.startsWith('data: '))
        if (!line)
          continue
        const event = JSON.parse(line.slice(6))
        if (event.type === 'delta') {
          deltas += 1
          process.stdout.write(event.text)
          if (deltas === 3 && !cutSent) {
            cutSent = true
            console.log('')
            console.log('--- sending a second input while she talks')
            void json(`/v1/session/${id}/input`, { text: '换个话题，用两个字说你在干嘛' })
          }
        }
        else if (event.type === 'done') {
          console.log('')
          console.log('--- done', JSON.stringify({ cut: event.cut, messages: event.messages }))
          // A cut starts the queued turn, so only an uncut answer ends the run.
          if (!event.cut) {
            console.log('--- state', JSON.stringify(await (await fetch(`${base}/v1/session/${id}`)).json()))
            controller.abort()
            return
          }
        }
        else if (event.type !== 'hello') {
          console.log('--- event', JSON.stringify(event))
        }
      }
    }
  }
  catch (error) {
    if (!controller.signal.aborted)
      console.error('stream error', error.message)
  }
})()

await json(`/v1/session/${id}/input`, { text: '用一句话介绍你自己，然后说你在等谁' })
await new Promise(resolve => setTimeout(resolve, 22000))
controller.abort()
console.log('timeout')
process.exit(0)
