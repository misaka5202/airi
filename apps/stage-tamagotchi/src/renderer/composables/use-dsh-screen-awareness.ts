import { setupElectronScreenCapture } from '@proj-airi/electron-screen-capture/renderer'
import { getElectronEventaContext } from '@proj-airi/electron-vueuse'
import { getDshBridgeBaseUrl } from '@proj-airi/stage-ui/composables/use-dsh-bridge'
import { useDshPresence } from '@proj-airi/stage-ui/composables/use-dsh-presence'

/** Interval between two screen reads. */
// One read every five seconds: a capture encodes a JPEG and copies it into a canvas, and 3 s spent more CPU than the
// OCR answer was worth on a desk pet that mostly shows the same window.
const SCAN_INTERVAL_MS = 5000
/** Longest side of the JPEG that the OCR endpoint receives. */
const MAX_FRAME_WIDTH = 1024
/** JPEG quality of the OCR frame. */
const FRAME_QUALITY = 0.7
/** Side of the tiny greyscale signature that decides whether a frame changed. */
const SIGNATURE_SIZE = 32
/** Mean absolute luma difference under which two frames count as the same. */
const SIGNATURE_THRESHOLD = 2
/** Force one read even when the screen looks frozen, so a slow change still lands. */
const FORCE_SCAN_MS = 60_000

/** Lines shorter than this carry no useful context. */
const MIN_LINE_LENGTH = 2

interface OcrLine {
  text?: string
  confidence?: number
}

interface OcrResponse {
  ok?: boolean
  lines?: OcrLine[]
}

let running = false
let timer: ReturnType<typeof setInterval> | undefined
let inFlight = false
let stream: MediaStream | undefined
let video: HTMLVideoElement | undefined
let previousLines = new Set<string>()
let previousSignature: Uint8ClampedArray | undefined
let lastForcedScan = 0

function signatureOf(canvas: OffscreenCanvas): Uint8ClampedArray | undefined {
  const small = new OffscreenCanvas(SIGNATURE_SIZE, SIGNATURE_SIZE)
  const context = small.getContext('2d')
  if (!context)
    return undefined
  context.drawImage(canvas, 0, 0, SIGNATURE_SIZE, SIGNATURE_SIZE)
  const pixels = context.getImageData(0, 0, SIGNATURE_SIZE, SIGNATURE_SIZE).data
  const luma = new Uint8ClampedArray(SIGNATURE_SIZE * SIGNATURE_SIZE)
  for (let index = 0; index < luma.length; index++) {
    const offset = index * 4
    luma[index] = pixels[offset] * 0.299 + pixels[offset + 1] * 0.587 + pixels[offset + 2] * 0.114
  }
  return luma
}

/** True when enough pixels moved; a still screen then costs no OCR work. */
function frameChanged(next: Uint8ClampedArray | undefined): boolean {
  if (!next || !previousSignature || previousSignature.length !== next.length) {
    previousSignature = next
    return true
  }
  let total = 0
  for (let index = 0; index < next.length; index++)
    total += Math.abs(next[index] - previousSignature[index])
  previousSignature = next
  return total / next.length >= SIGNATURE_THRESHOLD
}

function readableLines(lines: OcrLine[] | undefined): string[] {
  return (lines ?? [])
    .map(line => (line.text ?? '').trim())
    .filter(text => text.length >= MIN_LINE_LENGTH)
}

async function readFrame(videoElement: HTMLVideoElement): Promise<Blob | undefined> {
  if (videoElement.readyState < 2)
    return undefined
  const width = videoElement.videoWidth
  const height = videoElement.videoHeight
  if (width <= 0 || height <= 0)
    return undefined
  if (typeof OffscreenCanvas === 'undefined')
    return undefined

  const scale = Math.min(MAX_FRAME_WIDTH / width, 1)
  const canvas = new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context)
    return undefined
  context.drawImage(videoElement, 0, 0, canvas.width, canvas.height)
  const signature = signatureOf(canvas)
  const forced = Date.now() - lastForcedScan > FORCE_SCAN_MS
  if (!forced && !frameChanged(signature))
    return undefined
  if (forced)
    lastForcedScan = Date.now()
  return canvas.convertToBlob({ type: 'image/jpeg', quality: FRAME_QUALITY })
}

async function scanOnce() {
  const base = getDshBridgeBaseUrl()
  if (!base || inFlight)
    return

  inFlight = true
  try {
    // The capture opens for this one read and closes again. A stream left open keeps the compositor copying the
    // whole desktop every frame, which measured 11 % of a core on an idle pet — more than the Live2D model costs.
    const videoElement = await openCapture()
    const frame = await readFrame(videoElement)
    closeCapture()
    if (!frame)
      return

    const response = await fetch(`${base}vision/ocr`, {
      method: 'POST',
      headers: { 'content-type': 'image/jpeg' },
      body: frame,
    })
    if (!response.ok)
      return

    const payload = await response.json() as OcrResponse
    const lines = readableLines(payload.lines)
    const fresh = lines.filter(text => !previousLines.has(text))
    previousLines = new Set(lines)
    if (fresh.length === 0)
      return

    await useDshPresence().pushAmbient(`[屏幕] 新出现：${fresh.join(' / ')}`)
  }
  catch (error) {
    console.warn('[dsh-screen] screen read failed:', error)
  }
  finally {
    inFlight = false
  }
}

async function openCapture(): Promise<HTMLVideoElement> {
  closeCapture()
  const screenCapture = setupElectronScreenCapture(getElectronEventaContext())
  const media = await screenCapture.selectWithSource(
    (sources) => {
      if (sources.length === 0)
        throw new Error('No screen source is available')
      return sources[0].id
    },
    () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }),
    { sourcesOptions: { types: ['screen'] } },
  )

  const element = document.createElement('video')
  element.srcObject = media
  element.muted = true
  element.playsInline = true
  await element.play()

  stream = media
  video = element
  return element
}

/** Stops the capture and forgets the element, so the next read starts a fresh one. */
function closeCapture() {
  video?.pause()
  if (video)
    video.srcObject = null
  video = undefined
  stream?.getTracks().forEach(track => track.stop())
  stream = undefined
}

async function start() {
  if (running)
    return
  running = true
  timer = setInterval(() => void scanOnce(), SCAN_INTERVAL_MS)
  // The first read proves the capture works; a failure turns the loop off instead of retrying forever.
  void scanOnce().catch((error) => {
    running = false
    stop()
    console.warn('[dsh-screen] capture did not start:', error)
  })
}

/** Stops the loop and releases the capture stream. */
function stop() {
  running = false
  if (timer !== undefined) {
    clearInterval(timer)
    timer = undefined
  }
  closeCapture()
  previousLines = new Set()
}

/** Screen awareness controls. One loop runs per app window. */
export function useDshScreenAwareness() {
  return { start, stop }
}
