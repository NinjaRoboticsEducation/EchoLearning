import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ExtensionSettingsState } from '../platform/types';
import { getTranslations } from '../i18n/translations';
import { DEFAULT_EXT_MODELS } from '../services/extensionDb';
import type { UiLocale } from '../types';

interface ByokSetupViewProps {
  locale?: UiLocale;
  compact?: boolean;
  onVerifyAndSaveKey: (
    apiKey: string
  ) => Promise<{ ok: true; maskedHint: string } | { ok: false; code?: number; error: string }>;
  onDeleteKey: () => Promise<void>;
  onLoadSettings: () => Promise<ExtensionSettingsState>;
  onSaveModelOverrides: (
    models: Partial<ExtensionSettingsState['models']>
  ) => Promise<ExtensionSettingsState>;
  onLaunchDemoLesson?: (lang?: 'ja' | 'en') => void | Promise<void>;
  onKeyChanged?: () => void | Promise<void>;
}

const BYOK_COPY: Record<
  UiLocale,
  {
    title: string;
    subtitle: string;
    step1: string;
    step2: string;
    step3: string;
    openAiStudio: string;
    keyLabel: string;
    placeholder: string;
    verifySave: string;
    verifying: string;
    deleteKey: string;
    keyConfigured: string;
    demoBtn: string;
    demoEnBtn: string;
    advancedTitle: string;
    saveModels: string;
    resetModels: string;
    modelsSaved: string;
    quotaNotice: string;
  }
> = {
  en: {
    title: 'Connect Your Google Gemini API Key (BYOK)',
    subtitle:
      'EchoLearning is 100% free and private. Your Gemini API key stays strictly inside Chrome trusted extension storage and connects directly to Google Gemini—never through any EchoLearning server.',
    step1: 'Open Google AI Studio and sign in with your Google account.',
    step2: 'Click "Create API key" (free tier available, no credit card required).',
    step3: 'Paste your key below and click Verify & Save.',
    openAiStudio: 'Get Free Key at Google AI Studio',
    keyLabel: 'Gemini API Key',
    placeholder: 'AIzaSy...',
    verifySave: 'Verify & Save',
    verifying: 'Verifying key...',
    deleteKey: 'Delete Key',
    keyConfigured: 'Key verified & isolated in Chrome',
    demoBtn: 'Try Demo Lesson (No Key Needed)',
    demoEnBtn: 'English Demo',
    advancedTitle: 'Advanced Model Selector',
    saveModels: 'Save Model Overrides',
    resetModels: 'Reset Defaults',
    modelsSaved: 'Model routing saved.',
    quotaNotice:
      'Google AI Studio provides a free tier with rate limits. Any paid quota usage (if enabled on your Google Cloud project) is billed directly by Google—never by EchoLearning.',
  },
  ja: {
    title: 'Google Gemini API キーを接続（BYOK）',
    subtitle:
      'EchoLearning は完全無料・プライバシー重視です。API キーは Chrome の信頼された拡張ストレージのみに保存され、外部サーバーを経由せず Google Gemini へ直接接続します。',
    step1: 'Google AI Studio を開いて Google アカウントでサインインします。',
    step2: '「Create API key」をクリックします（無料枠あり）。',
    step3: '下の欄にキーを貼り付けて「検証して保存」を押してください。',
    openAiStudio: 'Google AI Studio で無料キーを取得',
    keyLabel: 'Gemini API キー',
    placeholder: 'AIzaSy...',
    verifySave: '検証して保存',
    verifying: '検証中...',
    deleteKey: 'キーを削除',
    keyConfigured: 'キー検証済み（Chrome 内に安全に隔離）',
    demoBtn: 'デモ教材を試す（キー不要）',
    demoEnBtn: '英語デモ',
    advancedTitle: '詳細モデル設定',
    saveModels: 'モデル設定を保存',
    resetModels: '初期設定に戻す',
    modelsSaved: 'モデル設定を保存しました。',
    quotaNotice:
      'Google AI Studio にはレート制限付きの無料枠があります。課金設定を有効にした場合の費用は Google から直接請求され、EchoLearning が課金することはありません。',
  },
  'zh-Hant': {
    title: '連結您的 Google Gemini API 金鑰（BYOK）',
    subtitle:
      'EchoLearning 完全免費且重視隱私。您的 Gemini API 金鑰只會安全儲存在 Chrome 受信任的擴充功能空間，並直接連線至 Google Gemini，絕不經過任何第三方伺服器。',
    step1: '前往 Google AI Studio 並使用 Google 帳號登入。',
    step2: '點擊「Create API key」（提供免費額度）。',
    step3: '將金鑰貼上到下方欄位並點擊「驗證並儲存」。',
    openAiStudio: '前往 Google AI Studio 取得免費金鑰',
    keyLabel: 'Gemini API 金鑰',
    placeholder: 'AIzaSy...',
    verifySave: '驗證並儲存',
    verifying: '驗證中...',
    deleteKey: '刪除金鑰',
    keyConfigured: '金鑰已驗證並安全隔離儲存',
    demoBtn: '試用內建示範課程（免金鑰）',
    demoEnBtn: '英文示範',
    advancedTitle: '進階模型路由設定',
    saveModels: '儲存模型設定',
    resetModels: '重設為預設值',
    modelsSaved: '模型設定已儲存。',
    quotaNotice:
      'Google AI Studio 提供具速率限制的免費方案；若您在 Google Cloud 專案啟用付費額度，費用將由 Google 直接計費，EchoLearning 不會經手任何費用。',
  },
  'zh-Hans': {
    title: '连接您的 Google Gemini API 密钥（BYOK）',
    subtitle:
      'EchoLearning 完全免费且重视隐私。您的 Gemini API 密钥仅安全保存在 Chrome 受信任的扩展存储中，并直接连接至 Google Gemini，绝不经过任何第三方服务器。',
    step1: '前往 Google AI Studio 并使用 Google 账号登录。',
    step2: '点击“Create API key”（提供免费额度）。',
    step3: '将密钥粘贴到下方输入框并点击“验证并保存”。',
    openAiStudio: '前往 Google AI Studio 获取免费密钥',
    keyLabel: 'Gemini API 密钥',
    placeholder: 'AIzaSy...',
    verifySave: '验证并保存',
    verifying: '验证中...',
    deleteKey: '删除密钥',
    keyConfigured: '密钥已验证并安全隔离保存',
    demoBtn: '试用内置演示课程（无需密钥）',
    demoEnBtn: '英文演示',
    advancedTitle: '高级模型路由设置',
    saveModels: '保存模型设置',
    resetModels: '恢复默认',
    modelsSaved: '模型设置已保存。',
    quotaNotice:
      'Google AI Studio 提供带速率限制的免费额度；若您在 Google Cloud 项目开启付费额度，费用由 Google 直接计费，EchoLearning 不会收取任何费用。',
  },
};

export const ByokSetupView: React.FC<ByokSetupViewProps> = ({
  locale = 'en',
  compact = false,
  onVerifyAndSaveKey,
  onDeleteKey,
  onLoadSettings,
  onSaveModelOverrides,
  onLaunchDemoLesson,
  onKeyChanged,
}) => {
  const copy = BYOK_COPY[locale] || BYOK_COPY.en;
  const t = getTranslations(locale);
  const [settings, setSettings] = useState<ExtensionSettingsState | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [modelsDraft, setModelsDraft] = useState(DEFAULT_EXT_MODELS);
  const [modelsMsg, setModelsMsg] = useState<string | null>(null);

  const refreshSettings = async () => {
    try {
      const next = await onLoadSettings();
      setSettings(next);
      setModelsDraft(next.models);
    } catch {
      // Ignore transient read error
    }
  };

  useEffect(() => {
    void refreshSettings();
  }, []);

  const handleSubmitKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusSuccess(null);
    setIsVerifying(true);
    try {
      const result = await onVerifyAndSaveKey(apiKeyInput);
      if (result.ok) {
        setApiKeyInput('');
        setShowKey(false);
        setStatusSuccess(t.byok.savedHint(result.maskedHint));
        await refreshSettings();
        await onKeyChanged?.();
      } else {
        setStatusError(result.error);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : t.byok.verificationFailed);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDelete = async () => {
    setStatusError(null);
    setStatusSuccess(null);
    await onDeleteKey();
    await refreshSettings();
    await onKeyChanged?.();
  };

  const handleSaveModels = async (e: React.FormEvent) => {
    e.preventDefault();
    setModelsMsg(null);
    const updated = await onSaveModelOverrides(modelsDraft);
    setSettings(updated);
    setModelsDraft(updated.models);
    setModelsMsg(copy.modelsSaved);
    await onKeyChanged?.();
  };

  const handleResetModels = async () => {
    setModelsMsg(null);
    const updated = await onSaveModelOverrides(DEFAULT_EXT_MODELS);
    setSettings(updated);
    setModelsDraft(updated.models);
    setModelsMsg(copy.modelsSaved);
    await onKeyChanged?.();
  };

  return (
    <section
      className={`bg-[#191b25] border border-[#3b494c] rounded-2xl ${
        compact ? 'p-4 space-y-3.5' : 'p-5 space-y-4 stitch-glow-cyan'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#e1e1ef] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#00e5ff] shrink-0" />
            <span>{copy.title}</span>
          </h2>
          <p className="text-xs text-[#bac9cc] leading-relaxed">{copy.subtitle}</p>
        </div>
      </div>

      {/* Key Status Pill */}
      {settings?.hasApiKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#92e700]/10 border border-[#92e700]/35">
          <div className="flex items-center gap-2 text-xs text-[#c2ff77] min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-semibold truncate">{copy.keyConfigured}</span>
            {settings.maskedKeyHint && (
              <code className="font-mono-tabular text-[11px] bg-[#0c0e17] px-2 py-0.5 rounded border border-[#3b494c] text-[#c3f5ff]">
                {settings.maskedKeyHint}
              </code>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="px-3 py-1 rounded-full text-xs font-semibold bg-[#93000a]/30 hover:bg-[#93000a]/50 text-[#ffb4ab] border border-[#ffb4ab]/35 flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{copy.deleteKey}</span>
          </button>
        </div>
      )}

      {/* 3-Step Visual Guide + AI Studio Link */}
      {!settings?.hasApiKey && (
        <div className="p-3.5 rounded-xl bg-[#0c0e17] border border-[#3b494c] space-y-2.5">
          <ol className="space-y-1.5 text-xs text-[#bac9cc]">
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-[#00e5ff]/15 border border-[#00e5ff]/40 text-[#c3f5ff] font-mono-tabular font-bold text-[11px] flex items-center justify-center shrink-0">
                1
              </span>
              <span>{copy.step1}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-[#00e5ff]/15 border border-[#00e5ff]/40 text-[#c3f5ff] font-mono-tabular font-bold text-[11px] flex items-center justify-center shrink-0">
                2
              </span>
              <span>{copy.step2}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-[#00e5ff]/15 border border-[#00e5ff]/40 text-[#c3f5ff] font-mono-tabular font-bold text-[11px] flex items-center justify-center shrink-0">
                3
              </span>
              <span>{copy.step3}</span>
            </li>
          </ol>

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#282933] hover:bg-[#373943] text-[#c3f5ff] border border-[#00e5ff]/40 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00e5ff]" />
            <span>{copy.openAiStudio}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {/* API Key Input Form */}
      <form onSubmit={handleSubmitKey} className="space-y-2.5">
        <label htmlFor="byok-api-key" className="block text-xs font-semibold text-[#bac9cc]">
          {copy.keyLabel}
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <input
              id="byok-api-key"
              type={showKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={copy.placeholder}
              autoComplete="off"
              spellCheck={false}
              disabled={isVerifying}
              className="w-full pl-3.5 pr-10 py-2.5 text-xs font-mono-tabular bg-[#0c0e17] border border-[#3b494c] focus:border-[#00e5ff] rounded-xl text-[#e1e1ef] placeholder:text-[#849396] outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? t.byok.hideKeyAria : t.byok.showKeyAria}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#bac9cc] hover:text-[#e1e1ef] hover:bg-[#282933] cursor-pointer"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={isVerifying || !apiKeyInput.trim()}
            className="echo-primary text-xs px-4 py-2.5 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            {isVerifying ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{copy.verifying}</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{copy.verifySave}</span>
              </>
            )}
          </button>
        </div>

        {statusError && (
          <p
            role="alert"
            className="text-xs text-[#ffb4ab] bg-[#93000a]/25 border border-[#ffb4ab]/35 rounded-xl px-3 py-2"
          >
            {statusError}
          </p>
        )}
        {statusSuccess && (
          <p
            role="status"
            className="text-xs text-[#c2ff77] bg-[#92e700]/10 border border-[#92e700]/35 rounded-xl px-3 py-2"
          >
            {statusSuccess}
          </p>
        )}
      </form>

      {/* Demo Lesson Launcher (Zero Key Required) */}
      {onLaunchDemoLesson && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => void onLaunchDemoLesson('ja')}
            className="px-3.5 py-2 rounded-full text-xs font-semibold bg-[#282933] hover:bg-[#373943] text-[#c2ff77] border border-[#92e700]/40 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{copy.demoBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => void onLaunchDemoLesson('en')}
            className="px-3 py-2 rounded-full text-xs font-semibold bg-[#0c0e17] hover:bg-[#282933] text-[#c3f5ff] border border-[#3b494c] hover:border-[#00e5ff]/50 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Play className="w-3 h-3" />
            <span>{copy.demoEnBtn}</span>
          </button>
        </div>
      )}

      {/* Advanced Model Selector Accordion */}
      <div className="border-t border-[#3b494c]/70 pt-3">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="w-full flex items-center justify-between text-xs font-semibold text-[#bac9cc] hover:text-[#e1e1ef] cursor-pointer"
        >
          <span>{copy.advancedTitle}</span>
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvanced && (
          <form onSubmit={handleSaveModels} className="mt-3 space-y-2.5 text-xs">
            {(
              [
                ['youtube', t.byok.modelYoutube],
                ['subtitleLite', t.byok.modelSubtitleLite],
                ['liveAsr', t.byok.modelLiveAsr],
                ['transcribe', t.byok.modelTranscribe],
                ['dictionary', t.byok.modelDictionary],
                ['tts', t.byok.modelTts],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="space-y-1">
                <label
                  htmlFor={`model-${field}`}
                  className="block text-[11px] font-medium text-[#bac9cc]"
                >
                  {label}
                </label>
                <input
                  id={`model-${field}`}
                  type="text"
                  value={modelsDraft[field]}
                  onChange={(e) => {
                    const val = e.target.value;
                    setModelsDraft((prev) => ({
                      ...prev,
                      [field]: val,
                      ...(field === 'youtube' ? { coaching: val } : {}),
                    }));
                  }}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[#0c0e17] border border-[#3b494c] focus:border-[#00e5ff] rounded-lg text-[#e1e1ef] outline-none"
                />
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-full bg-[#00e5ff] text-[#001f24] font-semibold cursor-pointer"
              >
                {copy.saveModels}
              </button>
              <button
                type="button"
                onClick={() => void handleResetModels()}
                className="px-3 py-1.5 rounded-full bg-[#282933] text-[#e1e1ef] border border-[#3b494c] hover:border-[#00e5ff]/50 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{copy.resetModels}</span>
              </button>
            </div>
            {modelsMsg && <p className="text-[11px] text-[#c2ff77]">{modelsMsg}</p>}
          </form>
        )}
      </div>

      <p className="text-[11px] text-[#849396] leading-relaxed">{copy.quotaNotice}</p>
    </section>
  );
};
