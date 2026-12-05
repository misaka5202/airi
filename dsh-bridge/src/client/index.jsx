/**
 * Settings section for the bridge.
 *
 * The section reads the routes the host half already serves, so the panel and
 * this page never drift: both talk to `/airi-pet/api/ui/*`.
 *
 * Built by `scripts/build-client.mjs` into `client.js`, which the Harness
 * module loader evaluates.
 */

import React from 'react'

import { createT } from './i18n'
import { PANEL_CSS } from './panel.css'

const PANEL_BASE = '/airi-pet/api/ui'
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
