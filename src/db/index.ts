import { createRequire } from 'module';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, existsSync, mkdirSync } from 'fs';
import type { Company, Job, JobStatus } from '../types.js';

const require = createRequire(import.meta.url);
// better-sqlite3 is CJS; cast via the module's Database constructor type
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BetterSqlite3 = require('better-sqlite3') as (path: string, opts?: import('better-sqlite3').Options) => import('better-sqlite3').Database;

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = resolve(process.cwd(), 'career.db');

const db = BetterSqlite3(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS companies (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL UNIQUE,
    greenhouse_id TEXT,
    lever_id    TEXT,
    ashby_id    TEXT,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id          INTEGER REFERENCES companies(id),
    company_name        TEXT    NOT NULL,
    title               TEXT    NOT NULL,
    url                 TEXT    NOT NULL UNIQUE,
    description         TEXT,
    score               INTEGER,
    analysis            TEXT,
    status              TEXT    NOT NULL DEFAULT 'new',
    tailored_resume_path TEXT,
    notes               TEXT,
    discovered_at       TEXT    NOT NULL DEFAULT (datetime('now')),
    analyzed_at         TEXT,
    applied_at          TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
  CREATE INDEX IF NOT EXISTS idx_jobs_score  ON jobs(score DESC);
`);

// ── Company helpers ─────────────────────────────────────────────────────────

export function upsertCompany(
  name: string,
  ids: { greenhouse?: string; lever?: string; ashby?: string }
): Company {
  const existing = db.prepare('SELECT * FROM companies WHERE name = ?').get(name) as Company | undefined;
  if (existing) {
    db.prepare(`
      UPDATE companies SET greenhouse_id=?, lever_id=?, ashby_id=? WHERE id=?
    `).run(ids.greenhouse ?? existing.greenhouse_id, ids.lever ?? existing.lever_id, ids.ashby ?? existing.ashby_id, existing.id);
    return db.prepare('SELECT * FROM companies WHERE id = ?').get(existing.id) as Company;
  }
  const result = db.prepare(`
    INSERT INTO companies (name, greenhouse_id, lever_id, ashby_id) VALUES (?,?,?,?)
  `).run(name, ids.greenhouse ?? null, ids.lever ?? null, ids.ashby ?? null);
  return db.prepare('SELECT * FROM companies WHERE id = ?').get(result.lastInsertRowid) as Company;
}

export function getAllCompanies(): Company[] {
  return db.prepare('SELECT * FROM companies ORDER BY name').all() as Company[];
}

export function deleteCompany(id: number): void {
  db.prepare('DELETE FROM companies WHERE id = ?').run(id);
}

// ── Job helpers ──────────────────────────────────────────────────────────────

export function insertJob(job: {
  company_id?: number;
  company_name: string;
  title: string;
  url: string;
  description?: string;
}): Job | null {
  try {
    const result = db.prepare(`
      INSERT INTO jobs (company_id, company_name, title, url, description)
      VALUES (?, ?, ?, ?, ?)
    `).run(job.company_id ?? null, job.company_name, job.title, job.url, job.description ?? null);
    return db.prepare('SELECT * FROM jobs WHERE id = ?').get(result.lastInsertRowid) as Job;
  } catch {
    return null; // duplicate URL
  }
}

export function getJob(id: number): Job | undefined {
  return db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as Job | undefined;
}

export function getJobByUrl(url: string): Job | undefined {
  return db.prepare('SELECT * FROM jobs WHERE url = ?').get(url) as Job | undefined;
}

export function getJobs(filter?: { status?: string; minScore?: number }): Job[] {
  let sql = 'SELECT * FROM jobs WHERE 1=1';
  const params: (string | number)[] = [];

  if (filter?.status && filter.status !== 'all') {
    sql += ' AND status = ?';
    params.push(filter.status);
  }
  if (filter?.minScore !== undefined) {
    sql += ' AND score >= ?';
    params.push(filter.minScore);
  }
  sql += ' ORDER BY score DESC NULLS LAST, discovered_at DESC';
  return db.prepare(sql).all(...params) as Job[];
}

export function updateJobAnalysis(
  id: number,
  score: number,
  analysis: string
): void {
  db.prepare(`
    UPDATE jobs SET score=?, analysis=?, status='analyzed', analyzed_at=datetime('now') WHERE id=?
  `).run(score, analysis, id);
}

export function updateJobStatus(id: number, status: JobStatus): void {
  let sql = 'UPDATE jobs SET status=? WHERE id=?';
  if (status === 'applied') {
    sql = "UPDATE jobs SET status=?, applied_at=datetime('now') WHERE id=?";
  }
  db.prepare(sql).run(status, id);
}

export function updateJobTailoredResume(id: number, path: string): void {
  db.prepare('UPDATE jobs SET tailored_resume_path=? WHERE id=?').run(path, id);
}

export function updateJobDescription(id: number, description: string): void {
  db.prepare('UPDATE jobs SET description=? WHERE id=?').run(description, id);
}

export function updateJobNotes(id: number, notes: string): void {
  db.prepare('UPDATE jobs SET notes=? WHERE id=?').run(notes, id);
}

export function getStats(): { total: number; byStatus: Record<string, number>; avgScore: number } {
  const total = (db.prepare('SELECT COUNT(*) as n FROM jobs').get() as { n: number }).n;
  const byStatus = db.prepare(
    'SELECT status, COUNT(*) as n FROM jobs GROUP BY status'
  ).all() as { status: string; n: number }[];
  const avgRow = db.prepare(
    'SELECT AVG(score) as avg FROM jobs WHERE score IS NOT NULL'
  ).get() as { avg: number | null };

  return {
    total,
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
    avgScore: Math.round(avgRow.avg ?? 0),
  };
}

// ── Seed companies from companies.json ──────────────────────────────────────

export function seedCompaniesFromFile(jsonPath: string): number {
  if (!existsSync(jsonPath)) return 0;
  type Entry = { name: string; greenhouse?: string; lever?: string; ashby?: string };
  const entries: Entry[] = JSON.parse(readFileSync(jsonPath, 'utf8'));
  let count = 0;
  for (const e of entries) {
    const existing = db.prepare('SELECT id FROM companies WHERE name = ?').get(e.name);
    if (!existing) {
      upsertCompany(e.name, { greenhouse: e.greenhouse ?? undefined, lever: e.lever ?? undefined, ashby: e.ashby ?? undefined });
      count++;
    }
  }
  return count;
}
