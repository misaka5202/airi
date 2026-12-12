/**
 * Voice catalogue for the local speech backend.
 *
 * Two sources feed one list:
 * - entries this process saved, usually after the operator downloaded a model;
 * - public Hugging Face repositories that publish GPT-SoVITS weights.
 *
 * ModelScope is deliberately absent: it answers documentation pages in this
 * environment but its API is unreachable, so listing it produced empty rows.
 */

import { execFile } from 'node:child_process'
import { closeSync, mkdirSync, openSync, statSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

/** Search the public Hugging Face API, not a browser page. */
const HF_SEARCH = 'https://huggingface.co/api/models'
/** File downloads resolve through the same host as the metadata. */
const HF_RESOLVE = 'https://huggingface.co'
/** Catalogues move slowly, so a search result stays warm for ten minutes. */
const HF_TTL_MS = 10 * 60 * 1000
/** A search must not hold the panel open for long. */
const HF_TIMEOUT_MS = 6000

/**
 * Japanese kana decides the text language of a mixed line; the range stops at \u30FA.
 *
 * Hiragana and katakana are counted apart: Chinese borrows katakana loanwords such as a
 * band name, but its grammar never carries hiragana, so only hiragana marks a Japanese line.
 */
const HIRAGANA = /[\u3040-\u309F]/gu
const KATAKANA = /[\u30A0-\u30FA]/gu
const HANGUL = /[\uAC00-\uD7AF]/u
const CJK = /[\u3400-\u4DBF\u4E00-\u9FFF]/gu
const LATIN = /[A-Z]/iu
/** Noise that carries no language: whitespace, punctuation and symbols. */
const NOISE = /[\s\p{P}\p{S}]/gu

/**
 * How much of the ideographic text is kana, from 0 to 1.
 *
 * The kana range stops at \u30FA, so \u30FB (katakana middle dot) stays punctuation:
 * a Chinese name like a game title with a middle dot is not a Japanese sentence.
 */
function hiraganaShare(value) {
  const hiragana = (value.match(HIRAGANA) ?? []).length
  const han = (value.match(CJK) ?? []).length
  const total = hiragana + han
  return { hiragana, han, share: total === 0 ? 0 : hiragana / total }
}

/**
 * Pick the language GPT-SoVITS should phonemize a line with.
 *
 * One kana character used to be enough to call a Chinese sentence Japanese. A backend
 * that phonemizes Chinese text with the Japanese frontend reads the han characters with
 * Japanese readings, so she switched language in the middle of an answer. A line is
 * Japanese only when kana is a real share of its ideographs.
 */
export function detectLang(text) {
  const value = String(text ?? '')
  const stripped = value.replace(NOISE, '')
  if (!stripped)
    return 'zh'
  const { hiragana, han, share } = hiraganaShare(stripped)
  // Hiragana is the marker: a Chinese line that borrows a katakana word keeps Chinese,
  // while a Japanese line always carries hiragana particles.
  if (hiragana >= 2 && share >= 0.15)
    return 'ja'
  // Katakana without a single han character is a Japanese line too.
  if (hiragana === 0 && han === 0 && (stripped.match(KATAKANA) ?? []).length > 0)
    return 'ja'
  if (HANGUL.test(stripped))
    return 'ko'
  if (CJK.test(stripped))
    return 'zh'
  if (LATIN.test(stripped))
    return 'en'
  return 'zh'
}

/** Languages GPT-SoVITS accepts as a concrete `text_lang`. */
const CONCRETE_LANG = new Set(['zh', 'ja', 'en', 'ko', 'yue'])

/**
 * Resolve the `text_lang` one request sends.
 *
 * `auto` is answered here, not by the backend: GPT-SoVITS detects per segment, so a long
 * Chinese answer with one borrowed Japanese word flips for part of the sentence and the
 * timbre jumps. One language per sentence keeps the whole line consistent.
 */
export function resolveTextLang(requested, text) {
  const value = String(requested ?? '').trim().toLowerCase()
  if (CONCRETE_LANG.has(value))
    return value
  return detectLang(text)
}

/** Trim a repository name into a short voice id. */
function idFromRepo(repo) {
  const name = String(repo ?? '').split('/').pop() ?? ''
  return name.replace(/[^A-Za-z0-9._-]/gu, '-').replace(/-+/gu, '-').replace(/^-|-$/gu, '') || String(repo ?? '')
}

/** A saved entry always has the keys the speech route reads. */
function normalizeEntry(raw) {
  return {
    id: String(raw.id),
    name: String(raw.name ?? raw.id),
    refAudioPath: typeof raw.refAudioPath === 'string' ? raw.refAudioPath : '',
    promptText: typeof raw.promptText === 'string' ? raw.promptText : '',
    promptLang: typeof raw.promptLang === 'string' && raw.promptLang !== '' ? raw.promptLang : 'auto',
    gptWeightsPath: typeof raw.gptWeightsPath === 'string' ? raw.gptWeightsPath : '',
    sovitsWeightsPath: typeof raw.sovitsWeightsPath === 'string' ? raw.sovitsWeightsPath : '',
    source: 'local',
    repo: typeof raw.repo === 'string' ? raw.repo : '',
  }
}

/**
 * Build the catalogue over the state file the bridge already keeps.
 * @param options - Read and write hooks into the bridge state.
 */
export function createCatalog({ readState, writeState }) {
  let cache = { at: 0, items: [] }

  /** Ask Hugging Face for repositories that publish GPT-SoVITS weights. */
  async function searchHuggingFace(query) {
    const fresh = Date.now() - cache.at < HF_TTL_MS
    if (fresh && query === '')
      return cache.items
    const url = new URL(HF_SEARCH)
    url.searchParams.set('search', query !== '' ? query : 'GPT-SoVITS')
    url.searchParams.set('limit', '40')
    url.searchParams.set('sort', 'downloads')
    url.searchParams.set('direction', '-1')
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(HF_TIMEOUT_MS) })
      if (!response.ok)
        throw new Error(`HTTP ${response.status}`)
      const body = await response.json()
      const items = (Array.isArray(body) ? body : []).map(repo => ({
        id: idFromRepo(repo.id),
        name: repo.id,
        source: 'huggingface',
        repo: repo.id,
        downloads: Number(repo.downloads ?? 0),
        refAudioPath: '',
        promptText: '',
        promptLang: 'auto',
        gptWeightsPath: '',
        sovitsWeightsPath: '',
      }))
      if (query === '')
        cache = { at: Date.now(), items }
      return items
    }
    catch (error) {
      console.warn(`[airi-bridge] Hugging Face search failed: ${error?.message ?? error}`)
      return fresh ? cache.items : []
    }
  }

  const localEntries = () => (readState().voices ?? []).map(normalizeEntry)

  return {
    /** Merge local entries with the remote list, filtered by a query. */
    async list({ q = '', source = 'all' } = {}) {
      const needle = q.trim().toLowerCase()
      const local = source === 'huggingface' ? [] : localEntries()
      const remote = source === 'local' ? [] : await searchHuggingFace(source === 'local' ? '' : maybeRemoteQuery(needle))
      const merged = [...local]
      const known = new Set(local.map(entry => entry.id))
      for (const item of remote) {
        if (!known.has(item.id))
          merged.push(item)
      }
      if (needle === '')
        return merged
      return merged.filter(entry => `${entry.name} ${entry.id} ${entry.repo ?? ''}`.toLowerCase().includes(needle))
    },
    /** The entry the speech route uses when a request names no voice. */
    current() {
      const state = readState()
      if (!state.currentVoice)
        return null
      return localEntries().find(entry => entry.id === state.currentVoice) ?? null
    },
    /** Save or replace a local entry, then make it current. */
    save(voice) {
      if (!voice || typeof voice.id !== 'string' || voice.id.trim() === '')
        throw new Error('a voice needs an id')
      const entry = normalizeEntry({ ...voice, id: voice.id.trim() })
      const state = readState()
      const voices = localEntries().filter(item => item.id !== entry.id)
      voices.push(entry)
      writeState({ voices, currentVoice: entry.id })
      return entry
    },
    /**
     * Download one published repository into `dir` and register it.
     *
     * A repository ships several variants of each network, so the first of each
     * is taken and the rest stay one re-import away. The report callback keeps
     * the panel informed, because the weights are a few hundred megabytes.
     */
    async import(repo, dir, report = () => {}, options = {}) {
      if (typeof repo !== 'string' || repo.trim() === '')
        throw new Error('a repository name is required')
      const id = repo.trim()
      report({ phase: 'listing' })
      const response = await fetch(`${HF_SEARCH}/${id}?blobs=true`, { signal: AbortSignal.timeout(20000) })
      if (!response.ok)
        throw new Error(`HTTP ${response.status} for ${id}`)
      const info = await response.json()
      const files = (Array.isArray(info?.siblings) ? info.siblings : []).map(file => ({
        path: String(file.rfilename ?? ''),
        size: Number(file.size ?? 0),
      })).filter(file => file.path !== '')
      const sovits = files.filter(file => /\.pth$/i.test(file.path))
      const gpt = files.filter(file => /\.ckpt$/i.test(file.path))
      if (sovits.length === 0 || gpt.length === 0)
        throw new Error(`${id} publishes no .pth and .ckpt pair`)
      const audio = files.filter(file => /\.(wav|mp3|flac|ogg)$/i.test(file.path))
      const wanted = [gpt[0], sovits[0], audio[0]].filter(Boolean)
      mkdirSync(dir, { recursive: true })
      const saved = {}
      for (const [index, file] of wanted.entries()) {
        const target = join(dir, file.path.replace(/[\/]+/g, '_'))
        report({ phase: 'downloading', index, count: wanted.length, file: file.path, done: 0, total: file.size })
        await downloadInto(`${HF_RESOLVE}/${id}/resolve/main/${file.path}`, target, (done, total) => {
          report({ phase: 'downloading', index, count: wanted.length, file: file.path, done, total })
        }, { ...options, size: file.size })
        saved[file.path] = target
      }
      report({ phase: 'normalizing' })
      // The backend accepts only three to ten seconds of reference audio, and a
      // repository sample is often shorter, so it is padded or trimmed here.
      let refPath = audio[0] ? (saved[audio[0].path] ?? '') : ''
      if (refPath !== '') {
        const normalized = refPath.replace(/\.[^.]+$/u, '') + '.ref.wav'
        const ok = await normalizeReference(refPath, normalized, options.ffmpeg)
        if (ok)
          refPath = normalized
      }
      report({ phase: 'saving' })
      const entry = normalizeEntry({
        id: idFromRepo(id),
        name: id,
        source: 'huggingface',
        repo: id,
        gptWeightsPath: saved[gpt[0].path] ?? '',
        sovitsWeightsPath: saved[sovits[0].path] ?? '',
        refAudioPath: refPath,
        promptText: '',
        promptLang: 'auto',
      })
      const state = readState()
      const voices = localEntries().filter(item => item.id !== entry.id)
      voices.push(entry)
      writeState({ voices, currentVoice: entry.id })
      report({ phase: 'done', voice: entry })
      return entry
    },
    /** Make an already saved entry current. */
    select(id) {
      const entry = localEntries().find(item => item.id === id)
      if (!entry)
        throw new Error(`voice not found: ${id}`)
      writeState({ currentVoice: id })
      return entry
    },
    /**
     * Resolve a request voice.
     *
     * `default` and an empty id mean "whatever the panel selected", so a stage
     * app can speak without naming a voice it cannot know.
     */
    async resolve(id) {
      const state = readState()
      const wanted = typeof id === 'string' && id !== '' && id !== 'default' ? id : state.currentVoice
      if (!wanted)
        return null
      const local = localEntries().find(entry => entry.id === wanted)
      if (local)
        return local
      if (wanted === state.currentVoice)
        return null
      const remote = (await this.list({ q: wanted, source: 'huggingface' })).find(entry => entry.id === wanted)
      return remote ?? null
    },
  }
}

/**
 * Streams a file to disk and reports the bytes it has written so far.
 *
 * A proxy is used when one is configured, because the weight CDN is reachable
 * through the local proxy on this machine and not always without it.
 */
async function downloadInto(url, target, progress, options = {}) {
  const proxy = typeof options.proxy === 'string' ? options.proxy.trim() : ''
  if (proxy !== '') {
    // The proxy drops long transfers with `schannel: server closed abruptly`,
    // so each attempt resumes from the bytes already on disk.
    const expected = Number(options.size ?? 0)
    for (let attempt = 0; attempt < 20; attempt++) {
      const have = () => {
        try {
          return statSync(target).size
        }
        catch {
          return 0
        }
      }
      const before = have()
      const ticker = expected !== 0 ? setInterval(() => progress(have(), expected), 1500) : null
      try {
        await promisify(execFile)('curl', ['-sSL', '-x', proxy, '-C', '-', '--retry', '5', '--retry-all-errors', '--retry-delay', '2', '-o', target, url], { timeout: 60 * 60 * 1000, maxBuffer: 1 << 22 })
      }
      catch (error) {
        if (expected === 0 || have() >= expected)
          break
        if (have() <= before && attempt > 2)
          throw error
      }
      finally {
        if (ticker)
          clearInterval(ticker)
      }
      progress(have(), expected || have())
      if (expected === 0 || have() >= expected)
        break
    }
    const size = statSync(target).size
    if (expected !== 0 && size < expected)
      throw new Error(`incomplete download: ${size}/${expected} bytes for ${url}`)
    progress(size, expected || size)
    return size
  }
  const response = await fetch(url, { redirect: 'follow' })
  if (!response.ok || !response.body)
    throw new Error(`HTTP ${response.status} for ${url}`)
  const total = Number(response.headers.get('content-length') ?? 0)
  const handle = openSync(target, 'w')
  let done = 0
  try {
    for await (const chunk of response.body) {
      writeSync(handle, chunk)
      done += chunk.length
      progress(done, total)
    }
  }
  finally {
    closeSync(handle)
  }
  return done
}

/**
 * Cut the reference audio to four seconds at the rate the backend expects.
 *
 * Longer samples are trimmed and shorter ones are padded with silence, which
 * keeps every import inside the accepted window. A missing ffmpeg keeps the
 * original file, because a slow import beats a failed one.
 */
async function normalizeReference(input, output, ffmpeg = 'ffmpeg') {
  const bin = typeof ffmpeg === 'string' && ffmpeg.trim() !== '' ? ffmpeg.trim() : 'ffmpeg'
  try {
    await promisify(execFile)(bin, [
      '-y',
      '-i', input,
      '-af', 'apad=pad_dur=4',
      '-t', '4',
      '-ar', '32000',
      '-ac', '1',
      '-loglevel', 'error',
      output,
    ], { timeout: 120000 })
    return statSync(output).size > 0
  }
  catch {
    return false
  }
}

/** Only a real search term reaches the API, so the cache stays effective. */
function maybeRemoteQuery(needle) {
  return needle
}
