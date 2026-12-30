import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Article } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { Pagination } from './Pagination';
import { getShareableUrl, copyShareUrl } from '../utils/routing';
import {
  FileText,
  Search,
  Calendar,
  Copy,
  Check,
  BookOpen,
  ArrowRight,
  Share2,
  Eye,
  Clock,
  Bookmark,
  Heart,
  Sliders,
  MessageCircle,
  Sparkles,
  ChevronDown,
  X,
  ArrowUpDown,
  RotateCcw,
  LayoutGrid,
  Table2,
  Quote
} from 'lucide-react';

interface ArticlesSectionProps {
  articles: Article[];
  initialArticleId?: string | null;
  onSelectArticle?: (articleId: string | null) => void;
  onArticleViewed?: (articleId: string, views: number) => void;
}

const SAVED_STORAGE_KEY = 'ibn_baydoah_saved_articles';
const LIKED_STORAGE_KEY = 'ibn_baydoah_liked_articles';
const VIEWED_SESSION_KEY = 'ibn_baydoah_viewed_articles';
const FONT_STORAGE_KEY = 'ibn_baydoah_article_font';

function readStringArray(storage: Storage | undefined, key: string): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function estimateReadingMinutes(content: string): number {
  const words = (content || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

export const ArticlesSection: React.FC<ArticlesSectionProps> = ({
  articles,
  initialArticleId = null,
  onSelectArticle,
  onArticleViewed
}) => {
  const { lang, t, translateCategory, translateArticleType } = useLanguage();
  const [activeLengthTab, setActiveLengthTab] = useState<'long' | 'short'>('long');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'latest' | 'popular'>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [readingArticle, setReadingArticle] = useState<Article | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [readProgress, setReadProgress] = useState(0);

  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xlarge'>(() => {
    if (typeof window === 'undefined') return 'normal';
    const saved = localStorage.getItem(FONT_STORAGE_KEY);
    return saved === 'large' || saved === 'xlarge' ? saved : 'normal';
  });

  const [savedIds, setSavedIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArray(localStorage, SAVED_STORAGE_KEY) : []
  );
  const [likedIds, setLikedIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArray(localStorage, LIKED_STORAGE_KEY) : []
  );

  const viewedInMountRef = useRef<Set<string>>(new Set());
  const articleBodyRef = useRef<HTMLDivElement | null>(null);
  const PAGE_SIZE_OPTIONS = [4, 8, 16];
  const ARTICLES_PAGE_SIZE_KEY = 'ibn_baydoah_articles_page_size';
  const ARTICLES_DISPLAY_MODE_KEY = 'ibn_baydoah_articles_display_mode';
  const [pageSize, setPageSize] = useState<number>(() => {
    if (typeof window === 'undefined') return 4;
    try {
      const saved = Number(localStorage.getItem(ARTICLES_PAGE_SIZE_KEY));
      if (Number.isFinite(saved) && saved > 0) return saved;
    } catch {
      // ignore
    }
    return 4;
  });

  const [displayMode, setDisplayMode] = useState<'cards' | 'table'>(() => {
    if (typeof window === 'undefined') return 'cards';
    try {
      const saved = localStorage.getItem(ARTICLES_DISPLAY_MODE_KEY);
      if (saved === 'table' || saved === 'cards') return saved;
    } catch {
      // ignore
    }
    return 'cards';
  });

  const handleDisplayModeChange = (next: 'cards' | 'table') => {
    setDisplayMode(next);
    try {
      localStorage.setItem(ARTICLES_DISPLAY_MODE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handlePageSizeChange = (next: number) => {
    setPageSize(next);
    setCurrentPage(1);
    try {
      localStorage.setItem(ARTICLES_PAGE_SIZE_KEY, String(next));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [activeLengthTab, selectedType, selectedTag, showSavedOnly, sortBy, searchQuery, articles.length]);

  useEffect(() => {
    if (!initialArticleId) {
      setReadingArticle(null);
      setReadProgress(0);
      return;
    }
    const found = articles.find(a => a.id === initialArticleId);
    if (found) {
      setActiveLengthTab(found.lengthType === 'short' ? 'short' : 'long');
      setReadingArticle(found);
    }
  }, [initialArticleId, articles]);

  // Trigger live backend view tracking once per session when opening an article
  useEffect(() => {
    if (!readingArticle) return;
    const artId = readingArticle.id;
    const sessionViewed =
      typeof window !== 'undefined' ? readStringArray(sessionStorage, VIEWED_SESSION_KEY) : [];

    if (viewedInMountRef.current.has(artId) || sessionViewed.includes(artId)) {
      return;
    }

    viewedInMountRef.current.add(artId);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(VIEWED_SESSION_KEY, JSON.stringify([...sessionViewed, artId]));
      } catch {
        // ignore storage quota errors
      }
    }

    let cancelled = false;
    fetch(`/api/articles/${encodeURIComponent(artId)}/view`, { method: 'POST' })
      .then(res => (res.ok ? res.json() : null))
      .then(json => {
        if (cancelled || !json?.success || typeof json.data?.views !== 'number') return;
        const nextViews = json.data.views;
        setReadingArticle(prev => (prev && prev.id === artId ? { ...prev, views: nextViews } : prev));
        onArticleViewed?.(artId, nextViews);
      })
      .catch(() => {
        // Non-blocking view telemetry failure
      });

    return () => {
      cancelled = true;
    };
  }, [readingArticle?.id]);

  // Track scroll reading progress within the open article view
  useEffect(() => {
    if (!readingArticle) {
      setReadProgress(0);
      return;
    }

    const updateProgress = () => {
      const el = articleBodyRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.offsetHeight - window.innerHeight * 0.55);
      const passed = Math.max(0, window.innerHeight * 0.35 - rect.top);
      const pct = Math.min(100, Math.max(0, Math.round((passed / total) * 100)));
      setReadProgress(pct);
    };

    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, [readingArticle?.id, fontSize]);

  const handleChangeFontSize = (next: 'normal' | 'large' | 'xlarge') => {
    setFontSize(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(FONT_STORAGE_KEY, next);
      } catch {
        // ignore
      }
    }
  };

  const toggleSaveArticle = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSavedIds(prev => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter(item => item !== id) : [id, ...prev];
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const toggleLikeArticle = (id: string) => {
    setLikedIds(prev => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter(item => item !== id) : [id, ...prev];
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const handleOpenArticle = (art: Article) => {
    setReadingArticle(art);
    onSelectArticle?.(art.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseArticle = () => {
    setReadingArticle(null);
    onSelectArticle?.(null);
  };

  const handleShareArticle = async (art: Article, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const ok = await copyShareUrl(getShareableUrl({ tab: 'articles', itemId: art.id }));
    if (ok) {
      setCopiedLinkId(art.id);
      setTimeout(() => setCopiedLinkId(prev => (prev === art.id ? null : prev)), 2200);
    }
  };

  const getWhatsAppShareHref = (art: Article) => {
    const shareUrl = getShareableUrl({ tab: 'articles', itemId: art.id });
    const isShort = art.lengthType === 'short';
    const msg = isShort
      ? lang === 'ar'
        ? `${art.title ? `${art.title}\n\n` : ''}${art.content}\n\n— ${t('written_by_attribution')}\n${shareUrl}`
        : `${art.title ? `${art.title}\n\n` : ''}${art.content}\n\n— Ustādh Abu Sa'eed Ibn Baydoah\n${shareUrl}`
      : lang === 'ar'
      ? `فائدة علمية بعنوان «${art.title}» للأستاذ أبي سعيد ابن بيضاء:\n${shareUrl}`
      : `Read "${art.title}" by Ustādh Abu Sa'eed Ibn Baydoah:\n${shareUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const handleCopyContent = (art: Article) => {
    const titleBlock = art.title?.trim() ? `${art.title.trim()}\n\n` : '';
    const datePart = art.date?.trim() ? ` - ${art.date.trim()}` : '';
    const text = `${titleBlock}${art.content}\n\n[${t('written_by_attribution')}${datePart}]`;
    navigator.clipboard.writeText(text);
    setCopiedId(art.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const longArticles = useMemo(
    () => articles.filter(a => a.lengthType !== 'short'),
    [articles]
  );
  const shortArticles = useMemo(
    () => articles.filter(a => a.lengthType === 'short'),
    [articles]
  );
  const tabArticles = activeLengthTab === 'short' ? shortArticles : longArticles;

  const filteredArticles = useMemo(() => {
    const filtered = tabArticles.filter(art => {
      const matchesType = activeLengthTab === 'short' || selectedType === 'all' || art.type === selectedType;
      const matchesSaved = !showSavedOnly || savedIds.includes(art.id);
      const matchesTag = !selectedTag || (art.tags || []).includes(selectedTag);
      const matchesSearch =
        !searchQuery.trim() ||
        (art.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (art.summary || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (art.content || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (art.tags || []).some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchesType && matchesSaved && matchesTag && matchesSearch;
    });

    if (sortBy === 'popular') {
      return [...filtered].sort((a, b) => (b.views || 0) - (a.views || 0));
    }
    return filtered;
  }, [tabArticles, activeLengthTab, selectedType, showSavedOnly, savedIds, selectedTag, searchQuery, sortBy]);

  const savedCount = savedIds.filter(id => tabArticles.some(a => a.id === id)).length;
  const hasActiveFilters =
    (activeLengthTab === 'long' && selectedType !== 'all') ||
    showSavedOnly ||
    Boolean(selectedTag) ||
    sortBy !== 'latest' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedType('all');
    setShowSavedOnly(false);
    setSelectedTag(null);
    setSortBy('latest');
    setSearchQuery('');
  };

  const effectivePageSize =
    pageSize <= 0 || pageSize >= filteredArticles.length
      ? Math.max(filteredArticles.length, 1)
      : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startOffset = (safePage - 1) * effectivePageSize;
  const paginatedArticles = filteredArticles.slice(
    startOffset,
    startOffset + effectivePageSize
  );

  const relatedArticles = useMemo(() => {
    if (!readingArticle) return [];
    const currentTags = new Set(readingArticle.tags || []);
    return articles
      .filter(a => a.id !== readingArticle.id)
      .map(a => {
        const overlap = (a.tags || []).filter(tag => currentTags.has(tag)).length;
        const sameCat = a.category === readingArticle.category ? 2 : 0;
        const sameType = a.type === readingArticle.type ? 1 : 0;
        return { article: a, score: overlap * 3 + sameCat + sameType };
      })
      .sort((a, b) => b.score - a.score || (b.article.views || 0) - (a.article.views || 0))
      .slice(0, 2)
      .map(entry => entry.article);
  }, [articles, readingArticle]);

  const getBodyFontClass = () => {
    switch (fontSize) {
      case 'large':
        return 'text-lg sm:text-xl leading-[2.15]';
      case 'xlarge':
        return 'text-xl sm:text-2xl leading-[2.3]';
      default:
        return 'text-base sm:text-lg leading-loose';
    }
  };

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Header Banner */}
      <div className="bg-[#0F382C] text-[#FDFBF7] rounded-2xl px-5 py-5 sm:px-7 sm:py-6 relative overflow-hidden shadow-sm">
        <div className="absolute inset-0 bg-arabesque-dark opacity-25 pointer-events-none" />
        <div className="relative z-10 max-w-2xl space-y-1">
          <h2 className="font-amiri font-bold text-2xl sm:text-3xl text-[#FDFBF7]">
            {t('articles_header_title')}
          </h2>
          <p className="font-naskh text-[#DFC7A5]/90 text-xs sm:text-sm leading-relaxed">
            {t('articles_header_desc')}
          </p>
        </div>
      </div>

      {/* Long / Short Reflects Tab Switcher */}
      {!readingArticle && (
        <div
          className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-[#E8DCC9] shadow-xs font-readex text-xs sm:text-sm dark:bg-[#0D211B] dark:border-[#22473B]"
          role="tablist"
          aria-label={lang === 'ar' ? 'تصنيف الخواطر' : 'Reflection length'}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeLengthTab === 'long'}
            onClick={() => {
              setActiveLengthTab('long');
              setSelectedTag(null);
              setShowSavedOnly(false);
            }}
            className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-2 transition ${
              activeLengthTab === 'long'
                ? 'bg-[#0F382C] text-[#FDFBF7] shadow-xs dark:bg-[#195442]'
                : 'text-[#0F382C] hover:bg-[#F4EFE6] dark:text-[#F3ECE0] dark:hover:bg-[#173A2F]'
            }`}
          >
            <FileText className={`w-4 h-4 ${activeLengthTab === 'long' ? 'text-[#DFC7A5]' : 'text-[#8C6D3B] dark:text-[#DFC7A5]'}`} />
            <span>{lang === 'ar' ? 'الخواطر المطوّلة' : 'Long Reflections'}</span>
            <span
              className={`text-[11px] font-latin tabular-nums px-1.5 py-0.5 rounded-md ${
                activeLengthTab === 'long'
                  ? 'bg-white/15 text-[#DFC7A5]'
                  : 'bg-[#F4EFE6] text-[#8C6D3B] dark:bg-[#122B23] dark:text-[#DFC7A5]'
              }`}
            >
              {longArticles.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeLengthTab === 'short'}
            onClick={() => {
              setActiveLengthTab('short');
              setSelectedTag(null);
              setShowSavedOnly(false);
            }}
            className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-2 transition ${
              activeLengthTab === 'short'
                ? 'bg-[#0F382C] text-[#FDFBF7] shadow-xs dark:bg-[#195442]'
                : 'text-[#0F382C] hover:bg-[#F4EFE6] dark:text-[#F3ECE0] dark:hover:bg-[#173A2F]'
            }`}
          >
            <Sparkles className={`w-4 h-4 ${activeLengthTab === 'short' ? 'text-[#DFC7A5]' : 'text-[#8C6D3B] dark:text-[#DFC7A5]'}`} />
            <span>{lang === 'ar' ? 'خواطر قصيرة وحِكم' : 'Short Wisdom'}</span>
            <span
              className={`text-[11px] font-latin tabular-nums px-1.5 py-0.5 rounded-md ${
                activeLengthTab === 'short'
                  ? 'bg-white/15 text-[#DFC7A5]'
                  : 'bg-[#F4EFE6] text-[#8C6D3B] dark:bg-[#122B23] dark:text-[#DFC7A5]'
              }`}
            >
              {shortArticles.length}
            </span>
          </button>
        </div>
      )}

      {/* Full Reading View if an article is open */}
      {readingArticle ? (
        <div
          ref={articleBodyRef}
          className="bg-white rounded-3xl border border-[#E8DCC9] shadow-xl overflow-hidden dark:bg-[#0D211B] dark:border-[#22473B]"
        >
          {/* Sticky Top Reading Progress Bar */}
          <div className="sticky top-0 z-20 bg-[#FAF6EE]/95 backdrop-blur-xs border-b border-[#E8DCC9] dark:bg-[#10261F]/95 dark:border-[#22473B]">
            <div className="h-1 w-full bg-[#E8DCC9]/60 dark:bg-[#1A3B30]">
              <div
                className="h-full bg-gradient-to-r from-[#0F382C] via-[#164E3D] to-[#C5A880] transition-all duration-150"
                style={{ width: `${readProgress}%` }}
              />
            </div>

            <div className="px-6 sm:px-10 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={handleCloseArticle}
                className="inline-flex items-center gap-2 text-xs font-readex font-bold text-[#0F382C] hover:text-[#164E3D] px-3 py-1.5 rounded-lg bg-white border border-[#E0D4C1] dark:bg-[#0D211B] dark:border-[#264D40] dark:text-[#F3ECE0] dark:hover:text-[#DFC7A5]"
              >
                <ArrowRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
                <span>{t('back_to_articles')}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {/* Font Size Selector */}
                <div className="inline-flex items-center gap-1 rounded-lg border border-[#E0D4C1] bg-white p-0.5 font-readex dark:bg-[#0D211B] dark:border-[#264D40]">
                  <Sliders className="w-3.5 h-3.5 text-[#A58455] mx-1.5 dark:text-[#DFC7A5]" />
                  <button
                    type="button"
                    onClick={() => handleChangeFontSize('normal')}
                    className={`px-2 py-1 text-[11px] rounded transition ${
                      fontSize === 'normal'
                        ? 'bg-[#0F382C] text-white font-bold dark:bg-[#195442]'
                        : 'text-[#1E1E1E] hover:bg-[#F4EFE6] dark:hover:bg-[#173A2F] dark:text-[#F3ECE0]'
                    }`}
                  >
                    {t('font_normal')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeFontSize('large')}
                    className={`px-2 py-1 text-[11px] rounded transition ${
                      fontSize === 'large'
                        ? 'bg-[#0F382C] text-white font-bold dark:bg-[#195442]'
                        : 'text-[#1E1E1E] hover:bg-[#F4EFE6] dark:hover:bg-[#173A2F] dark:text-[#F3ECE0]'
                    }`}
                  >
                    {t('font_large')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeFontSize('xlarge')}
                    className={`px-2 py-1 text-[11px] rounded transition ${
                      fontSize === 'xlarge'
                        ? 'bg-[#0F382C] text-white font-bold dark:bg-[#195442]'
                        : 'text-[#1E1E1E] hover:bg-[#F4EFE6] dark:hover:bg-[#173A2F] dark:text-[#F3ECE0]'
                    }`}
                  >
                    {t('font_grand')}
                  </button>
                </div>

                {/* Bookmark Toggle */}
                <button
                  type="button"
                  onClick={() => toggleSaveArticle(readingArticle.id)}
                  className={`inline-flex items-center gap-1.5 text-xs font-readex font-semibold px-3 py-1.5 rounded-lg border transition ${
                    savedIds.includes(readingArticle.id)
                      ? 'bg-[#FAF3E3] border-[#C5A880] text-[#8C5B15] dark:bg-[#1E2A1E] dark:text-[#E8C589]'
                      : 'bg-white border-[#E0D4C1] text-[#0F382C] hover:bg-[#F4EFE6] dark:bg-[#0D211B] dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      savedIds.includes(readingArticle.id) ? 'fill-[#C5A880] text-[#8C5B15] dark:text-[#E8C589]' : 'text-[#A58455] dark:text-[#DFC7A5]'
                    }`}
                  />
                  <span>
                    {savedIds.includes(readingArticle.id) ? t('saved_article') : t('save_article')}
                  </span>
                </button>

                {/* Share Link */}
                <button
                  type="button"
                  onClick={() => handleShareArticle(readingArticle)}
                  className="inline-flex items-center gap-1.5 text-xs font-readex font-semibold text-[#0F382C] bg-white hover:bg-[#F4EFE6] px-3 py-1.5 rounded-lg border border-[#E0D4C1] transition dark:bg-[#0D211B] dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]"
                >
                  {copiedLinkId === readingArticle.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-700 dark:text-emerald-300">{t('link_copied')}</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                      <span>{t('share_article')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="p-8 sm:p-12 space-y-8">
            {/* Article Header */}
            <div className="border-b border-[#C5A880]/30 pb-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#0F382C]/10 text-[#0F382C] border border-[#C5A880]/40 font-readex font-semibold dark:bg-[#1B5744]/35 dark:text-[#F3ECE0]">
                    {translateArticleType(readingArticle.type)}
                  </span>
                  <span className="text-xs px-2.5 py-0.5 rounded bg-[#F4EFE6] text-[#A58455] font-readex font-medium dark:bg-[#122B23] dark:text-[#DFC7A5]">
                    {translateCategory(readingArticle.category)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[#1E1E1E]/70 font-readex dark:text-[#A8B7B0]">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                    <span>
                      {estimateReadingMinutes(readingArticle.content)} {t('min_read')}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 font-semibold text-[#0F382C] dark:text-[#F3ECE0]">
                    <Eye className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                    <span>
                      {readingArticle.views || 1} {t('views_label')}
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                    <span>{readingArticle.date}</span>
                  </span>
                </div>
              </div>

              {readingArticle.title?.trim() && (
                <h1 className="font-amiri font-bold text-3xl sm:text-4xl text-[#0F382C] mb-4 dark:text-[#F3ECE0]">
                  {readingArticle.title}
                </h1>
              )}

              {/* Tags */}
              <div className="flex flex-wrap items-center gap-1.5">
                {readingArticle.tags.map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSelectedTag(tag);
                      handleCloseArticle();
                    }}
                    className="text-[11px] font-readex px-2.5 py-0.5 rounded bg-[#FDFBF7] border border-[#C5A880]/30 text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] transition dark:bg-[#081511] dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Article Body */}
            <div className={`font-naskh text-[#1E1E1E] space-y-4 whitespace-pre-line select-text dark:text-[#F3ECE0] ${getBodyFontClass()}`}>
              {readingArticle.content}
            </div>

            {/* Engagement & Sharing Actions */}
            <div className="pt-6 border-t border-[#C5A880]/30 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleLikeArticle(readingArticle.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-readex flex items-center gap-2 font-semibold border transition ${
                    likedIds.includes(readingArticle.id)
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-2xs dark:bg-emerald-950/55 dark:border-emerald-600/50 dark:text-emerald-200'
                      : 'bg-[#FAF6EE] border-[#E0D4C1] text-[#0F382C] hover:bg-[#F4EFE6] dark:bg-[#10261F] dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      likedIds.includes(readingArticle.id)
                        ? 'fill-emerald-600 text-emerald-600 dark:text-emerald-400'
                        : 'text-[#A58455] dark:text-[#DFC7A5]'
                    }`}
                  />
                  <span>
                    {likedIds.includes(readingArticle.id) ? t('benefited_done') : t('benefited_btn')}
                  </span>
                </button>

                <button
                  onClick={() => handleCopyContent(readingArticle)}
                  className="px-4 py-2 rounded-xl bg-[#0F382C] text-white hover:bg-[#164E3D] text-xs font-readex flex items-center gap-2 shadow-sm font-semibold dark:bg-[#195442] dark:hover:bg-[#216B54]"
                >
                  {copiedId === readingArticle.id ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>{t('article_copied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#DFC7A5]" />
                      <span>{t('copy_full_article')}</span>
                    </>
                  )}
                </button>

                <a
                  href={getWhatsAppShareHref(readingArticle)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/40 text-[#0F382C] text-xs font-readex font-semibold flex items-center gap-2 transition dark:text-[#F3ECE0]"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                  <span>{t('share_whatsapp')}</span>
                </a>
              </div>

              <span className="text-xs font-amiri text-[#A58455] dark:text-[#DFC7A5]">
                «{t('written_by_attribution')}»
              </span>
            </div>

            {/* Related Reflections & Articles */}
            {relatedArticles.length > 0 && (
              <div className="pt-8 border-t border-[#E8DCC9] space-y-4 dark:border-[#22473B]">
                <h3 className="font-amiri font-bold text-xl text-[#0F382C] flex items-center gap-2 dark:text-[#F3ECE0]">
                  <Sparkles className="w-4 h-4 text-[#A58455] dark:text-[#DFC7A5]" />
                  <span>{t('related_articles')}</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {relatedArticles.map(rel => (
                    <div
                      key={rel.id}
                      onClick={() => handleOpenArticle(rel)}
                      className="p-5 rounded-2xl bg-[#FAF6EE] border border-[#E8DCC9] hover:border-[#0F382C]/40 cursor-pointer transition group dark:bg-[#10261F] dark:border-[#22473B] dark:hover:border-[#C5A880]/50"
                    >
                      <div className="flex items-center justify-between text-[11px] font-readex text-[#8C6D3B] mb-1.5 dark:text-[#DFC7A5]">
                        <span className="font-semibold text-[#0F382C] dark:text-[#F3ECE0]">{translateArticleType(rel.type)}</span>
                        <span className="flex items-center gap-2">
                          <span className="flex items-center gap-1">
                            <Eye className="w-3 h-3" />
                            {rel.views || 1}
                          </span>
                          <span>• {rel.date}</span>
                        </span>
                      </div>
                      <h4 className="font-amiri font-bold text-lg text-[#0F382C] group-hover:text-[#164E3D] mb-1 dark:text-[#F3ECE0]">
                        {rel.title?.trim() || rel.content.replace(/\s+/g, ' ').trim().slice(0, 60)}
                      </h4>
                      <p className="font-naskh text-xs text-[#2D332F] line-clamp-2 dark:text-[#D5DBD6]">
                        {rel.summary || rel.content.slice(0, 120)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Compact Filters Bar */}
          <div className="bg-white rounded-2xl border border-[#E8DCC9] p-3.5 sm:p-4 shadow-xs space-y-3 dark:bg-[#0D211B] dark:border-[#22473B]">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              {/* Search */}
              <div className={`relative ${activeLengthTab === 'short' ? 'md:col-span-7' : 'md:col-span-5'}`}>
                <Search className="w-4 h-4 text-[#8C6D3B] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={
                    activeLengthTab === 'short'
                      ? lang === 'ar'
                        ? 'ابحث في الحكم والآثار القصيرة...'
                        : 'Search short wisdom & athar...'
                      : t('search_articles_placeholder')
                  }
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

              {/* Type dropdown (long reflects only) */}
              {activeLengthTab === 'long' && (
                <div className="relative md:col-span-3">
                  <FileText className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
                  <select
                    value={selectedType}
                    onChange={e => {
                      setSelectedType(e.target.value);
                      setShowSavedOnly(false);
                    }}
                    aria-label={t('article_type_filter')}
                    className="w-full ps-8 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
                  >
                    <option value="all">{t('all_articles')} ({tabArticles.length})</option>
                    {(['خواطر ابن بيضاء', 'بحث أكاديمي', 'مقال عقدي', 'مقال لغوي'] as const).map(typeKey => (
                      <option key={typeKey} value={typeKey}>
                        {translateArticleType(typeKey)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
                </div>
              )}

              {/* Sort dropdown */}
              <div className={`relative ${activeLengthTab === 'short' ? 'md:col-span-3' : 'md:col-span-2'}`}>
                <ArrowUpDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as 'latest' | 'popular')}
                  aria-label={t('sort_latest')}
                  className="w-full ps-8 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
                >
                  <option value="latest">{t('sort_latest')}</option>
                  <option value="popular">{t('sort_popular')}</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
              </div>

              {/* Saved toggle */}
              <button
                type="button"
                onClick={() => setShowSavedOnly(prev => !prev)}
                aria-pressed={showSavedOnly}
                className={`md:col-span-2 px-3 py-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-readex transition whitespace-nowrap ${
                  showSavedOnly
                    ? 'bg-[#FAF3E3] border-[#C5A880] text-[#8C5B15] font-bold dark:bg-[#1E2A1E] dark:text-[#E8C589]'
                    : 'bg-[#FDFBF7] border-[#E0D4C1] text-[#0F382C] hover:bg-[#F4EFE6] font-medium dark:bg-[#081511] dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]'
                }`}
              >
                <Bookmark
                  className={`w-3.5 h-3.5 shrink-0 ${showSavedOnly ? 'fill-[#C5A880] text-[#8C5B15] dark:text-[#E8C589]' : 'text-[#8C6D3B] dark:text-[#DFC7A5]'}`}
                />
                <span>
                  {t('saved_only')} ({savedCount})
                </span>
              </button>
            </div>

            {/* Utility strip: count + active tag + reset + per-page */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#EADFCB]/80 text-xs font-readex dark:border-[#204236]/80">
              <div className="flex flex-wrap items-center gap-3 text-[#8C6D3B] dark:text-[#DFC7A5]">
                <span className="tabular-nums">
                  {activeLengthTab === 'short'
                    ? lang === 'ar'
                      ? `${filteredArticles.length} من ${tabArticles.length} خاطرة قصيرة`
                      : `${filteredArticles.length} of ${tabArticles.length} short wisdom`
                    : lang === 'ar'
                    ? `${filteredArticles.length} من ${tabArticles.length} مقال`
                    : `${filteredArticles.length} of ${tabArticles.length} articles`}
                </span>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => setSelectedTag(null)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0F382C] text-white text-[11px] font-medium dark:bg-[#195442]"
                  >
                    <span>#{selectedTag}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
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

                {activeLengthTab === 'long' && (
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
                )}
              </div>
            </div>
          </div>

          {/* Empty State / Short Wisdom Cards / Table View / Articles Grid */}
          {paginatedArticles.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-[#E8DCC9] shadow-xs space-y-2 dark:bg-[#0D211B] dark:border-[#22473B]">
              {activeLengthTab === 'short' ? (
                <Sparkles className="w-10 h-10 text-[#C5A880] mx-auto opacity-70" />
              ) : (
                <FileText className="w-10 h-10 text-[#C5A880] mx-auto opacity-70" />
              )}
              <p className="font-amiri font-bold text-2xl text-[#0F382C] dark:text-[#F3ECE0]">
                {showSavedOnly
                  ? lang === 'ar'
                    ? 'قائمة المحفوظات فارغة حالياً'
                    : 'Your saved reading list is empty'
                  : activeLengthTab === 'short'
                  ? lang === 'ar'
                    ? 'لا توجد خواطر قصيرة أو حِكم مطابقة حالياً'
                    : 'No short wisdom or athar found yet'
                  : lang === 'ar'
                  ? 'لا توجد مقالات أو خواطر مطابقة للبحث'
                  : 'No matching reflections or papers found'}
              </p>
              <p className="text-xs font-readex text-[#8C6D3B] dark:text-[#DFC7A5]">
                {showSavedOnly
                  ? lang === 'ar'
                    ? 'اضغط على أيقونة الحفظ في أي خاطرة لإضافتها إلى قائمة القراءة لاحقاً.'
                    : 'Tap the bookmark icon on any reflection to save it for later reading.'
                  : lang === 'ar'
                  ? 'جرّب مسح المرشحات أو البحث بكلمات أخرى.'
                  : 'Try clearing active filters or searching another keyword.'}
              </p>
            </div>
          ) : activeLengthTab === 'short' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-7">
              {paginatedArticles.map(art => {
                const isSaved = savedIds.includes(art.id);
                const isLiked = likedIds.includes(art.id);
                return (
                  <article
                    key={art.id}
                    className="bg-white rounded-3xl border border-[#E8DCC9] shadow-[0_2px_12px_-2px_rgba(15,56,44,0.04)] hover:border-[#C5A880] transition flex flex-col justify-between p-6 sm:p-8 dark:bg-[#0D211B] dark:border-[#22473B] dark:hover:border-[#C5A880]/60"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-9 h-9 rounded-xl bg-[#FAF4E8] border border-[#E8DCC9] text-[#A58455] flex items-center justify-center shrink-0 dark:bg-[#122B23] dark:border-[#264D40] dark:text-[#DFC7A5]">
                          <Quote className="w-4 h-4" />
                        </div>
                        <div className="flex items-center gap-2.5 text-[11px] font-readex text-[#8C6D3B] dark:text-[#DFC7A5]">
                          {art.category && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F4EFE6] text-[#0F382C] font-medium dark:bg-[#122B23] dark:text-[#DFC7A5]">
                              {translateCategory(art.category)}
                            </span>
                          )}
                          {art.date && (
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              <span>{art.date}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {art.title?.trim() && (
                        <h3 className="font-amiri font-bold text-xl text-[#0F382C] dark:text-[#F3ECE0]" dir="rtl">
                          {art.title}
                        </h3>
                      )}

                      <p
                        dir="rtl"
                        className="font-amiri text-lg sm:text-[22px] text-[#1E1E1E] leading-[2] whitespace-pre-line select-text text-right dark:text-[#F3ECE0]"
                      >
                        {art.content}
                      </p>

                      {(art.tags || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {art.tags.slice(0, 4).map(tag => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setSelectedTag(tag)}
                              className="text-[10px] font-readex px-2 py-0.5 rounded bg-[#FDFBF7] border border-[#C5A880]/30 text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] transition dark:bg-[#081511] dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                            >
                              #{tag}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-6 pt-4 border-t border-[#EADFCB]/80 flex items-center justify-between gap-2 text-xs font-readex dark:border-[#204236]/80">
                      <button
                        type="button"
                        onClick={() => toggleLikeArticle(art.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition ${
                          isLiked
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold dark:bg-emerald-950/55 dark:border-emerald-600/50 dark:text-emerald-200'
                            : 'bg-[#FDFBF7] border-[#E0D4C1] text-[#0F382C] hover:bg-[#F4EFE6] dark:bg-[#081511] dark:border-[#264D40] dark:text-[#F3ECE0] dark:hover:bg-[#173A2F]'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-emerald-600 text-emerald-600 dark:fill-emerald-400 dark:text-emerald-400' : 'text-[#A58455] dark:text-[#DFC7A5]'}`} />
                        <span>{isLiked ? t('benefited') : t('benefited_btn')}</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <a
                          href={getWhatsAppShareHref(art)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg text-[#A58455] hover:bg-[#F4EFE6] hover:text-emerald-700 transition dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-emerald-300"
                          title={lang === 'ar' ? 'مشاركة عبر واتساب' : 'Share via WhatsApp'}
                          aria-label={lang === 'ar' ? 'مشاركة عبر واتساب' : 'Share via WhatsApp'}
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>

                        <button
                          type="button"
                          onClick={e => toggleSaveArticle(art.id, e)}
                          className={`p-1.5 rounded-lg transition ${
                            isSaved
                              ? 'text-[#8C5B15] bg-[#FAF3E3] dark:bg-[#1E2A1E] dark:text-[#E8C589]'
                              : 'text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]'
                          }`}
                          title={isSaved ? t('saved_article') : t('save_article')}
                          aria-label={isSaved ? t('saved_article') : t('save_article')}
                        >
                          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#C5A880]' : ''}`} />
                        </button>

                        <button
                          type="button"
                          onClick={e => handleShareArticle(art, e)}
                          className="p-1.5 rounded-lg text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] transition dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                          title={t('share_article')}
                          aria-label={t('share_article')}
                        >
                          {copiedLinkId === art.id ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyContent(art)}
                          className="p-1.5 rounded-lg text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] transition dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                          title={t('copy_full_article')}
                          aria-label={t('copy_full_article')}
                        >
                          {copiedId === art.id ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : displayMode === 'table' ? (
            <div className="bg-white rounded-2xl border border-[#E8DCC9] overflow-hidden shadow-xs dark:bg-[#0D211B] dark:border-[#22473B]">
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-readex">
                  <thead className="bg-[#FAF6EE] border-b border-[#E8DCC9] text-[#8C6D3B] dark:bg-[#10261F] dark:border-[#22473B] dark:text-[#DFC7A5]">
                    <tr>
                      <th className="py-3 px-3 text-center w-10">#</th>
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'العنوان / الملخص' : 'Title'}</th>
                      <th className="py-3 px-3 text-start hidden sm:table-cell">{lang === 'ar' ? 'النوع' : 'Type'}</th>
                      <th className="py-3 px-3 text-center hidden lg:table-cell">{lang === 'ar' ? 'المدة' : 'Read'}</th>
                      <th className="py-3 px-3 text-center hidden md:table-cell">{t('views_label')}</th>
                      <th className="py-3 px-3 text-center hidden md:table-cell">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                      <th className="py-3 px-4 text-center w-40">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EADFCB] dark:divide-[#204236]">
                    {paginatedArticles.map((art, idx) => {
                      const isKhatira = art.type === 'خواطر ابن بيضاء';
                      const isSaved = savedIds.includes(art.id);
                      const mins = estimateReadingMinutes(art.content);
                      return (
                        <tr
                          key={art.id}
                          onClick={() => handleOpenArticle(art)}
                          className="hover:bg-[#FDFBF7] transition cursor-pointer group dark:hover:bg-[#132C24]"
                        >
                          <td className="py-3 px-3 text-center font-latin tabular-nums text-[#8C6D3B] dark:text-[#DFC7A5]">
                            {startOffset + idx + 1}
                          </td>
                          <td className="py-3 px-4 min-w-[200px]">
                            <div className="font-amiri font-bold text-base text-[#0F382C] group-hover:text-[#164E3D] dark:text-[#F3ECE0]">
                              {art.title}
                            </div>
                            <div className="text-[11px] text-[#8C6D3B] truncate max-w-md font-naskh dark:text-[#DFC7A5]">
                              {art.summary || art.content.slice(0, 100)}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap hidden sm:table-cell">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                isKhatira
                                  ? 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/45 dark:border-amber-700/50 dark:text-amber-200'
                                  : 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200'
                              }`}
                            >
                              {translateArticleType(art.type)}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center text-[#8C6D3B] whitespace-nowrap hidden lg:table-cell dark:text-[#DFC7A5]">
                            {mins} {t('min_read')}
                          </td>
                          <td className="py-3 px-3 text-center font-latin tabular-nums font-semibold text-[#0F382C] hidden md:table-cell dark:text-[#F3ECE0]">
                            {art.views || 1}
                          </td>
                          <td className="py-3 px-3 text-center text-[#8C6D3B] whitespace-nowrap hidden md:table-cell dark:text-[#DFC7A5]">
                            {art.date}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  handleOpenArticle(art);
                                }}
                                className="h-8 px-2.5 rounded-lg bg-[#0F382C] hover:bg-[#164E3D] text-[#FDFBF7] text-[11px] font-semibold transition whitespace-nowrap dark:bg-[#195442] dark:hover:bg-[#216B54]"
                              >
                                {lang === 'ar' ? 'قراءة' : 'Read'}
                              </button>
                              <button
                                type="button"
                                onClick={e => toggleSaveArticle(art.id, e)}
                                className={`w-8 h-8 rounded-lg border flex items-center justify-center transition ${
                                  isSaved
                                    ? 'border-[#C5A880] bg-[#FAF3E3] text-[#8C5B15] dark:bg-[#1E2A1E] dark:text-[#E8C589]'
                                    : 'border-[#E0D4C1] text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]'
                                }`}
                                title={isSaved ? t('saved_article') : t('save_article')}
                                aria-label={isSaved ? t('saved_article') : t('save_article')}
                              >
                                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#C5A880]' : ''}`} />
                              </button>
                              <button
                                type="button"
                                onClick={e => handleShareArticle(art, e)}
                                className="w-8 h-8 rounded-lg border border-[#E0D4C1] text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] flex items-center justify-center transition dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                                title={t('share_article')}
                                aria-label={t('share_article')}
                              >
                                {copiedLinkId === art.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Share2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  handleCopyContent(art);
                                }}
                                className="w-8 h-8 rounded-lg border border-[#E0D4C1] text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] flex items-center justify-center transition dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                                title={t('copy_full_article')}
                                aria-label={t('copy_full_article')}
                              >
                                {copiedId === art.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-10">
              {paginatedArticles.map(art => {
                const isKhatira = art.type === 'خواطر ابن بيضاء';
                const isSaved = savedIds.includes(art.id);
                const mins = estimateReadingMinutes(art.content);

                return (
                  <div
                    key={art.id}
                    className="bg-white rounded-3xl border border-[#E8DCC9] shadow-[0_2px_12px_-2px_rgba(15,56,44,0.04)] hover:shadow-lg hover:border-[#0F382C]/40 transition flex flex-col justify-between p-7 sm:p-8 group dark:bg-[#0D211B] dark:border-[#22473B] dark:hover:border-[#C5A880]/50"
                  >
                    <div>
                      {/* Header line */}
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span
                          className={`text-[11px] font-readex font-semibold px-2.5 py-0.5 rounded-full border ${
                            isKhatira
                              ? 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/45 dark:border-amber-700/50 dark:text-amber-200'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200'
                          }`}
                        >
                          {translateArticleType(art.type)}
                        </span>
                        <div className="flex items-center gap-3 text-xs text-[#A58455] font-readex dark:text-[#DFC7A5]">
                          <span className="flex items-center gap-1 font-semibold text-[#0F382C] dark:text-[#F3ECE0]" title={t('views_label')}>
                            <Eye className="w-3.5 h-3.5 text-[#A58455] dark:text-[#DFC7A5]" />
                            <span>{art.views || 1}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{art.date}</span>
                          </span>
                        </div>
                      </div>

                      {/* Title */}
                      <h3
                        onClick={() => handleOpenArticle(art)}
                        className="font-amiri font-bold text-2xl text-[#0F382C] mb-2 group-hover:text-[#164E3D] cursor-pointer transition dark:text-[#F3ECE0]"
                      >
                        {art.title}
                      </h3>

                      {/* Summary */}
                      <p className="font-naskh text-sm text-[#1E1E1E]/80 leading-relaxed line-clamp-3 mb-4 dark:text-[#D5DBD6]">
                        {art.summary || art.content.slice(0, 160) + '...'}
                      </p>

                      {/* Tags + Reading Time */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <div className="flex flex-wrap gap-1">
                          {art.tags.slice(0, 3).map(tag => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setSelectedTag(tag)}
                              className="text-[10px] font-readex px-2 py-0.5 rounded bg-[#FDFBF7] border border-[#C5A880]/30 text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] transition dark:bg-[#081511] dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                            >
                              #{tag}
                            </button>
                          ))}
                        </div>
                        <span className="text-[11px] font-readex text-[#8C6D3B] flex items-center gap-1 dark:text-[#DFC7A5]">
                          <Clock className="w-3 h-3" />
                          <span>
                            {mins} {t('min_read')}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Actions footer */}
                    <div className="pt-4 border-t border-[#C5A880]/20 flex items-center justify-between text-xs font-readex">
                      <button
                        onClick={() => handleOpenArticle(art)}
                        className="text-[#0F382C] hover:underline font-bold flex items-center gap-1 dark:text-[#F3ECE0]"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{t('read_full')}</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => toggleSaveArticle(art.id, e)}
                          className={`p-1.5 rounded-lg transition ${
                            isSaved
                              ? 'text-[#8C5B15] bg-[#FAF3E3] dark:bg-[#1E2A1E] dark:text-[#E8C589]'
                              : 'text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]'
                          }`}
                          title={isSaved ? t('saved_article') : t('save_article')}
                          aria-label={isSaved ? t('saved_article') : t('save_article')}
                        >
                          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#C5A880]' : ''}`} />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => handleShareArticle(art, e)}
                          className="p-1.5 rounded-lg text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] transition dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                          title={t('share_article')}
                          aria-label={t('share_article')}
                        >
                          {copiedLinkId === art.id ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          onClick={() => handleCopyContent(art)}
                          className="p-1.5 rounded-lg text-[#A58455] hover:bg-[#F4EFE6] hover:text-[#0F382C] transition dark:hover:bg-[#173A2F] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                          title={t('copy_full_article')}
                        >
                          {copiedId === art.id ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <Pagination
            currentPage={safePage}
            totalItems={filteredArticles.length}
            pageSize={effectivePageSize}
            onPageChange={(page) => {
              setCurrentPage(page);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      )}
    </div>
  );
};
