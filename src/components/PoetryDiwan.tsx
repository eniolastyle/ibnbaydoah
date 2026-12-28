import React, { useState, useEffect, useMemo } from 'react';
import { Poem } from '../types';
import { PoetryViewer } from './PoetryViewer';
import { useLanguage } from '../context/LanguageContext';
import { Pagination } from './Pagination';
import { getShareableUrl, copyShareUrl } from '../utils/routing';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Share2,
  Check,
  LayoutGrid,
  Table2,
  BookOpen,
  Feather,
  RotateCcw,
  ChevronDown,
  X,
} from 'lucide-react';

interface PoetryDiwanProps {
  poems: Poem[];
  initialPoemId?: string | null;
  onSelectPoem?: (poemId: string | null) => void;
  onClearInitialPoem?: () => void;
}

type ListDisplayMode = 'cards' | 'table';

const POETRY_VIEW_KEY = 'ibnbaydoah_poetry_view_mode';
const POETRY_PAGE_SIZE_KEY = 'ibnbaydoah_poetry_page_size';
const PAGE_SIZE_OPTIONS = [4, 8, 16, 32];

function readStoredViewMode(): ListDisplayMode {
  if (typeof window === 'undefined') return 'cards';
  try {
    return window.localStorage.getItem(POETRY_VIEW_KEY) === 'table' ? 'table' : 'cards';
  } catch {
    return 'cards';
  }
}

function readStoredPageSize(): number {
  if (typeof window === 'undefined') return 4;
  try {
    const raw = Number(window.localStorage.getItem(POETRY_PAGE_SIZE_KEY));
    if (PAGE_SIZE_OPTIONS.includes(raw) || raw === 999999) return raw;
    return 4;
  } catch {
    return 4;
  }
}

export const PoetryDiwan: React.FC<PoetryDiwanProps> = ({
  poems,
  initialPoemId = null,
  onSelectPoem,
  onClearInitialPoem,
}) => {
  const { lang, dir, t, translateMeter, translateCategory } = useLanguage();
  const [selectedPoemId, setSelectedPoemId] = useState<string | null>(initialPoemId);
  const [copiedPoemId, setCopiedPoemId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedMeter, setSelectedMeter] = useState<string>('all');
  const [displayMode, setDisplayMode] = useState<ListDisplayMode>(() => readStoredViewMode());
  const [pageSize, setPageSize] = useState<number>(() => readStoredPageSize());
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setSelectedPoemId(initialPoemId ?? null);
  }, [initialPoemId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, selectedMeter, poems.length]);

  const handleDisplayModeChange = (mode: ListDisplayMode) => {
    setDisplayMode(mode);
    try {
      window.localStorage.setItem(POETRY_VIEW_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
    try {
      window.localStorage.setItem(POETRY_PAGE_SIZE_KEY, String(size));
    } catch {
      // Ignore storage errors
    }
  };

  const uniqueCategories = useMemo(
    () => Array.from(new Set(poems.map((p) => p.category).filter(Boolean))),
    [poems]
  );

  const uniqueMeters = useMemo(
    () => Array.from(new Set(poems.map((p) => p.meter).filter(Boolean))),
    [poems]
  );

  const totalVersesAll = useMemo(
    () => poems.reduce((sum, p) => sum + (p.totalVerses || p.verses?.length || 0), 0),
    [poems]
  );

  const handleOpenPoem = (id: string) => {
    setSelectedPoemId(id);
    onSelectPoem?.(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClosePoem = () => {
    setSelectedPoemId(null);
    onClearInitialPoem?.();
    onSelectPoem?.(null);
  };

  const handleSharePoem = async (poemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await copyShareUrl(getShareableUrl({ tab: 'poetry', itemId: poemId }));
    if (ok) {
      setCopiedPoemId(poemId);
      setTimeout(() => setCopiedPoemId((prev) => (prev === poemId ? null : prev)), 2200);
    }
  };

  const filteredPoems = useMemo(
    () =>
      poems.filter((p) => {
        const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
        const matchesMeter = selectedMeter === 'all' || p.meter === selectedMeter;
        const q = searchQuery.trim().toLowerCase();
        const matchesSearch =
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.meter.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q);
        return matchesCat && matchesMeter && matchesSearch;
      }),
    [poems, selectedCategory, selectedMeter, searchQuery]
  );

  const hasActiveFilters =
    selectedCategory !== 'all' || selectedMeter !== 'all' || searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedMeter('all');
    setSearchQuery('');
  };

  const effectivePageSize =
    pageSize <= 0 || pageSize >= filteredPoems.length
      ? Math.max(filteredPoems.length, 1)
      : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredPoems.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startOffset = (safePage - 1) * effectivePageSize;
  const paginatedPoems = filteredPoems.slice(startOffset, startOffset + effectivePageSize);

  const selectedPoem = selectedPoemId
    ? poems.find((p) => p.id === selectedPoemId) || null
    : null;

  if (selectedPoem) {
    return <PoetryViewer poem={selectedPoem} onBack={handleClosePoem} />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Compact Header Card */}
      <div className="bg-[#0F382C] text-[#FDFBF7] rounded-2xl px-5 py-5 sm:px-7 sm:py-6 relative overflow-hidden shadow-sm">
        <div className="absolute inset-0 bg-arabesque-dark opacity-25 pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h2 className="font-amiri font-bold text-2xl sm:text-3xl text-[#FDFBF7] text-balance">
              {t('poetry_header_title')}
            </h2>
            <p className="font-naskh text-[#DFC7A5]/90 text-xs sm:text-sm leading-relaxed">
              {t('poetry_header_desc')}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-readex text-[#DFC7A5] shrink-0 whitespace-nowrap tabular-nums">
            <Feather className="w-3.5 h-3.5" />
            <span>
              {poems.length} {lang === 'ar' ? 'منظومة' : 'poems'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {totalVersesAll} {lang === 'ar' ? 'بيتاً' : 'verses'}
            </span>
          </div>
        </div>
      </div>

      {/* Clean Search, Dropdown Filters & Display Options Toolbar */}
      <div className="bg-white rounded-2xl border border-[#E8DCC9] p-3.5 sm:p-4 shadow-xs space-y-3 dark:bg-[#0D211B] dark:border-[#22473B]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          {/* Search */}
          <div className="relative md:col-span-6">
            <Search className="w-4 h-4 text-[#8C6D3B] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('poetry_search_placeholder')}
              className="w-full ps-10 pe-9 py-2.5 text-xs sm:text-sm rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 focus:border-[#0F382C] font-readex text-[#1E1E1E] dark:bg-[#081511] dark:border-[#264D40] dark:focus:border-[#C5A880] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8C6D3B] hover:text-[#0F382C] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                aria-label={t('clear_btn')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Meter dropdown */}
          <div className="relative md:col-span-3">
            <Feather className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <select
              value={selectedMeter}
              onChange={(e) => setSelectedMeter(e.target.value)}
              aria-label={lang === 'ar' ? 'البحر الشعري' : 'Poetic meter'}
              className="w-full ps-8 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            >
              <option value="all">{lang === 'ar' ? 'كل البحور' : 'All meters'}</option>
              {uniqueMeters.map((m) => (
                <option key={m} value={m}>
                  {translateMeter(m)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
          </div>

          {/* Category dropdown */}
          <div className="relative md:col-span-3">
            <BookOpen className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label={t('science_filter')}
              className="w-full ps-8 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            >
              <option value="all">{lang === 'ar' ? 'كل التصنيفات' : 'All categories'}</option>
              {uniqueCategories.map((c) => (
                <option key={c} value={c}>
                  {translateCategory(c)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
          </div>
        </div>

        {/* Utility strip: count + reset + per-page + view switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#EADFCB]/80 text-xs font-readex dark:border-[#204236]/80">
          <div className="flex items-center gap-3 text-[#8C6D3B] dark:text-[#DFC7A5]">
            <span className="tabular-nums">
              {lang === 'ar'
                ? `${filteredPoems.length} من ${poems.length} منظومة`
                : `${filteredPoems.length} of ${poems.length} poems`}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[#0F382C] hover:underline font-medium dark:text-[#F3ECE0]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{lang === 'ar' ? 'إعادة الضبط' : 'Reset'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-[#8C6D3B] dark:text-[#DFC7A5]">
              <span>{lang === 'ar' ? 'عرض:' : 'Show:'}</span>
              <select
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="rounded-lg border border-[#E0D4C1] bg-[#FDFBF7] px-2 py-1 text-xs font-latin font-semibold text-[#0F382C] focus:outline-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:text-[#F3ECE0]"
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                <option value={999999}>{lang === 'ar' ? 'الكل' : 'All'}</option>
              </select>
            </label>

            <div
              className="inline-flex items-center rounded-xl bg-[#F4EFE6] p-1 border border-[#E0D4C1] dark:bg-[#122B23] dark:border-[#264D40]"
              role="group"
              aria-label={lang === 'ar' ? 'طريقة العرض' : 'Display mode'}
            >
              <button
                type="button"
                onClick={() => handleDisplayModeChange('cards')}
                className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-xs font-medium transition whitespace-nowrap ${
                  displayMode === 'cards'
                    ? 'bg-white text-[#0F382C] shadow-2xs font-semibold dark:bg-[#0D211B] dark:text-[#F3ECE0]'
                    : 'text-[#8C6D3B] hover:text-[#0F382C] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]'
                }`}
                aria-pressed={displayMode === 'cards'}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'بطاقات' : 'Cards'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDisplayModeChange('table')}
                className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-xs font-medium transition whitespace-nowrap ${
                  displayMode === 'table'
                    ? 'bg-white text-[#0F382C] shadow-2xs font-semibold dark:bg-[#0D211B] dark:text-[#F3ECE0]'
                    : 'text-[#8C6D3B] hover:text-[#0F382C] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]'
                }`}
                aria-pressed={displayMode === 'table'}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'جدول' : 'Table'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredPoems.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-[#E8DCC9] dark:bg-[#0D211B] dark:border-[#22473B]">
          <Feather className="w-10 h-10 text-[#C5A880] mx-auto mb-2.5 opacity-60" />
          <h3 className="font-amiri font-bold text-xl text-[#0F382C] mb-1 dark:text-[#F3ECE0]">
            {lang === 'ar' ? 'لا توجد منظومات مطابقة لبحثك' : 'No poems match your search'}
          </h3>
          <p className="text-xs text-[#8C6D3B] font-readex mb-3 dark:text-[#DFC7A5]">
            {lang === 'ar' ? 'جرّب تغيير البحر أو التصنيف أو مسح البحث.' : 'Try changing the meter, category, or search term.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-xl bg-[#0F382C] text-white text-xs font-readex font-semibold hover:bg-[#164E3D] transition dark:bg-[#195442] dark:hover:bg-[#216B54]"
            >
              {lang === 'ar' ? 'عرض كافة المنظومات' : 'Show all poems'}
            </button>
          )}
        </div>
      ) : displayMode === 'table' ? (
        /* ================= TABLE VIEW ================= */
        <div className="bg-white rounded-2xl border border-[#E8DCC9] overflow-hidden shadow-xs dark:bg-[#0D211B] dark:border-[#22473B]">
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-readex">
              <thead className="bg-[#FAF6EE] border-b border-[#E8DCC9] text-[#8C6D3B] dark:bg-[#10261F] dark:border-[#22473B] dark:text-[#DFC7A5]">
                <tr>
                  <th className="py-3 px-3 text-center w-10">#</th>
                  <th className="py-3 px-4 text-start">{lang === 'ar' ? 'المنظومة / المطلع' : 'Poem / Opening verse'}</th>
                  <th className="py-3 px-3 text-start hidden sm:table-cell">{lang === 'ar' ? 'البحر' : 'Meter'}</th>
                  <th className="py-3 px-3 text-start hidden lg:table-cell">{lang === 'ar' ? 'التصنيف' : 'Category'}</th>
                  <th className="py-3 px-3 text-center">{lang === 'ar' ? 'الأبيات' : 'Verses'}</th>
                  <th className="py-3 px-3 text-center hidden md:table-cell">{lang === 'ar' ? 'السنة' : 'Year'}</th>
                  <th className="py-3 px-4 text-center w-28">{lang === 'ar' ? 'قراءة' : 'Open'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EADFCB] dark:divide-[#204236]">
                {paginatedPoems.map((poem, idx) => {
                  const firstVerse = poem.verses && poem.verses.length > 0 ? poem.verses[0] : null;
                  return (
                    <tr
                      key={poem.id}
                      onClick={() => handleOpenPoem(poem.id)}
                      className="hover:bg-[#FDFBF7] transition cursor-pointer group dark:hover:bg-[#132C24]"
                    >
                      <td className="py-3 px-3 text-center font-latin tabular-nums text-[#8C6D3B] dark:text-[#DFC7A5]">
                        {startOffset + idx + 1}
                      </td>
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="font-amiri font-bold text-base text-[#0F382C] group-hover:text-[#164E3D] dark:text-[#F3ECE0]">
                          {poem.title}
                        </div>
                        {firstVerse && (
                          <div dir="rtl" className="font-amiri text-[13px] text-[#8C6D3B] truncate max-w-md dark:text-[#DFC7A5]">
                            {firstVerse.sadr} ۞ {firstVerse.ajuz}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#0F382C] font-medium whitespace-nowrap hidden sm:table-cell dark:text-[#F3ECE0]">
                        {translateMeter(poem.meter)}
                      </td>
                      <td className="py-3 px-3 text-[#2D332F] whitespace-nowrap hidden lg:table-cell dark:text-[#D5DBD6]">
                        {translateCategory(poem.category)}
                      </td>
                      <td className="py-3 px-3 text-center font-latin tabular-nums font-semibold text-[#0F382C] dark:text-[#F3ECE0]">
                        {poem.totalVerses}
                      </td>
                      <td className="py-3 px-3 text-center text-[#8C6D3B] whitespace-nowrap hidden md:table-cell dark:text-[#DFC7A5]">
                        {poem.year || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenPoem(poem.id);
                            }}
                            className="h-8 px-3 rounded-lg bg-[#0F382C] hover:bg-[#164E3D] text-[#FDFBF7] text-[11px] font-semibold transition whitespace-nowrap dark:bg-[#195442] dark:hover:bg-[#216B54]"
                          >
                            {lang === 'ar' ? 'فتح' : 'Read'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleSharePoem(poem.id, e)}
                            className="w-8 h-8 rounded-lg border border-[#E0D4C1] text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] flex items-center justify-center transition dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                            title={t('share_poem')}
                            aria-label={t('share_poem')}
                          >
                            {copiedPoemId === poem.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Share2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ================= EDITORIAL CARDS VIEW ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
          {paginatedPoems.map((poem) => {
            const sampleVerse = poem.verses && poem.verses.length > 0 ? poem.verses[0] : null;

            return (
              <div
                key={poem.id}
                onClick={() => handleOpenPoem(poem.id)}
                className="bg-white rounded-2xl border border-[#E8DCC9] hover:border-[#0F382C]/45 transition p-5 sm:p-6 flex flex-col justify-between cursor-pointer group shadow-xs dark:bg-[#0D211B] dark:border-[#22473B]"
              >
                <div className="space-y-3">
                  {/* Quiet unboxed metadata line */}
                  <div className="flex items-center justify-between gap-2 text-xs font-readex">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#8C6D3B] dark:text-[#DFC7A5]">
                      <span className="font-semibold text-[#0F382C] dark:text-[#F3ECE0]">{translateMeter(poem.meter)}</span>
                      <span aria-hidden="true" className="text-[#C5A880]">·</span>
                      <span>{translateCategory(poem.category)}</span>
                      <span aria-hidden="true" className="text-[#C5A880]">·</span>
                      <span className="tabular-nums">
                        {poem.totalVerses} {t('verses_count')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleSharePoem(poem.id, e)}
                      className="p-1.5 rounded-lg text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#FAF6EE] transition shrink-0 dark:hover:bg-[#16362C] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                      title={t('share_poem')}
                      aria-label={t('share_poem')}
                    >
                      {copiedPoemId === poem.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div>
                    <h3 className="font-amiri font-bold text-2xl text-[#0F382C] group-hover:text-[#164E3D] transition mb-1 dark:text-[#F3ECE0]">
                      {poem.title}
                    </h3>
                    {poem.summary && (
                      <p className="font-naskh text-xs sm:text-sm text-[#4A504C] dark:text-[#C9D3CE] leading-relaxed line-clamp-2">
                        {poem.summary}
                      </p>
                    )}
                  </div>

                  {/* Opening Verse Preview */}
                  {sampleVerse && (
                    <div
                      dir="rtl"
                      className="px-4 py-3 rounded-xl bg-[#FAF6EE] border border-[#E8DCC9]/80 font-amiri text-sm sm:text-base text-[#0F382C] leading-loose text-center dark:bg-[#10261F] dark:border-[#22473B]/80 dark:text-[#F3ECE0]"
                    >
                      <span className="font-medium">{sampleVerse.sadr}</span>
                      <span className="mx-2.5 text-[#C5A880]">۞</span>
                      <span className="font-medium">{sampleVerse.ajuz}</span>
                    </div>
                  )}
                </div>

                {/* Action Bottom */}
                <div className="pt-3.5 mt-4 border-t border-[#EADFCB] flex items-center justify-between text-xs font-readex text-[#0F382C] dark:border-[#204236] dark:text-[#F3ECE0]">
                  <span className="text-[#8C6D3B] dark:text-[#DFC7A5]">{poem.year || ''}</span>
                  <span className="font-semibold flex items-center gap-1 group-hover:translate-x-[-3px] transition-transform rtl:group-hover:translate-x-[-3px] ltr:group-hover:translate-x-[3px]">
                    <span>{t('read_full_poem')}</span>
                    {dir === 'rtl' ? (
                      <ChevronLeft className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Pagination
        currentPage={safePage}
        totalItems={filteredPoems.length}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        onPageSizeChange={handlePageSizeChange}
        onPageChange={(page) => {
          setCurrentPage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
};
