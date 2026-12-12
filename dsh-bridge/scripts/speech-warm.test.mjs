/**
 * Guards what the boot warm-up actually does.
 *
 * The first version only loaded the weights, and the first spoken sentence still
 * took 27 s: GPT-SoVITS also encodes the reference audio and fills its solver
 * caches on the first synthesis. The warm-up must therefore speak one phrase.
 */

const { createSpeech } = await import('../speech.js')

const calls = []
const wav = Buffer.alloc(44)

/** A local voice entry, with both weight paths so `ensureWeights` has something to load. */
const voice = {
  id: 'test',
  refAudioPath: '/tmp/ref.wav',
  promptLang: 'zh',
  gptWeightsPath: '/models/gpt.pth',
  sovitsWeightsPath: '/models/sovits.pth',
}

const speech = createSpeech({
  config: { tts: { backend: 'gpt-sovits', baseUrl: 'http://127.0.0.1:9', timeoutMs: 1000 } },
  catalog: {
    current: () => voice,
    resolve: async () => voice,
  },
  fetchImpl: async (url, init) => {
    calls.push({ url: String(url), method: init?.method ?? 'GET', body: init?.body ? String(init.body) : '' })
    return new Response(wav, { status: 200, headers: { 'content-type': 'audio/wav' } })
  },
})

const ok = await speech.warm()
const weights = calls.filter(call => /set_(gpt|sovits)_weights/u.test(call.url)).length
const phrase = calls.find(call => call.url.endsWith('/tts'))

if (ok !== true)
  throw new Error(`warm should report success, got ${ok}`)
if (weights !== 2)
  throw new Error(`warm should load both weight files, saw ${weights} calls`)
if (!phrase)
  throw new Error('warm must synthesize a phrase; the weights alone leave the reference encoding cold')
if (!JSON.parse(phrase.body).text)
  throw new Error('the warm-up request carries no text')

// A backend that answers 500 on the phrase must not throw the whole warm-up away:
// the weights did load, and the caller has its own health report.
const failing = createSpeech({
  config: { tts: { backend: 'gpt-sovits', baseUrl: 'http://127.0.0.1:9', timeoutMs: 1000 } },
  catalog: {
    current: () => voice,
    resolve: async () => voice,
  },
  fetchImpl: async url => String(url).endsWith('/tts')
    ? new Response('backend busy', { status: 500 })
    : new Response('{}', { status: 200 }),
})

const survived = await failing.warm()
if (survived !== false)
  throw new Error('a failed phrase should report false, not throw')
if (speech.stats !== undefined && speech.stats().length > 0)
  throw new Error('the warm-up phrase must not be counted as a spoken sentence')

console.log('PASS warm loads the weights and speaks one phrase, and a failed phrase is reported calmly')
