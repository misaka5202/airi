/**
 * Settings section for the bridge.
 *
 * The section reads the routes the host half already serves, so the panel and
 * this page never drift: both talk to `/airi-pet/api/panel/*`.
 *
 * Built by `scripts/build-client.mjs` into `client.js`, which the Harness
 * module loader evaluates.
 */

import React from 'react'

import { createT } from './i18n'
import { PANEL_CSS } from './panel.css'

const PANEL_BASE = '/airi-pet/api/panel'
const t = createT()

/** Sidebar label, so the frame does not duplicate the dictionary. */
export const navLabel = t('nav')

/** Read a JSON route, turning a non-2xx answer into an Error carrying `error`. */
async function request(path, init) {
  const response = await fetch(`${PANEL_BASE}${path}`, {
    headers: { 'content-type': 'application/json' },
    ...init,
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok)
    throw new Error(body.error ? String(body.error) : `HTTP ${response.status}`)
  return body
}

const TABS = [
  { id: 'overview', label: 'tabOverview' },
  { id: 'model', label: 'tabModel' },
  { id: 'voice', label: 'tabVoice' },
  { id: 'app', label: 'tabApp' },
]

function Row({ label, children }) {
  return (
    <div className="airi-row">
      <span className="airi-label">{label}</span>
      {children}
    </div>
  )
}

function useBridge() {
  const [state, setState] = React.useState(null)
  const [error, setError] = React.useState(null)
  const [note, setNote] = React.useState(null)
  const [busy, setBusy] = React.useState(false)

  const apply = (body) => {
    setState(body)
    return body
  }

  const refresh = React.useCallback(async () => {
    try {
      apply(await request('/state'))
      setError(null)
    }
    catch (failure) {
      setError(failure.message)
    }
  }, [])

  React.useEffect(() => {
    refresh()
  }, [refresh])

  const run = React.useCallback(async (path, body, success) => {
    setBusy(true)
    setNote(null)
    try {
      apply(await request(path, { method: 'POST', body: JSON.stringify(body) }))
      setError(null)
      setNote(success)
    }
    catch (failure) {
      setError(failure.message)
    }
    finally {
      setBusy(false)
    }
  }, [])

  return { state, error, note, busy, refresh, run }
}

function OverviewTab({ state, note, error, busy, refresh }) {
  const current = state.current?.ok ? (state.current.label ?? state.current.model) : (state.current?.error ?? '-')
  return (
    <div className="airi-tabpanel">
      <Row label={t('bridgeState')}><span className="airi-value">{t('bridgeReady')}</span></Row>
      <Row label={t('currentModel')}><span className="airi-value">{current}</span></Row>
      <Row label={t('forwardModel')}>
        <span className="airi-value">{state.model ? state.model : t('followHost')}</span>
      </Row>
      <div className="airi-sep" />
      <Row label={t('baseUrl')}><span className="airi-value">{state.bridgeBaseUrl ?? '-'}</span></Row>
      <Row label={t('persona')}><span className="airi-value">{state.persona ? state.persona : t('personaEmpty')}</span></Row>
      <Row label={t('version')}><span className="airi-value">{state.version ?? '-'}</span></Row>
      {note && <p className="airi-note">{note}</p>}
      {error && <p className="airi-error">{error}</p>}
      <div className="airi-row">
        <button type="button" className="airi-button" disabled={busy} onClick={refresh}>{t('refresh')}</button>
      </div>
      <p className="airi-hint">{t('devNote')}</p>
    </div>
  )
}

function ModelTab({ state, note, error, busy, run }) {
  const [model, setModel] = React.useState(state.model ?? '')
  const models = state.models ?? []
  const current = state.current?.ok ? (state.current.label ?? state.current.model) : (state.current?.error ?? '-')

  React.useEffect(() => {
    setModel(state.model ?? '')
  }, [state.model])

  return (
    <div className="airi-tabpanel">
      <Row label={t('currentModel')}><span className="airi-value">{current}</span></Row>
      <p className="airi-hint">{t('modelHint')}</p>
      <div className="airi-row">
        <input
          className="airi-input"
          value={model}
          list="airi-model-options"
          placeholder={t('forwardPlaceholder')}
          onChange={event => setModel(event.target.value)}
        />
        <datalist id="airi-model-options">
          {models.map(item => <option key={item.id} value={item.id} />)}
        </datalist>
        <button
          type="button"
          className="airi-button is-primary"
          disabled={busy || model.trim() === ''}
          onClick={() => run('/model', { model: model.trim() }, t('saved'))}
        >
          {t('save')}
        </button>
        <button
          type="button"
          className="airi-button"
          disabled={busy || (state.model ?? '') === ''}
          onClick={() => { setModel(''); run('/model', { model: '' }, t('saved')) }}
        >
          {t('follow')}
        </button>
      </div>
      {models.length > 0 && (
        <div className="airi-row">
          {models.map(item => (
            <button
              key={item.id}
              type="button"
              className="airi-button"
              disabled={busy}
              onClick={() => { setModel(item.id); run('/model', { model: item.id }, t('saved')) }}
            >
              {item.label ?? item.id}
            </button>
          ))}
        </div>
      )}
      {note && <p className="airi-note">{note}</p>}
      {error && <p className="airi-error">{error}</p>}
    </div>
  )
}

function AppTab({ state, note, error, busy, run }) {
  const pet = state.airi ?? {}
  const [command, setCommand] = React.useState('')
  const [cwd, setCwd] = React.useState('')

  React.useEffect(() => {
    const parts = [pet.command ?? '', ...(pet.args ?? [])].filter(Boolean)
    setCommand(parts.join(' '))
    setCwd(pet.cwd ?? '')
  }, [pet.command, pet.cwd, JSON.stringify(pet.args ?? [])])

  const saveCommand = () => {
    const parts = command.trim().split(/\s+/).filter(Boolean)
    run('/airi', { action: 'configure', command: parts[0], args: parts.slice(1), cwd: cwd.trim() }, t('commandSaved'))
  }

  return (
    <div className="airi-tabpanel">
      <Row label={t('appState')}>
        <span className="airi-value">{pet.running ? t('running', { pid: pet.pid }) : t('stopped')}</span>
      </Row>
      {pet.lastExit && <Row label="last exit"><span className="airi-value">{pet.lastExit}</span></Row>}
      <div className="airi-row">
        <button type="button" className="airi-button is-primary" disabled={busy || pet.running} onClick={() => run('/airi', { action: 'start' }, t('started'))}>
          {t('start')}
        </button>
        <button type="button" className="airi-button" disabled={busy || !pet.running} onClick={() => run('/airi', { action: 'restart' }, t('restarted'))}>
          {t('restart')}
        </button>
        <button type="button" className="airi-button is-danger" disabled={busy || !pet.running} onClick={() => run('/airi', { action: 'stop' }, t('stoppedAction'))}>
          {t('stop')}
        </button>
      </div>
      <div className="airi-sep" />
      <Row label={t('command')}>
        <input className="airi-input" value={command} placeholder={t('commandPlaceholder')} onChange={event => setCommand(event.target.value)} />
      </Row>
      <Row label={t('workdir')}>
        <input className="airi-input" value={cwd} placeholder={t('workdirPlaceholder')} onChange={event => setCwd(event.target.value)} />
      </Row>
      <div className="airi-row">
        <button type="button" className="airi-button" disabled={busy || command.trim() === ''} onClick={saveCommand}>
          {t('saveCommand')}
        </button>
      </div>
      <p className="airi-hint">{t('appHint')}</p>
      {note && <p className="airi-note">{note}</p>}
      {error && <p className="airi-error">{error}</p>}
    </div>
  )
}


const EMPTY_VOICE = {
  id: '',
  name: '',
  refAudioPath: '',
  promptText: '',
  promptLang: 'auto',
  gptWeightsPath: '',
  sovitsWeightsPath: '',
}

function VoiceTab({ state, note, error, busy, run }) {
  const [voices, setVoices] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [query, setQuery] = React.useState('')
  const [source, setSource] = React.useState('all')
  const [draft, setDraft] = React.useState(EMPTY_VOICE)
  const [tts, setTts] = React.useState(null)
  const [command, setCommand] = React.useState(state.tts?.startCommand ?? '')
  const [starting, setStarting] = React.useState(false)
  const [startMsg, setStartMsg] = React.useState(null)
  const [job, setJob] = React.useState(null)
  const [voiceDir, setVoiceDir] = React.useState('')
  const [proxy, setProxy] = React.useState('')
  const [ffmpeg, setFfmpeg] = React.useState('')
  const [idleMinutes, setIdleMinutes] = React.useState('15')

  React.useEffect(() => {
    request('/voice/import').then((body) => {
      setVoiceDir(body.dir ?? '')
      setProxy(body.proxy ?? '')
      setFfmpeg(body.ffmpeg ?? '')
    }).catch(() => {})
  }, [state.version])

  const saveVoiceDir = React.useCallback(async () => {
    try {
      const body = await request('/voice/config', { method: 'POST', body: JSON.stringify({ voicesDir: voiceDir, proxy, ffmpeg }) })
      setVoiceDir(body.dir ?? '')
      setProxy(body.proxy ?? '')
      setFfmpeg(body.ffmpeg ?? '')
      setStartMsg(t('saved'))
    }
    catch (failure) {
      setStartMsg(failure.message)
    }
  }, [voiceDir, proxy])

  const importRepo = React.useCallback(async (repo) => {
    setStartMsg(`${t('voiceImporting')} ${repo}`)
    try {
      const body = await request('/voice/import', { method: 'POST', body: JSON.stringify({ repo }) })
      setJob(body.job)
    }
    catch (failure) {
      setStartMsg(failure.message)
    }
  }, [])

  const loadTts = React.useCallback(() => {
    request('/tts').then((body) => {
      setTts(body.tts)
      if (Number.isFinite(body.tts?.idleStopMinutes))
        setIdleMinutes(String(body.tts.idleStopMinutes))
    }).catch(() => {})
  }, [])

  const stopBackend = React.useCallback(async () => {
    try {
      await request('/tts/stop', { method: 'POST' })
      setStartMsg(t('ttsStopped'))
    }
    catch (failure) {
      setStartMsg(failure.message)
    }
    finally {
      loadTts()
    }
  }, [loadTts])

  const saveIdle = React.useCallback(async () => {
    try {
      const body = await request('/tts/config', { method: 'POST', body: JSON.stringify({ idleStopMinutes: Number(idleMinutes) }) })
      setIdleMinutes(String(body.idleStopMinutes))
      setStartMsg(t('saved'))
    }
    catch (failure) {
      setStartMsg(failure.message)
    }
  }, [idleMinutes])

  const startBackend = React.useCallback(async () => {
    setStarting(true)
    setStartMsg(t('ttsStarting'))
    try {
      await request('/tts/start', { method: 'POST', body: JSON.stringify({ command }) })
      setStartMsg(null)
    }
    catch (failure) {
      setStartMsg(failure.message)
    }
    finally {
      setStarting(false)
      loadTts()
    }
  }, [command, loadTts])

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ source })
      if (query.trim() !== '')
        params.set('q', query.trim())
      const body = await request(`/voices?${params.toString()}`)
      setVoices(body.items ?? [])
    }
    catch {
      setVoices([])
    }
    finally {
      setLoading(false)
    }
  }, [query, source])

  React.useEffect(() => {
    const timer = setTimeout(load, 250)
    return () => clearTimeout(timer)
  }, [load])

  // The weights of one repository are a few hundred megabytes, so the panel
  // polls the report instead of holding a request open. Declared after `load`
  // because the callback closes over it.
  React.useEffect(() => {
    if (!job || job.phase === 'done' || job.phase === 'failed')
      return undefined
    const timer = setInterval(async () => {
      try {
        const body = await request('/voice/import')
        setJob(body.job)
        if (body.job?.phase === 'done') {
          setStartMsg(null)
          await load()
        }
      }
      catch {}
    }, 1500)
    return () => clearInterval(timer)
  }, [job, load])

  React.useEffect(() => {
    loadTts()
  }, [state.version, loadTts])

  const current = state.tts?.voice ?? null
  const saveVoice = () => {
    const voice = { ...draft, id: draft.id.trim() || draft.name.trim() }
    run('/voice', { voice }, t('voiceSaved')).then(() => {
      setDraft(EMPTY_VOICE)
      load()
    })
  }

  const backend = tts?.enabled
    ? `${tts.baseUrl ?? ''} · ${tts.reachable ? t('ttsReachable') : t('ttsUnreachable')}`
    : t('ttsDisabled')

  return (
    <div className="airi-tabpanel">
      <Row label={t('ttsHeading')}><span className="airi-value">{backend}</span></Row>
      <Row label={t('voiceDir')}>
        <input className="airi-input" value={voiceDir} placeholder={t('voiceDirHint')} onChange={event => setVoiceDir(event.target.value)} />
      </Row>
      <Row label={t('voiceProxy')}>
        <input className="airi-input" value={proxy} placeholder="http://127.0.0.1:7890" onChange={event => setProxy(event.target.value)} />
        <button className="airi-btn" type="button" onClick={saveVoiceDir}>{t('save')}</button>
      </Row>
      <Row label={t('voiceFfmpeg')}>
        <input className="airi-input" value={ffmpeg} placeholder="ffmpeg" onChange={event => setFfmpeg(event.target.value)} />
      </Row>
      <Row label={t('ttsStartCommand')}>
        <input className="airi-input" value={command} placeholder={t('ttsStartHint')} onChange={event => setCommand(event.target.value)} />
        <button className="airi-btn" type="button" disabled={starting} onClick={startBackend}>{t('ttsStart')}</button>
        <button className="airi-btn" type="button" onClick={stopBackend}>{t('ttsStop')}</button>
      </Row>
      <Row label={t('ttsIdle')}>
        <input className="airi-input" type="number" min="0" max="1440" value={idleMinutes} onChange={event => setIdleMinutes(event.target.value)} />
        <button className="airi-btn" type="button" onClick={saveIdle}>{t('save')}</button>
      </Row>
      {startMsg && <Row label=""><span className="airi-note">{startMsg}</span></Row>}
      <Row label={t('voiceCurrent')}>
        <span className="airi-value">{current ?? t('voiceNone')}</span>
      </Row>
      <div className="airi-sep" />
      <Row label={t('voiceHeading')}>
        <input className="airi-input" value={query} placeholder={t('voiceSearch')} onChange={event => setQuery(event.target.value)} />
        <select className="airi-input" value={source} onChange={event => setSource(event.target.value)}>
          <option value="all">{t('voiceSourceAll')}</option>
          <option value="local">{t('voiceSourceLocal')}</option>
          <option value="huggingface">{t('voiceSourceHuggingFace')}</option>
        </select>
      </Row>
      {job && (job.phase === 'listing' || job.phase === 'downloading' || job.phase === 'saving') && (
        <p className="airi-hint">
          {job.repo}
          {job.file ? ` · ${job.file} ${Math.round((job.done / (job.total || 1)) * 100)}%` : ''}
          {job.phase === 'saving' ? ` · ${t('voiceSaving')}` : ''}
        </p>
      )}
      {job?.phase === 'failed' && <p className="airi-error">{job.repo}: {job.error}</p>}
      {loading && <p className="airi-hint">{t('voiceLoading')}</p>}
      {!loading && voices.length === 0 && <p className="airi-hint">{t('voiceEmpty')}</p>}
      {!loading && voices.length > 0 && (
        <div className="airi-voices">
          {voices.map(item => (
            <div key={item.id} className={`airi-voice${item.id === current ? ' is-active' : ''}`}>
              <span className="airi-voice-name" title={item.name}>{item.name}</span>
              <span className="airi-voice-meta">
                {item.source === 'huggingface' ? t('voiceRepo') : t('voiceSourceLocal')}
                {item.source === 'huggingface' && item.downloads ? ` · ${item.downloads}` : ''}
              </span>
              <button
                type="button"
                className="airi-button"
                disabled={busy || item.id === current}
                onClick={() => item.source === 'huggingface'
                  ? importRepo(item.repo ?? item.name)
                  : run('/voice', { id: item.id }, t('saved')).then(load)}
              >
                {item.source === 'huggingface' ? t('voiceImport') : t('voiceUse')}
              </button>
              <button
                type="button"
                className="airi-button"
                title={t('voiceNeedsWeights')}
                onClick={() => setDraft({
                  ...EMPTY_VOICE,
                  id: item.repo ? item.repo.split('/').pop() : item.id,
                  name: item.repo ? item.repo.split('/').pop() : item.name,
                  refAudioPath: item.refAudioPath ?? '',
                  promptText: item.promptText ?? '',
                  promptLang: item.promptLang ?? 'auto',
                  gptWeightsPath: item.gptWeightsPath ?? '',
                  sovitsWeightsPath: item.sovitsWeightsPath ?? '',
                })}
              >
                {t('voiceSave')}
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="airi-sep" />
      <p className="airi-hint">{t('voiceHint')}</p>
      <Row label={t('voiceFormHeading')}><span className="airi-value">{draft.name || '-'}</span></Row>
      <Row label={t('voiceId')}>
        <input className="airi-input" value={draft.id} onChange={event => setDraft({ ...draft, id: event.target.value })} />
      </Row>
      <Row label={t('voiceRefAudio')}>
        <input className="airi-input" value={draft.refAudioPath} onChange={event => setDraft({ ...draft, refAudioPath: event.target.value })} />
      </Row>
      <Row label={t('voicePromptText')}>
        <input className="airi-input" value={draft.promptText} onChange={event => setDraft({ ...draft, promptText: event.target.value })} />
      </Row>
      <Row label={t('voiceGptWeights')}>
        <input className="airi-input" value={draft.gptWeightsPath} onChange={event => setDraft({ ...draft, gptWeightsPath: event.target.value })} />
      </Row>
      <Row label={t('voiceSovitsWeights')}>
        <input className="airi-input" value={draft.sovitsWeightsPath} onChange={event => setDraft({ ...draft, sovitsWeightsPath: event.target.value })} />
      </Row>
      <div className="airi-row">
        <button type="button" className="airi-button is-primary" disabled={busy || draft.refAudioPath.trim() === ''} onClick={saveVoice}>
          {t('voiceSave')}
        </button>
      </div>
      {note && <p className="airi-note">{note}</p>}
      {error && <p className="airi-error">{error}</p>}
      <VoiceLog />
    </div>
  )
}

/** Collapsed request log, so a long trail cannot scroll the panel. */
function VoiceLog() {
  const [text, setText] = React.useState('')
  const [open, setOpen] = React.useState(false)
  React.useEffect(() => {
    if (!open)
      return
    request('/tts')
      .then(body => setText(JSON.stringify(body, null, 2)))
      .catch(reason => setText(String(reason.message ?? reason)))
  }, [open])
  return (
    <details className="airi-log" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>TTS state</summary>
      <pre className="airi-log-body">{text}</pre>
    </details>
  )
}

export default function BridgeSettings() {
  const { state, error, note, busy, refresh, run } = useBridge()
  const [tab, setTab] = React.useState('overview')

  if (!state) {
    return (
      <div className="airi-tabbed">
        <style>{PANEL_CSS}</style>
        <div className="airi-tabpanel">
          <p className="airi-hint">{error ?? t('loading')}</p>
          {error && <div><button type="button" className="airi-button" onClick={refresh}>{t('retry')}</button></div>}
        </div>
      </div>
    )
  }

  const shared = { state, note, error, busy, refresh, run }
  const panels = {
    overview: <OverviewTab {...shared} />,
    model: <ModelTab {...shared} />,
    voice: <VoiceTab {...shared} />,
    app: <AppTab {...shared} />,
  }

  return (
    <div className="airi-tabbed">
      <style>{PANEL_CSS}</style>
      <div className="airi-tabs" role="tablist">
        {TABS.map(item => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`airi-tab${tab === item.id ? ' is-active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
      </div>
      {panels[tab]}
    </div>
  )
}
