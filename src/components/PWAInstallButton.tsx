import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { lang } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'full'
            ? 'w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#C5A880]/20 hover:bg-[#C5A880]/30 border border-[#C5A880]/50 text-[#0F382C] text-xs font-readex font-bold transition'
            : 'h-9 sm:h-10 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl bg-[#0F382C] hover:bg-[#164E3D] text-[#FDFBF7] text-xs font-readex font-semibold shadow-xs transition'
        }
        title={lang === 'ar' ? 'تثبيت التطبيق على جهازك' : 'Install app on your device'}
      >
        <Download className={`w-3.5 h-3.5 ${variant === 'full' ? 'text-[#8C5B15]' : 'text-[#DFC7A5]'}`} />
        <span className={variant === 'compact' ? 'hidden xl:inline' : ''}>
          {lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'}
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'full'
              ? 'w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#C5A880]/20 hover:bg-[#C5A880]/30 border border-[#C5A880]/50 text-[#0F382C] text-xs font-readex font-bold transition'
              : 'h-9 sm:h-10 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl border border-[#E0D4C1] bg-white hover:bg-[#F2ECE1] text-[#0F382C] text-xs font-readex font-semibold transition'
          }
          title={lang === 'ar' ? 'إضافة التطبيق للشاشة الرئيسية' : 'Add app to Home Screen'}
        >
          <Smartphone className="w-3.5 h-3.5 text-[#A58455]" />
          <span className={variant === 'compact' ? 'hidden xl:inline' : ''}>
            {lang === 'ar' ? 'تثبيت' : 'Install'}
          </span>
        </button>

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
                onClick={e => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-[#FDFBF7] border-2 border-[#C5A880] p-6 shadow-2xl space-y-4 font-readex"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-amiri font-bold text-xl text-[#0F382C]">
                    {lang === 'ar' ? 'تثبيت المنصة على الآيفون والآيباد' : 'Install on iPhone & iPad'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                    className="w-7 h-7 rounded-full bg-[#F4EFE6] text-[#0F382C] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <ol className="space-y-3 text-xs text-[#2D332F] leading-relaxed">
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#E8DCC9]">
                    <Share className="w-4 h-4 text-[#0F382C] shrink-0 mt-0.5" />
                    <span>
                      {lang === 'ar'
                        ? '1. اضغط على زر «مشاركة» (Share) في شريط متصفح Safari.'
                        : '1. Tap the Share button in the Safari browser toolbar.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#E8DCC9]">
                    <PlusSquare className="w-4 h-4 text-[#0F382C] shrink-0 mt-0.5" />
                    <span>
                      {lang === 'ar'
                        ? '2. مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                        : '2. Scroll down and tap "Add to Home Screen".'}
                    </span>
                  </li>
                </ol>

                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-full py-2.5 rounded-xl bg-[#0F382C] text-white text-xs font-bold hover:bg-[#164E3D] transition"
                >
                  {lang === 'ar' ? 'حسناً' : 'Got it'}
                </button>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  return null;
};
