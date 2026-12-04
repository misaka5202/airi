import * as React from 'react'
import { PetFace } from './face.jsx'
import { petStyles } from './styles.js'
import { fetchPetState, streamChat } from './api.js'
import { OverlayPortal } from './portal.jsx'
import { speak, speechSupported, startDictation, stopSpeaking, synthesisSupported } from './speech.js'

const STORAGE_KEY = 'airi-pet:v1'
const HISTORY_CAP = 40
const AWAKE_MS = 25_000

function loadStore() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? '{}') ?? {}
  }
  catch {
    return {}
  }
}

function saveStore(value) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(value))
  }
  catch { /* storage disabled */ }
}

const newId = () => Math.random().toString(36).slice(2, 10)

/**
 * The floating pet: collapsed orb, chat panel, wake word, dictation and
 * spoken replies. All model work happens on the host, so the panel never
 * holds a credential or a provider setting.
 */
export function PetOverlay() {
  const booted = React.useRef(loadStore())
  const [open, setOpen] = React.useState(booted.current.open !== false)
  const [messages, setMessages] = React.useState(() => (Array.isArray(booted.current.messages) ? booted.current.messages : []))
  const [draft, setDraft] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [speaking, setSpeaking] = React.useState(false)
  const [wake, setWake] = React.useState(Boolean(booted.current.wake))
  const [voiceOut, setVoiceOut] = React.useState(booted.current.voiceOut !== false)
  const [listening, setListening] = React.useState(false)
  const [interim, setInterim] = React.useState('')
  const [state, setState] = React.useState(null)
  const [error, setError] = React.useState('')
  // Distance from the bottom-right corner. A desktop pet stays where the user
  // drops it, so the offset persists next to the messages.
  const [offset, setOffset] = React.useState(() => ({
    right: Number(booted.current.offset?.right) || 24,
    bottom: Number(booted.current.offset?.bottom) || 24,
  }))
  const [dragging, setDragging] = React.useState(false)
  const dragRef = React.useRef(null)
  const [idleHidden, setIdleHidden] = React.useState(false)

  const messagesRef = React.useRef(messages)
  const stateRef = React.useRef(state)
  const awakeRef = React.useRef(false)
  const awakeTimer = React.useRef(0)
  const voiceOutRef = React.useRef(voiceOut)
  const sendRef = React.useRef(() => {})
  const logRef = React.useRef(null)

  messagesRef.current = messages
  stateRef.current = state
  voiceOutRef.current = voiceOut

  React.useEffect(() => {
    // A pending bubble means "still streaming". Restoring one after a reload
    // leaves a spinner that never resolves, so only finished turns persist.
    saveStore({
      open,
      wake,
      voiceOut,
      offset,
      messages: messages
        .filter(message => !message.pending && message.text.trim() !== '')
        .slice(-HISTORY_CAP),
    })
  }, [open, wake, voiceOut, messages, offset])

  const refreshState = React.useCallback(() => {
    fetchPetState()
      .then((next) => {
        setState(next)
        setError('')
      })
      .catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)))
  }, [])

  React.useEffect(() => {
    refreshState()
    const timer = setInterval(refreshState, 20_000)
    return () => clearInterval(timer)
  }, [refreshState])

  React.useEffect(() => {
    const node = logRef.current
    if (node)
      node.scrollTop = node.scrollHeight
  }, [messages, open])

  const bumpAwake = React.useCallback(() => {
    awakeRef.current = true
    clearTimeout(awakeTimer.current)
    awakeTimer.current = setTimeout(() => {
      awakeRef.current = false
    }, AWAKE_MS)
  }, [])

  const send = React.useCallback(async (raw) => {
    const text = String(raw ?? '').trim()
    if (text === '')
      return
    setError('')
    const assistantId = newId()
    const history = [
      ...messagesRef.current.filter((message) => !message.pending),
      { id: newId(), role: 'user', text },
      { id: assistantId, role: 'assistant', text: '', pending: true },
    ]
    messagesRef.current = history
    setMessages(history)
    setBusy(true)

    const controller = new AbortController()
    const requestHistory = history
      .filter((message) => !message.pending && message.text.trim() !== '')
      .map((message) => ({ role: message.role, text: message.text }))

    const patch = (update) => {
      const next = messagesRef.current.map((message) => (message.id === assistantId ? update(message) : message))
      messagesRef.current = next
      setMessages(next)
    }

    await streamChat(requestHistory, {
      signal: controller.signal,
      onDelta: (delta) => patch((message) => ({ ...message, text: message.text + delta })),
      onDone: (answer) => {
        patch((message) => ({ ...message, text: message.text || answer, pending: false }))
        setBusy(false)
        const reply = messagesRef.current.find((message) => message.id === assistantId)?.text ?? ''
        if (voiceOutRef.current && reply.trim() !== '') {
          setSpeaking(true)
          speak(reply, { onEnd: () => setSpeaking(false) })
        }
      },
      onError: (message) => {
        patch((entry) => ({ ...entry, pending: false, text: entry.text || '（没能连上模型）' }))
        setBusy(false)
        setError(message)
      },
    })
  }, [])

  sendRef.current = send

  const onRecognized = React.useCallback((text, isFinal) => {
    if (!isFinal) {
      setInterim(text)
      return
    }
    setInterim('')
    const word = String(stateRef.current?.wakeWord || '小爱').toLowerCase()
    const lower = text.toLowerCase()

    if (!awakeRef.current) {
      const at = lower.indexOf(word)
      if (at === -1)
        return
      bumpAwake()
      setOpen(true)
      const rest = text.slice(at + word.length).replace(/^[\s，,。.!！?？、]+/, '')
      if (rest.trim().length >= 1)
        void sendRef.current(rest)
      return
    }

    bumpAwake()
    void sendRef.current(text)
  }, [bumpAwake])

  React.useEffect(() => {
    if (!wake || !speechSupported()) {
      setListening(false)
      return undefined
    }
    const session = startDictation({
      lang: 'zh-CN',
      onText: onRecognized,
      onState: (next) => setListening(next === 'listening'),
    })
    return () => session.stop()
  }, [wake, onRecognized])

  React.useEffect(() => () => {
    clearTimeout(awakeTimer.current)
    stopSpeaking()
  }, [])

  const model = state?.model
  const canVoice = speechSupported() && synthesisSupported()
  const lastAnswer = [...messages].reverse().find((message) => message.role === 'assistant' && !message.pending)?.text ?? ''
  const hint = interim || lastAnswer || (listening ? '我在听，说「' + (state?.wakeWord ?? '小爱') + '」叫我' : '点我开始聊天')

  // Pointer drag moves the pet around the corner without stealing the click
  // that opens the panel: the pointer travel decides which one it was.
  const onOrbPointerDown = (event) => {
    if (event.button !== 0)
      return
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      right: offset.right,
      bottom: offset.bottom,
      moved: false,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setDragging(true)
  }

  const onOrbPointerMove = (event) => {
    const drag = dragRef.current
    if (!drag)
      return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(dx, dy) < 4)
      return
    drag.moved = true
    // 8px keeps the orb inside the viewport on every edge.
    setOffset({
      right: Math.max(8, Math.min(globalThis.innerWidth - 120, drag.right - dx)),
      bottom: Math.max(8, Math.min(globalThis.innerHeight - 120, drag.bottom - dy)),
    })
  }

  const onOrbPointerUp = (event) => {
    const drag = dragRef.current
    dragRef.current = null
    setDragging(false)
    event.currentTarget.releasePointerCapture?.(event.pointerId)
    if (drag && !drag.moved)
      setOpen((value) => !value)
  }

  const submit = () => {
    const value = draft
    setDraft('')
    void send(value)
  }

  return (
    <OverlayPortal>
      <div
        className="airi-pet-root"
        data-speaking={speaking ? 'true' : 'false'}
        style={{ right: `${offset.right}px`, bottom: `${offset.bottom}px` }}
      >
      <style>{petStyles}</style>

      {open && (
        <section className="airi-pet-panel" aria-label="AIRI 桌宠">
          <header className="airi-pet-head">
            <PetFace size={30} speaking={speaking} />
            <div style={{ minWidth: 0 }}>
              <div className="airi-pet-title">AIRI</div>
              <div className="airi-pet-model" title={model?.label ?? ''}>
                {model?.ok === false
                  ? '模型未就绪'
                  : model?.label
                    ?? (model?.model ? `${model.provider ?? 'DSH'} · ${model.model}` : '读取模型中…')}
              </div>
            </div>
            <div className="airi-pet-head-actions">
              <button
                type="button"
                className="airi-pet-icon"
                data-on={wake ? 'true' : 'false'}
                title={wake ? '关闭语音唤醒' : '开启语音唤醒'}
                aria-pressed={wake}
                onClick={() => {
                  setWake((value) => !value)
                  if (wake)
                    setInterim('')
                }}
              >
                {listening ? '◉' : '🎙'}
              </button>
              <button
                type="button"
                className="airi-pet-icon"
                data-on={voiceOut ? 'true' : 'false'}
                title={voiceOut ? '关闭朗读' : '开启朗读'}
                aria-pressed={voiceOut}
                onClick={() => {
                  if (voiceOut)
                    stopSpeaking()
                  setVoiceOut((value) => !value)
                }}
              >
                {voiceOut ? '🔊' : '🔇'}
              </button>
              <button type="button" className="airi-pet-icon" title="收起" onClick={() => setOpen(false)}>
                ✕
              </button>
            </div>
          </header>

          <div className="airi-pet-stage">
            <PetFace size={54} speaking={speaking || busy} />
            <div className="airi-pet-bubble">{hint}</div>
          </div>

          <div className="airi-pet-log" ref={logRef}>
            {messages.length === 0 && (
              <div className="airi-pet-empty">
                已接入 DeepSeek Harness 当前模型，无需填写任何 API Key。
                {wake ? '' : ' 打开麦克风后可以语音叫醒我。'}
              </div>
            )}
            {messages.map((message) => (
              <div className="airi-pet-row" data-role={message.role} key={message.id}>
                <div className="airi-pet-msg" data-pending={message.pending ? 'true' : 'false'}>
                  {message.text || (message.pending ? '…' : '')}
                </div>
              </div>
            ))}
          </div>

          {error !== '' && <div className="airi-pet-error">{error}</div>}

          <div className="airi-pet-input">
            <textarea
              value={draft}
              placeholder={wake ? '说话，或直接输入…' : '输入内容，回车发送'}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  submit()
                }
              }}
            />
            <button type="button" className="airi-pet-send" disabled={busy || draft.trim() === ''} onClick={submit}>
              {busy ? '…' : '发送'}
            </button>
          </div>
        </section>
      )}

      {!open && !idleHidden && (lastAnswer || interim || listening) && (
        <button
          type="button"
          className="airi-pet-idle"
          data-tone={lastAnswer ? 'answer' : 'hint'}
          title="展开对话"
          onClick={() => {
            setIdleHidden(true)
            setOpen(true)
          }}
        >
          {interim || lastAnswer || `我在听，说「${state?.wakeWord ?? '小爱'}」叫我`}
        </button>
      )}

      <button
        type="button"
        className="airi-pet-orb"
        data-busy={busy ? 'true' : 'false'}
        data-listening={listening ? 'true' : 'false'}
        data-dragging={dragging ? 'true' : 'false'}
        title={canVoice ? 'AIRI 桌宠（可拖动，支持语音）' : 'AIRI 桌宠（可拖动）'}
        aria-expanded={open}
        onPointerDown={onOrbPointerDown}
        onPointerMove={onOrbPointerMove}
        onPointerUp={onOrbPointerUp}
      >
        <PetFace size={76} speaking={speaking || busy} />
        </button>
      </div>
    </OverlayPortal>
  )
}
