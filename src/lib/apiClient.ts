import type { ActiveReminderAlert } from '@/demo/reminders';
import type { AnalyticsReport } from '@/shared/analytics-types';
import type { BoardViews } from '@/shared/board-types';
import type {
  AgentJob,
  CoreOutput,
  CueCardPayload,
  ReminderLog,
  SimulatedWhatsAppMessage,
  Task,
  User,
} from '@/shared/types';

export interface EnvStatus {
  mode: 'server' | 'local-demo';
  llmConfigured: boolean;
  sarvamConfigured: boolean;
  wisprMcpConfigured?: boolean;
  googleOAuthConfigured: boolean;
  whatsappConfigured: boolean;
  bridgeConfigured: boolean;
}

export interface PlansResponse {
  paymentsEnabled: boolean;
  note: string;
  plans: Array<{
    id: string;
    name: string;
    priceInrMonthly: number;
    tagline: string;
    limits?: Record<string, number>;
  }>;
  currentPlan?: {
    id: string;
    name: string;
    limits?: Record<string, number>;
  };
  usage: { llmCallsToday: number; sttSecondsMonth: number; waTemplatesMonth: number; mcpCallsToday: number };
  wisprConnected: boolean;
}

export interface SystemVersionStatus {
  deployMode: 'docker' | 'local';
  autoUpdateRequested: boolean;
  updateInProgress: boolean;
  localSelfUpdateEnabled: boolean;
  canTriggerUpdate: boolean;
  lastUpdate: { updatedAt: string; status: string; message: string } | null;
  server: { currentSha: string; latestSha: string | null; updateAvailable: boolean; error?: string };
  web: { currentSha: string; latestSha: string | null; updateAvailable: boolean; error?: string };
  checkedAt: string;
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

const TOKEN_STORAGE_KEY = 'cueify_bearer_token';
const WA_POLL_SECRET_KEY = 'cueify_wa_poll_secret';

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_CUEIFY_API_URL || '').trim().replace(/\/$/, '');
}

function getBearerToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setBearerToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  if (!base) return `/api/demo${path}`;
  return `${base}/api${path}`;
}

function buildAuthUrl(path: string): string {
  const base = getApiBaseUrl();
  return `${base}/auth${path}`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const base = getApiBaseUrl();
  const bearer = base ? getBearerToken() : null;
  const res = await fetch(url, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(25_000),
    credentials: base ? 'include' : 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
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

  getGoogleAuthUrl(): string | null {
    const base = getApiBaseUrl();
    return base ? buildAuthUrl('/google') : null;
  },

  async getAuthMe(): Promise<{ authenticated: boolean; requireAuth: boolean; user: User | null }> {
    if (!getApiBaseUrl()) {
      return { authenticated: false, requireAuth: false, user: null };
    }
    return requestJson(buildAuthUrl('/me'), { cache: 'no-store' });
  },

  startEmailOtp(email: string) {
    return requestJson<{ challengeId: string; expiresAt: string; delivery: string }>(
      buildAuthUrl('/email/start'),
      { method: 'POST', body: JSON.stringify({ email }) }
    );
  },

  async verifyEmailOtp(challengeId: string, code: string) {
    const res = await requestJson<{ ok: boolean; user: User; token?: string }>(
      buildAuthUrl('/email/verify'),
      { method: 'POST', body: JSON.stringify({ challengeId, code }) }
    );
    if (res.token) setBearerToken(res.token);
    return res;
  },

  startPhoneOtp(phone: string) {
    return requestJson<{ challengeId: string; phone: string; expiresAt: string; delivery: string }>(
      buildAuthUrl('/phone/start'),
      { method: 'POST', body: JSON.stringify({ phone }) }
    );
  },

  async verifyPhoneOtp(challengeId: string, code: string) {
    const res = await requestJson<{ ok: boolean; user: User; token?: string }>(
      buildAuthUrl('/phone/verify'),
      { method: 'POST', body: JSON.stringify({ challengeId, code }) }
    );
    if (res.token) setBearerToken(res.token);
    return res;
  },

  async startWhatsAppAuth(mode: 'link' | 'login') {
    const res = await requestJson<{
      challengeId: string;
      code: string;
      pollSecret?: string;
      whatsappLink: string | null;
      expiresAt: string;
    }>(buildAuthUrl('/whatsapp/start'), { method: 'POST', body: JSON.stringify({ mode }) });
    if (typeof window !== 'undefined' && res.pollSecret) {
      window.sessionStorage.setItem(WA_POLL_SECRET_KEY, res.pollSecret);
    }
    return res;
  },

  async pollWhatsAppAuth(challengeId: string) {
    const pollSecret =
      typeof window !== 'undefined' ? window.sessionStorage.getItem(WA_POLL_SECRET_KEY) || undefined : undefined;
    const res = await requestJson<{ verified: boolean; user?: User; token?: string }>(
      buildAuthUrl('/whatsapp/poll'),
      { method: 'POST', body: JSON.stringify({ challengeId, pollSecret }) }
    );
    if (res.verified) {
      if (typeof window !== 'undefined') window.sessionStorage.removeItem(WA_POLL_SECRET_KEY);
      if (res.token) setBearerToken(res.token);
    }
    return res;
  },

  async completeGoogleExchangeIfPresent(): Promise<boolean> {
    if (typeof window === 'undefined' || !getApiBaseUrl()) return false;
    const hash = window.location.hash;
    if (!hash.includes('oauth_challenge=')) return false;
    const params = new URLSearchParams(hash.slice(1));
    const challengeId = params.get('oauth_challenge');
    const exchangeCode = params.get('oauth_code');
    if (!challengeId || !exchangeCode) return false;

    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    try {
      const res = await requestJson<{ ok: boolean; token?: string }>(buildAuthUrl('/google/exchange'), {
        method: 'POST',
        body: JSON.stringify({ challengeId, exchangeCode }),
      });
      if (res.token) setBearerToken(res.token);
      return true;
    } catch {
      return false;
    }
  },

  async logout() {
    if (getApiBaseUrl()) {
      await requestJson(buildAuthUrl('/logout'), { method: 'POST', body: JSON.stringify({}) });
    }
    setBearerToken(null);
  },

  async subscribeEvents(onEvent: (event: { type: string; data: unknown }) => void): Promise<() => void> {
    const base = getApiBaseUrl();
    if (!base || typeof EventSource === 'undefined') return () => {};
    let ticketQuery = '';
    try {
      const t = await requestJson<{ ticket: string }>(buildApiUrl('/events/ticket'), {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (t.ticket) ticketQuery = `?ticket=${encodeURIComponent(t.ticket)}`;
    } catch {
      return () => {};
    }

    const es = new EventSource(`${base}/api/events${ticketQuery}`, { withCredentials: true });
    es.addEventListener('board_updated', (ev) => {
      try {
        onEvent({ type: 'board_updated', data: JSON.parse((ev as MessageEvent).data) });
      } catch {
        onEvent({ type: 'board_updated', data: {} });
      }
    });
    es.addEventListener('reminder_alert', (ev) => {
      try {
        onEvent({ type: 'reminder_alert', data: JSON.parse((ev as MessageEvent).data) });
      } catch {
        // ignore
      }
    });
    return () => es.close();
  },

  async getState(userId: string): Promise<AppStateResponse> {
    const data = await requestJson<AppStateResponse>(
      buildApiUrl(`/state?userId=${encodeURIComponent(userId)}`),
      { cache: 'no-store' }
    );
    return {
      ...data,
      envStatus: {
        mode: getApiBaseUrl() ? 'server' : 'local-demo',
        llmConfigured: Boolean(data.envStatus?.llmConfigured),
        sarvamConfigured: Boolean(data.envStatus?.sarvamConfigured),
        wisprMcpConfigured: Boolean(data.envStatus?.wisprMcpConfigured),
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
    }>(buildApiUrl('/message'), {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSettings(payload: Record<string, unknown>) {
    return requestJson<{ user: User }>(buildApiUrl('/settings'), {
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
    }>(buildApiUrl('/reminders/tick'), {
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
    }>(buildApiUrl('/whatsapp/simulate'), {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  transcribeAudio(payload: {
    audioBase64: string;
    mimeType: string;
    durationSeconds: number;
    languageHint: string;
  }) {
    return requestJson<{ transcript: string; provider: string; language: string }>(
      buildApiUrl('/stt'),
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },

  getPlans(userId: string) {
    return requestJson<PlansResponse>(buildApiUrl(`/plans?userId=${encodeURIComponent(userId)}`), {
      cache: 'no-store',
    });
  },

  getAnalytics(userId: string) {
    return requestJson<AnalyticsReport>(buildApiUrl(`/analytics?userId=${encodeURIComponent(userId)}`), {
      cache: 'no-store',
    });
  },

  syncWisprNotes() {
    return requestJson<{
      synced: boolean;
      source: string;
      message?: string;
      cards: CueCardPayload[];
      replyText?: string;
    }>(buildApiUrl('/wispr/sync'), {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  saveWisprToken(accessToken: string) {
    return requestJson<{ ok: boolean; connected: boolean }>(buildApiUrl('/wispr/token'), {
      method: 'POST',
      body: JSON.stringify({ accessToken }),
    });
  },

  deleteWisprToken() {
    return requestJson<{ ok: boolean; connected: boolean }>(buildApiUrl('/wispr/token'), {
      method: 'DELETE',
    });
  },

  getWisprOAuthStartUrl(): string {
    return buildApiUrl('/wispr/oauth/start');
  },

  getSystemVersion(refresh = false) {
    if (!this.isRemoteServer()) {
      return requestJson<SystemVersionStatus>(`/api/demo/version?refresh=${refresh ? '1' : '0'}`, {
        cache: 'no-store',
      });
    }
    const webSha = process.env.NEXT_PUBLIC_BUILD_SHA || '';
    const params = new URLSearchParams({
      refresh: refresh ? '1' : '0',
      webSha,
    });
    return requestJson<SystemVersionStatus>(buildApiUrl(`/system/version?${params.toString()}`), {
      cache: 'no-store',
    });
  },

  triggerSystemUpdate() {
    return requestJson<{ status: number; ok: boolean; mode: string; message: string }>(buildApiUrl('/system/update'), {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  subscribePush(subscription: { endpoint: string; keys: { p256dh: string; auth: string } }) {
    return requestJson<{ ok: boolean }>(buildApiUrl('/push/subscribe'), {
      method: 'POST',
      body: JSON.stringify(subscription),
    });
  },

  listMcpTokens() {
    return requestJson<{
      tokens: Array<{
        id: string;
        label: string;
        scopes: string;
        last_used_at: string | null;
        created_at: string;
      }>;
    }>(buildApiUrl('/mcp/tokens'), { cache: 'no-store' });
  },

  createMcpToken(label: string) {
    return requestJson<{
      tokenRecord: { id: string; label: string; scopes: string; last_used_at: string | null; created_at: string };
      rawToken: string;
      mcpEndpoint: string;
    }>(buildApiUrl('/mcp/tokens'), {
      method: 'POST',
      body: JSON.stringify({ label }),
    });
  },

  deleteMcpToken(id: string) {
    return requestJson<{ ok: boolean }>(buildApiUrl(`/mcp/tokens/${encodeURIComponent(id)}`), {
      method: 'DELETE',
    });
  },
};
