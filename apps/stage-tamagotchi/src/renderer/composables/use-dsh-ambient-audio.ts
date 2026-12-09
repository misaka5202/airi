import type { PcmBlock } from '@proj-airi/pipelines-audio'

import { encodeBase64 } from '@moeru/std/base64'
import { mediaStreamSource } from '@proj-airi/audio/browser'
import { setupElectronScreenCapture } from '@proj-airi/electron-screen-capture/renderer'
import { getElectronEventaContext } from '@proj-airi/electron-vueuse'
import { getDshBridgeBaseUrl } from '@proj-airi/stage-ui/composables/use-dsh-bridge'
import { useDshPresence } from '@proj-airi/stage-ui/composables/use-dsh-presence'

/** Interval between two analyses of the captured audio. */
const ANALYSIS_INTERVAL_MS = 4000
/** Shortest gap between two ambient notes about the same sound. */
const REPORT_COOLDOWN_MS = 12000
/** Sample rate that the analyze endpoint reads. */
const TARGET_SAMPLE_RATE = 16000

interface AudioReport {
  ok?: boolean
  bpm?: number
  quiet?: boolean
  speech?: boolean
}

let running = false
let timer: ReturnType<typeof setInterval> | undefined
let abort: AbortController | undefined
let stream: MediaStream | undefined
let context: AudioContext | undefined
let reader: ReadableStreamDefaultReader<PcmBlock> | undefined
let pending: Float32Array[] = []
let pendingRate = TARGET_SAMPLE_RATE
let lastReportAt = 0

/** Averages every channel, so the analyze endpoint reads one mono signal. */
function downmix(block: PcmBlock): Float32Array {
  const first = block.channels[0]
  if (!first)
    return new Float32Array(0)
  if (block.channels.length === 1)
    return first

  const mono = new Float32Array(first.length)
  for (let index = 0; index < first.length; index++) {
    let sum = 0
    for (const channel of block.channels)
      sum += channel[index] ?? 0
    mono[index] = sum / block.channels.length
  }
  return mono
}

/** Linear resampling. The endpoint needs 16 kHz, and the loopback stream runs at the device rate. */
function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to)
    return input
  const ratio = from / to
  const length = Math.max(1, Math.floor(input.length / ratio))
  const output = new Float32Array(length)
  for (let index = 0; index < length; index++) {
    const position = index * ratio
    const lower = Math.floor(position)
    const upper = Math.min(lower + 1, input.length - 1)
    const weight = position - lower
    output[index] = (input[lower] ?? 0) * (1 - weight) + (input[upper] ?? 0) * weight
  }
  return output
}

function toInt16(samples: Float32Array): Int16Array {
  const output = new Int16Array(samples.length)
  for (let index = 0; index < samples.length; index++) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0))
    output[index] = Math.trunc(sample < 0 ? sample * 0x8000 : sample * 0x7FFF)
  }
  return output
}

function takePending(): Float32Array | undefined {
  if (pending.length === 0)
    return undefined
  const blocks = pending
  pending = []
  const total = blocks.reduce((length, block) => length + block.length, 0)
  if (total === 0)
    return undefined
  const merged = new Float32Array(total)
  let offset = 0
  for (const block of blocks) {
    merged.set(block, offset)
    offset += block.length
  }
  return merged
}

async function analyzeOnce() {
  const base = getDshBridgeBaseUrl()
  if (!base) {
    pending = []
    return
  }
  const merged = takePending()
  if (!merged)
    return

  try {
    const mono = resample(merged, pendingRate, TARGET_SAMPLE_RATE)
    const pcm = encodeBase64(new Uint8Array(toInt16(mono).buffer))
    const response = await fetch(`${base}audio/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pcm, sampleRate: TARGET_SAMPLE_RATE }),
    })
    if (!response.ok)
      return

    const report = await response.json() as AudioReport
    if (report.ok !== true || report.quiet !== false)
      return

    const now = Date.now()
    if (now - lastReportAt < REPORT_COOLDOWN_MS)
      return
    lastReportAt = now

    const bpm = typeof report.bpm === 'number' && Number.isFinite(report.bpm) ? Math.round(report.bpm) : 0
    const speech = report.speech === true ? '，人声' : ''
    await useDshPresence().pushAmbient(`[环境] 有声音，约 ${bpm} BPM${speech}`)
  }
  catch (error) {
    console.warn('[dsh-ambient] audio analysis failed:', error)
  }
}

async function pump() {
  const current = reader
  if (!current)
    return
  for (;;) {
    const { done, value } = await current.read()
    if (done)
      return
    if (!running)
      return
    pendingRate = value.sampleRate
    pending.push(downmix(value))
  }
}

async function openCapture() {
  const screenCapture = setupElectronScreenCapture(getElectronEventaContext())
  const media = await screenCapture.selectWithSource(
    (sources) => {
      if (sources.length === 0)
        throw new Error('No screen source is available')
      return sources[0].id
    },
    () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }),
    { sourcesOptions: { types: ['screen'] } },
  )

  media.getVideoTracks().forEach((track) => {
    track.stop()
    media.removeTrack(track)
  })
  if (media.getAudioTracks().length === 0) {
    media.getTracks().forEach(track => track.stop())
    throw new Error('The loopback stream has no audio track')
  }

  const controller = new AbortController()
  const audioContext = new AudioContext()
  const source = mediaStreamSource(media, audioContext)
  stream = media
  context = audioContext
  abort = controller
  reader = source.open(controller.signal).getReader()
  void pump().catch((error: unknown) => {
    if (!controller.signal.aborted)
      console.warn('[dsh-ambient] capture ended:', error)
  })
}

async function start() {
  if (running)
    return
  running = true
  try {
    await openCapture()
    timer = setInterval(() => void analyzeOnce(), ANALYSIS_INTERVAL_MS)
  }
  catch (error) {
    console.warn('[dsh-ambient] capture did not start:', error)
    stop()
  }
}

/** Stops the loop and releases the loopback stream. */
function stop() {
  running = false
  if (timer !== undefined) {
    clearInterval(timer)
    timer = undefined
  }
  abort?.abort()
  abort = undefined
  void reader?.cancel().catch(() => {})
  reader = undefined
  pending = []
  stream?.getTracks().forEach(track => track.stop())
  stream = undefined
  void context?.close().catch(() => {})
  context = undefined
}

/** Ambient audio controls. One loop runs per app window. */
export function useDshAmbientAudio() {
  return { start, stop }
}
