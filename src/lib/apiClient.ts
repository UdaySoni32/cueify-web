import type { ActiveReminderAlert } from '@/demo/reminders';
import type { BoardViews } from '@/shared/board-types';
import type {
  AgentJob,
  CoreOutput,
  ReminderLog,
  SimulatedWhatsAppMessage,
  Task,
  User,
} from '@/shared/types';

export interface EnvStatus {
  mode: 'server' | 'local-demo';
  llmConfigured: boolean;
  sarvamConfigured: boolean;
  googleOAuthConfigured: boolean;
  whatsappConfigured: boolean;
  bridgeConfigured: boolean;
}

export interface AppStateResponse {
  user: User;
  tasks: Task[];
  board: BoardViews;
  reminderLogs: ReminderLog[];
  agentJobs: AgentJob[];
  simWhatsApp: SimulatedWhatsAppMessage[];
  envStatus: EnvStatus;
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_CUEIFY_API_URL || '').trim().replace(/\/$/, '');
}

function buildUrl(path: string): string {
  const base = getApiBaseUrl();
  if (!base) {
    return `/api/demo${path}`;
  }
  return `${base}/api${path}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getApiBaseUrl();
  const res = await fetch(buildUrl(path), {
    ...init,
    credentials: base ? 'include' : 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const raw = await res.text();
  let data: (T & { error?: string }) | null = null;
  try {
    data = raw ? (JSON.parse(raw) as T & { error?: string }) : null;
  } catch {
    throw new Error(`Unexpected response from server (${res.status})`);
  }
  if (!res.ok || !data) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export const cueifyClient = {
  isRemoteServer(): boolean {
    return Boolean(getApiBaseUrl());
  },

  async getState(userId: string): Promise<AppStateResponse> {
    const data = await requestJson<AppStateResponse>(`/state?userId=${encodeURIComponent(userId)}`, {
      cache: 'no-store',
    });
    return {
      ...data,
      envStatus: {
        mode: getApiBaseUrl() ? 'server' : 'local-demo',
        llmConfigured: Boolean(data.envStatus?.llmConfigured),
        sarvamConfigured: Boolean(data.envStatus?.sarvamConfigured),
        googleOAuthConfigured: Boolean(data.envStatus?.googleOAuthConfigured),
        whatsappConfigured: Boolean(data.envStatus?.whatsappConfigured),
        bridgeConfigured: Boolean(data.envStatus?.bridgeConfigured),
      },
    };
  },

  sendMessage(payload: {
    userId: string;
    channel: 'web' | 'call';
    text: string;
    languageHint: string;
    action?: { name: string; context?: Record<string, unknown>; source?: 'tap' | 'voice' };
  }) {
    return requestJson<{
      output: CoreOutput;
      user: User | null;
      tasks: Task[];
      board: BoardViews;
      reminderLogs: ReminderLog[];
      agentJobs: AgentJob[];
      simWhatsApp: SimulatedWhatsAppMessage[];
    }>('/message', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSettings(payload: Record<string, unknown>) {
    return requestJson<{ user: User }>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  tickReminders(userId: string) {
    return requestJson<{
      alerts: ActiveReminderAlert[];
      board: BoardViews;
      reminderLogs: ReminderLog[];
      simWhatsApp: SimulatedWhatsAppMessage[];
    }>('/reminders/tick', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  },

  simulateWhatsApp(payload: { userId: string; text: string; messageType: 'text' | 'voice_note' }) {
    return requestJson<{
      output: CoreOutput;
      user: User;
      board: BoardViews;
      simWhatsApp: SimulatedWhatsAppMessage[];
    }>('/whatsapp/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
