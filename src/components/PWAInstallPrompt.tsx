import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';

const STORAGE_KEY_DISMISSED_AT = 'ibn_baydoah_pwa_prompt_dismissed_at';
const STORAGE_KEY_DISMISS_COUNT = 'ibn_baydoah_pwa_prompt_dismiss_count';
const SHOW_DELAY_MS = 8000;
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_AUTO_DISMISSALS = 3;

interface PWAInstallPromptProps {
  hasAudioPlaying?: boolean;
  hidden?: boolean;
}

function canShowPromptNow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const count = Number(window.localStorage.getItem(STORAGE_KEY_DISMISS_COUNT) || '0');
    if (count >= MAX_AUTO_DISMISSALS) return false;
    const lastDismissed = Number(window.localStorage.getItem(STORAGE_KEY_DISMISSED_AT) || '0');
    if (lastDismissed > 0 && Date.now() - lastDismissed < COOLDOWN_MS) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

function recordDismissal(): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = Number(window.localStorage.getItem(STORAGE_KEY_DISMISS_COUNT) || '0');
    window.localStorage.setItem(STORAGE_KEY_DISMISS_COUNT, String(prev + 1));
    window.localStorage.setItem(STORAGE_KEY_DISMISSED_AT, String(Date.now()));
  } catch {
    // Ignore storage errors (private browsing, etc.)
  }
}

export const PWAInstallPrompt: React.FC<PWAInstallPromptProps> = ({
  hasAudioPlaying = false,
  hidden = false,
}) => {
  const { lang } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [delayElapsed, setDelayElapsed] = useState(false);
  const [dismissed, setDismissed] = useState(() => !canShowPromptNow());
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const canOfferInstall = !isInstalled && (isInstallable || isIOS);

  useEffect(() => {
    if (!canOfferInstall || dismissed || hidden) return;
    const timer = window.setTimeout(() => {
      setDelayElapsed(true);
    }, SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [canOfferInstall, dismissed, hidden]);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  const handleDismiss = () => {
    recordDismissal();
    setDismissed(true);
    setShowIOSGuide(false);
  };

  const handleInstall = async () => {
    if (isIOS && !isInstallable) {
      setShowIOSGuide(true);
      return;
    }
    const accepted = await install();
    if (!accepted) {
      recordDismissal();
      setDismissed(true);
    }
  };

  if (hidden || !canOfferInstall || dismissed || !delayElapsed) {
    return null;
  }

  const bottomOffsetClass = hasAudioPlaying
    ? 'bottom-[calc(8.75rem+max(0.85rem,env(safe-area-inset-bottom)))] lg:bottom-24'
    : 'bottom-[calc(4.5rem+max(0.85rem,env(safe-area-inset-bottom)))] lg:bottom-6';

  return (
    <>
      <aside
        role="region"
        aria-live="polite"
        aria-label={lang === 'ar' ? 'تثبيت التطبيق' : 'Install app'}
        className={`fixed z-40 inset-x-3 sm:inset-x-auto sm:end-5 sm:w-[360px] ${bottomOffsetClass} transition-all duration-300`}
      >
        <div className="bg-[#FDFBF7]/98 dark:bg-[#0D211B]/95 backdrop-blur-md rounded-2xl border border-[#C5A880]/70 dark:border-[#C5A880]/40 shadow-[0_12px_36px_rgba(15,56,44,0.16)] p-3.5 sm:p-4 font-readex flex items-start gap-3">
          <img
            src="/pwa-192x192.png"
            alt={lang === 'ar' ? 'أيقونة منصة ابن بيضاء' : 'Ibn Baydoah Platform icon'}
            className="w-11 h-11 rounded-xl border border-[#E8DCC9] shrink-0 object-cover bg-[#0F382C] dark:border-[#22473B] dark:bg-[#195442]"
          />

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-amiri font-bold text-base leading-snug text-[#0F382C] dark:text-[#F3ECE0]">
                {lang === 'ar' ? 'ثبّت منصة ابن بيضاء' : 'Install Ibn Baydoah App'}
              </h3>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Dismiss'}
                className="p-1 -m-1 rounded-lg text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] transition shrink-0 dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] leading-relaxed text-[#5A635E] mt-0.5 dark:text-[#A4B3AC]">
              {lang === 'ar'
                ? 'أضف المنصة إلى شاشتك الرئيسية للوصول السريع إلى الدروس والمؤلفات كتطبيق مستقل.'
                : 'Add to your home screen for quick, app-like access to lessons and books.'}
            </p>

            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={handleInstall}
                className="px-3.5 py-1.5 rounded-xl bg-[#0F382C] hover:bg-[#164E3D] text-[#FDFBF7] text-xs font-bold flex items-center gap-1.5 shadow-xs transition dark:bg-[#195442] dark:hover:bg-[#216B54]"
              >
                <Download className="w-3.5 h-3.5 text-[#DFC7A5]" />
                <span>
                  {isIOS && !isInstallable
                    ? lang === 'ar'
                      ? 'طريقة التثبيت'
                      : 'How to install'
                    : lang === 'ar'
                    ? 'تثبيت'
                    : 'Install'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                className="px-3 py-1.5 rounded-xl text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] text-xs font-semibold transition dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
              >
                {lang === 'ar' ? 'لاحقاً' : 'Not now'}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {showIOSGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-[#FDFBF7] border-2 border-[#C5A880] p-6 shadow-2xl space-y-4 font-readex dark:bg-[#081511]"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]">
                  {lang === 'ar' ? 'تثبيت المنصة على الآيفون والآيباد' : 'Install on iPhone & iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                  className="w-7 h-7 rounded-full bg-[#F4EFE6] text-[#0F382C] flex items-center justify-center dark:bg-[#122B23] dark:text-[#F3ECE0]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-3 text-xs text-[#2D332F] leading-relaxed dark:text-[#D5DBD6]">
                <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#E8DCC9] dark:bg-[#0D211B] dark:border-[#22473B]">
                  <Share className="w-4 h-4 text-[#0F382C] shrink-0 mt-0.5 dark:text-[#F3ECE0]" />
                  <span>
                    {lang === 'ar'
                      ? '1. اضغط على زر «مشاركة» (Share) في شريط متصفح Safari.'
                      : '1. Tap the Share button in the Safari browser toolbar.'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#E8DCC9] dark:bg-[#0D211B] dark:border-[#22473B]">
                  <PlusSquare className="w-4 h-4 text-[#0F382C] shrink-0 mt-0.5 dark:text-[#F3ECE0]" />
                  <span>
                    {lang === 'ar'
                      ? '2. مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                      : '2. Scroll down and tap "Add to Home Screen".'}
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={handleDismiss}
                className="w-full py-2.5 rounded-xl bg-[#0F382C] text-white text-xs font-bold hover:bg-[#164E3D] transition dark:bg-[#195442] dark:hover:bg-[#216B54]"
              >
                {lang === 'ar' ? 'حسناً' : 'Got it'}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
