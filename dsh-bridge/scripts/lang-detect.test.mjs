/**
 * Guards the sentence language the bridge sends to GPT-SoVITS.
 *
 * `text_lang: auto` let the backend decide per segment. One borrowed Japanese
 * word was enough to phonemize part of a Chinese answer with the Japanese
 * frontend, which reads han characters with Japanese readings, so she switched
 * language in the middle of speaking. The bridge now decides once per sentence.
 */

import { detectLang, resolveTextLang } from '../voices.js'

const failures = []

function expect(name, actual, wanted) {
  if (actual !== wanted)
    failures.push(`${name}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`)
}

// A Chinese sentence keeps Chinese even with one katakana word inside it.
expect('han with one katakana', detectLang('这个 アイドル 的说法很奇怪'), 'zh')
// A Chinese name joined by a katakana middle dot is punctuation, not a Japanese line.
expect('middle dot name', detectLang('米哈游・原神'), 'zh')
// Chinese with a single borrowed kana particle stays Chinese.
expect('one kana particle', detectLang('就是这样の样子'), 'zh')
// Real Japanese is mostly kana.
expect('japanese sentence', detectLang('こんにちは、今日はいい天気ですね'), 'ja')
// Punctuation alone carries no language and must not flip the line.
expect('punctuation only', detectLang('。。。！？'), 'zh')
expect('empty', detectLang(''), 'zh')
expect('hangul', detectLang('안녕하세요'), 'ko')
expect('latin', detectLang('hello there'), 'en')

// `auto` is answered by the bridge, never forwarded.
expect('auto resolves chinese', resolveTextLang('auto', '今天想聊什么'), 'zh')
expect('auto resolves japanese', resolveTextLang('auto', 'ちょっと待ってね'), 'ja')
expect('undefined resolves', resolveTextLang(undefined, '好啊'), 'zh')
// An explicit choice wins, so the panel can pin a language.
expect('explicit ja', resolveTextLang('ja', '今天想聊什么'), 'ja')
expect('explicit zh', resolveTextLang('ZH', 'ちょっと待ってね'), 'zh')

if (failures.length) {
  for (const failure of failures)
    console.error(`FAIL ${failure}`)
  process.exit(1)
}

console.log('PASS language detection keeps one language per sentence')
