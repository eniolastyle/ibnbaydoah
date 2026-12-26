export function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function parseDurationToSeconds(raw?: string): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return 0;
  return h * 3600 + m * 60 + s;
}

export function summarizeCourseDuration(
  lessons: Array<{ duration?: string; durationSeconds?: number }>
): string {
  let totalSeconds = 0;
  let knownCount = 0;
  for (const lesson of lessons) {
    const secs =
      typeof lesson.durationSeconds === 'number' &&
      Number.isFinite(lesson.durationSeconds) &&
      lesson.durationSeconds > 0
        ? Math.round(lesson.durationSeconds)
        : parseDurationToSeconds(lesson.duration);
    if (secs > 0) {
      totalSeconds += secs;
      knownCount++;
    }
  }
  if (knownCount === 0 || totalSeconds === 0) return '';
  return formatDurationSeconds(totalSeconds);
}

