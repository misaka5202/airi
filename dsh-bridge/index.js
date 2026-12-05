/**
 * @airi-dsh/bridge — host half.
 *
 * Exposes the model the Harness already has selected over an
 * OpenAI-compatible HTTP surface, so an AIRI stage app reaches it with no
 * provider or API-key configuration of its own.
 *
 * Two transports serve the same routes:
 * - a standalone loopback server on a fixed port, because the desktop Harness
 *   picks a random web port on every launch and the stage app needs a stable
 *   base URL;
 * - the Harness web server, so a page already inside the Harness UI can use
 *   same-origin paths.
 *
 * Runtime dependencies: none. The host imports nothing from the Harness
 * packages so the bundle resolves in any profile.
 *
 * @module @airi-dsh/bridge
 */

import { createServer } from 'node:http'

import { createChatCompletions, createModels, isLoopbackOrigin } from './openai.js'

/** Plugin id, must match the bundle row id in cordis.patch.yml. */
export const name = 'airi-bridge'

/**
 * `webServer` is optional: the plugin still works through the standalone
 * listener when a profile has no web server. `llm` and `agentDefaultModel` are
 * resolved lazily, so a profile without a model layer still loads.
 */
export const inject = []

const ROUTE_BASE = '/airi-pet/api'
const MAX_BODY_BYTES = 256 * 1024

/** Origins the stage app runs on in development and in a preview build. */
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]

const DEFAULT_CONFIG = {
  /** Standalone listener port. 0 disables the standalone transport. */
  port: 5199,
  /** Standalone listener address. Keep loopback so the model stays local. */
  host: '127.0.0.1',
  /**
   * Personality line prepended to a conversation. Empty by default: AIRI owns
   * characters, memory and system prompts, and the bridge must not add a
   * second voice on top of them.
   */
  persona: '',
  /** How many earlier turns a stateless caller may replay. */
  maxHistory: 20,
  /** Shared secret for `POST /voice`. Empty accepts loopback requests. */
  bridgeToken: '',
  /** Reject non-loopback callers of the speaker bridge. */
  bridgeLoopbackOnly: true,
  /** Extra origins allowed to call the OpenAI-compatible surface. */
  allowedOrigins: [...DEFAULT_ALLOWED_ORIGINS],
}

/* ------------------------------------------------------------------ helpers */

function readConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const config = { ...DEFAULT_CONFIG, allowedOrigins: [...DEFAULT_ALLOWED_ORIGINS] }

  if (Number.isFinite(source.port))
    config.port = Math.max(0, Math.trunc(source.port))
  if (typeof source.host === 'string' && source.host.trim() !== '')
    config.host = source.host.trim()
  if (typeof source.persona === 'string')
    config.persona = source.persona.trim()
  if (Number.isFinite(source.maxHistory))
    config.maxHistory = Math.min(60, Math.max(0, Math.trunc(source.maxHistory)))
  if (typeof source.bridgeToken === 'string')
    config.bridgeToken = source.bridgeToken.trim()
  if (typeof source.bridgeLoopbackOnly === 'boolean')
    config.bridgeLoopbackOnly = source.bridgeLoopbackOnly
  if (Array.isArray(source.allowedOrigins)) {
    const extra = source.allowedOrigins.filter((item) => typeof item === 'string')
    config.allowedOrigins = [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra])]
  }

  return config
}

function sendJson(res, status, value, extraHeaders) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.byteLength),
    'cache-control': 'no-store',
    ...extraHeaders,
  })
  res.end(body)
}

function readBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('body-too-large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'))
      }
      catch {
        reject(new Error('invalid-json'))
      }
    })
    req.on('error', reject)
  })
}

function isLoopback(req) {
  const address = req.socket?.remoteAddress ?? ''
  return address === '127.0.0.1'
    || address === '::1'
    || address === '::ffff:127.0.0.1'
}

/** Normalize a client-supplied transcript into llm message blocks. */
function toMessages(history, limit) {
  if (!Array.isArray(history))
    return []
  const messages = []
  for (const item of history.slice(-limit * 2)) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant'))
      continue
    const text = typeof item.text === 'string'
      ? item.text
      : Array.isArray(item.content)
        ? item.content.filter((part) => part?.type === 'text').map((part) => part.text).join('')
        : ''
    const trimmed = text.trim()
    if (trimmed === '')
      continue
    messages.push({ role: item.role, content: [{ type: 'text', text: trimmed.slice(0, 8000) }] })
  }
  return messages
}

/** Read the model the Harness currently uses; never writes host configuration. */
function currentRoute(harness, modelOverride) {
  const llm = harness.llm
  if (!llm || typeof llm.stream !== 'function')
    return { error: 'llm-unavailable' }

  let selection
  try {
    selection = harness.defaultModel?.currentSelection?.()
  }
  catch {
    selection = undefined
  }

  if (selection?.provider && selection?.model) {
    const model = typeof modelOverride === 'string' && modelOverride.trim() !== '' ? modelOverride.trim() : selection.model
    return { llm, provider: selection.provider, model, source: 'harness' }
  }

  // Fallback for a profile whose default-model service knows nothing yet: ask
  // the provider registry for its first entry and first declared model.
  let provider
  try {
    provider = llm.listProviders?.().find((entry) => entry?.id) ?? undefined
  }
  catch {
    provider = undefined
  }
  if (!provider)
    return { error: 'no-model-selected' }

  const model = firstModelOf(provider)
  if (!model)
    return { error: 'no-model-selected' }
  return { llm, provider: provider.id, model, source: 'provider-registry' }
}

function firstModelOf(provider) {
  const models = provider?.models
  if (!Array.isArray(models) || models.length === 0)
    return undefined
  const first = models[0]
  if (typeof first === 'string')
    return first
  return typeof first?.id === 'string' ? first.id : undefined
}

function modelSummary(harness) {
  const route = currentRoute(harness)
  if (route.error)
    return { ok: false, error: route.error }
  let label = route.model
  try {
    const provider = harness.llm?.listProviders?.().find((entry) => entry?.id === route.provider)
    if (provider?.name)
      label = `${provider.name} · ${route.model}`
  }
  catch { /* keep the bare model id */ }
  return { ok: true, provider: route.provider, model: route.model, label, source: route.source }
}

/**
 * Stream one conversation as SSE frames.
 *
 * `system` is passed through only when the caller supplied one, so a bridge
 * with an empty persona adds nothing to the prompt.
 */
async function streamReply(res, route, messages, system, signal) {
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  })
  const write = (frame) => res.write(`data: ${JSON.stringify(frame)}\n\n`)

  try {
    write({ type: 'start', provider: route.provider, model: route.model })
    let answer = ''
    const seen = new Set()

    for await (const chunk of route.llm.stream({
      provider: route.provider,
      model: route.model,
      ...(system ? { system } : {}),
      messages,
      signal,
    })) {
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
        seen.add(chunk.index ?? 0)
        answer += chunk.text
        write({ type: 'delta', text: chunk.text })
      }
      else if (chunk?.type === 'block-end' && chunk.block?.type === 'text') {
        const index = chunk.index ?? 0
        if (!seen.has(index) && typeof chunk.block.text === 'string') {
          answer += chunk.block.text
          write({ type: 'delta', text: chunk.block.text })
        }
      }
      else if (chunk?.type === 'finish') {
        const kind = chunk.reason?.kind
        if (kind === 'error' || kind === 'aborted') {
          const detail = chunk.reason?.failure?.message ?? chunk.reason?.failure ?? kind
          write({ type: 'error', message: String(detail) })
          res.end()
          return
        }
      }
      else if (chunk?.type === 'usage') {
        write({ type: 'usage', usage: chunk.usage ?? null })
      }
    }

    write({ type: 'done', text: answer })
    res.end()
  }
  catch (error) {
    const message = signal?.aborted ? 'aborted' : (error instanceof Error ? error.message : String(error))
    try {
      write({ type: 'error', message })
      res.end()
    }
    catch { /* client already gone */ }
  }
}

/** Non-streaming completion, used by the speaker bridge. */
async function complete(route, messages, system) {
  let answer = ''
  const seen = new Set()
  for await (const chunk of route.llm.stream({
    provider: route.provider,
    model: route.model,
    ...(system ? { system } : {}),
    messages,
  })) {
    if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
      seen.add(chunk.index ?? 0)
      answer += chunk.text
    }
    else if (chunk?.type === 'block-end' && chunk.block?.type === 'text') {
      if (!seen.has(chunk.index ?? 0))
        answer += chunk.block.text ?? ''
    }
    else if (chunk?.type === 'finish') {
      const kind = chunk.reason?.kind
      if (kind === 'error' || kind === 'aborted')
        throw new Error(String(chunk.reason?.failure?.message ?? kind))
    }
  }
  return answer.trim()
}

/* -------------------------------------------------------------------- plugin */

/**
 * Register the bridge routes.
 * @param ctx - Cordis context of the bundle row.
 * @param rawConfig - Row config from `cordis.patch.yml`.
 */
export function apply(ctx, rawConfig) {
  const config = readConfig(rawConfig)

  const harness = { llm: undefined, defaultModel: undefined }
  const resolveHarness = () => {
    if (!harness.llm)
      harness.llm = ctx.get?.('llm') ?? ctx.llm
    if (!harness.defaultModel)
      harness.defaultModel = ctx.get?.('agentDefaultModel') ?? ctx.agentDefaultModel
    return harness
  }

  // Cordis refuses a property read that a plugin did not declare, and this
  // bundle must load in a profile that has no web server at all, so the service
  // is looked up defensively instead of being added to `inject`.
  let webServer
  try {
    webServer = ctx.get?.('webServer') ?? undefined
  }
  catch {
    webServer = undefined
  }

  /** @type {Array<{ path: string, handler: (req: any, res: any) => any }>} */
  const routes = []
  const mount = (path, handler) => {
    routes.push({ path, handler })
    if (!webServer?.register)
      return
    try {
      ctx.effect(() => webServer.register({ kind: 'exact', path, handler }), `airi-bridge: ${path}`)
    }
    catch (error) {
      console.warn(`[airi-bridge] cannot mount ${path} on the Harness web server: ${error?.message ?? error}`)
    }
  }

  mount(`${ROUTE_BASE}/state`, (req, res) => {
    if (req.method !== 'GET')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    const model = modelSummary(resolveHarness())
    sendJson(res, 200, {
      ok: true,
      model,
      bridgeBaseUrl: `http://${config.host}:${config.port}/v1/`,
      persona: config.persona === '' ? null : config.persona,
    })
  })

  mount(`${ROUTE_BASE}/models`, (req, res) => {
    if (req.method !== 'GET')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    const current = modelSummary(resolveHarness())
    let providers = []
    try {
      providers = (harness.llm?.listProviders?.() ?? []).map((entry) => ({
        id: entry?.id,
        name: entry?.name ?? entry?.id,
        models: Array.isArray(entry?.models)
          ? entry.models.map((model) => (typeof model === 'string' ? model : model?.id)).filter(Boolean)
          : [],
      }))
    }
    catch { /* registry stays empty */ }
    sendJson(res, 200, { ok: true, current, providers })
  })

  mount(`${ROUTE_BASE}/chat`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })

    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }

    const messages = toMessages(body?.history, config.maxHistory)
    if (messages.length === 0 || messages[messages.length - 1].role !== 'user')
      return sendJson(res, 400, { ok: false, error: 'last-message-must-be-user' })

    const route = currentRoute(resolveHarness())
    if (route.error)
      return sendJson(res, 503, { ok: false, error: route.error })

    const controller = new AbortController()
    res.on('close', () => controller.abort())
    const system = typeof body?.persona === 'string' && body.persona.trim() !== ''
      ? body.persona.trim()
      : config.persona
    await streamReply(res, route, messages, system, controller.signal)
  })

  mount(`${ROUTE_BASE}/voice`, async (req, res) => {
    if (req.method !== 'POST')
      return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
    if (config.bridgeLoopbackOnly && !isLoopback(req))
      return sendJson(res, 403, { ok: false, error: 'loopback-only' })
    if (config.bridgeToken !== '' && req.headers['x-airi-dsh-token'] !== config.bridgeToken)
      return sendJson(res, 401, { ok: false, error: 'bad-token' })

    let body
    try {
      body = await readBody(req)
    }
    catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message })
    }

    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    if (text === '')
      return sendJson(res, 400, { ok: false, error: 'empty-text' })

    const route = currentRoute(resolveHarness())
    if (route.error)
      return sendJson(res, 503, { ok: false, error: route.error })

    // The speaker keeps its own persona setting; the bridge adds none.
    const system = typeof body?.persona === 'string' && body.persona.trim() !== ''
      ? body.persona.trim()
      : config.persona

    try {
      const reply = await complete(route, toMessages([{ role: 'user', text }], config.maxHistory), system)
      sendJson(res, 200, { ok: true, reply, provider: route.provider, model: route.model })
    }
    catch (error) {
      sendJson(res, 502, { ok: false, error: error instanceof Error ? error.message : String(error) })
    }
  })

  // OpenAI-compatible surface: any OpenAI client reaches the Harness model
  // through one base URL, so no client keeps its own provider settings.
  const openAiDeps = {
    resolveRoute: (modelOverride) => currentRoute(resolveHarness(), modelOverride),
    persona: config.persona,
    allowedOrigins: config.allowedOrigins,
  }

  mount(`${ROUTE_BASE}/v1/models`, createModels(openAiDeps))
  mount(`${ROUTE_BASE}/v1/chat/completions`, createChatCompletions(openAiDeps))

  if (config.port <= 0) {
    console.info('[airi-bridge] standalone listener disabled (port 0)')
    return
  }

  // Short paths on the standalone listener, so a client configures
  // `http://127.0.0.1:5199/v1/` and nothing else.
  const aliases = new Map([
    ['/v1/models', `${ROUTE_BASE}/v1/models`],
    ['/v1/chat/completions', `${ROUTE_BASE}/v1/chat/completions`],
    ['/voice', `${ROUTE_BASE}/voice`],
    ['/models', `${ROUTE_BASE}/models`],
    ['/chat', `${ROUTE_BASE}/chat`],
    ['/state', `${ROUTE_BASE}/state`],
  ])

  const recentRequests = []
  const server = createServer((req, res) => {
    let path
    try {
      path = new URL(req.url, 'http://127.0.0.1').pathname
    }
    catch {
      return sendJson(res, 400, { ok: false, error: 'bad-url' })
    }

    if (path === '/debug/requests') {
      return sendJson(res, 200, { requests: recentRequests })
    }
    recentRequests.push({ at: new Date().toISOString(), method: req.method, path, origin: req.headers?.origin ?? null })
    if (recentRequests.length > 40)
      recentRequests.splice(0, recentRequests.length - 40)

    if (path === '/' || path === '/health') {
      const model = modelSummary(resolveHarness())
      const origin = req.headers?.origin
      const headers = origin && (config.allowedOrigins.includes(origin) || isLoopbackOrigin(origin))
        ? {
            'access-control-allow-origin': origin,
            'access-control-allow-credentials': 'true',
            'vary': 'origin',
          }
        : {}
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          ...headers,
          'access-control-allow-methods': 'GET,POST,OPTIONS',
          'access-control-allow-headers': 'content-type,authorization',
          'access-control-max-age': '600',
        })
        res.end()
        return
      }
      return sendJson(res, 200, {
        ok: true,
        bridge: `http://${config.host}:${config.port}/v1/`,
        ...model,
      }, headers)
    }

    const target = aliases.get(path) ?? path
    const route = routes.find((entry) => entry.path === target)
      // Accept the Harness-prefixed paths on the standalone port too.
      ?? routes.find((entry) => entry.path === `${ROUTE_BASE}${path}`)

    if (!route)
      return sendJson(res, 404, { ok: false, error: 'not-found', path })

    return route.handler(req, res)
  })

  server.on('error', (error) => {
    console.warn(`[airi-bridge] cannot listen on ${config.host}:${config.port}: ${error?.message ?? error}`)
  })

  server.listen(config.port, config.host, () => {
    console.info(`[airi-bridge] OpenAI-compatible bridge: http://${config.host}:${config.port}/v1/`)
    const model = modelSummary(resolveHarness())
    if (model.ok)
      console.info(`[airi-bridge] serving model ${model.label}`)
    else
      console.info(`[airi-bridge] no model selected yet: ${model.error}`)
  })

  ctx.effect(() => () => {
    try {
      server.close()
    }
    catch { /* already closed */ }
  }, 'airi-bridge: standalone listener')
}
