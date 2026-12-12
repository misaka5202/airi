import { describe, expect, it } from 'vitest'

import { splitSpokenSentences } from './spoken-sentences'

describe('splitSpokenSentences', () => {
  it('cuts the first piece at a comma so speech starts early', () => {
    // Only the opening clause has streamed in; the rest of the answer is still
    // being generated, so it must not be spoken yet.
    const result = splitSpokenSentences('你好呀，今天天气不错', { final: false, eager: true })
    expect(result.pieces).toEqual(['你好呀，'])
    expect(result.rest).toBe('今天天气不错')
    expect(result.tookEager).toBe(true)
  })

  it('waits for a full sentence once the first piece is out', () => {
    const result = splitSpokenSentences('今天天气不错，适合出门。嗯嗯', { final: false, eager: false })
    expect(result.pieces).toEqual(['今天天气不错，适合出门。'])
    expect(result.rest).toBe('嗯嗯')
    expect(result.tookEager).toBe(false)
  })

  it('keeps a short greeting whole without needing a comma', () => {
    const result = splitSpokenSentences('你好。', { final: false, eager: true })
    expect(result.pieces).toEqual(['你好。'])
    expect(result.rest).toBe('')
  })

  it('does not spend a synthesis on a single syllable before the comma', () => {
    // "嗯，" would cost the same two seconds as a real sentence.
    const result = splitSpokenSentences('嗯，我在这儿陪着你。', { final: false, eager: true })
    expect(result.pieces).toEqual(['嗯，我在这儿陪着你。'])
    expect(result.rest).toBe('')
  })

  it('leaves an incomplete sentence behind until it ends', () => {
    const result = splitSpokenSentences('这句话还没说完', { final: false, eager: true })
    expect(result.pieces).toEqual([])
    expect(result.rest).toBe('这句话还没说完')
  })

  it('flushes whatever is left when the answer is finished', () => {
    const result = splitSpokenSentences('收尾的半句', { final: true, eager: false })
    expect(result.pieces).toEqual(['收尾的半句'])
    expect(result.rest).toBe('')
  })

  it('cuts an unpunctuated answer once it reaches the limit', () => {
    const answer = '一二三四五六七八九十一二三四五六七八九十'
    const result = splitSpokenSentences(answer, { final: true, eager: false, maxPending: 12 })
    expect(result.pieces[0]).toHaveLength(12)
    expect(result.pieces.join('')).toBe(answer)
    expect(result.rest).toBe('')
  })

  it('keeps a Latin opening short without splitting mid-word', () => {
    const result = splitSpokenSentences('Well, I have been watching the logs. Nothing broke.', {
      final: false,
      eager: true,
    })
    expect(result.pieces[0]).toBe('Well, I have')
    expect(result.tookEager).toBe(true)
  })

  it('answers an exclamation in English right away', () => {
    const result = splitSpokenSentences('Hi there!', { final: false, eager: true })
    expect(result.pieces).toEqual(['Hi there!'])
  })

  it('streams a whole answer in order without losing characters', () => {
    const deltas = ['你好呀，', '我是小助。', '今天', '想聊点什么？']
    const answer = deltas.join('')
    let buffer = ''
    let eager = true
    const spoken: string[] = []
    for (const delta of deltas) {
      buffer += delta
      const result = splitSpokenSentences(buffer, { final: false, eager })
      buffer = result.rest
      if (result.tookEager || result.pieces.length > 0)
        eager = false
      spoken.push(...result.pieces)
    }
    spoken.push(...splitSpokenSentences(buffer, { final: true, eager }).pieces)
    expect(spoken.join('')).toBe(answer)
    expect(spoken[0]).toBe('你好呀，')
  })
})
