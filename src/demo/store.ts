import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AgentJob,
  Channel,
  Importance,
  PendingSession,
  ReminderLog,
  SimulatedWhatsAppMessage,
  Task,
  TaskStatus,
  TaskType,
  User,
} from './types';

const DEFAULT_DB_PATH = './data/cue.db';
const DEFAULT_SEED_PATH = './data/seed.json';

interface SeedFile {
  users?: Array<Partial<User> & { id: string }>;
  tasks?: Array<
    Partial<Task> & {
      id: string;
      user_id: string;
      title: string;
      due_at_offset_hours?: number;
    }
  >;
}

function resolveDbPath(): string {
  return process.env.CUE_DB_PATH || DEFAULT_DB_PATH;
}

let cachedDb: DatabaseSync | null = null;
let cachedDbPath: string | null = null;

export function resetStoreForTests(): void {
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore close errors
    }
  }
  cachedDb = null;
  cachedDbPath = null;
}

export function getDb(): DatabaseSync {
  const dbPath = resolveDbPath();
  if (cachedDb && cachedDbPath === dbPath) {
    return cachedDb;
  }
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore
    }
  }

  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath === ':memory:' ? ':memory:' : path.resolve(dbPath));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      name TEXT NOT NULL,
      language TEXT NOT NULL,
      primary_channel TEXT NOT NULL,
      fallback_channel TEXT NOT NULL,
      whatsapp_opt_in INTEGER NOT NULL DEFAULT 0,
      last_whatsapp_inbound_at TEXT,
      quiet_hours_json TEXT NOT NULL,
      consent_given INTEGER NOT NULL DEFAULT 0,
      consent_given_at TEXT
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      note TEXT NOT NULL,
      language TEXT NOT NULL,
      due_at TEXT,
      importance TEXT NOT NULL,
      status TEXT NOT NULL,
      type TEXT NOT NULL,
      created_at TEXT NOT NULL,
      snoozed_until TEXT,
      last_reminded_at TEXT,
      reminder_count INTEGER NOT NULL DEFAULT 0,
      awaiting_keep_confirm INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS reminder_logs (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      channel TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      acknowledged_at TEXT,
      action TEXT,
      escalation_step INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_jobs (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      target_folder TEXT NOT NULL,
      approved_by TEXT NOT NULL,
      approved_at TEXT NOT NULL,
      status TEXT NOT NULL,
      result_summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversation_sessions (
      user_id TEXT PRIMARY KEY,
      mode TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whatsapp_sim_messages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      direction TEXT NOT NULL,
      message_type TEXT NOT NULL,
      text TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON tasks(user_id, status, due_at);
    CREATE INDEX IF NOT EXISTS idx_tasks_status_due ON tasks(status, due_at, snoozed_until);
    CREATE INDEX IF NOT EXISTS idx_wa_sim_user_created ON whatsapp_sim_messages(user_id, created_at);
  `);

  cachedDb = db;
  cachedDbPath = dbPath;

  seedIfEmpty(db);
  return db;
}

function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (row.count > 0) return;

  const seedPath = path.resolve(process.env.CUE_SEED_PATH || DEFAULT_SEED_PATH);
  if (!fs.existsSync(seedPath)) {
    upsertUserRow(db, defaultUser('demo-student'));
    return;
  }

  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf8')) as SeedFile;
  for (const u of raw.users ?? []) {
    upsertUserRow(db, {
      id: u.id,
      phone: u.phone ?? '+919876543210',
      timezone: u.timezone ?? 'Asia/Kolkata',
      plan_tier: u.plan_tier ?? 'free',
      name: u.name ?? 'Student',
      language: u.language ?? 'hi-IN',
      primary_channel: (u.primary_channel as Channel) ?? 'web',
      fallback_channel: (u.fallback_channel as Channel) ?? 'whatsapp_text',
      whatsapp_opt_in: Boolean(u.whatsapp_opt_in),
      last_whatsapp_inbound_at: u.last_whatsapp_inbound_at ?? null,
      quiet_hours: u.quiet_hours ?? { enabled: true, start: '23:00', end: '07:00' },
      consent_given: Boolean(u.consent_given),
      consent_given_at: u.consent_given_at ?? null,
    });
  }

  const nowMs = Date.now();
  for (const t of raw.tasks ?? []) {
    const dueAt =
      t.due_at !== undefined
        ? t.due_at
        : typeof t.due_at_offset_hours === 'number'
          ? new Date(nowMs + t.due_at_offset_hours * 3600 * 1000).toISOString()
          : null;

    insertTaskRow(db, {
      id: t.id,
      user_id: t.user_id,
      title: t.title,
      note: t.note ?? t.title,
      language: t.language ?? 'en-IN',
      due_at: dueAt,
      importance: (t.importance as Importance) ?? 'normal',
      status: (t.status as TaskStatus) ?? 'pending',
      type: (t.type as TaskType) ?? 'personal',
      created_at: t.created_at ?? new Date(nowMs - 3600 * 1000).toISOString(),
      snoozed_until: t.snoozed_until ?? null,
      last_reminded_at: t.last_reminded_at ?? null,
      reminder_count: t.reminder_count ?? 0,
      awaiting_keep_confirm: Boolean(t.awaiting_keep_confirm),
    });
  }
}

export function defaultUser(id = 'demo-student'): User {
  return {
    id,
    phone: '+919876543210',
    timezone: 'Asia/Kolkata',
    plan_tier: 'free',
    name: 'Aarav',
    language: 'hi-IN',
    primary_channel: 'web',
    fallback_channel: 'whatsapp_text',
    whatsapp_opt_in: false,
    last_whatsapp_inbound_at: null,
    quiet_hours: { enabled: true, start: '23:00', end: '07:00' },
    consent_given: false,
    consent_given_at: null,
  };
}

function rowToUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    phone: String(row.phone),
    timezone: 'Asia/Kolkata',
    plan_tier: 'free',
    name: String(row.name),
    language: String(row.language),
    primary_channel: row.primary_channel as Channel,
    fallback_channel: row.fallback_channel as Channel,
    whatsapp_opt_in: Boolean(row.whatsapp_opt_in),
    last_whatsapp_inbound_at: row.last_whatsapp_inbound_at ? String(row.last_whatsapp_inbound_at) : null,
    quiet_hours: JSON.parse(String(row.quiet_hours_json)),
    consent_given: Boolean(row.consent_given),
    consent_given_at: row.consent_given_at ? String(row.consent_given_at) : null,
  };
}

function upsertUserRow(db: DatabaseSync, user: User): void {
  db.prepare(
    `INSERT INTO users (
      id, phone, name, language, primary_channel, fallback_channel,
      whatsapp_opt_in, last_whatsapp_inbound_at, quiet_hours_json, consent_given, consent_given_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      phone = excluded.phone,
      name = excluded.name,
      language = excluded.language,
      primary_channel = excluded.primary_channel,
      fallback_channel = excluded.fallback_channel,
      whatsapp_opt_in = excluded.whatsapp_opt_in,
      last_whatsapp_inbound_at = excluded.last_whatsapp_inbound_at,
      quiet_hours_json = excluded.quiet_hours_json,
      consent_given = excluded.consent_given,
      consent_given_at = excluded.consent_given_at`
  ).run(
    user.id,
    user.phone,
    user.name,
    user.language,
    user.primary_channel,
    user.fallback_channel,
    user.whatsapp_opt_in ? 1 : 0,
    user.last_whatsapp_inbound_at,
    JSON.stringify(user.quiet_hours),
    user.consent_given ? 1 : 0,
    user.consent_given_at
  );
}

function rowToTask(row: Record<string, unknown>): Task {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    title: String(row.title),
    note: String(row.note),
    language: String(row.language),
    due_at: row.due_at ? String(row.due_at) : null,
    importance: row.importance as Importance,
    status: row.status as TaskStatus,
    type: row.type as TaskType,
    created_at: String(row.created_at),
    snoozed_until: row.snoozed_until ? String(row.snoozed_until) : null,
    last_reminded_at: row.last_reminded_at ? String(row.last_reminded_at) : null,
    reminder_count: Number(row.reminder_count ?? 0),
    awaiting_keep_confirm: Boolean(row.awaiting_keep_confirm),
  };
}

function insertTaskRow(db: DatabaseSync, task: Task): void {
  db.prepare(
    `INSERT INTO tasks (
      id, user_id, title, note, language, due_at, importance, status, type,
      created_at, snoozed_until, last_reminded_at, reminder_count, awaiting_keep_confirm
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    task.id,
    task.user_id,
    task.title,
    task.note,
    task.language,
    task.due_at,
    task.importance,
    task.status,
    task.type,
    task.created_at,
    task.snoozed_until,
    task.last_reminded_at,
    task.reminder_count,
    task.awaiting_keep_confirm ? 1 : 0
  );
}

export function getOrCreateUser(userId: string): User {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  if (row) return rowToUser(row);
  const created = defaultUser(userId);
  upsertUserRow(db, created);
  return created;
}

export function findUserByPhone(phone: string): User | null {
  const db = getDb();
  const normalized = phone.startsWith('+') ? phone : `+${phone}`;
  const row = db.prepare('SELECT * FROM users WHERE phone = ? OR phone = ?').get(phone, normalized) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToUser(row) : null;
}

export function listUsers(): User[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM users').all() as Array<Record<string, unknown>>;
  return rows.map(rowToUser);
}

export function updateUser(userId: string, patch: Partial<User>): User {
  const db = getDb();
  const current = getOrCreateUser(userId);
  const updated: User = {
    ...current,
    ...patch,
    id: userId,
    quiet_hours: patch.quiet_hours ? { ...current.quiet_hours, ...patch.quiet_hours } : current.quiet_hours,
  };
  upsertUserRow(db, updated);
  return updated;
}

export function createTask(input: Omit<Task, 'id' | 'created_at' | 'reminder_count'> & { id?: string; created_at?: string; reminder_count?: number }): Task {
  const db = getDb();
  const task: Task = {
    ...input,
    id: input.id ?? `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    created_at: input.created_at ?? new Date().toISOString(),
    reminder_count: input.reminder_count ?? 0,
    snoozed_until: input.snoozed_until ?? null,
    last_reminded_at: input.last_reminded_at ?? null,
    awaiting_keep_confirm: Boolean(input.awaiting_keep_confirm),
  };
  insertTaskRow(db, task);
  return task;
}

export function getTask(taskId: string): Task | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as Record<string, unknown> | undefined;
  return row ? rowToTask(row) : null;
}

export function listTasks(userId: string): Task[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY COALESCE(due_at, created_at) ASC')
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map(rowToTask);
}

export function listAllPendingTasks(): Task[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM tasks WHERE status IN ('pending', 'snoozed', 'waiting_for_agent')")
    .all() as Array<Record<string, unknown>>;
  return rows.map(rowToTask);
}

export function updateTask(taskId: string, patch: Partial<Task>): Task | null {
  const db = getDb();
  const existing = getTask(taskId);
  if (!existing) return null;
  const next: Task = { ...existing, ...patch, id: taskId };
  db.prepare(
    `UPDATE tasks SET
      title = ?, note = ?, language = ?, due_at = ?, importance = ?,
      status = ?, type = ?, snoozed_until = ?, last_reminded_at = ?,
      reminder_count = ?, awaiting_keep_confirm = ?
    WHERE id = ?`
  ).run(
    next.title,
    next.note,
    next.language,
    next.due_at,
    next.importance,
    next.status,
    next.type,
    next.snoozed_until,
    next.last_reminded_at,
    next.reminder_count,
    next.awaiting_keep_confirm ? 1 : 0,
    taskId
  );
  return next;
}

export function addReminderLog(entry: Omit<ReminderLog, 'id'> & { id?: string }): ReminderLog {
  const db = getDb();
  const log: ReminderLog = {
    ...entry,
    id: entry.id ?? `rem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };
  db.prepare(
    `INSERT INTO reminder_logs (
      id, task_id, user_id, channel, sent_at, acknowledged_at, action, escalation_step, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    log.id,
    log.task_id,
    log.user_id,
    log.channel,
    log.sent_at,
    log.acknowledged_at,
    log.action,
    log.escalation_step,
    log.status
  );
  return log;
}

export function listReminderLogs(userId: string, limit = 50): ReminderLog[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM reminder_logs WHERE user_id = ? ORDER BY sent_at DESC LIMIT ?')
    .all(userId, limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    task_id: String(r.task_id),
    user_id: String(r.user_id),
    channel: String(r.channel),
    sent_at: String(r.sent_at),
    acknowledged_at: r.acknowledged_at ? String(r.acknowledged_at) : null,
    action: r.action ? String(r.action) : null,
    escalation_step: Number(r.escalation_step ?? 0),
    status: r.status as ReminderLog['status'],
  }));
}

export function acknowledgeTaskReminders(taskId: string, action: string): void {
  const db = getDb();
  db.prepare(
    `UPDATE reminder_logs SET acknowledged_at = ?, action = ?, status = 'acknowledged'
     WHERE task_id = ? AND acknowledged_at IS NULL`
  ).run(new Date().toISOString(), action, taskId);
}

export function createAgentJob(entry: Omit<AgentJob, 'id' | 'created_at'> & { id?: string }): AgentJob {
  const db = getDb();
  const job: AgentJob = {
    ...entry,
    id: entry.id ?? `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    created_at: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO agent_jobs (
      id, task_id, agent_id, target_folder, approved_by, approved_at, status, result_summary, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    job.id,
    job.task_id,
    job.agent_id,
    job.target_folder,
    job.approved_by,
    job.approved_at,
    job.status,
    job.result_summary,
    job.created_at
  );
  return job;
}

export function updateAgentJob(jobId: string, patch: Partial<AgentJob>): AgentJob | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM agent_jobs WHERE id = ?').get(jobId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const current: AgentJob = {
    id: String(row.id),
    task_id: String(row.task_id),
    agent_id: String(row.agent_id),
    target_folder: String(row.target_folder),
    approved_by: String(row.approved_by),
    approved_at: String(row.approved_at),
    status: row.status as AgentJob['status'],
    result_summary: String(row.result_summary),
    created_at: String(row.created_at),
  };
  const next = { ...current, ...patch };
  db.prepare('UPDATE agent_jobs SET status = ?, result_summary = ? WHERE id = ?').run(
    next.status,
    next.result_summary,
    jobId
  );
  return next;
}

export function listAgentJobsForUser(userId: string): AgentJob[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT j.* FROM agent_jobs j
       JOIN tasks t ON t.id = j.task_id
       WHERE t.user_id = ?
       ORDER BY j.created_at DESC`
    )
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: String(row.id),
    task_id: String(row.task_id),
    agent_id: String(row.agent_id),
    target_folder: String(row.target_folder),
    approved_by: String(row.approved_by),
    approved_at: String(row.approved_at),
    status: row.status as AgentJob['status'],
    result_summary: String(row.result_summary),
    created_at: String(row.created_at),
  }));
}

export function getSession(userId: string): PendingSession {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM conversation_sessions WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) {
    return { user_id: userId, mode: 'idle', updated_at: new Date().toISOString() };
  }
  const parsed = JSON.parse(String(row.payload_json)) as Partial<PendingSession>;
  return {
    user_id: userId,
    mode: (row.mode as PendingSession['mode']) ?? 'idle',
    draft: parsed.draft,
    pending_task_id: parsed.pending_task_id,
    pending_card: parsed.pending_card,
    followup_asked: parsed.followup_asked,
    updated_at: String(row.updated_at),
  };
}

export function saveSession(session: PendingSession): void {
  const db = getDb();
  const updatedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO conversation_sessions (user_id, mode, payload_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       mode = excluded.mode,
       payload_json = excluded.payload_json,
       updated_at = excluded.updated_at`
  ).run(
    session.user_id,
    session.mode,
    JSON.stringify({
      draft: session.draft,
      pending_task_id: session.pending_task_id,
      pending_card: session.pending_card,
      followup_asked: session.followup_asked,
    }),
    updatedAt
  );
}

export function clearSession(userId: string): void {
  saveSession({ user_id: userId, mode: 'idle', updated_at: new Date().toISOString() });
}

export function addSimWhatsAppMessage(
  entry: Omit<SimulatedWhatsAppMessage, 'id' | 'created_at'>
): SimulatedWhatsAppMessage {
  const db = getDb();
  const msg: SimulatedWhatsAppMessage = {
    ...entry,
    id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    created_at: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO whatsapp_sim_messages (id, user_id, direction, message_type, text, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(msg.id, msg.user_id, msg.direction, msg.message_type, msg.text, msg.status, msg.created_at);
  return msg;
}

export function listSimWhatsAppMessages(userId: string, limit = 40): SimulatedWhatsAppMessage[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM (
         SELECT * FROM whatsapp_sim_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?
       ) ORDER BY created_at ASC`
    )
    .all(userId, limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    direction: r.direction as 'inbound' | 'outbound',
    message_type: r.message_type as 'text' | 'voice_note',
    text: String(r.text),
    status: r.status as SimulatedWhatsAppMessage['status'],
    created_at: String(r.created_at),
  }));
}

export function deleteUserData(userId: string): void {
  const db = getDb();
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM reminder_logs WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM agent_jobs WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM tasks WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM conversation_sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM whatsapp_sim_messages WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
