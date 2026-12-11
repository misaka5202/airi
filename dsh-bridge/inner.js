/**
 * Inner loop: observation diff → periodic reflection → thoughts.
 *
 * P0 + P1 of the companion roadmap. Nothing here speaks on its own: it turns
 * the read-only observation stream into a small file of judgements the pet can
 * read (`~/.airi-bridge/memory/thoughts.md`) plus two HTTP surfaces.
 *
 * The loop is deliberately cheap: one `snapshot()` per minute, one model call
 * every `reflectMs` (default 8 minutes) and only when something actually
 * changed.
 */

import fs from 'node:fs'
import nodePath from 'node:path'
import { homedir } from 'node:os'

import { snapshot } from './observe.js'

const STATE_DIR = nodePath.join(homedir(), '.airi-bridge')
const THOUGHTS_FILE = nodePath.join(STATE_DIR, 'memory', 'thoughts.md')

const ERROR_HINTS = /(error|failed|failure|traceback|exception|cannot find|not found|失败|报错|异常|超时|timeout)/i
const BUILD_HINTS = /(build|test|vitest|typecheck|install|deploy|编译|构建|测试)/i

/** How much a single observation deserves to be remembered. */
export function importanceOf(item) {
  const text = String(item.text || '')
  if (ERROR_HINTS.test(text))
    return 9
  if (BUILD_HINTS.test(text))
    return 6
  if (item.kind === 'clipboard')
    return 4
  if (item.kind === 'process')
    return 3
  return item.score > 0.7 ? 4 : 2
}

function ensureDirs() {
  fs.mkdirSync(nodePath.dirname(THOUGHTS_FILE), { recursive: true })
}

function appendThought(thought) {
  ensureDirs()
  const stamp = new Date(thought.at).toISOString().slice(0, 16).replace('T', ' ')
  fs.appendFileSync(THOUGHTS_FILE, `- ${stamp} | ${thought.importance} | ${thought.text.replace(/\s+/g, ' ').trim()}\n`, 'utf8')
}

const REFLECT_PROMPT = `你在旁观一个人用电脑。你是他的伙伴，说话简短，不奉承。

根据下面这些刚发生的变化，用不超过两句话写出：
1. 他现在大概在做什么
2. 他卡在哪里，或者接下来可能要做什么

要求：
- 只写你从证据里能推出来的，不要编造细节
- 不要罗列文件路径，说人话
- 如果这些变化看不出任何有意义的东西，只输出 SILENCE`

export function createInner({ ask, pollMs = 60_000, reflectMs = 8 * 60_000, log = console, quota = 60, screenIdleMs = 90_000 } = {}) {
  let buffer = []
  let thoughts = []
  let lastSnapshotKeys = new Set()
  let lastReflectAt = 0
  let lastActivityAt = Date.now()
  let lastScreenAt = Date.now()
  let screenPaused = false
  let timer = null
  let running = false

  const keyOf = item => `${item.kind}|${item.text}`

  function screenIsIdle(now = Date.now()) {
    return screenPaused || now - lastScreenAt > screenIdleMs
  }

  /** Read the machine and keep only what changed since the previous tick. */
  async function observeOnce({ fresh = false } = {}) {
    const result = await snapshot({ horizon: fresh ? 240 : 180 })
    const fresh_items = []
    const keys = new Set()
    for (const item of result.items) {
      const key = keyOf(item)
      keys.add(key)
      if (lastSnapshotKeys.has(key))
        continue
      fresh_items.push({ ...item, importance: importanceOf(item) })
    }
    lastSnapshotKeys = keys
    if (fresh_items.length) {
      buffer.push(...fresh_items)
      lastActivityAt = Date.now()
      if (buffer.length > 200)
        buffer = buffer.slice(-200)
    }
    return { total: result.items.length, fresh: fresh_items.length, screenIdle: screenIsIdle() }
  }

  function observationBlock() {
    // Newest and most important first, capped so the prompt stays cheap.
    const picked = [...buffer]
      .sort((a, b) => (b.importance - a.importance) || (b.at - a.at))
      .slice(0, 30)
    return picked
      .map(item => `- [${item.kind}] ${String(item.text).slice(0, 120)}`)
      .join('\n')
  }

  /** One model call. Returns the thought text, or null when there is nothing to say. */
  async function reflect({ force = false } = {}) {
    if (running)
      return null
    if (!force && Date.now() - lastReflectAt < reflectMs)
      return null
    if (!buffer.length)
      return null
    if (screenIsIdle() && buffer.every(item => item.kind === 'file' && item.importance < 6)) {
      // Screen is off and only low-value file noise arrived: nothing to think about.
      return null
    }

    running = true
    try {
      const answer = await ask({
        system: REFLECT_PROMPT,
        user: `最近的变化：\n${observationBlock()}\n\n上一条判断：${thoughts.at(-1)?.text ?? '（还没有）'}`,
      })
      const text = String(answer || '').trim()
      if (!text || /^SILENCE/i.test(text)) {
        lastReflectAt = Date.now()
        return null
      }
      const thought = { at: Date.now(), text, importance: Math.max(...buffer.map(item => item.importance)) }
      thoughts.push(thought)
      if (thoughts.length > 200)
        thoughts = thoughts.slice(-200)
      appendThought(thought)
      lastReflectAt = Date.now()
      buffer = []
      return thought
    }
    finally {
      running = false
    }
  }

  async function tick() {
    const observed = await observeOnce()
    const thought = await reflect()
    return { observed, thought }
  }

  function start() {
    if (timer)
      return
    timer = setInterval(() => {
      tick().catch(error => log.warn?.(`[airi-inner] tick failed: ${error?.message ?? error}`))
    }, pollMs)
    if (typeof timer.unref === 'function')
      timer.unref()
  }

  function stop() {
    if (timer)
      clearInterval(timer)
    timer = null
  }

  return {
    start,
    stop,
    tick,
    reflect,
    observeOnce,
    noteScreenActivity() {
      lastScreenAt = Date.now()
    },
    noteActivity() {
      lastActivityAt = Date.now()
      lastScreenAt = Date.now()
    },
    setScreenPaused(value) {
      screenPaused = Boolean(value)
    },
    state() {
      return {
        buffered: buffer.length,
        thoughts: thoughts.length,
        lastReflectAt: lastReflectAt ? new Date(lastReflectAt).toISOString() : null,
        lastActivityAt: new Date(lastActivityAt).toISOString(),
        screenIdle: screenIsIdle(),
        screenPaused,
        thoughtsFile: THOUGHTS_FILE,
      }
    },
    recent(limit = quota) {
      return thoughts.slice(-limit)
    },
    /** Load thoughts written by an earlier bridge process. */
    load() {
      try {
        const raw = fs.readFileSync(THOUGHTS_FILE, 'utf8')
        thoughts = raw.split('\n')
          .filter(line => line.startsWith('- '))
          .slice(-200)
          .map((line) => {
            const [, stamp, importance, ...rest] = line.split('|')
            return { at: Date.parse(`${stamp.trim().replace(' ', 'T')}:00Z`) || Date.now(), importance: Number(importance) || 3, text: rest.join('|').trim() }
          })
      }
      catch {}
      return thoughts.length
    },
  }
}
