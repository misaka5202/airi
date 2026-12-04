/**
 * @airi-dsh/pet — host half.
 *
 * Bridges the DeepSeek Harness model layer to the AIRI-style desktop pet UI:
 * no provider/model configuration lives in the pet, because every request is
 * dispatched through `ctx.llm.stream` using the model the Harness already has
 * selected (`ctx.agentDefaultModel.currentSelection()`).
 *
 * Runtime dependencies: none. The host imports nothing from the Harness
 * packages so the bundle resolves in any profile.
 *
 * @module @airi-dsh/pet
 */

import { createChatCompletions, createModels } from './openai.js'

/** Plugin id, must match the bundle row id in cordis.patch.yml. */
export const name = 'airi-pet'

/**
 * `webServer` is the only hard requirement. `llm` and `agentDefaultModel` are
 * resolved lazily through `ctx.inject`, so the plugin still loads (and reports
 * a readable error over HTTP) in a profile that has no model layer.
 */
export const inject = ['webServer']

const ROUTE_BASE = '/airi-pet/api'
const MAX_BODY_BYTES = 256 * 1024

const DEFAULT_CONFIG = {
  /** Wake word used by the browser speech recognizer. */
  wakeWord: '小爱',
  /** Personality line prepended to every pet conversation. */
  persona:
    '你是运行在 DeepSeek Harness 里的 AIRI 桌宠。用简短、自然、口语化的中文回答，'
    + '每次不超过三句话，不要使用 Markdown 列表或代码块，除非用户明确要求。',
  /** How many earlier turns the pet remembers when talking to the model. */
  maxHistory: 20,
  /**
   * Shared secret for the speaker bridge (`POST /airi-pet/api/voice`).
   * Empty means the bridge still accepts loopback requests without a token.
   */
  bridgeToken: '',
  /** Reject non-loopback callers of the speaker bridge. */
  bridgeLoopbackOnly: true,
  /**
   * Extra origins allowed to call the OpenAI-compatible surface. Empty keeps
   * it same-origin, so a random page cannot spend the local model.
   */
  allowedOrigins: [],
}

/* ------------------------------------------------------------------ helpers */

function readConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const config = { ...DEFAULT_CONFIG }
  if (typeof source.wakeWord === 'string' && source.wakeWord.trim() !== '')
    config.wakeWord = source.wakeWord.trim()
  if (typeof source.persona === 'string' && source.persona.trim() !== '')
    config.persona = source.persona.trim()
  if (Number.isFinite(source.maxHistory))
    config.maxHistory = Math.min(60, Math.max(0, Math.trunc(source.maxHistory)))
  if (typeof source.bridgeToken === 'string')
    config.bridgeToken = source.bridgeToken.trim()
  if (typeof source.bridgeLoopbackOnly === 'boolean')
    config.bridgeLoopbackOnly = source.bridgeLoopbackOnly
  if (Array.isArray(source.allowedOrigins))
    config.allowedOrigins = source.allowedOrigins.filter((item) => typeof item === 'string')
  return config
}

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.byteLength),
    'cache-control': 'no-store',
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

  // Fallback for a profile whose default-model service knows nothing yet:
  // ask the provider registry for its first entry and first declared model.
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
 * Stream one pet conversation. Writes SSE frames so the browser can render
 * tokens while the model is still talking.
 */
async function streamReply(res, route, messages, persona, signal) {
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
    const blocks = new Map()

    for await (const chunk of route.llm.stream({
      provider: route.provider,
      model: route.model,
      system: persona,
      messages,
      signal,
    })) {
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
        blocks.set(chunk.index ?? 0, (blocks.get(chunk.index ?? 0) ?? '') + chunk.text)
        answer += chunk.text
        write({ type: 'delta', text: chunk.text })
      }
      else if (chunk?.type === 'block-end' && chunk.block?.type === 'text') {
        const index = chunk.index ?? 0
        if (!blocks.has(index) && typeof chunk.block.text === 'string') {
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
    if (signal?.aborted) {
      try {
        write({ type: 'error', message: 'aborted' })
      }
      catch { /* client already gone */ }
      res.end()
      return
    }
    try {
      write({ type: 'error', message: error instanceof Error ? error.message : String(error) })
      res.end()
    }
    catch { /* client already gone */ }
  }
}

/** Non-streaming completion, used by the speaker bridge. */
async function complete(route, messages, persona) {
  let answer = ''
  const blocks = new Map()
  for await (const chunk of route.llm.stream({
    provider: route.provider,
    model: route.model,
    system: persona,
    messages,
  })) {
    if (chunk?.type === 'text-delta' && typeof chunk.text === 'string')
      answer += chunk.text
    else if (chunk?.type === 'block-end' && chunk.block?.type === 'text') {
      if (!blocks.has(chunk.index ?? 0))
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
 * Register the pet's HTTP surface.
 * @param ctx - Cordis context of the bundle row.
 * @param rawConfig - Row config from `cordis.patch.yml`.
 */
export function apply(ctx, rawConfig) {
  const config = readConfig(rawConfig)

  // Services are resolved on first use so a profile without a model layer
  // still loads the bundle and gets a readable HTTP error instead of a crash.
  const harness = { llm: undefined, defaultModel: undefined }
  const resolveHarness = () => {
    if (!harness.llm)
      harness.llm = ctx.get?.('llm') ?? ctx.llm
    if (!harness.defaultModel)
      harness.defaultModel = ctx.get?.('agentDefaultModel') ?? ctx.agentDefaultModel
    return harness
  }

  // The stage app needs the origin of this server, and the port changes between
  // launches. Look it up once at apply time and announce the full bridge URL.
  // `webServer` exposes different shapes across Harness builds, so every lookup
  // is optional and a missing port only shortens the announcement.
  const announcedPort = ctx.webServer?.port
    ?? ctx.webServer?.address?.port
    ?? ctx.webServer?.options?.port
  const bridgeUrl = `http://127.0.0.1:${announcedPort ?? '<harness port>'}${ROUTE_BASE}/v1/`
  console.info(`[airi-pet] OpenAI-compatible bridge for the AIRI stage app: ${bridgeUrl}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/state`,
    handler: (req, res) => {
      if (req.method !== 'GET')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
      const model = modelSummary(resolveHarness())
      // The port of the Harness web server changes between launches, so the
      // state payload carries the exact OpenAI-compatible base URL a stage app
      // must paste into its `dsh` provider instead of a remembered port.
      const host = req.headers?.host ?? '127.0.0.1'
      sendJson(res, 200, {
        ok: true,
        wakeWord: config.wakeWord,
        model,
        voice: { bridge: true },
        bridgeBaseUrl: `http://${host}${ROUTE_BASE}/v1/`,
      })
    },
  }), 'airi-pet: state route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/models`,
    handler: (req, res) => {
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
    },
  }), 'airi-pet: models route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/chat`,
    handler: async (req, res) => {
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
      await streamReply(res, route, messages, config.persona, controller.signal)
    },
  }), 'airi-pet: chat route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/voice`,
    handler: async (req, res) => {
      if (req.method !== 'POST')
        return sendJson(res, 405, { ok: false, error: 'method-not-allowed' })
      if (config.bridgeLoopbackOnly && !isLoopback(req))
        return sendJson(res, 403, { ok: false, error: 'loopback-only' })
      if (config.bridgeToken !== '') {
        const token = req.headers['x-airi-pet-token']
        if (token !== config.bridgeToken)
          return sendJson(res, 401, { ok: false, error: 'bad-token' })
      }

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

      try {
        const reply = await complete(route, toMessages([{ role: 'user', text }], config.maxHistory), config.persona)
        sendJson(res, 200, { ok: true, reply, provider: route.provider, model: route.model })
      }
      catch (error) {
        sendJson(res, 502, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'airi-pet: voice bridge route')

  // OpenAI-compatible surface: any OpenAI client reaches the Harness model
  // through one base URL, so no client keeps its own provider settings.
  const openAiDeps = {
    resolveRoute: (modelOverride) => currentRoute(resolveHarness(), modelOverride),
    persona: config.persona,
    allowedOrigins: config.allowedOrigins,
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/v1/models`,
    handler: createModels(openAiDeps),
  }), 'airi-pet: openai models route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/v1/chat/completions`,
    handler: createChatCompletions(openAiDeps),
  }), 'airi-pet: openai chat route')
}
