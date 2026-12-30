import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as schema from './schema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const SEED_DB_PATH = path.resolve(__dirname, '../../server/data/db.json');

export type DbInstance = NodePgDatabase<typeof schema>;

let pool: Pool | null = null;
let db: DbInstance | null = null;
let pgAvailable = false;

export function hasPostgresConfig(): boolean {
  return Boolean(
    process.env.DATABASE_URL?.trim() ||
      process.env.PGHOST?.trim() ||
      process.env.POSTGRES_HOST?.trim() ||
      process.env.SQL_HOST?.trim()
  );
}

interface PoolCandidate {
  label: string;
  targetSummary: string;
  config: {
    connectionString?: string;
    host?: string;
    port?: number;
    user?: string;
    password?: string;
    database?: string;
    connectionTimeoutMillis: number;
    idleTimeoutMillis: number;
    max: number;
    ssl?: { rejectUnauthorized: boolean };
  };
}

function pickNonEmpty(...vals: Array<string | undefined>): string | undefined {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim().length > 0) {
      return v.trim();
    }
  }
  return undefined;
}

function sanitizeDbUrlSummary(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const user = u.username ? decodeURIComponent(u.username) : '(default)';
    const dbName = u.pathname.replace(/^\//, '') || '(default)';
    return `${user}@${u.hostname}:${u.port || '5432'}/${dbName}`;
  } catch {
    return '(invalid DATABASE_URL format)';
  }
}

function isPlaceholderDatabaseUrl(rawUrl: string): boolean {
  return (
    rawUrl.includes('YOUR_STRONG_POSTGRES_PASSWORD') ||
    rawUrl.includes('YOUR_PASSWORD') ||
    rawUrl.includes('change_me')
  );
}

function buildPoolCandidates(): PoolCandidate[] {
  const candidates: PoolCandidate[] = [];
  const connectionString = pickNonEmpty(process.env.DATABASE_URL);
  const discreteHost = pickNonEmpty(
    process.env.POSTGRES_HOST,
    process.env.PGHOST,
    process.env.SQL_HOST
  );
  const discreteUser = pickNonEmpty(
    process.env.POSTGRES_USER,
    process.env.PGUSER,
    process.env.SQL_USER
  );
  const discretePassword =
    process.env.POSTGRES_PASSWORD ||
    process.env.PGPASSWORD ||
    process.env.SQL_PASSWORD ||
    '';
  const discreteDb = pickNonEmpty(
    process.env.POSTGRES_DB,
    process.env.PGDATABASE,
    process.env.SQL_DATABASE
  );
  const discretePort = Number(
    pickNonEmpty(process.env.POSTGRES_PORT, process.env.PGPORT, process.env.SQL_PORT) || 5432
  );

  const requireSsl =
    process.env.PGSSLMODE === 'require' ||
    Boolean(connectionString && connectionString.includes('sslmode=require'));

  const discreteCandidate: PoolCandidate | null = discreteHost
    ? {
        label: 'POSTGRES_ENV',
        targetSummary: `${discreteUser || 'ibn_baydoah'}@${discreteHost}:${discretePort}/${discreteDb || 'ibn_baydoah'}`,
        config: {
          host: discreteHost,
          port: discretePort,
          user: discreteUser || 'ibn_baydoah',
          password: discretePassword,
          database: discreteDb || 'ibn_baydoah',
          connectionTimeoutMillis: 4500,
          idleTimeoutMillis: 30000,
          max: 10,
          ...(process.env.PGSSLMODE === 'require' ? { ssl: { rejectUnauthorized: false } } : {}),
        },
      }
    : null;

  const urlCandidate: PoolCandidate | null =
    connectionString && !isPlaceholderDatabaseUrl(connectionString)
      ? {
          label: 'DATABASE_URL',
          targetSummary: sanitizeDbUrlSummary(connectionString),
          config: {
            connectionString,
            connectionTimeoutMillis: 4500,
            idleTimeoutMillis: 30000,
            max: 10,
            ...(requireSsl ? { ssl: { rejectUnauthorized: false } } : {}),
          },
        }
      : null;

  // When running in Docker Compose (POSTGRES_HOST=postgres), prefer discrete POSTGRES_* first
  // because the postgres container initializes directly from POSTGRES_USER/POSTGRES_PASSWORD/POSTGRES_DB,
  // avoiding mismatched or unencoded special-character issues in DATABASE_URL. Still fall back to DATABASE_URL.
  if (discreteHost === 'postgres') {
    if (discreteCandidate) candidates.push(discreteCandidate);
    if (urlCandidate) candidates.push(urlCandidate);
  } else {
    if (urlCandidate) candidates.push(urlCandidate);
    if (discreteCandidate) candidates.push(discreteCandidate);
  }

  return candidates;
}

async function ensureSchemaDDL(pgPool: Pool): Promise<void> {
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      collaborative BOOLEAN NOT NULL DEFAULT FALSE,
      collaborators TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'مخطوط',
      category TEXT NOT NULL DEFAULT 'العقيدة والتوحيد',
      pages INTEGER NOT NULL DEFAULT 100,
      year TEXT NOT NULL DEFAULT '١٤٤٦ هـ',
      description TEXT NOT NULL DEFAULT '',
      download_url TEXT NOT NULL DEFAULT '',
      has_pdf BOOLEAN NOT NULL DEFAULT FALSE,
      is_paid BOOLEAN NOT NULL DEFAULT FALSE,
      price DOUBLE PRECISION,
      currency TEXT NOT NULL DEFAULT 'NGN',
      featured BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    ALTER TABLE books ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE books ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'NGN';
    ALTER TABLE books ALTER COLUMN download_url SET DEFAULT '';
    UPDATE books SET download_url = '' WHERE download_url = '#';
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'books'
          AND column_name = 'price'
          AND data_type IN ('text', 'character varying')
      ) THEN
        ALTER TABLE books
          ALTER COLUMN price DROP DEFAULT,
          ALTER COLUMN price DROP NOT NULL,
          ALTER COLUMN price TYPE DOUBLE PRECISION
          USING NULLIF(regexp_replace(price, '[^0-9.]', '', 'g'), '')::double precision;
      END IF;
    END $$;
    ALTER TABLE books ADD COLUMN IF NOT EXISTS price DOUBLE PRECISION;
    ALTER TABLE books ALTER COLUMN price DROP DEFAULT;
    ALTER TABLE books ALTER COLUMN price DROP NOT NULL;

    CREATE TABLE IF NOT EXISTS audio_courses (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      series TEXT NOT NULL DEFAULT 'سلسلة عامة',
      category TEXT NOT NULL DEFAULT 'العقيدة والتوحيد',
      level TEXT NOT NULL DEFAULT 'مبتدئ',
      level_id TEXT NOT NULL DEFAULT 'beginner',
      status TEXT NOT NULL DEFAULT 'درس مستمر',
      total_lessons INTEGER NOT NULL DEFAULT 0,
      expected_lessons INTEGER,
      duration TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      audio_url TEXT NOT NULL DEFAULT '',
      matn_title TEXT,
      matn_pdf_url TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    -- Migration: drop legacy archive/R2/Drive columns if present on older prod DBs
    ALTER TABLE audio_courses DROP COLUMN IF EXISTS archive_identifier;
    ALTER TABLE audio_courses DROP COLUMN IF EXISTS r2_prefix;
    ALTER TABLE audio_courses DROP COLUMN IF EXISTS drive_folder_id;
    ALTER TABLE audio_courses DROP COLUMN IF EXISTS drive_folder_url;
    ALTER TABLE audio_courses ADD COLUMN IF NOT EXISTS slug TEXT;
    UPDATE audio_courses SET slug = id WHERE slug IS NULL OR slug = '';
    CREATE UNIQUE INDEX IF NOT EXISTS uq_audio_courses_slug ON audio_courses(slug);

    CREATE TABLE IF NOT EXISTS audio_lessons (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES audio_courses(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      duration TEXT NOT NULL DEFAULT '',
      duration_seconds INTEGER,
      audio_url TEXT NOT NULL,
      audio_path TEXT UNIQUE,
      size_bytes BIGINT,
      source TEXT NOT NULL DEFAULT 'import',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    ALTER TABLE audio_lessons DROP COLUMN IF EXISTS archive_identifier;
    ALTER TABLE audio_lessons ADD COLUMN IF NOT EXISTS audio_path TEXT;
    ALTER TABLE audio_lessons ADD COLUMN IF NOT EXISTS duration_seconds INTEGER;
    ALTER TABLE audio_lessons ADD COLUMN IF NOT EXISTS size_bytes BIGINT;
    ALTER TABLE audio_lessons ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'import';
    ALTER TABLE audio_lessons ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();

    DROP INDEX IF EXISTS idx_audio_lessons_course_order;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_audio_lessons_audio_path
      ON audio_lessons(audio_path) WHERE audio_path IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_audio_lessons_course_pos
      ON audio_lessons(course_id, sort_order);

    CREATE TABLE IF NOT EXISTS poems (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      meter TEXT NOT NULL DEFAULT 'بحر الرجز',
      total_verses INTEGER NOT NULL DEFAULT 0,
      year TEXT NOT NULL DEFAULT '١٤٤٦ هـ',
      category TEXT NOT NULL DEFAULT 'الأدب والأخلاق',
      summary TEXT NOT NULL DEFAULT '',
      intro TEXT NOT NULL DEFAULT '',
      outro TEXT NOT NULL DEFAULT '',
      verses JSONB NOT NULL DEFAULT '[]'::jsonb,
      featured BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    ALTER TABLE poems ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE poems ADD COLUMN IF NOT EXISTS intro TEXT NOT NULL DEFAULT '';
    ALTER TABLE poems ADD COLUMN IF NOT EXISTS outro TEXT NOT NULL DEFAULT '';

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      length_type TEXT NOT NULL DEFAULT 'long',
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'خواطر ابن بيضاء',
      category TEXT NOT NULL DEFAULT 'الأدب والبلاغة واللغة',
      date TEXT NOT NULL DEFAULT '',
      views INTEGER NOT NULL DEFAULT 1,
      tags JSONB NOT NULL DEFAULT '[]'::jsonb,
      summary TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    ALTER TABLE articles ADD COLUMN IF NOT EXISTS length_type TEXT NOT NULL DEFAULT 'long';

    CREATE TABLE IF NOT EXISTS student_questions (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      student_name TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT,
      date TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'سؤال عام',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      expires_at BIGINT NOT NULL
    );
  `);
}

async function seedIfEmpty(pgPool: Pool, orm: DbInstance): Promise<void> {
  // Fast exit if catalog initialization has already been completed or intentionally preserved
  const { rows: seededFlagRows } = await pgPool.query(
    "SELECT value FROM site_settings WHERE key = 'catalogSeeded' LIMIT 1"
  );
  if (seededFlagRows.length > 0) {
    return;
  }

  const isProduction = process.env.NODE_ENV === 'production';
  let seed: any = null;
  if (!isProduction && fs.existsSync(SEED_DB_PATH)) {
    try {
      seed = JSON.parse(fs.readFileSync(SEED_DB_PATH, 'utf-8'));
    } catch (err) {
      console.error('[PostgreSQL] Failed parsing seed db.json:', err);
      seed = null;
    }
  }

  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    // Re-check inside transaction to avoid race conditions
    const { rows: txSeededRows } = await client.query(
      "SELECT value FROM site_settings WHERE key = 'catalogSeeded' LIMIT 1"
    );
    if (txSeededRows.length > 0) {
      await client.query('COMMIT');
      return;
    }

    // Detect if this database already existed (e.g. admin settings or catalog rows already exist,
    // or admin previously cleaned up demo catalog rows in production).
    const { rows: existingSettings } = await client.query(
      "SELECT key FROM site_settings WHERE key IN ('profile', 'adminAuth', 'categories', 'schedule')"
    );
    const { rows: countsRows } = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM books) AS books_cnt,
        (SELECT COUNT(*)::int FROM audio_courses) AS audios_cnt,
        (SELECT COUNT(*)::int FROM poems) AS poems_cnt,
        (SELECT COUNT(*)::int FROM articles) AS articles_cnt,
        (SELECT COUNT(*)::int FROM student_questions) AS questions_cnt
    `);
    const counts = countsRows[0] || {};
    const hasExistingCatalog =
      (counts.books_cnt || 0) > 0 ||
      (counts.audios_cnt || 0) > 0 ||
      (counts.poems_cnt || 0) > 0 ||
      (counts.articles_cnt || 0) > 0 ||
      (counts.questions_cnt || 0) > 0;
    const alreadyInitialized = existingSettings.length > 0 || hasExistingCatalog;

    // Ensure structural site_settings exist cleanly if missing (never overwriting existing settings)
    if (seed) {
      const settingsEntries: Array<[string, unknown]> = [
        ['profile', seed.profile || {}],
        ['categories', seed.categories || []],
        ['levels', seed.levels || []],
        ['schedule', seed.schedule || {}],
      ];
      if (seed.adminAuth) {
        settingsEntries.push(['adminAuth', seed.adminAuth]);
      }

      for (const [key, value] of settingsEntries) {
        await orm
          .insert(schema.siteSettings)
          .values({ key, value })
          .onConflictDoNothing({ target: schema.siteSettings.key });
      }
    }

    const shouldSeedCatalog =
      !alreadyInitialized &&
      !isProduction &&
      Boolean(seed) &&
      process.env.DISABLE_AUTO_SEED !== 'true';

    if (shouldSeedCatalog && seed) {
      if (Array.isArray(seed.books)) {
        for (let i = 0; i < seed.books.length; i++) {
          const b = seed.books[i];
          await orm
            .insert(schema.books)
            .values({
              id: b.id,
              sortOrder: i,
              title: b.title || '',
              subtitle: b.subtitle || '',
              collaborative: Boolean(b.collaborative),
              collaborators: b.collaborators || '',
              status: b.status || 'مخطوط',
              category: b.category || 'العقيدة والتوحيد',
              pages: Number(b.pages) || 0,
              year: b.year || '١٤٤٦ هـ',
              description: b.description || '',
              downloadUrl: !b.downloadUrl || b.downloadUrl === '#' ? '' : b.downloadUrl,
              hasPdf: Boolean(b.hasPdf && b.downloadUrl && b.downloadUrl !== '#'),
              isPaid: Boolean(b.isPaid),
              price:
                typeof b.price === 'number' && Number.isFinite(b.price) && b.price > 0
                  ? b.price
                  : null,
              currency: typeof b.currency === 'string' && b.currency.trim() ? b.currency.trim().toUpperCase() : 'NGN',
              featured: Boolean(b.featured),
            })
            .onConflictDoNothing({ target: schema.books.id });
        }
      }

      if (Array.isArray(seed.audios)) {
        for (let i = 0; i < seed.audios.length; i++) {
          const a = seed.audios[i];
          const lessons = Array.isArray(a.lessons) ? a.lessons : [];
          const insertedCourse = await orm
            .insert(schema.audioCourses)
            .values({
              id: a.id,
              sortOrder: i,
              title: a.title || '',
              series: a.series || 'سلسلة عامة',
              category: a.category || 'العقيدة والتوحيد',
              level: a.level || 'مبتدئ',
              levelId: a.levelId || 'beginner',
              status: a.status || 'درس مستمر',
              totalLessons: lessons.length,
              expectedLessons: a.expectedLessons ?? null,
              duration: a.duration || '',
              description: a.description || '',
              audioUrl: lessons[0]?.audioUrl || a.audioUrl || '',
              matnTitle: a.matnTitle ?? null,
              matnPdfUrl: a.matnPdfUrl ?? null,
            })
            .onConflictDoNothing({ target: schema.audioCourses.id })
            .returning({ id: schema.audioCourses.id });

          if (insertedCourse.length > 0 && lessons.length > 0) {
            for (let j = 0; j < lessons.length; j++) {
              const l = lessons[j];
              await orm
                .insert(schema.audioLessons)
                .values({
                  id: l.id,
                  courseId: a.id,
                  sortOrder: j,
                  title: l.title || `الدرس ${j + 1}`,
                  duration: l.duration || '',
                  audioUrl: l.audioUrl || '',
                })
                .onConflictDoNothing({ target: schema.audioLessons.id });
            }
          }
        }
      }

      if (Array.isArray(seed.poems)) {
        for (let i = 0; i < seed.poems.length; i++) {
          const p = seed.poems[i];
          await orm
            .insert(schema.poems)
            .values({
              id: p.id,
              sortOrder: i,
              title: p.title || '',
              meter: p.meter || 'بحر الرجز',
              totalVerses: Number(p.totalVerses) || (Array.isArray(p.verses) ? p.verses.length : 0),
              year: p.year || '١٤٤٦ هـ',
              category: p.category || 'الأدب والأخلاق',
              summary: p.summary || '',
              verses: Array.isArray(p.verses) ? p.verses : [],
              featured: Boolean(p.featured),
            })
            .onConflictDoNothing({ target: schema.poems.id });
        }
      }

      if (Array.isArray(seed.articles)) {
        for (let i = 0; i < seed.articles.length; i++) {
          const art = seed.articles[i];
          await orm
            .insert(schema.articles)
            .values({
              id: art.id,
              sortOrder: i,
              lengthType: art.lengthType === 'short' ? 'short' : 'long',
              title: art.title || '',
              type: art.type || 'خواطر ابن بيضاء',
              category: art.category || 'الأدب والبلاغة واللغة',
              date: art.date || '',
              views: Number(art.views) || 1,
              tags: Array.isArray(art.tags) ? art.tags : [],
              summary: art.summary || '',
              content: art.content || '',
            })
            .onConflictDoNothing({ target: schema.articles.id });
        }
      }

      if (Array.isArray(seed.questions)) {
        for (let i = 0; i < seed.questions.length; i++) {
          const q = seed.questions[i];
          await orm
            .insert(schema.studentQuestions)
            .values({
              id: q.id,
              sortOrder: i,
              studentName: q.studentName || 'طالب علم',
              question: q.question || '',
              answer: q.answer ?? null,
              date: q.date || '',
              category: q.category || 'سؤال عام',
            })
            .onConflictDoNothing({ target: schema.studentQuestions.id });
        }
      }
      console.log('[Storage] Initialized PostgreSQL catalog from seed data.');
    } else if (alreadyInitialized) {
      console.log('[Storage] Existing database detected — demo catalog auto-seeding skipped and cleanup/edits preserved.');
    } else {
      console.log('[Storage] Production database initialized empty (sample db.json disabled).');
    }

    // Persist marker so catalog auto-seeding can NEVER re-run on future deploys/restarts
    await orm
      .insert(schema.siteSettings)
      .values({
        key: 'catalogSeeded',
        value: {
          seeded: shouldSeedCatalog,
          preservedExisting: alreadyInitialized,
          initializedAt: new Date().toISOString(),
        },
      })
      .onConflictDoNothing({ target: schema.siteSettings.key });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function initDatabase(): Promise<{ engine: 'postgres' | 'json'; pgConfigured: boolean }> {
  const isProduction = process.env.NODE_ENV === 'production';
  const configured = hasPostgresConfig();

  if (!configured) {
    if (isProduction) {
      throw new Error(
        '[PostgreSQL] FATAL: NODE_ENV=production requires PostgreSQL (DATABASE_URL or POSTGRES_HOST / PGHOST). JSON fallback is disabled in production.'
      );
    }
    pgAvailable = false;
    console.log('[Storage] Development mode without PostgreSQL — using local JSON store (server/data/db.json).');
    return { engine: 'json', pgConfigured: false };
  }

  const candidates = buildPoolCandidates();
  if (candidates.length === 0) {
    if (isProduction) {
      throw new Error(
        '[PostgreSQL] FATAL: No valid PostgreSQL connection configuration found (DATABASE_URL appears to be a placeholder and POSTGRES_HOST is unset).'
      );
    }
    pgAvailable = false;
    return { engine: 'json', pgConfigured: false };
  }

  const maxAttempts = isProduction ? 6 : 1;
  let lastError: Error | null = null;
  let lastPgCode: string | undefined;
  let lastTarget = candidates[0].targetSummary;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    for (const candidate of candidates) {
      lastTarget = candidate.targetSummary;
      try {
        pool = new Pool(candidate.config);
        await pool.query('SELECT 1');
        await ensureSchemaDDL(pool);
        db = drizzle(pool, { schema });
        await seedIfEmpty(pool, db);
        pgAvailable = true;
        console.log(
          `[Storage] Connected to PostgreSQL via ${candidate.label} (${candidate.targetSummary}) and verified schema + catalog seed.`
        );
        return { engine: 'postgres', pgConfigured: true };
      } catch (err) {
        lastError = err as Error;
        lastPgCode = (err as { code?: string })?.code;
        if (pool) {
          await pool.end().catch(() => {});
          pool = null;
        }
        db = null;
        pgAvailable = false;
        if (candidates.length > 1) {
          console.warn(
            `[PostgreSQL] Candidate ${candidate.label} (${candidate.targetSummary}) failed (${lastError.message}). Trying next candidate...`
          );
        }
      }
    }

    if (isProduction && attempt < maxAttempts) {
      console.warn(
        `[PostgreSQL] Connection attempt ${attempt}/${maxAttempts} failed (${lastError?.message || 'unknown'}). Retrying in 2s...`
      );
      await sleep(2000);
    }
  }

  if (isProduction) {
    if (lastPgCode === '28P01') {
      console.error(
        `[PostgreSQL] HINT (28P01): Authentication failed for ${lastTarget}. If the persistent volume "ibn_baydoah_pgdata" already existed from an earlier deploy with a different password, PostgreSQL ignores POSTGRES_PASSWORD updates on restart. Either match the original password or reset the password inside the postgres container (via local trust socket): ALTER USER "<user>" WITH PASSWORD '<current_POSTGRES_PASSWORD>';`
      );
    }
    throw new Error(
      `[PostgreSQL] FATAL: Could not connect to PostgreSQL in production (${lastError?.message || 'unknown error'}). JSON fallback is disabled.`
    );
  }

  console.warn(
    '[Storage] Development PostgreSQL unavailable, falling back to local JSON store:',
    lastError?.message
  );
  return { engine: 'json', pgConfigured: true };
}

export function getPg(): { db: DbInstance; pool: Pool } | null {
  if (pgAvailable && db && pool) {
    return { db, pool };
  }
  return null;
}

export function isPostgresActive(): boolean {
  return pgAvailable && db !== null;
}
