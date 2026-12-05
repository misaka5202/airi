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

const styles = {
  root: { display: 'flex', flexDirection: 'column', gap: 18, fontSize: 13, lineHeight: 1.6 },
  card: { border: '1px solid var(--dsw-alias-border-secondary)', borderRadius: 12, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 },
  heading: { fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--dsw-alias-text-tertiary)', margin: 0 },
  row: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  label: { color: 'var(--dsw-alias-text-secondary)', minWidth: 96 },
  value: { wordBreak: 'break-all' },
  input: { flex: '1 1 260px', padding: '7px 9px', borderRadius: 8, border: '1px solid var(--dsw-alias-border-secondary)', background: 'transparent', color: 'inherit', font: 'inherit' },
  button: { padding: '6px 12px', borderRadius: 8, border: '1px solid var(--dsw-alias-border-secondary)', background: 'transparent', color: 'inherit', cursor: 'pointer', font: 'inherit' },
  primary: { borderColor: 'var(--dsw-alias-accent-primary)', color: 'var(--dsw-alias-accent-primary)' },
  danger: { borderColor: 'var(--dsw-alias-accent-warning)', color: 'var(--dsw-alias-accent-warning)' },
  muted: { color: 'var(--dsw-alias-text-tertiary)' },
  log: { fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace', fontSize: 12, maxHeight: 160, overflow: 'auto', whiteSpace: 'pre-wrap', color: 'var(--dsw-alias-text-tertiary)' },
}

export default function BridgeSettings() {
  const [state, setState] = React.useState(null)
  const [error, setError] = React.useState(null)
  const [note, setNote] = React.useState(null)
  const [model, setModel] = React.useState('')
  const [command, setCommand] = React.useState('')
  const [cwd, setCwd] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const apply = (body) => {
    setState(body)
    setModel(body.model ?? '')
    setCommand((body.airi?.command ?? '') + (body.airi?.args?.length ? ` ${body.airi.args.join(' ')}` : ''))
    setCwd(body.airi?.cwd ?? '')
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

  const run = async (action, body, success) => {
    setBusy(true)
    setNote(null)
    try {
      apply(await request(action, { method: 'POST', body: JSON.stringify(body) }))
      setError(null)
      setNote(success)
    }
    catch (failure) {
      setError(failure.message)
    }
    finally {
      setBusy(false)
    }
  }

  if (!state) {
    return (
      <div style={styles.root}>
        <p style={styles.muted}>{error ?? t('loading')}</p>
        {error && <button type="button" style={styles.button} onClick={refresh}>{t('retry')}</button>}
      </div>
    )
  }

  const pet = state.airi ?? {}
  const current = state.current?.ok ? (state.current.label ?? state.current.model) : (state.current?.error ?? '-')

  return (
    <div style={styles.root}>
      <p style={styles.muted}>{t('intro')}</p>

      <section style={styles.card}>
        <h3 style={styles.heading}>{t('modelHeading')}</h3>
        <div style={styles.row}>
          <span style={styles.label}>{t('currentModel')}</span>
          <span style={styles.value}>{current}</span>
        </div>
        <div style={styles.row}>
          <span style={styles.label}>{t('forwardModel')}</span>
          <input
            style={styles.input}
            value={model}
            placeholder={t('forwardPlaceholder')}
            onChange={(event) => setModel(event.target.value)}
          />
          <button type="button" style={{ ...styles.button, ...styles.primary }} disabled={busy} onClick={() => run('/model', { model }, t('saved'))}>
            {t('save')}
          </button>
          <button type="button" style={styles.button} disabled={busy} onClick={() => { setModel(''); run('/model', { model: '' }, t('saved')) }}>
            {t('follow')}
          </button>
        </div>
        <p style={styles.muted}>{t('modelHint')}</p>
      </section>

      <section style={styles.card}>
        <h3 style={styles.heading}>{t('appHeading')}</h3>
        <div style={styles.row}>
          <span style={styles.label}>{t('appState')}</span>
          <span style={styles.value}>
            {pet.running ? t('running', { pid: pet.pid }) : (pet.enabled ? t('stopped') : t('notConfigured'))}
          </span>
        </div>
        <div style={styles.row}>
          <span style={styles.label}>{t('command')}</span>
          <input
            style={styles.input}
            value={command}
            placeholder={t('commandPlaceholder')}
            onChange={(event) => setCommand(event.target.value)}
          />
        </div>
        <div style={styles.row}>
          <span style={styles.label}>{t('workdir')}</span>
          <input
            style={styles.input}
            value={cwd}
            placeholder={t('workdirPlaceholder')}
            onChange={(event) => setCwd(event.target.value)}
          />
        </div>
        <div style={styles.row}>
          <button
            type="button"
            style={styles.button}
            disabled={busy || command.trim() === ''}
            onClick={() => {
              const parts = command.trim().split(/\s+/)
              run('/airi', { action: 'configure', command: parts[0], args: parts.slice(1), cwd: cwd.trim() }, t('commandSaved'))
            }}
          >
            {t('saveCommand')}
          </button>
          <button type="button" style={{ ...styles.button, ...styles.primary }} disabled={busy || !pet.enabled || pet.running} onClick={() => run('/airi', { action: 'start' }, t('started'))}>
            {t('start')}
          </button>
          <button type="button" style={styles.button} disabled={busy || !pet.running} onClick={() => run('/airi', { action: 'restart' }, t('restarted'))}>
            {t('restart')}
          </button>
          <button type="button" style={{ ...styles.button, ...styles.danger }} disabled={busy || !pet.running} onClick={() => run('/airi', { action: 'stop' }, t('stoppedAction'))}>
            {t('stop')}
          </button>
        </div>
        <p style={styles.muted}>{t('appHint')}</p>
      </section>

      <section style={styles.card}>
        <h3 style={styles.heading}>{t('bridgeHeading')}</h3>
        <div style={styles.row}>
          <span style={styles.label}>{t('baseUrl')}</span>
          <span style={styles.value}>{state.bridgeBaseUrl ?? '-'}</span>
        </div>
        <div style={styles.row}>
          <span style={styles.label}>{t('persona')}</span>
          <span style={styles.value}>{state.persona ?? t('personaEmpty')}</span>
        </div>
        <div style={styles.row}>
          <span style={styles.label}>{t('version')}</span>
          <span style={styles.value}>{state.version ?? '-'}</span>
        </div>
      </section>

      {note && <p style={{ ...styles.muted, color: 'var(--dsw-alias-accent-success)' }}>{note}</p>}
      {error && <p style={{ ...styles.muted, color: 'var(--dsw-alias-accent-warning)' }}>{error}</p>}
      <div style={styles.row}>
        <button type="button" style={styles.button} disabled={busy} onClick={refresh}>{t('refresh')}</button>
      </div>
      <div style={styles.log}>{t('devNote')}</div>
    </div>
  )
}
