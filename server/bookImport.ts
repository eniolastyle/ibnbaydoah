import { dataStore } from '../src/db/store.ts';
import type { Book, ScienceCategory } from '../src/types/index.ts';
import {
  cleanBookDownloadUrl,
  isPlaceholderBookUrl,
  normalizeCurrency,
} from '../src/utils/bookPrice.ts';

const MAX_BOOKS_PER_IMPORT = 500;
const MAX_SHORT_LEN = 300;
const MAX_COLLABORATORS_LEN = 500;
const MAX_DESCRIPTION_LEN = 4000;
const MAX_URL_LEN = 2000;

const ALLOWED_STATUSES: readonly Book['status'][] = ['مطبوع', 'مخطوط'];

function sanitizeString(value: unknown, maxLen = MAX_SHORT_LEN): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function sanitizePlainText(value: unknown): {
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
    tooLong: cleaned.length > MAX_DESCRIPTION_LEN,
    invalidType: false,
  };
}

function sanitizeId(raw: unknown, fallbackIndex: number): string {
  const str = sanitizeString(raw, 120);
  if (!str) return `book-${String(fallbackIndex + 1).padStart(2, '0')}`;
  const cleaned = str
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return cleaned || `book-${String(fallbackIndex + 1).padStart(2, '0')}`;
}

function validateDownloadUrl(raw: unknown): {
  url: string;
  invalid: boolean;
  placeholder: boolean;
} {
  if (raw === undefined || raw === null) {
    return { url: '', invalid: false, placeholder: false };
  }
  if (typeof raw !== 'string') {
    return { url: '', invalid: true, placeholder: false };
  }
  const trimmed = raw.trim().slice(0, MAX_URL_LEN);
  if (!trimmed) {
    return { url: '', invalid: false, placeholder: false };
  }
  if (isPlaceholderBookUrl(trimmed)) {
    return { url: '', invalid: true, placeholder: true };
  }
  if (trimmed.startsWith('/')) {
    return { url: trimmed, invalid: false, placeholder: false };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return { url: trimmed, invalid: false, placeholder: false };
    }
    return { url: '', invalid: true, placeholder: false };
  } catch {
    return { url: '', invalid: true, placeholder: false };
  }
}

export interface BookImportIssue {
  bookIndex: number;
  bookId?: string;
  message: string;
}

export interface BookImportPreviewItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  status: string;
  pages: number;
  year: string;
  downloadUrl: string;
  hasPdf: boolean;
  isPaid: boolean;
  price: number | null;
  currency: string;
  featured: boolean;
  collaborative: boolean;
  descriptionLength: number;
  descriptionTooLong: boolean;
  hasError: boolean;
  action: 'create' | 'update' | 'error';
}

export async function previewOrImportBooks(rawBody: unknown, dryRun: boolean) {
  let rawBooks: unknown[];

  if (Array.isArray(rawBody)) {
    rawBooks = rawBody;
  } else if (rawBody && typeof rawBody === 'object') {
    const obj = rawBody as Record<string, unknown>;
    if (!Array.isArray(obj.books)) {
      throw new Error(
        'Invalid JSON structure: expected a "books" array (or a top-level array of books).'
      );
    }
    rawBooks = obj.books;
  } else {
    throw new Error('Invalid JSON payload: expected an object with a "books" array.');
  }

  if (rawBooks.length === 0) {
    throw new Error('No books found in the uploaded file.');
  }
  if (rawBooks.length > MAX_BOOKS_PER_IMPORT) {
    throw new Error(`Too many books in one file (maximum ${MAX_BOOKS_PER_IMPORT}).`);
  }

  const [existingBooks, allowedCategories] = await Promise.all([
    dataStore.getBooks(),
    dataStore.getCategories(),
  ]);
  const existingById = new Map(existingBooks.map((b) => [b.id, b]));
  const categorySet = new Set(allowedCategories.map((c) => c.trim()).filter(Boolean));

  const errors: BookImportIssue[] = [];
  const warnings: BookImportIssue[] = [];
  const preview: BookImportPreviewItem[] = [];
  const preparedBooks: Book[] = [];
  const seenIds = new Set<string>();

  const pushError = (bookIndex: number, bookId: string | undefined, message: string) => {
    errors.push({ bookIndex, bookId, message });
  };

  for (let i = 0; i < rawBooks.length; i++) {
    const entry = rawBooks[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      pushError(i, undefined, `Book #${i + 1} is not a valid JSON object.`);
      continue;
    }

    const b = entry as Record<string, unknown>;
    let rowHasError = false;
    const rowError = (id: string, message: string) => {
      rowHasError = true;
      pushError(i, id, message);
    };

    const hasExplicitId = b.id !== undefined && b.id !== null && String(b.id).trim() !== '';
    const bookId = sanitizeId(b.id ?? b.slug, i);
    const title = sanitizeString(b.title, MAX_SHORT_LEN);

    if (!hasExplicitId && !b.slug) {
      warnings.push({
        bookIndex: i,
        bookId,
        message: `Missing "id" — auto-assigned "${bookId}". Include a stable "id" so re-imports update in place.`,
      });
    }

    if (!title) {
      rowError(bookId, `Book #${i + 1} (${bookId}) is missing a "title".`);
    }

    if (seenIds.has(bookId)) {
      rowError(bookId, `Duplicate book id "${bookId}" inside the uploaded file.`);
    } else {
      seenIds.add(bookId);
    }

    // Match strictly by id on re-import so editing titles never creates duplicates
    const match = existingById.get(bookId);
    const effectiveId = match?.id || bookId;

    const subtitle =
      b.subtitle !== undefined
        ? sanitizeString(b.subtitle, MAX_SHORT_LEN)
        : match?.subtitle || '';

    // Strict fixed-list status validation
    let status: Book['status'] = match?.status || 'مخطوط';
    let previewStatus: string = status;
    if (b.status !== undefined && b.status !== null && String(b.status).trim() !== '') {
      const rawStatus = typeof b.status === 'string' ? b.status.trim() : String(b.status).trim();
      previewStatus = rawStatus;
      if (!ALLOWED_STATUSES.includes(rawStatus as Book['status'])) {
        rowError(
          effectiveId,
          `Invalid "status" value "${rawStatus}" — must be one of: ${ALLOWED_STATUSES.join(', ')}.`
        );
      } else {
        status = rawStatus as Book['status'];
      }
    } else if (!match) {
      rowError(
        effectiveId,
        `Missing "status" — must be one of: ${ALLOWED_STATUSES.join(', ')}.`
      );
    }

    // Strict fixed-list category validation against admin site categories
    let category: ScienceCategory = (match?.category || allowedCategories[0] || 'العقيدة والتوحيد') as ScienceCategory;
    let previewCategory: string = category;
    if (b.category !== undefined && b.category !== null && String(b.category).trim() !== '') {
      const rawCategory = sanitizeString(b.category, 120);
      previewCategory = rawCategory;
      if (categorySet.size > 0 && !categorySet.has(rawCategory)) {
        rowError(
          effectiveId,
          `Invalid "category" value "${rawCategory}" — must match an existing site category: ${allowedCategories.join(', ')}.`
        );
      } else {
        category = rawCategory as ScienceCategory;
      }
    } else if (!match) {
      rowError(effectiveId, 'Missing "category" — must match an existing site category.');
    }

    // Pages validation
    let pages = match?.pages ?? 0;
    if (b.pages !== undefined && b.pages !== null && b.pages !== '') {
      if (typeof b.pages !== 'number' || !Number.isInteger(b.pages) || b.pages < 0 || b.pages > 50000) {
        rowError(
          effectiveId,
          `Invalid "pages" value (${String(b.pages)}) — must be an integer between 0 and 50,000.`
        );
      } else {
        pages = b.pages;
      }
    }

    // Year (plain text)
    const year =
      b.year !== undefined ? sanitizeString(b.year, 80) : match?.year || '';

    // Description (plain text only)
    const descParsed = sanitizePlainText(b.description);
    if (descParsed.invalidType) {
      rowError(effectiveId, '"description" must be plain text (string).');
    } else if (descParsed.tooLong) {
      rowError(
        effectiveId,
        `"description" is ${descParsed.length.toLocaleString('en-US')} characters long (maximum ${MAX_DESCRIPTION_LEN.toLocaleString('en-US')}).`
      );
    }
    const description =
      b.description !== undefined && !descParsed.invalidType
        ? descParsed.text
        : match?.description || '';

    // Collaborative & collaborators
    let collaborative = match ? Boolean(match.collaborative) : false;
    if (b.collaborative !== undefined) {
      if (typeof b.collaborative === 'boolean') {
        collaborative = b.collaborative;
      } else {
        rowError(effectiveId, `"collaborative" must be a boolean (true or false).`);
      }
    }
    const collaborators =
      b.collaborators !== undefined
        ? sanitizeString(b.collaborators, MAX_COLLABORATORS_LEN)
        : match?.collaborators || '';

    // Featured
    let featured = match ? Boolean(match.featured) : false;
    if (b.featured !== undefined) {
      if (typeof b.featured === 'boolean') {
        featured = b.featured;
      } else {
        rowError(effectiveId, `"featured" must be a boolean (true or false).`);
      }
    }

    // isPaid
    let isPaid = match ? Boolean(match.isPaid) : false;
    if (b.isPaid !== undefined) {
      if (typeof b.isPaid === 'boolean') {
        isPaid = b.isPaid;
      } else {
        rowError(effectiveId, `"isPaid" must be a boolean (true or false).`);
      }
    }

    // downloadUrl validation (reject placeholder URLs like example.com or "#")
    let downloadUrl = match ? cleanBookDownloadUrl(match.downloadUrl) : '';
    let downloadUrlInvalid = false;
    if (b.downloadUrl !== undefined) {
      const urlCheck = validateDownloadUrl(b.downloadUrl);
      if (urlCheck.placeholder) {
        downloadUrlInvalid = true;
        rowError(
          effectiveId,
          'Placeholder "downloadUrl" (example.com or "#") is not allowed.'
        );
        downloadUrl = '';
      } else if (urlCheck.invalid) {
        downloadUrlInvalid = true;
        rowError(
          effectiveId,
          'Invalid "downloadUrl" — use an https://, http://, or relative /path URL.'
        );
        downloadUrl = '';
      } else {
        downloadUrl = urlCheck.url;
      }
    }

    // price validation:
    // - Free books: convert empty, whitespace, or null price to NULL; reject non-empty price
    // - Paid books: require a finite positive numeric price
    const isEmptyPrice =
      b.price === undefined ||
      b.price === null ||
      (typeof b.price === 'string' && b.price.trim() === '');

    let price: number | null = null;

    if (!isPaid) {
      if (!isEmptyPrice) {
        rowError(
          effectiveId,
          'Free books (isPaid: false) must not have a "price". Leave "price" null/empty.'
        );
      }
      price = null;
    } else if (b.price !== undefined) {
      if (isEmptyPrice) {
        rowError(
          effectiveId,
          'Paid books (isPaid: true) must have a positive numeric "price".'
        );
        price = null;
      } else if (typeof b.price !== 'number' || !Number.isFinite(b.price) || b.price <= 0) {
        rowError(
          effectiveId,
          `Invalid "price" value (${String(b.price)}) — must be a positive number.`
        );
        price = null;
      } else {
        price = b.price;
      }
    } else if (
      match?.isPaid &&
      typeof match.price === 'number' &&
      Number.isFinite(match.price) &&
      match.price > 0
    ) {
      price = match.price;
    } else {
      rowError(
        effectiveId,
        'Paid books (isPaid: true) must have a positive numeric "price".'
      );
      price = null;
    }

    // currency (default NGN)
    let currency = match?.currency ? normalizeCurrency(match.currency) : 'NGN';
    if (b.currency !== undefined && b.currency !== null && b.currency !== '') {
      if (typeof b.currency !== 'string') {
        rowError(effectiveId, '"currency" must be a currency code string (e.g. "NGN").');
      } else {
        currency = normalizeCurrency(b.currency);
      }
    }

    // Cross-field business rules:
    // 1. Paid books must have an empty downloadUrl
    if (isPaid && downloadUrl) {
      rowError(
        effectiveId,
        'Paid books (isPaid: true) must have an empty "downloadUrl".'
      );
    }

    // 2. Free books must have a valid non-empty downloadUrl
    if (!isPaid && !downloadUrl && !downloadUrlInvalid) {
      rowError(
        effectiveId,
        'Free books (isPaid: false) must have a valid non-empty "downloadUrl".'
      );
    }

    const hasPdf = !isPaid && Boolean(downloadUrl);

    const bookObj: Book = {
      id: effectiveId,
      title: title || effectiveId,
      subtitle,
      collaborative,
      collaborators: collaborative ? collaborators : '',
      status,
      category,
      pages,
      year,
      description,
      downloadUrl: isPaid ? '' : downloadUrl,
      hasPdf,
      isPaid,
      price: isPaid ? price : null,
      currency,
      featured,
    };

    if (!rowHasError) {
      preparedBooks.push(bookObj);
    }

    preview.push({
      id: effectiveId,
      title: title || '(missing title)',
      subtitle: bookObj.subtitle || '',
      category: previewCategory,
      status: previewStatus,
      pages: bookObj.pages,
      year: bookObj.year,
      downloadUrl: bookObj.downloadUrl || '',
      hasPdf,
      isPaid,
      price: bookObj.price ?? null,
      currency: bookObj.currency || 'NGN',
      featured,
      collaborative,
      descriptionLength:
        b.description !== undefined && !descParsed.invalidType
          ? descParsed.length
          : (match?.description || '').length,
      descriptionTooLong: descParsed.tooLong,
      hasError: rowHasError,
      action: rowHasError ? 'error' : match ? 'update' : 'create',
    });
  }

  let created = 0;
  let updated = 0;

  if (!dryRun && errors.length === 0 && preparedBooks.length > 0) {
    const result = await dataStore.upsertBooksBatch(preparedBooks);
    created = result.created;
    updated = result.updated;
  }

  return {
    dryRun,
    totalBooks: preview.length,
    createCount: dryRun ? preview.filter((b) => b.action === 'create').length : created,
    updateCount: dryRun ? preview.filter((b) => b.action === 'update').length : updated,
    errorCount: errors.length,
    errors,
    warnings,
    books: preview,
    committed: !dryRun && errors.length === 0 && preparedBooks.length > 0,
  };
}

export function getSampleBooksManifest() {
  return {
    books: [
      {
        id: 'sharh-nawaqid-al-islam',
        title: 'الشرح المختصر على نواقض الإسلام',
        subtitle: 'تقريب عقدي ميسّر لطلاب العلم',
        collaborative: false,
        collaborators: '',
        status: 'مطبوع',
        category: 'العقيدة والتوحيد',
        pages: 148,
        year: '١٤٤٦ هـ',
        description: 'شرح واضح ومختصر لمتن نواقض الإسلام مع تحرير المسائل والتنبيه على الضوابط المعتبرة.',
        downloadUrl: '/books/sharh-nawaqid-al-islam.pdf',
        isPaid: false,
        price: null,
        currency: 'NGN',
        featured: true,
      },
      {
        id: 'al-fawaid-al-nahwiyyah',
        title: 'الفوائد النحوية من شروح الآجرومية',
        subtitle: 'مذكرة تطبيقية في علم النحو',
        collaborative: true,
        collaborators: 'بمشاركة طلاب مركز الإمام سيبويه',
        status: 'مخطوط',
        category: 'النحو والصرف',
        pages: 210,
        year: '١٤٤٥ هـ',
        description: 'جمع وتحرير لأبرز القواعد والأمثلة التطبيقية المعينة على ضبط أصول النحو العربي.',
        downloadUrl: '',
        isPaid: true,
        price: 5000,
        currency: 'NGN',
        featured: false,
      },
    ],
  };
}

export async function buildCurrentBooksExport() {
  const books = await dataStore.getBooks();
  return {
    books: books.map((b) => {
      const isPaid = Boolean(b.isPaid);
      return {
        id: b.id,
        title: b.title,
        subtitle: b.subtitle || '',
        collaborative: Boolean(b.collaborative),
        collaborators: b.collaborators || '',
        status: b.status,
        category: b.category,
        pages: b.pages,
        year: b.year,
        description: b.description || '',
        downloadUrl: isPaid ? '' : cleanBookDownloadUrl(b.downloadUrl),
        isPaid,
        price: isPaid ? (b.price ?? null) : null,
        currency: normalizeCurrency(b.currency),
        featured: Boolean(b.featured),
      };
    }),
  };
}
