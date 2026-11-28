'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { startAudioClipRecorder } from '@/adapters/audioRecorder';
import { startCallModeLoop, type CallModeController } from '@/adapters/callMode';
import {
  getSpeechSupportStatus,
  listenOnce,
  requestBrowserNotificationPermission,
  showCueBrowserNotification,
  speakText,
} from '@/adapters/webVoice';
import { AuthPanel } from '@/components/AuthPanel';
import { DynamicCard } from '@/components/cards/DynamicCard';
import { WisprDictationPad } from '@/components/WisprDictationPad';
import type { ActiveReminderAlert } from '@/demo/reminders';
import { cueifyClient, type EnvStatus, type PlansResponse } from '@/lib/apiClient';
import type { BoardViews } from '@/shared/board-types';
import { formatDueHuman, getLanguageTier } from '@/shared/language';
import type {
  AgentJob,
  CoreOutput,
  CueCardPayload,
  ReminderLog,
  SimulatedWhatsAppMessage,
  Task,
  User,
} from '@/shared/types';

const LANGUAGE_OPTIONS = [
  { code: 'hi-IN', label: 'Hindi / Hinglish (Tested)' },
  { code: 'en-IN', label: 'English (India, Tested)' },
  { code: 'te-IN', label: 'Telugu (Beta)' },
  { code: 'ta-IN', label: 'Tamil (Beta)' },
];

export default function CueHomePage() {
  const [user, setUser] = useState<User | null>(null);
  const userId = user?.id ?? 'demo-student';
  const [board, setBoard] = useState<BoardViews>({
    pending: [],
    dueThisWeek: [],
    done: [],
    waitingForAgent: [],
    overdue: [],
  });
  const [reminderLogs, setReminderLogs] = useState<ReminderLog[]>([]);
  const [agentJobs, setAgentJobs] = useState<AgentJob[]>([]);
  const [simWhatsApp, setSimWhatsApp] = useState<SimulatedWhatsAppMessage[]>([]);
  const [envStatus, setEnvStatus] = useState<EnvStatus>({
    mode: cueifyClient.isRemoteServer() ? 'server' : 'local-demo',
    llmConfigured: false,
    sarvamConfigured: false,
    googleOAuthConfigured: false,
    whatsappConfigured: false,
    bridgeConfigured: false,
  });

  const [selectedLang, setSelectedLang] = useState('hi-IN');
  const selectedLangRef = useRef(selectedLang);
  selectedLangRef.current = selectedLang;
  const [activeTab, setActiveTab] = useState<'pending' | 'dueThisWeek' | 'done'>('pending');
  const [activePanel, setActivePanel] = useState<'board' | 'whatsapp' | 'settings'>('board');

  const [isListening, setIsListening] = useState(false);
  const [useSarvamVoice, setUseSarvamVoice] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [plansData, setPlansData] = useState<PlansResponse | null>(null);
  const [assistantReply, setAssistantReply] = useState<string>(
    'Tap the mic, or dictate multiple tasks at once in the Wispr Flow Pad below.'
  );
  const [voiceWarning, setVoiceWarning] = useState<string | null>(null);
  const [activeCards, setActiveCards] = useState<CueCardPayload[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<ActiveReminderAlert[]>([]);
  const [callState, setCallState] = useState<'idle' | 'speaking' | 'listening' | 'processing' | 'ended'>('idle');
  const [waSimInput, setWaSimInput] = useState('');
  const [waSimType, setWaSimType] = useState<'text' | 'voice_note'>('text');

  const cancelListenRef = useRef<(() => void) | null>(null);
  const callControllerRef = useRef<CallModeController | null>(null);

  const [speechSupport, setSpeechSupport] = useState<{
    sttSupported: boolean;
    ttsSupported: boolean;
  }>({ sttSupported: true, ttsSupported: true });

  useEffect(() => {
    const s = getSpeechSupportStatus();
    setSpeechSupport({ sttSupported: s.sttSupported, ttsSupported: s.ttsSupported });
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const data = await cueifyClient.getState('demo-student');
      setUser(data.user);
      setBoard(data.board);
      setReminderLogs(data.reminderLogs);
      setAgentJobs(data.agentJobs);
      setSimWhatsApp(data.simWhatsApp);
      if (data.envStatus) setEnvStatus(data.envStatus);
      if (data.user?.language) setSelectedLang(data.user.language);
      void cueifyClient
        .getPlans(data.user.id)
        .then((p) => setPlansData(p))
        .catch(() => {});
    } catch {
      // Unauthenticated in remote server mode -> clear user so AuthPanel shows
      if (cueifyClient.isRemoteServer()) {
        setUser(null);
      }
    }
  }, []);

  const speakWithNotice = useCallback(
    (line: string, lang: string) => {
      const result = speakText(line, lang);
      if (result.missingVoice) {
        setVoiceWarning(
          `Your browser/phone has no TTS voice installed for ${lang}. Showing text reply instead.`
        );
      } else {
        setVoiceWarning(null);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    let unsub: (() => void) | undefined;

    void (async () => {
      await cueifyClient.completeGoogleExchangeIfPresent();
      if (!active) return;
      await fetchState();
    })();

    return () => {
      active = false;
      unsub?.();
      cancelListenRef.current?.();
      callControllerRef.current?.stop();
    };
  }, [fetchState]);

  useEffect(() => {
    if (!cueifyClient.isRemoteServer() || !user) return;
    let cancelled = false;
    let unsub = () => {};
    void cueifyClient
      .subscribeEvents((ev) => {
        if (ev.type === 'board_updated') {
          void fetchState();
        } else if (ev.type === 'reminder_alert') {
          const payload = ev.data as { alert?: ActiveReminderAlert };
          if (payload.alert) {
            setActiveAlerts((prev) => [payload.alert!, ...prev].slice(0, 5));
            speakWithNotice(payload.alert.spokenLine, selectedLangRef.current);
          }
        }
      })
      .then((cleanup) => {
        if (cancelled) cleanup();
        else unsub = cleanup;
      });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [fetchState, speakWithNotice, user]);

  const checkReminders = useCallback(async () => {
    if (cueifyClient.isRemoteServer() && !user) return;
    try {
      const data = await cueifyClient.tickReminders(userId);
      setBoard(data.board);
      setReminderLogs(data.reminderLogs);
      setSimWhatsApp(data.simWhatsApp);
      if (data.alerts && data.alerts.length > 0) {
        setActiveAlerts((prev) => {
          const existingIds = new Set(prev.map((a) => `${a.taskId}-${a.createdAt}`));
          const fresh = data.alerts.filter((a) => !existingIds.has(`${a.taskId}-${a.createdAt}`));
          return [...fresh, ...prev].slice(0, 5);
        });
        const first = data.alerts[0];
        if (first.channel === 'web_spoken' || first.channel === 'in_app_call_ring') {
          speakWithNotice(first.spokenLine, selectedLangRef.current);
        }
        if (first.channel === 'browser_notification' || first.channel === 'in_app_call_ring') {
          showCueBrowserNotification('Cueify Reminder', first.message);
        }
      }
    } catch {
      // keep UI responsive on transient tick error
    }
  }, [speakWithNotice, user, userId]);

  useEffect(() => {
    if (cueifyClient.isRemoteServer() && !user) return;
    const id = setInterval(() => {
      void checkReminders();
    }, 15000);
    return () => clearInterval(id);
  }, [checkReminders, user]);

  const sendToCore = useCallback(
    async (payload: {
      text?: string;
      channel?: 'web' | 'call';
      action?: { name: string; context?: Record<string, unknown>; source?: 'tap' | 'voice' };
      silentSpeak?: boolean;
    }): Promise<CoreOutput | null> => {
      setIsSending(true);
      try {
        const data = await cueifyClient.sendMessage({
          userId,
          channel: payload.channel ?? 'web',
          text: payload.text ?? '',
          languageHint: selectedLang,
          action: payload.action,
        });
        if (data.user !== undefined) setUser(data.user);
        if (data.board) setBoard(data.board);
        if (data.reminderLogs) setReminderLogs(data.reminderLogs);
        if (data.agentJobs) setAgentJobs(data.agentJobs);
        if (data.simWhatsApp) setSimWhatsApp(data.simWhatsApp);

        setAssistantReply(data.output.replyText);
        setActiveCards(data.output.cards ?? []);

        if (data.output.deletedData) {
          setActiveAlerts([]);
          await fetchState();
        }

        if (!payload.silentSpeak && data.output.spokenLine) {
          speakWithNotice(data.output.spokenLine, data.output.language);
        }

        return data.output;
      } catch (err) {
        setAssistantReply(err instanceof Error ? err.message : 'Network hiccup. Please try again.');
        return null;
      } finally {
        setIsSending(false);
      }
    },
    [fetchState, selectedLang, speakWithNotice, userId]
  );

  const handleMicPress = () => {
    if (isListening) {
      cancelListenRef.current?.();
      setIsListening(false);
      return;
    }

    if (user && !user.consent_given) {
      speakWithNotice(
        'I only use your voice to manage tasks and never store raw audio. Tap Allow Voice to begin.',
        selectedLang
      );
      setAssistantReply(
        'Voice privacy consent needed: Cueify never stores raw audio. Tap "Allow Voice" below or say "Haan / Yes".'
      );
      return;
    }

    if (useSarvamVoice) {
      setIsListening(true);
      setAssistantReply('Recording for Sarvam HD Voice... Tap again to stop.');
      void startAudioClipRecorder({
        onStop: async (clip) => {
          setIsListening(false);
          setAssistantReply('Transcribing via Sarvam AI...');
          try {
            const stt = await cueifyClient.transcribeAudio({
              ...clip,
              languageHint: selectedLang,
            });
            void sendToCore({ text: stt.transcript, channel: 'web' });
          } catch (err) {
            setAssistantReply(err instanceof Error ? err.message : 'Sarvam STT unavailable.');
          }
        },
        onError: (friendly) => {
          setIsListening(false);
          setAssistantReply(friendly);
        },
      }).then((stopFn) => {
        cancelListenRef.current = stopFn;
      });
      return;
    }

    setIsListening(true);
    setAssistantReply('Listening (Basic Browser Mic)...');
    cancelListenRef.current = listenOnce({
      language: selectedLang,
      onResult: (transcript) => {
        setIsListening(false);
        void sendToCore({ text: transcript, channel: 'web' });
      },
      onError: (friendly) => {
        setIsListening(false);
        setAssistantReply(friendly);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });
  };

  const handleSyncWisprNotes = async () => {
    setIsSending(true);
    try {
      const res = await cueifyClient.syncWisprNotes();
      if (res.cards && res.cards.length > 0) {
        setActiveCards(res.cards);
        setAssistantReply(res.replyText || 'Imported tasks from Wispr Flow notes.');
      } else {
        setAssistantReply(res.message || 'No new notes found in Wispr Flow.');
      }
    } catch (err) {
      setAssistantReply(err instanceof Error ? err.message : 'Wispr MCP sync failed.');
    } finally {
      setIsSending(false);
    }
  };

  const handleToggleCallMode = () => {
    if (callState !== 'idle' && callState !== 'ended') {
      callControllerRef.current?.stop();
      setCallState('idle');
      return;
    }

    if (user && !user.consent_given) {
      setAssistantReply('Please give voice consent first before starting Call Mode.');
      return;
    }

    callControllerRef.current = startCallModeLoop({
      language: selectedLang,
      initialPrompt:
        selectedLang.startsWith('hi')
          ? 'Cue call mode shuru hai. Apna task ya sawal bolein. Band karne ke liye stop bolein.'
          : 'Cue call mode active. Tell me a task or ask a question. Say stop to end.',
      onUserUtterance: async (transcript) => {
        const out = await sendToCore({ text: transcript, channel: 'call', silentSpeak: true });
        return { spokenLine: out?.spokenLine || 'Done.' };
      },
      onStateChange: (s) => {
        setCallState(s === 'ended' ? 'idle' : s);
      },
      onError: (msg) => {
        setAssistantReply(msg);
        setCallState('idle');
      },
    });
  };

  const handleCardAction = (actionName: string, context: Record<string, unknown>) => {
    void sendToCore({
      action: { name: actionName, context, source: 'tap' },
      channel: 'web',
    });
  };

  const handleBoardTaskAck = async (taskId: string, actionName: 'mark_done' | 'snooze_task' | 'not_today' | 'keep_task') => {
    setActiveAlerts((prev) => prev.filter((a) => a.taskId !== taskId));
    await sendToCore({
      action: { name: actionName, context: { taskId }, source: 'tap' },
      channel: 'web',
    });
  };

  const updateSettings = async (patch: Record<string, unknown>) => {
    try {
      const data = await cueifyClient.updateSettings({ userId, ...patch });
      setUser(data.user);
    } catch {
      // ignore transient error
    }
  };

  const handleSendSimWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waSimInput.trim()) return;
    try {
      const data = await cueifyClient.simulateWhatsApp({
        userId,
        text: waSimInput.trim(),
        messageType: waSimType,
      });
      setUser(data.user);
      setBoard(data.board);
      setSimWhatsApp(data.simWhatsApp);
      setWaSimInput('');
      setAssistantReply(`WhatsApp reply: ${data.output.replyText}`);
    } catch {
      setAssistantReply('WhatsApp simulation failed.');
    }
  };

  const currentTasks =
    activeTab === 'pending' ? board.pending : activeTab === 'dueThisWeek' ? board.dueThisWeek : board.done;
  const langTier = getLanguageTier(selectedLang);

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 pb-16 pt-4">
      {/* Header */}
      <header className="mb-4 flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">Cueify</h1>
            <span
              data-testid="runtime-mode-badge"
              className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700"
            >
              {envStatus.mode === 'server' ? 'Server Connected' : 'Zero-Key Demo'}
            </span>
          </div>
          <p className="text-xs font-medium text-slate-500">Say it once. Cueify remembers.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Language"
            value={selectedLang}
            onChange={(e) => {
              const lang = e.target.value;
              setSelectedLang(lang);
              void updateSettings({ language: lang });
            }}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
          {langTier === 'beta' && (
            <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-900">
              Beta
            </span>
          )}
        </div>
      </header>

      {/* Top Navigation */}
      <nav className="mb-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setActivePanel('board')}
          className={`min-h-[44px] rounded-xl px-3 text-sm font-bold ${
            activePanel === 'board'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-300 bg-white text-slate-800'
          }`}
        >
          Voice &amp; Board
        </button>
        <button
          type="button"
          onClick={() => setActivePanel('whatsapp')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold ${
            activePanel === 'whatsapp'
              ? 'bg-emerald-700 text-white'
              : 'border border-slate-300 bg-white text-slate-800'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>WhatsApp</span>
        </button>
        <button
          type="button"
          onClick={() => setActivePanel('settings')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold ${
            activePanel === 'settings'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-300 bg-white text-slate-800'
          }`}
        >
          <Settings className="h-4 w-4" />
          <span>Settings</span>
        </button>
      </nav>

      {/* Consent Banner */}
      {user && !user.consent_given && (
        <section
          data-testid="consent-banner"
          className="mb-4 rounded-2xl border-2 border-blue-700 bg-blue-50 p-4"
        >
          <p className="text-sm font-semibold text-blue-950">
            Privacy consent: Cue transcribes voice only to create and manage tasks. No raw audio is stored.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() =>
                void sendToCore({
                  action: { name: 'give_consent', context: {}, source: 'tap' },
                  channel: 'web',
                })
              }
              className="min-h-[44px] flex-1 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800"
            >
              Allow Voice &amp; Start
            </button>
            <button
              type="button"
              onClick={() =>
                speakWithNotice(
                  'I only use your voice to create and manage tasks and never store raw audio. Tap Allow Voice to begin.',
                  selectedLang
                )
              }
              className="min-h-[44px] rounded-xl border border-blue-300 bg-white px-3 text-xs font-bold text-blue-900"
            >
              <Volume2 className="inline h-4 w-4" /> Hear
            </button>
          </div>
        </section>
      )}

      {/* Active Reminder Alerts / Critical Call Ring */}
      {activeAlerts.length > 0 && (
        <section className="mb-4 space-y-2" data-testid="reminder-alerts">
          {activeAlerts.map((alert) => (
            <div
              key={`${alert.taskId}-${alert.createdAt}`}
              className={`rounded-2xl border-2 p-4 shadow-sm ${
                alert.channel === 'in_app_call_ring'
                  ? 'border-red-700 bg-red-50'
                  : 'border-amber-600 bg-amber-50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-red-800">
                    {alert.channel === 'in_app_call_ring' ? 'Critical Call Ring' : `Reminder (${alert.importance})`}
                  </span>
                  <p className="mt-1 text-base font-bold text-slate-900">{alert.message}</p>
                  {alert.needsTemplate && (
                    <p className="mt-1 text-xs font-semibold text-red-700">
                      WhatsApp blocked (needs template outside 24h window).
                    </p>
                  )}
                </div>
                <Bell className="h-5 w-5 shrink-0 text-amber-700" />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleBoardTaskAck(alert.taskId, 'mark_done')}
                  className="min-h-[40px] rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={() => void handleBoardTaskAck(alert.taskId, 'snooze_task')}
                  className="min-h-[40px] rounded-xl bg-slate-900 px-3 text-xs font-bold text-white"
                >
                  Snooze 30m
                </button>
                <button
                  type="button"
                  onClick={() => void handleBoardTaskAck(alert.taskId, 'not_today')}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
                >
                  Not today
                </button>
                {alert.stillNeedCheck && (
                  <button
                    type="button"
                    onClick={() => void handleBoardTaskAck(alert.taskId, 'keep_task')}
                    className="min-h-[40px] rounded-xl border border-blue-400 bg-blue-100 px-3 text-xs font-bold text-blue-900"
                  >
                    Yes, keep
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {activePanel === 'board' && (
        <>
          {/* Voice Capture Hero */}
          <section className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            {!speechSupport.sttSupported && (
              <p className="mb-3 rounded-xl bg-amber-50 p-2.5 text-xs font-semibold text-amber-900">
                Browser speech recognition is unavailable here. Use Chrome on Android/Desktop for mic capture, or type below.
              </p>
            )}
            {voiceWarning && (
              <p className="mb-3 rounded-xl bg-amber-50 p-2.5 text-xs font-semibold text-amber-900">
                {voiceWarning}
              </p>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleMicPress}
                disabled={isSending}
                data-testid="mic-button"
                className={`flex min-h-[64px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-base font-extrabold shadow-sm transition ${
                  isListening
                    ? 'bg-red-600 text-white'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                {isListening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
                <span>{isListening ? 'Listening... Tap to Stop' : 'Tap & Speak'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleCallMode}
                title="In-app Call Mode (hands-free)"
                className={`flex min-h-[64px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-bold ${
                  callState !== 'idle'
                    ? 'bg-red-700 text-white'
                    : 'border-2 border-slate-300 bg-slate-50 text-slate-900'
                }`}
              >
                {callState !== 'idle' ? <PhoneOff className="h-5 w-5" /> : <Phone className="h-5 w-5" />}
                <span className="hidden sm:inline">
                  {callState !== 'idle' ? `End (${callState})` : 'Call Mode'}
                </span>
              </button>
            </div>

            {/* Spoken / Assistant Reply */}
            <div className="mt-3 rounded-xl bg-slate-100 p-3">
              <div className="flex items-start justify-between gap-2">
                <p data-testid="assistant-reply" className="text-sm font-semibold text-slate-900">
                  {assistantReply}
                </p>
                <button
                  type="button"
                  aria-label="Speak reply"
                  onClick={() => speakWithNotice(assistantReply, selectedLang)}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Voice Engine Toggle + Quick Voice Shortcuts */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void sendToCore({ text: 'Is hafte kya baaki hai?', channel: 'web' })}
                  className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Is hafte kya baaki hai?
                </button>
                <button
                  type="button"
                  onClick={() => void sendToCore({ text: 'Weekly summary batao', channel: 'web' })}
                  className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Weekly summary
                </button>
                <button
                  type="button"
                  onClick={() => void checkReminders()}
                  className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Check due reminders
                </button>
              </div>
              <button
                type="button"
                onClick={() => setUseSarvamVoice((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                  useSarvamVoice
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                {useSarvamVoice ? 'Mic: Sarvam HD' : 'Mic: Browser (Basic)'}
              </button>
            </div>

            <WisprDictationPad
              disabled={isSending}
              isRemoteServer={envStatus.mode === 'server'}
              wisprConnected={plansData?.wisprConnected}
              onSubmitDictation={async (val) => Boolean(await sendToCore({ text: val, channel: 'web' }))}
              onSyncWisprNotes={() => void handleSyncWisprNotes()}
            />
          </section>

          {/* A2UI Dynamic Cards */}
          {activeCards.length > 0 && (
            <section className="mb-4 space-y-3" data-testid="dynamic-cards-section">
              {activeCards.map((card) => (
                <DynamicCard
                  key={card.surfaceId}
                  card={card}
                  onAction={handleCardAction}
                  disabled={isSending}
                />
              ))}
            </section>
          )}

          {/* Task Board (Ordinary components, independent of A2UI) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex gap-2">
              {(
                [
                  { id: 'pending', label: `Pending (${board.pending.length})` },
                  { id: 'dueThisWeek', label: `Due this week (${board.dueThisWeek.length})` },
                  { id: 'done', label: `Done (${board.done.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] flex-1 rounded-xl px-2 text-xs font-bold ${
                    activeTab === tab.id
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {currentTasks.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No tasks in this view.</p>
            ) : (
              <ul className="space-y-3" data-testid="task-board-list">
                {currentTasks.map((task) => (
                  <li
                    key={task.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-base font-bold text-slate-900">{task.title}</h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                              task.importance === 'critical'
                                ? 'bg-red-100 text-red-900'
                                : task.importance === 'important'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {task.importance}
                          </span>
                          {task.status === 'waiting_for_agent' && (
                            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-purple-900">
                              Waiting for agent
                            </span>
                          )}
                          {task.type === 'agent' && task.status !== 'waiting_for_agent' && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-900">
                              Agent
                            </span>
                          )}
                          {getLanguageTier(task.language) === 'beta' && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              beta
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs font-medium text-slate-600">
                          <Clock className="mr-1 inline h-3.5 w-3.5" />
                          {formatDueHuman(task.due_at, selectedLang)}
                        </p>
                        <p className="mt-1.5 text-sm text-slate-700">{task.note}</p>
                      </div>
                    </div>

                    {task.status !== 'done' && (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleBoardTaskAck(task.id, 'mark_done')}
                          className="flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Done
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleBoardTaskAck(task.id, 'snooze_task')}
                          className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
                        >
                          Snooze 30m
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {/* WhatsApp Panel (Real Cloud API status + clearly labelled Simulation) */}
      {activePanel === 'whatsapp' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                WhatsApp {envStatus.whatsappConfigured ? '(Meta Cloud API)' : '(Simulation)'}
              </h2>
              <p className="text-xs text-slate-600">
                24-hour window:{' '}
                {user?.last_whatsapp_inbound_at
                  ? `Open (last message ${new Date(user.last_whatsapp_inbound_at).toLocaleTimeString()})`
                  : 'Closed — outbound reminders log "needs template" until user messages first.'}
              </p>
            </div>
            {!envStatus.whatsappConfigured && (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                Simulation
              </span>
            )}
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
            {simWhatsApp.length === 0 ? (
              <p className="text-center text-xs text-slate-500">
                No WhatsApp messages yet. Send an inbound message below to open the 24h window.
              </p>
            ) : (
              simWhatsApp.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                    m.direction === 'inbound'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : m.status === 'needs_template'
                        ? 'ml-auto border border-red-300 bg-red-50 text-red-900'
                        : 'ml-auto bg-emerald-700 text-white'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase opacity-75">
                    {m.direction} • {m.message_type} • {m.status}
                  </p>
                  <p>{m.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendSimWhatsApp} className="space-y-2">
            <div className="flex gap-2">
              <select
                value={waSimType}
                onChange={(e) => setWaSimType(e.target.value as 'text' | 'voice_note')}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold"
              >
                <option value="text">WhatsApp Text</option>
                <option value="voice_note">WhatsApp Voice Note (Transcript)</option>
              </select>
              <input
                type="text"
                value={waSimInput}
                onChange={(e) => setWaSimInput(e.target.value)}
                placeholder="Simulate incoming WhatsApp message (e.g. Kal subah milk lana hai)"
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-sm"
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white"
              >
                Send
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Safety rule: WhatsApp can create tasks and reply done/snooze, but cannot approve agent hand-offs.
            </p>
          </form>
        </section>
      )}

      {/* Settings, Privacy, Logs & Mock Plans */}
      {activePanel === 'settings' && (
        <section className="space-y-4">
          <AuthPanel
            isRemoteServer={envStatus.mode === 'server'}
            googleOAuthConfigured={envStatus.googleOAuthConfigured}
            user={user}
            onAuthenticated={() => void fetchState()}
          />
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-extrabold text-slate-900">Channels &amp; Quiet Hours</h2>
            <div className="space-y-3 text-sm">
              <label className="flex items-center justify-between gap-2">
                <span className="font-semibold">WhatsApp reminders opt-in</span>
                <input
                  type="checkbox"
                  checked={Boolean(user?.whatsapp_opt_in)}
                  onChange={(e) => void updateSettings({ whatsapp_opt_in: e.target.checked })}
                  className="h-5 w-5"
                />
              </label>

              <label className="flex items-center justify-between gap-2">
                <span className="font-semibold">Quiet hours (IST)</span>
                <input
                  type="checkbox"
                  checked={Boolean(user?.quiet_hours.enabled)}
                  onChange={(e) =>
                    void updateSettings({
                      quiet_hours: { ...user?.quiet_hours, enabled: e.target.checked },
                    })
                  }
                  className="h-5 w-5"
                />
              </label>

              {user?.quiet_hours.enabled && (
                <div className="flex gap-2">
                  <label className="flex-1 text-xs font-semibold">
                    Start
                    <input
                      type="time"
                      value={user.quiet_hours.start}
                      onChange={(e) =>
                        void updateSettings({
                          quiet_hours: { ...user.quiet_hours, start: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
                    />
                  </label>
                  <label className="flex-1 text-xs font-semibold">
                    End
                    <input
                      type="time"
                      value={user.quiet_hours.end}
                      onChange={(e) =>
                        void updateSettings({
                          quiet_hours: { ...user.quiet_hours, end: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
                    />
                  </label>
                </div>
              )}

              <button
                type="button"
                onClick={async () => {
                  const p = await requestBrowserNotificationPermission();
                  setAssistantReply(`Browser notification permission: ${p}`);
                }}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900"
              >
                Enable Browser Notifications
              </button>
            </div>
          </div>

          {/* Privacy & Delete My Data */}
          <div className="rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
            <h2 className="mb-2 flex items-center gap-1.5 text-base font-extrabold text-red-900">
              <ShieldAlert className="h-5 w-5" /> Privacy, Keys &amp; Data
            </h2>
            <ul className="mb-3 space-y-1 text-xs text-slate-700">
              <li>• LLM Extraction: {envStatus.llmConfigured ? 'Configured' : 'Key not set (using local deterministic parser)'}</li>
              <li>• Sarvam HD Voice: {envStatus.sarvamConfigured ? 'Configured' : 'Key not set (using Browser Speech)'}</li>
              <li>• Google OAuth: {envStatus.googleOAuthConfigured ? 'Configured' : 'Key not set (local guest mode)'}</li>
              <li>• WhatsApp Cloud API: {envStatus.whatsappConfigured ? 'Configured' : 'Key not set (Simulation active)'}</li>
              <li>• Raw audio retention: Never stored</li>
            </ul>
            <button
              type="button"
              data-testid="delete-my-data-btn"
              onClick={() => void sendToCore({ text: 'delete my data', channel: 'web' })}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800"
            >
              <Trash2 className="h-4 w-4" /> Delete My Data
            </button>
          </div>

          {/* Reminder Logs & Agent Jobs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-2 text-sm font-extrabold text-slate-900">Recent Reminder Logs ({reminderLogs.length})</h3>
            <ul className="max-h-36 space-y-1 overflow-y-auto text-xs text-slate-700">
              {reminderLogs.map((l) => (
                <li key={l.id} className="rounded bg-slate-50 px-2 py-1">
                  {l.channel} • {l.status} • {new Date(l.sent_at).toLocaleTimeString()}
                </li>
              ))}
            </ul>
            <h3 className="mb-2 mt-4 text-sm font-extrabold text-slate-900">Agent Audit Log ({agentJobs.length})</h3>
            <ul className="max-h-36 space-y-1 overflow-y-auto text-xs text-slate-700">
              {agentJobs.map((j) => (
                <li key={j.id} className="rounded bg-slate-50 px-2 py-1">
                  {j.agent_id} ({j.status}) approved by {j.approved_by}
                </li>
              ))}
            </ul>
          </div>

          {/* Plans Preview (Approximate, Payments Disabled) */}
          <div className="rounded-2xl border border-dashed border-slate-400 bg-slate-100 p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <Sparkles className="h-4 w-4 text-blue-700" /> Plans (Approx. Preview — Payments Disabled)
              </h3>
              <span className="rounded bg-slate-300 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-800">
                Preview
              </span>
            </div>
            {plansData && (
              <div className="mb-2 text-xs text-slate-700">
                <p className="font-semibold">
                  Usage: {plansData.usage.llmCallsToday} LLM today • {plansData.usage.sttSecondsMonth}s Sarvam STT this month
                </p>
                <ul className="mt-2 space-y-1">
                  {plansData.plans.map((p) => (
                    <li key={p.id} className="rounded-lg bg-white px-2.5 py-1.5">
                      <strong>{p.name}</strong> (₹{p.priceInrMonthly}/mo) — {p.tagline}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
