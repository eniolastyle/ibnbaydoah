import React, { useState, useEffect, useMemo } from 'react';
import { Poem, PoemVerse } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { Pagination } from './Pagination';
import { getShareableUrl, copyShareUrl } from '../utils/routing';
import {
  Copy,
  Check,
  Search,
  ArrowRight,
  Share2,
  ScrollText,
  LayoutList,
  EyeOff,
  Eye,
  CheckCircle2,
  Circle,
  Hash,
  X,
} from 'lucide-react';

interface PoetryViewerProps {
  poem: Poem;
  onBack?: () => void;
}

type ReaderMode = 'sheet' | 'cards' | 'memorize';
type HideTarget = 'ajuz' | 'sadr' | 'both';
type FontScale = 'normal' | 'large' | 'xlarge';

const READER_MODE_KEY = 'ibnbaydoah_poem_reader_mode';
const FONT_SIZE_KEY = 'ibnbaydoah_poem_font_size';
const TASHKEEL_KEY = 'ibnbaydoah_poem_show_tashkeel';
const SHOW_NUMS_KEY = 'ibnbaydoah_poem_show_numbers';

function readReaderMode(): ReaderMode {
  if (typeof window === 'undefined') return 'sheet';
  try {
    const val = window.localStorage.getItem(READER_MODE_KEY);
    if (val === 'cards' || val === 'memorize' || val === 'sheet') return val;
    return 'sheet';
  } catch {
    return 'sheet';
  }
}

function readFontScale(): FontScale {
  if (typeof window === 'undefined') return 'large';
  try {
    const val = window.localStorage.getItem(FONT_SIZE_KEY);
    if (val === 'normal' || val === 'large' || val === 'xlarge') return val;
    return 'large';
  } catch {
    return 'large';
  }
}

function readBoolPref(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const val = window.localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

function stripTashkeel(text: string): string {
  return text.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
}

function getMemorizedKey(poemId: string) {
  return `ibnbaydoah_hifz_${poemId}`;
}

function readMemorizedSet(poemId: string): Set<number> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(getMemorizedKey(poemId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((n) => typeof n === 'number')) : new Set();
  } catch {
    return new Set();
  }
}

export const PoetryViewer: React.FC<PoetryViewerProps> = ({ poem, onBack }) => {
  const { lang, t, translateMeter, translateCategory } = useLanguage();
  const [readerMode, setReaderMode] = useState<ReaderMode>(() => readReaderMode());
  const [fontSize, setFontSize] = useState<FontScale>(() => readFontScale());
  const [showTashkeel, setShowTashkeel] = useState<boolean>(() => readBoolPref(TASHKEEL_KEY, true));
  const [showNumbers, setShowNumbers] = useState<boolean>(() => readBoolPref(SHOW_NUMS_KEY, true));
  const [hideTarget, setHideTarget] = useState<HideTarget>('ajuz');
  const [revealedKeys, setRevealedKeys] = useState<Set<number>>(new Set());
  const [memorizedSet, setMemorizedSet] = useState<Set<number>>(() => readMemorizedSet(poem.id));
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [allCopied, setAllCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedVerse, setFocusedVerse] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 15;

  useEffect(() => {
    setCurrentPage(1);
    setRevealedKeys(new Set());
    setMemorizedSet(readMemorizedSet(poem.id));
  }, [poem.id]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  const setAndSaveMode = (mode: ReaderMode) => {
    setReaderMode(mode);
    setRevealedKeys(new Set());
    try {
      window.localStorage.setItem(READER_MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const setAndSaveFontSize = (size: FontScale) => {
    setFontSize(size);
    try {
      window.localStorage.setItem(FONT_SIZE_KEY, size);
    } catch {
      // Ignore storage errors
    }
  };

  const toggleTashkeel = () => {
    setShowTashkeel((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(TASHKEEL_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const toggleNumbers = () => {
    setShowNumbers((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SHOW_NUMS_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const toggleMemorizedVerse = (verseNum: number) => {
    setMemorizedSet((prev) => {
      const next = new Set(prev);
      if (next.has(verseNum)) {
        next.delete(verseNum);
      } else {
        next.add(verseNum);
      }
      try {
        window.localStorage.setItem(getMemorizedKey(poem.id), JSON.stringify(Array.from(next)));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const toggleReveal = (verseKey: number) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(verseKey)) {
        next.delete(verseKey);
      } else {
        next.add(verseKey);
      }
      return next;
    });
  };

  const formatText = (raw: string) => (showTashkeel ? raw : stripTashkeel(raw));

  const handleCopyVerse = (verse: PoemVerse, keyNum: number) => {
    const text = `${verse.sadr} ۞ ${verse.ajuz}\n[${poem.title} - ${t('verse_word')} ${verse.number}]`;
    navigator.clipboard.writeText(text);
    setCopiedIndex(keyNum);
    setTimeout(() => setCopiedIndex((prev) => (prev === keyNum ? null : prev)), 2000);
  };

  const trimmedIntro = (poem.intro || '').trim();
  const trimmedOutro = (poem.outro || '').trim();

  const handleCopyEntirePoem = () => {
    const header = `${poem.title}\n${translateMeter(poem.meter)} — ${t('poem_by_author')}\n\n`;
    const introBlock = trimmedIntro ? `${trimmedIntro}\n\n` : '';
    const body = poem.verses
      .map((v) => `${v.sadr} ۞ ${v.ajuz}`)
      .join('\n');
    const outroBlock = trimmedOutro ? `\n\n${trimmedOutro}` : '';
    navigator.clipboard.writeText(header + introBlock + body + outroBlock);
    setAllCopied(true);
    setTimeout(() => setAllCopied(false), 2200);
  };

  const filteredVerses = useMemo(
    () =>
      poem.verses.filter((v) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        const plainSadr = stripTashkeel(v.sadr).toLowerCase();
        const plainAjuz = stripTashkeel(v.ajuz).toLowerCase();
        return (
          v.sadr.toLowerCase().includes(q) ||
          v.ajuz.toLowerCase().includes(q) ||
          plainSadr.includes(q) ||
          plainAjuz.includes(q) ||
          String(v.number) === q
        );
      }),
    [poem.verses, searchQuery]
  );

  const totalPages = Math.max(1, Math.ceil(filteredVerses.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedVerses = filteredVerses.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const getFontSizeClass = () => {
    switch (fontSize) {
      case 'normal':
        return 'text-base sm:text-lg leading-[2.1]';
      case 'large':
        return 'text-lg sm:text-2xl leading-[2.25]';
      case 'xlarge':
        return 'text-xl sm:text-3xl leading-[2.5]';
    }
  };

  const isAllRevealed =
    filteredVerses.length > 0 &&
    filteredVerses.every((v, idx) => revealedKeys.has(v.number || idx + 1));

  const revealAll = () => {
    setRevealedKeys(new Set(filteredVerses.map((v, idx) => v.number || idx + 1)));
  };

  const hideAll = () => {
    setRevealedKeys(new Set());
  };

  const memorizedCount = poem.verses.filter((v, idx) =>
    memorizedSet.has(v.number || idx + 1)
  ).length;
  const memorizedPct =
    poem.verses.length > 0 ? Math.round((memorizedCount / poem.verses.length) * 100) : 0;

  return (
    <div className="bg-[#FDFBF7] rounded-2xl border border-[#DFD2BC] shadow-sm overflow-hidden dark:bg-[#081511]">
      {/* Compact Editorial Header */}
      <div className="bg-[#0F382C] text-[#FDFBF7] px-5 py-5 sm:px-7 sm:py-6 relative overflow-hidden">
        <div className="absolute inset-0 bg-arabesque-dark opacity-25 pointer-events-none" />

        <div className="relative z-10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-[#DFC7A5] hover:text-white transition font-readex text-xs font-semibold"
              >
                <ArrowRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
                <span>{t('back_to_poetry')}</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyEntirePoem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-[#C5A880]/30 text-[#DFC7A5] hover:text-white transition font-readex text-xs font-medium whitespace-nowrap"
              >
                {allCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span className="text-emerald-200">{lang === 'ar' ? 'نُسخت القصيدة' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'نسخ المنظومة' : 'Copy all'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  const ok = await copyShareUrl(getShareableUrl({ tab: 'poetry', itemId: poem.id }));
                  if (ok) {
                    setLinkCopied(true);
                    setTimeout(() => setLinkCopied(false), 2200);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-[#C5A880]/30 text-[#DFC7A5] hover:text-white transition font-readex text-xs font-medium whitespace-nowrap"
              >
                {linkCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{t('share')}</span>
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-readex text-[#DFC7A5]/90">
              <span>{translateMeter(poem.meter)}</span>
              <span aria-hidden="true">·</span>
              <span>{translateCategory(poem.category)}</span>
              {poem.year && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{poem.year}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {poem.totalVerses} {t('poem_verses_total')}
              </span>
            </div>
            <h2 className="font-amiri font-bold text-2xl sm:text-3xl text-[#FDFBF7]">
              {poem.title}
            </h2>
            {poem.summary && (
              <p className="text-[#DFC7A5]/85 text-xs sm:text-sm font-naskh max-w-3xl leading-relaxed">
                {poem.summary}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Creative Display & Reading Toolbar */}
      <div className="bg-[#F4EFE6] border-b border-[#E0D4C1] px-4 py-3 sm:px-6 space-y-2.5 font-readex dark:bg-[#122B23] dark:border-[#264D40]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Display Mode Segmented Switcher */}
          <div
            className="inline-flex items-center rounded-xl bg-white p-1 border border-[#E0D4C1] dark:bg-[#0D211B] dark:border-[#264D40]"
            role="group"
            aria-label={lang === 'ar' ? 'وضع القراءة' : 'Reading mode'}
          >
            <button
              type="button"
              onClick={() => setAndSaveMode('sheet')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition whitespace-nowrap ${
                readerMode === 'sheet'
                  ? 'bg-[#0F382C] text-[#FDFBF7] font-semibold dark:bg-[#195442]'
                  : 'text-[#0F382C] hover:bg-[#FAF6EE] dark:hover:bg-[#16362C] dark:text-[#F3ECE0]'
              }`}
              aria-pressed={readerMode === 'sheet'}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'صفحة واحدة' : 'Full Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAndSaveMode('cards')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition whitespace-nowrap ${
                readerMode === 'cards'
                  ? 'bg-[#0F382C] text-[#FDFBF7] font-semibold dark:bg-[#195442]'
                  : 'text-[#0F382C] hover:bg-[#FAF6EE] dark:hover:bg-[#16362C] dark:text-[#F3ECE0]'
              }`}
              aria-pressed={readerMode === 'cards'}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'بطاقات' : 'Cards'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAndSaveMode('memorize')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition whitespace-nowrap ${
                readerMode === 'memorize'
                  ? 'bg-[#0F382C] text-[#FDFBF7] font-semibold dark:bg-[#195442]'
                  : 'text-[#0F382C] hover:bg-[#FAF6EE] dark:hover:bg-[#16362C] dark:text-[#F3ECE0]'
              }`}
              aria-pressed={readerMode === 'memorize'}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الحفظ' : 'Memorize'}</span>
            </button>
          </div>

          {/* Search Verses */}
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('search_verses_placeholder')}
              className="w-full ps-8 pe-8 py-1.5 text-xs bg-white rounded-xl border border-[#E0D4C1] focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 text-[#1E1E1E] dark:bg-[#0D211B] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute end-2 top-1/2 -translate-y-1/2 text-[#8C6D3B] hover:text-[#0F382C] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                aria-label={t('clear_btn')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Compact reading controls: Tashkeel, Verse Numbers, Font Size */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTashkeel}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition whitespace-nowrap ${
                showTashkeel
                  ? 'bg-[#0F382C] text-[#FDFBF7] border-[#0F382C] dark:border-[#C5A880]/60 dark:bg-[#195442]'
                  : 'bg-white text-[#0F382C] border-[#E0D4C1] hover:bg-[#FAF6EE] dark:bg-[#0D211B] dark:hover:bg-[#16362C] dark:border-[#264D40] dark:text-[#F3ECE0]'
              }`}
              title={lang === 'ar' ? 'إظهار / إخفاء التشكيل' : 'Toggle diacritics (Tashkeel)'}
            >
              {lang === 'ar' ? 'التشكيل' : 'Diacritics'}
            </button>

            {readerMode !== 'cards' && (
              <button
                type="button"
                onClick={toggleNumbers}
                className={`p-1.5 rounded-lg border text-xs transition ${
                  showNumbers
                    ? 'bg-[#0F382C] text-[#FDFBF7] border-[#0F382C] dark:border-[#C5A880]/60 dark:bg-[#195442]'
                    : 'bg-white text-[#0F382C] border-[#E0D4C1] hover:bg-[#FAF6EE] dark:bg-[#0D211B] dark:hover:bg-[#16362C] dark:border-[#264D40] dark:text-[#F3ECE0]'
                }`}
                title={lang === 'ar' ? 'إظهار / إخفاء أرقام الأبيات' : 'Toggle verse numbers'}
                aria-label={lang === 'ar' ? 'إظهار / إخفاء أرقام الأبيات' : 'Toggle verse numbers'}
              >
                <Hash className="w-3.5 h-3.5" />
              </button>
            )}

            <div className="inline-flex rounded-lg border border-[#E0D4C1] bg-white p-0.5 dark:bg-[#0D211B] dark:border-[#264D40]">
              {(['normal', 'large', 'xlarge'] as FontScale[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setAndSaveFontSize(sz)}
                  className={`px-2 py-1 text-[11px] rounded font-medium transition ${
                    fontSize === sz
                      ? 'bg-[#0F382C] text-white font-semibold dark:bg-[#195442]'
                      : 'text-[#0F382C] hover:bg-[#F4EFE6] dark:hover:bg-[#173A2F] dark:text-[#F3ECE0]'
                  }`}
                >
                  {sz === 'normal' ? t('font_normal') : sz === 'large' ? t('font_large') : t('font_grand')}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Memorization (Hifz) Controls Sub-Bar */}
        {readerMode === 'memorize' && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#E0D4C1]/80 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[#8C6D3B] font-medium me-1 dark:text-[#DFC7A5]">
                {lang === 'ar' ? 'إخفاء:' : 'Hide:'}
              </span>
              {(
                [
                  { id: 'ajuz', ar: 'العجز', en: "Al-'Ajuz" },
                  { id: 'sadr', ar: 'الصدر', en: 'Al-Sadr' },
                  { id: 'both', ar: 'الشطرين', en: 'Both' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setHideTarget(opt.id);
                    setRevealedKeys(new Set());
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition ${
                    hideTarget === opt.id
                      ? 'bg-[#0F382C] text-[#FDFBF7] border-[#0F382C] dark:border-[#C5A880]/60 dark:bg-[#195442]'
                      : 'bg-white text-[#0F382C] border-[#E0D4C1] hover:bg-[#FAF6EE] dark:bg-[#0D211B] dark:hover:bg-[#16362C] dark:border-[#264D40] dark:text-[#F3ECE0]'
                  }`}
                >
                  {lang === 'ar' ? opt.ar : opt.en}
                </button>
              ))}
              <button
                type="button"
                onClick={isAllRevealed ? hideAll : revealAll}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E0D4C1] text-[#0F382C] hover:bg-[#FAF6EE] ms-1 dark:bg-[#0D211B] dark:hover:bg-[#16362C] dark:border-[#264D40] dark:text-[#F3ECE0]"
              >
                {isAllRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>
                  {isAllRevealed
                    ? lang === 'ar'
                      ? 'إخفاء الكل'
                      : 'Hide all'
                    : lang === 'ar'
                    ? 'إظهار الكل'
                    : 'Reveal all'}
                </span>
              </button>
            </div>

            {/* Quiet Hifz progress */}
            <div className="flex items-center gap-2 text-[#0F382C] tabular-nums dark:text-[#F3ECE0]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
              <span className="font-medium">
                {lang === 'ar'
                  ? `المحفوظ: ${memorizedCount} / ${poem.verses.length} (${memorizedPct}%)`
                  : `Memorized: ${memorizedCount} / ${poem.verses.length} (${memorizedPct}%)`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="p-4 sm:p-8 max-w-5xl mx-auto">
        {filteredVerses.length === 0 ? (
          <div className="text-center py-12 text-[#8C6D3B] font-naskh dark:text-[#DFC7A5]">
            {t('no_verses_found')}
          </div>
        ) : readerMode === 'sheet' ? (
          /* ================= 1. UNIFIED MANUSCRIPT / DIWAN SHEET (ALL VERSES ON ONE CARD) ================= */
          <div className="bg-[#FBF8F1] dark:bg-[#0B1E18] rounded-2xl border border-[#D4C2A3] dark:border-[#2A5144] p-2 sm:p-3 shadow-xs">
            <div className="rounded-xl border border-[#D4C2A3]/70 dark:border-[#C5A880]/25 px-4 py-7 sm:px-10 sm:py-10 bg-[#FCF9F3] dark:bg-[#0D211B]">
              {/* Classical Diwan Title Cartouche */}
              <div className="text-center pb-6 mb-6 border-b border-[#E3D5BE] space-y-1.5">
                <div className="font-amiri text-sm text-[#8C6D3B] dark:text-[#DFC7A5]">
                  بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيمِ
                </div>
                <h3 className="font-amiri font-bold text-2xl sm:text-3xl text-[#0F382C] dark:text-[#F3ECE0]">
                  {poem.title}
                </h3>
                <div className="text-xs font-readex text-[#8C6D3B] dark:text-[#DFC7A5]">
                  {translateMeter(poem.meter)}
                  <span className="mx-2 text-[#C5A880]">·</span>
                  <span className="tabular-nums">
                    {filteredVerses.length} {t('verses_count')}
                  </span>
                </div>
              </div>

              {/* Optional Plain-Text Intro Note (above verses) */}
              {trimmedIntro && (
                <div
                  dir="rtl"
                  className="mb-6 pb-5 border-b border-[#EDE2CF] dark:border-[#204236] font-amiri text-sm sm:text-[15px] leading-[1.95] text-[#6E5C42] dark:text-[#B6C5BD] text-right whitespace-pre-line select-text"
                >
                  {trimmedIntro}
                </div>
              )}

              {/* Continuous All-Bayt Aligned Table-Like Grid preserving Sadr & Ajuz */}
              <div dir="rtl" className="space-y-1">
                {filteredVerses.map((verse, idx) => {
                  const verseKey = verse.number || idx + 1;
                  const isCopied = copiedIndex === verseKey;

                  return (
                    <div
                      key={verseKey}
                      className="group relative py-2.5 sm:py-3 px-2 sm:px-4 rounded-lg hover:bg-[#F4EFE4]/80 dark:hover:bg-[#132E25] transition border-b border-[#EDE2CF]/70 dark:border-[#204236] last:border-b-0"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-y-1 md:gap-x-5">
                        {/* Verse Margin Number */}
                        {showNumbers ? (
                          <div className="flex md:block items-center justify-between md:w-8 text-center">
                            <span className="inline-block font-amiri text-xs sm:text-sm font-bold tabular-nums text-[#9B7D4E] dark:text-[#DFC7A5]">
                              {verse.number}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyVerse(verse, verseKey)}
                              className="md:hidden p-1 text-[#9B7D4E] hover:text-[#0F382C] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                              title={t('copy_verse')}
                              aria-label={t('copy_verse')}
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <div className="hidden md:block md:w-2" />
                        )}

                        {/* Al-Sadr (Right Hemistich) */}
                        <div
                          className={`font-amiri font-medium text-[#1C1A16] text-center md:text-right select-text dark:text-[#F3ECE0] ${getFontSizeClass()}`}
                        >
                          {formatText(verse.sadr)}
                        </div>

                        {/* Ornamental Center Divider ۞ */}
                        <div className="hidden md:flex items-center justify-center select-none text-[#C5A880] text-lg">
                          ۞
                        </div>

                        {/* Al-'Ajuz (Left Hemistich) */}
                        <div
                          className={`font-amiri font-medium text-[#1C1A16] text-center md:text-left select-text dark:text-[#F3ECE0] ${getFontSizeClass()}`}
                        >
                          {formatText(verse.ajuz)}
                        </div>

                        {/* Quiet hover copy button on desktop */}
                        <button
                          type="button"
                          onClick={() => handleCopyVerse(verse, verseKey)}
                          className="hidden md:flex w-7 h-7 items-center justify-center rounded-md text-[#9B7D4E] hover:text-[#0F382C] hover:bg-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition dark:hover:bg-[#153128] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                          title={t('copy_verse')}
                          aria-label={t('copy_verse')}
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Optional Plain-Text Outro Note (below verses) */}
              {trimmedOutro && (
                <div
                  dir="rtl"
                  className="mt-6 pt-5 border-t border-[#EDE2CF] dark:border-[#204236] font-amiri text-sm sm:text-[15px] leading-[1.95] text-[#6E5C42] dark:text-[#B6C5BD] text-right whitespace-pre-line select-text"
                >
                  {trimmedOutro}
                </div>
              )}

              {/* Colophon */}
              <div className="pt-6 mt-6 border-t border-[#E3D5BE] dark:border-[#204236] text-center font-amiri text-sm text-[#8C6D3B] dark:text-[#DFC7A5]">
                تَمَّتِ المَنْظُومَةُ بِحَمْدِ اللهِ
              </div>
            </div>
          </div>
        ) : readerMode === 'memorize' ? (
          /* ================= 2. MEMORIZATION (HIFZ) UNIFIED SHEET ================= */
          <div className="bg-[#FBF8F1] dark:bg-[#0B1E18] rounded-2xl border border-[#D4C2A3] dark:border-[#2A5144] p-2 sm:p-3 shadow-xs">
            <div className="rounded-xl border border-[#D4C2A3]/70 dark:border-[#C5A880]/25 px-4 py-6 sm:px-8 sm:py-8 bg-[#FCF9F3] dark:bg-[#0D211B]">
              <div className="text-center text-xs font-readex text-[#8C6D3B] mb-5 dark:text-[#DFC7A5]">
                {lang === 'ar'
                  ? 'اضغط على أي شطر مخفي لإظهاره، وعلّم البيت عند إتقان حفظه.'
                  : 'Tap any hidden hemistich to reveal it, and check off verses once memorized.'}
              </div>

              {/* Optional Plain-Text Intro Note (above verses) */}
              {trimmedIntro && (
                <div
                  dir="rtl"
                  className="mb-5 pb-4 border-b border-[#EDE2CF] dark:border-[#204236] font-amiri text-sm sm:text-[15px] leading-[1.95] text-[#6E5C42] dark:text-[#B6C5BD] text-right whitespace-pre-line select-text"
                >
                  {trimmedIntro}
                </div>
              )}

              <div dir="rtl" className="divide-y divide-[#EDE2CF] dark:divide-[#204236]">
                {filteredVerses.map((verse, idx) => {
                  const verseKey = verse.number || idx + 1;
                  const isRevealed = revealedKeys.has(verseKey);
                  const isMemorized = memorizedSet.has(verseKey);
                  const hideSadr = !isRevealed && (hideTarget === 'sadr' || hideTarget === 'both');
                  const hideAjuz = !isRevealed && (hideTarget === 'ajuz' || hideTarget === 'both');

                  return (
                    <div
                      key={verseKey}
                      className={`py-3 px-2 sm:px-3 transition rounded-lg ${
                        isMemorized ? 'bg-emerald-50/60' : ''
                      }`}
                    >
                      <div className="grid grid-cols-1 md:grid-cols-[auto_1fr_auto_1fr] items-center gap-y-2 md:gap-x-5">
                        {/* Check memorized + Verse number */}
                        <div className="flex items-center gap-2 md:w-14 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleMemorizedVerse(verseKey)}
                            className="text-emerald-700 hover:scale-110 transition dark:text-emerald-300"
                            title={
                              isMemorized
                                ? lang === 'ar'
                                  ? 'إلغاء التحديد كمحفوظ'
                                  : 'Unmark memorized'
                                : lang === 'ar'
                                ? 'تحديد كمحفوظ'
                                : 'Mark as memorized'
                            }
                          >
                            {isMemorized ? (
                              <CheckCircle2 className="w-4.5 h-4.5" />
                            ) : (
                              <Circle className="w-4.5 h-4.5 text-[#C5A880]" />
                            )}
                          </button>
                          {showNumbers && (
                            <span className="font-amiri text-xs sm:text-sm font-bold tabular-nums text-[#9B7D4E] dark:text-[#DFC7A5]">
                              {verse.number}
                            </span>
                          )}
                        </div>

                        {/* Sadr */}
                        <button
                          type="button"
                          onClick={() =>
                            (hideTarget === 'sadr' || hideTarget === 'both') &&
                            toggleReveal(verseKey)
                          }
                          className={`text-center md:text-right font-amiri font-medium rounded-lg px-3 py-1.5 transition ${getFontSizeClass()} ${
                            hideSadr
                              ? 'bg-[#EFE6D5] dark:bg-[#17382D] text-transparent select-none hover:bg-[#E7DBC5] dark:hover:bg-[#1E473A] cursor-pointer relative'
                              : hideTarget === 'sadr' || hideTarget === 'both'
                              ? 'text-[#1C1A16] hover:bg-[#F4EFE4] cursor-pointer dark:text-[#F3ECE0]'
                              : 'text-[#1C1A16] cursor-default dark:text-[#F3ECE0]'
                          }`}
                        >
                          {hideSadr && (
                            <span className="absolute inset-0 flex items-center justify-center text-xs font-readex text-[#8C6D3B] select-none dark:text-[#DFC7A5]">
                              {lang === 'ar' ? 'اضغط لإظهار الصدر' : 'Tap to reveal'}
                            </span>
                          )}
                          <span>{formatText(verse.sadr)}</span>
                        </button>

                        {/* Divider */}
                        <div className="hidden md:flex items-center justify-center select-none text-[#C5A880] text-lg">
                          ۞
                        </div>

                        {/* Ajuz */}
                        <button
                          type="button"
                          onClick={() =>
                            (hideTarget === 'ajuz' || hideTarget === 'both') &&
                            toggleReveal(verseKey)
                          }
                          className={`text-center md:text-left font-amiri font-medium rounded-lg px-3 py-1.5 transition ${getFontSizeClass()} ${
                            hideAjuz
                              ? 'bg-[#EFE6D5] dark:bg-[#17382D] text-transparent select-none hover:bg-[#E7DBC5] dark:hover:bg-[#1E473A] cursor-pointer relative'
                              : hideTarget === 'ajuz' || hideTarget === 'both'
                              ? 'text-[#1C1A16] hover:bg-[#F4EFE4] cursor-pointer dark:text-[#F3ECE0]'
                              : 'text-[#1C1A16] cursor-default dark:text-[#F3ECE0]'
                          }`}
                        >
                          {hideAjuz && (
                            <span className="absolute inset-0 flex items-center justify-center text-xs font-readex text-[#8C6D3B] select-none dark:text-[#DFC7A5]">
                              {lang === 'ar' ? 'اضغط لإظهار العجز' : 'Tap to reveal'}
                            </span>
                          )}
                          <span>{formatText(verse.ajuz)}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {/* Optional Plain-Text Outro Note (below verses) */}
              {trimmedOutro && (
                <div
                  dir="rtl"
                  className="mt-5 pt-4 border-t border-[#EDE2CF] dark:border-[#204236] font-amiri text-sm sm:text-[15px] leading-[1.95] text-[#6E5C42] dark:text-[#B6C5BD] text-right whitespace-pre-line select-text"
                >
                  {trimmedOutro}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ================= 3. INDIVIDUAL VERSE CARDS VIEW (PAGINATED) ================= */
          <div className="space-y-3.5">
            {/* Optional Plain-Text Intro Note (above verses) */}
            {trimmedIntro && (
              <div
                dir="rtl"
                className="px-4 py-3.5 rounded-xl border border-[#E8DCC9] bg-[#FCF9F3] dark:bg-[#0D211B] dark:border-[#22473B] font-amiri text-sm sm:text-[15px] leading-[1.95] text-[#6E5C42] dark:text-[#B6C5BD] text-right whitespace-pre-line select-text"
              >
                {trimmedIntro}
              </div>
            )}

            {paginatedVerses.map((verse, idx) => {
              const verseKey = verse.number || (safePage - 1) * PAGE_SIZE + idx + 1;
              const isCopied = copiedIndex === verseKey;
              const isFocused = focusedVerse === verse.number;

              return (
                <div
                  key={verseKey}
                  onClick={() => setFocusedVerse(isFocused ? null : verse.number)}
                  className={`group relative p-4 sm:p-5 rounded-xl border transition cursor-pointer ${
                    isFocused
                      ? 'bg-[#0F382C]/5 border-[#0F382C] dark:bg-[#1B5744]/20 dark:border-[#C5A880]/60'
                      : 'bg-white hover:bg-[#FCF9F2] border-[#E8DCC9] hover:border-[#C5A880] dark:bg-[#0D211B] dark:border-[#22473B]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2 text-xs text-[#8C6D3B] dark:text-[#DFC7A5]">
                    <span className="font-amiri font-bold text-[#0F382C] tabular-nums dark:text-[#F3ECE0]">
                      {t('verse_word')} {verse.number}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyVerse(verse, verseKey);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF6EE] hover:bg-[#EFE7D8] text-[#0F382C] text-[11px] font-readex transition border border-[#E0D4C1] dark:bg-[#10261F] dark:hover:bg-[#1A4235] dark:border-[#264D40] dark:text-[#F3ECE0]"
                      title={t('copy_verse')}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                          <span className="text-emerald-800 font-medium dark:text-emerald-200">{t('verse_copied')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#8C6D3B] dark:text-[#DFC7A5]" />
                          <span>{t('copy_verse')}</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div
                    dir="rtl"
                    className={`grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-5 font-amiri text-[#1C1A16] text-center dark:text-[#F3ECE0] ${getFontSizeClass()}`}
                  >
                    <div className="text-center md:text-right font-medium px-1 select-text">
                      {formatText(verse.sadr)}
                    </div>
                    <div className="flex items-center justify-center select-none text-[#C5A880] text-lg">
                      ۞
                    </div>
                    <div className="text-center md:text-left font-medium px-1 select-text">
                      {formatText(verse.ajuz)}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Optional Plain-Text Outro Note (below verses) */}
            {trimmedOutro && (
              <div
                dir="rtl"
                className="px-4 py-3.5 rounded-xl border border-[#E8DCC9] bg-[#FCF9F3] dark:bg-[#0D211B] dark:border-[#22473B] font-amiri text-sm sm:text-[15px] leading-[1.95] text-[#6E5C42] dark:text-[#B6C5BD] text-right whitespace-pre-line select-text"
              >
                {trimmedOutro}
              </div>
            )}

            <Pagination
              currentPage={safePage}
              totalItems={filteredVerses.length}
              pageSize={PAGE_SIZE}
              onPageChange={(page) => {
                setCurrentPage(page);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </div>
        )}
      </div>

      {/* Quiet Footer Info */}
      <div className="bg-[#F4EFE6] border-t border-[#E0D4C1] px-4 py-3 text-center text-xs text-[#8C6D3B] font-readex dark:bg-[#122B23] dark:border-[#264D40] dark:text-[#DFC7A5]">
        <span>
          «{poem.title}» · {t('poem_by_author')}
        </span>
      </div>
    </div>
  );
};
