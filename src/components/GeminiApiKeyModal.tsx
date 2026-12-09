import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { SystemStatus, UiLocale } from '../types';

interface GeminiApiKeyModalProps {
  open: boolean;
  locale: UiLocale;
  systemStatus: SystemStatus | null;
  activateOnSave?: boolean;
  onClose: () => void;
  onStatusUpdated: (nextStatus: SystemStatus) => void;
}

interface ModalCopy {
  title: string;
  subtitle: string;
  savedKeyBadge: string;
  sourceSaved: string;
  sourceEnv: string;
  useSavedBtn: string;
  activatingBtn: string;
  enterReplaceToggle: string;
  hideReplaceToggle: string;
  clearSavedBtn: string;
  clearingBtn: string;
  apiKeyLabel: string;
  apiKeyPlaceholder: string;
  showKeyLabel: string;
  hideKeyLabel: string;
  saveAndActivateBtn: string;
  saveOnlyBtn: string;
  savingBtn: string;
  cancelBtn: string;
  closeLabel: string;
  securityNote: string;
  envFallbackNote: string;
  emptyKeyError: string;
  remote403Error: string;
  modelsRoutingTitle: string;
}

const MODAL_COPY: Record<UiLocale, ModalCopy> = {
  en: {
    title: 'Gemini Cloud API Key',
    subtitle:
      'Switch to Google Gemini Cloud models for YouTube analysis, Live ASR, two-phase audio coaching, dictionary, and TTS.',
    savedKeyBadge: 'Saved API Key Ready',
    sourceSaved: 'Stored locally (0600)',
    sourceEnv: 'Loaded from environment (.env)',
    useSavedBtn: 'Use Saved API Key',
    activatingBtn: 'Activating Gemini Cloud...',
    enterReplaceToggle: 'Enter / Replace API Key',
    hideReplaceToggle: 'Hide Key Input',
    clearSavedBtn: 'Clear Saved Key',
    clearingBtn: 'Clearing...',
    apiKeyLabel: 'Gemini API Key',
    apiKeyPlaceholder: 'AIza...',
    showKeyLabel: 'Show API key',
    hideKeyLabel: 'Hide API key',
    saveAndActivateBtn: 'Save & Activate Gemini Cloud',
    saveOnlyBtn: 'Save API Key',
    savingBtn: 'Saving...',
    cancelBtn: 'Cancel',
    closeLabel: 'Close Gemini API key modal',
    securityNote:
      'Stored strictly on this host machine (data/.gemini_api_key, chmod 0600, excluded from git & backups). Only localhost can write or clear keys.',
    envFallbackNote:
      'Currently using a key from your environment (.env). Saving a key here overrides it until cleared.',
    emptyKeyError: 'Please enter a valid Gemini API key before saving.',
    remote403Error:
      'For security, API keys can only be saved or cleared from the host computer (localhost). You can still click "Use Saved API Key" remotely if a key is already configured on the host.',
    modelsRoutingTitle: 'Active Gemini Cloud Routing',
  },
  ja: {
    title: 'Gemini Cloud API キー',
    subtitle:
      'YouTube 動画解析、リアルタイム音声認識、2段階発音コーチング、文脈辞書、音声合成を Gemini Cloud モデルで実行します。',
    savedKeyBadge: '保存済み API キーが利用可能',
    sourceSaved: 'ローカル安全保存 (0600)',
    sourceEnv: '環境変数 (.env) から読み込み',
    useSavedBtn: '保存済み API キーを使う',
    activatingBtn: 'Gemini Cloud を有効化中...',
    enterReplaceToggle: 'API キーを入力 / 更新',
    hideReplaceToggle: '入力欄を閉じる',
    clearSavedBtn: '保存済みキーを削除',
    clearingBtn: '削除中...',
    apiKeyLabel: 'Gemini API キー',
    apiKeyPlaceholder: 'AIza...',
    showKeyLabel: 'API キーを表示',
    hideKeyLabel: 'API キーを隠す',
    saveAndActivateBtn: '保存して Gemini Cloud を有効化',
    saveOnlyBtn: 'API キーを保存',
    savingBtn: '保存中...',
    cancelBtn: 'キャンセル',
    closeLabel: 'Gemini API キー設定を閉じる',
    securityNote:
      'キーはホスト端末のみに保存されます（data/.gemini_api_key, chmod 0600, Git・バックアップ除外）。登録・削除は localhost のみ許可されます。',
    envFallbackNote:
      '現在は環境変数 (.env) のキーを使用しています。ここで新しいキーを保存すると上書きされます。',
    emptyKeyError: '有効な Gemini API キーを入力してください。',
    remote403Error:
      'セキュリティ保護のため、API キーの保存・削除はホスト端末 (localhost) からのみ実行できます。ホスト側に保存済みのキーがある場合は「保存済み API キーを使う」をご利用ください。',
    modelsRoutingTitle: 'Gemini Cloud モデル構成',
  },
  'zh-Hant': {
    title: 'Gemini Cloud API 金鑰',
    subtitle:
      '切換至 Google Gemini 雲端模型，執行 YouTube 影片解析、即時語音辨識、兩階段發音指導、語境詞典與示範發音。',
    savedKeyBadge: '已儲存可用的 API 金鑰',
    sourceSaved: '本機安全儲存 (0600)',
    sourceEnv: '由環境變數 (.env) 載入',
    useSavedBtn: '使用已儲存的 API 金鑰',
    activatingBtn: '正在啟用 Gemini Cloud...',
    enterReplaceToggle: '輸入 / 更換 API 金鑰',
    hideReplaceToggle: '隱藏金鑰輸入框',
    clearSavedBtn: '清除已儲存金鑰',
    clearingBtn: '清除中...',
    apiKeyLabel: 'Gemini API 金鑰',
    apiKeyPlaceholder: 'AIza...',
    showKeyLabel: '顯示 API 金鑰',
    hideKeyLabel: '隱藏 API 金鑰',
    saveAndActivateBtn: '儲存並啟用 Gemini Cloud',
    saveOnlyBtn: '儲存 API 金鑰',
    savingBtn: '儲存中...',
    cancelBtn: '取消',
    closeLabel: '關閉 Gemini API 金鑰視窗',
    securityNote:
      '金鑰僅儲存於主機端（data/.gemini_api_key，權限 0600，不進 Git 與備份）。僅限 localhost 本機可寫入或清除金鑰。',
    envFallbackNote:
      '目前使用的是環境變數 (.env) 中的金鑰；在此儲存新金鑰將會優先覆寫，直到清除為止。',
    emptyKeyError: '請輸入有效的 Gemini API 金鑰。',
    remote403Error:
      '基於安全考量，僅限從主機本機（localhost）新增或清除 API 金鑰。若主機已設定金鑰，遠端仍可直接點擊「使用已儲存的 API 金鑰」。',
    modelsRoutingTitle: 'Gemini Cloud 模型路由',
  },
  'zh-Hans': {
    title: 'Gemini Cloud API 密钥',
    subtitle:
      '切换至 Google Gemini 云端模型，用于 YouTube 视频解析、实时语音识别、两阶段发音指导、语境词典与示范发音。',
    savedKeyBadge: '已保存可用的 API 密钥',
    sourceSaved: '本机安全保存 (0600)',
    sourceEnv: '从环境变量 (.env) 加载',
    useSavedBtn: '使用已保存的 API 密钥',
    activatingBtn: '正在启用 Gemini Cloud...',
    enterReplaceToggle: '输入 / 更换 API 密钥',
    hideReplaceToggle: '隐藏密钥输入框',
    clearSavedBtn: '清除已保存密钥',
    clearingBtn: '清除中...',
    apiKeyLabel: 'Gemini API 密钥',
    apiKeyPlaceholder: 'AIza...',
    showKeyLabel: '显示 API 密钥',
    hideKeyLabel: '隐藏 API 密钥',
    saveAndActivateBtn: '保存并启用 Gemini Cloud',
    saveOnlyBtn: '保存 API 密钥',
    savingBtn: '保存中...',
    cancelBtn: '取消',
    closeLabel: '关闭 Gemini API 密钥窗口',
    securityNote:
      '密钥仅保存在主机端（data/.gemini_api_key，权限 0600，不进 Git 与备份）。仅限 localhost 本机写入或清除密钥。',
    envFallbackNote:
      '当前使用的是环境变量 (.env) 中的密钥；在此保存新密钥将优先覆盖，直至清除为止。',
    emptyKeyError: '请输入有效的 Gemini API 密钥。',
    remote403Error:
      '出于安全考虑，仅限在主机本机（localhost）保存或清除 API 密钥。若主机已配置密钥，远程端仍可点击“使用已保存的 API 密钥”。',
    modelsRoutingTitle: 'Gemini Cloud 模型路由',
  },
};

export const GeminiApiKeyModal: React.FC<GeminiApiKeyModalProps> = ({
  open,
  locale,
  systemStatus,
  activateOnSave = true,
  onClose,
  onStatusUpdated,
}) => {
  const copy = MODAL_COPY[locale] || MODAL_COPY.en;
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pointerDownOutsideRef = useRef(false);

  const isConfigured = Boolean(systemStatus?.geminiConfigured);
  const keyMask = systemStatus?.geminiKeyMask;
  const keySource = systemStatus?.geminiKeySource || (isConfigured ? 'saved' : 'none');

  const [showKeyInput, setShowKeyInput] = useState(!isConfigured);
  const [apiKeyValue, setApiKeyValue] = useState('');
  const [revealKey, setRevealKey] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setErrorMsg(null);
      setApiKeyValue('');
      setRevealKey(false);
      setShowKeyInput(!isConfigured);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [open, isConfigured]);

  const handleClose = () => {
    if (isSubmitting) return;
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    onClose();
  };

  const handleUseSavedKey = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/system/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_provider: 'gemini_cloud' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.detail === 'string'
            ? data.detail
            : data?.error || `Failed to activate Gemini Cloud (HTTP ${res.status}).`
        );
      }
      onStatusUpdated(data as SystemStatus);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to activate Gemini Cloud.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const trimmed = apiKeyValue.trim();
    if (!trimmed) {
      setErrorMsg(copy.emptyKeyError);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/system/gemini-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: trimmed,
          activateCloud: activateOnSave,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 403) {
        throw new Error(copy.remote403Error);
      }
      if (!res.ok) {
        throw new Error(
          typeof data?.detail === 'string'
            ? data.detail
            : data?.error || `Failed to save Gemini API key (HTTP ${res.status}).`
        );
      }
      setApiKeyValue('');
      onStatusUpdated(data as SystemStatus);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save Gemini API key.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClearKey = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/system/gemini-key', {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 403) {
        throw new Error(copy.remote403Error);
      }
      if (!res.ok) {
        throw new Error(
          typeof data?.detail === 'string'
            ? data.detail
            : data?.error || `Failed to clear Gemini API key (HTTP ${res.status}).`
        );
      }
      setApiKeyValue('');
      setShowKeyInput(!(data as SystemStatus)?.geminiConfigured);
      onStatusUpdated(data as SystemStatus);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to clear Gemini API key.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const routingModels = systemStatus?.geminiModels || systemStatus?.models;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="gemini-key-modal-title"
      className="!w-[min(520px,94vw)]"
      {...({ closedby: isSubmitting ? 'none' : 'any' } as Record<string, string>)}
      onClose={() => {
        if (!isSubmitting) {
          handleClose();
        }
      }}
      onCancel={(e) => {
        if (isSubmitting) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        handleClose();
      }}
      onPointerDown={(e) => {
        pointerDownOutsideRef.current = isPointerOutside(e);
      }}
      onPointerUp={(e) => {
        if (pointerDownOutsideRef.current && isPointerOutside(e) && !isSubmitting) {
          handleClose();
        }
        pointerDownOutsideRef.current = false;
      }}
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[#0c2430] border border-[#155e75] shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4 text-[#00e5ff]" />
            </div>
            <div className="min-w-0">
              <h1 id="gemini-key-modal-title" className="text-base sm:text-lg font-bold text-[#f1f5f9]">
                {copy.title}
              </h1>
              <p className="text-xs text-[#94a3b8] !my-1 leading-relaxed">
                {copy.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleClose}
            aria-label={copy.closeLabel}
            className="inline-flex items-center justify-center !p-1.5 text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#232634] rounded-full cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Saved Key Card */}
        {isConfigured && (
          <div className="p-3.5 rounded-xl bg-[#090b12] border border-[#365314] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#a3e635]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{copy.savedKeyBadge}</span>
              </div>
              <span className="text-[11px] text-[#94a3b8]">
                {keySource === 'env' ? copy.sourceEnv : copy.sourceSaved}
              </span>
            </div>

            {keyMask && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#191b25] border border-[#2d3142] font-mono-tabular text-xs text-[#f1f5f9]">
                <span className="flex items-center gap-2 truncate">
                  <KeyRound className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                  <span className="truncate">{keyMask}</span>
                </span>
              </div>
            )}

            {keySource === 'env' && (
              <p className="text-[11px] text-[#94a3b8] !my-0 leading-relaxed">
                {copy.envFallbackNote}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                autoFocus={!showKeyInput}
                disabled={isSubmitting}
                onClick={handleUseSavedKey}
                className="echo-primary text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting && !showKeyInput ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isSubmitting && !showKeyInput ? copy.activatingBtn : copy.useSavedBtn}</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setErrorMsg(null);
                  setShowKeyInput((prev) => !prev);
                }}
                className="text-xs bg-[#191b25] hover:bg-[#232634] text-[#f1f5f9] border border-[#2d3142] rounded-full cursor-pointer"
              >
                {showKeyInput ? copy.hideReplaceToggle : copy.enterReplaceToggle}
              </button>

              {keySource === 'saved' && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleClearKey}
                  className="text-xs bg-[#2d121b] hover:bg-[#4c1628] text-[#fda4af] border border-[#881337] rounded-full flex items-center gap-1 cursor-pointer ml-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? copy.clearingBtn : copy.clearSavedBtn}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Enter / Replace Key Form */}
        {showKeyInput && (
          <form onSubmit={handleSaveKey} className="p-3.5 rounded-xl bg-[#090b12] border border-[#2d3142] space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="gemini-api-key-input"
                className="block text-xs font-semibold text-[#f1f5f9]"
              >
                {copy.apiKeyLabel}
              </label>
              <div className="relative flex items-center">
                <input
                  id="gemini-api-key-input"
                  type={revealKey ? 'text' : 'password'}
                  autoFocus={showKeyInput}
                  autoComplete="off"
                  spellCheck={false}
                  value={apiKeyValue}
                  disabled={isSubmitting}
                  onChange={(e) => setApiKeyValue(e.target.value)}
                  placeholder={copy.apiKeyPlaceholder}
                  className="w-full px-3 py-2 pr-12 text-xs font-mono-tabular bg-[#191b25] text-[#f1f5f9] border border-[#2d3142] rounded-xl focus:border-[#00e5ff]"
                />
                <button
                  type="button"
                  onClick={() => setRevealKey((prev) => !prev)}
                  aria-label={revealKey ? copy.hideKeyLabel : copy.showKeyLabel}
                  className="inline-flex items-center justify-center absolute right-1 !p-1 text-[#94a3b8] hover:text-[#f1f5f9] rounded-full cursor-pointer"
                >
                  {revealKey ? (
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleClose}
                className="text-xs bg-[#191b25] hover:bg-[#232634] text-[#f1f5f9] border border-[#2d3142] rounded-full cursor-pointer"
              >
                {copy.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="echo-primary text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isSubmitting
                    ? copy.savingBtn
                    : activateOnSave
                    ? copy.saveAndActivateBtn
                    : copy.saveOnlyBtn}
                </span>
              </button>
            </div>
          </form>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#2d121b] border border-[#881337] text-xs text-[#fda4af] flex items-start gap-2 leading-relaxed"
          >
            <ShieldAlert className="w-4 h-4 text-[#fb7185] shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Active Gemini Cloud Routing Summary */}
        <div className="p-3 rounded-xl bg-[#090b12] border border-[#2d3142] space-y-1 text-[11px] text-[#94a3b8]">
          <div className="font-semibold text-[#f1f5f9]">{copy.modelsRoutingTitle}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 font-mono-tabular">
            <span>YouTube / Audio: {routingModels?.youtube || 'gemini-4-hydrogen'}</span>
            <span>Live ASR: {routingModels?.liveAsr || 'gemini-3.5-transcribe-live'}</span>
            <span>Batch ASR: {routingModels?.transcribe || 'gemini-3.5-transcribe'}</span>
            <span>Dictionary: {routingModels?.dictionary || 'gemini-3.1-flash-lite'}</span>
          </div>
        </div>

        <p className="text-[11px] text-[#94a3b8] !my-0 leading-relaxed">
          {copy.securityNote}
        </p>
      </div>
    </dialog>
  );
};
