import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import { CheckCircle2, Mic, ShieldCheck, XCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import logoImg from './assets/logo.png';
import { getTranslations, UI_LOCALES } from './i18n/translations';
import { getExtensionSettings, updateExtensionSettings } from './services/extensionDb';
import type { UiLocale } from './types';
import './index.css';

function resolveInitialLocale(): UiLocale {
  try {
    const raw = localStorage.getItem('echo_ui_locale');
    if (raw && (UI_LOCALES as readonly string[]).includes(raw)) {
      return raw as UiLocale;
    }
  } catch {
    // Ignore localStorage unavailability
  }
  return 'en';
}

function MicSetupApp() {
  const [locale, setLocale] = useState<UiLocale>(resolveInitialLocale);
  const [status, setStatus] = useState<'prompt' | 'granted' | 'denied' | 'requesting'>('prompt');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const t = getTranslations(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    let active = true;
    void getExtensionSettings()
      .then((settings) => {
        if (!active) return;
        if (settings.uiLocale && (UI_LOCALES as readonly string[]).includes(settings.uiLocale)) {
          setLocale(settings.uiLocale);
        }
      })
      .catch(() => {});

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => {
          if (!active) return;
          if (res.state === 'granted') {
            setStatus('granted');
            void updateExtensionSettings({ micPermissionGranted: true });
          } else if (res.state === 'denied') {
            setStatus('denied');
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  const handleRequestMic = async () => {
    setErrorMsg(null);
    setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      await updateExtensionSettings({ micPermissionGranted: true });
      setStatus('granted');
      setTimeout(() => {
        try {
          window.close();
        } catch {
          // User can close tab manually if browser prevents window.close()
        }
      }, 1500);
    } catch (err) {
      setStatus('denied');
      setErrorMsg(
        err instanceof Error && err.message ? err.message : t.micSetup.deniedFallback
      );
    }
  };

  return (
    <main className="min-h-screen bg-[#0c0e17] text-[#e1e1ef] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[#191b25] border border-[#3b494c] rounded-2xl p-6 space-y-5 stitch-glow-cyan">
        <div className="flex items-center gap-3">
          <img src={logoImg} alt="EchoLearning" className="w-9 h-9 rounded-xl object-contain" />
          <div>
            <h1 className="font-display text-lg font-bold text-[#e1e1ef]">
              {t.micSetup.title}
            </h1>
            <p className="text-xs text-[#bac9cc]">
              {t.micSetup.subtitle}
            </p>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-[#bac9cc] leading-relaxed">
          {t.micSetup.description}
        </p>

        {status === 'granted' ? (
          <div className="p-4 rounded-xl bg-[#92e700]/10 border border-[#92e700]/40 space-y-2 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#c2ff77] mx-auto" />
            <p className="text-sm font-semibold text-[#c2ff77]">
              {t.micSetup.grantedTitle}
            </p>
            <p className="text-xs text-[#bac9cc]">
              {t.micSetup.grantedBody}
            </p>
            <button
              type="button"
              onClick={() => window.close()}
              className="mt-2 px-4 py-2 rounded-full text-xs font-semibold bg-[#282933] hover:bg-[#373943] text-[#e1e1ef] border border-[#3b494c] cursor-pointer"
            >
              {t.micSetup.closeTab}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              disabled={status === 'requesting'}
              onClick={() => void handleRequestMic()}
              className="w-full echo-primary py-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>
                {status === 'requesting' ? t.micSetup.requestingBtn : t.micSetup.allowMicBtn}
              </span>
            </button>

            {status === 'denied' && (
              <div className="p-3 rounded-xl bg-[#93000a]/25 border border-[#ffb4ab]/40 text-xs text-[#ffb4ab] flex items-start gap-2">
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{t.micSetup.deniedTitle}</p>
                  <p className="mt-1 text-[#bac9cc]">
                    {errorMsg || t.micSetup.deniedFallback}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-[#3b494c]/70 flex items-center gap-2 text-[11px] text-[#849396]">
          <ShieldCheck className="w-4 h-4 text-[#00e5ff] shrink-0" />
          <span>{t.micSetup.privacyFooter}</span>
        </div>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<MicSetupApp />);
