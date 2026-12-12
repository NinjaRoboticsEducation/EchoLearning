import React from 'react';
import { ExternalLink, Sparkles, Youtube } from 'lucide-react';
import type { YouTubeTabInfo } from '../background/messages';
import { getTranslations } from '../i18n/translations';
import { DEMO_EN_VIDEO_ID, DEMO_JA_VIDEO_ID } from '../services/demoLesson';
import type { SavedMaterial, UiLocale } from '../types';

interface ActiveVideoBannerProps {
  activeTab: YouTubeTabInfo | null;
  currentVideoId?: string | null;
  savedMaterials: SavedMaterial[];
  isGenerating?: boolean;
  locale?: UiLocale;
  onGenerateForActiveVideo: (videoId: string, url: string) => void;
  onSwitchToMaterial: (material: SavedMaterial) => void;
  onOpenCurrentInYouTube?: (videoId: string) => void;
}

export const ActiveVideoBanner: React.FC<ActiveVideoBannerProps> = ({
  activeTab,
  currentVideoId,
  savedMaterials,
  isGenerating = false,
  locale = 'en',
  onGenerateForActiveVideo,
  onSwitchToMaterial,
  onOpenCurrentInYouTube,
}) => {
  const t = getTranslations(locale);
  const activeVideoId = activeTab?.videoId || null;
  const matchedMaterial = activeVideoId
    ? savedMaterials.find((m) => m.videoId === activeVideoId) || null
    : null;
  const isCurrentDemo =
    currentVideoId === DEMO_JA_VIDEO_ID || currentVideoId === DEMO_EN_VIDEO_ID;

  // Case 1: Active YouTube tab has a video different from what is currently open (or none open)
  if (activeVideoId && activeVideoId !== currentVideoId) {
    const cleanTitle =
      activeTab?.title?.replace(/\s*-\s*YouTube$/i, '') ||
      t.activeBanner.fallbackVideoTitle(activeVideoId);

    return (
      <div className="bg-[#191b25] border border-[#00e5ff]/45 rounded-2xl p-3.5 flex flex-col gap-2.5 min-w-0 max-w-full overflow-hidden stitch-glow-cyan">
        <div className="flex items-start gap-2.5 min-w-0 max-w-full">
          <div className="w-8 h-8 rounded-xl bg-[#00e5ff]/15 border border-[#00e5ff]/40 flex items-center justify-center shrink-0">
            <Youtube className="w-4 h-4 text-[#00e5ff]" />
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#00e5ff] truncate">
              {t.activeBanner.detectedTitle}
            </div>
            <div
              className="text-xs font-semibold text-[#e1e1ef] line-clamp-2 break-words [overflow-wrap:anywhere] mt-0.5"
              title={cleanTitle}
            >
              {cleanTitle}
            </div>
          </div>
        </div>

        {matchedMaterial ? (
          <button
            type="button"
            onClick={() => onSwitchToMaterial(matchedMaterial)}
            className="echo-primary text-xs py-2 px-3.5 flex items-center justify-center gap-1.5 cursor-pointer min-w-0 max-w-full"
          >
            <Youtube className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.activeBanner.switchToActive}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onGenerateForActiveVideo(activeVideoId, activeTab!.url)}
            className="echo-primary text-xs py-2 px-3.5 flex items-center justify-center gap-1.5 cursor-pointer min-w-0 max-w-full"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.activeBanner.generateTranscript}</span>
          </button>
        )}
      </div>
    );
  }

  // Case 2: Studying a saved YouTube lesson while active tab is not that YouTube video
  if (currentVideoId && !isCurrentDemo && activeVideoId !== currentVideoId && onOpenCurrentInYouTube) {
    return (
      <div className="bg-[#191b25] border border-[#3b494c] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0 max-w-full overflow-hidden">
        <span className="text-xs text-[#bac9cc] truncate min-w-0 flex-1">
          {t.activeBanner.syncPrompt}
        </span>
        <button
          type="button"
          onClick={() => onOpenCurrentInYouTube(currentVideoId)}
          className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#00e5ff]/40 flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <ExternalLink className="w-3 h-3" />
          <span>{t.activeBanner.openInYouTube}</span>
        </button>
      </div>
    );
  }

  return null;
};
