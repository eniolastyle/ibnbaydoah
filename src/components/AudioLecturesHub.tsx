import React, { useState, useEffect } from 'react';
import { AudioCourse, AudienceLevelId } from '../types';
import { useAudio, ActiveTrack } from '../context/AudioContext';
import { formatDurationSeconds, summarizeCourseDuration } from '../utils/audioDuration';
import { buildAudioUrl } from '../utils/audioUrl';
import { useLanguage } from '../context/LanguageContext';
import { Pagination } from './Pagination';
import { getShareableUrl, copyShareUrl } from '../utils/routing';
import {
  Headphones,
  Play,
  Pause,
  Filter,
  Search,
  CheckCircle,
  Radio,
  Clock,
  ListMusic,
  ChevronDown,
  ChevronUp,
  FileText,
  ExternalLink,
  Share2,
  Check
} from 'lucide-react';

interface AudioLecturesHubProps {
  audios: AudioCourse[];
  audioBaseUrl?: string;
  categories: string[];
  initialCourseId?: string | null;
  onSelectCourse?: (courseId: string | null) => void;
}

const AUDIOS_PAGE_SIZE = 5;

export const AudioLecturesHub: React.FC<AudioLecturesHubProps> = ({
  audios,
  audioBaseUrl,
  categories,
  initialCourseId = null,
  onSelectCourse
}) => {
  const { lang, t, translateCategory, translateLevel, translateAudioStatus } = useLanguage();
  const { playQueue, playTrack, togglePlay, currentTrack, isPlaying } = useAudio();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(initialCourseId);
  const [copiedCourseId, setCopiedCourseId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, selectedLevel, statusFilter, searchQuery, audios.length]);

  useEffect(() => {
    if (!initialCourseId) {
      setExpandedCourseId(null);
      return;
    }
    const idxInAll = audios.findIndex(a => a.id === initialCourseId);
    if (idxInAll === -1) return;

    // Ensure deep-linked course is visible by clearing active filters if needed and jumping to its page
    setSelectedCategory('all');
    setSelectedLevel('all');
    setStatusFilter('all');
    setSearchQuery('');
    setExpandedCourseId(initialCourseId);
    const targetPage = Math.floor(idxInAll / AUDIOS_PAGE_SIZE) + 1;
    setCurrentPage(targetPage);

    setTimeout(() => {
      const el = document.getElementById(`audio-course-${initialCourseId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
  }, [initialCourseId, audios]);

  const filteredAudios = audios.filter(course => {
    const matchesCategory =
      selectedCategory === 'all' || course.category === selectedCategory;
    const matchesLevel =
      selectedLevel === 'all' || course.levelId === selectedLevel || course.level === selectedLevel;
    const matchesStatus =
      statusFilter === 'all' || course.status === statusFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      course.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      course.series.toLowerCase().includes(searchQuery.toLowerCase()) ||
      course.description.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesCategory && matchesLevel && matchesStatus && matchesSearch;
  });

  const paginatedAudios = filteredAudios.slice(
    (currentPage - 1) * AUDIOS_PAGE_SIZE,
    currentPage * AUDIOS_PAGE_SIZE
  );

  const getLessonDisplayDuration = (lesson: { duration?: string; durationSeconds?: number }) => {
    if (typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0) {
      return formatDurationSeconds(lesson.durationSeconds);
    }
    return lesson.duration || '';
  };

  const buildCourseTracks = (course: AudioCourse): ActiveTrack[] => {
    const lessons = course.lessons || [];
    return lessons.map(lesson => ({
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
      lessons.some(l => l.id === currentTrack?.id);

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

  const getLevelBadgeClass = (levelId: AudienceLevelId | string) => {
    switch (levelId) {
      case 'beginner':
      case 'مبتدئ':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'intermediate':
      case 'متوسط':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'advanced':
      case 'متقدم / مفصل':
      case 'متقدم':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      default:
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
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
      setTimeout(() => setCopiedCourseId(prev => (prev === course.id ? null : prev)), 2200);
    }
  };

  return (
    <div className="space-y-10 sm:space-y-16">
      {/* Hub Hero Banner */}
      <div className="bg-[#0F382C] text-[#FDFBF7] rounded-3xl p-8 sm:p-12 relative overflow-hidden shadow-xl">
        <div className="absolute inset-0 bg-arabesque-dark opacity-30 pointer-events-none" />
        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#C5A880]/20 border border-[#C5A880]/40 text-[#DFC7A5] text-xs font-readex">
            <Headphones className="w-3.5 h-3.5" />
            <span className="font-semibold">{t('audios_header_badge')}</span>
          </div>
          <h2 className="font-amiri font-bold text-3xl sm:text-4xl text-[#FDFBF7]">
            {t('audios_header_title')}
          </h2>
          <p className="font-naskh text-[#DFC7A5]/90 text-sm sm:text-base leading-[2.1]">
            {t('audios_header_desc')}
          </p>
        </div>
      </div>

      {/* Filter and Search Box */}
      <div className="bg-white rounded-3xl border border-[#E8DCC9] p-6 sm:p-8 shadow-xs space-y-6">
        {/* Search */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={t('search_placeholder')}
            className="w-full pl-11 pr-4 py-3.5 text-xs sm:text-sm rounded-xl border border-[#E0D4C1] bg-[#FDFBF7] focus:outline-none focus:ring-2 focus:ring-[#0F382C]/30 focus:border-[#0F382C] text-[#1E1E1E] font-readex"
          />
          <Search className="w-4 h-4 text-[#A58455] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Level Filters (Crucial Audience Badges) */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <span className="text-xs text-[#8C6D3B] font-readex font-bold flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5" />
            <span>{t('level_filter')}</span>
          </span>
          <button
            onClick={() => setSelectedLevel('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-readex font-medium transition ${
              selectedLevel === 'all'
                ? 'bg-[#0F382C] text-white shadow-xs font-bold'
                : 'bg-[#F4EFE6] text-[#0F382C] hover:bg-[#C5A880]/20'
            }`}
          >
            {t('all_levels')}
          </button>
          <button
            onClick={() => setSelectedLevel('beginner')}
            className={`px-3 py-1 rounded-lg text-xs font-readex font-medium border transition ${
              selectedLevel === 'beginner'
                ? 'bg-emerald-800 text-white border-emerald-800 font-bold'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            {t('beginner')}
          </button>
          <button
            onClick={() => setSelectedLevel('intermediate')}
            className={`px-3 py-1 rounded-lg text-xs font-readex font-medium border transition ${
              selectedLevel === 'intermediate'
                ? 'bg-amber-800 text-white border-amber-800 font-bold'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            {t('intermediate')}
          </button>
          <button
            onClick={() => setSelectedLevel('advanced')}
            className={`px-3 py-1 rounded-lg text-xs font-readex font-medium border transition ${
              selectedLevel === 'advanced'
                ? 'bg-purple-800 text-white border-purple-800 font-bold'
                : 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100'
            }`}
          >
            {t('advanced')}
          </button>
        </div>

        {/* Categories Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#C5A880]/20 text-xs font-readex">
          <span className="text-[#A58455] font-medium">{t('science_filter')}</span>
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-2.5 py-1 rounded-lg text-xs transition ${
              selectedCategory === 'all'
                ? 'bg-[#0F382C] text-white font-bold'
                : 'bg-[#FDFBF7] text-[#1E1E1E] hover:bg-[#F4EFE6]'
            }`}
          >
            {t('all_categories')}
          </button>
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-xs transition ${
                selectedCategory === cat
                  ? 'bg-[#0F382C] text-white font-bold'
                  : 'bg-[#FDFBF7] text-[#1E1E1E] hover:bg-[#F4EFE6]'
              }`}
            >
              {translateCategory(cat)}
            </button>
          ))}
        </div>
      </div>

      {/* Courses List */}
      <div className="space-y-4">
        {filteredAudios.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-[#C5A880]/30">
            <Headphones className="w-12 h-12 text-[#C5A880] mx-auto mb-3 opacity-60" />
            <h3 className="font-amiri font-bold text-xl text-[#0F382C] mb-1">
              {t('no_audios_found')}
            </h3>
            <p className="text-xs text-[#A58455] font-readex">
              {t('no_audios_found_desc')}
            </p>
          </div>
        ) : (
          paginatedAudios.map(course => {
            const lessons = course.lessons || [];
            const actualLessonCount = lessons.length;
            const isThisCoursePlaying =
              currentTrack?.courseId === course.id ||
              currentTrack?.id === course.id ||
              lessons.some(l => l.id === currentTrack?.id);
            const isExpanded = expandedCourseId === course.id;
            const courseTracks = buildCourseTracks(course);

            return (
              <div
                id={`audio-course-${course.id}`}
                key={course.id}
                className={`bg-white rounded-3xl border shadow-[0_2px_12px_-2px_rgba(15,56,44,0.04)] hover:shadow-lg hover:border-[#0F382C]/40 transition-all duration-300 overflow-hidden ${
                  initialCourseId === course.id ? 'border-[#0F382C] ring-2 ring-[#C5A880]/60' : 'border-[#E8DCC9]'
                }`}
              >
                {/* Course Header */}
                <div className="p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                  {/* Info Column */}
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2.5 mb-3">
                      {/* Level Badge */}
                      <span
                        className={`text-xs px-3 py-1 rounded-full border font-readex font-semibold ${getLevelBadgeClass(
                          course.levelId || course.level
                        )}`}
                      >
                        {translateLevel(course.level)}
                      </span>

                      {/* Category Badge */}
                      <span className="text-xs px-2.5 py-1 rounded-lg bg-[#F4EFE6] text-[#0F382C] border border-[#E0D4C1] font-readex font-medium">
                        {translateCategory(course.category)}
                      </span>

                      {/* Status Badge */}
                      <span
                        className={`text-xs px-2.5 py-1 rounded-lg font-readex flex items-center gap-1.5 font-semibold ${
                          course.status === 'مكتمل'
                            ? 'text-emerald-700 bg-emerald-50'
                            : 'text-amber-700 bg-amber-50'
                        }`}
                      >
                        {course.status === 'مكتمل' ? (
                          <CheckCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Radio className="w-3.5 h-3.5 animate-pulse" />
                        )}
                        <span>{translateAudioStatus(course.status)}</span>
                      </span>
                    </div>

                    <h3 className="font-amiri font-bold text-2xl sm:text-3xl text-[#0F382C] mb-1.5">
                      {course.title}
                    </h3>
                    <p className="text-xs sm:text-sm font-readex text-[#8C6D3B] font-semibold mb-3">
                      {course.series}
                    </p>
                    <p className="font-naskh text-sm sm:text-base text-[#2D332F] leading-[2.1] max-w-3xl">
                      {course.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs font-readex text-[#1E1E1E]/60 mt-3">
                      <div className="flex items-center gap-1 font-semibold text-[#0F382C]">
                        <ListMusic className="w-3.5 h-3.5 text-[#A58455]" />
                        <span>{actualLessonCount} {t('recorded_lessons')}</span>
                      </div>
                      {course.expectedLessons && actualLessonCount < course.expectedLessons && (
                        <div className="px-2.5 py-0.5 rounded-md bg-[#FAF6EE] border border-[#E8DCC9] text-[#8C6D3B] font-medium">
                          {lang === 'ar'
                            ? `إجمالي المنهج: ${course.expectedLessons} مجلساً`
                            : `Syllabus: ${course.expectedLessons} sittings`}
                        </div>
                      )}
                      {(() => {
                        const totalDuration = summarizeCourseDuration(lessons);
                        if (!totalDuration) return null;
                        return (
                          <div className="flex items-center gap-1" dir="ltr">
                            <Clock className="w-3.5 h-3.5 text-[#A58455]" />
                            <span className="font-latin tabular-nums">{totalDuration}</span>
                          </div>
                        );
                      })()}
                    </div>

                    {course.matnTitle && (
                      <div className="flex items-center gap-1.5 text-xs font-naskh text-[#8C6D3B] mt-2">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? 'المتن المقرر:' : 'Text:'} {course.matnTitle}</span>
                      </div>
                    )}
                  </div>

                  {/* Actions Column */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start md:self-center">
                    {/* Play All Lectures in Course Queue */}
                    {actualLessonCount > 0 || course.audioUrl ? (
                      <button
                        onClick={() => handlePlayCourse(course)}
                        className="px-4 py-2.5 rounded-xl bg-[#0F382C] hover:bg-[#164E3D] text-[#FDFBF7] font-readex text-xs font-bold flex items-center gap-2 shadow-md transition"
                      >
                        {isThisCoursePlaying && isPlaying ? (
                          <>
                            <Pause className="w-4 h-4 fill-current text-[#DFC7A5]" />
                            <span>{t('pause_audio')}</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4 fill-current text-[#DFC7A5]" />
                            <span>{t('play_audio')}</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] border border-[#E0D4C1] text-[#8C6D3B] font-readex text-xs font-semibold">
                        {lang === 'ar' ? 'قريباً على الأرشيف الصوتي' : 'Pending Audio Upload'}
                      </span>
                    )}

                    {/* Matn PDF link when set */}
                    {course.matnPdfUrl && (
                      <a
                        href={course.matnPdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-readex text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'المتن PDF' : 'Matn PDF'}</span>
                      </a>
                    )}

                    {/* Expand Playlist Button */}
                    {lessons.length > 0 && (
                      <button
                        onClick={() => toggleCourseExpand(course.id)}
                        className="p-2.5 rounded-xl border border-[#C5A880]/40 text-[#0F382C] hover:bg-[#F4EFE6] transition text-xs font-readex flex items-center gap-1 font-semibold"
                        title={lang === 'ar' ? 'عرض قائمة الأشرطة والدروس' : 'View recorded lesson playlist'}
                      >
                        <ListMusic className="w-4 h-4 text-[#A58455]" />
                        <span>{isExpanded ? t('hide_lessons') : `${t('view_lessons')} (${actualLessonCount})`}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    {/* Share Course Link */}
                    <button
                      type="button"
                      onClick={() => handleShareCourse(course)}
                      className="p-2.5 rounded-xl border border-[#C5A880]/40 text-[#8C6D3B] hover:text-[#0F382C] hover:bg-[#F4EFE6] transition text-xs font-readex flex items-center gap-1.5 font-semibold"
                      title={t('share_course')}
                    >
                      {copiedCourseId === course.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">{t('link_copied')}</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{t('share')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Expandable Lessons Playlist */}
                {isExpanded && lessons.length > 0 && (
                  <div className="bg-[#FDFBF7] border-t border-[#C5A880]/30 p-4 sm:p-6 space-y-2">
                    <h4 className="text-xs font-readex font-bold text-[#A58455] mb-3 flex items-center gap-1">
                      <ListMusic className="w-3.5 h-3.5" />
                      <span>{t('lessons_playlist')} ({actualLessonCount})</span>
                    </h4>

                    {lessons.map((lesson, idx) => {
                      const isThisLessonLoaded = currentTrack?.id === lesson.id;
                      const isThisLessonPlaying = isThisLessonLoaded && isPlaying;

                      return (
                        <div
                          key={lesson.id}
                          className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition text-xs font-readex ${
                            isThisLessonLoaded
                              ? 'bg-[#F4EFE6]/80 border-[#0F382C]/50 shadow-2xs'
                              : 'bg-white border-[#C5A880]/20 hover:border-[#0F382C]/40'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-full font-bold flex items-center justify-center text-[11px] shrink-0 ${
                                isThisLessonLoaded
                                  ? 'bg-[#0F382C] text-[#DFC7A5]'
                                  : 'bg-[#F4EFE6] text-[#0F382C]'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="font-medium text-[#1E1E1E] truncate sm:whitespace-normal">
                              {lesson.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {getLessonDisplayDuration(lesson) && (
                              <span dir="ltr" className="text-[#A58455] font-latin tabular-nums">
                                {getLessonDisplayDuration(lesson)}
                              </span>
                            )}
                            <button
                              onClick={() => playQueue(courseTracks, idx)}
                              className="p-2 rounded-full bg-[#0F382C] text-white hover:bg-[#164E3D] transition shadow-sm"
                              title={t('play_this_lesson')}
                            >
                              {isThisLessonPlaying ? (
                                <Pause className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      <Pagination
        currentPage={currentPage}
        totalItems={filteredAudios.length}
        pageSize={AUDIOS_PAGE_SIZE}
        onPageChange={(page) => {
          setCurrentPage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
};
