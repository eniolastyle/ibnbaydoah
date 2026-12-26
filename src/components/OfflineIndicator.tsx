import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { lang } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.5rem+max(0.85rem,env(safe-area-inset-bottom)))] lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#0F382C] border border-[#C5A880] px-3.5 py-2 text-xs font-readex font-semibold text-[#FDFBF7] shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#DFC7A5] shrink-0" />
      <span>
        {lang === 'ar'
          ? 'وضع عدم الاتصال — يتم تصفح المحتوى المحفوظ'
          : 'Offline Mode — Showing cached content'}
      </span>
    </div>
  );
};
