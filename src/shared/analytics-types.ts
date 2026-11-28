import type { LanguageTier } from './types';

export interface AnalyticsReadinessCheck {
  id: string;
  label: string;
  category: 'voice' | 'sync' | 'messaging' | 'agent';
  ready: boolean;
  modeLabel: string;
  detail: string;
}

export interface AnalyticsReport {
  generatedAt: string;
  mode: 'server' | 'local-demo';
  summary: {
    totalTasks: number;
    pendingTasks: number;
    doneTasks: number;
    snoozedTasks: number;
    waitingForAgentTasks: number;
    overdueTasks: number;
    dueNext24hTasks: number;
    completionRatePct: number;
    totalRemindersSent: number;
    acknowledgedReminders: number;
    ackRatePct: number;
    agentJobsTotal: number;
    agentJobsCompleted: number;
    whatsappMessagesTotal: number;
  };
  importanceBreakdown: {
    critical: number;
    important: number;
    normal: number;
  };
  taskTypeBreakdown: {
    personal: number;
    agent: number;
  };
  languageBreakdown: Array<{
    language: string;
    count: number;
    tier: LanguageTier;
  }>;
  reminderStatusBreakdown: {
    sent: number;
    acknowledged: number;
    needs_template: number;
    suppressed_quiet_hours: number;
  };
  channelActivity: Array<{
    channel: string;
    count: number;
  }>;
  recentActivitySeries: Array<{
    dateKey: string;
    label: string;
    created: number;
    completed: number;
  }>;
  quota: {
    planId: string;
    planName: string;
    paymentsEnabled: boolean;
    llmCallsToday: number;
    llmLimitPerDay: number;
    sttSecondsMonth: number;
    sttLimitPerMonth: number;
    waTemplatesMonth: number;
    waTemplatesLimitPerMonth: number;
    mcpCallsToday: number;
    mcpLimitPerDay: number;
  };
  readinessChecks: AnalyticsReadinessCheck[];
}
