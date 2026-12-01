import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleMessage } from '../../src/demo/handleMessage';
import { createTask, getOrCreateUser, getTask, resetStoreForTests, updateUser } from '../../src/demo/store';
import type { Task } from '../../src/demo/types';

let tempDir: string;
const U = 'route-user';

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cue-route-test-'));
  process.env.CUE_DB_PATH = path.join(tempDir, 'cue.db');
  process.env.CUE_SEED_PATH = path.join(tempDir, 'no-seed.json');
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  resetStoreForTests();
  getOrCreateUser(U);
  updateUser(U, { consent_given: true });
});

afterEach(() => {
  resetStoreForTests();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function seed(title: string): Task {
  return createTask({
    user_id: U,
    title,
    note: title,
    language: 'en-IN',
    due_at: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
    importance: 'important',
    status: 'pending',
    type: 'personal',
    snoozed_until: null,
    last_reminded_at: null,
  });
}

const say = (text: string) => handleMessage({ userId: U, channel: 'web', text });
const cardTypes = (out: Awaited<ReturnType<typeof say>>) => out.cards.map((c) => c.cardType);

describe('Message routing never hijacks a new task', () => {
  it('"Complete X by tomorrow" creates a task instead of marking another task done', async () => {
    const dbms = seed('DBMS assignment');
    const lab = seed('Physics lab record');
    const out = await say('Complete the physics lab record by tomorrow');
    expect(getTask(dbms.id)!.status).toBe('pending');
    expect(getTask(lab.id)!.status).toBe('pending');
    expect(cardTypes(out)).toContain('task_confirmation');
  });

  it('"done <unknown task>" does not mark a random task done', async () => {
    const lab = seed('Physics lab record');
    await say('done maths homework');
    expect(getTask(lab.id)!.status).toBe('pending');
  });

  it('"done <task name>" marks exactly that task done', async () => {
    const dbms = seed('DBMS assignment');
    const lab = seed('Physics lab record');
    await say('done physics lab record');
    expect(getTask(lab.id)!.status).toBe('done');
    expect(getTask(dbms.id)!.status).toBe('pending');
  });

  it('bare "done" with several pending tasks asks which one', async () => {
    const a = seed('DBMS assignment');
    const b = seed('Physics lab record');
    const out = await say('done');
    expect(out.replyText.toLowerCase()).toMatch(/which task|kaunsa task/);
    expect(getTask(a.id)!.status).toBe('pending');
    expect(getTask(b.id)!.status).toBe('pending');
  });

  it.each([
    'kal research paper submit karna hai',
    'is hafte DBMS viva ki tayari karni hai',
    'library book overdue hai, kal return karna hai',
    'Kal tak hostel room find karna hai',
  ])('task sentence "%s" produces a confirmation card, not a search/board answer', async (text) => {
    const out = await say(text);
    expect(cardTypes(out).some((t) => t === 'task_confirmation' || t === 'batch_confirmation')).toBe(true);
  });

  it('real questions are still answered from the board', async () => {
    seed('DBMS assignment');
    const out = await say('Is hafte kya baaki hai?');
    expect(out.cards.some((c) => c.cardType === 'task_confirmation')).toBe(false);
    expect(out.replyText.length).toBeGreaterThan(0);
  });

  it('a full new task said instead of answering "kab tak?" is not swallowed as the answer', async () => {
    const first = await say('mummy ko call karna hai');
    expect(cardTypes(first)).toContain('clarifying_question');
    const out = await say('kal 5 baje physics assignment submit karna hai');
    const card = out.cards.find((c) => c.cardType === 'task_confirmation');
    expect(JSON.stringify(card ?? out).toLowerCase()).toContain('physics');
  });
});
