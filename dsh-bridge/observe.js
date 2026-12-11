/**
 * Read-only ambient observation for the desktop pet.
 *
 * Everything here is a reader: directory listings, file stats, process tables,
 * the foreground window title and the clipboard. Nothing writes, deletes or
 * spawns beyond its own PowerShell query.
 *
 * The output is a ranked list of "things that changed lately" — recency first,
 * then how strong that kind of evidence is, then a small boost for source files.
 */

import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import nodePath from 'node:path'

const DEFAULT_ROOTS = [
  'C:/Users/misaka/Documents/deepseek-harness/default-workspace',
  'C:/Users/misaka/.dsh',
]

const SKIP_DIR = /^(node_modules|\.git|dist|out|build|\.cache|__pycache__|\.venv|venv|\.next|coverage|site-packages|Lib|runtime|models|saves|script-output|\.pnpm|tmp|temp|storages|attachments|session_projcache)$/
const SKIP_FILE = /(\.lock$|\.log$|\.png$|\.jpg$|\.mp4$|\.zip$|\.pcm$|\.wav$|\.safetensors$|\.gguf$|\.onnx$|\.bin$)/i
const SECRET_FILE = /(^|[\\/])(\.env(\..*)?|id_rsa|id_ed25519|.*\.pem|.*\.pfx|credentials\.json|cookies\.sqlite)$/i
const CODE_FILE = /\.(ts|tsx|js|mjs|cjs|vue|py|lua|json|md|yml|yaml|ps1|bat|rs|go|java)$/i

const KIND_WEIGHT = { window: 1, clipboard: 0.9, process: 0.55, file: 0.75 }
const KIND_QUOTA = { window: 1, clipboard: 1, process: 8, file: 12 }

/** PowerShell serialises dates as "/Date(1796977999701)/". */
export function parsePsDate(value) {
  if (typeof value === 'number')
    return value
  const wrapped = /\/Date\((\d+)\)\//.exec(String(value || ''))
  if (wrapped)
    return Number(wrapped[1])
  const parsed = Date.parse(String(value || ''))
  return Number.isFinite(parsed) ? parsed : Number.NaN
}

function minutesAgo(ms) {
  return Math.max(0, (Date.now() - ms) / 60_000)
}

/** 0..1, 1 means "just now". */
function freshness(ms, horizonMinutes) {
  const age = minutesAgo(ms)
  if (age >= horizonMinutes)
    return 0
  return 1 - age / horizonMinutes
}

export async function listRecentFiles({ roots = DEFAULT_ROOTS, minutes = 120, limit = 60, maxDepth = 3 } = {}) {
  const cutoff = Date.now() - minutes * 60_000
  const found = []

  const walk = async (dir, depth) => {
    if (depth > maxDepth || found.length >= limit * 4)
      return
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    }
    catch {
      return
    }
    for (const entry of entries) {
      const full = nodePath.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!SKIP_DIR.test(entry.name))
          await walk(full, depth + 1)
        continue
      }
      if (SKIP_FILE.test(entry.name) || SECRET_FILE.test(full))
        continue
      try {
        const stat = await fs.stat(full)
        if (stat.mtimeMs < cutoff || stat.size === 0)
          continue
        found.push({ kind: 'file', path: full, at: stat.mtimeMs, bytes: stat.size, code: CODE_FILE.test(entry.name) })
      }
      catch {}
    }
  }

  for (const root of roots)
    await walk(root, 0)

  found.sort((a, b) => b.at - a.at)
  return found.slice(0, limit)
}

function runPowerShell(script, timeout = 10_000) {
  return new Promise((resolve) => {
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout) => resolve(error ? '' : String(stdout || '')))
  })
}

const PS_SNAPSHOT = `
$ProgressPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class Fg {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
}
"@
$h = [Fg]::GetForegroundWindow()
$sb = New-Object System.Text.StringBuilder 512
[void][Fg]::GetWindowText($h, $sb, 512)
$fgPid = 0
[void][Fg]::GetWindowThreadProcessId($h, [ref]$fgPid)
$procs = @(Get-Process | Where-Object { $_.MainWindowTitle } | Sort-Object StartTime -Descending |
  Select-Object -First 40 Name, Id, MainWindowTitle, StartTime)
$clip = ''
try { $clip = (Get-Clipboard -Raw -ErrorAction Stop) } catch {}
$clip = if ($clip) { $clip.Substring(0, [Math]::Min(400, $clip.Length)) } else { '' }
@{ foreground = @{ title = $sb.ToString(); pid = $fgPid }; processes = $procs; clipboard = $clip } |
  ConvertTo-Json -Depth 4 -Compress
`

export async function systemSnapshot() {
  const raw = await runPowerShell(PS_SNAPSHOT)
  if (!raw.trim())
    return { foreground: null, processes: [], clipboard: '' }
  try {
    const parsed = JSON.parse(raw)
    let processes = parsed.processes ?? []
    if (!Array.isArray(processes))
      processes = processes ? [processes] : []
    return {
      foreground: parsed.foreground || null,
      processes,
      clipboard: typeof parsed.clipboard === 'string' ? parsed.clipboard : '',
    }
  }
  catch {
    return { foreground: null, processes: [], clipboard: '' }
  }
}

/** One ranked observation set. `horizon` is the recency window in minutes. */
export async function snapshot({ roots = DEFAULT_ROOTS, horizon = 120, limit = 25 } = {}) {
  const [files, system] = await Promise.all([
    listRecentFiles({ roots, minutes: horizon, limit: limit * 3 }),
    systemSnapshot(),
  ])

  const items = []

  if (system.foreground?.title)
    items.push({ kind: 'window', at: Date.now(), text: system.foreground.title, score: KIND_WEIGHT.window, why: 'foreground window' })

  for (const proc of system.processes) {
    const started = proc.StartTime ? parsePsDate(proc.StartTime) : Number.NaN
    if (!Number.isFinite(started))
      continue
    if (minutesAgo(started) > horizon)
      continue
    items.push({
      kind: 'process',
      at: started,
      text: `${proc.Name}${proc.MainWindowTitle ? ` — ${proc.MainWindowTitle}` : ''}`,
      score: KIND_WEIGHT.process * freshness(started, horizon),
      why: 'started recently',
    })
  }

  if (system.clipboard)
    items.push({ kind: 'clipboard', at: Date.now(), text: system.clipboard.replace(/\s+/g, ' ').slice(0, 240), score: KIND_WEIGHT.clipboard, why: 'current clipboard' })

  for (const file of files) {
    const base = freshness(file.at, horizon) * KIND_WEIGHT.file * (file.code ? 1.15 : 1)
    items.push({
      kind: 'file',
      at: file.at,
      text: nodePath.relative(nodePath.parse(file.path).root, file.path).replace(/\\/g, '/'),
      score: Math.min(1, base),
      why: file.code ? 'edited source file' : 'edited file',
      bytes: file.bytes,
    })
  }

  // A global sort lets hundreds of touched files bury the window, the clipboard
  // and the processes. Each kind gets its own budget instead.
  const picked = []
  for (const [kind, quota] of Object.entries(KIND_QUOTA)) {
    const bucket = items.filter(item => item.kind === kind).sort((a, b) => b.score - a.score)
    picked.push(...bucket.slice(0, quota))
  }
  picked.sort((a, b) => b.score - a.score)
  items.length = 0
  items.push(...picked)

  return {
    generatedAt: new Date().toISOString(),
    horizonMinutes: horizon,
    counts: {
      files: files.length,
      processes: system.processes.length,
      hasForeground: Boolean(system.foreground?.title),
      hasClipboard: Boolean(system.clipboard),
    },
    items: items.slice(0, limit),
  }
}
