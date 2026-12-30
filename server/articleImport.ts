import { dataStore } from '../src/db/store.ts';
import type { Article, ArticleLengthType, ScienceCategory } from '../src/types/index.ts';

const MAX_ARTICLES_PER_IMPORT = 500;
const MAX_TITLE_LEN = 300;
const MAX_DATE_LEN = 100;
const MAX_LONG_CONTENT_LEN = 20000;
const MAX_SHORT_CONTENT_LEN = 1500;
const MAX_LONG_SUMMARY_LEN = 1500;
const MAX_SHORT_SUMMARY_LEN = 500;
const MAX_TAGS = 20;
const MAX_TAG_LEN = 60;

const ALLOWED_TYPES: readonly Article['type'][] = [
  'خواطر ابن بيضاء',
  'بحث أكاديمي',
  'مقال عقدي',
  'مقال لغوي',
];

const LONG_SAMPLE_CONTENT = `بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيمِ
الْحَمْدُ لِلَّهِ وَالصَّلَاةُ وَالسَّلَامُ عَلَى رَسُولِ اللهِ

📌 _الْعَالِمُ وَزَلَّتُهُ!_

لَا عَالِمَ مَعْصُومٌ مِنَ الْخَطَأِ وَإِنِ اعْتَقَدَهُ صَوَابًا وَجَزَمَ بِهِ! فَإِنَّ الْإِنْسَانَ وَلَوْ عَلَا فِي الْعِلْمِ كَعْبُهُ، وَازْدَانَ بِالْمَعْرِفَةِ ثَوْبُهُ، وَاخْتَمَرَ بِالْمَعْلُومَاتِ قَلْبُهُ، وَطَارَ فِي الْآفَاقِ بِالْعِلْمِ صِيتُهُ، _لَا تُؤْمَنُ مِنْهُ زَلَّتُهُ، وَلَا يَسْلَمُ مِنْ خَلَلٍ وَزَلَلٍ عِلْمُهُ وَمَعْرِفَتُهُ!!!_

فَإِنْ كُنْتُمْ _أَيُّهَا الْأَتْبَاعُ وَالطُّلَّابُ_ عَلَى عِلْمٍ بِكُنْهِ هٰذَا الْأَمْرِ، لَا تَخْلَعُوا عَلَى أَحَدٍ مِنَ الْمَشَايِخِ قُدْسِيَّةً، وَلَا تَجْعَلْكُمْ تُوَالُونَ فِيهِمْ وَتُعَادُونَ عَصَبِيَّةً!!! _فَكُلُّ بَنِي آدَمَ خَطَّاؤُونَ،_ وَبَقِيَّةُ هٰذَا الْأَثَرِ لَهَا مَوْضِعٌ آخَرُ يَأْتِي يَا قَارِؤُونَ!

 _أَيُّهَا الْمَشَايِخُ وَالْعُلَمَاءُ،_ لَا تَخْفَى عَلَيْكُمْ حَقِيقَةُ أَمْرِكُمْ، أَنَّكُمْ بَشَرٌ غَيْرُ مَعْصُومِينَ، تُخْطِئُونَ وَتُصِيبُونَ؛ وَتَرْشَدُونَ وَتَغْوَوْنَ! _فَإِنْ يَكُنْ مِنْكُمْ صَوَابٌ فَاحْمَدُوا اللهَ عَلَى التَّوْفِيقِ_ فَإِنَّ إِصَابَتَكُمْ مَحْضُ فَضْلِ اللهِ عَلَيْكُمْ! فَلَا تُعْجَبُوا بِأَنْفُسِكُمْ، وَلَا تَرَوْا لَهَا أَيَّ فَضْلٍ عَلَى إِصَابَتِكُمْ!

 _وَإِنْ تَكُنْ مِنْكُمْ زَلَّةٌ وَغَوَايَةٌ؛_ ثُمَّ ظَهَرَ لَكُمْ كَوْنُهَا زَلَّةً؛ فَلَا تُصِرُّوا عَلَيْهِ مَخَافَةَ الْخِزْيِ أَوِ الْعَارِ!!! بَلْ _أَقِرُّوا بِخَطَئِكُمْ،_ وَاعْتَرِفُوا بِزَلَّتِكُمْ؛ وَلَيْسَ ذٰلِكَ مِنْكُمْ بِخِزْيٍ وَلَا فَضِيحَةً وَإِنْ شَعَرَتْ بِهِ نُفُوسُكُمْ!!! _احْذَرُوا أَنْ تَحْتَالُوا عَلَى أَخْطَائِكُمْ إِذَا بَانَتْ لَكُمْ!_ فَإِنَّكُمْ لَوْ فَعَلْتُمْ، أَوْقَعْتُمْ أَنْفُسَكُمْ فِيمَا لَا تُحْمَدُ عُقْبَاهُ، وَفِيمَا شَرُّهُ أَوْبَلُ، وَقُبْحُهُ أَفْظَعُ!!!

 _قُلْ إِذَا أَخْطَأْتَ: لَقَدْ أَخْطَأْتُ!_ وَهَلْ بَشَرٌ يَخْلُو مِنْ خَطَأٍ! قُلْ صَرِيحًا: _إِنِّي قَدْ زَلَلْتُ وَإِنَّ الْكَمَالَ لِلَّهِ!_ فَإِنْ سَخِرَ مِنْكَ الْيَوْمَ أُنَاسٌ فَسَوْفَ يُكْرِمُكَ غَدًا رِجَالٌ هُمُ النَّاسُ! وَإِنْ شَعَرَتْ نَفْسُكَ بِالْخَجَلِ فَقُلْ يَا نَفْسُ:
 لَا تَجُرِّي عَلَيَّ الْوَبَالَ، وَهَلْ أَنْتِ مِنْ أَهْلِ الْكَمَالِ؟!!
 قُلْ لِلنَّفْسِ: تَذَكَّرِي يَا نَفْسِي أَنِّي إِذَا أَصْرَرْتُ عَلَى هٰذَا الْخَطَأِ رُبَّمَا تَابَعَنِي عَلَيْهِ نَاسٌ! _فَهَلْ أُطِيقُ حَمْلَ أَوْزَارِي وَأَوْزَارِهِمْ؟!_ قُلْ لَهَا: _إِنَّ خِزْيَ الدُّنْيَا أَهْوَنُ مِنْ خِزْيِ الْآخِرَةِ!_
قُلْ لَهَا: تُوبِي مِنْ زَلَّتِكِ! أَأَنْتِ أَكْرَمُ عَلَى اللهِ مِنْ يُونُسَ عَلَيْهِ السَّلَامُ حِينَ اعْتَرَفَ بِذَنْبِهِ وَقَالَ: _"لَا إِلٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ"_؟! وَذَكِّرْ نَفْسَكَ بِالْخَبَرِ الْجَلِيلِ الْمَشْهُورِ: _"كُلُّ بَنِي آدَمَ خَطَّاءٌ، وَخَيْرُ الْخَطَّائِينَ التَّوَّابُونَ"_

اللَّهُمَّ اسْتُرْ عُيُوبَنَا عَنِ الْخَلْقِ، وَاغْفِرْهَا لَنَا عَافِيًا عَنْهَا عِنْدَكَ إِنَّكَ عَفُوٌّ غَفُورٌ، وَأَنْتَ بَرٌّ رَحِيمٌ!

وَصَلَّى اللهُ عَلَى نَبِيِّنَا مُحَمَّدٍ وَعَلَى آلِهِ وَصَحْبِهِ وَسَلَّمَ

✍️ كَتَبَهُ مَنْ لَيْسَ لَهُ شَأْنٌ إِلَّا بِاللهِ:
أَبُو سَعِيدٍ مَسْعُودُ بْنُ مَحْمُودٍ ابْنُ بَيْضَاءَ وَفَّقَهُ اللهُ وَسَدَّدَهُ وَرَحِمَ وَالِدَيْهِ وَمَشَايِخَهُ وَغَفَرَ لَهُمْ.`;

const SHORT_SAMPLE_CONTENT = `العلماء ما زالوا والحمد لله يفيدون وينشرون العلم، ولكن الذين يتلقون علمَهم قليل، والمستمعون لهم في الفتن كثير! هذا سبات طويل فمن يوقظنا
منه؟!`;

export function normalizeArticleKind(raw: unknown): ArticleLengthType {
  return String(raw || '').trim().toLowerCase() === 'short' ? 'short' : 'long';
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizePlainText(
  value: unknown,
  maxLen: number
): {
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
  const cleaned = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return {
    text: cleaned,
    length: cleaned.length,
    tooLong: cleaned.length > maxLen,
    invalidType: false,
  };
}

function sanitizeId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

function containsHtmlTag(text: string): boolean {
  return /<\s*\/?\s*[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?>/.test(text);
}

export interface ArticleImportIssue {
  articleIndex: number;
  articleId?: string;
  message: string;
}

export interface ArticleImportPreviewItem {
  id: string;
  lengthType: ArticleLengthType;
  title: string;
  type: string;
  category: string;
  date: string;
  tags: string[];
  summary: string;
  contentExcerpt: string;
  contentLength: number;
  contentTooLong: boolean;
  hasError: boolean;
  action: 'create' | 'update' | 'error';
}

export async function previewOrImportArticles(
  rawBody: unknown,
  dryRun: boolean,
  requestedKind: ArticleLengthType
) {
  const kind: ArticleLengthType = requestedKind === 'short' ? 'short' : 'long';
  const maxContentLen = kind === 'short' ? MAX_SHORT_CONTENT_LEN : MAX_LONG_CONTENT_LEN;
  const maxSummaryLen = kind === 'short' ? MAX_SHORT_SUMMARY_LEN : MAX_LONG_SUMMARY_LEN;

  let rawItems: unknown[];

  if (Array.isArray(rawBody)) {
    rawItems = rawBody;
  } else if (rawBody && typeof rawBody === 'object') {
    const obj = rawBody as Record<string, unknown>;
    if (Array.isArray(obj.reflects)) {
      rawItems = obj.reflects;
    } else if (Array.isArray(obj.articles)) {
      rawItems = obj.articles;
    } else if (obj.manifest && typeof obj.manifest === 'object') {
      const manifest = obj.manifest as Record<string, unknown>;
      if (Array.isArray(manifest.reflects)) {
        rawItems = manifest.reflects;
      } else if (Array.isArray(manifest.articles)) {
        rawItems = manifest.articles;
      } else {
        throw new Error('JSON must contain a "reflects" (or "articles") array.');
      }
    } else {
      throw new Error('JSON must contain a "reflects" (or "articles") array.');
    }
  } else {
    throw new Error('Invalid JSON payload.');
  }

  if (rawItems.length === 0) {
    throw new Error('No reflects found in the uploaded JSON.');
  }
  if (rawItems.length > MAX_ARTICLES_PER_IMPORT) {
    throw new Error(`Too many items in one import (max ${MAX_ARTICLES_PER_IMPORT}).`);
  }

  const [existingArticles, categories] = await Promise.all([
    dataStore.getArticles(),
    dataStore.getCategories(),
  ]);
  const existingById = new Map(existingArticles.map((a) => [a.id, a]));
  const categorySet = new Set(categories);
  const defaultCategory = (categories[0] || 'الأدب والبلاغة واللغة') as ScienceCategory;

  const seenIds = new Set<string>();
  const errors: ArticleImportIssue[] = [];
  const warnings: ArticleImportIssue[] = [];
  const preview: ArticleImportPreviewItem[] = [];
  const validItems: Article[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const entry = rawItems[i];
    const itemErrors: string[] = [];

    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push({ articleIndex: i, message: `Item #${i + 1} is not a valid object.` });
      preview.push({
        id: `invalid-${i + 1}`,
        lengthType: kind,
        title: '',
        type: 'خواطر ابن بيضاء',
        category: '',
        date: '',
        tags: [],
        summary: '',
        contentExcerpt: '',
        contentLength: 0,
        contentTooLong: false,
        hasError: true,
        action: 'error',
      });
      continue;
    }

    const row = entry as Record<string, unknown>;
    const id = sanitizeId(row.id);
    if (!id) {
      itemErrors.push('Missing or invalid "id" (use lowercase English slug, e.g. al-alim-wa-zallatuhu).');
    } else if (seenIds.has(id)) {
      itemErrors.push(`Duplicate id "${id}" within this import file.`);
    } else {
      seenIds.add(id);
    }

    // Check explicit lengthType mismatch if provided inside the file
    if (row.lengthType !== undefined && row.lengthType !== null && String(row.lengthType).trim() !== '') {
      const rowKindRaw = String(row.lengthType).trim().toLowerCase();
      if (rowKindRaw !== 'long' && rowKindRaw !== 'short') {
        itemErrors.push(`Invalid "lengthType" value "${rowKindRaw}". Use "long" or "short".`);
      } else if (rowKindRaw !== kind) {
        itemErrors.push(
          `Item has lengthType "${rowKindRaw}" but you are importing into "${kind}" reflects. Use the matching import tab.`
        );
      }
    }

    // Title: required for long reflects, optional for short wisdom/athar
    const titleField = sanitizePlainText(row.title, MAX_TITLE_LEN);
    const title = titleField.text;
    if (titleField.invalidType) {
      itemErrors.push('"title" must be plain text.');
    } else if (titleField.tooLong) {
      itemErrors.push(`"title" exceeds ${MAX_TITLE_LEN} characters (${titleField.length}).`);
    } else if (kind === 'long' && !title) {
      itemErrors.push('Missing required "title" for long reflect.');
    }

    // Type
    const rawType = typeof row.type === 'string' ? row.type.trim() : '';
    let articleType: Article['type'] = 'خواطر ابن بيضاء';
    if (rawType) {
      if ((ALLOWED_TYPES as readonly string[]).includes(rawType)) {
        articleType = rawType as Article['type'];
      } else {
        itemErrors.push(
          `Invalid "type" "${rawType}". Allowed: ${ALLOWED_TYPES.join(', ')}.`
        );
      }
    }

    // Category (optional default if omitted; validated against fixed list when present)
    const rawCategory = typeof row.category === 'string' ? row.category.trim() : '';
    let category: ScienceCategory = defaultCategory;
    if (rawCategory) {
      if (categorySet.has(rawCategory as ScienceCategory)) {
        category = rawCategory as ScienceCategory;
      } else {
        itemErrors.push(`Unknown category "${rawCategory}". Must match an existing site category.`);
      }
    }

    // Date
    const date = sanitizeString(row.date, MAX_DATE_LEN);

    // Tags
    let tags: string[] = [];
    if (row.tags !== undefined && row.tags !== null) {
      if (!Array.isArray(row.tags)) {
        itemErrors.push('"tags" must be an array of strings.');
      } else {
        tags = row.tags
          .map((t) => sanitizeString(t, MAX_TAG_LEN))
          .filter(Boolean)
          .slice(0, MAX_TAGS);
      }
    }

    // Summary (optional)
    const summaryField = sanitizePlainText(row.summary, maxSummaryLen);
    const summary = summaryField.text;
    if (summaryField.invalidType) {
      itemErrors.push('"summary" must be plain text.');
    } else if (summaryField.tooLong) {
      itemErrors.push(`"summary" exceeds ${maxSummaryLen} characters (${summaryField.length}).`);
    }

    // Content (required plain text)
    const contentField = sanitizePlainText(row.content, maxContentLen);
    const content = contentField.text;
    if (contentField.invalidType) {
      itemErrors.push('"content" must be plain text.');
    } else if (!content) {
      itemErrors.push('Missing required "content".');
    } else if (contentField.tooLong) {
      itemErrors.push(
        `"content" exceeds ${maxContentLen} characters (${contentField.length}) for ${kind} reflects.`
      );
    }

    if (containsHtmlTag(title) || containsHtmlTag(summary) || containsHtmlTag(content)) {
      warnings.push({
        articleIndex: i,
        articleId: id || undefined,
        message: 'Text contains angle-bracket tags; it will be stored and displayed strictly as plain text.',
      });
    }

    const existing = id ? existingById.get(id) : undefined;
    if (existing && existing.lengthType && existing.lengthType !== kind) {
      warnings.push({
        articleIndex: i,
        articleId: id,
        message: `Existing item "${id}" is currently "${existing.lengthType}" and will move to "${kind}".`,
      });
    }

    for (const msg of itemErrors) {
      errors.push({ articleIndex: i, articleId: id || undefined, message: msg });
    }

    const hasError = itemErrors.length > 0;
    const action: ArticleImportPreviewItem['action'] = hasError
      ? 'error'
      : existing
      ? 'update'
      : 'create';

    preview.push({
      id: id || `missing-id-${i + 1}`,
      lengthType: kind,
      title,
      type: articleType,
      category,
      date,
      tags,
      summary,
      contentExcerpt: content.replace(/\s+/g, ' ').slice(0, 140),
      contentLength: contentField.length,
      contentTooLong: contentField.tooLong,
      hasError,
      action,
    });

    if (!hasError) {
      validItems.push({
        id,
        lengthType: kind,
        title,
        type: articleType,
        category,
        date,
        views: existing ? existing.views || 1 : 1,
        tags,
        summary,
        content,
      });
    }
  }

  const createCount = preview.filter((p) => p.action === 'create').length;
  const updateCount = preview.filter((p) => p.action === 'update').length;
  const errorCount = errors.length;

  let committed = false;
  if (!dryRun && errorCount === 0 && validItems.length > 0) {
    await dataStore.upsertArticlesBatch(validItems);
    committed = true;
  }

  return {
    dryRun,
    kind,
    totalArticles: rawItems.length,
    createCount,
    updateCount,
    errorCount,
    errors,
    warnings,
    articles: preview,
    committed,
  };
}

export function getSampleArticlesManifest(kind: ArticleLengthType) {
  if (kind === 'short') {
    return {
      version: 1,
      kind: 'short',
      reflects: [
        {
          id: 'subat-tawil-short-wisdom',
          lengthType: 'short',
          title: '',
          type: 'خواطر ابن بيضاء',
          category: 'الأدب والبلاغة واللغة',
          date: '١٤٤٧ هـ',
          tags: ['أثر وحكمة', 'طلب العلم'],
          summary: '',
          content: SHORT_SAMPLE_CONTENT,
        },
      ],
    };
  }

  return {
    version: 1,
    kind: 'long',
    reflects: [
      {
        id: 'al-alim-wa-zallatuhu',
        lengthType: 'long',
        title: 'العالم وزلّته!',
        type: 'خواطر ابن بيضاء',
        category: 'العقيدة والتوحيد',
        date: '١٤٤٧ هـ',
        tags: ['خواطر ابن بيضاء', 'العلم والعلماء', 'التواضع'],
        summary: 'تذكير لطيف للطلاب والمشايخ بأن العالم بشرٌ غير معصوم، وأن الإقرار بالحق والرجوع عن الزلّة شرفٌ ورفعة.',
        content: LONG_SAMPLE_CONTENT,
      },
    ],
  };
}

export async function buildCurrentArticlesExport(kind: ArticleLengthType) {
  const all = await dataStore.getArticles();
  const filtered = all.filter((a) => (a.lengthType === 'short' ? 'short' : 'long') === kind);
  return {
    version: 1,
    kind,
    exportedAt: new Date().toISOString(),
    reflects: filtered.map((a) => ({
      id: a.id,
      lengthType: kind,
      title: a.title || '',
      type: a.type || 'خواطر ابن بيضاء',
      category: a.category || 'الأدب والبلاغة واللغة',
      date: a.date || '',
      tags: Array.isArray(a.tags) ? a.tags : [],
      summary: a.summary || '',
      content: a.content || '',
    })),
  };
}
