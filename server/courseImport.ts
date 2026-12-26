import { dataStore } from '../src/db/store.ts';
import type { AudioCourse, AudioLesson, AudienceLevelId, ScienceCategory } from '../src/types/index.ts';
import {
  DEFAULT_AUDIO_BASE_URL,
  extractAudioPath,
  normalizeAudioBaseUrl,
} from '../src/utils/audioUrl.ts';
import { formatDurationSeconds } from '../src/utils/audioDuration.ts';

const MAX_COURSES_PER_IMPORT = 500;
const MAX_TRACKS_PER_COURSE = 1000;
const MAX_TEXT_LEN = 4000;
const MAX_SHORT_LEN = 300;

const VALID_CATEGORIES = new Set<ScienceCategory>([
  'العقيدة والتوحيد',
  'الفقه وأصوله',
  'الحديث وعلومه',
  'التفسير وعلوم القرآن',
  'النحو والصرف',
  'الأدب والبلاغة واللغة',
]);

const LEVEL_LABELS: Record<AudienceLevelId, string> = {
  beginner: 'مبتدئ',
  intermediate: 'متوسط',
  advanced: 'متقدم / مفصل',
};

function sanitizeString(value: unknown, maxLen = MAX_SHORT_LEN): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function normalizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getDefaultAudioBaseUrl(): string {
  const fromEnv = process.env.AUDIO_BASE_URL?.trim();
  if (fromEnv) {
    return normalizeAudioBaseUrl(fromEnv);
  }
  return DEFAULT_AUDIO_BASE_URL;
}

function resolveMediaUrl(
  rawPathOrUrl: string,
  baseUrl: string
): { url?: string; audioPath?: string; error?: string } {
  const cleaned = sanitizeString(rawPathOrUrl, 1000);
  if (!cleaned) return { error: 'Missing file path or URL' };

  // Full URL — allow http/https only
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { error: `Unsupported URL scheme "${parsed.protocol}" (only http/https allowed)` };
      }
      const normalized = parsed.toString();
      return {
        url: normalized,
        audioPath: extractAudioPath(normalized, baseUrl),
      };
    } catch {
      return { error: `Invalid URL "${cleaned}"` };
    }
  }

  // Reject path traversal, backslashes, query/hash, and protocol-relative URLs
  if (
    cleaned.startsWith('//') ||
    cleaned.includes('\\') ||
    cleaned.includes('?') ||
    cleaned.includes('#')
  ) {
    return { error: `Invalid relative path "${cleaned}"` };
  }

  const segments = cleaned.replace(/^\/+/, '').split('/').filter(Boolean);
  if (segments.length === 0) {
    return { error: `Empty relative path "${cleaned}"` };
  }
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      return { error: `Path traversal segment not allowed in "${cleaned}"` };
    }
  }

  const relativePath = segments.join('/');
  const encodedPath = segments.map((seg) => encodeURIComponent(seg)).join('/');
  return {
    url: `${baseUrl}/${encodedPath}`,
    audioPath: relativePath,
  };
}

function sanitizeId(raw: unknown, fallbackIndex: number): string {
  const str = sanitizeString(raw, 120);
  if (!str) return `course-${String(fallbackIndex + 1).padStart(2, '0')}`;
  const cleaned = str
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return cleaned || `course-${String(fallbackIndex + 1).padStart(2, '0')}`;
}

function normalizeLevelId(raw: unknown): { levelId: AudienceLevelId; recognized: boolean } {
  const val = sanitizeString(raw, 40).toLowerCase();
  if (!val) return { levelId: 'beginner', recognized: true };
  if (val === 'beginner' || val === 'مبتدئ') return { levelId: 'beginner', recognized: true };
  if (val === 'intermediate' || val === 'متوسط') return { levelId: 'intermediate', recognized: true };
  if (val === 'advanced' || val === 'متقدم' || val.startsWith('متقدم')) {
    return { levelId: 'advanced', recognized: true };
  }
  return { levelId: 'beginner', recognized: false };
}

function normalizeStatus(raw: unknown): { status: AudioCourse['status']; recognized: boolean } {
  const val = sanitizeString(raw, 40).toLowerCase();
  if (!val) return { status: 'مكتمل', recognized: true };
  if (val === 'مكتمل' || val === 'completed' || val === 'complete') {
    return { status: 'مكتمل', recognized: true };
  }
  if (val === 'درس مستمر' || val === 'ongoing' || val === 'in_progress' || val === 'مستمر') {
    return { status: 'درس مستمر', recognized: true };
  }
  return { status: 'مكتمل', recognized: false };
}

function parseDurationSeconds(
  raw: unknown
): { seconds?: number; formatted: string; error?: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { seconds: undefined, formatted: '' };
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
    return {
      formatted: '',
      error: `Invalid durationSeconds "${String(raw)}" (must be a non-negative integer).`,
    };
  }
  return {
    seconds: raw,
    formatted: raw > 0 ? formatDurationSeconds(raw) : '',
  };
}

function sumDurationSeconds(lessons: AudioLesson[]): string {
  let total = 0;
  let count = 0;
  for (const l of lessons) {
    if (typeof l.durationSeconds === 'number' && Number.isFinite(l.durationSeconds) && l.durationSeconds > 0) {
      total += l.durationSeconds;
      count++;
      continue;
    }
    const m = l.duration.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
    if (m) {
      total += Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      count++;
    }
  }
  return count > 0 && total > 0 ? formatDurationSeconds(total) : '';
}

export interface CourseImportIssue {
  courseIndex: number;
  courseId?: string;
  message: string;
}

export interface CourseImportPreviewItem {
  id: string;
  title: string;
  series: string;
  category: ScienceCategory;
  levelId: AudienceLevelId;
  status: AudioCourse['status'];
  trackCount: number;
  action: 'create' | 'update';
  sampleUrl: string;
}

export async function previewOrImportCourses(rawBody: unknown, dryRun: boolean) {
  let baseUrl = getDefaultAudioBaseUrl();
  let rawCourses: unknown[];

  if (Array.isArray(rawBody)) {
    rawCourses = rawBody;
  } else if (rawBody && typeof rawBody === 'object') {
    const obj = rawBody as Record<string, unknown>;
    if (typeof obj.baseUrl === 'string' && obj.baseUrl.trim()) {
      const parsedBase = normalizeHttpUrl(obj.baseUrl);
      if (!parsedBase) {
        throw new Error('Invalid baseUrl: must start with https:// or http://');
      }
      baseUrl = parsedBase;
    }
    if (!Array.isArray(obj.courses)) {
      throw new Error('Invalid JSON structure: expected a "courses" array (or a top-level array of courses).');
    }
    rawCourses = obj.courses;
  } else {
    throw new Error('Invalid JSON payload: expected an object with a "courses" array.');
  }

  if (rawCourses.length === 0) {
    throw new Error('No courses found in the uploaded file.');
  }
  if (rawCourses.length > MAX_COURSES_PER_IMPORT) {
    throw new Error(`Too many courses in one file (maximum ${MAX_COURSES_PER_IMPORT}).`);
  }

  const existingCourses = await dataStore.getAudios();
  const existingById = new Map(existingCourses.map((c) => [c.id, c]));

  const errors: CourseImportIssue[] = [];
  const warnings: CourseImportIssue[] = [];
  const preview: CourseImportPreviewItem[] = [];
  const preparedCourses: AudioCourse[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rawCourses.length; i++) {
    const entry = rawCourses[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push({ courseIndex: i, message: `Course #${i + 1} is not a valid JSON object.` });
      continue;
    }
    const c = entry as Record<string, unknown>;
    const courseId = sanitizeId(c.id ?? c.folder ?? c.slug, i);
    const title = sanitizeString(c.title, MAX_SHORT_LEN);

    if (!title) {
      errors.push({ courseIndex: i, courseId, message: `Course #${i + 1} (${courseId}) is missing a "title".` });
      continue;
    }
    if (seenIds.has(courseId)) {
      errors.push({ courseIndex: i, courseId, message: `Duplicate course id "${courseId}" inside the uploaded file.` });
      continue;
    }
    seenIds.add(courseId);

    // Re-imports match strictly by course id (never by title)
    const match = existingById.get(courseId);
    const effectiveId = match?.id || courseId;

    const rawCategory = sanitizeString(c.category, 120) as ScienceCategory;
    let category: ScienceCategory = match?.category || 'العقيدة والتوحيد';
    if (rawCategory) {
      if (VALID_CATEGORIES.has(rawCategory)) {
        category = rawCategory;
      } else {
        warnings.push({
          courseIndex: i,
          courseId: effectiveId,
          message: `Unrecognized category "${rawCategory}" — defaulted to "${category}".`,
        });
      }
    }

    const { levelId, recognized: levelOk } = normalizeLevelId(c.levelId ?? c.level);
    if (!levelOk) {
      warnings.push({
        courseIndex: i,
        courseId: effectiveId,
        message: `Unrecognized level "${String(c.levelId ?? c.level)}" — defaulted to "beginner".`,
      });
    }
    const finalLevelId = c.levelId || c.level ? levelId : match?.levelId || 'beginner';
    const levelLabel = LEVEL_LABELS[finalLevelId];

    const { status, recognized: statusOk } = normalizeStatus(c.status);
    if (!statusOk) {
      warnings.push({
        courseIndex: i,
        courseId: effectiveId,
        message: `Unrecognized status "${String(c.status)}" — defaulted to "مكتمل".`,
      });
    }
    const finalStatus = c.status ? status : match?.status || 'مكتمل';

    if (c.matnPdfUrl !== undefined || c.matnTitle !== undefined) {
      warnings.push({
        courseIndex: i,
        courseId: effectiveId,
        message: 'matnPdfUrl and matnTitle are ignored during import; edit them on the course directly.',
      });
    }

    const rawTrackList = Array.isArray(c.tracks)
      ? c.tracks
      : Array.isArray(c.lessons)
      ? c.lessons
      : [];

    if (rawTrackList.length > MAX_TRACKS_PER_COURSE) {
      errors.push({
        courseIndex: i,
        courseId: effectiveId,
        message: `Too many tracks (${rawTrackList.length}; max ${MAX_TRACKS_PER_COURSE}).`,
      });
      continue;
    }

    const lessons: AudioLesson[] = [];
    const seenAudioPaths = new Set<string>();
    let courseTrackFailed = false;
    for (let j = 0; j < rawTrackList.length; j++) {
      const t = rawTrackList[j];
      if (!t || typeof t !== 'object' || Array.isArray(t)) {
        errors.push({
          courseIndex: i,
          courseId: effectiveId,
          message: `Track #${j + 1} is not a valid object.`,
        });
        courseTrackFailed = true;
        break;
      }
      const tr = t as Record<string, unknown>;
      const rawSource = String(tr.file ?? tr.audioUrl ?? tr.url ?? '');
      const resolved = resolveMediaUrl(rawSource, baseUrl);
      if (resolved.error || !resolved.url) {
        errors.push({
          courseIndex: i,
          courseId: effectiveId,
          message: `Track #${j + 1}: ${resolved.error || 'Missing audio file path or URL.'}`,
        });
        courseTrackFailed = true;
        break;
      }

      if (resolved.audioPath) {
        if (seenAudioPaths.has(resolved.audioPath)) {
          errors.push({
            courseIndex: i,
            courseId: effectiveId,
            message: `Track #${j + 1}: duplicate audio path "${resolved.audioPath}" in this course.`,
          });
          courseTrackFailed = true;
          break;
        }
        seenAudioPaths.add(resolved.audioPath);
      }

      const parsedDur = parseDurationSeconds(tr.durationSeconds);
      if (parsedDur.error) {
        errors.push({
          courseIndex: i,
          courseId: effectiveId,
          message: `Track #${j + 1}: ${parsedDur.error}`,
        });
        courseTrackFailed = true;
        break;
      }

      const trackTitle =
        sanitizeString(tr.title ?? tr.name, MAX_SHORT_LEN) || `الدرس ${j + 1}`;
      const trackId = sanitizeString(tr.id, 120) || `${effectiveId}-t-${j + 1}`;
      const sizeBytes =
        typeof tr.sizeBytes === 'number' && Number.isInteger(tr.sizeBytes) && tr.sizeBytes >= 0
          ? tr.sizeBytes
          : undefined;

      lessons.push({
        id: trackId,
        title: trackTitle,
        duration: parsedDur.formatted,
        durationSeconds: parsedDur.seconds,
        audioUrl: resolved.url,
        audioPath: resolved.audioPath,
        sizeBytes,
        source: 'import',
      });
    }

    if (courseTrackFailed) continue;

    if (lessons.length === 0) {
      warnings.push({
        courseIndex: i,
        courseId: effectiveId,
        message: `Course "${title}" has no tracks listed.`,
      });
    }

    const expectedLessonsNum =
      typeof c.expectedLessons === 'number' && Number.isFinite(c.expectedLessons) && c.expectedLessons >= 0
        ? Math.floor(c.expectedLessons)
        : match?.expectedLessons;

    const computedDuration = sumDurationSeconds(lessons);

    const courseObj: AudioCourse = {
      id: effectiveId,
      slug: sanitizeId(c.slug ?? effectiveId, i),
      title,
      series: sanitizeString(c.series, MAX_SHORT_LEN) || match?.series || 'سلاسل علمية',
      category,
      level: levelLabel,
      levelId: finalLevelId,
      status: finalStatus,
      totalLessons: lessons.length,
      expectedLessons: expectedLessonsNum,
      duration: computedDuration,
      description: sanitizeString(c.description, MAX_TEXT_LEN) || match?.description || '',
      audioUrl: lessons[0]?.audioUrl || '',
      // Preserve admin-typed Matn PDF link on re-import
      matnTitle: match?.matnTitle,
      matnPdfUrl: match?.matnPdfUrl,
      lessons,
    };

    preparedCourses.push(courseObj);
    preview.push({
      id: effectiveId,
      title: courseObj.title,
      series: courseObj.series,
      category: courseObj.category,
      levelId: courseObj.levelId,
      status: courseObj.status,
      trackCount: lessons.length,
      action: match ? 'update' : 'create',
      sampleUrl: lessons[0]?.audioUrl || '',
    });
  }

  let created = 0;
  let updated = 0;

  if (!dryRun && errors.length === 0 && preparedCourses.length > 0) {
    const result = await dataStore.upsertAudiosBatch(preparedCourses);
    created = result.created;
    updated = result.updated;
  }

  return {
    dryRun,
    baseUrl,
    totalCourses: preparedCourses.length,
    totalTracks: preparedCourses.reduce((sum, c) => sum + (c.lessons?.length || 0), 0),
    createCount: dryRun ? preview.filter((p) => p.action === 'create').length : created,
    updateCount: dryRun ? preview.filter((p) => p.action === 'update').length : updated,
    errorCount: errors.length,
    errors,
    warnings,
    courses: preview,
    committed: !dryRun && errors.length === 0,
  };
}

export function getSampleCoursesManifest() {
  const baseUrl = getDefaultAudioBaseUrl();
  return {
    baseUrl,
    courses: [
      {
        id: 'course-01',
        title: 'شرح نواقض الإسلام للشيخ محمد بن عبدالوهاب',
        series: 'سلسلة العقيدة والتوحيد',
        category: 'العقيدة والتوحيد',
        levelId: 'beginner',
        status: 'completed',
        expectedLessons: 13,
        description: 'شرح واضح وميسّر لنواقض الإسلام العشرة مع الأدلة.',
        tracks: [
          {
            file: 'course-01/01a.mp3',
            name: 'الدرس الأول: المقدمة',
            durationSeconds: 1845,
          },
          {
            file: 'course-01/01b.mp3',
            name: 'الدرس الثاني: الناقض الأول',
            durationSeconds: 2110,
          },
        ],
      },
      {
        id: 'course-02',
        title: 'شرح المقدمة الآجرومية للمبتدئين',
        series: 'سلسلة النحو والصرف',
        category: 'النحو والصرف',
        levelId: 'beginner',
        status: 'ongoing',
        expectedLessons: 27,
        description: 'دروس تأسيسية في النحو العربي للمبتدئين.',
        tracks: [
          {
            file: 'course-02/01.mp3',
            name: 'الدرس الأول: الكلام وما يتألف منه',
          },
        ],
      },
    ],
  };
}

export async function buildCurrentCoursesExport() {
  const baseUrl = getDefaultAudioBaseUrl();
  const audios = await dataStore.getAudios();
  return {
    baseUrl,
    courses: audios.map((a) => ({
      id: a.id,
      title: a.title,
      series: a.series,
      category: a.category,
      levelId: a.levelId,
      status: a.status,
      ...(a.expectedLessons !== undefined ? { expectedLessons: a.expectedLessons } : {}),
      description: a.description,
      tracks: (a.lessons || []).map((l) => {
        const file = l.audioPath || extractAudioPath(l.audioUrl, baseUrl) || l.audioUrl;
        return {
          file,
          name: l.title,
          ...(typeof l.durationSeconds === 'number'
            ? { durationSeconds: l.durationSeconds }
            : {}),
        };
      }),
    })),
  };
}
