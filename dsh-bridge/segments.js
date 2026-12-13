/**
 * Splits one answer into runs of script, so each run reaches the text frontend that reads it.
 *
 * A Chinese answer that quotes a Japanese word came out as Chinese syllables: the whole sentence was
 * sent with one `text_lang`, and that chooses one frontend for everything. Doing the split here keeps
 * the sentence order, so the pet reads 你好は「こんにちは」 in the order it was written.
 */

/** Hiragana and katakana. Their presence is what makes a run Japanese rather than Chinese. */
const KANA = /[\u3040-\u30ff\u31f0-\u31ff]/u

/** CJK unified ideographs. A run with these and no kana is read with the default language. */
const HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u

/** Latin letters. A run with these is read as English. */
const LATIN = /[A-Za-z]/u

/** Quote pairs that mark the borrowed word. Their content is read as Japanese. */
const OPEN_QUOTES = new Set(['「', '『'])
const CLOSE_QUOTES = new Set(['」', '』'])

/** Marks a character that belongs to the run around it instead of starting or ending one. */
const isNeutral = char => !KANA.test(char) && !HAN.test(char) && !LATIN.test(char)

/**
 * Splits text into `{ text, lang }` runs, one per script.
 *
 * `lang` is a GPT-SoVITS `text_lang` value: `zh`, `ja`, or `en`. Quoted content counts as Japanese,
 * because that is how a Chinese answer carries a Japanese example, and quotes themselves are dropped:
 * the backend would read them as punctuation it does not know.
 */
export function splitMixedText(text, defaultLang = 'zh') {
  const source = String(text ?? '')
  /** @type {{ text: string, lang: string }[]} */
  const runs = []
  let quoted = false
  let current = ''
  let currentLang = ''

  const flush = () => {
    const trimmed = current.trim()
    if (trimmed && currentLang)
      runs.push({ text: trimmed, lang: currentLang })
    current = ''
    currentLang = ''
  }

  const append = (char, lang) => {
    if (currentLang && lang !== currentLang)
      flush()
    currentLang = lang
    current += char
  }

  for (const char of source) {
    if (OPEN_QUOTES.has(char)) {
      quoted = true
      continue
    }
    if (CLOSE_QUOTES.has(char)) {
      quoted = false
      continue
    }

    if (isNeutral(char)) {
      // Punctuation and spaces end a run: keeping them would send a comma to another frontend.
      if (currentLang)
        current += char
      continue
    }

    const lang = KANA.test(char) || (quoted && HAN.test(char))
      ? 'ja'
      : LATIN.test(char)
        ? 'en'
        : defaultLang
    append(char, lang)
  }
  flush()
  return runs
}
