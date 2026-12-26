export const DEFAULT_AUDIO_BASE_URL = 'https://audio.ibnbaydoh.com.ng';

export function normalizeAudioBaseUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_AUDIO_BASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_AUDIO_BASE_URL;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return DEFAULT_AUDIO_BASE_URL;
  }
}

export function buildAudioUrl(
  pathOrUrl?: string | null,
  baseUrl?: string | null
): string {
  const raw = (pathOrUrl || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;

  // Reject unsafe schemes, protocol-relative URLs, backslashes, or traversal segments
  if (
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) ||
    raw.startsWith('//') ||
    raw.includes('\\')
  ) {
    return '';
  }

  const segments = raw
    .replace(/^\/+/, '')
    .split('?')[0]
    .split('#')[0]
    .split('/')
    .filter(Boolean);
  if (segments.length === 0) return '';
  if (segments.some((s) => s === '.' || s === '..')) return '';

  const base = normalizeAudioBaseUrl(baseUrl);
  const encoded = segments.map((s) => encodeURIComponent(s)).join('/');
  return `${base}/${encoded}`;
}

export function extractAudioPath(
  pathOrUrl?: string | null,
  baseUrl?: string | null
): string | undefined {
  const raw = (pathOrUrl || '').trim();
  if (!raw) return undefined;

  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    const segments = raw.replace(/^\/+/, '').split('/').filter(Boolean);
    if (segments.length === 0 || segments.some((s) => s === '.' || s === '..')) {
      return undefined;
    }
    return segments.join('/');
  }

  const base = normalizeAudioBaseUrl(baseUrl);
  const prefix = `${base}/`;
  if (raw.startsWith(prefix)) {
    const rel = raw
      .slice(prefix.length)
      .split('?')[0]
      .split('#')[0]
      .split('/')
      .filter(Boolean)
      .map((seg) => {
        try {
          return decodeURIComponent(seg);
        } catch {
          return seg;
        }
      });
    if (rel.length === 0 || rel.some((s) => s === '.' || s === '..')) {
      return undefined;
    }
    return rel.join('/');
  }

  return undefined;
}
