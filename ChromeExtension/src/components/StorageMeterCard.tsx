import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { StorageEstimateInfo } from '../platform/types';
import type { StudyData } from '../services/storage';
import type { UiLocale } from '../types';

interface StorageMeterCardProps {
  locale?: UiLocale;
  onLoadEstimate: () => Promise<StorageEstimateInfo>;
  onClearCaches: () => Promise<void>;
  onClearLocalModels?: () => Promise<void>;
  onGenerateBackup: () => void;
  onSelectBackupFile: (file: File) => Promise<void>;
  backupPreview: StudyData | null;
  onMergeBackup: () => Promise<void>;
  onCancelBackup: () => void;
  backupStatus?: string;
  backupError?: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const StorageMeterCard: React.FC<StorageMeterCardProps> = ({
  locale = 'en',
  onLoadEstimate,
  onClearCaches,
  onClearLocalModels,
  onGenerateBackup,
  onSelectBackupFile,
  backupPreview,
  onMergeBackup,
  onCancelBackup,
  backupStatus,
  backupError,
}) => {
  const t = getTranslations(locale);
  const [estimate, setEstimate] = useState<StorageEstimateInfo | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isClearingModels, setIsClearingModels] = useState(false);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refresh = async () => {
    setIsRefreshing(true);
    try {
      const info = await onLoadEstimate();
      setEstimate(info);
    } catch {
      // Ignore
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleClearCaches = async () => {
    setIsClearing(true);
    setCacheNotice(null);
    try {
      await onClearCaches();
      await refresh();
      setCacheNotice(t.storageCard.clearedNotice);
    } finally {
      setIsClearing(false);
    }
  };

  const handleClearLocalModels = async () => {
    if (!onClearLocalModels) return;
    setIsClearingModels(true);
    setCacheNotice(null);
    try {
      await onClearLocalModels();
      await refresh();
      setCacheNotice(t.storageCard.clearedLocalModelsNotice);
    } finally {
      setIsClearingModels(false);
    }
  };

  const pct =
    estimate && estimate.quotaBytes > 0
      ? Math.min(100, Math.max(1, (estimate.usageBytes / estimate.quotaBytes) * 100))
      : 0;

  return (
    <section className="echo-panel space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="mb-0 flex items-center gap-2 text-[#e1e1ef]">
          <HardDrive className="w-5 h-5 text-[#00e5ff] shrink-0" />
          <span>{t.storageCard.title}</span>
        </h2>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={isRefreshing}
          className="px-3 py-1 text-xs text-[#e1e1ef] bg-[#282933] border border-[#3b494c] hover:border-[#00e5ff]/60 rounded-full flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 text-[#00e5ff] ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{t.common.refresh}</span>
        </button>
      </div>

      {/* Live Storage Quota Meter */}
      <div className="p-3.5 bg-[#0c0e17] border border-[#3b494c] rounded-xl space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[#bac9cc] flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-[#00e5ff]" />
            <span>{t.storageCard.idbUsage}</span>
          </span>
          <span className="font-mono-tabular font-semibold text-[#c3f5ff]">
            {estimate
              ? `${formatBytes(estimate.usageBytes)} / ${formatBytes(estimate.quotaBytes)}`
              : t.storageCard.measuring}
          </span>
        </div>

        <div className="w-full h-2 bg-[#191b25] border border-[#3b494c]/70 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#00e5ff] to-[#c2ff77] rounded-full transition-all duration-300"
            style={{ width: `${estimate ? Math.max(2, pct) : 4}%` }}
          />
        </div>

        {estimate && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px] text-[#bac9cc] font-mono-tabular">
            <div>{t.storageCard.lessons} <strong className="text-[#e1e1ef]">{estimate.materialsCount}</strong></div>
            <div>{t.storageCard.vocab} <strong className="text-[#e1e1ef]">{estimate.vocabularyCount}</strong></div>
            <div>{t.storageCard.history} <strong className="text-[#e1e1ef]">{estimate.historyCount}</strong></div>
            <div>{t.storageCard.audioBlobs} <strong className="text-[#e1e1ef]">{estimate.audioCount}</strong></div>
            <div>{t.storageCard.cacheItems} <strong className="text-[#e1e1ef]">{estimate.cacheCount}</strong></div>
            <div>{t.storageCard.localModelsLabel} <strong className="text-[#c2ff77]">{formatBytes(estimate.localModelBytes ?? 0)}</strong></div>
          </div>
        )}

        <div className="pt-1 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isClearing}
            onClick={() => void handleClearCaches()}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#282933] hover:bg-[#373943] text-[#ffb1c4] border border-[#ffb1c4]/35 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isClearing ? t.storageCard.clearing : t.storageCard.clearCachesBtn}</span>
          </button>

          {onClearLocalModels && (
            <button
              type="button"
              data-testid="clear-local-models-btn"
              disabled={isClearingModels}
              onClick={() => void handleClearLocalModels()}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#00e5ff]/35 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#00e5ff]" />
              <span>{isClearingModels ? t.storageCard.clearingLocalModels : t.storageCard.clearLocalModelsBtn}</span>
            </button>
          )}
        </div>
        {cacheNotice && (
          <p className="text-[11px] text-[#c2ff77] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{cacheNotice}</span>
          </p>
        )}
      </div>

      {/* Schema v2 Backup / Restore */}
      <div className="space-y-2.5">
        <p className="text-xs text-[#bac9cc] leading-relaxed">
          {t.storageCard.backupDescPrefix}{' '}
          <code className="text-[#c3f5ff]">schemaVersion: 2</code>{' '}
          {t.storageCard.backupDescSuffix}
        </p>

        <input
          ref={fileInputRef}
          id="ext-backup-file"
          type="file"
          accept=".json,application/json"
          className="w-full px-3 py-2.5 text-xs bg-[#0c0e17] text-[#e1e1ef] border border-dashed border-[#3b494c] hover:border-[#00e5ff]/60 rounded-xl file:mr-3 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#282933] file:text-[#c3f5ff] hover:file:bg-[#00e5ff] hover:file:text-[#001f24] transition-colors cursor-pointer"
          onChange={async (event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (!file) return;
            await onSelectBackupFile(file);
          }}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGenerateBackup}
            className="echo-primary text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.settings.generateBackup}</span>
          </button>
          <label
            htmlFor="ext-backup-file"
            className="px-4 py-2 text-xs font-semibold bg-[#282933] text-[#e1e1ef] border border-[#3b494c] hover:border-[#00e5ff]/60 hover:bg-[#373943] rounded-full transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5 text-[#00e5ff]" />
            <span>{t.settings.restoreBackup}</span>
          </label>
        </div>

        {backupPreview && (
          <div className="p-3 bg-[#0c0e17] border border-[#00e5ff]/40 rounded-xl space-y-2 text-xs text-[#e1e1ef]">
            <p>
              {t.settings.backupReadyCount(
                backupPreview.vocabulary.length,
                backupPreview.materials.length,
                backupPreview.history.length
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onMergeBackup().then(() => refresh())}
                className="echo-primary cursor-pointer text-xs"
              >
                {t.settings.mergeBackup}
              </button>
              <button
                type="button"
                onClick={onCancelBackup}
                className="px-4 py-2 bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] rounded-full cursor-pointer"
              >
                {t.common.cancel}
              </button>
            </div>
          </div>
        )}
        {backupError && (
          <p className="echo-error" role="alert">
            {backupError}
          </p>
        )}
        {backupStatus && (
          <p role="status" className="text-xs font-medium text-[#c2ff77]">
            {backupStatus}
          </p>
        )}
      </div>
    </section>
  );
};
