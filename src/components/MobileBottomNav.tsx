import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  Sparkles,
  BookOpen,
  Headphones,
  Feather,
  FileText,
  Calendar
} from 'lucide-react';

interface MobileBottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  hasAudioPlaying?: boolean;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  hasAudioPlaying = false
}) => {
  const { lang } = useLanguage();

  const items = [
    { id: 'home', labelAr: 'الرئيسية', labelEn: 'Home', icon: Sparkles },
    { id: 'library', labelAr: 'المكتبة', labelEn: 'Library', icon: BookOpen },
    { id: 'audios', labelAr: 'الصوتيات', labelEn: 'Audios', icon: Headphones },
    { id: 'poetry', labelAr: 'الديوان', labelEn: 'Poetry', icon: Feather },
    { id: 'articles', labelAr: 'الخواطر', labelEn: 'Reflect', icon: FileText },
    { id: 'schedule', labelAr: 'الدروس', labelEn: 'Schedule', icon: Calendar },
  ];

  const handleClick = (id: string) => {
    setActiveTab(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="lg:hidden fixed left-0 right-0 bottom-0 z-40 bg-[#FDFBF7]/95 backdrop-blur-md border-t border-[#E8DCC9] shadow-[0_-2px_12px_rgba(0,0,0,0.06)] pt-1.5 pb-safe dark:bg-[#0A1C16]/95 dark:border-[#22473B]"
    >
      <div className="grid grid-cols-6 items-center min-h-[56px] max-w-lg mx-auto px-1.5">
        {items.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => handleClick(item.id)}
              className={`flex flex-col items-center justify-center h-full min-h-[48px] pb-1.5 transition-colors relative ${
                isActive ? 'text-[#0F382C] dark:text-[#F3ECE0]' : 'text-[#7A6440] hover:text-[#0F382C] dark:text-[#D4BC96] dark:hover:text-[#FDFBF7]'
              }`}
            >
              <div
                className={`p-1 rounded-lg transition-transform ${
                  isActive ? 'bg-[#C5A880]/20 scale-105' : ''
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#0F382C] dark:text-[#F3ECE0]' : 'text-[#8A704C] dark:text-[#CBB087]'}`} />
              </div>
              <span
                className={`text-[10px] font-readex leading-tight mt-0.5 tracking-tight truncate max-w-[54px] ${
                  isActive ? 'font-bold text-[#0F382C] dark:text-[#F3ECE0]' : 'font-medium text-[#7A6440] dark:text-[#D4BC96]'
                }`}
              >
                {lang === 'ar' ? item.labelAr : item.labelEn}
              </span>
              {isActive && (
                <span className="absolute bottom-0 w-1.5 h-1.5 bg-[#0F382C] rounded-full dark:bg-[#195442]" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
