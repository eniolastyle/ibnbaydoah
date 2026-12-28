import React, { useState, useEffect, useMemo } from 'react';
import { AudioCourse } from '../types';
import { useAudio, ActiveTrack } from '../context/AudioContext';
import {
  formatDurationSeconds,
  parseDurationToSeconds,
  summarizeCourseDuration,
} from '../utils/audioDuration';
import { buildAudioUrl } from '../utils/audioUrl';
import { useLanguage } from '../context/LanguageContext';
import { Pagination } from './Pagination';
import { getShareableUrl, copyShareUrl } from '../utils/routing';
import {
  Headphones,
  Play,
  Pause,
  Search,
  CheckCircle,
  Radio,
  Clock,
  ListMusic,
  ChevronDown,
  ChevronUp,
  FileText,
  Share2,
  Check,
  LayoutGrid,
  Table2,
  Layers,
  BookOpen,
  RotateCcw,
  X,
  History,
} from 'lucide-react';

interface AudioLecturesHubProps {
  audios: AudioCourse[];
  audioBaseUrl?: string;
  categories: string[];
  initialCourseId?: string | null;
  onSelectCourse?: (courseId: string | null) => void;
}

type DisplayMode = 'cards' | 'table';

const VIEW_MODE_KEY = 'ibnbaydoah_audio_view_mode';
const PAGE_SIZE_KEY = 'ibnbaydoah_audio_page_size';
const PAGE_SIZE_OPTIONS = [6, 12, 24, 48];

function readStoredViewMode(): DisplayMode {
  if (typeof window === 'undefined') return 'cards';
  try {
    const val = window.localStorage.getItem(VIEW_MODE_KEY);
    return val === 'table' ? 'table' : 'cards';
  } catch {
    return 'cards';
  }
}

function readStoredPageSize(): number {
  if (typeof window === 'undefined') return 6;
  try {
    const raw = Number(window.localStorage.getItem(PAGE_SIZE_KEY));
    if (PAGE_SIZE_OPTIONS.includes(raw) || raw === 999999) return raw;
    return 6;
  } catch {
    return 6;
  }
}

export const AudioLecturesHub: React.FC<AudioLecturesHubProps> = ({
  audios,
  audioBaseUrl,
  categories,
  initialCourseId = null,
  onSelectCourse,
}) => {
  const { lang, t, translateCategory, translateLevel, translateAudioStatus } = useLanguage();
  const {
    playQueue,
    playTrack,
    togglePlay,
    resumeLastPlayed,
    clearLastPlayed,
    currentTrack,
    lastPlayed,
    currentTime,
    duration,
    isPlaying,
  } = useAudio();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [displayMode, setDisplayMode] = useState<DisplayMode>(() => readStoredViewMode());
  const [pageSize, setPageSize] = useState<number>(() => readStoredPageSize());
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(initialCourseId);
  const [copiedCourseId, setCopiedCourseId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const handleDisplayModeChange = (mode: DisplayMode) => {
    setDisplayMode(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
    try {
      window.localStorage.setItem(PAGE_SIZE_KEY, String(size));
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, selectedLevel, statusFilter, searchQuery, audios.length]);

  useEffect(() => {
    if (!initialCourseId) {
      setExpandedCourseId(null);
      return;
    }
    const idxInAll = audios.findIndex((a) => a.id === initialCourseId);
    if (idxInAll === -1) return;

    setSelectedCategory('all');
    setSelectedLevel('all');
    setStatusFilter('all');
    setSearchQuery('');
    setExpandedCourseId(initialCourseId);
    const effective = pageSize <= 0 ? audios.length || 1 : pageSize;
    const targetPage = Math.floor(idxInAll / effective) + 1;
    setCurrentPage(targetPage);

    setTimeout(() => {
      const el = document.getElementById(`audio-course-${initialCourseId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
  }, [initialCourseId, audios, pageSize]);

  const totalLessonsCount = useMemo(
    () => audios.reduce((sum, a) => sum + (a.lessons?.length || 0), 0),
    [audios]
  );

  const filteredAudios = useMemo(
    () =>
      audios.filter((course) => {
        const matchesCategory =
          selectedCategory === 'all' || course.category === selectedCategory;
        const matchesLevel =
          selectedLevel === 'all' ||
          course.levelId === selectedLevel ||
          course.level === selectedLevel;
        const matchesStatus = statusFilter === 'all' || course.status === statusFilter;
        const q = searchQuery.trim().toLowerCase();
        const matchesSearch =
          !q ||
          course.title.toLowerCase().includes(q) ||
          course.series.toLowerCase().includes(q) ||
          course.description.toLowerCase().includes(q);
        return matchesCategory && matchesLevel && matchesStatus && matchesSearch;
      }),
    [audios, selectedCategory, selectedLevel, statusFilter, searchQuery]
  );

  const effectivePageSize = pageSize <= 0 || pageSize >= filteredAudios.length ? Math.max(filteredAudios.length, 1) : pageSize;
  const paginatedAudios = filteredAudios.slice(
    (currentPage - 1) * effectivePageSize,
    currentPage * effectivePageSize
  );
  const startIndexOffset = (currentPage - 1) * effectivePageSize;

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    selectedLevel !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedLevel('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const getLessonDisplayDuration = (lesson: { duration?: string; durationSeconds?: number }) => {
    if (typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0) {
      return formatDurationSeconds(lesson.durationSeconds);
    }
    return lesson.duration || '';
  };

  const buildCourseTracks = (course: AudioCourse): ActiveTrack[] => {
    const lessons = course.lessons || [];
    return lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      series: course.title,
      courseId: course.id,
      category: course.category,
      level: course.level,
      levelId: course.levelId,
      audioUrl: buildAudioUrl(lesson.audioPath || lesson.audioUrl, audioBaseUrl),
      duration: getLessonDisplayDuration(lesson),
    }));
  };

  const handlePlayCourse = (course: AudioCourse) => {
    const lessons = course.lessons || [];
    const isCourseLoaded =
      currentTrack?.courseId === course.id ||
      currentTrack?.id === course.id ||
      lessons.some((l) => l.id === currentTrack?.id);

    if (isCourseLoaded) {
      togglePlay();
      return;
    }

    if (lessons.length > 0) {
      const tracks = buildCourseTracks(course);
      playQueue(tracks, 0);
      setExpandedCourseId(course.id);
    } else if (course.audioUrl) {
      playTrack({
        id: course.id,
        title: course.title,
        series: course.series,
        courseId: course.id,
        category: course.category,
        level: course.level,
        levelId: course.levelId,
        audioUrl: buildAudioUrl(course.audioUrl, audioBaseUrl),
        duration: course.duration,
      });
    }
  };

  const toggleCourseExpand = (id: string) => {
    const next = expandedCourseId === id ? null : id;
    setExpandedCourseId(next);
    onSelectCourse?.(next);
  };

  const handleShareCourse = async (course: AudioCourse) => {
    const url = getShareableUrl({ tab: 'audios', itemId: course.id });
    const ok = await copyShareUrl(url);
    if (ok) {
      setCopiedCourseId(course.id);
      setTimeout(() => setCopiedCourseId((prev) => (prev === course.id ? null : prev)), 2200);
    }
  };

  const getLevelTextClass = (levelId: string) => {
    switch (levelId) {
      case 'beginner':
      case 'مبتدئ':
        return 'text-emerald-800 dark:text-emerald-200';
      case 'intermediate':
      case 'متوسط':
        return 'text-amber-800 dark:text-amber-200';
      case 'advanced':
      case 'متقدم / مفصل':
      case 'متقدم':
        return 'text-purple-800 dark:text-purple-200';
      default:
        return 'text-[#0F382C] dark:text-[#F3ECE0]';
    }
  };

  // Resolve matching course for the last-played track so "Continue" loads the full playlist queue
  const lastPlayedCourse = useMemo(() => {
    if (!lastPlayed) return null;
    return (
      audios.find(
        (c) =>
          c.id === lastPlayed.track.courseId ||
          c.id === lastPlayed.track.id ||
          (c.lessons || []).some((l) => l.id === lastPlayed.track.id)
      ) || null
    );
  }, [lastPlayed, audios]);

  const isLastPlayedActive = Boolean(
    lastPlayed && currentTrack && currentTrack.id === lastPlayed.track.id
  );
  const displayLastPosition = isLastPlayedActive
    ? currentTime
    : lastPlayed?.position || 0;
  const displayLastDuration = isLastPlayedActive
    ? duration || lastPlayed?.duration || parseDurationToSeconds(lastPlayed?.track.duration)
    : lastPlayed?.duration || parseDurationToSeconds(lastPlayed?.track.duration);
  const lastPlayedProgressPct =
    displayLastDuration > 0
      ? Math.min(100, Math.max(0, (displayLastPosition / displayLastDuration) * 100))
      : 0;

  const handleResumeLastPlayed = () => {
    if (!lastPlayed) return;
    if (lastPlayedCourse && (lastPlayedCourse.lessons?.length || 0) > 0) {
      resumeLastPlayed(buildCourseTracks(lastPlayedCourse));
    } else {
      resumeLastPlayed();
    }
  };

  const handleJumpToLastCourse = () => {
    if (!lastPlayedCourse) return;
    const idx = audios.findIndex((a) => a.id === lastPlayedCourse.id);
    if (idx === -1) return;
    resetFilters();
    setExpandedCourseId(lastPlayedCourse.id);
    onSelectCourse?.(lastPlayedCourse.id);
    const targetPage = Math.floor(idx / effectivePageSize) + 1;
    setCurrentPage(targetPage);
    setTimeout(() => {
      document
        .getElementById(`audio-course-${lastPlayedCourse.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  const renderLessonPlaylist = (course: AudioCourse, courseTracks: ActiveTrack[]) => {
    const lessons = course.lessons || [];
    if (lessons.length === 0) return null;

    return (
      <div className="bg-[#FDFBF7] border-t border-[#E8DCC9] p-4 sm:p-5 space-y-1.5 dark:bg-[#081511] dark:border-[#22473B]">
        <div className="flex items-center justify-between text-xs font-readex text-[#8C6D3B] mb-2 dark:text-[#DFC7A5]">
          <span className="font-semibold flex items-center gap-1.5">
            <ListMusic className="w-3.5 h-3.5" />
            <span>
              {t('lessons_playlist')} ({lessons.length})
            </span>
          </span>
        </div>

        <div className="divide-y divide-[#EADFCB]/80 rounded-xl border border-[#E8DCC9] bg-white overflow-hidden dark:bg-[#0D211B] dark:border-[#22473B]">
          {lessons.map((lesson, idx) => {
            const isThisLessonLoaded = currentTrack?.id === lesson.id;
            const isThisLessonPlaying = isThisLessonLoaded && isPlaying;
            const isSavedHere =
              lastPlayed?.track.id === lesson.id && (lastPlayed?.position || 0) > 2;
            const durText = getLessonDisplayDuration(lesson);

            return (
              <div
                key={lesson.id}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs font-readex transition ${
                  isThisLessonLoaded ? 'bg-[#F4EFE6]/90' : 'hover:bg-[#FDFBF7] dark:hover:bg-[#132C24]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg font-latin tabular-nums font-bold flex items-center justify-center text-[11px] shrink-0 ${
                      isThisLessonLoaded
                        ? 'bg-[#0F382C] text-[#DFC7A5] dark:bg-[#195442]'
                        : 'bg-[#F4EFE6] text-[#0F382C] dark:bg-[#122B23] dark:text-[#F3ECE0]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <span className="font-medium text-[#1E1E1E] block truncate sm:whitespace-normal dark:text-[#F3ECE0]">
                      {lesson.title}
                    </span>
                    {isSavedHere && !isThisLessonPlaying && (
                      <span className="text-[11px] text-[#8C6D3B] font-latin tabular-nums dark:text-[#DFC7A5]">
                        {lang === 'ar' ? 'آخر موضع: ' : 'Saved at '}
                        {formatDurationSeconds(lastPlayed!.position)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {durText && (
                    <span dir="ltr" className="text-[#8C6D3B] font-latin tabular-nums dark:text-[#DFC7A5]">
                      {durText}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (isSavedHere && !isThisLessonLoaded) {
                        resumeLastPlayed(courseTracks);
                      } else {
                        playQueue(courseTracks, idx);
                      }
                    }}
                    className="w-8 h-8 rounded-lg bg-[#0F382C] text-[#FDFBF7] hover:bg-[#164E3D] transition flex items-center justify-center dark:bg-[#195442] dark:hover:bg-[#216B54]"
                    title={isSavedHere ? (lang === 'ar' ? 'متابعة من آخر موضع' : 'Resume lesson') : t('play_this_lesson')}
                  >
                    {isThisLessonPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Compact Header Card */}
      <div className="bg-[#0F382C] text-[#FDFBF7] rounded-2xl px-5 py-5 sm:px-7 sm:py-6 relative overflow-hidden shadow-sm">
        <div className="absolute inset-0 bg-arabesque-dark opacity-25 pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h2 className="font-amiri font-bold text-2xl sm:text-3xl text-[#FDFBF7] text-balance">
              {t('audios_header_title')}
            </h2>
            <p className="font-naskh text-[#DFC7A5]/90 text-xs sm:text-sm leading-relaxed">
              {t('audios_header_desc')}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-readex text-[#DFC7A5] shrink-0 whitespace-nowrap tabular-nums">
            <Headphones className="w-3.5 h-3.5" />
            <span>
              {audios.length} {lang === 'ar' ? 'دورة' : 'courses'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {totalLessonsCount} {lang === 'ar' ? 'درساً' : 'lessons'}
            </span>
          </div>
        </div>
      </div>

      {/* Continue Listening (Last Played) Card */}
      {lastPlayed && (
        <div className="bg-white rounded-2xl border border-[#E0D4C1] px-4 py-4 sm:px-6 sm:py-4 shadow-xs dark:bg-[#0D211B] dark:border-[#264D40]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={handleResumeLastPlayed}
                className="w-11 h-11 rounded-xl bg-[#0F382C] hover:bg-[#164E3D] text-[#DFC7A5] flex items-center justify-center shrink-0 transition dark:bg-[#195442] dark:hover:bg-[#216B54]"
                aria-label={isLastPlayedActive && isPlaying ? t('pause_audio') : (lang === 'ar' ? 'متابعة الاستماع' : 'Continue listening')}
              >
                {isLastPlayedActive && isPlaying ? (
                  <Pause className="w-4.5 h-4.5 fill-current" />
                ) : (
                  <Play className="w-4.5 h-4.5 fill-current" />
                )}
              </button>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-readex text-[#8C6D3B] font-medium dark:text-[#DFC7A5]">
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ar' ? 'متابعة الاستماع' : 'Continue listening'}</span>
                  {lastPlayed.track.series && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{lastPlayed.track.series}</span>
                    </>
                  )}
                </div>
                <div className="font-amiri font-bold text-lg text-[#0F382C] truncate dark:text-[#F3ECE0]">
                  {lastPlayed.track.title}
                </div>

                {/* Progress bar + saved time */}
                <div className="flex items-center gap-3 pt-0.5" dir="ltr">
                  <div className="flex-1 h-1.5 bg-[#F4EFE6] rounded-full overflow-hidden max-w-md dark:bg-[#122B23]">
                    <div
                      className="h-full bg-[#0F382C] rounded-full transition-transform origin-left dark:bg-[#195442]"
                      style={{
                        transform: `scaleX(${lastPlayedProgressPct / 100})`,
                      }}
                    />
                  </div>
                  <span
                    dir="ltr"
                    className="text-[11px] font-latin tabular-nums text-[#8C6D3B] shrink-0 dark:text-[#DFC7A5]"
                  >
                    {formatDurationSeconds(displayLastPosition) || '00:00'}
                    {displayLastDuration > 0
                      ? ` / ${formatDurationSeconds(displayLastDuration)}`
                      : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={handleResumeLastPlayed}
                className="px-4 py-2 rounded-xl bg-[#0F382C] hover:bg-[#164E3D] text-[#FDFBF7] font-readex text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap dark:bg-[#195442] dark:hover:bg-[#216B54]"
              >
                {isLastPlayedActive && isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current text-[#DFC7A5]" />
                    <span>{t('pause_audio')}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current text-[#DFC7A5]" />
                    <span>{lang === 'ar' ? 'استكمال' : 'Resume'}</span>
                  </>
                )}
              </button>
              {lastPlayedCourse && (
                <button
                  type="button"
                  onClick={handleJumpToLastCourse}
                  className="px-3 py-2 rounded-xl border border-[#E0D4C1] text-[#0F382C] hover:bg-[#FAF6EE] font-readex text-xs font-medium transition whitespace-nowrap dark:hover:bg-[#16362C] dark:border-[#264D40] dark:text-[#F3ECE0]"
                >
                  {lang === 'ar' ? 'عرض السلسلة' : 'Open course'}
                </button>
              )}
              <button
                type="button"
                onClick={clearLastPlayed}
                className="p-2 rounded-xl text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#FAF6EE] transition dark:hover:bg-[#16362C] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                title={lang === 'ar' ? 'إخفاء' : 'Dismiss'}
                aria-label={lang === 'ar' ? 'إخفاء آخر استماع' : 'Dismiss last played'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Compact Search, Dropdown Filters & Display Options Toolbar */}
      <div className="bg-white rounded-2xl border border-[#E8DCC9] p-3.5 sm:p-4 shadow-xs space-y-3 dark:bg-[#0D211B] dark:border-[#22473B]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          {/* Search input */}
          <div className="relative md:col-span-5">
            <Search className="w-4 h-4 text-[#8C6D3B] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث في الشروح والسلاسل...' : 'Search courses or series...'}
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

          {/* Level dropdown */}
          <div className="relative md:col-span-2">
            <Layers className="w-3.5 h-3.5 text-[#8C6D3B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              aria-label={t('level_filter')}
              className="w-full ps-8 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            >
              <option value="all">{t('all_levels')}</option>
              <option value="beginner">{t('beginner')}</option>
              <option value="intermediate">{t('intermediate')}</option>
              <option value="advanced">{t('advanced')}</option>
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
              <option value="all">{t('all_categories')}</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {translateCategory(cat)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
          </div>

          {/* Status dropdown */}
          <div className="relative md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label={t('filter_by_status')}
              className="w-full px-3 pe-7 py-2.5 text-xs rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] text-[#0F382C] font-readex font-medium focus:outline-none focus:ring-2 focus:ring-[#0F382C]/20 appearance-none cursor-pointer dark:bg-[#081511] dark:border-[#264D40] dark:focus:ring-[#C5A880]/30 dark:text-[#F3ECE0]"
            >
              <option value="all">{lang === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
              <option value="مكتمل">{translateAudioStatus('مكتمل')}</option>
              <option value="درس مستمر">{translateAudioStatus('درس مستمر')}</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#8C6D3B] absolute end-2.5 top-1/2 -translate-y-1/2 pointer-events-none dark:text-[#DFC7A5]" />
          </div>
        </div>

        {/* Bottom utility strip: result count + reset + per-page + view mode switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#EADFCB]/80 text-xs font-readex dark:border-[#204236]/80">
          <div className="flex items-center gap-3 text-[#8C6D3B] dark:text-[#DFC7A5]">
            <span className="tabular-nums">
              {lang === 'ar'
                ? `${filteredAudios.length} من ${audios.length} دورة`
                : `${filteredAudios.length} of ${audios.length} courses`}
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
            {/* Items per page */}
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

            {/* View mode toggle: Cards / Table */}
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

      {/* Courses Display */}
      {filteredAudios.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-[#E8DCC9] dark:bg-[#0D211B] dark:border-[#22473B]">
          <Headphones className="w-10 h-10 text-[#C5A880] mx-auto mb-2.5 opacity-60" />
          <h3 className="font-amiri font-bold text-xl text-[#0F382C] mb-1 dark:text-[#F3ECE0]">
            {t('no_audios_found')}
          </h3>
          <p className="text-xs text-[#8C6D3B] font-readex mb-3 dark:text-[#DFC7A5]">{t('no_audios_found_desc')}</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-xl bg-[#0F382C] text-white text-xs font-readex font-semibold hover:bg-[#164E3D] transition dark:bg-[#195442] dark:hover:bg-[#216B54]"
            >
              {lang === 'ar' ? 'عرض كافة الدورات' : 'Show all courses'}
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
                  <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الدورة / السلسلة' : 'Course / Series'}</th>
                  <th className="py-3 px-3 text-start hidden sm:table-cell">{lang === 'ar' ? 'المستوى' : 'Level'}</th>
                  <th className="py-3 px-3 text-start hidden lg:table-cell">{lang === 'ar' ? 'الفن' : 'Science'}</th>
                  <th className="py-3 px-3 text-center">{lang === 'ar' ? 'الدروس' : 'Lessons'}</th>
                  <th className="py-3 px-3 text-center hidden md:table-cell">{lang === 'ar' ? 'المدة' : 'Duration'}</th>
                  <th className="py-3 px-3 text-start hidden xl:table-cell">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-3 px-4 text-center w-44">{lang === 'ar' ? 'تشغيل' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EADFCB] dark:divide-[#204236]">
                {paginatedAudios.map((course, idx) => {
                  const lessons = course.lessons || [];
                  const actualCount = lessons.length;
                  const totalDuration = summarizeCourseDuration(lessons);
                  const isThisCourseLoaded =
                    currentTrack?.courseId === course.id ||
                    currentTrack?.id === course.id ||
                    lessons.some((l) => l.id === currentTrack?.id);
                  const isExpanded = expandedCourseId === course.id;
                  const courseTracks = buildCourseTracks(course);

                  return (
                    <React.Fragment key={course.id}>
                      <tr
                        id={`audio-course-${course.id}`}
                        className={`transition ${
                          isThisCourseLoaded
                            ? 'bg-[#F4EFE6]/60 dark:bg-[#132E25]'
                            : initialCourseId === course.id
                            ? 'bg-[#FAF6EE] dark:bg-[#10261F]'
                            : 'hover:bg-[#FDFBF7] dark:hover:bg-[#132C24]'
                        }`}
                      >
                        <td className="py-3 px-3 text-center font-latin tabular-nums text-[#8C6D3B] dark:text-[#DFC7A5]">
                          {startIndexOffset + idx + 1}
                        </td>
                        <td className="py-3 px-4 min-w-[200px]">
                          <div className="font-amiri font-bold text-base text-[#0F382C] leading-snug dark:text-[#F3ECE0]">
                            {course.title}
                          </div>
                          <div className="text-[11px] text-[#8C6D3B] truncate max-w-sm dark:text-[#DFC7A5]">
                            {course.series}
                            <span className="sm:hidden">
                              {' '}· {translateLevel(course.level)}
                            </span>
                          </div>
                        </td>
                        <td className={`py-3 px-3 font-medium whitespace-nowrap hidden sm:table-cell ${getLevelTextClass(course.levelId || course.level)}`}>
                          {translateLevel(course.level)}
                        </td>
                        <td className="py-3 px-3 text-[#2D332F] whitespace-nowrap hidden lg:table-cell dark:text-[#D5DBD6]">
                          {translateCategory(course.category)}
                        </td>
                        <td className="py-3 px-3 text-center font-latin tabular-nums font-semibold text-[#0F382C] dark:text-[#F3ECE0]">
                          {actualCount}
                          {course.expectedLessons && actualCount < course.expectedLessons ? (
                            <span className="text-[#8C6D3B] font-normal dark:text-[#DFC7A5]">/{course.expectedLessons}</span>
                          ) : null}
                        </td>
                        <td
                          dir="ltr"
                          className="py-3 px-3 text-center font-latin tabular-nums text-[#8C6D3B] whitespace-nowrap hidden md:table-cell dark:text-[#DFC7A5]"
                        >
                          {totalDuration || '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap hidden xl:table-cell">
                          <span className="inline-flex items-center gap-1 text-[#2D332F] dark:text-[#D5DBD6]">
                            {course.status === 'مكتمل' ? (
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                            ) : (
                              <Radio className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                            )}
                            <span>{translateAudioStatus(course.status)}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {actualCount > 0 || course.audioUrl ? (
                              <button
                                type="button"
                                onClick={() => handlePlayCourse(course)}
                                className="w-8 h-8 rounded-lg bg-[#0F382C] hover:bg-[#164E3D] text-[#DFC7A5] flex items-center justify-center transition dark:bg-[#195442] dark:hover:bg-[#216B54]"
                                title={isThisCourseLoaded && isPlaying ? t('pause_audio') : t('play_audio')}
                              >
                                {isThisCourseLoaded && isPlaying ? (
                                  <Pause className="w-3.5 h-3.5 fill-current" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                )}
                              </button>
                            ) : null}

                            {actualCount > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleCourseExpand(course.id)}
                                className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition whitespace-nowrap ${
                                  isExpanded
                                    ? 'bg-[#0F382C] text-white border-[#0F382C] dark:border-[#C5A880]/60 dark:bg-[#195442]'
                                    : 'border-[#E0D4C1] text-[#0F382C] hover:bg-[#F4EFE6] dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]'
                                }`}
                                title={isExpanded ? t('hide_lessons') : t('view_lessons')}
                              >
                                <ListMusic className="w-3.5 h-3.5" />
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                            )}

                            {course.matnPdfUrl && (
                              <a
                                href={course.matnPdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-8 h-8 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 flex items-center justify-center transition dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200"
                                title={lang === 'ar' ? 'المتن PDF' : 'Matn PDF'}
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => handleShareCourse(course)}
                              className="w-8 h-8 rounded-lg border border-[#E0D4C1] text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] flex items-center justify-center transition dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                              title={t('share_course')}
                            >
                              {copiedCourseId === course.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Share2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && actualCount > 0 && (
                        <tr>
                          <td colSpan={8} className="p-0">
                            {renderLessonPlaylist(course, courseTracks)}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ================= COMPACT CARDS VIEW ================= */
        <div className="space-y-3.5">
          {paginatedAudios.map((course) => {
            const lessons = course.lessons || [];
            const actualLessonCount = lessons.length;
            const totalDuration = summarizeCourseDuration(lessons);
            const isThisCoursePlaying =
              currentTrack?.courseId === course.id ||
              currentTrack?.id === course.id ||
              lessons.some((l) => l.id === currentTrack?.id);
            const isExpanded = expandedCourseId === course.id;
            const courseTracks = buildCourseTracks(course);

            return (
              <div
                id={`audio-course-${course.id}`}
                key={course.id}
                className={`bg-white rounded-2xl border shadow-xs hover:border-[#0F382C]/40 transition overflow-hidden dark:bg-[#0D211B] dark:hover:border-[#C5A880]/50 ${
                  initialCourseId === course.id || isThisCoursePlaying
                    ? 'border-[#0F382C]/60'
                    : 'border-[#E8DCC9] dark:border-[#22473B]'
                }`}
              >
                <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    {/* Unboxed quiet metadata line */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-readex">
                      <span className={`font-semibold ${getLevelTextClass(course.levelId || course.level)}`}>
                        {translateLevel(course.level)}
                      </span>
                      <span aria-hidden="true" className="text-[#C5A880]">·</span>
                      <span className="text-[#0F382C] dark:text-[#F3ECE0]">{translateCategory(course.category)}</span>
                      <span aria-hidden="true" className="text-[#C5A880]">·</span>
                      <span className="inline-flex items-center gap-1 text-[#8C6D3B] dark:text-[#DFC7A5]">
                        {course.status === 'مكتمل' ? (
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                        ) : (
                          <Radio className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                        )}
                        <span>{translateAudioStatus(course.status)}</span>
                      </span>
                    </div>

                    <h3 className="font-amiri font-bold text-xl sm:text-2xl text-[#0F382C] dark:text-[#F3ECE0]">
                      {course.title}
                    </h3>

                    {course.description && (
                      <p className="font-naskh text-xs sm:text-sm text-[#4A504C] dark:text-[#C9D3CE] leading-relaxed line-clamp-2 max-w-3xl">
                        {course.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-readex text-[#8C6D3B] pt-1 dark:text-[#DFC7A5]">
                      <span className="text-[#0F382C] font-medium tabular-nums dark:text-[#F3ECE0]">
                        {actualLessonCount} {t('recorded_lessons')}
                        {course.expectedLessons && actualLessonCount < course.expectedLessons
                          ? ` / ${course.expectedLessons}`
                          : ''}
                      </span>
                      {totalDuration && (
                        <>
                          <span aria-hidden="true" className="text-[#C5A880]">·</span>
                          <span className="inline-flex items-center gap-1" dir="ltr">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="font-latin tabular-nums">{totalDuration}</span>
                          </span>
                        </>
                      )}
                      {course.matnTitle && (
                        <>
                          <span aria-hidden="true" className="text-[#C5A880]">·</span>
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3.5 h-3.5" />
                            <span>{course.matnTitle}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-center">
                    {actualLessonCount > 0 || course.audioUrl ? (
                      <button
                        type="button"
                        onClick={() => handlePlayCourse(course)}
                        className="px-4 py-2 rounded-xl bg-[#0F382C] hover:bg-[#164E3D] text-[#FDFBF7] font-readex text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap dark:bg-[#195442] dark:hover:bg-[#216B54]"
                      >
                        {isThisCoursePlaying && isPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5 fill-current text-[#DFC7A5]" />
                            <span>{t('pause_audio')}</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current text-[#DFC7A5]" />
                            <span>{t('play_audio')}</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-xs font-readex text-[#8C6D3B] px-2 dark:text-[#DFC7A5]">
                        {lang === 'ar' ? 'قريباً' : 'Coming soon'}
                      </span>
                    )}

                    {lessons.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleCourseExpand(course.id)}
                        className="px-3 py-2 rounded-xl border border-[#E0D4C1] text-[#0F382C] hover:bg-[#F4EFE6] transition text-xs font-readex flex items-center gap-1.5 font-medium whitespace-nowrap dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#F3ECE0]"
                      >
                        <ListMusic className="w-3.5 h-3.5 text-[#8C6D3B] dark:text-[#DFC7A5]" />
                        <span>
                          {isExpanded ? t('hide_lessons') : `${t('view_lessons')} (${actualLessonCount})`}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    {course.matnPdfUrl && (
                      <a
                        href={course.matnPdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-readex text-xs font-medium flex items-center gap-1.5 transition whitespace-nowrap dark:bg-emerald-950/55 dark:border-emerald-700/50 dark:text-emerald-200"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleShareCourse(course)}
                      className="p-2 rounded-xl border border-[#E0D4C1] text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] transition dark:hover:bg-[#173A2F] dark:border-[#264D40] dark:text-[#DFC7A5] dark:hover:text-[#FDFBF7]"
                      title={t('share_course')}
                    >
                      {copiedCourseId === course.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && renderLessonPlaylist(course, courseTracks)}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination with Items-Per-Page */}
      <Pagination
        currentPage={currentPage}
        totalItems={filteredAudios.length}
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
