import { dataStore } from '../src/db/store.ts';
import type { Poem, PoemVerse } from '../src/types/index.ts';

const MAX_POEMS_PER_IMPORT = 500;
const MAX_VERSES_PER_POEM = 5000;
const MAX_SHORT_LEN = 300;
const MAX_SUMMARY_LEN = 4000;
const MAX_NOTE_LEN = 3000;
const MAX_HEMISTICH_LEN = 1000;

function sanitizeString(value: unknown, maxLen = MAX_SHORT_LEN): string {
  if (typeof value !== 'string') return '';
  // Preserve Arabic diacritics (tashkeel), tatweel, and punctuation; strip ASCII control chars only
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function sanitizePlainNote(value: unknown): {
  text: string;
  length: number;
  tooLong: boolean;
  invalidType: boolean;
} {
  if (value === undefined || value === null) {
    return { text: '', length: 0, tooLong: false, invalidType: false };
  }
  if (typeof value !== 'string') {
    return { text: '', length: 0, tooLong: false, invalidType: true };
  }
  // Normalize CRLF/CR to LF and strip ASCII control chars except tab (\t) and newline (\n)
  const cleaned = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return {
    text: cleaned,
    length: cleaned.length,
    tooLong: cleaned.length > MAX_NOTE_LEN,
    invalidType: false,
  };
}

function sanitizeId(raw: unknown, fallbackIndex: number): string {
  const str = sanitizeString(raw, 120);
  if (!str) return `poem-${String(fallbackIndex + 1).padStart(2, '0')}`;
  const cleaned = str
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return cleaned || `poem-${String(fallbackIndex + 1).padStart(2, '0')}`;
}

function parseVerseString(rawLine: string, fallbackNumber: number): PoemVerse | null {
  const line = sanitizeString(rawLine, MAX_HEMISTICH_LEN * 2);
  if (!line) return null;

  let sadr = line;
  let ajuz = '';
  if (line.includes('۞')) {
    const parts = line.split('۞');
    sadr = parts[0].trim().slice(0, MAX_HEMISTICH_LEN);
    ajuz = parts.slice(1).join(' ').trim().slice(0, MAX_HEMISTICH_LEN);
  } else if (line.includes('...')) {
    const parts = line.split('...');
    sadr = parts[0].trim().slice(0, MAX_HEMISTICH_LEN);
    ajuz = parts.slice(1).join(' ').trim().slice(0, MAX_HEMISTICH_LEN);
  } else if (line.includes('**')) {
    const parts = line.split('**');
    sadr = parts[0].trim().slice(0, MAX_HEMISTICH_LEN);
    ajuz = parts.slice(1).join(' ').trim().slice(0, MAX_HEMISTICH_LEN);
  }

  if (!sadr && !ajuz) return null;
  return {
    number: fallbackNumber,
    sadr,
    ajuz,
  };
}

export interface PoemImportIssue {
  poemIndex: number;
  poemId?: string;
  message: string;
}

export interface PoemImportPreviewItem {
  id: string;
  title: string;
  meter: string;
  category: string;
  year: string;
  summary?: string;
  intro: string;
  outro: string;
  introLength: number;
  outroLength: number;
  introTooLong: boolean;
  outroTooLong: boolean;
  verseCount: number;
  totalVerses: number;
  featured: boolean;
  action: 'create' | 'update';
  firstVersePreview: string;
}

export async function previewOrImportPoems(rawBody: unknown, dryRun: boolean) {
  let rawPoems: unknown[];

  if (Array.isArray(rawBody)) {
    rawPoems = rawBody;
  } else if (rawBody && typeof rawBody === 'object') {
    const obj = rawBody as Record<string, unknown>;
    if (!Array.isArray(obj.poems)) {
      throw new Error(
        'Invalid JSON structure: expected a "poems" array (or a top-level array of poems).'
      );
    }
    rawPoems = obj.poems;
  } else {
    throw new Error('Invalid JSON payload: expected an object with a "poems" array.');
  }

  if (rawPoems.length === 0) {
    throw new Error('No poems found in the uploaded file.');
  }
  if (rawPoems.length > MAX_POEMS_PER_IMPORT) {
    throw new Error(`Too many poems in one file (maximum ${MAX_POEMS_PER_IMPORT}).`);
  }

  const existingPoems = await dataStore.getPoems();
  const existingById = new Map(existingPoems.map((p) => [p.id, p]));

  const errors: PoemImportIssue[] = [];
  const warnings: PoemImportIssue[] = [];
  const preview: PoemImportPreviewItem[] = [];
  const preparedPoems: Poem[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rawPoems.length; i++) {
    const entry = rawPoems[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push({ poemIndex: i, message: `Poem #${i + 1} is not a valid JSON object.` });
      continue;
    }

    const p = entry as Record<string, unknown>;
    const hasExplicitId = p.id !== undefined && p.id !== null && String(p.id).trim() !== '';
    const poemId = sanitizeId(p.id ?? p.slug, i);
    const title = sanitizeString(p.title, MAX_SHORT_LEN);

    if (!title) {
      errors.push({
        poemIndex: i,
        poemId,
        message: `Poem #${i + 1} (${poemId}) is missing a "title".`,
      });
      continue;
    }
    if (!hasExplicitId && !p.slug) {
      warnings.push({
        poemIndex: i,
        poemId,
        message: `Missing "id" — auto-assigned "${poemId}". Include a stable "id" so re-imports update in place.`,
      });
    }
    if (seenIds.has(poemId)) {
      errors.push({
        poemIndex: i,
        poemId,
        message: `Duplicate poem id "${poemId}" inside the uploaded file.`,
      });
      continue;
    }
    seenIds.add(poemId);

    // Match strictly by id on re-import so editing titles never creates duplicates
    const match = existingById.get(poemId);
    const effectiveId = match?.id || poemId;

    const meter = sanitizeString(p.meter, 120) || match?.meter || 'بحر الرجز';
    const year = sanitizeString(p.year, 80) || match?.year || '١٤٤٦ هـ';
    const category = sanitizeString(p.category, 120) || match?.category || 'الأدب والأخلاق';
    const summary =
      sanitizeString(p.summary ?? p.description, MAX_SUMMARY_LEN) || match?.summary || '';

    // Optional plain-text intro & outro: default to '' when omitted (even on existing poems)
    const introParsed = sanitizePlainNote(p.intro);
    const outroParsed = sanitizePlainNote(p.outro);

    if (introParsed.invalidType) {
      errors.push({
        poemIndex: i,
        poemId: effectiveId,
        message: '"intro" must be plain text (string).',
      });
    } else if (introParsed.tooLong) {
      errors.push({
        poemIndex: i,
        poemId: effectiveId,
        message: `"intro" is ${introParsed.length.toLocaleString('en-US')} characters long (maximum ${MAX_NOTE_LEN.toLocaleString('en-US')}).`,
      });
    }

    if (outroParsed.invalidType) {
      errors.push({
        poemIndex: i,
        poemId: effectiveId,
        message: '"outro" must be plain text (string).',
      });
    } else if (outroParsed.tooLong) {
      errors.push({
        poemIndex: i,
        poemId: effectiveId,
        message: `"outro" is ${outroParsed.length.toLocaleString('en-US')} characters long (maximum ${MAX_NOTE_LEN.toLocaleString('en-US')}).`,
      });
    }

    let featured = match ? Boolean(match.featured) : false;
    if (p.featured !== undefined) {
      if (typeof p.featured === 'boolean') {
        featured = p.featured;
      } else {
        warnings.push({
          poemIndex: i,
          poemId: effectiveId,
          message: `Invalid "featured" value "${String(p.featured)}" — expected true/false; kept ${featured}.`,
        });
      }
    }

    const verses: PoemVerse[] = [];
    let verseFailed = false;

    if (p.verses !== undefined && p.verses !== null) {
      if (!Array.isArray(p.verses)) {
        errors.push({
          poemIndex: i,
          poemId: effectiveId,
          message: `"verses" must be an array of { sadr, ajuz } objects or "الصدر ۞ العجز" strings.`,
        });
        continue;
      }
      if (p.verses.length > MAX_VERSES_PER_POEM) {
        errors.push({
          poemIndex: i,
          poemId: effectiveId,
          message: `Too many verses (${p.verses.length}; maximum ${MAX_VERSES_PER_POEM}).`,
        });
        continue;
      }

      for (let j = 0; j < p.verses.length; j++) {
        const v = p.verses[j];
        if (typeof v === 'string') {
          const parsed = parseVerseString(v, j + 1);
          if (!parsed) {
            warnings.push({
              poemIndex: i,
              poemId: effectiveId,
              message: `Skipped blank verse at index ${j + 1}.`,
            });
            continue;
          }
          verses.push({ ...parsed, number: verses.length + 1 });
        } else if (v && typeof v === 'object' && !Array.isArray(v)) {
          const vo = v as Record<string, unknown>;
          const sadr = sanitizeString(vo.sadr, MAX_HEMISTICH_LEN);
          const ajuz = sanitizeString(vo.ajuz, MAX_HEMISTICH_LEN);
          if (!sadr && !ajuz) {
            errors.push({
              poemIndex: i,
              poemId: effectiveId,
              message: `Verse #${j + 1} is missing both "sadr" and "ajuz".`,
            });
            verseFailed = true;
            break;
          }
          let verseNum = verses.length + 1;
          if (vo.number !== undefined && vo.number !== null) {
            if (typeof vo.number === 'number' && Number.isInteger(vo.number) && vo.number > 0) {
              verseNum = vo.number;
            } else {
              warnings.push({
                poemIndex: i,
                poemId: effectiveId,
                message: `Verse #${j + 1}: invalid "number" (${String(vo.number)}) — auto-numbered ${verseNum}.`,
              });
            }
          }
          verses.push({ number: verseNum, sadr, ajuz });
        } else {
          errors.push({
            poemIndex: i,
            poemId: effectiveId,
            message: `Verse #${j + 1} must be an object { sadr, ajuz } or a string.`,
          });
          verseFailed = true;
          break;
        }
      }
    } else if (typeof p.rawLines === 'string') {
      const lines = p.rawLines.split('\n');
      if (lines.length > MAX_VERSES_PER_POEM) {
        errors.push({
          poemIndex: i,
          poemId: effectiveId,
          message: `Too many lines in "rawLines" (${lines.length}; maximum ${MAX_VERSES_PER_POEM}).`,
        });
        continue;
      }
      for (let j = 0; j < lines.length; j++) {
        const parsed = parseVerseString(lines[j], verses.length + 1);
        if (parsed) {
          verses.push(parsed);
        }
      }
    } else if (match) {
      // Preserve existing verses on metadata-only re-imports
      verses.push(...(match.verses || []));
      warnings.push({
        poemIndex: i,
        poemId: effectiveId,
        message: 'No "verses" provided — preserved existing verses from the database.',
      });
    } else {
      errors.push({
        poemIndex: i,
        poemId: effectiveId,
        message: 'New poem must include a "verses" array (or "rawLines" string).',
      });
      continue;
    }

    if (verseFailed) continue;

    if (verses.length === 0) {
      warnings.push({
        poemIndex: i,
        poemId: effectiveId,
        message: `Poem "${title}" has 0 verses listed.`,
      });
    }

    let totalVerses = verses.length;
    if (p.totalVerses !== undefined && p.totalVerses !== null && p.totalVerses !== '') {
      if (
        typeof p.totalVerses !== 'number' ||
        !Number.isInteger(p.totalVerses) ||
        p.totalVerses < 0
      ) {
        errors.push({
          poemIndex: i,
          poemId: effectiveId,
          message: `Invalid "totalVerses" (${String(p.totalVerses)}) — must be a non-negative integer.`,
        });
        continue;
      }
      if (p.totalVerses < verses.length) {
        warnings.push({
          poemIndex: i,
          poemId: effectiveId,
          message: `"totalVerses" (${p.totalVerses}) is smaller than provided verses (${verses.length}) — adjusted to ${verses.length}.`,
        });
        totalVerses = verses.length;
      } else {
        totalVerses = p.totalVerses;
      }
    } else if (match && p.verses === undefined && p.rawLines === undefined) {
      totalVerses = Math.max(verses.length, match.totalVerses || 0);
    }

    const poemObj: Poem = {
      id: effectiveId,
      title,
      meter,
      totalVerses,
      year,
      category,
      summary,
      intro: introParsed.text,
      outro: outroParsed.text,
      featured,
      verses,
    };

    const first = verses[0];
    const firstVersePreview = first
      ? first.ajuz
        ? `${first.sadr} ۞ ${first.ajuz}`
        : first.sadr
      : '';

    preparedPoems.push(poemObj);
    preview.push({
      id: effectiveId,
      title: poemObj.title,
      meter: poemObj.meter,
      category: poemObj.category,
      year: poemObj.year,
      intro: introParsed.text,
      outro: outroParsed.text,
      introLength: introParsed.length,
      outroLength: outroParsed.length,
      introTooLong: introParsed.tooLong,
      outroTooLong: outroParsed.tooLong,
      verseCount: verses.length,
      totalVerses: poemObj.totalVerses,
      featured: Boolean(poemObj.featured),
      action: match ? 'update' : 'create',
      firstVersePreview,
    });
  }

  let created = 0;
  let updated = 0;

  if (!dryRun && errors.length === 0 && preparedPoems.length > 0) {
    const result = await dataStore.upsertPoemsBatch(preparedPoems);
    created = result.created;
    updated = result.updated;
  }

  return {
    dryRun,
    totalPoems: preparedPoems.length,
    totalVerses: preparedPoems.reduce((sum, p) => sum + p.verses.length, 0),
    createCount: dryRun ? preview.filter((p) => p.action === 'create').length : created,
    updateCount: dryRun ? preview.filter((p) => p.action === 'update').length : updated,
    errorCount: errors.length,
    errors,
    warnings,
    poems: preview,
    committed: !dryRun && errors.length === 0,
  };
}

export function getSamplePoemsManifest() {
  return {
    poems: [
      {
        id: 'manzumat-adab-al-talib',
        title: 'منظومة آداب طالب العلم',
        meter: 'بحر الرجز',
        year: '١٤٤٦ هـ',
        category: 'الأدب والأخلاق',
        summary: 'منظومة تعليمية لطيفة في الإخلاص والتواضع والجد في طلب العلم الشرعي.',
        intro: 'مقدمة المؤلف:\nنُظمت هذه الأبيات تذكرةً لطلاب العلم بآداب التحصيل.',
        outro: 'والحمد لله رب العالمين، وصلى الله على نبينا محمد وآله وصحبه وسلم.',
        featured: false,
        verses: [
          {
            number: 1,
            sadr: 'بَدَأْتُ بِاسْمِ رَبِّنَا الْعَلِيمِ',
            ajuz: 'وَالْحَمْدُ لِلْوَهَّابِ وَالْكَرِيمِ',
          },
          {
            number: 2,
            sadr: 'ثُمَّ الصَّلَاةُ وَالسَّلَامُ أَبَدَا',
            ajuz: 'عَلَى النَّبِيِّ الْمُصْطَفَى ذِي الْهُدَى',
          },
          {
            number: 3,
            sadr: 'فَأَخْلِصِ النِّيَّةَ فِي الطَّلَابِ',
            ajuz: 'وَاصْبِرْ عَلَى التَّكْرَارِ وَالْكِتَابِ',
          },
        ],
      },
      {
        id: 'qasidat-taqwa',
        title: 'قصيدة في الحث على التقوى',
        meter: 'البحر الكامل',
        year: '١٤٤٦ هـ',
        category: 'مناهج الطلب والتحصيل',
        summary: 'مثال يوضح صيغة الأبيات المختصرة المفصولة بعلامة ۞ بين الصدر والعجز.',
        intro: '',
        outro: '',
        featured: false,
        verses: [
          'إِنَّ التُّقَى زَادُ الْفَتَى فِي دَرْبِهِ ۞ وَبِهِ الْفَلَاحُ غَدًا لَدَى رَبِّهِ',
          'فَاحْفَظْ فُؤَادَكَ عَنْ هَوًى يُرْدِيهِ ۞ وَالْزَمْ هُدَى الْقُرْآنِ تَسْعَدْ فِيهِ',
        ],
      },
    ],
  };
}

export async function buildCurrentPoemsExport() {
  const poems = await dataStore.getPoems();
  return {
    poems: poems.map((p) => ({
      id: p.id,
      title: p.title,
      meter: p.meter,
      totalVerses: p.totalVerses,
      year: p.year,
      category: p.category,
      summary: p.summary,
      intro: p.intro ?? '',
      outro: p.outro ?? '',
      featured: Boolean(p.featured),
      verses: (p.verses || []).map((v, idx) => ({
        number: Number.isInteger(v.number) && v.number > 0 ? v.number : idx + 1,
        sadr: v.sadr,
        ajuz: v.ajuz,
      })),
    })),
  };
}
