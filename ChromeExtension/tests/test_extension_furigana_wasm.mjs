import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  formatLinderaTokens,
  katakanaToHiragana,
  splitOkurigana,
} from '../src/services/furiganaUtils.ts';
import {
  TokenizerBuilder,
  initSync,
} from '../node_modules/lindera-wasm-web-ipadic/lindera_wasm.js';

function createNodeLinderaTokenizer() {
  const wasmPath = path.resolve(
    'node_modules/lindera-wasm-web-ipadic/lindera_wasm_bg.wasm'
  );
  const wasmBytes = fs.readFileSync(wasmPath);
  initSync({ module: wasmBytes });
  const builder = new TokenizerBuilder();
  builder.setDictionary('embedded://ipadic');
  builder.setMode('normal');
  return builder.build();
}

test('katakanaToHiragana and splitOkurigana convert accurately', () => {
  assert.equal(katakanaToHiragana('トウキョウ'), 'とうきょう');
  assert.equal(katakanaToHiragana('ラーメン'), 'らーめん');
  assert.equal(katakanaToHiragana('ひらがな123'), 'ひらがな123');

  assert.deepEqual(splitOkurigana('美味しい', 'おいしい'), {
    prefix: '',
    stem: '美味',
    stemReading: 'おい',
    suffix: 'しい',
  });
  assert.deepEqual(splitOkurigana('お弁当', 'おべんとう'), {
    prefix: 'お',
    stem: '弁当',
    stemReading: 'べんとう',
    suffix: '',
  });
});

test('bundled Lindera IPADIC WASM produces deterministic tokens, inline Furigana, and valid <ruby> markup', () => {
  const tokenizer = createNodeLinderaTokenizer();
  const sample = '今日は美味しいラーメンを食べました。東京都に行く予定です。';
  const rawTokens = tokenizer.tokenize(sample);
  assert.ok(Array.isArray(rawTokens) && rawTokens.length > 5);

  const formatted = formatLinderaTokens(sample, rawTokens);
  assert.equal(formatted.furigana, '今日(きょう)は美味(おい)しいラーメンを食(た)べました。東京(とうきょう)都(と)に行(い)く予定(よてい)です。');

  // Validate balanced <ruby> and <rt> tags and no unescaped stray HTML
  const rubyOpens = (formatted.rubyHtml.match(/<ruby>/g) || []).length;
  const rubyCloses = (formatted.rubyHtml.match(/<\/ruby>/g) || []).length;
  const rtOpens = (formatted.rubyHtml.match(/<rt>/g) || []).length;
  const rtCloses = (formatted.rubyHtml.match(/<\/rt>/g) || []).length;
  assert.ok(rubyOpens >= 5);
  assert.equal(rubyOpens, rubyCloses);
  assert.equal(rtOpens, rtCloses);
  assert.equal(rubyOpens, rtOpens);
  assert.ok(formatted.rubyHtml.includes('<ruby>今日<rt>きょう</rt></ruby>'));
  assert.ok(formatted.rubyHtml.includes('<ruby>美味<rt>おい</rt></ruby>しい'));

  // Katakana loanword should remain unannotated
  const ramenTok = formatted.tokens.find((t) => t.surface === 'ラーメン');
  assert.ok(ramenTok);
  assert.equal(ramenTok.isKanji, false);
  assert.equal(ramenTok.reading, undefined);

  // Kanji word carries Hiragana reading and baseForm lemma for DictionaryPopover
  const eatTok = formatted.tokens.find((t) => t.surface === '食べ');
  assert.ok(eatTok);
  assert.equal(eatTok.isKanji, true);
  assert.equal(eatTok.reading, 'たべ');
  assert.equal(eatTok.lemma, '食べる');
});

test('formatLinderaTokens escapes HTML metacharacters cleanly', () => {
  const formatted = formatLinderaTokens('<script>alert(1)</script>', [
    { surface: '<script>', partOfSpeech: '名詞' },
    { surface: '今日', reading: 'キョウ', partOfSpeech: '名詞' },
  ]);
  assert.equal(formatted.rubyHtml.includes('<script>'), false);
  assert.ok(formatted.rubyHtml.includes('&lt;script&gt;'));
  assert.ok(formatted.rubyHtml.includes('<ruby>今日<rt>きょう</rt></ruby>'));
});
