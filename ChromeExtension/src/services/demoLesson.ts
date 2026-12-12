import type {
  DictionaryLookupResult,
  LanguageCode,
  SavedMaterial,
  UiLocale,
} from '../types';
import {
  getExtMaterialById,
  setExtCachedDictionary,
  upsertExtMaterial,
} from './extensionDb';

export const DEMO_JA_VIDEO_ID = 'echodemoja1';
export const DEMO_EN_VIDEO_ID = 'echodemoen1';

export const DEMO_JA_MATERIAL: SavedMaterial = {
  videoId: DEMO_JA_VIDEO_ID,
  title: 'Built-In Demo: Daily Japanese Shadowing (日本語シャドーイング体験)',
  channel: 'EchoLearning Demo Studio',
  language: 'ja',
  level: 'Beginner–Intermediate (N4–N3)',
  durationSec: 20,
  captionSource: 'curated_verified',
  captionNote:
    'Built-in offline demo lesson with pre-tokenized Furigana, dictionary entries, and local 4-pillar acoustic scoring (works with zero API key).',
  source: 'built_in_demo',
  updatedAt: '2026-12-09T00:00:00.000Z',
  segments: [
    {
      id: 'demo-ja-1',
      index: 0,
      startTime: 0,
      endTime: 5,
      text: '毎朝、コーヒーを飲みながらニュースを聞きます。',
      furigana: '毎朝[まいあさ]、コーヒーを飲[の]みながらニュースを聞[き]きます。',
      translation: 'Every morning, I listen to the news while drinking coffee.',
      tokens: [
        { surface: '毎朝', reading: 'まいあさ', romaji: 'maiasa', lemma: '毎朝', pos: 'noun', isKanji: true, meaningHint: 'every morning' },
        { surface: '、' },
        { surface: 'コーヒー', reading: 'こーひー', romaji: 'koohii', lemma: 'コーヒー', pos: 'noun', meaningHint: 'coffee' },
        { surface: 'を', reading: 'を', romaji: 'o', lemma: 'を', pos: 'particle', meaningHint: 'object marker' },
        { surface: '飲み', reading: 'のみ', romaji: 'nomi', lemma: '飲む', pos: 'verb', isKanji: true, meaningHint: 'drink' },
        { surface: 'ながら', reading: 'ながら', romaji: 'nagara', lemma: 'ながら', pos: 'particle', meaningHint: 'while doing' },
        { surface: 'ニュース', reading: 'にゅーす', romaji: 'nyuusu', lemma: 'ニュース', pos: 'noun', meaningHint: 'news' },
        { surface: 'を', reading: 'を', romaji: 'o', lemma: 'を', pos: 'particle', meaningHint: 'object marker' },
        { surface: '聞きます', reading: 'ききます', romaji: 'kikimasu', lemma: '聞く', pos: 'verb', isKanji: true, meaningHint: 'listen' },
        { surface: '。' },
      ],
    },
    {
      id: 'demo-ja-2',
      index: 1,
      startTime: 5,
      endTime: 10,
      text: '日本語の発音はリズムと抑揚がとても大切です。',
      furigana: '日本語[にほんご]の発音[はつおん]はリズムと抑揚[よくよう]がとても大切[たいせつ]です。',
      translation: 'Rhythm and intonation are very important for Japanese pronunciation.',
      tokens: [
        { surface: '日本語', reading: 'にほんご', romaji: 'nihongo', lemma: '日本語', pos: 'noun', isKanji: true, meaningHint: 'Japanese language' },
        { surface: 'の', reading: 'の', romaji: 'no', lemma: 'の', pos: 'particle', meaningHint: 'of' },
        { surface: '発音', reading: 'はつおん', romaji: 'hatsuon', lemma: '発音', pos: 'noun', isKanji: true, meaningHint: 'pronunciation' },
        { surface: 'は', reading: 'は', romaji: 'wa', lemma: 'は', pos: 'particle', meaningHint: 'topic marker' },
        { surface: 'リズム', reading: 'りずむ', romaji: 'rizumu', lemma: 'リズム', pos: 'noun', meaningHint: 'rhythm' },
        { surface: 'と', reading: 'と', romaji: 'to', lemma: 'と', pos: 'particle', meaningHint: 'and' },
        { surface: '抑揚', reading: 'よくよう', romaji: 'yokuyou', lemma: '抑揚', pos: 'noun', isKanji: true, meaningHint: 'intonation' },
        { surface: 'が', reading: 'が', romaji: 'ga', lemma: 'が', pos: 'particle', meaningHint: 'subject marker' },
        { surface: 'とても', reading: 'とても', romaji: 'totemo', lemma: 'とても', pos: 'adverb', meaningHint: 'very' },
        { surface: '大切', reading: 'たいせつ', romaji: 'taisetsu', lemma: '大切', pos: 'na-adjective', isKanji: true, meaningHint: 'important' },
        { surface: 'です', reading: 'です', romaji: 'desu', lemma: 'です', pos: 'auxiliary', meaningHint: 'is' },
        { surface: '。' },
      ],
    },
    {
      id: 'demo-ja-3',
      index: 2,
      startTime: 10,
      endTime: 15,
      text: '声に出して練習すると、自然に話せるようになります。',
      furigana: '声[こえ]に出[だ]して練習[れんしゅう]すると、自然[しぜん]に話[はな]せるようになります。',
      translation: 'When you practice speaking aloud, you gradually become able to speak naturally.',
      tokens: [
        { surface: '声', reading: 'こえ', romaji: 'koe', lemma: '声', pos: 'noun', isKanji: true, meaningHint: 'voice' },
        { surface: 'に', reading: 'に', romaji: 'ni', lemma: 'に', pos: 'particle' },
        { surface: '出して', reading: 'だして', romaji: 'dashite', lemma: '出す', pos: 'verb', isKanji: true, meaningHint: 'put out' },
        { surface: '練習', reading: 'れんしゅう', romaji: 'renshuu', lemma: '練習', pos: 'noun', isKanji: true, meaningHint: 'practice' },
        { surface: 'すると', reading: 'すると', romaji: 'suruto', lemma: 'すると', pos: 'conjunction', meaningHint: 'when you do' },
        { surface: '、' },
        { surface: '自然', reading: 'しぜん', romaji: 'shizen', lemma: '自然', pos: 'na-adjective', isKanji: true, meaningHint: 'natural' },
        { surface: 'に', reading: 'に', romaji: 'ni', lemma: 'に', pos: 'particle' },
        { surface: '話せる', reading: 'はなせる', romaji: 'hanaseru', lemma: '話せる', pos: 'verb', isKanji: true, meaningHint: 'can speak' },
        { surface: 'ように', reading: 'ように', romaji: 'youni', lemma: 'ようだ', pos: 'auxiliary' },
        { surface: 'なります', reading: 'なります', romaji: 'narimasu', lemma: 'なる', pos: 'verb', meaningHint: 'become' },
        { surface: '。' },
      ],
    },
    {
      id: 'demo-ja-4',
      index: 3,
      startTime: 15,
      endTime: 20,
      text: '自分のペースで一歩ずつ続けていきましょう。',
      furigana: '自分[じぶん]のペースで一歩[いっぽ]ずつ続[つづ]けていきましょう。',
      translation: "Let's keep going step by step at your own pace.",
      tokens: [
        { surface: '自分', reading: 'じぶん', romaji: 'jibun', lemma: '自分', pos: 'noun', isKanji: true, meaningHint: 'oneself' },
        { surface: 'の', reading: 'の', romaji: 'no', lemma: 'の', pos: 'particle' },
        { surface: 'ペース', reading: 'ぺーす', romaji: 'peesu', lemma: 'ペース', pos: 'noun', meaningHint: 'pace' },
        { surface: 'で', reading: 'で', romaji: 'de', lemma: 'で', pos: 'particle' },
        { surface: '一歩', reading: 'いっぽ', romaji: 'ippo', lemma: '一歩', pos: 'noun', isKanji: true, meaningHint: 'one step' },
        { surface: 'ずつ', reading: 'ずつ', romaji: 'zutsu', lemma: 'ずつ', pos: 'particle', meaningHint: 'at a time' },
        { surface: '続けて', reading: 'つづけて', romaji: 'tsuzukete', lemma: '続ける', pos: 'verb', isKanji: true, meaningHint: 'continue' },
        { surface: 'いきましょう', reading: 'いきましょう', romaji: 'ikimashou', lemma: 'いく', pos: 'verb', meaningHint: "let's go" },
        { surface: '。' },
      ],
    },
  ],
};

export const DEMO_EN_MATERIAL: SavedMaterial = {
  videoId: DEMO_EN_VIDEO_ID,
  title: 'Built-In Demo: Confident English Shadowing (No Key Required)',
  channel: 'EchoLearning Demo Studio',
  language: 'en',
  level: 'Intermediate (B1–B2)',
  durationSec: 20,
  captionSource: 'curated_verified',
  captionNote:
    'Built-in offline English demo lesson with IPA hints, pre-cached dictionary cards, and local acoustic scoring.',
  source: 'built_in_demo',
  updatedAt: '2026-12-09T00:00:00.000Z',
  segments: [
    {
      id: 'demo-en-1',
      index: 0,
      startTime: 0,
      endTime: 5,
      text: 'Speaking clearly is mostly about steady rhythm and relaxed breathing.',
      translation: 'Clear speech depends on smooth pacing and calm breath support.',
      tokens: [
        { surface: 'Speaking', ipa: '/ˈspiːkɪŋ/', lemma: 'speak', pos: 'verb', meaningHint: 'talking aloud' },
        { surface: 'clearly', ipa: '/ˈklɪrli/', lemma: 'clearly', pos: 'adverb', meaningHint: 'distinctly' },
        { surface: 'is', ipa: '/ɪz/', lemma: 'be', pos: 'verb' },
        { surface: 'mostly', ipa: '/ˈmoʊstli/', lemma: 'mostly', pos: 'adverb', meaningHint: 'mainly' },
        { surface: 'about', ipa: '/əˈbaʊt/', lemma: 'about', pos: 'preposition' },
        { surface: 'steady', ipa: '/ˈstɛdi/', lemma: 'steady', pos: 'adjective', meaningHint: 'consistent' },
        { surface: 'rhythm', ipa: '/ˈrɪðəm/', lemma: 'rhythm', pos: 'noun', meaningHint: 'cadence' },
        { surface: 'and', ipa: '/ænd/', lemma: 'and', pos: 'conjunction' },
        { surface: 'relaxed', ipa: '/rɪˈlækst/', lemma: 'relaxed', pos: 'adjective', meaningHint: 'unhurried' },
        { surface: 'breathing.', ipa: '/ˈbriːðɪŋ/', lemma: 'breathing', pos: 'noun', meaningHint: 'airflow' },
      ],
    },
    {
      id: 'demo-en-2',
      index: 1,
      startTime: 5,
      endTime: 10,
      text: 'Focus on linking short phrases smoothly instead of rushing individual words.',
      translation: 'Group words into natural thought chunks.',
      tokens: [
        { surface: 'Focus', ipa: '/ˈfoʊkəs/', lemma: 'focus', pos: 'verb', meaningHint: 'concentrate' },
        { surface: 'on', ipa: '/ɑːn/', lemma: 'on', pos: 'preposition' },
        { surface: 'linking', ipa: '/ˈlɪŋkɪŋ/', lemma: 'link', pos: 'verb', meaningHint: 'connecting' },
        { surface: 'short', ipa: '/ʃɔːrt/', lemma: 'short', pos: 'adjective' },
        { surface: 'phrases', ipa: '/ˈfreɪzɪz/', lemma: 'phrase', pos: 'noun', meaningHint: 'word groups' },
        { surface: 'smoothly', ipa: '/ˈsmuːðli/', lemma: 'smoothly', pos: 'adverb', meaningHint: 'fluently' },
        { surface: 'instead', ipa: '/ɪnˈstɛd/', lemma: 'instead', pos: 'adverb' },
        { surface: 'of', ipa: '/ʌv/', lemma: 'of', pos: 'preposition' },
        { surface: 'rushing', ipa: '/ˈrʌʃɪŋ/', lemma: 'rush', pos: 'verb', meaningHint: 'hurrying' },
        { surface: 'individual', ipa: '/ˌɪndɪˈvɪdʒuəl/', lemma: 'individual', pos: 'adjective', meaningHint: 'separate' },
        { surface: 'words.', ipa: '/wɜːrdz/', lemma: 'word', pos: 'noun' },
      ],
    },
    {
      id: 'demo-en-3',
      index: 2,
      startTime: 10,
      endTime: 15,
      text: 'Even five minutes of daily shadowing builds real muscle memory.',
      translation: 'Short consistent practice trains articulation.',
      tokens: [
        { surface: 'Even', ipa: '/ˈiːvən/', lemma: 'even', pos: 'adverb' },
        { surface: 'five', ipa: '/faɪv/', lemma: 'five', pos: 'number' },
        { surface: 'minutes', ipa: '/ˈmɪnɪts/', lemma: 'minute', pos: 'noun' },
        { surface: 'of', ipa: '/ʌv/', lemma: 'of', pos: 'preposition' },
        { surface: 'daily', ipa: '/ˈdeɪli/', lemma: 'daily', pos: 'adjective', meaningHint: 'every day' },
        { surface: 'shadowing', ipa: '/ˈʃædoʊɪŋ/', lemma: 'shadow', pos: 'noun', meaningHint: 'echo practice' },
        { surface: 'builds', ipa: '/bɪldz/', lemma: 'build', pos: 'verb', meaningHint: 'develops' },
        { surface: 'real', ipa: '/riːl/', lemma: 'real', pos: 'adjective' },
        { surface: 'muscle', ipa: '/ˈmʌsəl/', lemma: 'muscle', pos: 'noun' },
        { surface: 'memory.', ipa: '/ˈmɛməri/', lemma: 'memory', pos: 'noun' },
      ],
    },
    {
      id: 'demo-en-4',
      index: 3,
      startTime: 15,
      endTime: 20,
      text: 'Click any word to inspect its pronunciation or record a quick practice take.',
      translation: 'Try interactive dictionary lookup and local acoustic scoring.',
      tokens: [
        { surface: 'Click', ipa: '/klɪk/', lemma: 'click', pos: 'verb' },
        { surface: 'any', ipa: '/ˈɛni/', lemma: 'any', pos: 'determiner' },
        { surface: 'word', ipa: '/wɜːrd/', lemma: 'word', pos: 'noun' },
        { surface: 'to', ipa: '/tuː/', lemma: 'to', pos: 'particle' },
        { surface: 'inspect', ipa: '/ɪnˈspɛkt/', lemma: 'inspect', pos: 'verb', meaningHint: 'examine closely' },
        { surface: 'its', ipa: '/ɪts/', lemma: 'it', pos: 'pronoun' },
        { surface: 'pronunciation', ipa: '/prəˌnʌnsiˈeɪʃən/', lemma: 'pronunciation', pos: 'noun' },
        { surface: 'or', ipa: '/ɔːr/', lemma: 'or', pos: 'conjunction' },
        { surface: 'record', ipa: '/rɪˈkɔːrd/', lemma: 'record', pos: 'verb' },
        { surface: 'a', ipa: '/ə/', lemma: 'a', pos: 'article' },
        { surface: 'quick', ipa: '/kwɪk/', lemma: 'quick', pos: 'adjective' },
        { surface: 'practice', ipa: '/ˈpræktɪs/', lemma: 'practice', pos: 'noun' },
        { surface: 'take.', ipa: '/teɪk/', lemma: 'take', pos: 'noun' },
      ],
    },
  ],
};

const DEMO_DICT_MAP: Record<string, Omit<DictionaryLookupResult, 'uiLocale'>> = {
  'ja:毎朝': {
    word: '毎朝',
    lemma: '毎朝',
    language: 'ja',
    reading: 'まいあさ',
    romaji: 'maiasa',
    pitchAccent: 'Atamadaka [1] / Heiban [0]',
    partOfSpeech: 'Noun / Adverbial',
    contextualMeaning: 'Every morning (recurring daily routine).',
    dictionaryDefinitions: ['every morning', 'each morning'],
    usageExample: '毎朝、コーヒーを飲みながらニュースを聞きます。',
    usageExampleTranslation: 'Every morning, I listen to the news while drinking coffee.',
    pronunciationTip: 'Keep all four moras (ma-i-a-sa) crisp and even without dropping the "i".',
    source: 'built_in_demo',
  },
  'ja:発音': {
    word: '発音',
    lemma: '発音',
    language: 'ja',
    reading: 'はつおん',
    romaji: 'hatsuon',
    pitchAccent: 'Heiban [0] (平板型)',
    partOfSpeech: 'Noun / Suru-verb',
    contextualMeaning: 'Pronunciation; articulation of speech sounds.',
    dictionaryDefinitions: ['pronunciation', 'enunciation', 'articulation'],
    usageExample: '日本語の発音はリズムと抑揚がとても大切です。',
    usageExampleTranslation: 'Rhythm and intonation are very important for Japanese pronunciation.',
    pronunciationTip: 'Hold the final mora "ん" (n) for one full beat so "ha-tsu-o-n" has 4 clear moras.',
    source: 'built_in_demo',
  },
  'ja:抑揚': {
    word: '抑揚',
    lemma: '抑揚',
    language: 'ja',
    reading: 'よくよう',
    romaji: 'yokuyou',
    pitchAccent: 'Heiban [0] (平板型)',
    partOfSpeech: 'Noun',
    contextualMeaning: 'Intonation, pitch modulation, rise and fall in voice.',
    dictionaryDefinitions: ['intonation', 'inflection', 'modulation'],
    usageExample: '日本語の発音はリズムと抑揚がとても大切です。',
    usageExampleTranslation: 'Rhythm and intonation are very important for Japanese pronunciation.',
    pronunciationTip: 'Lengthen the final "よう" cleanly as a long vowel (yo-ku-yoo).',
    source: 'built_in_demo',
  },
  'ja:練習': {
    word: '練習',
    lemma: '練習',
    language: 'ja',
    reading: 'れんしゅう',
    romaji: 'renshuu',
    pitchAccent: 'Heiban [0] (平板型)',
    partOfSpeech: 'Noun / Suru-verb',
    contextualMeaning: 'Practice, training, rehearsal.',
    dictionaryDefinitions: ['practice', 'training', 'drill'],
    usageExample: '声に出して練習すると、自然に話せるようになります。',
    usageExampleTranslation: 'When you practice speaking aloud, you gradually speak naturally.',
    pronunciationTip: 'Give the long vowel "しゅう" (shuu) a full two-mora duration.',
    source: 'built_in_demo',
  },
  'en:rhythm': {
    word: 'rhythm',
    lemma: 'rhythm',
    language: 'en',
    reading: 'RIH-thum',
    ipa: '/ˈrɪðəm/',
    pitchAccent: 'Primary stress on first syllable (RHY-thm)',
    partOfSpeech: 'Noun',
    contextualMeaning: 'A regular, natural flow and timing of stressed and unstressed syllables.',
    dictionaryDefinitions: ['a strong, regular repeated pattern of sound or movement', 'speech cadence'],
    usageExample: 'Speaking clearly is mostly about steady rhythm and relaxed breathing.',
    usageExampleTranslation: 'Speaking clearly relies on steady cadence and calm breathing.',
    pronunciationTip: 'Voice the "th" (/ð/) gently with your tongue tip behind your upper teeth, followed by a quick schwa.',
    source: 'built_in_demo',
  },
  'en:shadowing': {
    word: 'shadowing',
    lemma: 'shadow',
    language: 'en',
    reading: 'SHA-doh-ing',
    ipa: '/ˈʃædoʊɪŋ/',
    pitchAccent: 'Primary stress on first syllable (SHA-dow-ing)',
    partOfSpeech: 'Noun / Gerund',
    contextualMeaning: 'Language practice technique where you echo a speaker immediately after hearing them.',
    dictionaryDefinitions: ['repeating spoken audio immediately as a pronunciation drill'],
    usageExample: 'Even five minutes of daily shadowing builds real muscle memory.',
    usageExampleTranslation: 'Short daily echo practice trains speech articulation.',
    pronunciationTip: 'Keep the "sh" (/ʃ/) soft and round your lips lightly on the middle "ow" (/oʊ/) glide.',
    source: 'built_in_demo',
  },
  'en:pronunciation': {
    word: 'pronunciation',
    lemma: 'pronunciation',
    language: 'en',
    reading: 'pruh-NUN-see-AY-shun',
    ipa: '/prəˌnʌnsiˈeɪʃən/',
    pitchAccent: 'Secondary stress on NUN, primary stress on AY',
    partOfSpeech: 'Noun',
    contextualMeaning: 'The way in which a word or language is spoken aloud.',
    dictionaryDefinitions: ['the way in which a word is pronounced', 'articulation'],
    usageExample: 'Click any word to inspect its pronunciation or record a quick practice take.',
    usageExampleTranslation: 'Tap words to inspect sounds and practice aloud.',
    pronunciationTip: 'Note the middle syllable is "NUN" (/nʌn/), not "NOUN" like the verb pronounce.',
    source: 'built_in_demo',
  },
};

export function lookupDemoDictionaryEntry(
  word: string,
  language: LanguageCode,
  uiLocale: UiLocale = 'en',
  sentence = ''
): DictionaryLookupResult | null {
  const cleaned = word.replace(/[.,!?;:"'()「」『』、。！？—-]+/g, '').trim();
  const key = `${language}:${language === 'en' ? cleaned.toLowerCase() : cleaned}`;
  const exact = DEMO_DICT_MAP[key];
  if (exact) {
    return { ...exact, uiLocale };
  }

  // Fallback for any clicked token inside one of the built-in demo lessons
  const allSegs = [...DEMO_JA_MATERIAL.segments, ...DEMO_EN_MATERIAL.segments];
  for (const seg of allSegs) {
    const matchedToken = seg.tokens?.find(
      (t) =>
        t.surface.replace(/[.,!?;:"'()「」『』、。！？—-]+/g, '').toLowerCase() ===
        cleaned.toLowerCase()
    );
    if (matchedToken) {
      return {
        word: cleaned,
        lemma: matchedToken.lemma || cleaned,
        language,
        uiLocale,
        reading: matchedToken.reading || matchedToken.ipa || cleaned,
        romaji: matchedToken.romaji,
        ipa: matchedToken.ipa,
        partOfSpeech: matchedToken.pos || 'word',
        contextualMeaning:
          matchedToken.meaningHint ||
          `Built-in demo token from "${seg.text}"`,
        dictionaryDefinitions: matchedToken.meaningHint ? [matchedToken.meaningHint] : [cleaned],
        usageExample: sentence || seg.text,
        usageExampleTranslation: seg.translation || '',
        pronunciationTip:
          language === 'ja'
            ? `Read evenly by mora: ${matchedToken.reading || cleaned}.`
            : `Articulate clearly with steady pacing${matchedToken.ipa ? ` (${matchedToken.ipa})` : ''}.`,
        source: 'built_in_demo',
      };
    }
  }
  return null;
}

export async function seedDemoLessonsIfEmpty(): Promise<SavedMaterial> {
  const existingJa = await getExtMaterialById(DEMO_JA_VIDEO_ID);
  if (!existingJa) {
    await upsertExtMaterial(DEMO_JA_MATERIAL);
  }
  const existingEn = await getExtMaterialById(DEMO_EN_VIDEO_ID);
  if (!existingEn) {
    await upsertExtMaterial(DEMO_EN_MATERIAL);
  }

  // Pre-seed demo dictionary cache entries for zero-key instant lookup
  for (const [k, entry] of Object.entries(DEMO_DICT_MAP)) {
    const [lang, word] = k.split(':') as [LanguageCode, string];
    await setExtCachedDictionary({
      cacheKey: `demo:${lang}:${word}`,
      language: lang,
      uiLocale: 'en',
      word,
      sentenceHash: 'demo',
      result: { ...entry, uiLocale: 'en' },
    }).catch(() => {});
  }

  return existingJa || DEMO_JA_MATERIAL;
}
