/**
 * A conversation the caller keeps open. Each transcript chunk arrives as an
 * input, the answer streams back over one event connection, and a new input
 * cuts the answer that is still playing.
 *
 * The model work stays on the Harness: a turn is the same `llm.stream` call a
 * chat completion makes, with the whole history attached, so the provider's
 * prefix cache pays for the repeated prefix.
 */

// The pet runs until the window is closed, so a quiet afternoon must not drop
// the conversation. Zero means the sweep keeps every session.
// Tool definitions arrive OpenAI-shaped and must be translated before the turn.
import { toTools } from './openai.js'

const IDLE_LIMIT_MS = 0
const MAX_MESSAGES = 400
const KEEP_RECENT = 10
const CHARS_PER_TOKEN = 2.4

function idOf() {
  return `s_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
}

function textOf(message) {
  return (message.content ?? [])
    .filter(part => part?.type === 'text')
    .map(part => part.text)
    .join('')
}

export function createSessionService({ resolveRoute, runTurn, persona, log, limitTokens = 12000, tools: toolSet, memoryText }) {
  const sessions = new Map()

  function session(id) {
    return sessions.get(id)
  }

  function publish(entry, event) {
    for (const listener of entry.listeners) {
      try {
        listener(event)
      }
      catch {
        // A closed stream must not take the turn down with it.
      }
    }
  }

  function prune(entry) {
    if (entry.messages.length > MAX_MESSAGES)
      entry.messages.splice(0, entry.messages.length - MAX_MESSAGES)
  }

  function estimateTokens(messages) {
    let chars = 0
    for (const message of messages) {
      for (const part of message.content ?? []) {
        if (part?.type === 'text' && typeof part.text === 'string')
          chars += part.text.length
      }
    }
    return Math.round(chars / CHARS_PER_TOKEN)
  }

  /**
   * Folds the oldest part of the history into one paragraph kept in the system
   * prompt. The summary replaces the messages, so the next turn pays for the
   * paragraph instead of the transcript.
   */
  async function fold(entry) {
    if (entry.compacting || entry.messages.length <= KEEP_RECENT + 2)
      return
    if (estimateTokens(entry.messages) < limitTokens)
      return

    const keep = entry.messages.slice(-KEEP_RECENT)
    const foldable = entry.messages.slice(0, entry.messages.length - KEEP_RECENT)
    if (foldable.length === 0)
      return

    entry.compacting = true
    publish(entry, { type: 'state', state: 'folding' })
    const route = resolveRoute(entry.model)
    if (!route.error) {
      const transcript = foldable
        .map((message) => {
          const who = message.role === 'user' ? '对方' : '伊噜'
          return `${who}：${textOf(message)}`
        })
        .join(String.fromCharCode(10))
      const ask = [{ role: 'user', content: [{ type: 'text', text: `把下面这段对话压成要点。保留事实、人名、约定、未完成的事，去掉寒暄。只要要点，不要评论。${String.fromCharCode(10, 10)}${transcript}` }] }]
      let summary = ''
      try {
        for await (const chunk of runTurn(route, {
          provider: route.provider,
          system: '你负责压缩对话记录，输出中文要点，不超过 300 字。',
          messages: ask,
        })) {
          if (chunk?.type === 'text-delta' && typeof chunk.text === 'string')
            summary += chunk.text
          if (entry.cut)
            break
        }
      }
      catch (error) {
        log(`fold failed: ${error?.message ?? error}`)
      }
      const trimmed = summary.trim()
      if (trimmed !== '') {
        entry.summary = entry.summary ? `${entry.summary}${String.fromCharCode(10)}${trimmed}` : trimmed
        entry.messages = keep
        entry.folds += 1
        publish(entry, { type: 'folded', folds: entry.folds, kept: keep.length, summary: trimmed.slice(0, 400) })
      }
    }
    entry.compacting = false
    publish(entry, { type: 'state', state: 'idle' })
  }
  /** Runs one turn for the session, streaming text into its listeners. */
  function systemFor(entry) {
    const base = entry.system || persona || ''
    let memory = ''
    try {
      memory = typeof memoryText === 'function' ? String(memoryText() ?? '').slice(-2500) : ''
    }
    catch {
      memory = ''
    }
    if (!entry.summary)
      return base || undefined
    const folded = `此前对话的要点：${String.fromCharCode(10)}${entry.summary}`
    const parts = [base, memory ? `长期记忆：${String.fromCharCode(10)}${memory}` : '', folded].filter(part => part !== '')
    return parts.join(String.fromCharCode(10, 10))
  }

  async function turn(entry) {
    if (entry.running)
      return
    entry.running = true
    entry.cut = false
    entry.state = 'thinking'
    publish(entry, { type: 'state', state: 'thinking' })

    const route = resolveRoute(entry.model)
    if (route.error) {
      entry.running = false
      entry.state = 'idle'
      publish(entry, { type: 'error', error: route.error })
      return
    }

    let answer = ''
    const toolDefinitions = toTools(toolSet?.definitions ?? [])
    let roundText = ''
    const exchange = []
    let rounds = 0
    try {
      while (rounds < 4 && !entry.cut) {
        rounds += 1
        roundText = ''
        const calls = []
        for await (const chunk of runTurn(route, {
          provider: route.provider,
          system: systemFor(entry),
          messages: [...entry.messages, ...exchange],
          ...(toolDefinitions.length > 0 ? { tools: toolDefinitions } : {}),
        })) {
          if (entry.cut)
            break
          if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
            roundText += chunk.text
            answer += chunk.text
            if (entry.state !== 'speaking') {
              entry.state = 'speaking'
              publish(entry, { type: 'state', state: 'speaking' })
            }
            publish(entry, { type: 'delta', text: chunk.text })
          }
          if (chunk?.type === 'block-end' && chunk.block?.type === 'tool-call')
            calls.push(chunk.block)
        }
        if (entry.cut || calls.length === 0)
          break

        // The model asked for tools: record the call, run it, answer again.
        exchange.push({
          role: 'assistant',
          source: { kind: 'model' },
          content: [
            ...(roundText.trim() !== '' ? [{ type: 'text', text: roundText.trim() }] : []),
            ...calls.map((call, index) => ({
              type: 'tool-call',
              id: typeof call.id === 'string' ? call.id : `call-${index}`,
              name: typeof call.name === 'string' ? call.name : '',
              arguments: typeof call.arguments === 'string' ? call.arguments : JSON.stringify(call.arguments ?? {}),
            })),
          ],
        })
        for (const call of calls) {
          const callId = typeof call.id === 'string' ? call.id : ''
          let result
          try {
            const args = typeof call.arguments === 'string' ? JSON.parse(call.arguments || '{}') : (call.arguments ?? {})
            result = await toolSet.handle(call.name, args)
          }
          catch (error) {
            result = JSON.stringify({ ok: false, error: String(error?.message ?? error) })
          }
          publish(entry, { type: 'tool', name: call.name, result: String(result).slice(0, 300) })
          exchange.push({
            role: 'tool',
            toolCallId: callId,
            source: { kind: 'tool', callId },
            content: [{ type: 'text', text: String(result).slice(0, 8000) }],
          })
        }
      }
    }
    catch (error) {
      publish(entry, { type: 'error', error: String(error?.message ?? error) })
    }

    if (exchange.length > 0)
      entry.messages.push(...exchange)

    const trimmed = (roundText || answer).trim()
    if (trimmed !== '') {
      entry.messages.push({
        role: 'assistant',
        source: { kind: 'model' },
        content: [{ type: 'text', text: trimmed }],
      })
      prune(entry)
    }

    const wasCut = entry.cut
    entry.running = false
    entry.cut = false
    entry.state = 'idle'
    publish(entry, { type: 'state', state: 'idle' })
    publish(entry, { type: 'done', text: trimmed, cut: wasCut, messages: entry.messages.length })

    if (entry.pending !== null) {
      // The text that cut the answer waits until the truncated answer is in the
      // history, so the order stays user, assistant, user.
      const text = entry.pending
      entry.pending = null
      entry.messages.push({ role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] })
      prune(entry)
      void (async () => {
        await fold(entry)
        await turn(entry)
      })()
    }
  }

  async function append(entry, text) {
    const trimmed = String(text ?? '').trim()
    if (trimmed === '')
      return { ok: false, error: 'empty-text' }

    entry.lastInputAt = Date.now()

    if (entry.running) {
      // The caller spoke while an answer was still streaming: hold the text,
      // cut the answer, and let the turn queue it once the cut settles.
      // Speech keeps arriving while she talks: one cut, and every new chunk
      // joins the text that will start the next turn.
      entry.cut = true
      entry.pending = entry.pending ? `${entry.pending} ${trimmed}` : trimmed
      publish(entry, { type: 'cut' })
      return { ok: true, queued: true, state: entry.state }
    }

    entry.messages.push({ role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: trimmed }] })
    prune(entry)
    void (async () => {
      await fold(entry)
      if (entry.running)
        return
      await turn(entry)
    })()
    return { ok: true, queued: false, state: entry.state }
  }

  function create({ system, model } = {}) {
    const id = idOf()
    const entry = {
      id,
      system: typeof system === 'string' ? system : '',
      model: typeof model === 'string' && model.trim() !== '' ? model : undefined,
      messages: [],
      listeners: new Set(),
      state: 'idle',
      running: false,
      cut: false,
      pending: null,
      summary: '',
      folds: 0,
      compacting: false,
      createdAt: Date.now(),
      lastInputAt: Date.now(),
    }
    sessions.set(id, entry)
    return entry
  }

  const sweeper = setInterval(() => {
    const now = Date.now()
    for (const [id, entry] of sessions) {
      if (entry.running)
        continue
      if (IDLE_LIMIT_MS > 0 && now - entry.lastInputAt > IDLE_LIMIT_MS) {
        sessions.delete(id)
        log(`session ${id} expired`)
      }
    }
  }, 60 * 1000)
  sweeper.unref?.()

  return {
    create,
    session,
    append,
    interrupt(entry) {
      if (!entry.running)
        return { ok: true, interrupted: false }
      entry.cut = true
      entry.pending = null
      publish(entry, { type: 'cut' })
      return { ok: true, interrupted: true }
    },
    summary(entry) {
      return {
        id: entry.id,
        state: entry.state,
        messages: entry.messages.length,
        lastInputAt: entry.lastInputAt,
        folds: entry.folds,
        summary: entry.summary.slice(0, 120),
        last: textOf(entry.messages[entry.messages.length - 1] ?? {}).slice(0, 200),
      }
    },
    close() {
      clearInterval(sweeper)
      for (const entry of sessions.values()) {
        entry.cut = true
        entry.listeners.clear()
      }
      sessions.clear()
    },
    size: () => sessions.size,
  }
}
