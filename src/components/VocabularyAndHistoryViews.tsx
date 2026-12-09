import React, { useState } from 'react';
import {
  Clock,
  Download,
  Loader2,
  Play,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  LanguageCode,
  SavedVocabularyItem,
  ShadowingAssessmentReport,
} from '../types';
import { formatTimestamp } from './YouTubePlayer';

interface VocabularyVaultViewProps {
  items: SavedVocabularyItem[];
  localeIndex?: number;
  onRemoveItem: (id: string) => void;
  onExportCsv: () => void;
  onJumpToVideoSegment: (videoId: string, timestampSec: number) => void;
}

const vocabLabels = {
  title: [
    'Personal Vocabulary Vault',
    'マイ単語帳',
    '個人詞彙庫',
    '个人词汇库',
  ],
  subtitle: [
    'Review contextual English and Japanese words saved from your shadowing transcripts, complete with Furigana, IPA, and source video timestamps.',
    'シャドーイング字幕から保存した英語・日本語の単語を、振り仮名・発音記号・動画タイムスタンプ付きで復習できます。',
    '複習從跟讀逐字稿中儲存的英文與日文單字，包含假名、IPA 音標與影片時間戳記。',
    '复习从跟读字幕中保存的英文与日文单词，包含假名、IPA 音标和视频时间戳。',
  ],
  searchPlaceholder: [
    'Search word, reading, meaning...',
    '単語・読み・意味を検索…',
    '搜尋單字、讀音、釋義…',
    '搜索单词、读音、释义…',
  ],
  all: ['All', 'すべて', '全部', '全部'],
  exportCsv: ['Export Anki CSV', 'Anki CSV 出力', '匯出 Anki CSV', '导出 Anki CSV'],
  emptyTitle: [
    'No saved vocabulary words match your filter yet.',
    '条件に一致する保存単語はまだありません。',
    '目前沒有符合條件的已儲存單字。',
    '暂无符合条件的已保存单词。',
  ],
  emptyDesc: [
    'In the Practice Studio, click any unfamiliar English or Japanese word in the transcript to view its contextual definition and save it to your Vault.',
    '練習スタジオで字幕内の気になる単語をクリックすると、文脈に沿った意味を確認して単語帳に保存できます。',
    '在練習室點擊逐字稿中的任何英文或日文單字，即可查看語境釋義並儲存至詞彙庫。',
    '在练习室点击字幕中的任何英文或日文单词，即可查看语境释义并保存到词汇库。',
  ],
};

export const VocabularyVaultView: React.FC<VocabularyVaultViewProps> = ({
  items,
  localeIndex = 0,
  onRemoveItem,
  onExportCsv,
  onJumpToVideoSegment,
}) => {
  const [filterLang, setFilterLang] = useState<'all' | LanguageCode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);

  const filtered = items.filter((item) => {
    const matchesLang = filterLang === 'all' || item.language === filterLang;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.word.toLowerCase().includes(q) ||
      item.reading.toLowerCase().includes(q) ||
      item.contextualMeaning.toLowerCase().includes(q) ||
      (item.romaji && item.romaji.toLowerCase().includes(q));
    return matchesLang && matchesQuery;
  });

  const handlePlayWord = async (item: SavedVocabularyItem) => {
    if (playingId) return;
    setPlayingId(item.id);
    try {
      const res = await fetch('/api/tts/pronounce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: item.word, language: item.language }),
      });
      const data = await res.json();
      if (res.ok && data.audioBase64) {
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audio.onended = () => setPlayingId(null);
        audio.onerror = () => setPlayingId(null);
        await audio.play();
      } else {
        setPlayingId(null);
      }
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const u = new SpeechSynthesisUtterance(item.word);
          u.lang = item.language === 'ja' ? 'ja-JP' : 'en-US';
          u.onend = () => setPlayingId(null);
          u.onerror = () => setPlayingId(null);
          window.speechSynthesis.speak(u);
          return;
        } catch {
          // Ignore
        }
      }
      setPlayingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="space-y-3">
        <div>
          <h1 className="echo-page-title text-[#f1f5f9]">
            {vocabLabels.title[localeIndex]}
          </h1>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-1 max-w-3xl">
            {vocabLabels.subtitle[localeIndex]}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="echo-choice" role="group" aria-label="Filter vocabulary by language">
            {(['all', 'en', 'ja'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                aria-pressed={filterLang === lang}
                onClick={() => setFilterLang(lang)}
                className="text-xs uppercase tracking-wide cursor-pointer"
              >
                {lang === 'all' ? vocabLabels.all[localeIndex] : lang === 'en' ? 'English' : 'Japanese'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <search className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#94a3b8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search saved vocabulary"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={vocabLabels.searchPlaceholder[localeIndex]}
                className="pl-9 pr-3 py-1.5 text-xs bg-[#090b12] text-[#f1f5f9] placeholder:text-[#94a3b8]/70 border border-[#2d3142] rounded-xl focus:border-[#00e5ff] min-w-[200px]"
              />
            </search>

            <button
              type="button"
              onClick={onExportCsv}
              disabled={items.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#00e5ff] hover:bg-[#38ecff] text-[#090b12] text-xs font-semibold rounded-full transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 shadow-[0_0_16px_rgba(0,229,255,0.2)]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {vocabLabels.exportCsv[localeIndex]} ({items.length})
              </span>
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#11131c] border border-[#2d3142] rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#f1f5f9]">
            {vocabLabels.emptyTitle[localeIndex]}
          </p>
          <p className="text-xs text-[#94a3b8] max-w-md mx-auto">
            {vocabLabels.emptyDesc[localeIndex]}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="bg-[#11131c] border border-[#2d3142] hover:border-[#00e5ff]/50 rounded-2xl p-4 flex flex-col justify-between gap-3 min-w-0 transition-colors"
            >
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs text-[#94a3b8] font-medium break-words">
                    {item.language === 'ja' ? 'Japanese · 日本語' : 'English'} · {item.partOfSpeech}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePlayWord(item)}
                      disabled={playingId === item.id}
                      aria-label={`Listen to ${item.word}`}
                      title="Listen to pronunciation"
                      className="inline-flex items-center justify-center p-1.5 text-[#00e5ff] hover:bg-[#232634] rounded-full transition-colors cursor-pointer"
                    >
                      {playingId === item.id ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#00e5ff]" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Remove ${item.word} from Vault`}
                      title="Remove from Vault"
                      className="inline-flex items-center justify-center p-1.5 text-[#94a3b8] hover:text-[#fb7185] hover:bg-[#2d121b] rounded-full transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Inset word & phonetic surface */}
                <div className="bg-[#191b25] border border-[#2d3142] rounded-xl px-3 py-2.5 min-w-0">
                  <h3 className="text-base font-bold text-[#f1f5f9] flex flex-wrap items-baseline gap-2 break-words">
                    <span>{item.word}</span>
                    {item.reading && (
                      <span className="text-xs font-normal text-[#00e5ff]">
                        【{item.reading}】
                      </span>
                    )}
                    {item.ipa && (
                      <span className="text-xs font-mono-tabular text-[#94a3b8]">
                        {item.ipa}
                      </span>
                    )}
                  </h3>
                </div>

                {/* Inset contextual meaning box */}
                <p className="text-xs sm:text-sm text-[#f1f5f9] leading-relaxed bg-[#090b12] px-3 py-2.5 rounded-xl border border-[#2d3142] break-words">
                  {item.contextualMeaning}
                </p>

                <div className="text-xs text-[#94a3b8] break-words">
                  <span className="font-medium text-[#e2e8f0] block mb-0.5">Example:</span>
                  <span>"{item.sourceSentence}"</span>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[#1e2230] flex flex-wrap items-center justify-between gap-2 text-xs text-[#94a3b8]">
                <span className="truncate max-w-[220px]" title={item.videoTitle}>
                  {item.videoTitle}
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToVideoSegment(item.videoId, item.timestampSec)}
                  className="text-[#00e5ff] hover:text-[#38ecff] font-mono-tabular font-medium flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Play className="w-3 h-3" />
                  <span>Jump to {formatTimestamp(item.timestampSec)}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

interface SessionHistoryViewProps {
  reports: ShadowingAssessmentReport[];
  localeIndex?: number;
  onDeleteReport: (id: string) => void;
  onSelectReportForReview: (report: ShadowingAssessmentReport) => void;
}

const historyLabels = {
  title: [
    'Personal Shadowing History & Progress',
    'シャドーイング履歴・進捗',
    '個人跟讀歷史與進度',
    '个人跟读历史与进度',
  ],
  subtitle: [
    'Track your Content Accuracy, Pronunciation, Fluency, and Prosody scores across English and Japanese sessions.',
    '英語・日本語セッションの内容正確度・発音・流暢さ・韻律スコアの推移を確認できます。',
    '追蹤英語與日語跟讀練習的內容準確度、發音、流暢度與韻律分數。',
    '跟踪英语与日语跟读练习的内容准确度、发音、流畅度与韵律分数。',
  ],
  emptyTitle: [
    'No shadowing sessions match this view.',
    '該当する練習履歴はまだありません。',
    '目前沒有符合此篩選的跟讀紀錄。',
    '暂无符合此筛选的跟读记录。',
  ],
  emptyDesc: [
    'Complete a Listen-Then-Repeat or Simultaneous shadowing recording in the Practice Studio to generate your first AI diagnostic report.',
    '練習スタジオでシャドーイング録音と評価を完了すると、ここに診断レポートが保存されます。',
    '在練習室完成任一次跟讀錄音與評估，即可在此檢視 AI 診斷報告。',
    '在练习室完成任意一次跟读录音与评估，即可在此查看 AI 诊断报告。',
  ],
  openAndRetry: [
    'Open Report and Try Again',
    'レポートを開いて再挑戦',
    '開啟報告並再試一次',
    '打开报告并再试一次',
  ],
};

export const SessionHistoryView: React.FC<SessionHistoryViewProps> = ({
  reports,
  localeIndex = 0,
  onDeleteReport,
  onSelectReportForReview,
}) => {
  const [filter, setFilter] = useState<'all' | LanguageCode>('all');
  const nonDemoReports = reports.filter((r) => !r.isDemo);
  const visibleReports = nonDemoReports.filter(
    (report) => filter === 'all' || report.language === filter
  );
  const avgScore =
    nonDemoReports.length > 0
      ? Math.round(
          nonDemoReports.reduce((acc, r) => acc + r.overallScore, 0) /
            nonDemoReports.length
        )
      : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="echo-page-title text-[#f1f5f9]">
            {historyLabels.title[localeIndex]}
          </h1>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-1 max-w-2xl">
            {historyLabels.subtitle[localeIndex]}
          </p>
        </div>

        {nonDemoReports.length > 0 && (
          <div className="flex items-center gap-6 text-xs">
            <div>
              <span className="text-[#94a3b8] block">Sessions</span>
              <span className="text-lg font-bold font-mono-tabular text-[#f1f5f9]">
                {nonDemoReports.length}
              </span>
            </div>
            <div>
              <span className="text-[#94a3b8] block">Avg Score</span>
              <span className="text-lg font-bold font-mono-tabular text-[#00e5ff]">
                {avgScore}/100
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="echo-choice" role="group" aria-label="Filter history by language">
        {(['all', 'en', 'ja'] as const).map((language) => (
          <button
            key={language}
            type="button"
            aria-pressed={filter === language}
            onClick={() => setFilter(language)}
            className="text-xs uppercase tracking-wide cursor-pointer"
          >
            {language === 'all' ? vocabLabels.all[localeIndex] : language === 'en' ? 'English' : 'Japanese'}
          </button>
        ))}
      </div>

      {visibleReports.length === 0 ? (
        <div className="bg-[#11131c] border border-[#2d3142] rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#f1f5f9]">
            {historyLabels.emptyTitle[localeIndex]}
          </p>
          <p className="text-xs text-[#94a3b8] max-w-md mx-auto">
            {historyLabels.emptyDesc[localeIndex]}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleReports.map((rep) => (
            <article
              key={rep.id}
              className="bg-[#11131c] border border-[#2d3142] hover:border-[#00e5ff]/50 rounded-2xl p-4 sm:p-5 space-y-3 min-w-0 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8]">
                    <Clock className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                    <span>{new Date(rep.createdAt).toLocaleString()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rep.language === 'ja' ? 'Japanese (日本語)' : 'English'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {rep.mode === 'listen_repeat' ? 'Listen-Then-Repeat' : 'Simultaneous'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#f1f5f9] break-words">
                    {rep.videoTitle}
                  </h3>
                  {rep.channel && (
                    <p className="text-xs text-[#94a3b8]">{rep.channel}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteReport(rep.id)}
                  aria-label={`Delete report for ${rep.videoTitle}`}
                  title="Delete session report"
                  className="inline-flex items-center justify-center p-1.5 text-[#94a3b8] hover:text-[#fb7185] hover:bg-[#2d121b] rounded-full transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
                  <div>
                    <span className="text-[#94a3b8] block text-[11px]">Overall</span>
                    <span
                      className={`font-bold text-lg ${
                        rep.overallScore >= 88
                          ? 'text-[#a3e635]'
                          : rep.overallScore >= 72
                          ? 'text-[#00e5ff]'
                          : 'text-[#fbbf24]'
                      }`}
                    >
                      {Math.round(rep.overallScore)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[11px]">Content</span>
                    <span className="text-[#f1f5f9] text-sm font-semibold">
                      {Math.round(rep.dimensions.contentAccuracy)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[11px]">Pronunc.</span>
                    <span className="text-[#f1f5f9] text-sm font-semibold">
                      {Math.round(rep.dimensions.pronunciation)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[11px]">Fluency</span>
                    <span className="text-[#f1f5f9] text-sm font-semibold">
                      {Math.round(rep.dimensions.fluency)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[#94a3b8] block text-[11px]">Prosody</span>
                    <span className="text-[#f1f5f9] text-sm font-semibold">
                      {Math.round(rep.dimensions.prosody)}%
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectReportForReview(rep)}
                  className="px-4 py-2 text-xs font-semibold bg-[#00e5ff] hover:bg-[#38ecff] text-[#090b12] rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_14px_rgba(0,229,255,0.2)]"
                >
                  {historyLabels.openAndRetry[localeIndex]}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
