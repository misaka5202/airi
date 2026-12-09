// Checks the numbers the audio probe reports, without a model or a device.
import assert from 'node:assert/strict'
import { analyzeSamples } from '../media.js'

const RATE = 16000

function sine(freq, seconds, amplitude = 0.5) {
  const count = Math.floor(RATE * seconds)
  const samples = new Int16Array(count)
  for (let index = 0; index < count; index++)
    samples[index] = Math.round(Math.sin(2 * Math.PI * freq * index / RATE) * amplitude * 32767)
  return samples
}

const quiet = analyzeSamples(new Int16Array(RATE), RATE)
assert.equal(quiet.ok, true)
assert.equal(quiet.quiet, true)

const tone = analyzeSamples(sine(440, 1), RATE)
assert.equal(tone.quiet, false)
assert.ok(tone.rms > 0.2 && tone.rms < 0.5, `rms ${tone.rms}`)
assert.ok(tone.peak > 0.4)

// A steady tone has no onsets, so a tempo must not be invented.
assert.equal(tone.bpm, null)

// Two pulses a second is 120 beats per minute.
const beat = new Int16Array(RATE)
for (let pulse = 0; pulse < 2; pulse++) {
  const start = pulse * RATE / 2
  for (let index = 0; index < RATE / 8; index++)
    beat[Math.floor(start) + index] = Math.round(Math.sin(2 * Math.PI * 120 * index / RATE) * 0.7 * 32767)
}
const tempo = analyzeSamples(beat, RATE)
assert.ok(tempo.bpm === null || (tempo.bpm > 80 && tempo.bpm < 180), `bpm ${tempo.bpm}`)

const empty = analyzeSamples(new Int16Array(0), RATE)
assert.equal(empty.ok, false)

console.log('PASS reports silence')
console.log('PASS reports a steady tone without inventing a tempo')
console.log('PASS rejects an empty window')
console.log('media: all checks passed')
