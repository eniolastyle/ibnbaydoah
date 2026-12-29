import React, { useState, useEffect, useRef } from 'react';
import { IslamicSeal } from './IslamicSeal';
import { PWAInstallButton } from './PWAInstallButton';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  BookOpen,
  Headphones,
  Feather,
  FileText,
  Calendar,
  MessageSquare,
  Menu,
  X,
  Languages,
  Search,
  Sparkles,
  MapPin,
  Sun,
  Moon,
  Monitor
} from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenSearch?: () => void;
  duaHeader?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenSearch,
  duaHeader = 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ'
}) => {
  const { lang, toggleLanguage } = useLanguage();
  const { theme, toggleTheme, setTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerTop, setDrawerTop] = useState(104);

  const headerRef = useRef<HTMLElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);

  // Measure header bottom edge for accurate mobile drawer placement
  useEffect(() => {
    const updateTop = () => {
      if (headerRef.current) {
        setDrawerTop(Math.round(headerRef.current.getBoundingClientRect().bottom));
      }
    };
    if (mobileMenuOpen) {
      updateTop();
    }
    window.addEventListener('resize', updateTop);
    return () => window.removeEventListener('resize', updateTop);
  }, [mobileMenuOpen, lang]);

  // Close mobile drawer when resizing to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close mobile drawer when clicking anywhere outside or pressing Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (mobileMenuRef.current?.contains(target)) return;
      if (menuToggleRef.current?.contains(target)) return;
      setMobileMenuOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  // Prevent background scroll when mobile drawer is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [mobileMenuOpen]);

  // Clean, focused navigation tabs
  const navItems = [
    { id: 'home', labelAr: 'الرئيسية', labelEn: 'Home', icon: Sparkles },
    { id: 'library', labelAr: 'المكتبة', labelEn: 'Library', icon: BookOpen },
    { id: 'audios', labelAr: 'الصوتيات', labelEn: 'Audios', icon: Headphones },
    { id: 'poetry', labelAr: 'الديوان', labelEn: 'Poetry', icon: Feather },
    { id: 'articles', labelAr: 'الخواطر', labelEn: 'Reflections', icon: FileText },
    { id: 'schedule', labelAr: 'الدروس', labelEn: 'Schedule', icon: Calendar },
  ];

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const displayedDua =
    lang === 'ar'
      ? `«${duaHeader}»`
      : '“Our Lord, grant us good in this world and good in the Hereafter, and protect us from the Fire.”';

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-50 bg-[#FDFBF7]/95 backdrop-blur-md border-b border-[#E8DCC9] shadow-xs dark:bg-[#0A1C16]/95 dark:border-[#22473B]"
      >
        {/* 1. Serene Top Du'ā Ribbon - Single-line, perfectly balanced */}
        <div className="bg-[#0B2C23] text-[#DFC7A5] pt-safe-ribbon px-3 sm:px-4 border-b border-[#C5A880]/20 text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-arabesque-dark opacity-25 pointer-events-none" />
          <div className="max-w-5xl mx-auto flex items-center justify-center relative z-10">
            <p className="text-[11px] sm:text-xs md:text-sm font-medium tracking-wide text-[#E8D7BE] select-text font-amiri text-center truncate">
              <span className="text-[#C5A880]/70 mx-1.5">۞</span>
              {displayedDua}
              <span className="text-[#C5A880]/70 mx-1.5">۞</span>
            </p>
          </div>
        </div>

        {/* 2. Main Navigation Bar */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-18 sm:h-20 gap-2 sm:gap-4">
            {/* Brand & Seal - Mobile-Optimized */}
            <div
              onClick={() => handleNavClick('home')}
              className="flex items-center gap-2.5 sm:gap-3.5 cursor-pointer group select-none min-w-0"
            >
              {/* Seal with responsive size */}
              <div className="shrink-0">
                <IslamicSeal size="sm" variant="emerald" />
              </div>

              <div className="flex flex-col min-w-0">
                <span className="font-amiri font-bold text-base sm:text-xl text-[#0F382C] tracking-tight group-hover:text-[#185341] transition truncate dark:text-[#F3ECE0]">
                  {lang === 'ar' ? 'أَبُو سَعِيدٍ ابْنُ بَيْضَاءَ' : 'Ibn Baydoah'}
                </span>
                <span className="hidden sm:inline text-[11px] text-[#9A7947] font-readex font-medium truncate max-w-[220px] lg:max-w-none dark:text-[#DFC7A5]">
                  {lang === 'ar' ? 'طالب علم وباحث في العلوم الشرعية واللغوية' : 'Classical Islamic & Linguistic Studies'}
                </span>
              </div>
            </div>

            {/* Desktop Nav Items - Clean, uncluttered tabs */}
            <nav className="hidden lg:flex items-center gap-1.5 xl:gap-2">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs xl:text-sm font-readex transition-all duration-200 whitespace-nowrap ${
                      isActive
                        ? 'bg-[#0F382C] text-white shadow-xs font-semibold dark:bg-[#195442]'
                        : 'text-[#2D312E] hover:text-[#0F382C] hover:bg-[#F2ECE1] font-medium dark:hover:bg-[#173A2F] dark:text-[#D5DBD6] dark:hover:text-[#FDFBF7]'
                    }`}
                  >
                    {lang === 'ar' ? item.labelAr : item.labelEn}
                  </button>
                );
              })}
            </nav>

            {/* Right Action Utilities */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Quick Ask CTA Button (Desktop & Tablet) */}
              <button
                onClick={() => handleNavClick('contact')}
                className={`hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-readex font-semibold transition border shadow-xs ${
                  activeTab === 'contact'
                    ? 'bg-[#0F382C] text-white border-[#0F382C] dark:border-[#C5A880]/60 dark:bg-[#195442]'
                    : 'bg-[#C5A880]/15 text-[#0F382C] border-[#C5A880]/40 hover:bg-[#C5A880]/25 dark:text-[#F3ECE0]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                <span>{lang === 'ar' ? 'طرح سؤال' : 'Ask Question'}</span>
              </button>

              {/* Quick Search */}
              {onOpenSearch && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenSearch();
                  }}
                  className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl text-[#0F382C] hover:bg-[#F2ECE1] border border-[#E0D4C1] transition dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]"
                  title={lang === 'ar' ? 'بحث شامل في المنصة' : 'Search platform'}
                  aria-label="Search"
                >
                  <Search className="w-4 h-4" />
                </button>
              )}

              {/* Theme Switcher (System / Light / Dark) */}
              <button
                type="button"
                onClick={toggleTheme}
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl border border-[#E0D4C1] bg-white text-[#0F382C] hover:bg-[#F2ECE1] transition shadow-xs dark:bg-[#0D211B] dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]"
                title={
                  theme === 'system'
                    ? (lang === 'ar' ? 'المظهر: تلقائي (حسب النظام)' : 'Theme: System (auto)')
                    : theme === 'light'
                    ? (lang === 'ar' ? 'المظهر: نهاري' : 'Theme: Light')
                    : (lang === 'ar' ? 'المظهر: ليلي' : 'Theme: Dark')
                }
                aria-label={
                  theme === 'system'
                    ? (lang === 'ar' ? 'تغيير المظهر (الحالي: تلقائي حسب النظام)' : 'Switch theme (current: System)')
                    : theme === 'light'
                    ? (lang === 'ar' ? 'تغيير المظهر (الحالي: نهاري)' : 'Switch theme (current: Light)')
                    : (lang === 'ar' ? 'تغيير المظهر (الحالي: ليلي)' : 'Switch theme (current: Dark)')
                }
              >
                {theme === 'system' ? (
                  <Monitor className="w-4 h-4 text-[#A58455] dark:text-[#DFC7A5]" />
                ) : theme === 'light' ? (
                  <Sun className="w-4 h-4 text-[#A58455]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#DFC7A5]" />
                )}
              </button>

              {/* Language Switcher */}
              <button
                onClick={toggleLanguage}
                className="h-9 sm:h-10 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl border border-[#E0D4C1] bg-white text-xs font-readex text-[#0F382C] hover:bg-[#F2ECE1] transition shadow-xs dark:bg-[#0D211B] dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]"
                title="تغيير اللغة / Switch Language"
                aria-label="Toggle language"
              >
                <Languages className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                <span className="font-bold text-[11px] sm:text-xs">{lang === 'ar' ? 'EN' : 'عربي'}</span>
              </button>

              {/* In-App PWA Install Button */}
              <PWAInstallButton variant="compact" />

              {/* Mobile Menu Button - Guaranteed Touch Target */}
              <button
                ref={menuToggleRef}
                onClick={() => setMobileMenuOpen(prev => !prev)}
                className="lg:hidden w-10 h-10 flex items-center justify-center rounded-xl text-[#0F382C] hover:bg-[#F2ECE1] border border-[#E0D4C1] transition dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]"
                title={lang === 'ar' ? 'القائمة الرئيسية' : 'Main Menu'}
                aria-label="Toggle mobile menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 3. Full Mobile Drawer & Backdrop (outside backdrop-blur header so fixed inset-0 covers full viewport) */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          style={{ top: `${drawerTop}px` }}
          className="lg:hidden fixed inset-x-0 bottom-0 z-45 bg-[#0B2C23]/45 backdrop-blur-sm"
        >
          <div
            ref={mobileMenuRef}
            onClick={e => e.stopPropagation()}
            style={{ maxHeight: `calc(100vh - ${drawerTop}px)` }}
            className="bg-[#FDFBF7] border-b border-[#E8DCC9] shadow-2xl px-5 pt-3 pb-8 space-y-4 overflow-y-auto animate-fadeIn dark:bg-[#081511] dark:border-[#22473B]"
          >
            <div className="space-y-1">
              <p className="text-[11px] font-readex uppercase tracking-wider text-[#A58455] px-2 py-1 font-semibold dark:text-[#DFC7A5]">
                {lang === 'ar' ? 'أقسام المنصة العلمية' : 'Platform Sections'}
              </p>
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                const IconComponent = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-readex transition ${
                      isActive
                        ? 'bg-[#0F382C] text-white font-bold shadow-xs dark:bg-[#195442]'
                        : 'text-[#1E1E1E] hover:bg-[#F4EFE6] font-medium dark:hover:bg-[#173A2F] dark:text-[#F3ECE0]'
                    }`}
                  >
                    <IconComponent className={`w-4 h-4 ${isActive ? 'text-[#DFC7A5]' : 'text-[#A58455] dark:text-[#DFC7A5]'}`} />
                    <span>{lang === 'ar' ? item.labelAr : item.labelEn}</span>
                  </button>
                );
              })}
            </div>

            {/* Quick Actions in Mobile Drawer */}
            <div className="pt-3 border-t border-[#E8DCC9] space-y-2 dark:border-[#22473B]">
              <div
                role="group"
                aria-label={lang === 'ar' ? 'اختيار المظهر' : 'Choose theme'}
                className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F4EFE6] border border-[#E0D4C1] dark:bg-[#0D211B] dark:border-[#264D40]"
              >
                {(
                  [
                    { id: 'system', icon: Monitor, labelAr: 'النظام', labelEn: 'System' },
                    { id: 'light', icon: Sun, labelAr: 'نهاري', labelEn: 'Light' },
                    { id: 'dark', icon: Moon, labelAr: 'ليلي', labelEn: 'Dark' },
                  ] as const
                ).map((opt) => {
                  const OptIcon = opt.icon;
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      aria-pressed={active}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-readex font-semibold transition ${
                        active
                          ? 'bg-[#0F382C] text-white shadow-xs dark:bg-[#195442] dark:text-[#F3ECE0]'
                          : 'text-[#5A5346] hover:text-[#0F382C] dark:text-[#C5D1CA] dark:hover:text-[#FDFBF7]'
                      }`}
                    >
                      <OptIcon className={`w-3.5 h-3.5 ${active ? 'text-[#DFC7A5]' : 'text-[#A58455] dark:text-[#DFC7A5]'}`} />
                      <span>{lang === 'ar' ? opt.labelAr : opt.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => handleNavClick('contact')}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#0F382C] text-white text-xs font-readex font-bold shadow-xs hover:bg-[#164E3D] transition dark:bg-[#195442] dark:hover:bg-[#216B54]"
              >
                <MessageSquare className="w-4 h-4 text-[#DFC7A5]" />
                <span>{lang === 'ar' ? 'طرح سؤال أو استفتاء شرعي' : 'Ask Scholarly Question / Inquiry'}</span>
              </button>

              <PWAInstallButton variant="full" />
            </div>

            {/* Quick Scholar Location Note */}
            <div className="pt-2 text-center text-[11px] text-[#7A6440] font-readex flex items-center justify-center gap-1.5 dark:text-[#D4BC96]">
              <MapPin className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
              <span>{lang === 'ar' ? 'مركز الإمام سيبويه، إلورن - نيجيريا' : 'Markaz Sībawayh, Ilorin, Nigeria'}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
