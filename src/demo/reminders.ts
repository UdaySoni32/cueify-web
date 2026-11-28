import { getISTParts, makeISTDate } from './extraction';
import {
  acknowledgeTaskReminders,
  addReminderLog,
  addSimWhatsAppMessage,
  listAllPendingTasks,
  listReminderLogs,
  updateTask,
  getOrCreateUser,
} from './store';
import type { ReminderLog, Task, User } from './types';

export interface ActiveReminderAlert {
  taskId: string;
  userId: string;
  title: string;
  importance: Task['importance'];
  channel: 'web_spoken' | 'browser_notification' | 'whatsapp_text' | 'in_app_call_ring';
  message: string;
  spokenLine: string;
  stillNeedCheck: boolean;
  needsTemplate?: boolean;
  createdAt: string;
}

export function isWithinQuietHours(user: User, now: Date = new Date()): boolean {
  if (!user.quiet_hours.enabled) return false;
  const parts = getISTParts(now);
  const currentMins = parts.hour * 60 + parts.minute;
  const [sh, sm] = user.quiet_hours.start.split(':').map(Number);
  const [eh, em] = user.quiet_hours.end.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false;
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;

  if (startMins === endMins) return false;
  if (startMins < endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  // Wraparound midnight (e.g. 23:00 -> 07:00)
  return currentMins >= startMins || currentMins < endMins;
}

export function isWhatsAppWindowOpen(user: User, now: Date = new Date()): boolean {
  if (!user.last_whatsapp_inbound_at) return false;
  const lastMs = Date.parse(user.last_whatsapp_inbound_at);
  if (Number.isNaN(lastMs)) return false;
  const elapsedMs = now.getTime() - lastMs;
  return elapsedMs >= 0 && elapsedMs < 24 * 3600 * 1000;
}

function sameISTDay(a: Date, b: Date): boolean {
  const pa = getISTParts(a);
  const pb = getISTParts(b);
  return pa.year === pb.year && pa.month === pb.month && pa.day === pb.day;
}

export function isTaskDueForReminder(task: Task, now: Date = new Date()): boolean {
  if (task.status === 'done' || task.status === 'waiting_for_agent') return false;

  if (task.status === 'snoozed' && task.snoozed_until) {
    const snoozeMs = Date.parse(task.snoozed_until);
    if (!Number.isNaN(snoozeMs) && now.getTime() < snoozeMs) {
      return false;
    }
  }

  const nowMs = now.getTime();
  const ist = getISTParts(now);

  // Normal tasks
  if (task.importance === 'normal') {
    if (task.due_at) {
      const dueMs = Date.parse(task.due_at);
      if (Number.isNaN(dueMs) || nowMs < dueMs) return false;
      // Normal fires once at due time (unless snoozed and snooze expired)
      if (task.last_reminded_at && task.status !== 'snoozed') return false;
      return true;
    }
    // No time: 9 am digest the next day
    const createdMs = Date.parse(task.created_at);
    const createdDate = new Date(createdMs);
    if (sameISTDay(createdDate, now)) return false;
    if (ist.hour < 9) return false;
    if (task.last_reminded_at && sameISTDay(new Date(task.last_reminded_at), now)) return false;
    return true;
  }

  // Important tasks: due time OR twice a day (9 am and 6 pm IST)
  if (task.importance === 'important') {
    if (task.due_at) {
      const dueMs = Date.parse(task.due_at);
      if (!Number.isNaN(dueMs) && nowMs < dueMs) return false;
    }
    if (!task.last_reminded_at) return true;

    const lastMs = Date.parse(task.last_reminded_at);
    const hoursSinceLast = (nowMs - lastMs) / (3600 * 1000);
    // Escalate / repeat at 9am/6pm slots or every 6 hours if overdue
    const inDigestSlot = ist.hour === 9 || ist.hour === 18;
    if (inDigestSlot && hoursSinceLast >= 3) return true;
    return hoursSinceLast >= 6;
  }

  // Critical tasks: between 8 am and 9 pm IST every ~2 hours, or immediately at due_at
  if (task.due_at) {
    const dueMs = Date.parse(task.due_at);
    if (!Number.isNaN(dueMs) && nowMs < dueMs) return false;
  }
  if (!task.last_reminded_at) return true;
  if (ist.hour < 8 || ist.hour >= 21) return false;

  const lastMs = Date.parse(task.last_reminded_at);
  const hoursSinceLast = (nowMs - lastMs) / (3600 * 1000);
  return hoursSinceLast >= 2;
}

export function selectReminderChannel(
  task: Task,
  user: User
): { channel: ActiveReminderAlert['channel']; step: number } {
  if (task.importance === 'normal') {
    return {
      channel: user.primary_channel === 'whatsapp_text' ? 'whatsapp_text' : 'web_spoken',
      step: 0,
    };
  }

  const step = task.reminder_count;
  if (step === 0) {
    return { channel: 'web_spoken', step: 0 };
  }
  if (step === 1) {
    return { channel: 'browser_notification', step: 1 };
  }
  if (step === 2) {
    if (user.whatsapp_opt_in) {
      return { channel: 'whatsapp_text', step: 2 };
    }
    return {
      channel: task.importance === 'critical' ? 'in_app_call_ring' : 'browser_notification',
      step: 2,
    };
  }
  if (task.importance === 'critical') {
    return { channel: 'in_app_call_ring', step };
  }
  return {
    channel: user.whatsapp_opt_in ? 'whatsapp_text' : 'web_spoken',
    step,
  };
}

export async function runReminderTick(
  now: Date = new Date(),
  whatsappSender?: (user: User, text: string) => Promise<{ sent: boolean; reason?: string }>
): Promise<{ alerts: ActiveReminderAlert[]; logs: ReminderLog[] }> {
  const tasks = listAllPendingTasks();
  const alerts: ActiveReminderAlert[] = [];
  const logs: ReminderLog[] = [];

  for (const task of tasks) {
    if (!isTaskDueForReminder(task, now)) continue;
    const user = getOrCreateUser(task.user_id);

    if (isWithinQuietHours(user, now) && task.importance !== 'critical') {
      const log = addReminderLog({
        task_id: task.id,
        user_id: user.id,
        channel: 'suppressed',
        sent_at: now.toISOString(),
        acknowledged_at: null,
        action: null,
        escalation_step: task.reminder_count,
        status: 'suppressed_quiet_hours',
      });
      logs.push(log);
      continue;
    }

    // Check 3-day fatigue rule
    const existingLogs = listReminderLogs(user.id, 100).filter((l) => l.task_id === task.id && l.status === 'sent');
    const firstSentMs = existingLogs.length > 0 ? Date.parse(existingLogs[existingLogs.length - 1].sent_at) : now.getTime();
    const daysReminding = (now.getTime() - firstSentMs) / (24 * 3600 * 1000);
    const stillNeedCheck = daysReminding >= 3 || task.reminder_count >= 6;

    const { channel, step } = selectReminderChannel(task, user);
    const message = stillNeedCheck
      ? `Still need this? "${task.title}" has been pending for days. Say done or snooze.`
      : `Reminder (${task.importance}): ${task.title}`;
    const spokenLine = stillNeedCheck
      ? `Still need this task: ${task.title}? Say done or snooze.`
      : `Reminder: ${task.title}.`;

    let logStatus: ReminderLog['status'] = 'sent';
    let needsTemplate = false;

    if (channel === 'whatsapp_text') {
      if (!isWhatsAppWindowOpen(user, now)) {
        logStatus = 'needs_template';
        needsTemplate = true;
        addSimWhatsAppMessage({
          user_id: user.id,
          direction: 'outbound',
          message_type: 'text',
          text: `[Blocked - needs template outside 24h window] ${message}`,
          status: 'needs_template',
        });
      } else if (whatsappSender) {
        const res = await whatsappSender(user, message);
        if (!res.sent && res.reason === 'needs_template') {
          logStatus = 'needs_template';
          needsTemplate = true;
        }
      } else {
        addSimWhatsAppMessage({
          user_id: user.id,
          direction: 'outbound',
          message_type: 'text',
          text: message,
          status: 'delivered',
        });
      }
    }

    const log = addReminderLog({
      task_id: task.id,
      user_id: user.id,
      channel,
      sent_at: now.toISOString(),
      acknowledged_at: null,
      action: null,
      escalation_step: step,
      status: logStatus,
    });
    logs.push(log);

    updateTask(task.id, {
      status: 'pending',
      snoozed_until: null,
      last_reminded_at: now.toISOString(),
      reminder_count: task.reminder_count + 1,
      awaiting_keep_confirm: stillNeedCheck,
    });

    alerts.push({
      taskId: task.id,
      userId: user.id,
      title: task.title,
      importance: task.importance,
      channel,
      message,
      spokenLine,
      stillNeedCheck,
      needsTemplate,
      createdAt: now.toISOString(),
    });
  }

  return { alerts, logs };
}

export function acknowledgeTask(
  taskId: string,
  action: 'done' | 'snooze' | 'not_today' | 'keep',
  now: Date = new Date()
): Task | null {
  if (action === 'done') {
    acknowledgeTaskReminders(taskId, 'done');
    return updateTask(taskId, {
      status: 'done',
      snoozed_until: null,
      awaiting_keep_confirm: false,
    });
  }

  if (action === 'not_today') {
    const parts = getISTParts(now);
    const tomorrow9am = makeISTDate(parts.year, parts.month, parts.day + 1, 9, 0);
    acknowledgeTaskReminders(taskId, 'not_today');
    return updateTask(taskId, {
      status: 'snoozed',
      snoozed_until: tomorrow9am.toISOString(),
      awaiting_keep_confirm: false,
    });
  }

  if (action === 'keep') {
    acknowledgeTaskReminders(taskId, 'keep');
    return updateTask(taskId, {
      status: 'pending',
      awaiting_keep_confirm: false,
      reminder_count: 0,
    });
  }

  // Default snooze: 30 minutes
  const snoozeUntil = new Date(now.getTime() + 30 * 60 * 1000);
  acknowledgeTaskReminders(taskId, 'snooze');
  return updateTask(taskId, {
    status: 'snoozed',
    snoozed_until: snoozeUntil.toISOString(),
    awaiting_keep_confirm: false,
  });
}
