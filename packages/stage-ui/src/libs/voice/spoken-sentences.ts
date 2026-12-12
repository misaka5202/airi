/**
 * Splits a streamed answer into the pieces that can be spoken.
 *
 * Synthesis is the slow half of a spoken reply: on this machine a short sentence
 * costs about two seconds, and playback cannot start until the whole piece comes
 * back. Waiting for a full stop therefore pushes the first sound past the end of
 * the answer, which is what reads as the pet ignoring the player. Cutting the
 * first piece at a comma moves that sound forward by most of a sentence, while
 * later pieces keep the strong boundaries so an answer is not chopped into
 * unnatural fragments.
 *
 * A model that never punctuates is the other failure mode, so `maxPending` caps
 * how long a piece may grow before it is cut anyway.
 */

/** Boundaries that end a spoken piece on their own. */
const HARD_TERMINATORS = new Set(['。', '！', '？', '!', '?', '…', '；', ';', String.fromCharCode(10)])

/** Boundaries that may end the first piece, or a piece that ran long. */
const SOFT_TERMINATORS = new Set(['，', ',', '、', '：', ':', '—', '·', ' '])

/** A hard cut shorter than this stays with the next piece. A bare "。" is not a sentence. */
const MIN_HARD_CHARS = 2

/** A comma cut needs this much text to be worth one synthesis. */
const MIN_SOFT_CHARS_CJK = 4

/** Latin words are short, so a comma cut needs more of them to read as a phrase. */
const MIN_SOFT_CHARS_LATIN = 12

/** Length at which a piece is cut even without a terminator. */
export const SPOKEN_MAX_PENDING_CHARS = 48

/** Han, Hiragana, Katakana and Hangul: one character carries a whole syllable. */
const DENSE_SCRIPT_RANGES: Array<[number, number]> = [
  [0x3400, 0x4DBF],
  [0x4E00, 0x9FFF],
  [0x3040, 0x30FF],
  [0xAC00, 0xD7AF],
]

/** Whether the text is written in a script where four characters are already a phrase. */
function hasDenseScript(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0
    if (DENSE_SCRIPT_RANGES.some(([start, end]) => code >= start && code <= end))
      return true
  }
  return false
}

export interface SpokenSentenceOptions {
  /** `true` when the answer is finished and everything left must go out. */
  final: boolean
  /** `true` while no piece has gone out yet; the first one may end at a comma. */
  eager: boolean
  /** Length at which a piece is cut even without a terminator. */
  maxPending?: number
}

export interface SpokenSentences {
  /** Pieces ready for synthesis, in order. */
  pieces: string[]
  /** Text that is still too early to speak. Empty when `final` is `true`. */
  rest: string
  /** Whether the first piece was cut early, so the caller can stop being eager. */
  tookEager: boolean
}

/** Whether a piece is worth one synthesis. */
function isSpeakable(piece: string, soft: boolean): boolean {
  if (!soft)
    return piece.length >= MIN_HARD_CHARS
  return hasDenseScript(piece) ? piece.length >= MIN_SOFT_CHARS_CJK : piece.length >= MIN_SOFT_CHARS_LATIN
}

/**
 * Finds the earliest acceptable cut in `tail`.
 *
 * Boundaries are scanned in reading order so the shortest complete piece goes
 * first and the player starts as soon as possible. A candidate too short to
 * sound like a phrase is skipped, and its text then rides along with the next
 * piece instead of being dropped.
 */
function findCut(tail: string, allowSoft: boolean): number {
  for (let index = 0; index < tail.length; index += 1) {
    const char = tail[index]!
    const hard = HARD_TERMINATORS.has(char)
    if (!hard && (!allowSoft || !SOFT_TERMINATORS.has(char)))
      continue

    const piece = tail.slice(0, index + 1).trim()
    if (isSpeakable(piece, !hard))
      return index
  }
  return -1
}

/**
 * Cuts `buffer` into speakable pieces.
 *
 * Hard boundaries are always honoured. A soft boundary is used for the first
 * piece while `eager` is set, and for any piece that reached `maxPending`. A
 * piece that reached `maxPending` with no pause in it at all is cut at the limit,
 * so a runaway answer cannot hold the queue open forever.
 */
export function splitSpokenSentences(buffer: string, options: SpokenSentenceOptions): SpokenSentences {
  const { final, eager } = options
  const maxPending = options.maxPending ?? SPOKEN_MAX_PENDING_CHARS
  const pieces: string[] = []
  let cursor = 0
  let tookEager = false

  while (cursor < buffer.length) {
    const tail = buffer.slice(cursor)
    const wantsEager = eager && pieces.length === 0 && !tookEager
    const ranLong = tail.length >= maxPending
    let cut = findCut(tail, wantsEager || ranLong)
    let hard = cut !== -1 && HARD_TERMINATORS.has(tail[cut]!)

    if (cut === -1 && ranLong) {
      cut = maxPending - 1
      hard = false
    }

    if (cut === -1) {
      if (final) {
        const last = tail.trim()
        if (last !== '')
          pieces.push(last)
        cursor = buffer.length
      }
      break
    }

    const piece = tail.slice(0, cut + 1).trim()
    pieces.push(piece)
    if (wantsEager && !hard)
      tookEager = true
    cursor += cut + 1
  }

  return { pieces, rest: final ? '' : buffer.slice(cursor), tookEager }
}
