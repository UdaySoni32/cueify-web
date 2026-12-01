import { formatDueHuman } from './language';
import type { Task } from './types';

export interface BoardViews {
  pending: Task[];
  dueThisWeek: Task[];
  done: Task[];
  waitingForAgent: Task[];
  overdue: Task[];
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function istDayBounds(now: Date): { startOfTodayMs: number; endOfTodayMs: number; endOfWeekMs: number; startOfWeekMs: number } {
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const d = istNow.getUTCDate();
  const dayOfWeek = istNow.getUTCDay(); // 0=Sun..6=Sat

  const startOfTodayMs = Date.UTC(y, m, d, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endOfTodayMs = startOfTodayMs + 24 * 3600 * 1000 - 1;
  const startOfWeekMs = startOfTodayMs - ((dayOfWeek + 6) % 7) * 24 * 3600 * 1000; // Monday
  const endOfWeekMs = startOfTodayMs + 7 * 24 * 3600 * 1000 - 1;

  return { startOfTodayMs, endOfTodayMs, endOfWeekMs, startOfWeekMs };
}

export function getBoardViews(tasks: Task[], now: Date = new Date()): BoardViews {
  const { endOfWeekMs } = istDayBounds(now);
  const nowMs = now.getTime();

  const pending = tasks.filter((t) => t.status === 'pending' || t.status === 'snoozed' || t.status === 'waiting_for_agent');
  const waitingForAgent = tasks.filter((t) => t.status === 'waiting_for_agent');
  const done = tasks.filter((t) => t.status === 'done');
  const dueThisWeek = pending.filter((t) => {
    if (!t.due_at) return false;
    const dueMs = Date.parse(t.due_at);
    return !Number.isNaN(dueMs) && dueMs <= endOfWeekMs;
  });
  const overdue = pending.filter((t) => {
    if (!t.due_at) return false;
    const dueMs = Date.parse(t.due_at);
    return !Number.isNaN(dueMs) && dueMs < nowMs;
  });

  return { pending, dueThisWeek, done, waitingForAgent, overdue };
}

export interface BoardAnswer {
  kind: 'due_today' | 'due_this_week' | 'overdue' | 'finished_this_week' | 'weekly_summary' | 'search';
  replyText: string;
  spokenLine: string;
  matchedTasks: Task[];
}

export function isWeeklySummaryQuery(text: string): boolean {
  const lower = text.toLowerCase();
  return /\b(weekly\s*summary|week\s*summary|hafte\s*ka\s*summary|hafta\s*summary|summary\s*batao|mera\s*summary)\b/.test(lower);
}

/** Question form: "?", or a question/command word. Task sentences ("...karna hai") are not questions. */
function isQuestionForm(lower: string): boolean {
  return /\?|\b(kya|kaun|kaunse|kitne|what|which|show|list|tell me|how many|batao|bata do|dikhao|summary)\b/.test(lower);
}

export function isBoardQuestion(text: string): boolean {
  const lower = text.toLowerCase();
  if (isWeeklySummaryQuery(lower)) return true;
  // Unambiguous question phrases
  if (/\b(kya baaki hai|kya baki hai|what is left|what's left|what is due|kya complete|what did i finish)\b/.test(lower)) {
    return true;
  }
  // Ambiguous keywords ("is hafte", "overdue", "aaj kya"...) only count when phrased as a question
  return (
    /\b(due today|due this week|aaj kya|is hafte|overdue|pending tasks|finished this week)\b/.test(lower) &&
    isQuestionForm(lower)
  );
}

export function extractSearchQuery(text: string): string | null {
  const lower = text.trim();
  const patterns = [
    /what did i say about\s+(.+?)[\?\.]*$/i,
    /^(?:please\s+)?search\s+(?:for\s+)?(.+?)[\?\.]*$/i,
    /^(?:please\s+)?find\s+(?:my\s+)?(?:tasks?\s+(?:about|for)\s+)?(.+?)[\?\.]*$/i,
    /(.+?)\s+ke baare mein\s+(?:kya|bola|likha)/i,
    /kya bola\s+(.+?)[\?\.]*$/i,
  ];
  for (const p of patterns) {
    const m = lower.match(p);
    if (m?.[1]) {
      return m[1].replace(/^(the|a|an|my|mere|meri)\s+/i, '').trim();
    }
  }
  return null;
}

export function searchTasks(query: string, tasks: Task[], language: string): BoardAnswer {
  const tokens = query
    .toLowerCase()
    .split(/[\s,?.!]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  // Cross-script bilingual synonym map for common student terms
  const synonyms: Record<string, string[]> = {
    physics: ['bhautik', 'फिजिक्स', 'ఫిజిక్స్'],
    lab: ['prayogshala', 'लैब', 'ల్యాబ్'],
    assignment: ['असाइनमेंट', 'అసైన్మెంట్'],
    dbms: ['डीबीएमएस', 'database'],
    exam: ['pariksha', 'परीक्षा', 'పరీక్ష'],
    notes: ['नोट्स', 'నోట్స్'],
    mess: ['मेस'],
  };

  const expandedTokens = new Set<string>(tokens);
  for (const t of tokens) {
    for (const [k, vals] of Object.entries(synonyms)) {
      if (t === k || vals.includes(t)) {
        expandedTokens.add(k);
        for (const v of vals) expandedTokens.add(v);
      }
    }
  }

  const matchedTasks = tasks.filter((task) => {
    const haystack = `${task.title} ${task.note}`.toLowerCase();
    for (const tok of expandedTokens) {
      if (haystack.includes(tok)) return true;
    }
    return false;
  });

  if (matchedTasks.length === 0) {
    const msg =
      language === 'hi-IN' || language === 'hinglish'
        ? `"${query}" ke baare mein aapke tasks mein kuch nahi mila.`
        : `I could not find anything about "${query}" in your saved tasks.`;
    return { kind: 'search', replyText: msg, spokenLine: msg, matchedTasks: [] };
  }

  const top = matchedTasks[0];
  const dueStr = formatDueHuman(top.due_at, language);
  const msg =
    language === 'hi-IN' || language === 'hinglish'
      ? `Aapne "${top.title}" likha tha (${dueStr}): ${top.note}`
      : `You saved "${top.title}" (${dueStr}): ${top.note}`;
  return { kind: 'search', replyText: msg, spokenLine: msg, matchedTasks };
}

export function buildWeeklySummaryData(tasks: Task[], language: string, now: Date = new Date()): {
  doneCount: number;
  pendingCount: number;
  overdueCount: number;
  nextTasks: Task[];
  spokenLine: string;
  replyText: string;
} {
  const views = getBoardViews(tasks, now);
  const nextTasks = views.pending
    .filter((t) => t.due_at !== null)
    .sort((a, b) => Date.parse(a.due_at!) - Date.parse(b.due_at!))
    .slice(0, 3);

  const nextTitles = nextTasks.map((t) => t.title).join(', ') || (language === 'hinglish' ? 'koi urgent task nahi' : 'nothing urgent');
  const line =
    language === 'hi-IN' || language === 'hinglish'
      ? `Is hafte ${views.done.length} kaam poore hue, ${views.pending.length} baaki hain aur ${views.overdue.length} overdue hain. Agla kaam: ${nextTitles}.`
      : `This week you finished ${views.done.length} tasks, with ${views.pending.length} pending and ${views.overdue.length} overdue. Next up: ${nextTitles}.`;

  return {
    doneCount: views.done.length,
    pendingCount: views.pending.length,
    overdueCount: views.overdue.length,
    nextTasks,
    spokenLine: line,
    replyText: line,
  };
}

export function answerBoardQuestion(
  question: string,
  tasks: Task[],
  language: string,
  now: Date = new Date()
): BoardAnswer {
  const lower = question.toLowerCase();
  const { startOfTodayMs, endOfTodayMs, startOfWeekMs } = istDayBounds(now);
  const views = getBoardViews(tasks, now);

  if (isWeeklySummaryQuery(lower)) {
    const summary = buildWeeklySummaryData(tasks, language, now);
    return {
      kind: 'weekly_summary',
      replyText: summary.replyText,
      spokenLine: summary.spokenLine,
      matchedTasks: summary.nextTasks,
    };
  }

  if (/\b(finish|finished|done|complete|poore|kiya)\b/.test(lower)) {
    const finished = views.done.filter((t) => Date.parse(t.created_at) >= startOfWeekMs || !t.due_at || Date.parse(t.due_at) >= startOfWeekMs);
    const titles = finished.map((t) => t.title).join(', ');
    const msg =
      finished.length === 0
        ? language === 'hinglish' || language === 'hi-IN'
          ? 'Is hafte abhi tak koi task complete nahi hua hai.'
          : 'You have not marked any tasks done this week yet.'
        : language === 'hinglish' || language === 'hi-IN'
          ? `Is hafte aapne ${finished.length} kaam poore kiye: ${titles}.`
          : `You finished ${finished.length} task(s) this week: ${titles}.`;
    return { kind: 'finished_this_week', replyText: msg, spokenLine: msg, matchedTasks: finished };
  }

  if (/\b(overdue|late|missed|nikal gaya)\b/.test(lower)) {
    const titles = views.overdue.map((t) => t.title).join(', ');
    const msg =
      views.overdue.length === 0
        ? language === 'hinglish' || language === 'hi-IN'
          ? 'Koi bhi task overdue nahi hai.'
          : 'You have no overdue tasks.'
        : language === 'hinglish' || language === 'hi-IN'
          ? `${views.overdue.length} task overdue hain: ${titles}.`
          : `You have ${views.overdue.length} overdue task(s): ${titles}.`;
    return { kind: 'overdue', replyText: msg, spokenLine: msg, matchedTasks: views.overdue };
  }

  if (/\b(today|aaj)\b/.test(lower)) {
    const todayTasks = views.pending.filter((t) => {
      if (!t.due_at) return false;
      const ms = Date.parse(t.due_at);
      return ms >= startOfTodayMs && ms <= endOfTodayMs;
    });
    const titles = todayTasks.map((t) => t.title).join(', ');
    const msg =
      todayTasks.length === 0
        ? language === 'hinglish' || language === 'hi-IN'
          ? 'Aaj ke liye koi pending task nahi hai.'
          : 'Nothing is due today.'
        : language === 'hinglish' || language === 'hi-IN'
          ? `Aaj ${todayTasks.length} kaam baaki hain: ${titles}.`
          : `Due today (${todayTasks.length}): ${titles}.`;
    return { kind: 'due_today', replyText: msg, spokenLine: msg, matchedTasks: todayTasks };
  }

  // Default: due this week / pending
  const list = views.dueThisWeek.length > 0 ? views.dueThisWeek : views.pending;
  const titles = list.slice(0, 5).map((t) => `${t.title} (${formatDueHuman(t.due_at, language)})`).join('; ');
  const msg =
    list.length === 0
      ? language === 'hinglish' || language === 'hi-IN'
        ? 'Is hafte koi kaam baaki nahi hai.'
        : 'You have no pending tasks this week.'
      : language === 'hinglish' || language === 'hi-IN'
        ? `Is hafte ${list.length} kaam baaki hain: ${titles}.`
        : `You have ${list.length} task(s) due this week: ${titles}.`;
  return { kind: 'due_this_week', replyText: msg, spokenLine: msg, matchedTasks: list };
}
