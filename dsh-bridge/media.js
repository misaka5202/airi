/**
 * Local media probes the pet needs and the model cannot do itself: OCR through
 * the phone-size PP-OCRv5 install the profile already ships, and a few numbers
 * that describe a system-audio window without spending a token.
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const OCR_HOME = join(homedir(), '.dsh-ocr')
const OCR_PROFILE = join(homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', 'dsh-ocr-local')

function defaultPython() {
  return process.platform === 'win32'
    ? join(OCR_HOME, 'venv', 'Scripts', 'python.exe')
    : join(OCR_HOME, 'venv', 'bin', 'python')
}

function defaultScript() {
  return join(OCR_PROFILE, 'ocr', 'ocr.py')
}

function defaultModelDir() {
  return join(OCR_HOME, 'models')
}

function run(command, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true })
    let out = ''
    let err = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`timed out after ${timeoutMs}ms`))
    }, timeoutMs)
    child.stdout.on('data', chunk => (out += chunk))
    child.stderr.on('data', chunk => (err += chunk))
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0)
        resolve(out)
      else
        reject(new Error((err || out || `exit ${code}`).slice(0, 400)))
    })
  })
}

/** Reads a short window of 16-bit mono samples as energy, pitch and tempo. */
export function analyzeSamples(samples, sampleRate) {
  const count = samples.length
  if (count === 0)
    return { ok: false, error: 'empty-samples' }

  let sum = 0
  let peak = 0
  let crossings = 0
  for (let index = 0; index < count; index++) {
    const value = samples[index] / 32768
    sum += value * value
    const magnitude = Math.abs(value)
    if (magnitude > peak)
      peak = magnitude
    if (index > 0 && (samples[index] < 0) !== (samples[index - 1] < 0))
      crossings += 1
  }
  const rms = Math.sqrt(sum / count)
  const zcr = crossings / count

  // Tempo from the spacing of energy peaks: count onsets above a movable floor.
  const frame = Math.max(1, Math.floor(sampleRate * 0.02))
  const envelope = []
  for (let start = 0; start + frame <= count; start += frame) {
    let energy = 0
    for (let index = start; index < start + frame; index++)
      energy += Math.abs(samples[index]) / 32768
    envelope.push(energy / frame)
  }
  const mean = envelope.reduce((total, value) => total + value, 0) / Math.max(1, envelope.length)
  let lastPeak = -1
  const gaps = []
  for (let index = 1; index < envelope.length - 1; index++) {
    if (envelope[index] > mean * 1.4 && envelope[index] >= envelope[index - 1] && envelope[index] >= envelope[index + 1]) {
      if (lastPeak >= 0 && index - lastPeak > 4)
        gaps.push((index - lastPeak) * 0.02)
      lastPeak = index
    }
  }
  let bpm
  if (gaps.length >= 3) {
    gaps.sort((a, b) => a - b)
    const median = gaps[Math.floor(gaps.length / 2)]
    if (median > 0) {
      let value = 60 / median
      while (value > 200) value /= 2
      while (value < 50) value *= 2
      bpm = Math.round(value)
    }
  }

  const quiet = rms < 0.01
  const voice = !quiet && zcr > 0.02 && zcr < 0.35 && peak > 0.05
  return {
    ok: true,
    rms: Number(rms.toFixed(4)),
    peak: Number(peak.toFixed(4)),
    zcr: Number(zcr.toFixed(3)),
    bpm: bpm ?? null,
    quiet,
    speech: voice,
    seconds: Number((count / sampleRate).toFixed(2)),
  }
}

export function createMedia({ config, log }) {
  const ocrConfig = config.ocr ?? {}

  async function ocr(image) {
    const python = ocrConfig.pythonPath ?? defaultPython()
    const script = ocrConfig.scriptPath ?? defaultScript()
    const models = ocrConfig.modelDir ?? defaultModelDir()

    if (!existsSync(python))
      return { ok: false, error: `the OCR interpreter is missing: ${python}` }
    if (!existsSync(script))
      return { ok: false, error: `the OCR script is missing: ${script}` }
    if (!image || image.length === 0)
      return { ok: false, error: 'empty-image' }
    if (image.length > 12 * 1024 * 1024)
      return { ok: false, error: 'image-too-large' }

    const dir = mkdtempSync(join(tmpdir(), 'airi-ocr-'))
    const file = join(dir, 'frame.png')
    try {
      writeFileSync(file, image)
      const started = Date.now()
      const stdout = await run(python, [script, file, '--full', '--model-dir', models], 25000)
      const parsed = JSON.parse(stdout.slice(stdout.indexOf('{')))
      const lines = (parsed.lines ?? [])
        .filter(line => typeof line?.text === 'string' && line.text.trim() !== '')
        .map(line => ({ text: line.text.trim(), confidence: line.confidence ?? null }))
      return { ok: true, lines, count: lines.length, ms: Date.now() - started }
    }
    catch (error) {
      log(`ocr failed: ${error?.message ?? error}`)
      return { ok: false, error: String(error?.message ?? error) }
    }
    finally {
      try {
        rmSync(dir, { recursive: true, force: true })
      }
      catch {}
    }
  }

  return { ocr, analyzeSamples }
}
