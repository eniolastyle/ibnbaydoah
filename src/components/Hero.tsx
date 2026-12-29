import React, { useState, useEffect, useMemo } from 'react';
import { IslamicSeal } from './IslamicSeal';
import { Profile, Poem } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  BookOpen,
  Headphones,
  Feather,
  Calendar,
  Award,
  MapPin,
  Clock,
  ArrowRight,
  ArrowLeft,
  MessageSquare,
  Compass,
  ChevronLeft,
  ChevronRight,
  ScrollText
} from 'lucide-react';

interface HeroProps {
  profile: Profile;
  onNavigate: (tab: string) => void;
  onOpenPoem?: (poemId: string) => void;
  poems?: Poem[];
  isLoadingPoems?: boolean;
  stats?: {
    booksCount: number;
    audiosCount: number;
    poemsCount: number;
    articlesCount: number;
    totalPoemsVerses?: number;
    totalKhawatir?: number;
    categoriesCount?: number;
  } | null;
}

export const Hero: React.FC<HeroProps> = ({
  profile,
  onNavigate,
  onOpenPoem,
  poems = [],
  isLoadingPoems = false,
  stats
}) => {
  const { lang, dir, t, translateMeter, translateCategory } = useLanguage();

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  // Highlight up to 3 admin-featured poems (fallback to top 3 poems with verses)
  const featuredPoems = useMemo(
    () => poems.filter(p => Boolean(p.featured)),
    [poems]
  );

  const spotlightPoems = useMemo(() => {
    if (featuredPoems.length > 0) {
      return featuredPoems.slice(0, 3);
    }
    const withVerses = poems.filter(p => p.verses && p.verses.length > 0);
    return (withVerses.length > 0 ? withVerses : poems).slice(0, 3);
  }, [featuredPoems, poems]);

  const [spotlightIndex, setSpotlightIndex] = useState<number>(0);

  useEffect(() => {
    setSpotlightIndex(0);
  }, [spotlightPoems.length]);

  const safeSpotlightIndex =
    spotlightPoems.length > 0
      ? ((spotlightIndex % spotlightPoems.length) + spotlightPoems.length) % spotlightPoems.length
      : 0;
  const spotlightPoem = spotlightPoems[safeSpotlightIndex] || null;

  const handlePrevPoem = () => {
    if (spotlightPoems.length <= 1) return;
    setSpotlightIndex(prev => (prev - 1 + spotlightPoems.length) % spotlightPoems.length);
  };

  const handleNextPoem = () => {
    if (spotlightPoems.length <= 1) return;
    setSpotlightIndex(prev => (prev + 1) % spotlightPoems.length);
  };

  const displayedName =
    lang === 'ar'
      ? profile.name
      : profile.englishName || "Abu Sa'eed Mas'uud bn Mahmood Ibn Baydoah";

  const displayedTranslit =
    lang === 'ar'
      ? profile.englishName || "Abu Sa'eed Mas'uud bn Mahmood Ibn Baydoah"
      : "Abu Sa'eed Mas'uud bn Mahmood";

  const displayedTitle =
    lang === 'ar'
      ? profile.title
      : profile.englishTitle ||
        "Student of Knowledge & Researcher in Shari'ah and Arabic Linguistic Sciences";

  const displayedDegree =
    lang === 'ar'
      ? profile.degree
      : profile.englishDegree ||
        'B.A. in Arabic Language & Islamic Studies (First Class Honours) - Bayero University Kano';

  const displayedBio =
    lang === 'ar'
      ? profile.bio
      : profile.bioEnglish?.trim() ||
        'A dedicated scholar and researcher specializing in classical creed (Aqeedah), prophetic traditions (Hadith), Islamic jurisprudence (Fiqh), Arabic grammar (Nahw), and linguistic sciences. Graduated from Bayero University Kano with First Class Honours. Author of over 35 treatises and research studies, over 500 daily reflections (Khawātir Ibn Baydoah), major didactic poems on Islamic pedagogy, and dozens of recorded audio courses. He conducts regular teaching circles at Markaz Al-Imām Sībawayh in Ilorin, Nigeria, alongside his global virtual academy.';

  const displayedLocation =
    lang === 'ar'
      ? profile.location
      : profile.locationEnglish ||
        'Markaz Al-Imām Sībawayh, Oloje Road, Ilorin, Kwara State, Nigeria';

  const displayedSchedule =
    lang === 'ar'
      ? profile.teaching_schedule
      : profile.teachingScheduleEnglish ||
        "Friday, Saturday, & Sunday (After 'Asr to before Maghrib)";

  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight;

  const pillars = [
    {
      key: 'library',
      icon: BookOpen,
      value: stats ? stats.booksCount.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US') : '—',
      label: t('metrics_books_label'),
      desc:
        stats?.categoriesCount !== undefined
          ? lang === 'ar'
            ? `عبر ${stats.categoriesCount.toLocaleString('ar-EG')} علوم شرعية ولغوية`
            : `Across ${stats.categoriesCount} Classical ${stats.categoriesCount === 1 ? 'Science' : 'Sciences'}`
          : t('metrics_books_desc')
    },
    {
      key: 'articles',
      icon: ScrollText,
      value: stats ? stats.articlesCount.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US') : '—',
      label: t('metrics_reflections_label'),
      desc: t('metrics_reflections_desc')
    },
    {
      key: 'poetry',
      icon: Feather,
      value: stats
        ? (stats.totalPoemsVerses ?? 0).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')
        : '—',
      label: t('metrics_poetry_label'),
      desc: t('metrics_poetry_desc')
    },
    {
      key: 'audios',
      icon: Headphones,
      value: stats ? stats.audiosCount.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US') : '—',
      label: t('metrics_audios_label'),
      desc: t('metrics_audios_desc')
    }
  ];

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#FDFBF7] via-[#F7F1E5] to-[#FDFBF7] dark:from-[#071410] dark:via-[#0B1E18] dark:to-[#071410] pt-6 sm:pt-12 pb-12 sm:pb-20 border-b border-[#E4D7C3] dark:border-[#1E3F34]">
      {/* Background Subtle Arabesque Texture */}
      <div className="absolute inset-0 bg-arabesque-pattern opacity-[0.18] dark:opacity-[0.1] pointer-events-none" />

      {/* Warm Atmospheric Arch Glow */}
      <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-[90%] max-w-5xl h-72 bg-gradient-to-b from-[#C5A880]/20 dark:from-[#C5A880]/10 to-transparent blur-3xl pointer-events-none" />

      {/* Side Ambient Emerald Wash (Desktop) */}
      <div className="hidden lg:block absolute top-1/3 -right-24 w-96 h-96 rounded-full bg-[#0F382C]/[0.04] dark:bg-[#1E604A]/[0.08] blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* 1. Opening Basmala & Editorial Platform Kicker */}
        <div className="text-center mb-7 sm:mb-11 space-y-2.5">
          <p className="font-amiri text-xl sm:text-2xl text-[#9E7D4E] dark:text-[#E2CBA8] font-semibold tracking-wide select-none">
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>
          <div className="flex items-center justify-center gap-3 sm:gap-4">
            <span className="h-px w-8 sm:w-20 bg-gradient-to-r from-transparent to-[#C5A880]/70" />
            <span className="text-[10.5px] sm:text-xs font-readex uppercase tracking-[0.16em] text-[#7A6440] dark:text-[#D9C39F] font-semibold leading-snug">
              {lang === 'ar'
                ? 'المنصّة العلمية والموسوعة الشرعية الرسمية'
                : 'Official Classical Islamic & Linguistic Scholarly Platform'}
            </span>
            <span className="h-px w-8 sm:w-20 bg-gradient-to-l from-transparent to-[#C5A880]/70" />
          </div>
        </div>

        {/* 2. Asymmetric Two-Column Editorial Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-9 lg:gap-12 items-stretch mb-10 sm:mb-14">
          {/* Editorial Biography Column (7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5 sm:space-y-6">
            <div className="space-y-4 sm:space-y-5">
              {/* Quiet Unboxed Academic Distinction Line */}
              <div className="flex items-start gap-2.5 text-[#7A6440] dark:text-[#DFC7A5] text-xs sm:text-sm font-readex">
                <Award className="w-4 h-4 shrink-0 mt-0.5 text-[#A58455] dark:text-[#DFC7A5]" />
                <span className="font-semibold leading-relaxed">{displayedDegree}</span>
              </div>

              {/* Scholar Display Name Lockup */}
              <div className="space-y-2.5">
                <h1 className="font-amiri font-bold text-[2.2rem] sm:text-5xl lg:text-[3.6rem] text-[#0F382C] dark:text-[#F5EFE3] leading-[1.22] tracking-tight text-balance">
                  {displayedName}
                </h1>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-readex text-[#8A6C3D] dark:text-[#DFC7A5]">
                  <span className="font-cinzel tracking-[0.06em] font-semibold uppercase">
                    {displayedTranslit}
                  </span>
                  <span className="text-[#C5A880]/70" aria-hidden="true">
                    ✦
                  </span>
                  <span className="font-medium text-[#7A6440] dark:text-[#E5D3B5]">
                    {lang === 'ar'
                      ? 'حَفِظَهُ اللَّهُ وَنَفَعَ بِعُلُومِهِ'
                      : 'May Allah preserve him'}
                  </span>
                </div>
              </div>

              {/* Crisp Hairline-Ruled Scholarly Role Statement (High Contrast Light & Dark) */}
              <div className="border-y border-[#DCCDB6] dark:border-[#244A3D] py-3 sm:py-3.5 max-w-2xl">
                <p className="font-readex text-sm sm:text-base text-[#0F382C] dark:text-[#F2EBDE] font-semibold leading-relaxed">
                  {displayedTitle}
                </p>
              </div>

              {/* Scholarly Bio Prose */}
              <p className="font-naskh text-[#2F3833] dark:text-[#D2DBD6] text-[1.02rem] sm:text-lg leading-[2.05] sm:leading-[2.2] max-w-2xl text-start">
                {displayedBio}
              </p>
            </div>

            {/* Action Cluster: 2x2 balanced grid on mobile, sleek flex row on desktop */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              <button
                onClick={() => onNavigate('library')}
                className="min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-6 py-3 sm:py-3.5 rounded-xl bg-[#0F382C] hover:bg-[#174F3E] text-[#FDFBF7] font-readex text-xs sm:text-sm font-bold shadow-sm transition border border-[#0F382C] dark:bg-[#1A5A46] dark:hover:bg-[#237158] dark:border-[#C5A880]/55 group whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4 text-[#DFC7A5] shrink-0" />
                <span className="truncate">{t('explore_library')}</span>
                <ArrowIcon className="w-3.5 h-3.5 text-[#DFC7A5] shrink-0 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition-transform" />
              </button>

              <button
                onClick={() => onNavigate('audios')}
                className="min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-6 py-3 sm:py-3.5 rounded-xl bg-[#C5A880] hover:bg-[#D8BF9B] text-[#0B231C] font-readex text-xs sm:text-sm font-bold shadow-xs transition whitespace-nowrap"
              >
                <Headphones className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('listen_audios')}</span>
              </button>

              <button
                onClick={() => onNavigate('poetry')}
                className="min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-3 sm:py-3.5 rounded-xl bg-white/90 hover:bg-[#F3ECE0] text-[#0F382C] font-readex text-xs sm:text-sm font-semibold border border-[#DDD0BB] transition dark:bg-[#0D211B] dark:hover:bg-[#16382D] dark:border-[#2A5144] dark:text-[#F3ECE0] whitespace-nowrap"
              >
                <Feather className="w-4 h-4 text-[#A58455] dark:text-[#DFC7A5] shrink-0" />
                <span className="truncate">{t('read_poetry')}</span>
              </button>

              <button
                onClick={() => onNavigate('contact')}
                className="min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-3 sm:py-3.5 rounded-xl bg-white/90 hover:bg-[#F3ECE0] text-[#6E5938] font-readex text-xs sm:text-sm font-semibold border border-[#DDD0BB] transition dark:bg-[#0D211B] dark:hover:bg-[#16382D] dark:border-[#2A5144] dark:text-[#E2CBA8] whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4 text-[#A58455] dark:text-[#DFC7A5] shrink-0" />
                <span className="truncate">{lang === 'ar' ? 'طرح سؤال' : 'Ask Question'}</span>
              </button>
            </div>
          </div>

          {/* Showcase Column: Emerald Manuscript Folio + Venue Card (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-5">
            {/* Feature Card 1: Deep Emerald Illuminated Poetry Folio */}
            <div className="relative rounded-3xl bg-gradient-to-br from-[#0F382C] via-[#0C2D23] to-[#081E17] dark:from-[#103026] dark:via-[#0B221B] dark:to-[#071712] border border-[#C5A880]/45 p-5 sm:p-7 shadow-[0_18px_42px_-20px_rgba(8,28,22,0.5)] overflow-hidden flex-1 flex flex-col justify-between">
              {/* Inner Illuminated Hairline Frame */}
              <div className="pointer-events-none absolute inset-2.5 rounded-[1.15rem] border border-[#C5A880]/20" />
              <div className="pointer-events-none absolute top-4 left-4 text-[#C5A880]/30 font-amiri text-sm select-none">
                ۞
              </div>
              <div className="pointer-events-none absolute top-4 right-4 text-[#C5A880]/30 font-amiri text-sm select-none">
                ۞
              </div>
              <div className="pointer-events-none absolute bottom-4 left-4 text-[#C5A880]/30 font-amiri text-sm select-none">
                ۞
              </div>
              <div className="pointer-events-none absolute bottom-4 right-4 text-[#C5A880]/30 font-amiri text-sm select-none">
                ۞
              </div>

              {/* Subtle Top Glow */}
              <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-36 rounded-full bg-[#C5A880]/15 blur-2xl" />

              <div className="relative z-10 flex flex-col h-full justify-between gap-4">
                {/* Folio Header */}
                <div className="flex items-center justify-between gap-3 border-b border-[#C5A880]/25 pb-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="shrink-0 opacity-95">
                      <IslamicSeal size="sm" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-readex font-bold text-[#E5CEAB] uppercase tracking-wider truncate">
                        <Feather className="w-3.5 h-3.5 text-[#DFC7A5] shrink-0" />
                        <span className="truncate">
                          {lang === 'ar' ? 'درّة من المنظومات' : 'Featured Didactic Poem'}
                        </span>
                      </div>
                      {spotlightPoem && (
                        <p className="text-[11px] font-readex text-[#BFD0C8] truncate mt-0.5">
                          {spotlightPoem.meter
                            ? translateMeter(spotlightPoem.meter)
                            : translateCategory(spotlightPoem.category)}
                        </p>
                      )}
                    </div>
                  </div>
                  {spotlightPoem?.year && (
                    <span className="text-[11px] font-readex text-[#DFC7A5] shrink-0 tabular-nums">
                      {spotlightPoem.year}
                    </span>
                  )}
                </div>

                {/* Folio Body */}
                {isLoadingPoems && !spotlightPoem ? (
                  <div className="space-y-3 py-5 animate-pulse">
                    <div className="h-5 w-3/4 rounded bg-[#1D4A3C]" />
                    <div className="h-3.5 w-full rounded bg-[#173B30]" />
                    <div className="h-24 rounded-2xl bg-[#071A14]/70 border border-[#C5A880]/15" />
                  </div>
                ) : spotlightPoem ? (
                  <div className="space-y-4 flex-1 flex flex-col justify-center">
                    <div className="space-y-1.5">
                      <h2 className="font-amiri font-bold text-xl sm:text-2xl text-[#FAF5EB] leading-snug">
                        {spotlightPoem.title}
                      </h2>
                      <p className="text-xs font-readex text-[#C7D5CE] leading-relaxed line-clamp-2">
                        {spotlightPoem.summary || translateCategory(spotlightPoem.category)}
                      </p>
                    </div>

                    {/* Two-Hemistich Verse Plaque */}
                    {spotlightPoem.verses && spotlightPoem.verses.length > 0 ? (
                      <div
                        dir="rtl"
                        className="bg-[#061812]/60 text-[#FAF5EB] p-4 sm:p-5 rounded-2xl border border-[#C5A880]/25 space-y-2.5 font-amiri text-[1.05rem] sm:text-lg text-center leading-loose"
                      >
                        {spotlightPoem.verses.slice(0, 2).map((verse, idx, arr) => (
                          <p
                            key={`${spotlightPoem.id}-verse-${verse.number ?? idx}`}
                            className={
                              idx === 0 && arr.length > 1
                                ? 'border-b border-[#C5A880]/20 pb-2.5'
                                : idx > 0
                                ? 'text-[#E3CAA6]'
                                : ''
                            }
                          >
                            {verse.sadr}{' '}
                            <span className="text-[#C5A880] mx-1.5 select-none">۞</span>{' '}
                            {verse.ajuz}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <div className="bg-[#061812]/60 text-[#E3CAA6] p-5 rounded-2xl border border-[#C5A880]/25 text-center font-readex text-xs leading-relaxed">
                        {lang === 'ar'
                          ? 'الأبيات النصية متاحة للمطالعة داخل صفحة الديوان'
                          : 'Full verses are available to read inside the Poetry Diwan'}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-xs font-readex text-[#C7D5CE]">
                      {lang === 'ar'
                        ? 'لا توجد منظومات منشورة في الديوان حالياً.'
                        : 'No didactic poems are currently published in the Diwan.'}
                    </p>
                    <button
                      onClick={() => onNavigate('poetry')}
                      className="text-xs font-readex font-bold text-[#DFC7A5] hover:text-[#FAF5EB] inline-flex items-center gap-1.5 transition"
                    >
                      <span>{t('read_poetry')}</span>
                      <ArrowIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Folio Footer Controls */}
                {spotlightPoem && (
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#C5A880]/20">
                    <button
                      onClick={() =>
                        onOpenPoem ? onOpenPoem(spotlightPoem.id) : onNavigate('poetry')
                      }
                      className="text-xs font-readex font-bold text-[#E5CEAB] hover:text-[#FFFFFF] flex items-center gap-1.5 transition whitespace-nowrap"
                    >
                      <span>
                        {lang === 'ar' ? 'قراءة المنظومة كاملة' : 'Read Full Poem'}
                      </span>
                      <ArrowIcon className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-[#C7D5CE] font-readex tabular-nums">
                        {spotlightPoem.totalVerses || spotlightPoem.verses?.length || 0}{' '}
                        {t('verses_count')}
                      </span>

                      {spotlightPoems.length > 1 && (
                        <div className="flex items-center gap-1 border-s border-[#C5A880]/25 ps-2">
                          <button
                            type="button"
                            onClick={handlePrevPoem}
                            aria-label={lang === 'ar' ? 'المنظومة السابقة' : 'Previous poem'}
                            className="w-7 h-7 rounded-lg bg-[#0A251D] border border-[#C5A880]/30 hover:bg-[#174335] text-[#F3ECE0] flex items-center justify-center transition"
                          >
                            <PrevIcon className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-[10.5px] font-readex text-[#DFC7A5] min-w-[26px] text-center tabular-nums">
                            {safeSpotlightIndex + 1}/{spotlightPoems.length}
                          </span>
                          <button
                            type="button"
                            onClick={handleNextPoem}
                            aria-label={lang === 'ar' ? 'المنظومة التالية' : 'Next poem'}
                            className="w-7 h-7 rounded-lg bg-[#0A251D] border border-[#C5A880]/30 hover:bg-[#174335] text-[#F3ECE0] flex items-center justify-center transition"
                          >
                            <NextIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Feature Card 2: Compact Teaching Circle & Venue */}
            <div className="rounded-2xl bg-white/95 dark:bg-[#0D211B] border border-[#E0D3BE] dark:border-[#244A3D] p-5 shadow-xs space-y-3.5">
              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-readex font-bold text-[#0F382C] dark:text-[#DFC7A5] uppercase tracking-wider border-b border-[#EAE0D0] dark:border-[#204236] pb-2.5">
                <Compass className="w-4 h-4 text-[#A58455] dark:text-[#DFC7A5] shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'مقرّ الدرس والمجالس الحضورية'
                    : 'Physical Teaching Circle'}
                </span>
              </div>

              <div className="space-y-2.5 text-xs font-readex">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#A58455] dark:text-[#DFC7A5] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-bold text-[#0F382C] dark:text-[#F3ECE0] block">
                      {lang === 'ar' ? 'مركز الإمام سيبويه' : 'Markaz Al-Imām Sībawayh'}
                    </span>
                    <span className="text-[#505A54] dark:text-[#C5D1CA] leading-relaxed block mt-0.5">
                      {displayedLocation}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#A58455] dark:text-[#DFC7A5] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-bold text-[#0F382C] dark:text-[#F3ECE0] block">
                      {lang === 'ar' ? 'المواعيد الأسبوعية' : 'Weekly Schedule'}
                    </span>
                    <span className="text-[#505A54] dark:text-[#C5D1CA] leading-relaxed block mt-0.5">
                      {displayedSchedule}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => onNavigate('schedule')}
                className="w-full py-2.5 px-4 rounded-xl bg-[#F4EFE6] hover:bg-[#EAE1D1] text-[#0F382C] text-xs font-readex font-bold transition flex items-center justify-center gap-1.5 border border-[#E6DAC7] dark:bg-[#132E25] dark:hover:bg-[#1B4033] dark:text-[#F3ECE0] dark:border-[#2A5144]"
              >
                <Calendar className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5] shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'تفاصيل الحلقات والأكاديمية الافتراضية'
                    : 'View Schedule & Virtual Academy'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* 3. Unified Four-Pillar Live Archive Ledger */}
        <div className="rounded-3xl bg-white/95 dark:bg-[#0D211B] border border-[#E0D3BE] dark:border-[#244A3D] shadow-[0_8px_28px_-16px_rgba(15,56,44,0.14)] overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4">
            {pillars.map((pillar, idx) => {
              const Icon = pillar.icon;
              // Crisp hairline dividers across 2x2 mobile & 1x4 desktop without double borders
              const dividerClasses = [
                idx === 0
                  ? 'border-b border-e lg:border-b-0 border-[#E8DCC9] dark:border-[#1E3F34]'
                  : '',
                idx === 1
                  ? 'border-b lg:border-b-0 lg:border-e border-[#E8DCC9] dark:border-[#1E3F34]'
                  : '',
                idx === 2
                  ? 'border-e border-[#E8DCC9] dark:border-[#1E3F34]'
                  : ''
              ].join(' ');

              return (
                <button
                  key={pillar.key}
                  type="button"
                  onClick={() => onNavigate(pillar.key)}
                  className={`p-5 sm:p-7 text-center hover:bg-[#FAF5EC] dark:hover:bg-[#122C23] transition group flex flex-col items-center justify-center ${dividerClasses}`}
                >
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-[#A58455] dark:text-[#DFC7A5] mb-2 group-hover:scale-110 transition-transform" />
                  <div className="font-amiri font-bold text-3xl sm:text-5xl text-[#0F382C] dark:text-[#F5EFE3] tabular-nums leading-none mb-1.5">
                    {pillar.value}
                  </div>
                  <div className="text-xs sm:text-sm font-readex text-[#8A6C3D] dark:text-[#DFC7A5] font-bold">
                    {pillar.label}
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#555F59] dark:text-[#B5C4BC] font-readex mt-1 leading-snug line-clamp-1 sm:line-clamp-none">
                    {pillar.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
