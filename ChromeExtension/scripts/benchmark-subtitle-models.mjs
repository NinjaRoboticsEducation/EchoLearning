#!/usr/bin/env node
/**
 * Opt-in BYOK CLI benchmark comparing `gemini-3.5-flash-lite` vs `gemini-3.1-flash-lite`
 * for EchoLearning Chrome Extension v2.0 Balanced subtitle generation.
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/benchmark-subtitle-models.mjs
 *
 * Reads GEMINI_API_KEY strictly from process.env (never stored or committed).
 * Does NOT run automatically in CI or npm test.
 */
import { GoogleGenAI, Type } from '@google/genai';

const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

const SAMPLE_FIXTURES = [
  {
    id: 'ja-homophones-1',
    language: 'ja',
    durationSec: 45,
    expectedKanjiHints: ['以外', '機会', '確認'],
    cues: [
      { id: 'c0', startSec: 0.0, endSec: 3.4, text: '今日は意外なところで皆さんにお会いできて嬉しいです。' },
      { id: 'c1', startSec: 3.4, endSec: 7.2, text: '普段の生活いがいでもこういう機械は大事ですよね。' },
      { id: 'c2', startSec: 7.2, endSec: 11.5, text: '発表の前に資料をもう一度かくにんしておきましょう。' },
      { id: 'c3', startSec: 11.5, endSec: 16.0, text: '特に数字の部分は間違いやすいので注意してください。' },
      { id: 'c4', startSec: 16.0, endSec: 20.5, text: '昨日見た映画の感想もあとで聞かせてくださいね。' },
      { id: 'c5', startSec: 20.5, endSec: 25.0, text: 'それではまず最初のスライドから説明を始めます。' },
    ],
  },
  {
    id: 'en-grammar-asr-1',
    language: 'en',
    durationSec: 40,
    expectedKanjiHints: [],
    cues: [
      { id: 'e0', startSec: 0.0, endSec: 3.6, text: 'welcome back everyone today we gonna talk about how to practice' },
      { id: 'e1', startSec: 3.6, endSec: 7.1, text: 'shadowing more effectively without burn out your voice' },
      { id: 'e2', startSec: 7.1, endSec: 11.0, text: 'the first tip is keep each clip short like five to ten second' },
      { id: 'e3', startSec: 11.0, endSec: 15.2, text: 'and focus on rhythm and stress instead of perfect accent right away' },
      { id: 'e4', startSec: 15.2, endSec: 19.8, text: 'when you hit a tricky phrase just loop it two or three time' },
    ],
  },
];

const CHUNK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          text: { type: Type.STRING },
          furigana: { type: Type.STRING },
          translation: { type: Type.STRING },
        },
        required: ['id', 'text'],
      },
    },
  },
  required: ['segments'],
};

function hasValidInlineFurigana(text) {
  if (!text) return false;
  // Reject unclosed brackets or stray HTML ruby tags if malformed
  if (/<ruby|<\/ruby|<rt|<\/rt/i.test(text)) {
    const opens = (text.match(/<ruby>/gi) || []).length;
    const closes = (text.match(/<\/ruby>/gi) || []).length;
    const rtOpens = (text.match(/<rt>/gi) || []).length;
    const rtCloses = (text.match(/<\/rt>/gi) || []).length;
    return opens > 0 && opens === closes && rtOpens === rtCloses && opens === rtOpens;
  }
  const parenRe = /([\u4e00-\u9faf\u3400-\u4dbf々]+)\s*[([（]([ぁ-んァ-ヶー]+)[)\]）]/g;
  return parenRe.test(text);
}

async function runBenchmark() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    console.error('Error: Set GEMINI_API_KEY in your environment to run this opt-in benchmark.');
    process.exit(1);
  }

  const ai = new GoogleGenAI({ apiKey });

  for (const model of MODELS) {
    let jsonSuccess = 0;
    let totalRuns = 0;
    let kanjiHits = 0;
    let kanjiTotal = 0;
    let validRubyCount = 0;
    let jaSegmentsTotal = 0;
    let totalTokens = 0;
    let totalMinutes = 0;

    console.log(`\n=== Benchmarking ${model} ===`);

    for (const fixture of SAMPLE_FIXTURES) {
      totalRuns += 1;
      totalMinutes += fixture.durationSec / 60;
      const prompt = [
        'Clean up these YouTube auto-caption cues for language shadowing.',
        `Language: ${fixture.language}`,
        'Target translation locale: en',
        'Strictly preserve every cue `id`. Fix obvious ASR typos, punctuation, and Japanese kanji homophones.',
        fixture.language === 'ja'
          ? 'Include `furigana` using `漢字(かんじ)` notation for every Kanji word and natural English `translation`.'
          : 'Leave `furigana` empty and `translation` empty (source matches target en).',
        `Cues JSON:\n${JSON.stringify(fixture.cues)}`,
      ].join('\n');

      const t0 = Date.now();
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: CHUNK_SCHEMA,
          },
        });
        const elapsedMs = Date.now() - t0;
        const usage = res.usageMetadata || {};
        const promptTok = Number(usage.promptTokenCount || 0);
        const candTok = Number(usage.candidatesTokenCount || 0);
        totalTokens += promptTok + candTok;

        const parsed = JSON.parse(res.text || '{}');
        if (Array.isArray(parsed.segments) && parsed.segments.length > 0) {
          jsonSuccess += 1;
        }
        const combinedText = (parsed.segments || []).map((s) => s.text || '').join(' ');
        if (fixture.language === 'ja') {
          for (const hint of fixture.expectedKanjiHints) {
            kanjiTotal += 1;
            if (combinedText.includes(hint)) kanjiHits += 1;
          }
          for (const seg of parsed.segments || []) {
            jaSegmentsTotal += 1;
            if (hasValidInlineFurigana(seg.furigana || '')) validRubyCount += 1;
          }
        }
        console.log(
          `  [${fixture.id}] ${elapsedMs}ms | in=${promptTok} out=${candTok} | segs=${parsed.segments?.length ?? 0}`
        );
      } catch (err) {
        console.warn(`  [${fixture.id}] FAILED:`, err instanceof Error ? err.message : err);
      }
    }

    const tokensPerMin = totalMinutes > 0 ? Math.round(totalTokens / totalMinutes) : 0;
    console.log(`Summary (${model}):`);
    console.log(`  JSON parse success: ${jsonSuccess}/${totalRuns}`);
    console.log(`  Kanji homophone fixes: ${kanjiHits}/${kanjiTotal}`);
    console.log(`  Valid Furigana tags: ${validRubyCount}/${jaSegmentsTotal}`);
    console.log(`  Tokens per video minute: ~${tokensPerMin}`);
  }
}

runBenchmark().catch((err) => {
  console.error('[benchmark] Fatal:', err);
  process.exit(1);
});
