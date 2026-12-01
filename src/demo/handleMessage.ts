import {
  answerBoardQuestion,
  buildWeeklySummaryData,
  extractSearchQuery,
  isBoardQuestion,
  isWeeklySummaryQuery,
  searchTasks,
} from './board';
import {
  buildAgentApprovalCard,
  buildAgentResultCard,
  buildBatchConfirmationCard,
  buildClarifyingCard,
  buildTaskConfirmationCard,
  buildWeeklySummaryCard,
} from './cards';
import { extractBatchTasks, inferImportance, resolveDateTimeIST } from './extraction';
import { isApprovalAllowedFromChannel, runApprovedAgentHandoff } from './handoff';
import {
  buildConfirmationCopy,
  getConsentPrompt,
  getLanguageTier,
  isVoiceAffirmative,
  isVoiceApprovalAllowed,
  isVoiceNegative,
  normalizeLanguage,
} from './language';
import { acknowledgeTask } from './reminders';
import {
  clearSession,
  createTask,
  deleteUserData,
  getOrCreateUser,
  getSession,
  getTask,
  listTasks,
  saveSession,
  updateTask,
  updateUser,
} from './store';
import type { CoreInput, CoreOutput, ExtractionResult, Importance, Task } from './types';

function normalizeCommand(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.!?,;:'"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Only the WHOLE message counts as a delete request (never a substring of a task sentence). */
function isDeleteDataCommand(text: string): boolean {
  const t = normalizeCommand(text);
  return /^(?:please )?(?:delete|erase|wipe) (?:all )?(?:of )?my data$|^mera (?:saara |sara |pura )?data delete (?:karo|kar do)$|^(?:mera )?sab(?: kuch)? delete (?:karo|kar do)$/.test(
    t
  );
}

function isDeleteConfirmation(text: string): boolean {
  const t = normalizeCommand(text);
  return /^(?:yes delete(?: everything| my data| all)?|confirm delete|delete everything|haan delete (?:karo|kar do)|haan sab delete (?:karo|kar do))$/.test(
    t
  );
}

const SESSION_TTL_MS = 30 * 60 * 1000;
const DELETE_CONFIRM_TTL_MS = 5 * 60 * 1000;

function sessionAgeMs(session: { updated_at: string }, now: Date): number {
  const ms = Date.parse(session.updated_at);
  return Number.isNaN(ms) ? Infinity : now.getTime() - ms;
}

/** A follow-up reply that is itself a complete new task should not be swallowed as the answer. */
function looksLikeNewTask(text: string): boolean {
  const words = text.trim().split(/\s+/).length;
  return words >= 6 && /\b(karna|karni|karne|submit|call|buy|pay|lena|leni|dena|lana|jana|bharni|bharna|remind)\b/i.test(text);
}

function isAcknowledgeCommand(text: string): { action: 'done' | 'snooze' | 'not_today'; query?: string } | null {
  const lower = text.trim().toLowerCase();
  if (/^(not today|aaj nahi|kal yaad dilana)\b/.test(lower)) {
    return { action: 'not_today' };
  }
  const snoozeMatch = lower.match(/^(?:snooze|baad mein|later|delay)(?:\s+(.+))?$/);
  if (snoozeMatch) {
    return { action: 'snooze', query: snoozeMatch[1]?.trim() };
  }
  const doneMatch = lower.match(/^(?:done|ho gaya|complete|mark done|finish(?:ed)?)(?:\s+(.+))?$/);
  if (doneMatch) {
    return { action: 'done', query: doneMatch[1]?.trim() };
  }
  return null;
}

const ACK_STOPWORDS = new Set(['the', 'a', 'an', 'my', 'task', 'wala', 'wali', 'ko', 'ka', 'ki', 'ke', 'hai', 'kar', 'diya']);

function significantTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter((w) => w.length >= 3 && !ACK_STOPWORDS.has(w));
}

/**
 * Resolve which task a "done/snooze" command refers to.
 * - With a query: only a task whose title clearly matches (never "the first pending task").
 * - Without a query: the task reminded in the last 24h, or the only pending task.
 */
function findMatchingPendingTask(
  tasks: Task[],
  query: string | undefined,
  now: Date
): { task: Task } | { reason: 'none' | 'ambiguous' | 'no_match' } {
  const pending = tasks.filter((t) => t.status === 'pending' || t.status === 'snoozed');
  if (pending.length === 0) return { reason: 'none' };
  if (!query) {
    const recent = pending
      .filter((t) => t.last_reminded_at && now.getTime() - Date.parse(t.last_reminded_at) < 24 * 3600 * 1000)
      .sort((a, b) => Date.parse(b.last_reminded_at!) - Date.parse(a.last_reminded_at!));
    if (recent[0]) return { task: recent[0] };
    if (pending.length === 1) return { task: pending[0] };
    return { reason: 'ambiguous' };
  }
  const q = query.toLowerCase();
  const qTokens = new Set(significantTokens(q));
  let best: { task: Task; score: number } | null = null;
  for (const t of pending) {
    const title = t.title.toLowerCase();
    if (title === q || title.includes(q)) return { task: t };
    const titleTokens = significantTokens(title);
    if (titleTokens.length === 0) continue;
    const hits = titleTokens.filter((w) => qTokens.has(w)).length;
    const score = hits / titleTokens.length;
    if (score >= 0.6 && (!best || score > best.score)) best = { task: t, score };
  }
  return best ? { task: best.task } : { reason: 'no_match' };
}

function formatClarifyingQuestion(missingField: 'due_at' | 'importance', language: string): string {
  if (missingField === 'due_at') {
    if (language === 'hi-IN' || language === 'hinglish') {
      return 'Yeh kaam kab tak karna hai?';
    }
    if (language === 'te-IN') {
      return 'Ee pani eppati lopu cheyali?';
    }
    return 'When is this due?';
  }
  if (language === 'hi-IN' || language === 'hinglish') {
    return 'Yeh kitna zaroori hai: normal, zaroori ya bahut zaroori?';
  }
  if (language === 'te-IN') {
    return 'Idi entha mukhyam: normal, important leda critical?';
  }
  return 'How important is this: normal, important, or critical?';
}

export async function handleMessage(input: CoreInput): Promise<CoreOutput> {
  const now = new Date();
  const user = getOrCreateUser(input.userId);
  const rawText = input.text.trim();
  const detectedLang = normalizeLanguage(input.languageHint || user.language, rawText);
  const tier = getLanguageTier(detectedLang);

  // Track 24h WhatsApp window whenever user messages over WhatsApp
  if (input.channel === 'whatsapp_text' || input.channel === 'whatsapp_voice') {
    updateUser(user.id, { last_whatsapp_inbound_at: now.toISOString() });
  }

  // 1. Delete-my-data privacy command: requires an explicit confirmation, and never via WhatsApp
  const isHindiReply = detectedLang === 'hi-IN' || detectedLang === 'hinglish';
  const plainReply = (msg: string): CoreOutput => ({
    replyText: msg,
    spokenLine: msg,
    language: detectedLang,
    languageTier: tier,
    cards: [],
    taskChanges: {},
  });
  const isWhatsAppChannel = input.channel === 'whatsapp_text' || input.channel === 'whatsapp_voice';
  const pendingDelete = getSession(user.id);
  if (pendingDelete.mode === 'awaiting_delete_confirm') {
    clearSession(user.id);
    if (
      !input.action &&
      !isWhatsAppChannel &&
      sessionAgeMs(pendingDelete, now) < DELETE_CONFIRM_TTL_MS &&
      isDeleteConfirmation(rawText)
    ) {
      deleteUserData(user.id);
      const msg = isHindiReply
        ? 'Aapka saara data aur sabhi tasks delete kar diye gaye hain.'
        : 'All your tasks, logs, and personal data have been deleted.';
      return {
        ...plainReply(msg),
        taskChanges: { deletedAll: true },
        deletedData: true,
      };
    }
    // Anything else cancels the deletion and is handled as a normal message below.
  }
  if (!input.action && isDeleteDataCommand(rawText)) {
    if (isWhatsAppChannel) {
      return plainReply(
        isHindiReply
          ? 'Suraksha ke liye data delete sirf Cueify app ke Settings se ho sakta hai.'
          : 'For your safety, deleting your data is only possible inside the Cueify app (Settings).'
      );
    }
    saveSession({ user_id: user.id, mode: 'awaiting_delete_confirm', updated_at: now.toISOString() });
    return plainReply(
      isHindiReply
        ? 'Kya aap pakka apna saara data aur sabhi tasks hamesha ke liye delete karna chahte hain? Confirm karne ke liye "haan delete karo" likhein. Kuch aur likhne par cancel ho jayega.'
        : 'This permanently deletes ALL your tasks and data. Reply "yes delete" within 5 minutes to confirm. Anything else cancels.'
    );
  }

  // 2. Explicit UI / A2UI button actions
  if (input.action) {
    return handleAction(user.id, input, detectedLang, now);
  }

  // 3. Consent check (required before voice recording/capture on web/call)
  if ((input.channel === 'web' || input.channel === 'call') && !user.consent_given) {
    if (isVoiceAffirmative(rawText)) {
      updateUser(user.id, { consent_given: true, consent_given_at: now.toISOString() });
      const msg =
        detectedLang === 'hi-IN' || detectedLang === 'hinglish'
          ? 'Shukriya! Ab aap apna task bol sakte hain.'
          : 'Thanks! You can tell me your task now.';
      return {
        replyText: msg,
        spokenLine: msg,
        language: detectedLang,
        languageTier: tier,
        cards: [],
        taskChanges: {},
      };
    }
    const consent = getConsentPrompt(detectedLang);
    return {
      replyText: consent.text,
      spokenLine: consent.spoken,
      language: detectedLang,
      languageTier: tier,
      cards: [],
      taskChanges: {},
      consentRequired: true,
    };
  }

  // 4. Pending session continuations (confirmation / clarifying follow-up / agent approval)
  let session = getSession(user.id);
  if (session.mode !== 'idle' && sessionAgeMs(session, now) > SESSION_TTL_MS) {
    clearSession(user.id);
    session = getSession(user.id);
  }


  if (session.mode === 'awaiting_agent_approval' && session.pending_task_id) {
    const task = getTask(session.pending_task_id);
    if (!task) {
      clearSession(user.id);
    } else if (isVoiceAffirmative(rawText)) {
      // Security gate: NEVER approve via WhatsApp or untested beta voice
      if (!isApprovalAllowedFromChannel(input.channel)) {
        const msg = 'For your safety, agent hand-off approval is only allowed inside the Cue app.';
        return {
          replyText: msg,
          spokenLine: msg,
          language: detectedLang,
          languageTier: tier,
          cards: [],
          taskChanges: {},
        };
      }
      if (!isVoiceApprovalAllowed(detectedLang)) {
        const msg = 'In beta languages, please tap the Approve button on the card to run the agent.';
        return {
          replyText: msg,
          spokenLine: msg,
          language: detectedLang,
          languageTier: tier,
          cards: session.pending_card ? [session.pending_card] : [],
          taskChanges: {},
        };
      }
      return executeAgentApproval(user.id, task, input.channel, detectedLang);
    } else if (isVoiceNegative(rawText)) {
      clearSession(user.id);
      const updated = updateTask(task.id, { status: 'done', note: `${task.note} (Agent hand-off cancelled)` }) ?? task;
      const msg = 'Agent hand-off cancelled.';
      return {
        replyText: msg,
        spokenLine: msg,
        language: detectedLang,
        languageTier: tier,
        cards: [],
        taskChanges: { updated: [updated] },
      };
    }
  }

  if (session.mode === 'awaiting_confirmation' && session.draft) {
    if (isVoiceAffirmative(rawText)) {
      if (session.pending_card?.cardType === 'batch_confirmation' && session.pending_card.fallbackData.batchItems) {
        return commitBatchTasks(user.id, session.pending_card.fallbackData.batchItems, detectedLang);
      }
      return commitDraftTask(user.id, session.draft, input.channel, detectedLang);
    }
    if (isVoiceNegative(rawText)) {
      clearSession(user.id);
      const msg =
        detectedLang === 'hi-IN' || detectedLang === 'hinglish'
          ? 'Theek hai, task cancel kar diya.'
          : 'Okay, cancelled that task.';
      return {
        replyText: msg,
        spokenLine: msg,
        language: detectedLang,
        languageTier: tier,
        cards: [],
        taskChanges: {},
      };
    }
  }

  if (session.mode === 'awaiting_followup' && session.draft && looksLikeNewTask(rawText)) {
    clearSession(user.id); // The user moved on to a new task; don't hijack it as the answer.
  } else if (session.mode === 'awaiting_followup' && session.draft) {
    return applyFollowupAnswer(user.id, session.draft, rawText, input.channel, detectedLang, now);
  }

  // 5. Done / Snooze / Not today by voice or WhatsApp reply.
  //    "Complete the lab record by tomorrow" is a NEW task (it has a deadline), not an acknowledgement.
  let ack = isAcknowledgeCommand(rawText);
  if (ack?.query && (resolveDateTimeIST(ack.query, now) !== null || /\b(by|tak|before|until|till)\b/i.test(ack.query))) {
    ack = null;
  }
  const ackMatch = ack ? findMatchingPendingTask(listTasks(user.id), ack.query, now) : null;
  if (ack && ackMatch && 'reason' in ackMatch && ackMatch.reason === 'no_match') {
    ack = null; // e.g. "finish maths homework" with no such task -> treat as a new task
  }
  if (ack && ackMatch) {
    if ('reason' in ackMatch) {
      const msg =
        ackMatch.reason === 'none'
          ? isHindiReply
            ? 'Abhi koi pending task nahi mila.'
            : 'You have no pending tasks to update.'
          : isHindiReply
            ? 'Kaunsa task? Jaise: "done DBMS assignment".'
            : 'Which task? Say it with the name, e.g. "done DBMS assignment".';
      return { replyText: msg, spokenLine: msg, language: detectedLang, languageTier: tier, cards: [], taskChanges: {} };
    }
    const target = ackMatch.task;
    const updated = acknowledgeTask(target.id, ack.action, now);
    const actionLabel = ack.action === 'done' ? 'marked done' : ack.action === 'not_today' ? 'moved to tomorrow' : 'snoozed for 30 minutes';
    const msg =
      detectedLang === 'hi-IN' || detectedLang === 'hinglish'
        ? `"${target.title}" ${ack.action === 'done' ? 'complete ho gaya' : 'snooze kar diya'}.`
        : `"${target.title}" ${actionLabel}.`;
    return {
      replyText: msg,
      spokenLine: msg,
      language: detectedLang,
      languageTier: tier,
      cards: [],
      taskChanges: updated ? { updated: [updated] } : {},
    };
  }

  // 6. Search over task titles & notes
  const searchQuery = extractSearchQuery(rawText);
  if (searchQuery) {
    const tasks = listTasks(user.id);
    const ans = searchTasks(searchQuery, tasks, detectedLang);
    return {
      replyText: ans.replyText,
      spokenLine: ans.spokenLine,
      language: detectedLang,
      languageTier: tier,
      cards: [],
      taskChanges: {},
    };
  }

  // 7. Board questions & weekly summary
  if (isBoardQuestion(rawText)) {
    const tasks = listTasks(user.id);
    if (isWeeklySummaryQuery(rawText)) {
      const summary = buildWeeklySummaryData(tasks, detectedLang, now);
      const card = buildWeeklySummaryCard(
        [
          { label: 'Completed this week', value: String(summary.doneCount) },
          { label: 'Pending tasks', value: String(summary.pendingCount) },
          { label: 'Overdue', value: String(summary.overdueCount) },
          {
            label: 'Next up',
            value: summary.nextTasks.map((t) => t.title).join(', ') || 'None',
          },
        ],
        detectedLang,
        summary.spokenLine
      );
      return {
        replyText: summary.replyText,
        spokenLine: summary.spokenLine,
        language: detectedLang,
        languageTier: tier,
        cards: [card],
        taskChanges: {},
      };
    }

    const ans = answerBoardQuestion(rawText, tasks, detectedLang, now);
    return {
      replyText: ans.replyText,
      spokenLine: ans.spokenLine,
      language: detectedLang,
      languageTier: tier,
      cards: [],
      taskChanges: {},
    };
  }

  // 8. Task Capture & Extraction (Single or Multi-Task Brain-Dump)
  const batch = await extractBatchTasks(rawText, input.languageHint || user.language, now);
  if (batch.length > 1 && input.channel !== 'whatsapp_text' && input.channel !== 'whatsapp_voice') {
    const spoken =
      detectedLang === 'hi-IN' || detectedLang === 'hinglish'
        ? `Maine ${batch.length} tasks nikale hain. Save karne ke liye haan bolein ya button dabayein.`
        : `I split that into ${batch.length} tasks. Review and tap Save to add them to your board.`;
    const card = buildBatchConfirmationCard(batch, spoken);
    saveSession({
      user_id: user.id,
      mode: 'awaiting_confirmation',
      draft: batch[0],
      pending_card: card,
      updated_at: now.toISOString(),
    });
    return {
      replyText: spoken,
      spokenLine: spoken,
      language: detectedLang,
      languageTier: tier,
      cards: [card],
      taskChanges: {},
    };
  }
  const extracted = batch[0];

  // Agent hand-off request: create 'waiting'/pending agent task + show explicit approval card (never auto-run)
  if (extracted.type === 'agent') {
    const task = createTask({
      user_id: user.id,
      title: extracted.title,
      note: extracted.note,
      language: extracted.language,
      due_at: extracted.due_at,
      importance: extracted.importance,
      status: 'pending',
      type: 'agent',
      snoozed_until: null,
      last_reminded_at: null,
    });
    const agentId = extracted.agent_id || 'study-agent';
    const targetFolder = extracted.target_folder || './bridge/sandbox/study-notes';
    const spoken =
      extracted.language === 'hi-IN' || extracted.language === 'hinglish'
        ? `${agentId} ko yeh kaam bhejna hai: ${task.note}. Approval ke liye approve bolein ya button dabayein.`
        : `Ready to hand off to ${agentId}: ${task.note}. Tap approve or say approve to run.`;
    const approvalCard = buildAgentApprovalCard(task, agentId, targetFolder, spoken);

    saveSession({
      user_id: user.id,
      mode: 'awaiting_agent_approval',
      pending_task_id: task.id,
      pending_card: approvalCard,
      updated_at: now.toISOString(),
    });

    return {
      replyText: spoken,
      spokenLine: spoken,
      language: extracted.language,
      languageTier: getLanguageTier(extracted.language),
      cards: [approvalCard],
      taskChanges: { created: [task] },
    };
  }

  // WhatsApp text/voice note capture: save directly with confirmation summary (no A2UI card on WhatsApp)
  if (input.channel === 'whatsapp_text' || input.channel === 'whatsapp_voice') {
    return commitDraftTask(user.id, extracted, input.channel, extracted.language);
  }

  // Ask at most ONE short follow-up if time or importance is unclear
  if (extracted.missing_fields.length > 0) {
    const missing = extracted.missing_fields[0];
    const question = formatClarifyingQuestion(missing, extracted.language);
    const card = buildClarifyingCard(question, missing, extracted);
    saveSession({
      user_id: user.id,
      mode: 'awaiting_followup',
      draft: extracted,
      pending_card: card,
      followup_asked: true,
      updated_at: now.toISOString(),
    });
    return {
      replyText: question,
      spokenLine: question,
      language: extracted.language,
      languageTier: getLanguageTier(extracted.language),
      cards: [card],
      taskChanges: {},
    };
  }

  // Show confirmation card
  return presentConfirmationCard(user.id, extracted);
}

function presentConfirmationCard(userId: string, draft: ExtractionResult): CoreOutput {
  const tier = getLanguageTier(draft.language);
  const copy = buildConfirmationCopy(draft.title, draft.due_at, draft.importance, draft.language, tier);
  const card = buildTaskConfirmationCard(draft, copy.spoken);

  saveSession({
    user_id: userId,
    mode: 'awaiting_confirmation',
    draft,
    pending_card: card,
    followup_asked: true,
    updated_at: new Date().toISOString(),
  });

  return {
    replyText: copy.reply,
    spokenLine: copy.spoken,
    language: draft.language,
    languageTier: tier,
    cards: [card],
    taskChanges: {},
  };
}

function applyFollowupAnswer(
  userId: string,
  draft: ExtractionResult,
  answerText: string,
  _channel: CoreInput['channel'],
  language: string,
  now: Date
): CoreOutput {
  const missing = draft.missing_fields[0] ?? 'due_at';
  const nextDraft: ExtractionResult = {
    ...draft,
    missing_fields: [],
  };

  if (missing === 'due_at') {
    if (!/\b(no due|skip|none|baad mein|pata nahi)\b/i.test(answerText)) {
      const resolved = resolveDateTimeIST(answerText, now);
      if (resolved) {
        nextDraft.due_at = resolved;
      }
    }
  } else {
    const imp = inferImportance(answerText);
    nextDraft.importance = imp.importance;
  }

  nextDraft.note = `${draft.note} (${answerText})`;
  return presentConfirmationCard(userId, nextDraft);
}

function commitDraftTask(
  userId: string,
  draft: ExtractionResult,
  channel: CoreInput['channel'],
  language: string
): CoreOutput {
  clearSession(userId);
  const task = createTask({
    user_id: userId,
    title: draft.title,
    note: draft.note,
    language: draft.language || language,
    due_at: draft.due_at,
    importance: draft.importance,
    status: 'pending',
    type: draft.type,
    snoozed_until: null,
    last_reminded_at: null,
  });

  const tier = getLanguageTier(task.language);
  const reply =
    task.language === 'hi-IN' || task.language === 'hinglish'
      ? `Task save ho gaya: ${task.title}.`
      : `Saved task: ${task.title}.`;

  if (channel === 'whatsapp_text' || channel === 'whatsapp_voice') {
    return {
      replyText: `${reply} (Reply 'done' or 'snooze' anytime.)`,
      spokenLine: reply,
      language: task.language,
      languageTier: tier,
      cards: [],
      taskChanges: { created: [task] },
    };
  }

  return {
    replyText: reply,
    spokenLine: reply,
    language: task.language,
    languageTier: tier,
    cards: [],
    taskChanges: { created: [task] },
  };
}

function commitBatchTasks(
  userId: string,
  items: NonNullable<NonNullable<import('./types').CueCardPayload>['fallbackData']['batchItems']>,
  language: string
): CoreOutput {
  clearSession(userId);
  const selected = items.filter((i) => i.selected !== false);
  const created: Task[] = [];
  for (const item of selected.slice(0, 8)) {
    created.push(
      createTask({
        user_id: userId,
        title: String(item.title || 'Untitled').slice(0, 140),
        note: String(item.note || item.title || '').slice(0, 480),
        language: String(item.language || language),
        due_at: item.due_at ?? null,
        importance: item.importance || 'normal',
        status: 'pending',
        type: item.type === 'agent' ? 'agent' : 'personal',
        snoozed_until: null,
        last_reminded_at: null,
      })
    );
  }
  const tier = getLanguageTier(language);
  const reply =
    language === 'hi-IN' || language === 'hinglish'
      ? `${created.length} tasks board par save ho gaye.`
      : `Saved ${created.length} task(s) to your board.`;
  return {
    replyText: reply,
    spokenLine: reply,
    language,
    languageTier: tier,
    cards: [],
    taskChanges: { created },
  };
}

async function executeAgentApproval(
  userId: string,
  task: Task,
  channel: CoreInput['channel'],
  language: string
): Promise<CoreOutput> {
  clearSession(userId);
  const outcome = await runApprovedAgentHandoff({
    task,
    approvedByUserId: userId,
    approvalChannel: channel,
    agentId: 'study-agent',
    targetFolder: './bridge/sandbox/study-notes',
  });

  const tier = getLanguageTier(language);
  const spoken = outcome.ok
    ? `Study agent finished. ${outcome.job.result_summary.slice(0, 140)}`
    : `Waiting for agent. The local bridge is offline right now, so I marked this task waiting for agent.`;

  const card = buildAgentResultCard(
    outcome.task,
    outcome.job.agent_id,
    outcome.ok ? 'completed' : 'waiting_for_agent',
    outcome.escapedSummary,
    spoken
  );

  return {
    replyText: spoken,
    spokenLine: spoken,
    language,
    languageTier: tier,
    cards: [card],
    taskChanges: { updated: [outcome.task] },
  };
}

async function handleAction(
  userId: string,
  input: CoreInput,
  language: string,
  now: Date
): Promise<CoreOutput> {
  const action = input.action!;
  const ctx = action.context ?? {};
  const session = getSession(userId);
  const tier = getLanguageTier(language);

  if (action.name === 'give_consent') {
    updateUser(userId, { consent_given: true, consent_given_at: now.toISOString() });
    const msg =
      language === 'hi-IN' || language === 'hinglish'
        ? 'Consent save ho gaya. Ab bolna shuru karein.'
        : 'Consent recorded. Ready when you are.';
    return { replyText: msg, spokenLine: msg, language, languageTier: tier, cards: [], taskChanges: {} };
  }

  if (action.name === 'answer_followup' && session.draft) {
    const answer = String(ctx.answer || input.text || 'skip');
    return applyFollowupAnswer(userId, session.draft, answer, input.channel, language, now);
  }

  if (action.name === 'confirm_task' && session.draft) {
    const editedTitle =
      typeof ctx.title === 'string' && ctx.title.trim() ? ctx.title.trim().slice(0, 140) : session.draft.title;
    const editedDueRaw = typeof ctx.due_at === 'string' ? ctx.due_at.trim() : undefined;
    const editedDue =
      editedDueRaw === ''
        ? null
        : editedDueRaw && !Number.isNaN(Date.parse(editedDueRaw))
          ? new Date(editedDueRaw).toISOString()
          : session.draft.due_at;
    const editedImp =
      ctx.importance === 'normal' || ctx.importance === 'important' || ctx.importance === 'critical'
        ? (ctx.importance as Importance)
        : session.draft.importance;

    return commitDraftTask(
      userId,
      {
        ...session.draft,
        title: editedTitle,
        due_at: editedDue,
        importance: editedImp,
      },
      input.channel,
      language
    );
  }

  if (action.name === 'confirm_batch') {
    if (session.mode !== 'awaiting_confirmation' || session.pending_card?.cardType !== 'batch_confirmation') {
      const msg = 'No active batch draft to save.';
      return { replyText: msg, spokenLine: msg, language, languageTier: tier, cards: [], taskChanges: {} };
    }
    const rawItems = Array.isArray(ctx.items)
      ? ctx.items
      : session.pending_card.fallbackData.batchItems ?? [];
    const items = rawItems
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .slice(0, 8)
      .map((item, idx) => ({
        id: typeof item.id === 'string' ? item.id : `b_${idx}`,
        title: typeof item.title === 'string' && item.title.trim() ? item.title.trim().slice(0, 140) : 'Untitled',
        due_at:
          typeof item.due_at === 'string' && !Number.isNaN(Date.parse(item.due_at))
            ? new Date(item.due_at).toISOString()
            : null,
        importance: (
          item.importance === 'normal' || item.importance === 'important' || item.importance === 'critical'
            ? item.importance
            : 'normal'
        ) as Importance,
        language: typeof item.language === 'string' && item.language ? item.language : language,
        note: typeof item.note === 'string' ? item.note.slice(0, 480) : String(item.title || '').slice(0, 480),
        type: (item.type === 'agent' ? 'agent' : 'personal') as 'personal' | 'agent',
        selected: item.selected !== false,
      }));
    return commitBatchTasks(userId, items, language);
  }

  if (action.name === 'cancel_task') {
    clearSession(userId);
    const msg = language === 'hi-IN' || language === 'hinglish' ? 'Task cancel kar diya.' : 'Cancelled.';
    return { replyText: msg, spokenLine: msg, language, languageTier: tier, cards: [], taskChanges: {} };
  }

  if (action.name === 'approve_agent') {
    if (!isApprovalAllowedFromChannel(input.channel)) {
      const msg = 'Approval is blocked from non-app channels.';
      return { replyText: msg, spokenLine: msg, language, languageTier: tier, cards: [], taskChanges: {} };
    }
    const taskId = String(ctx.taskId || session.pending_task_id || '');
    const task = taskId ? getTask(taskId) : null;
    if (!task || task.user_id !== userId) {
      const msg = 'Could not find the pending agent task.';
      return { replyText: msg, spokenLine: msg, language, languageTier: tier, cards: [], taskChanges: {} };
    }
    return executeAgentApproval(userId, task, input.channel, language);
  }

  if (action.name === 'reject_agent') {
    clearSession(userId);
    const taskId = String(ctx.taskId || session.pending_task_id || '');
    const task = taskId ? getTask(taskId) : null;
    const updated = task && task.user_id === userId ? updateTask(task.id, { status: 'done' }) : null;
    const msg = 'Agent hand-off cancelled.';
    return {
      replyText: msg,
      spokenLine: msg,
      language,
      languageTier: tier,
      cards: [],
      taskChanges: updated ? { updated: [updated] } : {},
    };
  }

  if (action.name === 'mark_done' || action.name === 'snooze_task' || action.name === 'not_today' || action.name === 'keep_task') {
    const taskId = String(ctx.taskId || '');
    const map: Record<string, 'done' | 'snooze' | 'not_today' | 'keep'> = {
      mark_done: 'done',
      snooze_task: 'snooze',
      not_today: 'not_today',
      keep_task: 'keep',
    };
    const task = taskId ? getTask(taskId) : null;
    const updated = task && task.user_id === userId ? acknowledgeTask(taskId, map[action.name], now) : null;
    const msg = updated ? `Updated "${updated.title}".` : 'Task not found.';
    return {
      replyText: msg,
      spokenLine: msg,
      language,
      languageTier: tier,
      cards: [],
      taskChanges: updated ? { updated: [updated] } : {},
    };
  }

  const fallback = 'Action not recognized.';
  return { replyText: fallback, spokenLine: fallback, language, languageTier: tier, cards: [], taskChanges: {} };
}
