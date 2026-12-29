import React, { useState, useEffect } from 'react';
import { Book } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { Pagination } from './Pagination';
import { getShareableUrl, copyShareUrl } from '../utils/routing';
import {
  formatBookPrice,
  buildBookOrderWhatsAppUrl,
  cleanBookDownloadUrl,
} from '../utils/bookPrice';
import {
  BookOpen,
  Search,
  Download,
  MessageCircle,
  Clock,
  Layers,
  Sparkles,
  Share2,
  Check,
  ChevronDown,
  X,
  Tag,
  RotateCcw,
  LayoutGrid,
  Table2
} from 'lucide-react';

interface LibraryExplorerProps {
  books: Book[];
  categories: string[];
  whatsappNumber: string;
  initialBookId?: string | null;
  onSelectBook?: (bookId: string | null) => void;
}

export const LibraryExplorer: React.FC<LibraryExplorerProps> = ({
  books,
  categories,
  whatsappNumber,
  initialBookId = null,
  onSelectBook
}) => {
  const { lang, t, translateCategory, translateStatus } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'مطبوع' | 'مخطوط'>('all');
  const [pricingFilter, setPricingFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeBook, setActiveBook] = useState<Book | null>(null);
  const [copiedBookId, setCopiedBookId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const PAGE_SIZE_OPTIONS = [6, 12, 24];
  const LIBRARY_PAGE_SIZE_KEY = 'ibn_baydoah_library_page_size';
  const LIBRARY_DISPLAY_MODE_KEY = 'ibn_baydoah_library_display_mode';
  const [pageSize, setPageSize] = useState<number>(() => {
    if (typeof window === 'undefined') return 6;
    try {
      const saved = Number(localStorage.getItem(LIBRARY_PAGE_SIZE_KEY));
      if (Number.isFinite(saved) && saved > 0) return saved;
    } catch {
      // ignore
    }
    return 6;
  });

  const [displayMode, setDisplayMode] = useState<'cards' | 'table'>(() => {
    if (typeof window === 'undefined') return 'cards';
    try {
      const saved = localStorage.getItem(LIBRARY_DISPLAY_MODE_KEY);
      if (saved === 'table' || saved === 'cards') return saved;
    } catch {
      // ignore
    }
    return 'cards';
  });

  const handleDisplayModeChange = (next: 'cards' | 'table') => {
    setDisplayMode(next);
    try {
      localStorage.setItem(LIBRARY_DISPLAY_MODE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handlePageSizeChange = (next: number) => {
    setPageSize(next);
    setCurrentPage(1);
    try {
      localStorage.setItem(LIBRARY_PAGE_SIZE_KEY, String(next));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, statusFilter, pricingFilter, searchQuery, books.length]);

  useEffect(() => {
    if (!initialBookId) {
      setActiveBook(null);
      return;
    }
    const found = books.find(b => b.id === initialBookId);
    if (found) {
      setActiveBook(found);
    }
  }, [initialBookId, books]);

  const handleOpenBook = (book: Book) => {
    setActiveBook(book);
    onSelectBook?.(book.id);
  };

  const handleCloseBook = () => {
    setActiveBook(null);
    onSelectBook?.(null);
  };

  const handleShareBook = async (book: Book, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const url = getShareableUrl({ tab: 'library', itemId: book.id });
    const copied = await copyShareUrl(url);
    if (copied) {
      setCopiedBookId(book.id);
      setTimeout(() => setCopiedBookId(prev => (prev === book.id ? null : prev)), 2200);
    }
  };

  const filteredBooks = books.filter(book => {
    const matchesCategory =
      selectedCategory === 'all' || book.category === selectedCategory;
    const matchesStatus =
      statusFilter === 'all' || book.status === statusFilter;
    const matchesPricing =
      pricingFilter === 'all' ||
      (pricingFilter === 'paid' ? Boolean(book.isPaid) : !book.isPaid);
    const matchesSearch =
      !searchQuery.trim() ||
      book.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (book.subtitle && book.subtitle.toLowerCase().includes(searchQuery.toLowerCase())) ||
      book.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      book.category.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesCategory && matchesStatus && matchesPricing && matchesSearch;
  });

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    statusFilter !== 'all' ||
    pricingFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedCategory('all');
    setStatusFilter('all');
    setPricingFilter('all');
    setSearchQuery('');
  };

  const effectivePageSize =
    pageSize <= 0 || pageSize >= filteredBooks.length
      ? Math.max(filteredBooks.length, 1)
      : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startOffset = (safePage - 1) * effectivePageSize;
  const paginatedBooks = filteredBooks.slice(
    startOffset,
    startOffset + effectivePageSize
  );

  const renderOrderButton = (book: Book, compact = false) => {
    const waUrl = buildBookOrderWhatsAppUrl(whatsappNumber, book.title);
    const label = 'اطلب الكتاب';
    const cls = compact
      ? 'h-8 px-2.5 rounded-lg bg-[#C5A880] hover:bg-[#DFC7A5] text-[#0F382C] text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap'
      : 'px-3.5 py-1.5 rounded-lg bg-[#C5A880] text-[#0F382C] hover:bg-[#DFC7A5] text-xs font-readex font-bold flex items-center gap-1.5 shadow-sm transition whitespace-nowrap';

    if (!waUrl) {
      return (
        <button
          type="button"
          disabled
          onClick={e => e.stopPropagation()}
          title={
            lang === 'ar'
              ? 'يرجى تحديد رقم واتساب في إعدادات لوحة التحكم'
              : 'Configure WhatsApp number in Admin Settings'
          }
          className={`${cls} opacity-50 cursor-not-allowed`}
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>{label}</span>
        </button>
      );
    }

    return (
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={e => e.stopPropagation()}
        className={cls}
      >
        <MessageCircle className="w-3.5 h-3.5" />
        <span>{label}</span>
      </a>
    );
  };

  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case 'العقيدة والتوحيد':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200';
      case 'الفقه وأصوله':
        return 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/45 dark:border-amber-700/50 dark:text-amber-200';
      case 'الحديث وعلومه':
        return 'bg-blue-50 text-blue-900 border-blue-200 dark:bg-blue-950/55 dark:border-blue-700/50 dark:text-blue-200';
      case 'النحو والصرف':
        return 'bg-emerald-50 text-[#0F382C] border-[#0F382C]/30 dark:border-[#C5A880]/30 dark:bg-emerald-950/55 dark:text-[#F3ECE0]';
      case 'الأدب والبلاغة واللغة':
        return 'bg-purple-50 text-purple-900 border-purple-200 dark:bg-purple-950/55 dark:border-purple-700/50 dark:text-purple-200';
      case 'التفسير وعلوم القرآن':
        return 'bg-teal-50 text-teal-900 border-teal-200 dark:bg-teal-950/55 dark:border-teal-700/50 dark:text-teal-200';
      default:
        return 'bg-stone-50 text-stone-800 border-stone-200 dark:bg-stone-900/60 dark:border-stone-700/60 dark:text-stone-200';
    }
  };

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Explorer Header */}
      <div className="bg-[#0F382C] text-[#FDFBF7] rounded-2xl px-5 py-5 sm:px-7 sm:py-6 relative overflow-hidden shadow-sm">
        <div className="absolute inset-0 bg-arabesque-dark opacity-25 pointer-events-none" />
        <div className="relative z-10 max-w-2xl space-y-1">
          <h2 className="font-amiri font-bold text-2xl sm:text-3xl text-[#FDFBF7]">
            {t('library_header_title')}
          </h2>
          <p className="font-naskh text-[#DFC7A5]/90 text-xs sm:text-sm leading-relaxed">
            {t('library_header_desc')}
          </p>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="bg-white rounded-2xl border border-[#E8DCC9] p-3.5 sm:p-4 shadow-xs space-y-3 dark:bg-[#0D211B] dark:border-[#22473B]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          {/* Search Bar */}
          <div className="relative md:col-span-5">
            <Search className="w-4 h-4 text-[#8C6D3B] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('search_placeholder')}
              className="w-full ps-10 pe-9 py-2.5 text-xs sm:text-sm rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 focus:border-[#0F382C] text-[#1E1E1E] font-readex dark:bg-[#081511] dark:border-[#264D40] dark:focus:border-[#C5A880] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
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

          {/* Science Category Dropdown */}
          <div className="relative md:col-span-3">
            <BookOpen className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              aria-label={t('filter_by_science')}
              className="w-full ps-8 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            >
              <option value="all">{t('all_categories')} ({books.length})</option>
              {categories.map(cat => {
                const count = books.filter(b => b.category === cat).length;
                return (
                  <option key={cat} value={cat}>
                    {translateCategory(cat)} ({count})
                  </option>
                );
              })}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
          </div>

          {/* Status Dropdown */}
          <div className="relative md:col-span-2">
            <Layers className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as 'all' | 'مطبوع' | 'مخطوط')}
              aria-label={t('filter_by_status')}
              className="w-full ps-8 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            >
              <option value="all">{t('all_statuses')}</option>
              <option value="مطبوع">{t('printed')}</option>
              <option value="مخطوط">{t('manuscript')}</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
          </div>

          {/* Pricing Dropdown */}
          <div className="relative md:col-span-2">
            <Tag className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <select
              value={pricingFilter}
              onChange={e => setPricingFilter(e.target.value as 'all' | 'free' | 'paid')}
              aria-label={t('all_pricing')}
              className="w-full ps-8 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            >
              <option value="all">{t('all_pricing')}</option>
              <option value="free">{t('free_book')}</option>
              <option value="paid">{t('paid_book')}</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
          </div>
        </div>

        {/* Utility strip: count + reset + per-page */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#EADFCB]/80 text-xs font-readex dark:border-[#204236]/80">
          <div className="flex items-center gap-3 text-[#8C6D3B] dark:text-[#DFC7A5]">
            <span className="tabular-nums">
              {t('showing_count')} {filteredBooks.length} {t('of_total')} {books.length} {t('books_unit')}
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
                onChange={e => handlePageSizeChange(Number(e.target.value))}
                className="rounded-lg border border-[#E0D4C1] bg-[#FDFBF7] px-2 py-1 text-xs font-latin font-semibold text-[#0F382C] focus:outline-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:text-[#F3ECE0]"
              >
                {PAGE_SIZE_OPTIONS.map(opt => (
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

      {/* Empty State / Table View / Books Grid */}
      {filteredBooks.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-[#E8DCC9] shadow-xs dark:bg-[#0D211B] dark:border-[#22473B]">
          <BookOpen className="w-12 h-12 text-[#C5A880] mx-auto mb-3 opacity-60" />
          <h3 className="font-amiri font-bold text-2xl text-[#0F382C] mb-1.5 dark:text-[#F3ECE0]">
            {t('no_books_found')}
          </h3>
          <p className="text-xs text-[#8C6D3B] font-readex dark:text-[#DFC7A5]">
            {t('no_books_found_desc')}
          </p>
        </div>
      ) : displayMode === 'table' ? (
        <div className="bg-white rounded-2xl border border-[#E8DCC9] overflow-hidden shadow-xs dark:bg-[#0D211B] dark:border-[#22473B]">
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-readex">
              <thead className="bg-[#FAF6EE] border-b border-[#E8DCC9] text-[#8C6D3B] dark:bg-[#10261F] dark:border-[#22473B] dark:text-[#DFC7A5]">
                <tr>
                  <th className="py-3 px-3 text-center w-10">#</th>
                  <th className="py-3 px-4 text-start">{lang === 'ar' ? 'المصنف / الكتاب' : 'Title'}</th>
                  <th className="py-3 px-3 text-start hidden lg:table-cell">{lang === 'ar' ? 'الفن' : 'Category'}</th>
                  <th className="py-3 px-3 text-center hidden sm:table-cell">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-3 px-3 text-center">{lang === 'ar' ? 'التسعير' : 'Price'}</th>
                  <th className="py-3 px-3 text-center hidden md:table-cell">{t('pages')}</th>
                  <th className="py-3 px-3 text-center hidden xl:table-cell">{t('year')}</th>
                  <th className="py-3 px-4 text-center w-36">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EADFCB] dark:divide-[#204236]">
                {paginatedBooks.map((book, idx) => {
                  const isPrinted = book.status === 'مطبوع';
                  const formattedPrice = formatBookPrice(book.price, book.currency);
                  const downloadHref = !book.isPaid ? cleanBookDownloadUrl(book.downloadUrl) : '';
                  return (
                    <tr
                      key={book.id}
                      onClick={() => handleOpenBook(book)}
                      className="hover:bg-[#FDFBF7] transition cursor-pointer group dark:hover:bg-[#132C24]"
                    >
                      <td className="py-3 px-3 text-center font-latin tabular-nums text-[#8C6D3B] dark:text-[#DFC7A5]">
                        {startOffset + idx + 1}
                      </td>
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="font-amiri font-bold text-base text-[#0F382C] group-hover:text-[#164E3D] dark:text-[#F3ECE0]">
                          {book.title}
                        </div>
                        {book.subtitle && (
                          <div className="text-[11px] text-[#8C6D3B] truncate max-w-md dark:text-[#DFC7A5]">
                            {book.subtitle}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#2D332F] whitespace-nowrap hidden lg:table-cell dark:text-[#D5DBD6]">
                        {translateCategory(book.category)}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap hidden sm:table-cell">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                            isPrinted
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/45 dark:border-amber-700/50 dark:text-amber-200'
                          }`}
                        >
                          {translateStatus(book.status)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                            book.isPaid
                              ? 'bg-[#FAF3E3] text-[#8C5B15] border-[#C5A880] dark:bg-[#1E2A1E] dark:text-[#E8C589]'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200'
                          }`}
                        >
                          {book.isPaid ? (formattedPrice || t('paid_book')) : t('free_book')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-latin tabular-nums text-[#0F382C] hidden md:table-cell dark:text-[#F3ECE0]">
                        {book.pages}
                      </td>
                      <td className="py-3 px-3 text-center font-latin tabular-nums text-[#8C6D3B] hidden xl:table-cell dark:text-[#DFC7A5]">
                        {book.year}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          {book.isPaid ? (
                            renderOrderButton(book, true)
                          ) : downloadHref ? (
                            <a
                              href={downloadHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={e => e.stopPropagation()}
                              className="h-8 px-2.5 rounded-lg bg-[#0F382C] hover:bg-[#164E3D] text-[#FDFBF7] text-[11px] font-semibold flex items-center gap-1 transition whitespace-nowrap dark:bg-[#195442] dark:hover:bg-[#216B54]"
                            >
                              <Download className="w-3.5 h-3.5 text-[#DFC7A5]" />
                              <span>{lang === 'ar' ? 'تحميل' : 'Download'}</span>
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={e => handleShareBook(book, e)}
                            className="w-8 h-8 rounded-lg border border-[#E0D4C1] text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] flex items-center justify-center transition shrink-0 dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                            title={t('share_book')}
                            aria-label={t('share_book')}
                          >
                            {copiedBookId === book.id ? (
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 sm:gap-10">
          {paginatedBooks.map(book => {
            const isPrinted = book.status === 'مطبوع';
            const formattedPrice = formatBookPrice(book.price, book.currency);
            const downloadHref = !book.isPaid ? cleanBookDownloadUrl(book.downloadUrl) : '';

            return (
              <div
                key={book.id}
                className="bg-white rounded-3xl border border-[#E8DCC9] shadow-[0_2px_12px_-2px_rgba(15,56,44,0.04)] hover:shadow-lg hover:border-[#0F382C]/40 transition-all duration-300 flex flex-col justify-between overflow-hidden group dark:bg-[#0D211B] dark:border-[#22473B] dark:hover:border-[#C5A880]/50"
              >
                {/* Book Card Top Banner */}
                <div className="p-6 sm:p-8 pb-4">
                  {/* Category & Status Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span
                      className={`text-[11px] font-readex font-medium px-2.5 py-1 rounded-md border ${getCategoryColor(
                        book.category
                      )}`}
                    >
                      {translateCategory(book.category)}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[11px] font-readex font-bold px-2 py-0.5 rounded border ${
                          book.isPaid
                            ? 'bg-[#FAF3E3] text-[#8C5B15] border-[#C5A880] dark:bg-[#1E2A1E] dark:text-[#E8C589]'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200'
                        }`}
                      >
                        {book.isPaid
                          ? formattedPrice || t('paid_book')
                          : t('free_book')}
                      </span>

                      <span
                        className={`text-[11px] font-readex font-bold px-2 py-0.5 rounded border ${
                          isPrinted
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:border-emerald-600/50 dark:text-emerald-200'
                            : 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/65 dark:border-amber-600/50 dark:text-amber-200'
                        }`}
                      >
                        {translateStatus(book.status)}
                      </span>
                    </div>
                  </div>

                  {/* Title & Subtitle */}
                  <h3 className="font-amiri font-bold text-2xl text-[#0F382C] mb-1.5 group-hover:text-[#164E3D] transition dark:text-[#F3ECE0]">
                    {book.title}
                  </h3>

                  {book.collaborative && (
                    <div className="text-[11px] font-readex text-[#A58455] font-semibold mb-2 flex items-center gap-1 dark:text-[#DFC7A5]">
                      <Sparkles className="w-3 h-3 text-[#C5A880]" />
                      <span>{lang === 'ar' ? (book.collaborators || 'بالمشاركة العلمية') : 'Collaborative Scholarly Work'}</span>
                    </div>
                  )}

                  {book.subtitle && (
                    <p className="text-xs font-readex text-[#A58455] mb-3 line-clamp-1 dark:text-[#DFC7A5]">
                      {book.subtitle}
                    </p>
                  )}

                  {/* Description */}
                  <p className="font-naskh text-sm text-[#2D332F] leading-[2.1] line-clamp-3 mb-5 whitespace-pre-line dark:text-[#D5DBD6]">
                    {book.description}
                  </p>

                  {/* Book Metadata details */}
                  <div className="flex items-center gap-4 text-xs font-readex text-[#6B7570] pt-4 border-t border-[#E8DCC9] dark:border-[#22473B] dark:text-[#A4B3AC]">
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                      <span>{book.pages} {t('pages')}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                      <span>{book.year}</span>
                    </div>
                  </div>
                </div>

                {/* Card Actions Bottom */}
                <div className="p-4 sm:p-5 bg-[#FAF6EE] border-t border-[#E8DCC9] flex items-center justify-between gap-2 dark:bg-[#10261F] dark:border-[#22473B]">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleOpenBook(book)}
                      className="text-xs font-readex text-[#0F382C] hover:underline font-semibold flex items-center gap-1 dark:text-[#F3ECE0]"
                    >
                      <span>{t('treatise_details')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleShareBook(book, e)}
                      className="p-1.5 rounded-lg text-[#8C6D3B] hover:text-[#0F382C] hover:bg-white border border-transparent hover:border-[#E0D4C1] transition dark:hover:bg-[#153128] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                      title={t('share_book')}
                      aria-label={t('share_book')}
                    >
                      {copiedBookId === book.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {book.isPaid ? (
                      renderOrderButton(book, false)
                    ) : downloadHref ? (
                      <a
                        href={downloadHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#0F382C] text-[#FDFBF7] hover:bg-[#164E3D] text-xs font-readex flex items-center gap-1 shadow-sm transition whitespace-nowrap dark:bg-[#195442] dark:hover:bg-[#216B54]"
                      >
                        <Download className="w-3.5 h-3.5 text-[#DFC7A5]" />
                        <span>{t('download_pdf')}</span>
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Pagination
        currentPage={safePage}
        totalItems={filteredBooks.length}
        pageSize={effectivePageSize}
        onPageChange={(page) => {
          setCurrentPage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Book Detailed Modal */}
      {activeBook && (
        <div
          onClick={handleCloseBook}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-[#FDFBF7] rounded-3xl max-w-2xl w-full border-2 border-[#C5A880] shadow-2xl overflow-hidden p-6 sm:p-8 max-h-[90vh] overflow-y-auto dark:bg-[#081511]"
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-readex px-2.5 py-1 rounded bg-[#0F382C]/10 text-[#0F382C] border border-[#C5A880]/40 font-semibold dark:bg-[#1B5744]/35 dark:text-[#F3ECE0]">
                    {translateCategory(activeBook.category)} • {translateStatus(activeBook.status)}
                  </span>
                  <span
                    className={`text-xs font-readex px-2.5 py-1 rounded border font-bold ${
                      activeBook.isPaid
                        ? 'bg-[#FAF3E3] text-[#8C5B15] border-[#C5A880] dark:bg-[#1E2A1E] dark:text-[#E8C589]'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200'
                    }`}
                  >
                    {activeBook.isPaid
                      ? formatBookPrice(activeBook.price, activeBook.currency) || t('paid_book')
                      : t('free_book')}
                  </span>
                </div>
                <h3 className="font-amiri font-bold text-2xl sm:text-3xl text-[#0F382C] mt-2 dark:text-[#F3ECE0]">
                  {activeBook.title}
                </h3>
                {activeBook.subtitle && (
                  <p className="text-sm text-[#A58455] font-readex mt-1 dark:text-[#DFC7A5]">
                    {activeBook.subtitle}
                  </p>
                )}
              </div>
              <button
                onClick={handleCloseBook}
                aria-label={t('close_modal')}
                className="w-8 h-8 rounded-full bg-[#F4EFE6] text-[#0F382C] hover:bg-[#C5A880]/30 flex items-center justify-center text-sm font-bold shrink-0 dark:bg-[#122B23] dark:text-[#F3ECE0]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 my-6 font-naskh text-[#1E1E1E] dark:text-[#F3ECE0]">
              <div className="p-4 rounded-xl bg-white border border-[#C5A880]/30 text-sm leading-relaxed whitespace-pre-line dark:bg-[#0D211B]">
                {activeBook.description}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-readex">
                <div className="p-3 rounded-lg bg-[#F4EFE6] text-center dark:bg-[#122B23]">
                  <span className="text-[#A58455] block dark:text-[#DFC7A5]">{t('pages')}</span>
                  <span className="font-bold text-[#0F382C] text-sm dark:text-[#F3ECE0]">{activeBook.pages} {t('pages')}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#F4EFE6] text-center dark:bg-[#122B23]">
                  <span className="text-[#A58455] block dark:text-[#DFC7A5]">{t('year')}</span>
                  <span className="font-bold text-[#0F382C] text-sm dark:text-[#F3ECE0]">{activeBook.year}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#F4EFE6] text-center col-span-2 sm:col-span-1 dark:bg-[#122B23]">
                  <span className="text-[#A58455] block dark:text-[#DFC7A5]">{t('filter_by_status')}</span>
                  <span className="font-bold text-[#0F382C] text-sm dark:text-[#F3ECE0]">{translateStatus(activeBook.status)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#C5A880]/30 font-readex text-xs">
              <button
                type="button"
                onClick={() => handleShareBook(activeBook)}
                className="px-3.5 py-2 rounded-xl bg-white border border-[#C5A880]/50 text-[#0F382C] hover:bg-[#F4EFE6] flex items-center gap-1.5 font-semibold transition dark:bg-[#0D211B] dark:hover:bg-[#173A2F] dark:text-[#F3ECE0]"
              >
                {copiedBookId === activeBook.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">{t('link_copied')}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                    <span>{t('share_book')}</span>
                  </>
                )}
              </button>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  onClick={handleCloseBook}
                  className="px-4 py-2 rounded-xl text-[#1E1E1E] hover:bg-[#F4EFE6] dark:hover:bg-[#173A2F] dark:text-[#F3ECE0]"
                >
                  {t('close_modal')}
                </button>
                {activeBook.isPaid
                  ? renderOrderButton(activeBook, false)
                  : cleanBookDownloadUrl(activeBook.downloadUrl) && (
                      <a
                        href={cleanBookDownloadUrl(activeBook.downloadUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2.5 rounded-xl bg-[#0F382C] text-white flex items-center gap-1.5 shadow hover:bg-[#164E3D] dark:bg-[#195442] dark:hover:bg-[#216B54]"
                      >
                        <Download className="w-4 h-4 text-[#DFC7A5]" />
                        <span>{t('download_pdf')}</span>
                      </a>
                    )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
