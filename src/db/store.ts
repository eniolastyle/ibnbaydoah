import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, asc, eq, gt, gte, inArray, sql } from 'drizzle-orm';
import {
  getPg,
  hasPostgresConfig,
  initDatabase,
  isPostgresActive,
  SEED_DB_PATH,
} from './index.ts';
import * as schema from './schema.ts';
import { formatDurationSeconds } from '../utils/audioDuration.ts';
import { normalizeCurrency, parseBookPrice } from '../utils/bookPrice.ts';

function toDbBookPrice(isPaid: boolean, value: unknown): number | null {
  if (!isPaid) return null;
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const parsed = parseBookPrice(value);
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
import type {
  Article,
  AudioCourse,
  AudioLesson,
  Book,
  LevelInfo,
  Poem,
  Profile,
  ScheduleData,
  StudentQuestion,
} from '../types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SESSIONS_PATH = path.resolve(__dirname, '../../server/data/sessions.json');

export interface AdminAuthData {
  username: string;
  salt: string;
  hash: string;
  isConfigured: boolean;
  updatedAt: string;
}

interface JsonDbShape {
  profile: Profile;
  categories: string[];
  levels: LevelInfo[];
  books: Book[];
  audios: AudioCourse[];
  poems: Poem[];
  articles: Article[];
  schedule: ScheduleData;
  questions: StudentQuestion[];
  adminAuth?: AdminAuthData;
}

function computeTotalDuration(
  lessons: Array<{ duration?: string; durationSeconds?: number | null }>,
  fallbackDuration?: string
): string {
  let total = 0;
  let count = 0;
  for (const l of lessons) {
    if (
      typeof l.durationSeconds === 'number' &&
      Number.isFinite(l.durationSeconds) &&
      l.durationSeconds > 0
    ) {
      total += l.durationSeconds;
      count++;
      continue;
    }
    const m = (l.duration || '').match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
    if (m) {
      total += Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      count++;
    }
  }
  if (count > 0 && total > 0) {
    return formatDurationSeconds(total);
  }
  return fallbackDuration ?? '';
}

class DataStore {
  private jsonCache: JsonDbShape | null = null;
  private jsonSessions = new Map<string, { username: string; expiresAt: number }>();

  async init() {
    const result = await initDatabase();
    if (result.engine === 'json') {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('JSON storage fallback is disabled in production.');
      }
      this.loadJsonFallback();
      this.loadJsonSessions();
    }
    return result;
  }

  private assertDevFallbackAllowed() {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('PostgreSQL database connection required in production; db.json fallback is disabled.');
    }
  }

  private loadJsonFallback(): JsonDbShape {
    this.assertDevFallbackAllowed();
    try {
      if (fs.existsSync(SEED_DB_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(SEED_DB_PATH, 'utf-8'));
        this.jsonCache = {
          profile: parsed.profile || ({} as Profile),
          categories: Array.isArray(parsed.categories) ? parsed.categories : [],
          levels: Array.isArray(parsed.levels) ? parsed.levels : [],
          books: Array.isArray(parsed.books) ? parsed.books : [],
          audios: Array.isArray(parsed.audios)
            ? parsed.audios.map((a: AudioCourse) => {
                const lessons = Array.isArray(a.lessons) ? a.lessons : [];
                return {
                  ...a,
                  lessons,
                  totalLessons: lessons.length,
                  audioUrl: lessons[0]?.audioUrl || a.audioUrl || '',
                };
              })
            : [],
          poems: Array.isArray(parsed.poems) ? parsed.poems : [],
          articles: Array.isArray(parsed.articles) ? parsed.articles : [],
          schedule: parsed.schedule || {
            weeklyCircles: [],
            distanceAcademy: {
              name: '',
              description: '',
              features: [],
              telegramLink: '',
              whatsappGroup: '',
            },
            announcements: [],
          },
          questions: Array.isArray(parsed.questions) ? parsed.questions : [],
          adminAuth: parsed.adminAuth,
        };
      } else {
        this.jsonCache = {
          profile: {} as Profile,
          categories: [],
          levels: [],
          books: [],
          audios: [],
          poems: [],
          articles: [],
          schedule: {
            weeklyCircles: [],
            distanceAcademy: {
              name: '',
              description: '',
              features: [],
              telegramLink: '',
              whatsappGroup: '',
            },
            announcements: [],
          },
          questions: [],
        };
      }
    } catch (err) {
      console.error('[JSON Store] Failed loading db.json:', err);
      if (!this.jsonCache) {
        this.jsonCache = {
          profile: {} as Profile,
          categories: [],
          levels: [],
          books: [],
          audios: [],
          poems: [],
          articles: [],
          schedule: {
            weeklyCircles: [],
            distanceAcademy: {
              name: '',
              description: '',
              features: [],
              telegramLink: '',
              whatsappGroup: '',
            },
            announcements: [],
          },
          questions: [],
        };
      }
    }
    return this.jsonCache;
  }

  private saveJsonFallback() {
    if (process.env.NODE_ENV === 'production' || !this.jsonCache) return;
    try {
      const dir = path.dirname(SEED_DB_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(SEED_DB_PATH, JSON.stringify(this.jsonCache, null, 2), 'utf-8');
    } catch (err) {
      console.error('[JSON Store] Error saving db.json:', err);
    }
  }

  private loadJsonSessions() {
    try {
      if (fs.existsSync(SESSIONS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(SESSIONS_PATH, 'utf-8')) as Record<
          string,
          { username: string; expiresAt: number }
        >;
        const now = Date.now();
        for (const [token, session] of Object.entries(parsed)) {
          if (session && session.expiresAt > now) {
            this.jsonSessions.set(token, session);
          }
        }
      }
    } catch (err) {
      console.error('[JSON Store] Error loading sessions:', err);
    }
  }

  private saveJsonSessions() {
    if (process.env.NODE_ENV === 'production') return;
    try {
      const dir = path.dirname(SESSIONS_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const now = Date.now();
      const out: Record<string, { username: string; expiresAt: number }> = {};
      for (const [token, sess] of this.jsonSessions.entries()) {
        if (sess.expiresAt > now) {
          out[token] = sess;
        } else {
          this.jsonSessions.delete(token);
        }
      }
      fs.writeFileSync(SESSIONS_PATH, JSON.stringify(out, null, 2), 'utf-8');
    } catch (err) {
      console.error('[JSON Store] Error saving sessions:', err);
    }
  }

  getEngineInfo() {
    return {
      engine: isPostgresActive() ? ('postgres' as const) : ('json' as const),
      pgConfigured: hasPostgresConfig(),
    };
  }

  private async getSetting<T>(key: string, fallback: T): Promise<T> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      return ((cache as unknown as Record<string, unknown>)[key] as T) ?? fallback;
    }
    const rows = await pg.db
      .select()
      .from(schema.siteSettings)
      .where(eq(schema.siteSettings.key, key))
      .limit(1);
    if (rows.length === 0) return fallback;
    return rows[0].value as T;
  }

  private async setSetting(key: string, value: unknown): Promise<void> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      (cache as unknown as Record<string, unknown>)[key] = value;
      this.saveJsonFallback();
      return;
    }
    await pg.db
      .insert(schema.siteSettings)
      .values({ key, value, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: schema.siteSettings.key,
        set: { value, updatedAt: new Date() },
      });
  }

  private async getMinSortOrder(tableName: string): Promise<number> {
    const pg = getPg();
    if (!pg) return 0;
    const { rows } = await pg.pool.query(
      `SELECT COALESCE(MIN(sort_order), 0)::int - 1 AS next_order FROM ${tableName}`
    );
    return rows[0]?.next_order ?? -1;
  }

  // ==================== AUTH & SESSIONS ====================
  async getAdminAuth(): Promise<AdminAuthData | undefined> {
    const auth = await this.getSetting<AdminAuthData | undefined>('adminAuth', undefined);
    return auth;
  }

  async saveAdminAuth(auth: AdminAuthData): Promise<void> {
    await this.setSetting('adminAuth', auth);
  }

  async getSession(token: string): Promise<{ username: string; expiresAt: number } | null> {
    if (!token) return null;
    const pg = getPg();
    if (!pg) {
      const sess = this.jsonSessions.get(token);
      if (!sess) return null;
      if (sess.expiresAt <= Date.now()) {
        this.jsonSessions.delete(token);
        this.saveJsonSessions();
        return null;
      }
      return sess;
    }
    const rows = await pg.db
      .select()
      .from(schema.adminSessions)
      .where(eq(schema.adminSessions.token, token))
      .limit(1);
    if (rows.length === 0) return null;
    const sess = rows[0];
    if (sess.expiresAt <= Date.now()) {
      await pg.db.delete(schema.adminSessions).where(eq(schema.adminSessions.token, token));
      return null;
    }
    return { username: sess.username, expiresAt: sess.expiresAt };
  }

  async createSession(token: string, username: string, expiresAt: number): Promise<void> {
    const pg = getPg();
    if (!pg) {
      this.jsonSessions.set(token, { username, expiresAt });
      this.saveJsonSessions();
      return;
    }
    // Prune expired sessions opportunistically
    await pg.db
      .delete(schema.adminSessions)
      .where(sql`${schema.adminSessions.expiresAt} <= ${Date.now()}`);
    await pg.db
      .insert(schema.adminSessions)
      .values({ token, username, expiresAt })
      .onConflictDoUpdate({
        target: schema.adminSessions.token,
        set: { username, expiresAt },
      });
  }

  async deleteSession(token: string): Promise<void> {
    if (!token) return;
    const pg = getPg();
    if (!pg) {
      this.jsonSessions.delete(token);
      this.saveJsonSessions();
      return;
    }
    await pg.db.delete(schema.adminSessions).where(eq(schema.adminSessions.token, token));
  }

  async listActiveSessions(
    currentToken?: string
  ): Promise<Array<{ idPrefix: string; username: string; expiresAt: number; isCurrent: boolean }>> {
    const now = Date.now();
    const pg = getPg();
    if (!pg) {
      const list: Array<{ idPrefix: string; username: string; expiresAt: number; isCurrent: boolean }> = [];
      let changed = false;
      for (const [token, sess] of this.jsonSessions.entries()) {
        if (sess.expiresAt <= now) {
          this.jsonSessions.delete(token);
          changed = true;
          continue;
        }
        list.push({
          idPrefix: `${token.slice(0, 8)}…${token.slice(-4)}`,
          username: sess.username,
          expiresAt: sess.expiresAt,
          isCurrent: Boolean(currentToken && token === currentToken),
        });
      }
      if (changed) this.saveJsonSessions();
      return list.sort((a, b) => b.expiresAt - a.expiresAt);
    }

    await pg.db.delete(schema.adminSessions).where(sql`${schema.adminSessions.expiresAt} <= ${now}`);
    const rows = await pg.db
      .select()
      .from(schema.adminSessions)
      .where(gt(schema.adminSessions.expiresAt, now));
    return rows
      .map((r) => ({
        idPrefix: `${r.token.slice(0, 8)}…${r.token.slice(-4)}`,
        username: r.username,
        expiresAt: r.expiresAt,
        isCurrent: Boolean(currentToken && r.token === currentToken),
      }))
      .sort((a, b) => b.expiresAt - a.expiresAt);
  }

  async revokeOtherSessions(currentToken: string): Promise<number> {
    const pg = getPg();
    if (!pg) {
      let revoked = 0;
      for (const token of Array.from(this.jsonSessions.keys())) {
        if (token !== currentToken) {
          this.jsonSessions.delete(token);
          revoked++;
        }
      }
      if (revoked > 0) this.saveJsonSessions();
      return revoked;
    }

    const res = await pg.db
      .delete(schema.adminSessions)
      .where(sql`${schema.adminSessions.token} <> ${currentToken}`)
      .returning({ token: schema.adminSessions.token });
    return res.length;
  }

  // ==================== PROFILE, CATEGORIES, SCHEDULE ====================
  async getProfile(): Promise<Profile> {
    const fallback = getPg() ? ({} as Profile) : (this.jsonCache || this.loadJsonFallback()).profile;
    return this.getSetting<Profile>('profile', fallback);
  }

  async updateProfile(patch: Partial<Profile>): Promise<Profile> {
    const current = await this.getProfile();
    const updated = { ...current, ...patch };
    await this.setSetting('profile', updated);
    return updated;
  }

  async getCategories(): Promise<string[]> {
    const fallback = getPg() ? [] : (this.jsonCache || this.loadJsonFallback()).categories;
    return this.getSetting<string[]>('categories', fallback);
  }

  async updateCategories(categories: string[]): Promise<string[]> {
    await this.setSetting('categories', categories);
    return categories;
  }

  async getLevels(): Promise<LevelInfo[]> {
    const fallback = getPg() ? [] : (this.jsonCache || this.loadJsonFallback()).levels;
    return this.getSetting<LevelInfo[]>('levels', fallback);
  }

  async getSchedule(): Promise<ScheduleData> {
    const emptySchedule: ScheduleData = {
      weeklyCircles: [],
      distanceAcademy: {
        name: '',
        description: '',
        features: [],
        telegramLink: '',
        whatsappGroup: '',
      },
      announcements: [],
    };
    const fallback = getPg() ? emptySchedule : (this.jsonCache || this.loadJsonFallback()).schedule;
    return this.getSetting<ScheduleData>('schedule', fallback);
  }

  async updateSchedule(patch: Partial<ScheduleData>): Promise<ScheduleData> {
    const current = await this.getSchedule();
    const updated = { ...current, ...patch };
    await this.setSetting('schedule', updated);
    return updated;
  }

  // ==================== BOOKS ====================
  async getBooks(): Promise<Book[]> {
    const pg = getPg();
    if (!pg) {
      return (this.jsonCache || this.loadJsonFallback()).books.map((b) => {
        const downloadUrl = b.downloadUrl === '#' ? '' : (b.downloadUrl || '');
        const isPaid = Boolean(b.isPaid);
        return {
          ...b,
          downloadUrl,
          hasPdf: !isPaid && Boolean(downloadUrl),
          isPaid,
          price: toDbBookPrice(isPaid, b.price),
          currency: normalizeCurrency(b.currency),
        };
      });
    }
    const rows = await pg.db.select().from(schema.books).orderBy(asc(schema.books.sortOrder));
    return rows.map((r) => {
      const downloadUrl = r.downloadUrl === '#' ? '' : (r.downloadUrl || '');
      const isPaid = Boolean(r.isPaid);
      return {
        id: r.id,
        title: r.title,
        subtitle: r.subtitle || undefined,
        collaborative: r.collaborative,
        collaborators: r.collaborators || undefined,
        status: (r.status as Book['status']) || 'مخطوط',
        category: (r.category as Book['category']) || 'العقيدة والتوحيد',
        pages: r.pages,
        year: r.year,
        description: r.description,
        downloadUrl,
        hasPdf: !isPaid && Boolean(downloadUrl),
        isPaid,
        price: toDbBookPrice(isPaid, r.price),
        currency: normalizeCurrency(r.currency),
        featured: r.featured,
      };
    });
  }

  async createBook(book: Book): Promise<Book> {
    const isPaid = Boolean(book.isPaid);
    const downloadUrl = isPaid || book.downloadUrl === '#' ? '' : (book.downloadUrl || '').trim();
    const price = toDbBookPrice(isPaid, book.price);
    const normalized: Book = {
      ...book,
      downloadUrl,
      hasPdf: !isPaid && Boolean(downloadUrl),
      isPaid,
      price,
      currency: normalizeCurrency(book.currency),
      featured: Boolean(book.featured),
    };
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.books.unshift(normalized);
      this.saveJsonFallback();
      return normalized;
    }
    await pg.db.transaction(async (tx) => {
      const existingRows = await tx
        .select({ sortOrder: schema.books.sortOrder })
        .from(schema.books);
      if (existingRows.length > 0) {
        const minExisting = existingRows.reduce(
          (min, r) => (r.sortOrder < min ? r.sortOrder : min),
          0
        );
        const shift = 1 + (minExisting < 0 ? -minExisting : 0);
        await tx
          .update(schema.books)
          .set({ sortOrder: sql`${schema.books.sortOrder} + ${shift}` });
      }
      await tx.insert(schema.books).values({
        id: normalized.id,
        sortOrder: 0,
        title: normalized.title,
        subtitle: normalized.subtitle || '',
        collaborative: Boolean(normalized.collaborative),
        collaborators: normalized.collaborators || '',
        status: normalized.status,
        category: normalized.category,
        pages: Number(normalized.pages) || 0,
        year: normalized.year,
        description: normalized.description,
        downloadUrl: normalized.downloadUrl || '',
        hasPdf: Boolean(normalized.hasPdf),
        isPaid: Boolean(normalized.isPaid),
        price: isPaid ? price : null,
        currency: normalized.currency || 'NGN',
        featured: Boolean(normalized.featured),
      });
    });
    return normalized;
  }

  async updateBook(id: string, patch: Partial<Book>): Promise<Book | null> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const idx = cache.books.findIndex((b) => b.id === id);
      if (idx === -1) return null;
      const cur = cache.books[idx];
      const isPaid = patch.isPaid !== undefined ? Boolean(patch.isPaid) : Boolean(cur.isPaid);
      const rawUrl = patch.downloadUrl !== undefined ? patch.downloadUrl : cur.downloadUrl;
      const downloadUrl = isPaid || rawUrl === '#' ? '' : (rawUrl || '').trim();
      cache.books[idx] = {
        ...cur,
        ...patch,
        id,
        isPaid,
        downloadUrl,
        hasPdf: !isPaid && Boolean(downloadUrl),
        price: toDbBookPrice(isPaid, patch.price !== undefined ? patch.price : cur.price),
        currency: normalizeCurrency(patch.currency !== undefined ? patch.currency : cur.currency),
      };
      this.saveJsonFallback();
      return cache.books[idx];
    }
    const existing = await pg.db.select().from(schema.books).where(eq(schema.books.id, id)).limit(1);
    if (existing.length === 0) return null;
    const cur = existing[0];
    const isPaid = patch.isPaid !== undefined ? Boolean(patch.isPaid) : Boolean(cur.isPaid);
    const rawUrl = patch.downloadUrl !== undefined ? patch.downloadUrl : cur.downloadUrl;
    const downloadUrl = isPaid || rawUrl === '#' ? '' : (rawUrl || '').trim();
    const price = toDbBookPrice(isPaid, patch.price !== undefined ? patch.price : cur.price);
    const next: Book = {
      id,
      title: patch.title ?? cur.title,
      subtitle: patch.subtitle ?? (cur.subtitle || undefined),
      collaborative: patch.collaborative ?? cur.collaborative,
      collaborators: patch.collaborators ?? (cur.collaborators || undefined),
      status: patch.status ?? (cur.status as Book['status']),
      category: patch.category ?? (cur.category as Book['category']),
      pages: patch.pages !== undefined ? Number(patch.pages) : cur.pages,
      year: patch.year ?? cur.year,
      description: patch.description ?? cur.description,
      downloadUrl,
      hasPdf: !isPaid && Boolean(downloadUrl),
      isPaid,
      price,
      currency: normalizeCurrency(patch.currency !== undefined ? patch.currency : cur.currency),
      featured: patch.featured ?? cur.featured,
    };
    await pg.db
      .update(schema.books)
      .set({
        title: next.title,
        subtitle: next.subtitle || '',
        collaborative: Boolean(next.collaborative),
        collaborators: next.collaborators || '',
        status: next.status,
        category: next.category,
        pages: next.pages,
        year: next.year,
        description: next.description,
        downloadUrl: next.downloadUrl || '',
        hasPdf: Boolean(next.hasPdf),
        isPaid: Boolean(next.isPaid),
        price: isPaid ? price : null,
        currency: next.currency || 'NGN',
        featured: Boolean(next.featured),
      })
      .where(eq(schema.books.id, id));
    return next;
  }

  async deleteBook(id: string): Promise<void> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.books = cache.books.filter((b) => b.id !== id);
      this.saveJsonFallback();
      return;
    }
    await pg.db.delete(schema.books).where(eq(schema.books.id, id));
  }

  async upsertBooksBatch(items: Book[]): Promise<{ created: number; updated: number }> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const nextBooks = cache.books.map((b) => ({ ...b }));
      const indexById = new Map(nextBooks.map((b, idx) => [b.id, idx]));
      const createdBooks: Book[] = [];
      let created = 0;
      let updated = 0;

      for (const item of items) {
        const isPaid = Boolean(item.isPaid);
        const downloadUrl = isPaid || item.downloadUrl === '#' ? '' : (item.downloadUrl || '').trim();
        const price = toDbBookPrice(isPaid, item.price);
        const currency = normalizeCurrency(item.currency);
        const hasPdf = !isPaid && Boolean(downloadUrl);
        const existingIdx = indexById.get(item.id);
        if (existingIdx !== undefined) {
          const cur = nextBooks[existingIdx];
          nextBooks[existingIdx] = {
            ...cur,
            id: cur.id,
            title: item.title,
            subtitle: item.subtitle ?? '',
            collaborative: Boolean(item.collaborative),
            collaborators: item.collaborators ?? '',
            status: item.status,
            category: item.category,
            pages: Number(item.pages) || 0,
            year: item.year,
            description: item.description ?? '',
            downloadUrl,
            hasPdf,
            isPaid,
            price,
            currency,
            featured: Boolean(item.featured),
          };
          updated++;
        } else {
          createdBooks.push({
            id: item.id,
            title: item.title,
            subtitle: item.subtitle ?? '',
            collaborative: Boolean(item.collaborative),
            collaborators: item.collaborators ?? '',
            status: item.status,
            category: item.category,
            pages: Number(item.pages) || 0,
            year: item.year,
            description: item.description ?? '',
            downloadUrl,
            hasPdf,
            isPaid,
            price,
            currency,
            featured: Boolean(item.featured),
          });
          created++;
        }
      }

      if (createdBooks.length > 0) {
        nextBooks.unshift(...createdBooks);
      }

      cache.books = nextBooks;
      this.saveJsonFallback();
      return { created, updated };
    }

    return await pg.db.transaction(async (tx) => {
      const existingRows = await tx
        .select({
          id: schema.books.id,
          sortOrder: schema.books.sortOrder,
        })
        .from(schema.books);

      const existingById = new Map(existingRows.map((r) => [r.id, r]));
      const newIds = new Set<string>();
      for (const item of items) {
        if (!existingById.has(item.id)) newIds.add(item.id);
      }
      const newCount = newIds.size;

      // Shift existing rows so new imported books take non-negative sort_order 0..newCount-1
      // in exact file order (never negative like -1)
      if (newCount > 0 && existingRows.length > 0) {
        const minExisting = existingRows.reduce(
          (min, r) => (r.sortOrder < min ? r.sortOrder : min),
          0
        );
        const shift = newCount + (minExisting < 0 ? -minExisting : 0);
        await tx
          .update(schema.books)
          .set({ sortOrder: sql`${schema.books.sortOrder} + ${shift}` });
      }

      let nextNewSort = 0;
      let created = 0;
      let updated = 0;

      for (const item of items) {
        const isPaid = Boolean(item.isPaid);
        const downloadUrl = isPaid || item.downloadUrl === '#' ? '' : (item.downloadUrl || '').trim();
        const boundPrice: number | null = isPaid ? toDbBookPrice(true, item.price) : null;
        const currency = normalizeCurrency(item.currency);
        const hasPdf = !isPaid && Boolean(downloadUrl);
        const match = existingById.get(item.id);
        console.log(
          `[bookImport] binding book=${item.id} op=${match ? 'update' : 'insert'} isPaid=${isPaid} price=${boundPrice === null ? 'NULL' : boundPrice} typeof=${boundPrice === null ? 'null' : typeof boundPrice} strictNull=${boundPrice === null}`
        );
        if (match) {
          await tx
            .update(schema.books)
            .set({
              title: item.title,
              subtitle: item.subtitle || '',
              collaborative: Boolean(item.collaborative),
              collaborators: item.collaborators || '',
              status: item.status,
              category: item.category,
              pages: Number(item.pages) || 0,
              year: item.year,
              description: item.description || '',
              downloadUrl,
              hasPdf,
              isPaid,
              price: boundPrice,
              currency,
              featured: Boolean(item.featured),
            })
            .where(eq(schema.books.id, match.id));
          updated++;
        } else {
          const assignedSort = nextNewSort++;
          await tx.insert(schema.books).values({
            id: item.id,
            sortOrder: assignedSort,
            title: item.title,
            subtitle: item.subtitle || '',
            collaborative: Boolean(item.collaborative),
            collaborators: item.collaborators || '',
            status: item.status,
            category: item.category,
            pages: Number(item.pages) || 0,
            year: item.year,
            description: item.description || '',
            downloadUrl,
            hasPdf,
            isPaid,
            price: boundPrice,
            currency,
            featured: Boolean(item.featured),
          });
          existingById.set(item.id, { id: item.id, sortOrder: assignedSort });
          created++;
        }
      }

      return { created, updated };
    });
  }

  // ==================== AUDIO COURSES & LESSONS ====================
  async getAudios(): Promise<AudioCourse[]> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      return cache.audios.map((a) => {
        const lessons = Array.isArray(a.lessons) ? a.lessons : [];
        return {
          ...a,
          lessons,
          totalLessons: lessons.length,
          audioUrl: lessons[0]?.audioUrl || a.audioUrl || '',
        };
      });
    }

    const courses = await pg.db
      .select()
      .from(schema.audioCourses)
      .orderBy(asc(schema.audioCourses.sortOrder));
    const lessons = await pg.db
      .select()
      .from(schema.audioLessons)
      .orderBy(asc(schema.audioLessons.sortOrder));

    const lessonsByCourse = new Map<string, AudioLesson[]>();
    for (const l of lessons) {
      const arr = lessonsByCourse.get(l.courseId) || [];
      arr.push({
        id: l.id,
        title: l.title,
        duration: l.duration,
        durationSeconds: l.durationSeconds ?? undefined,
        audioUrl: l.audioUrl,
        audioPath: l.audioPath ?? undefined,
        sizeBytes: l.sizeBytes ?? undefined,
        source: (l.source as AudioLesson['source']) || 'import',
        createdAt: l.createdAt ? l.createdAt.toISOString() : undefined,
      });
      lessonsByCourse.set(l.courseId, arr);
    }

    return courses.map((c) => {
      const courseLessons = lessonsByCourse.get(c.id) || [];
      return {
        id: c.id,
        slug: c.slug ?? c.id,
        title: c.title,
        series: c.series,
        category: (c.category as AudioCourse['category']) || 'العقيدة والتوحيد',
        level: c.level,
        levelId: (c.levelId as AudioCourse['levelId']) || 'beginner',
        status: (c.status as AudioCourse['status']) || 'درس مستمر',
        totalLessons: courseLessons.length,
        expectedLessons: c.expectedLessons ?? undefined,
        duration: c.duration,
        description: c.description,
        audioUrl: courseLessons[0]?.audioUrl || c.audioUrl || '',
        matnTitle: c.matnTitle ?? undefined,
        matnPdfUrl: c.matnPdfUrl ?? undefined,
        lessons: courseLessons,
      };
    });
  }

  async createAudio(course: AudioCourse): Promise<AudioCourse> {
    const lessons = Array.isArray(course.lessons) ? course.lessons : [];
    const normalized: AudioCourse = {
      ...course,
      slug: course.slug || course.id,
      lessons,
      totalLessons: lessons.length,
      audioUrl: lessons[0]?.audioUrl || course.audioUrl || '',
    };

    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const nowIso = new Date().toISOString();
      const withTimestamps: AudioCourse = {
        ...normalized,
        lessons: lessons.map((l) => ({
          ...l,
          createdAt: l.createdAt || nowIso,
        })),
      };
      cache.audios.unshift(withTimestamps);
      this.saveJsonFallback();
      return withTimestamps;
    }

    const sortOrder = await this.getMinSortOrder('audio_courses');
    await pg.db.insert(schema.audioCourses).values({
      id: normalized.id,
      slug: normalized.slug || normalized.id,
      sortOrder,
      title: normalized.title,
      series: normalized.series,
      category: normalized.category,
      level: normalized.level,
      levelId: normalized.levelId,
      status: normalized.status,
      totalLessons: lessons.length,
      expectedLessons: normalized.expectedLessons ?? null,
      duration: normalized.duration,
      description: normalized.description,
      audioUrl: normalized.audioUrl,
      matnTitle: normalized.matnTitle ?? null,
      matnPdfUrl: normalized.matnPdfUrl ?? null,
    });

    for (let idx = 0; idx < lessons.length; idx++) {
      const l = lessons[idx];
      await pg.db.insert(schema.audioLessons).values({
        id: l.id,
        courseId: normalized.id,
        sortOrder: idx,
        title: l.title,
        duration: l.duration || '',
        durationSeconds: l.durationSeconds ?? null,
        audioUrl: l.audioUrl,
        audioPath: l.audioPath ?? null,
        sizeBytes: l.sizeBytes ?? null,
        source: l.source || 'import',
      });
    }

    return normalized;
  }

  async updateAudio(id: string, patch: Partial<AudioCourse>): Promise<AudioCourse | null> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const idx = cache.audios.findIndex((a) => a.id === id);
      if (idx === -1) return null;

      const existing = cache.audios[idx];
      const existingLessons = existing.lessons || [];
      const hasIncomingLessons = Array.isArray(patch.lessons);

      let lessons: AudioLesson[] = existingLessons;
      if (hasIncomingLessons) {
        const incoming = patch.lessons!;
        const seenPathsInCourse = new Set<string>();
        const otherCoursePaths = new Set<string>();

        for (const other of cache.audios) {
          if (other.id === id) continue;
          for (const ol of other.lessons || []) {
            if (ol.audioPath) otherCoursePaths.add(ol.audioPath);
          }
        }

        const nextLessons: AudioLesson[] = [];
        for (let pos = 0; pos < incoming.length; pos++) {
          const l = incoming[pos];
          const prev = existingLessons[pos];
          const nextAudioPath =
            l.audioPath !== undefined ? l.audioPath || undefined : prev?.audioPath;

          if (nextAudioPath) {
            if (otherCoursePaths.has(nextAudioPath)) {
              throw new Error(
                `duplicate key value violates unique constraint "uq_audio_lessons_audio_path" (audio_path "${nextAudioPath}" already belongs to another course)`
              );
            }
            if (seenPathsInCourse.has(nextAudioPath)) {
              throw new Error(
                `duplicate key value violates unique constraint "uq_audio_lessons_audio_path" (duplicate audio_path "${nextAudioPath}" within course "${id}")`
              );
            }
            seenPathsInCourse.add(nextAudioPath);
          }

          const preservedDurationSeconds =
            l.durationSeconds !== undefined && l.durationSeconds !== null
              ? l.durationSeconds
              : prev?.durationSeconds;
          const preservedSizeBytes =
            l.sizeBytes !== undefined && l.sizeBytes !== null
              ? l.sizeBytes
              : prev?.sizeBytes;
          const preservedDuration =
            l.duration && l.duration.trim().length > 0
              ? l.duration
              : prev?.duration ?? '';

          nextLessons.push({
            id: prev?.id || l.id || `l-${id}-${pos + 1}`,
            title: l.title,
            duration: preservedDuration,
            durationSeconds: preservedDurationSeconds,
            audioUrl: l.audioUrl || prev?.audioUrl || '',
            audioPath: nextAudioPath,
            sizeBytes: preservedSizeBytes,
            source: (l.source || prev?.source || 'import') as AudioLesson['source'],
            createdAt: prev?.createdAt || l.createdAt || new Date().toISOString(),
          });
        }
        lessons = nextLessons;
      }

      const primaryUrl = lessons[0]?.audioUrl || patch.audioUrl || existing.audioUrl || '';
      const nextDuration = computeTotalDuration(
        lessons,
        patch.duration && patch.duration.trim().length > 0 ? patch.duration : existing.duration
      );
      cache.audios[idx] = {
        ...existing,
        ...patch,
        id,
        slug: patch.slug ?? existing.slug ?? id,
        duration: nextDuration,
        lessons,
        totalLessons: lessons.length,
        audioUrl: primaryUrl,
      };
      this.saveJsonFallback();
      return cache.audios[idx];
    }

    return await pg.db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(schema.audioCourses)
        .where(eq(schema.audioCourses.id, id))
        .limit(1);
      if (existingRows.length === 0) return null;

      const cur = existingRows[0];
      const currentLessons = await tx
        .select()
        .from(schema.audioLessons)
        .where(eq(schema.audioLessons.courseId, id))
        .orderBy(asc(schema.audioLessons.sortOrder));

      const hasIncomingLessons = Array.isArray(patch.lessons);
      const existingByPos = new Map(currentLessons.map((l) => [l.sortOrder, l]));

      const preparedLessons = hasIncomingLessons
        ? patch.lessons!.map((l, pos) => {
            const prev = existingByPos.get(pos);
            const nextAudioPath =
              l.audioPath !== undefined ? l.audioPath || null : prev?.audioPath ?? null;
            const nextDurationSeconds =
              l.durationSeconds !== undefined && l.durationSeconds !== null
                ? l.durationSeconds
                : prev?.durationSeconds ?? null;
            const nextSizeBytes =
              l.sizeBytes !== undefined && l.sizeBytes !== null
                ? l.sizeBytes
                : prev?.sizeBytes ?? null;
            const nextDuration =
              l.duration && l.duration.trim().length > 0
                ? l.duration
                : prev?.duration ?? '';

            return {
              pos,
              prev,
              id: prev?.id || l.id || `l-${id}-${pos + 1}`,
              title: l.title,
              duration: nextDuration,
              durationSeconds: nextDurationSeconds,
              audioUrl: l.audioUrl || prev?.audioUrl || '',
              audioPath: nextAudioPath,
              sizeBytes: nextSizeBytes,
              source: (l.source || prev?.source || 'import') as AudioLesson['source'],
            };
          })
        : null;

      const primaryUrl = preparedLessons
        ? preparedLessons[0]?.audioUrl || patch.audioUrl || cur.audioUrl || ''
        : currentLessons[0]?.audioUrl || patch.audioUrl || cur.audioUrl || '';

      const updatedMeta = {
        slug: patch.slug ?? cur.slug ?? id,
        title: patch.title ?? cur.title,
        series: patch.series ?? cur.series,
        category: patch.category ?? (cur.category as AudioCourse['category']),
        level: patch.level ?? cur.level,
        levelId: patch.levelId ?? (cur.levelId as AudioCourse['levelId']),
        status: patch.status ?? (cur.status as AudioCourse['status']),
        totalLessons: preparedLessons ? preparedLessons.length : currentLessons.length,
        expectedLessons:
          patch.expectedLessons !== undefined
            ? patch.expectedLessons
            : cur.expectedLessons ?? undefined,
        duration: computeTotalDuration(
          preparedLessons || currentLessons,
          patch.duration && patch.duration.trim().length > 0 ? patch.duration : cur.duration
        ),
        description: patch.description ?? cur.description,
        audioUrl: primaryUrl,
        matnTitle: patch.matnTitle !== undefined ? patch.matnTitle : cur.matnTitle ?? undefined,
        matnPdfUrl: patch.matnPdfUrl !== undefined ? patch.matnPdfUrl : cur.matnPdfUrl ?? undefined,
      };

      await tx
        .update(schema.audioCourses)
        .set({
          slug: updatedMeta.slug || id,
          title: updatedMeta.title,
          series: updatedMeta.series,
          category: updatedMeta.category,
          level: updatedMeta.level,
          levelId: updatedMeta.levelId,
          status: updatedMeta.status,
          totalLessons: updatedMeta.totalLessons,
          expectedLessons: updatedMeta.expectedLessons ?? null,
          duration: updatedMeta.duration,
          description: updatedMeta.description,
          audioUrl: updatedMeta.audioUrl,
          matnTitle: updatedMeta.matnTitle ?? null,
          matnPdfUrl: updatedMeta.matnPdfUrl ?? null,
        })
        .where(eq(schema.audioCourses.id, id));

      let resultLessons: AudioLesson[];

      if (preparedLessons) {
        // 1. Delete lessons that are no longer in the file (sort_order >= new length)
        await tx
          .delete(schema.audioLessons)
          .where(
            and(
              eq(schema.audioLessons.courseId, id),
              gte(schema.audioLessons.sortOrder, preparedLessons.length)
            )
          );

        // 2. Clear audio_path temporarily on existing rows whose path is changing so
        //    swapping two paths within the same course never violates the unique index.
        //    If a later step fails, the transaction rolls back these NULLs automatically.
        for (const item of preparedLessons) {
          if (item.prev && item.prev.audioPath !== null && item.prev.audioPath !== item.audioPath) {
            await tx
              .update(schema.audioLessons)
              .set({ audioPath: null })
              .where(
                and(
                  eq(schema.audioLessons.courseId, id),
                  eq(schema.audioLessons.sortOrder, item.pos)
                )
              );
          }
        }

        // 3. Update existing lessons in place (preserving id & created_at) and insert new ones
        resultLessons = [];
        for (const item of preparedLessons) {
          if (item.prev) {
            const [updatedRow] = await tx
              .update(schema.audioLessons)
              .set({
                title: item.title,
                duration: item.duration,
                durationSeconds: item.durationSeconds,
                audioUrl: item.audioUrl,
                audioPath: item.audioPath,
                sizeBytes: item.sizeBytes,
                source: item.source,
              })
              .where(
                and(
                  eq(schema.audioLessons.courseId, id),
                  eq(schema.audioLessons.sortOrder, item.pos)
                )
              )
              .returning();

            resultLessons.push({
              id: updatedRow.id,
              title: updatedRow.title,
              duration: updatedRow.duration,
              durationSeconds: updatedRow.durationSeconds ?? undefined,
              audioUrl: updatedRow.audioUrl,
              audioPath: updatedRow.audioPath ?? undefined,
              sizeBytes: updatedRow.sizeBytes ?? undefined,
              source: (updatedRow.source as AudioLesson['source']) || 'import',
              createdAt: updatedRow.createdAt ? updatedRow.createdAt.toISOString() : undefined,
            });
          } else {
            const [insertedRow] = await tx
              .insert(schema.audioLessons)
              .values({
                id: item.id,
                courseId: id,
                sortOrder: item.pos,
                title: item.title,
                duration: item.duration,
                durationSeconds: item.durationSeconds,
                audioUrl: item.audioUrl,
                audioPath: item.audioPath,
                sizeBytes: item.sizeBytes,
                source: item.source,
              })
              .returning();

            resultLessons.push({
              id: insertedRow.id,
              title: insertedRow.title,
              duration: insertedRow.duration,
              durationSeconds: insertedRow.durationSeconds ?? undefined,
              audioUrl: insertedRow.audioUrl,
              audioPath: insertedRow.audioPath ?? undefined,
              sizeBytes: insertedRow.sizeBytes ?? undefined,
              source: (insertedRow.source as AudioLesson['source']) || 'import',
              createdAt: insertedRow.createdAt ? insertedRow.createdAt.toISOString() : undefined,
            });
          }
        }
      } else {
        resultLessons = currentLessons.map((l) => ({
          id: l.id,
          title: l.title,
          duration: l.duration,
          durationSeconds: l.durationSeconds ?? undefined,
          audioUrl: l.audioUrl,
          audioPath: l.audioPath ?? undefined,
          sizeBytes: l.sizeBytes ?? undefined,
          source: (l.source as AudioLesson['source']) || 'import',
          createdAt: l.createdAt ? l.createdAt.toISOString() : undefined,
        }));
      }

      return {
        id,
        ...updatedMeta,
        lessons: resultLessons,
      };
    });
  }

  async deleteAudio(id: string): Promise<void> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.audios = cache.audios.filter((a) => a.id !== id);
      this.saveJsonFallback();
      return;
    }
    await pg.db.delete(schema.audioCourses).where(eq(schema.audioCourses.id, id));
  }

  async upsertAudiosBatch(items: AudioCourse[]): Promise<{ created: number; updated: number }> {
    let created = 0;
    let updated = 0;
    const existing = await this.getAudios();
    const byId = new Map(existing.map((a) => [a.id, a]));

    for (const item of items) {
      const match = byId.get(item.id);
      if (match) {
        await this.updateAudio(match.id, { ...item, id: match.id });
        updated++;
      } else {
        await this.createAudio(item);
        created++;
      }
    }
    return { created, updated };
  }

  // ==================== POEMS ====================
  async getPoems(): Promise<Poem[]> {
    const pg = getPg();
    if (!pg) {
      return (this.jsonCache || this.loadJsonFallback()).poems.map((p) => ({
        ...p,
        intro: typeof p.intro === 'string' ? p.intro : '',
        outro: typeof p.outro === 'string' ? p.outro : '',
        featured: Boolean(p.featured),
      }));
    }
    const rows = await pg.db.select().from(schema.poems).orderBy(asc(schema.poems.sortOrder));
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      meter: r.meter,
      totalVerses: r.totalVerses,
      year: r.year,
      category: r.category,
      summary: r.summary,
      intro: r.intro ?? '',
      outro: r.outro ?? '',
      verses: Array.isArray(r.verses) ? r.verses : [],
      featured: Boolean(r.featured),
    }));
  }

  async createPoem(poem: Poem): Promise<Poem> {
    const normalized: Poem = {
      ...poem,
      intro: typeof poem.intro === 'string' ? poem.intro : '',
      outro: typeof poem.outro === 'string' ? poem.outro : '',
      featured: Boolean(poem.featured),
    };
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.poems.unshift(normalized);
      this.saveJsonFallback();
      return normalized;
    }
    const sortOrder = await this.getMinSortOrder('poems');
    await pg.db.insert(schema.poems).values({
      id: normalized.id,
      sortOrder,
      title: normalized.title,
      meter: normalized.meter,
      totalVerses: normalized.totalVerses,
      year: normalized.year,
      category: normalized.category,
      summary: normalized.summary,
      intro: normalized.intro || '',
      outro: normalized.outro || '',
      verses: normalized.verses || [],
      featured: Boolean(normalized.featured),
    });
    return normalized;
  }

  async updatePoem(id: string, patch: Partial<Poem>): Promise<Poem | null> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const idx = cache.poems.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      const verses = Array.isArray(patch.verses) ? patch.verses : cache.poems[idx].verses || [];
      cache.poems[idx] = {
        ...cache.poems[idx],
        ...patch,
        id,
        intro:
          patch.intro !== undefined
            ? typeof patch.intro === 'string'
              ? patch.intro
              : ''
            : typeof cache.poems[idx].intro === 'string'
            ? cache.poems[idx].intro
            : '',
        outro:
          patch.outro !== undefined
            ? typeof patch.outro === 'string'
              ? patch.outro
              : ''
            : typeof cache.poems[idx].outro === 'string'
            ? cache.poems[idx].outro
            : '',
        verses,
        totalVerses:
          verses.length || Number(patch.totalVerses) || cache.poems[idx].totalVerses || 0,
        featured:
          patch.featured !== undefined
            ? Boolean(patch.featured)
            : Boolean(cache.poems[idx].featured),
      };
      this.saveJsonFallback();
      return cache.poems[idx];
    }

    const existing = await pg.db.select().from(schema.poems).where(eq(schema.poems.id, id)).limit(1);
    if (existing.length === 0) return null;
    const cur = existing[0];
    const verses = Array.isArray(patch.verses) ? patch.verses : cur.verses || [];
    const next: Poem = {
      id,
      title: patch.title ?? cur.title,
      meter: patch.meter ?? cur.meter,
      totalVerses: verses.length || Number(patch.totalVerses) || cur.totalVerses || 0,
      year: patch.year ?? cur.year,
      category: patch.category ?? cur.category,
      summary: patch.summary ?? cur.summary,
      intro:
        patch.intro !== undefined
          ? typeof patch.intro === 'string'
            ? patch.intro
            : ''
          : cur.intro ?? '',
      outro:
        patch.outro !== undefined
          ? typeof patch.outro === 'string'
            ? patch.outro
            : ''
          : cur.outro ?? '',
      verses,
      featured:
        patch.featured !== undefined ? Boolean(patch.featured) : Boolean(cur.featured),
    };
    await pg.db
      .update(schema.poems)
      .set({
        title: next.title,
        meter: next.meter,
        totalVerses: next.totalVerses,
        year: next.year,
        category: next.category,
        summary: next.summary,
        intro: next.intro || '',
        outro: next.outro || '',
        verses: next.verses,
        featured: Boolean(next.featured),
      })
      .where(eq(schema.poems.id, id));
    return next;
  }

  async deletePoem(id: string): Promise<void> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.poems = cache.poems.filter((p) => p.id !== id);
      this.saveJsonFallback();
      return;
    }
    await pg.db.delete(schema.poems).where(eq(schema.poems.id, id));
  }

  async upsertPoemsBatch(items: Poem[]): Promise<{ created: number; updated: number }> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const nextPoems = cache.poems.map((p) => ({
        ...p,
        verses: Array.isArray(p.verses) ? p.verses.map((v) => ({ ...v })) : [],
      }));
      const indexById = new Map(nextPoems.map((p, idx) => [p.id, idx]));
      let created = 0;
      let updated = 0;

      for (const item of items) {
        const normalizedVerses = Array.isArray(item.verses)
          ? item.verses.map((v, i) => ({
              number: Number.isInteger(v.number) && v.number > 0 ? v.number : i + 1,
              sadr: String(v.sadr ?? '').trim(),
              ajuz: String(v.ajuz ?? '').trim(),
            }))
          : [];
        const totalVerses = Math.max(
          normalizedVerses.length,
          Number.isInteger(item.totalVerses) && item.totalVerses > 0 ? item.totalVerses : 0
        );
        const existingIdx = indexById.get(item.id);
        if (existingIdx !== undefined) {
          const cur = nextPoems[existingIdx];
          nextPoems[existingIdx] = {
            ...cur,
            id: cur.id,
            title: item.title,
            meter: item.meter,
            year: item.year,
            category: item.category,
            summary: item.summary,
            intro: typeof item.intro === 'string' ? item.intro : '',
            outro: typeof item.outro === 'string' ? item.outro : '',
            featured: item.featured !== undefined ? Boolean(item.featured) : Boolean(cur.featured),
            verses: normalizedVerses,
            totalVerses,
          };
          updated++;
        } else {
          const createdPoem: Poem = {
            id: item.id,
            title: item.title,
            meter: item.meter,
            year: item.year,
            category: item.category,
            summary: item.summary,
            intro: typeof item.intro === 'string' ? item.intro : '',
            outro: typeof item.outro === 'string' ? item.outro : '',
            featured: Boolean(item.featured),
            verses: normalizedVerses,
            totalVerses,
          };
          nextPoems.unshift(createdPoem);
          // Rebuild index map after unshift so subsequent items in same batch stay accurate
          indexById.clear();
          nextPoems.forEach((p, idx) => indexById.set(p.id, idx));
          created++;
        }
      }

      cache.poems = nextPoems;
      this.saveJsonFallback();
      return { created, updated };
    }

    return await pg.db.transaction(async (tx) => {
      const existingRows = await tx
        .select({
          id: schema.poems.id,
          sortOrder: schema.poems.sortOrder,
          featured: schema.poems.featured,
        })
        .from(schema.poems);

      const existingById = new Map(existingRows.map((r) => [r.id, r]));
      let minSort = existingRows.reduce(
        (min, r) => (r.sortOrder < min ? r.sortOrder : min),
        0
      );

      let created = 0;
      let updated = 0;

      for (const item of items) {
        const normalizedVerses = Array.isArray(item.verses)
          ? item.verses.map((v, i) => ({
              number: Number.isInteger(v.number) && v.number > 0 ? v.number : i + 1,
              sadr: String(v.sadr ?? '').trim(),
              ajuz: String(v.ajuz ?? '').trim(),
            }))
          : [];
        const totalVerses = Math.max(
          normalizedVerses.length,
          Number.isInteger(item.totalVerses) && item.totalVerses > 0 ? item.totalVerses : 0
        );

        const match = existingById.get(item.id);
        if (match) {
          await tx
            .update(schema.poems)
            .set({
              title: item.title,
              meter: item.meter,
              totalVerses,
              year: item.year,
              category: item.category,
              summary: item.summary,
              intro: typeof item.intro === 'string' ? item.intro : '',
              outro: typeof item.outro === 'string' ? item.outro : '',
              verses: normalizedVerses,
              featured:
                item.featured !== undefined ? Boolean(item.featured) : Boolean(match.featured),
            })
            .where(eq(schema.poems.id, match.id));
          updated++;
        } else {
          minSort -= 1;
          await tx.insert(schema.poems).values({
            id: item.id,
            sortOrder: minSort,
            title: item.title,
            meter: item.meter,
            totalVerses,
            year: item.year,
            category: item.category,
            summary: item.summary,
            intro: typeof item.intro === 'string' ? item.intro : '',
            outro: typeof item.outro === 'string' ? item.outro : '',
            verses: normalizedVerses,
            featured: Boolean(item.featured),
          });
          existingById.set(item.id, {
            id: item.id,
            sortOrder: minSort,
            featured: Boolean(item.featured),
          });
          created++;
        }
      }

      return { created, updated };
    });
  }

  // ==================== ARTICLES ====================
  async getArticles(): Promise<Article[]> {
    const pg = getPg();
    if (!pg) {
      return (this.jsonCache || this.loadJsonFallback()).articles.map((a) => ({
        ...a,
        lengthType: a.lengthType === 'short' ? 'short' : 'long',
      }));
    }
    const rows = await pg.db.select().from(schema.articles).orderBy(asc(schema.articles.sortOrder));
    return rows.map((r) => ({
      id: r.id,
      lengthType: r.lengthType === 'short' ? 'short' : 'long',
      title: r.title,
      type: (r.type as Article['type']) || 'خواطر ابن بيضاء',
      category: (r.category as Article['category']) || 'الأدب والبلاغة واللغة',
      date: r.date,
      views: r.views,
      tags: Array.isArray(r.tags) ? r.tags : [],
      summary: r.summary,
      content: r.content,
    }));
  }

  async createArticle(article: Article): Promise<Article> {
    const lengthType: Article['lengthType'] = article.lengthType === 'short' ? 'short' : 'long';
    const normalized: Article = { ...article, lengthType };
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.articles.unshift(normalized);
      this.saveJsonFallback();
      return normalized;
    }
    const sortOrder = await this.getMinSortOrder('articles');
    await pg.db.insert(schema.articles).values({
      id: normalized.id,
      sortOrder,
      lengthType,
      title: normalized.title,
      type: normalized.type,
      category: normalized.category,
      date: normalized.date,
      views: Number(normalized.views) || 1,
      tags: Array.isArray(normalized.tags) ? normalized.tags : [],
      summary: normalized.summary,
      content: normalized.content,
    });
    return normalized;
  }

  async updateArticle(id: string, patch: Partial<Article>): Promise<Article | null> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const idx = cache.articles.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      const prev = cache.articles[idx];
      const nextLength: Article['lengthType'] =
        patch.lengthType === 'short' || patch.lengthType === 'long'
          ? patch.lengthType
          : prev.lengthType === 'short'
          ? 'short'
          : 'long';
      cache.articles[idx] = { ...prev, ...patch, id, lengthType: nextLength };
      this.saveJsonFallback();
      return cache.articles[idx];
    }

    const existing = await pg.db
      .select()
      .from(schema.articles)
      .where(eq(schema.articles.id, id))
      .limit(1);
    if (existing.length === 0) return null;
    const cur = existing[0];
    const nextLength: Article['lengthType'] =
      patch.lengthType === 'short' || patch.lengthType === 'long'
        ? patch.lengthType
        : cur.lengthType === 'short'
        ? 'short'
        : 'long';
    const next: Article = {
      id,
      lengthType: nextLength,
      title: patch.title ?? cur.title,
      type: patch.type ?? (cur.type as Article['type']),
      category: patch.category ?? (cur.category as Article['category']),
      date: patch.date ?? cur.date,
      views: patch.views !== undefined ? Number(patch.views) : cur.views,
      tags: Array.isArray(patch.tags) ? patch.tags : cur.tags || [],
      summary: patch.summary ?? cur.summary,
      content: patch.content ?? cur.content,
    };
    await pg.db
      .update(schema.articles)
      .set({
        lengthType: next.lengthType,
        title: next.title,
        type: next.type,
        category: next.category,
        date: next.date,
        views: next.views,
        tags: next.tags,
        summary: next.summary,
        content: next.content,
      })
      .where(eq(schema.articles.id, id));
    return next;
  }

  async deleteArticle(id: string): Promise<void> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.articles = cache.articles.filter((a) => a.id !== id);
      this.saveJsonFallback();
      return;
    }
    await pg.db.delete(schema.articles).where(eq(schema.articles.id, id));
  }

  async incrementArticleViews(id: string): Promise<Article | null> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const idx = cache.articles.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      const nextViews = Math.max(0, Number(cache.articles[idx].views || 0)) + 1;
      cache.articles[idx] = { ...cache.articles[idx], views: nextViews };
      this.saveJsonFallback();
      return {
        ...cache.articles[idx],
        lengthType: cache.articles[idx].lengthType === 'short' ? 'short' : 'long',
      };
    }

    const updatedRows = await pg.db
      .update(schema.articles)
      .set({
        views: sql`COALESCE(${schema.articles.views}, 0) + 1`,
      })
      .where(eq(schema.articles.id, id))
      .returning();

    if (updatedRows.length === 0) return null;
    const r = updatedRows[0];
    return {
      id: r.id,
      lengthType: r.lengthType === 'short' ? 'short' : 'long',
      title: r.title,
      type: (r.type as Article['type']) || 'خواطر ابن بيضاء',
      category: (r.category as Article['category']) || 'الأدب والبلاغة واللغة',
      date: r.date,
      views: r.views,
      tags: Array.isArray(r.tags) ? r.tags : [],
      summary: r.summary,
      content: r.content,
    };
  }

  async upsertArticlesBatch(
    items: Article[],
    options: { skipExisting?: boolean } = {}
  ): Promise<{ created: number; updated: number; skipped: number }> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const nextArticles = cache.articles.map((a) => ({ ...a }));
      const indexById = new Map(nextArticles.map((a, idx) => [a.id, idx]));
      const createdArticles: Article[] = [];
      let created = 0;
      let updated = 0;
      let skipped = 0;

      for (const item of items) {
        const lengthType: Article['lengthType'] = item.lengthType === 'short' ? 'short' : 'long';
        const existingIdx = indexById.get(item.id);
        if (existingIdx !== undefined) {
          if (options.skipExisting) {
            skipped++;
          } else {
            const cur = nextArticles[existingIdx];
            nextArticles[existingIdx] = {
              ...cur,
              id: cur.id,
              lengthType,
              title: item.title ?? '',
              type: item.type || 'خواطر ابن بيضاء',
              category: item.category || 'الأدب والبلاغة واللغة',
              date: item.date ?? '',
              views: cur.views || 1,
              tags: Array.isArray(item.tags) ? item.tags : [],
              summary: item.summary ?? '',
              content: item.content ?? '',
            };
            updated++;
          }
        } else {
          createdArticles.push({
            id: item.id,
            lengthType,
            title: item.title ?? '',
            type: item.type || 'خواطر ابن بيضاء',
            category: item.category || 'الأدب والبلاغة واللغة',
            date: item.date ?? '',
            views: Math.max(1, Number(item.views) || 1),
            tags: Array.isArray(item.tags) ? item.tags : [],
            summary: item.summary ?? '',
            content: item.content ?? '',
          });
          created++;
        }
      }

      if (createdArticles.length > 0) {
        nextArticles.unshift(...createdArticles);
      }

      cache.articles = nextArticles;
      this.saveJsonFallback();
      return { created, updated, skipped };
    }

    return await pg.db.transaction(async (tx) => {
      const existingRows = await tx
        .select({
          id: schema.articles.id,
          sortOrder: schema.articles.sortOrder,
          views: schema.articles.views,
        })
        .from(schema.articles);

      const existingById = new Map(existingRows.map((r) => [r.id, r]));
      const newIds = new Set<string>();
      for (const item of items) {
        if (!existingById.has(item.id)) newIds.add(item.id);
      }
      const newCount = newIds.size;

      // Shift existing rows so new imported reflects take non-negative sort_order 0..newCount-1
      // in exact file order.
      if (newCount > 0 && existingRows.length > 0) {
        const minExisting = existingRows.reduce(
          (min, r) => (r.sortOrder < min ? r.sortOrder : min),
          0
        );
        const shift = newCount + (minExisting < 0 ? -minExisting : 0);
        await tx
          .update(schema.articles)
          .set({ sortOrder: sql`${schema.articles.sortOrder} + ${shift}` });
      }

      let nextNewSort = 0;
      let created = 0;
      let updated = 0;
      let skipped = 0;

      for (const item of items) {
        const lengthType: Article['lengthType'] = item.lengthType === 'short' ? 'short' : 'long';
        const match = existingById.get(item.id);
        if (match) {
          if (options.skipExisting) {
            skipped++;
          } else {
            await tx
              .update(schema.articles)
              .set({
                lengthType,
                title: item.title ?? '',
                type: item.type || 'خواطر ابن بيضاء',
                category: item.category || 'الأدب والبلاغة واللغة',
                date: item.date ?? '',
                tags: Array.isArray(item.tags) ? item.tags : [],
                summary: item.summary ?? '',
                content: item.content ?? '',
              })
              .where(eq(schema.articles.id, match.id));
            updated++;
          }
        } else {
          const assignedSort = nextNewSort++;
          await tx.insert(schema.articles).values({
            id: item.id,
            sortOrder: assignedSort,
            lengthType,
            title: item.title ?? '',
            type: item.type || 'خواطر ابن بيضاء',
            category: item.category || 'الأدب والبلاغة واللغة',
            date: item.date ?? '',
            views: Math.max(1, Number(item.views) || 1),
            tags: Array.isArray(item.tags) ? item.tags : [],
            summary: item.summary ?? '',
            content: item.content ?? '',
          });
          existingById.set(item.id, {
            id: item.id,
            sortOrder: assignedSort,
            views: Math.max(1, Number(item.views) || 1),
          });
          created++;
        }
      }

      return { created, updated, skipped };
    });
  }

  // ==================== QUESTIONS ====================
  async getQuestions(): Promise<StudentQuestion[]> {
    const pg = getPg();
    if (!pg) {
      return (this.jsonCache || this.loadJsonFallback()).questions;
    }
    const rows = await pg.db
      .select()
      .from(schema.studentQuestions)
      .orderBy(asc(schema.studentQuestions.sortOrder));
    return rows.map((r) => ({
      id: r.id,
      studentName: r.studentName,
      question: r.question,
      answer: r.answer,
      date: r.date,
      category: r.category,
    }));
  }

  async createQuestion(q: StudentQuestion): Promise<StudentQuestion> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.questions.unshift(q);
      this.saveJsonFallback();
      return q;
    }
    const sortOrder = await this.getMinSortOrder('student_questions');
    await pg.db.insert(schema.studentQuestions).values({
      id: q.id,
      sortOrder,
      studentName: q.studentName,
      question: q.question,
      answer: q.answer ?? null,
      date: q.date,
      category: q.category,
    });
    return q;
  }

  async updateQuestion(
    id: string,
    patch: Partial<StudentQuestion>
  ): Promise<StudentQuestion | null> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const idx = cache.questions.findIndex((q) => q.id === id);
      if (idx === -1) return null;
      cache.questions[idx] = { ...cache.questions[idx], ...patch, id };
      this.saveJsonFallback();
      return cache.questions[idx];
    }

    const existing = await pg.db
      .select()
      .from(schema.studentQuestions)
      .where(eq(schema.studentQuestions.id, id))
      .limit(1);
    if (existing.length === 0) return null;
    const cur = existing[0];
    const next: StudentQuestion = {
      id,
      studentName: patch.studentName ?? cur.studentName,
      question: patch.question ?? cur.question,
      answer: patch.answer !== undefined ? patch.answer : cur.answer,
      date: patch.date ?? cur.date,
      category: patch.category ?? cur.category,
    };
    await pg.db
      .update(schema.studentQuestions)
      .set({
        studentName: next.studentName,
        question: next.question,
        answer: next.answer ?? null,
        date: next.date,
        category: next.category,
      })
      .where(eq(schema.studentQuestions.id, id));
    return next;
  }

  async deleteQuestion(id: string): Promise<void> {
    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      cache.questions = cache.questions.filter((q) => q.id !== id);
      this.saveJsonFallback();
      return;
    }
    await pg.db.delete(schema.studentQuestions).where(eq(schema.studentQuestions.id, id));
  }

  // ==================== STATS & BACKUP EXPORT ====================
  async getStats() {
    const [bookList, audioList, poemList, articleList, questionList, categoryList] = await Promise.all([
      this.getBooks(),
      this.getAudios(),
      this.getPoems(),
      this.getArticles(),
      this.getQuestions(),
      this.getCategories(),
    ]);
    return {
      booksCount: bookList.length,
      audiosCount: audioList.length,
      poemsCount: poemList.length,
      articlesCount: articleList.length,
      questionsCount: questionList.length,
      categoriesCount: categoryList.length,
      totalKhawatir: articleList.length,
      totalPoemsVerses: poemList.reduce((acc, p) => acc + (p.totalVerses || p.verses?.length || 0), 0),
    };
  }

  async exportAll() {
    const [profile, categories, levels, books, audios, poems, articles, schedule, questions] =
      await Promise.all([
        this.getProfile(),
        this.getCategories(),
        this.getLevels(),
        this.getBooks(),
        this.getAudios(),
        this.getPoems(),
        this.getArticles(),
        this.getSchedule(),
        this.getQuestions(),
      ]);
    return {
      exportedAt: new Date().toISOString(),
      storageEngine: this.getEngineInfo().engine,
      profile,
      categories,
      levels,
      books,
      audios,
      poems,
      articles,
      schedule,
      questions,
    };
  }

  // ==================== BULK ADMIN ACTIONS ====================
  async batchAction(params: {
    entity: 'books' | 'audios' | 'poems' | 'articles' | 'questions';
    action: 'delete' | 'update';
    ids: string[];
    patch?: {
      status?: string;
      category?: string;
      featured?: boolean;
      isPaid?: boolean;
      price?: number | string | null;
      currency?: string;
      levelId?: 'beginner' | 'intermediate' | 'advanced';
      level?: string;
      type?: string;
    };
  }): Promise<{ affected: number }> {
    const ids = Array.from(new Set(params.ids.map((id) => String(id).trim()).filter(Boolean)));
    if (ids.length === 0) return { affected: 0 };

    const pg = getPg();
    if (!pg) {
      const cache = this.jsonCache || this.loadJsonFallback();
      const idSet = new Set(ids);
      let affected = 0;

      if (params.action === 'delete') {
        if (params.entity === 'books') {
          const before = cache.books.length;
          cache.books = cache.books.filter((b) => !idSet.has(b.id));
          affected = before - cache.books.length;
        } else if (params.entity === 'audios') {
          const before = cache.audios.length;
          cache.audios = cache.audios.filter((a) => !idSet.has(a.id));
          affected = before - cache.audios.length;
        } else if (params.entity === 'poems') {
          const before = cache.poems.length;
          cache.poems = cache.poems.filter((p) => !idSet.has(p.id));
          affected = before - cache.poems.length;
        } else if (params.entity === 'articles') {
          const before = cache.articles.length;
          cache.articles = cache.articles.filter((a) => !idSet.has(a.id));
          affected = before - cache.articles.length;
        } else if (params.entity === 'questions') {
          const before = cache.questions.length;
          cache.questions = cache.questions.filter((q) => !idSet.has(q.id));
          affected = before - cache.questions.length;
        }
        this.saveJsonFallback();
        return { affected };
      }

      const patch = params.patch || {};
      if (params.entity === 'books') {
        cache.books = cache.books.map((b) => {
          if (!idSet.has(b.id)) return b;
          affected++;
          return {
            ...b,
            ...(patch.status ? { status: patch.status as Book['status'] } : {}),
            ...(patch.category ? { category: patch.category as Book['category'] } : {}),
            ...(patch.featured !== undefined ? { featured: Boolean(patch.featured) } : {}),
            ...(patch.isPaid !== undefined ? { isPaid: Boolean(patch.isPaid) } : {}),
            ...(patch.isPaid === true ? { downloadUrl: '', hasPdf: false } : {}),
            ...(patch.isPaid === false ? { price: null } : {}),
            ...(patch.price !== undefined && patch.isPaid !== false ? { price: parseBookPrice(patch.price) } : {}),
            ...(patch.currency !== undefined ? { currency: normalizeCurrency(patch.currency) } : {}),
          };
        });
      } else if (params.entity === 'audios') {
        cache.audios = cache.audios.map((a) => {
          if (!idSet.has(a.id)) return a;
          affected++;
          return {
            ...a,
            ...(patch.status ? { status: patch.status as AudioCourse['status'] } : {}),
            ...(patch.category ? { category: patch.category as AudioCourse['category'] } : {}),
            ...(patch.levelId ? { levelId: patch.levelId } : {}),
            ...(patch.level ? { level: patch.level } : {}),
          };
        });
      } else if (params.entity === 'poems') {
        cache.poems = cache.poems.map((p) => {
          if (!idSet.has(p.id)) return p;
          affected++;
          return {
            ...p,
            ...(patch.category ? { category: patch.category } : {}),
            ...(patch.featured !== undefined ? { featured: Boolean(patch.featured) } : {}),
          };
        });
      } else if (params.entity === 'articles') {
        cache.articles = cache.articles.map((a) => {
          if (!idSet.has(a.id)) return a;
          affected++;
          return {
            ...a,
            ...(patch.category ? { category: patch.category as Article['category'] } : {}),
            ...(patch.type ? { type: patch.type as Article['type'] } : {}),
          };
        });
      }
      this.saveJsonFallback();
      return { affected };
    }

    if (params.action === 'delete') {
      if (params.entity === 'books') {
        const res = await pg.db.delete(schema.books).where(inArray(schema.books.id, ids)).returning({ id: schema.books.id });
        return { affected: res.length };
      }
      if (params.entity === 'audios') {
        const res = await pg.db.delete(schema.audioCourses).where(inArray(schema.audioCourses.id, ids)).returning({ id: schema.audioCourses.id });
        return { affected: res.length };
      }
      if (params.entity === 'poems') {
        const res = await pg.db.delete(schema.poems).where(inArray(schema.poems.id, ids)).returning({ id: schema.poems.id });
        return { affected: res.length };
      }
      if (params.entity === 'articles') {
        const res = await pg.db.delete(schema.articles).where(inArray(schema.articles.id, ids)).returning({ id: schema.articles.id });
        return { affected: res.length };
      }
      if (params.entity === 'questions') {
        const res = await pg.db.delete(schema.studentQuestions).where(inArray(schema.studentQuestions.id, ids)).returning({ id: schema.studentQuestions.id });
        return { affected: res.length };
      }
      return { affected: 0 };
    }

    const patch = params.patch || {};
    if (params.entity === 'books') {
      const setPayload: Partial<typeof schema.books.$inferInsert> = {};
      if (patch.status) setPayload.status = patch.status;
      if (patch.category) setPayload.category = patch.category;
      if (patch.featured !== undefined) setPayload.featured = Boolean(patch.featured);
      if (patch.isPaid !== undefined) {
        setPayload.isPaid = Boolean(patch.isPaid);
        if (patch.isPaid) {
          setPayload.downloadUrl = '';
          setPayload.hasPdf = false;
        } else {
          setPayload.price = null;
        }
      }
      if (patch.price !== undefined && patch.isPaid !== false) {
        setPayload.price = parseBookPrice(patch.price);
      }
      if (patch.currency !== undefined) {
        setPayload.currency = normalizeCurrency(patch.currency);
      }
      if (Object.keys(setPayload).length === 0) return { affected: 0 };
      const res = await pg.db.update(schema.books).set(setPayload).where(inArray(schema.books.id, ids)).returning({ id: schema.books.id });
      return { affected: res.length };
    }

    if (params.entity === 'audios') {
      const setPayload: Partial<typeof schema.audioCourses.$inferInsert> = {};
      if (patch.status) setPayload.status = patch.status;
      if (patch.category) setPayload.category = patch.category;
      if (patch.levelId) setPayload.levelId = patch.levelId;
      if (patch.level) setPayload.level = patch.level;
      if (Object.keys(setPayload).length === 0) return { affected: 0 };
      const res = await pg.db.update(schema.audioCourses).set(setPayload).where(inArray(schema.audioCourses.id, ids)).returning({ id: schema.audioCourses.id });
      return { affected: res.length };
    }

    if (params.entity === 'poems') {
      const setPayload: Partial<typeof schema.poems.$inferInsert> = {};
      if (patch.category) setPayload.category = patch.category;
      if (patch.featured !== undefined) setPayload.featured = Boolean(patch.featured);
      if (Object.keys(setPayload).length === 0) return { affected: 0 };
      const res = await pg.db.update(schema.poems).set(setPayload).where(inArray(schema.poems.id, ids)).returning({ id: schema.poems.id });
      return { affected: res.length };
    }

    if (params.entity === 'articles') {
      const setPayload: Partial<typeof schema.articles.$inferInsert> = {};
      if (patch.category) setPayload.category = patch.category;
      if (patch.type) setPayload.type = patch.type;
      if (Object.keys(setPayload).length === 0) return { affected: 0 };
      const res = await pg.db.update(schema.articles).set(setPayload).where(inArray(schema.articles.id, ids)).returning({ id: schema.articles.id });
      return { affected: res.length };
    }

    return { affected: 0 };
  }

  async resetFromSeedFile() {
    if (!isPostgresActive()) {
      this.loadJsonFallback();
    }
    // Keep current data intact cleanly in PG without wiping admin edits
    return this.getEngineInfo();
  }
}

export const dataStore = new DataStore();
// Silence unused gt import warning if unused directly
void gt;
