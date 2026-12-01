export type Channel = 'web' | 'call' | 'whatsapp_text' | 'whatsapp_voice';

export type Importance = 'normal' | 'important' | 'critical';

export type TaskStatus = 'pending' | 'done' | 'snoozed' | 'waiting_for_agent';

export type TaskType = 'personal' | 'agent';

export type LanguageTier = 'tested' | 'beta';

export type CardType =
  | 'task_confirmation'
  | 'batch_confirmation'
  | 'clarifying_question'
  | 'agent_approval'
  | 'agent_result'
  | 'weekly_summary';

export interface QuietHours {
  enabled: boolean;
  start: string; // HH:mm in Asia/Kolkata
  end: string;   // HH:mm in Asia/Kolkata
}

export type PlanTier = 'free' | 'trial' | 'student' | 'voice_pro' | 'power';

export type AuthProvider = 'google' | 'email' | 'whatsapp_phone';

export interface User {
  id: string;
  phone: string;
  phone_verified_at?: string | null;
  email?: string | null;
  email_verified_at?: string | null;
  timezone: string;
  plan_tier: PlanTier;
  name: string;
  language: string;
  primary_channel: Channel;
  fallback_channel: Channel;
  whatsapp_opt_in: boolean;
  last_whatsapp_inbound_at: string | null;
  quiet_hours: QuietHours;
  consent_given: boolean;
  consent_given_at: string | null;
}

export interface UserIdentity {
  id: string;
  user_id: string;
  provider: AuthProvider;
  identifier: string;
  verified_at: string;
  created_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  title: string;
  note: string;
  language: string;
  due_at: string | null;
  importance: Importance;
  status: TaskStatus;
  type: TaskType;
  created_at: string;
  snoozed_until: string | null;
  last_reminded_at: string | null;
  next_reminder_at?: string | null;
  reminder_count: number;
  awaiting_keep_confirm?: boolean;
}

export interface ReminderLog {
  id: string;
  task_id: string;
  user_id: string;
  channel: string;
  sent_at: string;
  acknowledged_at: string | null;
  action: string | null;
  escalation_step: number;
  status: 'sent' | 'needs_template' | 'suppressed_quiet_hours' | 'acknowledged';
}

export interface AgentJob {
  id: string;
  task_id: string;
  agent_id: string;
  target_folder: string;
  approved_by: string;
  approved_at: string;
  status: 'running' | 'completed' | 'failed';
  result_summary: string;
  created_at: string;
}

export interface ExtractionResult {
  title: string;
  due_at: string | null;
  importance: Importance;
  language: string;
  note: string;
  type: TaskType;
  missing_fields: Array<'due_at' | 'importance'>;
  agent_id?: string;
  target_folder?: string;
  extraction_source: 'llm' | 'local-fallback';
}

export interface A2uiV1Envelope {
  version: '1.0';
  createSurface?: {
    surfaceId: string;
    catalogId: string;
  };
  updateComponents?: {
    surfaceId: string;
    components: Array<Record<string, unknown>>;
  };
  updateDataModel?: {
    surfaceId: string;
    path: string;
    value: Record<string, unknown>;
  };
}

export interface CardButtonSpec {
  id: string;
  label: string;
  voiceWord: string;
  actionName: string;
  variant: 'primary' | 'secondary' | 'danger';
  context?: Record<string, unknown>;
}

export interface CueCardPayload {
  surfaceId: string;
  cardType: CardType;
  spokenLine: string;
  language: string;
  languageTier: LanguageTier;
  messages: A2uiV1Envelope[];
  fallbackData: {
    title: string;
    subtitle?: string;
    taskId?: string;
    due_at?: string | null;
    importance?: Importance;
    type?: TaskType;
    agentId?: string;
    targetFolder?: string;
    question?: string;
    summaryItems?: Array<{ label: string; value: string }>;
    batchItems?: Array<{
      id: string;
      title: string;
      due_at: string | null;
      importance: Importance;
      language: string;
      note: string;
      type: TaskType;
      selected: boolean;
    }>;
    resultText?: string;
    buttons: CardButtonSpec[];
  };
}

export interface PendingSession {
  user_id: string;
  mode:
    | 'idle'
    | 'awaiting_followup'
    | 'awaiting_confirmation'
    | 'awaiting_agent_approval'
    | 'awaiting_consent'
    | 'awaiting_delete_confirm';
  draft?: ExtractionResult;
  pending_task_id?: string;
  pending_card?: CueCardPayload;
  followup_asked?: boolean;
  updated_at: string;
}

export interface CoreInput {
  userId: string;
  channel: Channel;
  text: string;
  languageHint?: string;
  action?: {
    name: string;
    context?: Record<string, unknown>;
    source?: 'tap' | 'voice' | 'whatsapp';
  };
}

export interface CoreOutput {
  replyText: string;
  spokenLine: string;
  language: string;
  languageTier: LanguageTier;
  cards: CueCardPayload[];
  taskChanges: {
    created?: Task[];
    updated?: Task[];
    deletedAll?: boolean;
  };
  consentRequired?: boolean;
  deletedData?: boolean;
}

export interface SimulatedWhatsAppMessage {
  id: string;
  user_id: string;
  direction: 'inbound' | 'outbound';
  message_type: 'text' | 'voice_note';
  text: string;
  status: 'delivered' | 'needs_template' | 'received';
  created_at: string;
}
