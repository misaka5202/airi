/**
 * OpenAI-compatible surface over the Harness model layer.
 *
 * Any OpenAI client can point at `/airi-pet/api/v1` and use the model this
 * Harness already selected: the AIRI stage app, a speaker bridge, or a small
 * script. The translation stays narrow on purpose — text chat only, no tools,
 * no images — because the pet does not need them and a narrow bridge is easy
 * to reason about.
 */

const MAX_BODY_BYTES = 512 * 1024

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('body-too-large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      }
      catch {
        reject(new Error('invalid-json'))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, value, origin) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.byteLength),
    'cache-control': 'no-store',
  }
  if (origin)
    Object.assign(headers, origin)
  res.writeHead(status, headers)
  res.end(body)
}

/**
 * Whether an origin is served from this machine.
 * Ports differ between runs, so the check ignores the port.
 * @param {string} origin
 */
export function isLoopbackOrigin(origin) {
  try {
    const url = new URL(origin)
    return (url.protocol === 'http:' || url.protocol === 'https:')
      && (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]' || url.hostname === '::1')
  }
  catch {
    return false
  }
}

/**
 * Cross-origin headers for a configured allow-list. An empty list keeps the
 * route same-origin, so a random web page cannot spend the local model.
 * @param {string[]} allowed
 */
export function corsHeaders(req, allowed) {
  const origin = req.headers.origin
  if (!origin || !Array.isArray(allowed) || allowed.length === 0)
    return undefined
  if (allowed.includes('*'))
    return { 'access-control-allow-origin': '*' }
  // The bridge listens on loopback only, so any loopback page runs on the same machine as the model.
  // A dev server picks another port when 5173 is busy, which would otherwise break the stage app.
  if (!allowed.includes(origin) && !isLoopbackOrigin(origin))
    return undefined
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    vary: 'origin',
  }
}

/** Flatten OpenAI message content into one text block per message. */
function toMessages(list) {
  if (!Array.isArray(list))
    return []
  const messages = []
  for (const raw of list) {
    if (!raw || (raw.role !== 'user' && raw.role !== 'assistant'))
      continue
    const text = typeof raw.content === 'string'
      ? raw.content
      : Array.isArray(raw.content)
        ? raw.content
            .filter((part) => part?.type === 'text' && typeof part.text === 'string')
            .map((part) => part.text)
            .join('')
        : ''
    // Stage control tokens are UI directives. Left in the history they make the
    // provider reject the whole conversation.
    const cleaned = raw.role === 'assistant' ? text.replace(/<\|[^|]*\|>/g, ' ') : text
    const trimmed = cleaned.trim()
    if (trimmed === '')
      continue
    const previous = messages[messages.length - 1]
    if (previous && previous.role === raw.role) {
      // Repeated turns with no answer between them read as one message. Leaving
      // them apart makes the model answer nothing at all.
      previous.content[0].text = `${previous.content[0].text}
${trimmed}`.slice(0, 16000)
      continue
    }
    messages.push({ role: raw.role, content: [{ type: 'text', text: trimmed.slice(0, 16000) }] })
  }
  return flattenConversation(messages)
}

/**
 * The Harness stream rejects a request whose history holds an assistant turn,
 * so earlier turns travel as a transcript inside one user message.
 */
function flattenConversation(messages) {
  const last = messages[messages.length - 1]
  const history = messages.slice(0, -1)
  if (!last || history.length === 0)
    return messages
  const lines = history.map(entry => `${entry.role === 'assistant' ? '伊噜' : '用户'}：${entry.content[0].text}`)
  const header = ['之前的对话：', ...lines, '', '现在用户说：'].join(String.fromCharCode(10))
  const transcript = `${header}${last.content[0].text}`
  return [{ role: 'user', content: [{ type: 'text', text: transcript.slice(0, 16000) }] }]
}

/** Collect `system` + `developer` messages into one system prompt. */
function toSystem(list) {
  if (!Array.isArray(list))
    return undefined
  const parts = []
  for (const raw of list) {
    if (!raw || (raw.role !== 'system' && raw.role !== 'developer'))
      continue
    const text = typeof raw.content === 'string' ? raw.content : ''
    if (text.trim() !== '')
      parts.push(text.trim())
  }
  return parts.length > 0 ? parts.join('\n\n') : undefined
}

const completionId = () => `chatcmpl-${Math.random().toString(36).slice(2, 12)}`

/**
 * Build the `/v1/chat/completions` handler.
 * @param {object} deps
 * @param {() => { llm?: object, error?: string, provider?: string, model?: string }} deps.resolveRoute
 * @param {string} deps.persona
 * @param {string[]} deps.allowedOrigins
 */
function toOpenAiUsage(raw) {
  const input = Number(raw?.inputTokens ?? raw?.promptTokens ?? 0)
  const output = Number(raw?.outputTokens ?? raw?.completionTokens ?? 0)
  const total = Number(raw?.totalTokens ?? input + output)
  return {
    prompt_tokens: Number.isFinite(input) ? input : 0,
    completion_tokens: Number.isFinite(output) ? output : 0,
    total_tokens: Number.isFinite(total) ? total : 0,
  }
}

/**
 * Run one chat turn, retrying with the Harness selection when the provider
 * rejects the requested model name.
 *
 * Clients copy model ids freely, and a speech id reaching chat produced an empty
 * reply with only a `finish` event. The provider names the rejected model in the
 * failure, so the retry is decided on that message instead of guessing.
 */
async function* runTurn(route, options) {
  const fallback = route.selectionModel
  const attempt = model => route.llm.stream({ ...options, model })
  const rejectedName = message => /unknown model|has no model|model not found/i.test(message)
    && Boolean(fallback) && fallback !== route.model
  let rejected = false
  try {
    for await (const chunk of attempt(route.model)) {
      if (chunk?.type === 'finish' && chunk.reason?.kind === 'error') {
        const message = String(chunk.reason?.failure?.message ?? chunk.reason?.failure?.code ?? 'stream failed')
        if (rejectedName(message)) {
          rejected = true
          break
        }
        // An error the provider reported is a failure, not an empty answer.
        throw new Error(message)
      }
      yield chunk
    }
  }
  catch (error) {
    // A provider may also fail the call itself instead of reporting a reason.
    if (!rejectedName(String(error?.message ?? error)))
      throw error
    rejected = true
  }
  if (!rejected)
    return
  for await (const chunk of attempt(fallback))
    yield chunk
}

/** Stream outcomes, so a silent client can be told apart from a silent model. */
export const streamStats = []

function recordStream(entry) {
  streamStats.push(entry)
  if (streamStats.length > 30)
    streamStats.shift()
}

export function createChatCompletions({ resolveRoute, persona, allowedOrigins }) {
  return async (req, res) => {
    const cors = corsHeaders(req, allowedOrigins)
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors ?? {})
      res.end()
      return
    }
    if (req.method !== 'POST')
      return sendJson(res, 405, { error: { message: 'method-not-allowed', type: 'invalid_request_error' } }, cors)

    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { error: { message: error.message, type: 'invalid_request_error' } }, cors)
    }

    const messages = toMessages(body.messages)
    if (messages.length === 0 || messages[messages.length - 1].role !== 'user')
      return sendJson(res, 400, { error: { message: 'last message must be a user message', type: 'invalid_request_error' } }, cors)

    const route = resolveRoute(body.model)
    if (route.error)
      return sendJson(res, 503, { error: { message: route.error, type: 'server_error' } }, cors)

    // An empty persona means the client owns the prompt entirely.
    const system = toSystem(body.messages) || persona || undefined
    // The panel shows this trace, and a client that names a model the provider
    // cannot serve is the first thing to look at when a reply comes back empty.
    if (typeof route.record === 'function')
      route.record({
        model: route.model,
        stream: body.stream === true,
        messages: messages.length,
        // The exact shape the client sent, so a hang can be reproduced offline.
        body: JSON.stringify(body).slice(0, 20000),
      })
    const stream = body.stream === true
    const id = completionId()
    const created = Math.floor(Date.now() / 1000)

    if (!stream) {
      let answer = ''
      let usage
      try {
        for await (const chunk of runTurn(route, {
          provider: route.provider,
          system,
          messages,
        })) {
          if (chunk?.type === 'text-delta' && typeof chunk.text === 'string')
            answer += chunk.text
          if (chunk?.type === 'usage')
            usage = toOpenAiUsage(chunk.usage)
        }
      }
      catch (error) {
        return sendJson(res, 502, { error: { message: String(error?.message ?? error), type: 'upstream_error' } }, cors)
      }
      return sendJson(res, 200, {
        id,
        object: 'chat.completion',
        created,
        model: route.model,
        choices: [{ index: 0, message: { role: 'assistant', content: answer }, finish_reason: 'stop' }],
        usage: usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      }, cors)
    }

    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
      ...(cors ?? {}),
    })
    let frames = 0
    let chars = 0
    const first = () => {
      frames += 1
      res.write(`data: ${JSON.stringify({ id, object: 'chat.completion.chunk', created, model: route.model, choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }] })}

`)
    }
    const frame = (payload) => { frames += 1; res.write(`data: ${JSON.stringify(payload)}

`) }
    const delta = (content, finish) => frame({
      id,
      object: 'chat.completion.chunk',
      created,
      model: route.model,
      choices: [{ index: 0, delta: content === undefined ? {} : { content }, finish_reason: finish ?? null }],
    })

    const controller = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) {
        recordStream({ at: new Date().toISOString(), model: route.model, chars, frames, closed: true })
        console.warn('[airi-bridge] the client closed the stream early')
      }
      controller.abort()
    })

    let usage
    try {
      first()
      for await (const chunk of runTurn(route, {
        provider: route.provider,
        system,
        messages,
        signal: controller.signal,
      })) {
        if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
          chars += chunk.text.length
          delta(chunk.text)
        }
        if (chunk?.type === 'usage')
          usage = toOpenAiUsage(chunk.usage)
      }
      delta(undefined, 'stop')
      if (body.stream_options?.include_usage === true && usage) {
        frame({
          id,
          object: 'chat.completion.chunk',
          created,
          model: route.model,
          choices: [],
          usage,
        })
      }
      res.write('data: [DONE]\n\n')
      res.end()
    }
    catch (error) {
      if (!controller.signal.aborted) {
        recordStream({ at: new Date().toISOString(), model: route.model, chars, frames, closed: false, error: String(error?.message ?? error).slice(0, 400) })
        frame({ id, object: 'chat.completion.chunk', created, model: route.model, choices: [], error: { message: String(error?.message ?? error) } })
        res.write('data: [DONE]\n\n')
      }
      res.end()
    }
  }
}

/** Build the `/v1/models` handler, listing only the selected route. */
export function createModels({ resolveRoute, allowedOrigins }) {
  return (req, res) => {
    const cors = corsHeaders(req, allowedOrigins)
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors ?? {})
      res.end()
      return
    }
    if (req.method !== 'GET')
      return sendJson(res, 405, { error: { message: 'method-not-allowed', type: 'invalid_request_error' } }, cors)

    const route = resolveRoute()
    if (route.error)
      return sendJson(res, 503, { error: { message: route.error, type: 'server_error' } }, cors)

    sendJson(res, 200, {
      object: 'list',
      data: [{ id: route.model, object: 'model', created: 0, owned_by: route.provider }],
    }, cors)
  }
}
