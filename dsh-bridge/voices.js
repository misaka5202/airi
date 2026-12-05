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

/** Search the public Hugging Face API, not a browser page. */
const HF_SEARCH = 'https://huggingface.co/api/models'
/** Catalogues move slowly, so a search result stays warm for ten minutes. */
const HF_TTL_MS = 10 * 60 * 1000
/** A search must not hold the panel open for long. */
const HF_TIMEOUT_MS = 6000

/** Japanese kana, Hangul and CJK decide the text language of a mixed line. */
const KANA = /[\u3040-\u30FF]/u
const HANGUL = /[\uAC00-\uD7AF]/u
const CJK = /[\u3400-\u4DBF\u4E00-\u9FFF]/u
const LATIN = /[A-Z]/iu

/** Pick the language GPT-SoVITS should phonemize a line with. */
export function detectLang(text) {
  const value = String(text ?? '')
  if (KANA.test(value))
    return 'ja'
  if (HANGUL.test(value))
    return 'ko'
  if (CJK.test(value))
    return 'zh'
  if (LATIN.test(value))
    return 'en'
  return 'zh'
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

/** Only a real search term reaches the API, so the cache stays effective. */
function maybeRemoteQuery(needle) {
  return needle
}
