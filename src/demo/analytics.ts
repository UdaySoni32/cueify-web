import type { AnalyticsReadinessCheck, AnalyticsReport } from '@/shared/analytics-types';
import { getLanguageTier } from './language';
import {
  getOrCreateUser,
  listAgentJobsForUser,
  listReminderLogs,
  listSimWhatsAppMessages,
  listTasks,
} from './store';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function istDateKey(iso: string | Date): string | null {
  const ms = typeof iso === 'string' ? Date.parse(iso) : iso.getTime();
  if (Number.isNaN(ms)) return null;
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function getDemoAnalyticsReport(userId: string): AnalyticsReport {
  getOrCreateUser(userId);
  const tasks = listTasks(userId);
  const reminderLogs = listReminderLogs(userId, 200);
  const agentJobs = listAgentJobsForUser(userId);
  const simWhatsApp = listSimWhatsAppMessages(userId, 200);

  const now = new Date();
  const nowMs = now.getTime();
  const next24hMs = nowMs + 24 * 3600 * 1000;

  let pendingTasks = 0;
  let doneTasks = 0;
  let snoozedTasks = 0;
  let waitingForAgentTasks = 0;
  let overdueTasks = 0;
  let dueNext24hTasks = 0;

  const importanceBreakdown = { critical: 0, important: 0, normal: 0 };
  const taskTypeBreakdown = { personal: 0, agent: 0 };
  const langCounts = new Map<string, number>();

  for (const t of tasks) {
    if (t.status === 'done') doneTasks += 1;
    else if (t.status === 'snoozed') snoozedTasks += 1;
    else if (t.status === 'waiting_for_agent') waitingForAgentTasks += 1;
    else pendingTasks += 1;

    if (t.status !== 'done' && t.due_at) {
      const dueMs = Date.parse(t.due_at);
      if (!Number.isNaN(dueMs)) {
        if (dueMs < nowMs) overdueTasks += 1;
        else if (dueMs <= next24hMs) dueNext24hTasks += 1;
      }
    }

    importanceBreakdown[t.importance] += 1;
    taskTypeBreakdown[t.type] += 1;
    langCounts.set(t.language, (langCounts.get(t.language) ?? 0) + 1);
  }

  const totalTasks = tasks.length;
  const completionRatePct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const reminderStatusBreakdown = {
    sent: 0,
    acknowledged: 0,
    needs_template: 0,
    suppressed_quiet_hours: 0,
  };
  const channelCounts = new Map<string, number>();
  let acknowledgedReminders = 0;

  for (const log of reminderLogs) {
    reminderStatusBreakdown[log.status] += 1;
    if (log.acknowledged_at || log.status === 'acknowledged') {
      acknowledgedReminders += 1;
    }
    channelCounts.set(log.channel, (channelCounts.get(log.channel) ?? 0) + 1);
  }

  for (const wa of simWhatsApp) {
    const key = wa.message_type === 'voice_note' ? 'whatsapp_voice' : 'whatsapp_text';
    channelCounts.set(key, (channelCounts.get(key) ?? 0) + 1);
  }

  const totalRemindersSent = reminderLogs.length;
  const ackRatePct =
    totalRemindersSent > 0 ? Math.round((acknowledgedReminders / totalRemindersSent) * 100) : 0;

  const seriesMap = new Map<string, { dateKey: string; label: string; created: number; completed: number }>();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(nowMs - offset * 24 * 3600 * 1000);
    const key = istDateKey(d)!;
    const istDate = new Date(d.getTime() + IST_OFFSET_MS);
    seriesMap.set(key, {
      dateKey: key,
      label: `${dayNames[istDate.getUTCDay()]} ${istDate.getUTCDate()}`,
      created: 0,
      completed: 0,
    });
  }

  for (const t of tasks) {
    const createdKey = istDateKey(t.created_at);
    if (createdKey && seriesMap.has(createdKey)) {
      seriesMap.get(createdKey)!.created += 1;
    }
    if (t.status === 'done' && createdKey && seriesMap.has(createdKey)) {
      seriesMap.get(createdKey)!.completed += 1;
    }
  }

  const readinessChecks: AnalyticsReadinessCheck[] = [
    {
      id: 'wispr',
      label: 'Wispr Flow Dictation & MCP',
      category: 'voice',
      ready: true,
      modeLabel: 'Dictation Pad Ready',
      detail: 'Multi-task brain-dump splitter works now; connect Wispr OAuth in Server Mode to auto-sync notes.',
    },
    {
      id: 'stt_llm',
      label: 'Voice Extraction Engine',
      category: 'voice',
      ready: false,
      modeLabel: 'Zero-Key Demo Parser',
      detail: 'Running local deterministic Hinglish/English parser. Connect Ollama or Sarvam API key on cueify-server for HD STT & LLM.',
    },
    {
      id: 'account_sync',
      label: 'Email & Phone Account Sync',
      category: 'sync',
      ready: false,
      modeLabel: 'Local Browser State',
      detail: 'Connect cueify-server to sign in via Email OTP or Phone OTP and share tasks across laptop and mobile.',
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp Cloud API',
      category: 'messaging',
      ready: false,
      modeLabel: 'Simulator Ready',
      detail: 'Test inbound/outbound WhatsApp messages locally until Jio SIM & Meta Cloud API are verified.',
    },
    {
      id: 'web_push',
      label: 'Web Push & Notifications',
      category: 'messaging',
      ready: false,
      modeLabel: 'In-App Alerts Active',
      detail: 'Browser spoken alerts work in demo; configure VAPID keys on cueify-server for lockscreen push.',
    },
    {
      id: 'bridge',
      label: 'Laptop Agent Bridge',
      category: 'agent',
      ready: false,
      modeLabel: 'Sandbox Demo',
      detail: 'Local sandboxed study-agent demo enabled; pair laptop Tailscale bridge after VPS setup.',
    },
  ];

  return {
    generatedAt: now.toISOString(),
    mode: 'local-demo',
    summary: {
      totalTasks,
      pendingTasks,
      doneTasks,
      snoozedTasks,
      waitingForAgentTasks,
      overdueTasks,
      dueNext24hTasks,
      completionRatePct,
      totalRemindersSent,
      acknowledgedReminders,
      ackRatePct,
      agentJobsTotal: agentJobs.length,
      agentJobsCompleted: agentJobs.filter((j) => j.status === 'completed').length,
      whatsappMessagesTotal: simWhatsApp.length,
    },
    importanceBreakdown,
    taskTypeBreakdown,
    languageBreakdown: Array.from(langCounts.entries())
      .map(([language, count]) => ({
        language,
        count,
        tier: getLanguageTier(language),
      }))
      .sort((a, b) => b.count - a.count),
    reminderStatusBreakdown,
    channelActivity: Array.from(channelCounts.entries())
      .map(([channel, count]) => ({ channel, count }))
      .sort((a, b) => b.count - a.count),
    recentActivitySeries: Array.from(seriesMap.values()),
    quota: {
      planId: 'free',
      planName: 'Free (Zero-Key Demo)',
      paymentsEnabled: false,
      llmCallsToday: 0,
      llmLimitPerDay: 5,
      sttSecondsMonth: 0,
      sttLimitPerMonth: 0,
      waTemplatesMonth: 0,
      waTemplatesLimitPerMonth: 0,
      mcpCallsToday: 0,
      mcpLimitPerDay: 0,
    },
    readinessChecks,
  };
}
