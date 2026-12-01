'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Layers,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Send,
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
  subscribeBrowserWebPush,
} from '@/adapters/webVoice';
import { AuthPanel } from '@/components/AuthPanel';
import { TopNav } from '@/components/TopNav';
import { WisprDictationPad } from '@/components/WisprDictationPad';
import { DynamicCard } from '@/components/cards/DynamicCard';
import type { ActiveReminderAlert } from '@/demo/reminders';
import { cueifyClient, type EnvStatus, type PlansResponse, type SystemVersionStatus } from '@/lib/apiClient';
import type { BoardViews } from '@/shared/board-types';
import { formatDueHuman, getLanguageTier } from '@/shared/language';
import type {
  AgentJob,
  CoreOutput,
  CueCardPayload,
  ReminderLog,
  SimulatedWhatsAppMessage,
  User,
} from '@/shared/types';

const LANGUAGE_OPTIONS = [
  { code: 'hi-IN', label: 'Hindi / Hinglish (Tested)' },
  { code: 'en-IN', label: 'English (India, Tested)' },
  { code: 'te-IN', label: 'Telugu (Beta)' },
  { code: 'ta-IN', label: 'Tamil (Beta)' },
];

export function HomeWorkspace() {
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
    wisprMcpConfigured: false,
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
  const [wisprTokenInput, setWisprTokenInput] = useState('');
  const [wisprStatusMsg, setWisprStatusMsg] = useState<string | null>(null);
  const [mcpTokens, setMcpTokens] = useState<
    Array<{ id: string; label: string; scopes: string; last_used_at: string | null; created_at: string }>
  >([]);
  const [mcpLabelInput, setMcpLabelInput] = useState('Claude / Cursor Agent');
  const [newMcpSecret, setNewMcpSecret] = useState<{ rawToken: string; mcpEndpoint: string } | null>(null);
  const [mcpMsg, setMcpMsg] = useState<string | null>(null);
  const [versionInfo, setVersionInfo] = useState<SystemVersionStatus | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateStatusMsg, setUpdateStatusMsg] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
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
  const micCancelledRef = useRef(false);
  const callControllerRef = useRef<CallModeController | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  const prevEffectUserIdRef = useRef<string | undefined>(undefined);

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
      const nextUserId = data.user?.id ?? null;
      const switchedUser = prevUserIdRef.current !== null && prevUserIdRef.current !== nextUserId;
      prevUserIdRef.current = nextUserId;

      if (switchedUser) {
        setBoard({ pending: [], dueThisWeek: [], done: [], waitingForAgent: [], overdue: [] });
        setReminderLogs([]);
        setAgentJobs([]);
        setSimWhatsApp([]);
        setActiveCards([]);
        setActiveAlerts([]);
        setWisprTokenInput('');
        setPlansData(null);
        setMcpTokens([]);
        setNewMcpSecret(null);
        setMcpMsg(null);
        setWisprStatusMsg(null);
        setVersionInfo(null);
        setUpdateStatusMsg(null);
      }

      setUser(data.user);
      setBoard(data.board);
      setReminderLogs(data.reminderLogs);
      setAgentJobs(data.agentJobs);
      setSimWhatsApp(data.simWhatsApp);
      if (data.envStatus) setEnvStatus(data.envStatus);
      if (data.user?.language) setSelectedLang(data.user.language);
      void cueifyClient
        .getPlans(data.user.id)
        .then((p) => {
          if (prevUserIdRef.current === nextUserId) setPlansData(p);
        })
        .catch(() => {
          if (prevUserIdRef.current === nextUserId) setPlansData(null);
        });
      if (cueifyClient.isRemoteServer()) {
        void cueifyClient
          .listMcpTokens()
          .then((res) => {
            if (prevUserIdRef.current === nextUserId) setMcpTokens(res.tokens);
          })
          .catch(() => {
            if (prevUserIdRef.current === nextUserId) setMcpTokens([]);
          });
      }
      void cueifyClient
        .getSystemVersion(false)
        .then((v) => {
          if (prevUserIdRef.current === nextUserId) setVersionInfo(v);
        })
        .catch(() => {});
    } catch {
      if (cueifyClient.isRemoteServer()) {
        prevUserIdRef.current = null;
        setUser(null);
        setBoard({ pending: [], dueThisWeek: [], done: [], waitingForAgent: [], overdue: [] });
        setReminderLogs([]);
        setAgentJobs([]);
        setSimWhatsApp([]);
        setActiveCards([]);
        setActiveAlerts([]);
        setWisprTokenInput('');
        setPlansData(null);
        setMcpTokens([]);
        setNewMcpSecret(null);
        setMcpMsg(null);
        setWisprStatusMsg(null);
        setVersionInfo(null);
        setUpdateStatusMsg(null);
      }
    }
  }, []);

  useEffect(() => {
    const prev = prevEffectUserIdRef.current;
    const next = user?.id;
    prevEffectUserIdRef.current = next;

    setNewMcpSecret(null);
    if ((prev && !next) || (prev && next && prev !== next)) {
      setMcpMsg(null);
      setWisprStatusMsg(null);
      setUpdateStatusMsg(null);
    }
    if (!next) {
      setPlansData(null);
      setMcpTokens([]);
      if (cueifyClient.isRemoteServer()) {
        setVersionInfo(null);
      }
    }
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const wisprParam = url.searchParams.get('wispr');
    if (!wisprParam) return;
    const reason = url.searchParams.get('reason') || '';
    url.searchParams.delete('wispr');
    url.searchParams.delete('reason');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);

    setActivePanel('settings');
    if (wisprParam === 'connected') {
      setWisprStatusMsg('Wispr Flow MCP connected via OAuth! Click Sync Notes in your Voice Pad anytime.');
      setAssistantReply('Wispr Flow account linked via OAuth! You can sync your Wispr notes cleanly now.');
    } else {
      const reasonMap: Record<string, string> = {
        auth_required: 'Sign in above first, then tap Connect Wispr Flow.',
        access_denied: 'Wispr Flow authorization was cancelled.',
        oauth_discovery_failed: 'Could not reach Wispr Flow OAuth endpoints right now. You can paste a manual token below.',
        expired_state: 'OAuth link expired. Please tap Connect Wispr Flow again.',
        invalid_state: 'OAuth security check failed. Please retry Connect Wispr Flow.',
        account_mismatch: 'Signed-in Cueify account changed during login. Retry Connect Wispr Flow.',
      };
      setWisprStatusMsg(reasonMap[reason] || 'Could not complete Wispr Flow OAuth login. Use manual token paste below as fallback.');
    }
  }, []);

  const speakWithNotice = useCallback((line: string, lang: string) => {
    const result = speakText(line, lang);
    if (result.missingVoice) {
      setVoiceWarning(
        `Your browser/phone has no TTS voice installed for ${lang}. Showing text reply instead.`
      );
    } else {
      setVoiceWarning(null);
    }
  }, []);

  useEffect(() => {
    let active = true;

    void (async () => {
      await cueifyClient.completeGoogleExchangeIfPresent();
      if (!active) return;
      await fetchState();
    })();

    return () => {
      active = false;
      micCancelledRef.current = true;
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
          setNewMcpSecret(null);
          setMcpTokens([]);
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
      micCancelledRef.current = true;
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
        'Voice privacy consent needed: Cueify never stores raw audio. Tap “Allow Voice & Start” or say “Haan / Yes”.'
      );
      return;
    }

    micCancelledRef.current = false;

    if (useSarvamVoice) {
      setIsListening(true);
      setAssistantReply('Recording for Sarvam HD Voice… Tap again to stop.');
      void startAudioClipRecorder({
        onStop: async (clip) => {
          setIsListening(false);
          setAssistantReply('Transcribing via Sarvam AI…');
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
        if (micCancelledRef.current) {
          stopFn();
        } else {
          cancelListenRef.current = stopFn;
        }
      });
      return;
    }

    setIsListening(true);
    setAssistantReply('Listening (Browser Mic)…');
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

  const handleSaveWisprToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wisprTokenInput.trim()) return;
    setWisprStatusMsg(null);
    try {
      await cueifyClient.saveWisprToken(wisprTokenInput.trim());
      setWisprTokenInput('');
      setWisprStatusMsg('Wispr Flow OAuth token encrypted and saved. Tap “Sync Wispr Notes” to import.');
      await fetchState();
    } catch (err) {
      setWisprStatusMsg(err instanceof Error ? err.message : 'Could not save Wispr token.');
    }
  };

  const handleDisconnectWispr = async () => {
    setWisprStatusMsg(null);
    try {
      await cueifyClient.deleteWisprToken();
      setWisprStatusMsg('Wispr Flow token removed from your account.');
      await fetchState();
    } catch (err) {
      setWisprStatusMsg(err instanceof Error ? err.message : 'Could not remove Wispr token.');
    }
  };

  const handleCreateMcpToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpLabelInput.trim()) return;
    setMcpMsg(null);
    try {
      const res = await cueifyClient.createMcpToken(mcpLabelInput.trim());
      setNewMcpSecret({ rawToken: res.rawToken, mcpEndpoint: res.mcpEndpoint });
      setMcpTokens((prev) => [res.tokenRecord, ...prev]);
      setMcpMsg('New Cueify MCP token created. Copy it now—it is shown only once.');
    } catch (err) {
      setMcpMsg(err instanceof Error ? err.message : 'Could not create MCP token.');
    }
  };

  const handleRevokeMcpToken = async (id: string) => {
    setMcpMsg(null);
    try {
      await cueifyClient.deleteMcpToken(id);
      setMcpTokens((prev) => prev.filter((t) => t.id !== id));
      setNewMcpSecret(null);
      setMcpMsg('MCP token revoked.');
    } catch (err) {
      setMcpMsg(err instanceof Error ? err.message : 'Could not revoke MCP token.');
    }
  };

  const handleCheckUpdates = async () => {
    setUpdateBusy(true);
    setUpdateStatusMsg(null);
    try {
      const v = await cueifyClient.getSystemVersion(true);
      setVersionInfo(v);
      const anyUpdate = v.server.updateAvailable || v.web.updateAvailable;
      setUpdateStatusMsg(anyUpdate ? 'New commit detected on GitHub main.' : 'Running the latest build.');
    } catch (err) {
      setUpdateStatusMsg(err instanceof Error ? err.message : 'Could not check GitHub updates.');
    } finally {
      setUpdateBusy(false);
    }
  };

  const handleTriggerUpdate = async () => {
    setUpdateBusy(true);
    setUpdateStatusMsg(null);
    try {
      const res = await cueifyClient.triggerSystemUpdate();
      setUpdateStatusMsg(res.message);
      const v = await cueifyClient.getSystemVersion(false);
      setVersionInfo(v);
    } catch (err) {
      setUpdateStatusMsg(err instanceof Error ? err.message : 'Could not start update.');
    } finally {
      setUpdateBusy(false);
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

  const handleBoardTaskAck = async (
    taskId: string,
    actionName: 'mark_done' | 'snooze_task' | 'not_today' | 'keep_task'
  ) => {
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

  const scrollToWorkspace = useCallback(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    workspaceRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav
        mode={envStatus.mode}
        userEmail={user?.email}
        onJumpToWorkspace={scrollToWorkspace}
      />

      <main id="main-content" className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        {/* Cueify Editorial Hero Band */}
        <section aria-labelledby="hero-title" className="cue-hero-backdrop border-b border-slate-200/80 py-9 lg:py-12">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-blue-200/90 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-blue-900 shadow-xs sm:rounded-full sm:py-1 sm:text-xs">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
                <span>Voice-first task clarity for Hinglish, English, Telugu &amp; Tamil</span>
              </div>

              <h1
                id="hero-title"
                className="font-display max-w-[18ch] text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.08]"
              >
                Cueify turns Hinglish voice into calm execution.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-[17px]">
                Dictate messy multi-task notes with Wispr Flow or built-in voice. Verify editable confirmation cards
                before anything saves, and receive calm quiet-hours reminders across laptop and phone.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={scrollToWorkspace}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white shadow-xs transition-colors duration-150 hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Start Voice Capture</span>
                </button>

                <Link
                  href="/analysis"
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-900 shadow-xs transition-colors duration-150 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                >
                  <BarChart3 className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <span>Open Project Analysis</span>
                </Link>

                <a
                  href="#architecture"
                  className="inline-flex min-h-[46px] items-center gap-1 rounded-xl px-2.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                >
                  <span>How it works</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="grid max-w-md grid-cols-3 divide-x divide-slate-200 border-t border-slate-200/90 pt-4">
                <div className="pr-4">
                  <span className="tabular-nums font-display block text-xl font-extrabold text-slate-950">
                    {board.pending.length}
                  </span>
                  <span className="text-xs font-medium text-slate-500">Pending tasks</span>
                </div>
                <div className="px-4">
                  <span className="tabular-nums font-display block text-xl font-extrabold text-emerald-700">
                    {board.done.length}
                  </span>
                  <span className="text-xs font-medium text-slate-500">Completed</span>
                </div>
                <div className="pl-4">
                  <span className="font-display block text-xl font-extrabold text-blue-700">
                    {plansData?.wisprConnected ? 'Linked' : 'Ready'}
                  </span>
                  <span className="text-xs font-medium text-slate-500">Wispr Flow</span>
                </div>
              </div>
            </div>

            {/* Live Structured Extraction Preview Showcase */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <span className="text-xs font-semibold text-slate-500">Example capture flow</span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
                    A2UI v1.0 Preview
                  </span>
                </div>

                <div className="mt-3.5 rounded-2xl bg-slate-900 px-3.5 py-3 text-xs leading-relaxed text-slate-100">
                  <p className="text-[11px] font-medium text-slate-400">Spoken Hinglish input</p>
                  <p className="mt-1 font-medium text-white">
                    &ldquo;Kal shaam DBMS assignment submit karna hai, bahut zaroori&rdquo;
                  </p>
                </div>

                <div className="my-2.5 flex justify-center">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500">
                    <ArrowRight className="h-3.5 w-3.5 rotate-90" aria-hidden="true" />
                  </span>
                </div>

                <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-sm font-extrabold text-slate-950">Submit DBMS assignment</p>
                      <p className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-600">
                        <Clock className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Tomorrow, 6:00 PM IST</span>
                      </p>
                    </div>
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-900">
                      Critical
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-blue-200/60 pt-2.5 text-[11px] font-semibold text-slate-600">
                    <span>Confirm via tap or say &ldquo;Haan&rdquo;</span>
                    <button
                      type="button"
                      onClick={scrollToWorkspace}
                      className="rounded-lg bg-blue-700 px-2.5 py-1 font-bold text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                    >
                      Try Live
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Main Interactive Studio Workspace */}
        <section
          ref={workspaceRef}
          id="workspace"
          aria-label="Interactive Cueify Workspace"
          className="scroll-mt-20 pt-8"
        >
          <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* LEFT 5 COLS: Midnight Recording Booth */}
            <div className="min-w-0 space-y-4 lg:col-span-5 lg:sticky lg:top-20">
              <div className="rounded-3xl border border-slate-800 bg-[#0B1221] p-5 text-white shadow-md">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      aria-hidden="true"
                      className="flex h-9 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5"
                    >
                      {[
                        { h: 'h-3', delay: '0ms' },
                        { h: 'h-5', delay: '140ms' },
                        { h: 'h-6', delay: '280ms' },
                        { h: 'h-4', delay: '180ms' },
                        { h: 'h-3', delay: '90ms' },
                      ].map((bar, i) => (
                        <span
                          key={i}
                          style={{ animationDelay: bar.delay }}
                          className={`w-1 rounded-full transition-colors ${bar.h} ${
                            isListening
                              ? 'cue-wave-bar bg-red-400'
                              : isSending
                                ? 'cue-wave-bar bg-blue-400'
                                : 'bg-emerald-400/80'
                          }`}
                        />
                      ))}
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-white">Voice &amp; Wispr Studio</h2>
                      <p className="text-xs text-slate-300">
                        {isListening
                          ? 'Recording voice…'
                          : isSending
                            ? 'Extracting tasks…'
                            : 'Say a task, brain-dump, or question'}
                      </p>
                    </div>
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
                      className="min-h-[38px] rounded-xl border border-white/20 bg-white/10 px-2.5 text-xs font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code} className="bg-slate-900 text-white">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {langTier === 'beta' && (
                      <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                        Beta
                      </span>
                    )}
                  </div>
                </div>

                {/* Consent Banner inside Capture Stage */}
                {user && !user.consent_given && (
                  <div
                    data-testid="consent-banner"
                    className="mb-4 rounded-2xl border border-blue-400/40 bg-blue-950/80 p-3.5"
                  >
                    <p className="text-xs font-medium leading-relaxed text-blue-100">
                      Privacy consent: Cueify transcribes voice only to create and manage tasks. Raw audio is never
                      stored.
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
                        className="min-h-[42px] flex-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                      >
                        Allow Voice &amp; Start
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          speakWithNotice(
                            'I only transcribe your voice to manage tasks and never store raw audio.',
                            selectedLang
                          )
                        }
                        className="min-h-[42px] rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        Hear
                      </button>
                    </div>
                  </div>
                )}

                {!speechSupport.sttSupported && (
                  <p className="mb-3 rounded-xl border border-amber-400/40 bg-amber-950/60 p-2.5 text-xs font-medium text-amber-100">
                    Browser speech recognition is unavailable here. Use Chrome for mic capture, or Wispr Flow below.
                  </p>
                )}
                {voiceWarning && (
                  <p className="mb-3 rounded-xl border border-amber-400/40 bg-amber-950/60 p-2.5 text-xs font-medium text-amber-100">
                    {voiceWarning}
                  </p>
                )}

                {/* Primary Voice Action Controls */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleMicPress}
                    disabled={isSending}
                    data-testid="mic-button"
                    className={`flex min-h-[58px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      isListening
                        ? 'bg-red-600 text-white hover:bg-red-500'
                        : 'bg-blue-600 text-white hover:bg-blue-500'
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Mic className="h-5 w-5" aria-hidden="true" />
                    )}
                    <span>{isListening ? 'Listening… Tap to Stop' : 'Tap & Speak'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleCallMode}
                    aria-label={callState !== 'idle' ? 'End Call Mode' : 'Start hands-free Call Mode'}
                    title="In-app Call Mode (hands-free)"
                    className={`flex min-h-[58px] items-center justify-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      callState !== 'idle'
                        ? 'bg-red-600 text-white'
                        : 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {callState !== 'idle' ? (
                      <PhoneOff className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Phone className="h-5 w-5" aria-hidden="true" />
                    )}
                    <span>{callState !== 'idle' ? `End (${callState})` : 'Call'}</span>
                  </button>
                </div>

                {/* Live Assistant Reply Box */}
                <div className="mt-3 rounded-2xl border border-white/15 bg-white/10 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      data-testid="assistant-reply"
                      aria-live="polite"
                      className="text-sm font-medium leading-relaxed text-white"
                    >
                      {assistantReply}
                    </p>
                    <button
                      type="button"
                      onClick={() => speakWithNotice(assistantReply, selectedLang)}
                      aria-label="Speak reply aloud"
                      className="min-h-[36px] min-w-[36px] shrink-0 rounded-lg bg-white/10 p-2 text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Quick Actions + Mic Engine Toggle */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void sendToCore({ text: 'Is hafte kya baaki hai?', channel: 'web' })}
                      className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      Is hafte kya baaki hai?
                    </button>
                    <button
                      type="button"
                      onClick={() => void sendToCore({ text: 'Weekly summary batao', channel: 'web' })}
                      className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      Weekly summary
                    </button>
                    <button
                      type="button"
                      onClick={() => void checkReminders()}
                      className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      Check reminders
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setUseSarvamVoice((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      useSarvamVoice
                        ? 'border-emerald-400 bg-emerald-600/30 text-emerald-100'
                        : 'border-white/25 bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {useSarvamVoice ? 'Mic: Sarvam HD' : 'Mic: Browser (Basic)'}
                  </button>
                </div>

                {/* Always-Ready Wispr Dictation Pad */}
                <WisprDictationPad
                  disabled={isSending}
                  isRemoteServer={envStatus.mode === 'server'}
                  wisprConnected={plansData?.wisprConnected}
                  onSubmitDictation={async (val) => Boolean(await sendToCore({ text: val, channel: 'web' }))}
                  onSyncWisprNotes={() => void handleSyncWisprNotes()}
                />
              </div>

              {/* A2UI Dynamic Confirmation / Review Cards */}
              {activeCards.length > 0 && (
                <div className="space-y-3" data-testid="dynamic-cards-section">
                  {activeCards.map((card) => (
                    <DynamicCard
                      key={card.surfaceId}
                      card={card}
                      onAction={handleCardAction}
                      disabled={isSending}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT 7 COLS: Execution Board, WhatsApp Simulator & Settings/Wispr Linking */}
            <div className="min-w-0 space-y-4 lg:col-span-7">
              {/* Due Reminder Alerts */}
              {activeAlerts.length > 0 && (
                <div aria-label="Due task reminders" className="space-y-2.5">
                  {activeAlerts.map((alert) => (
                    <div
                      key={`${alert.taskId}-${alert.createdAt}`}
                      data-testid="due-reminder-alert"
                      className="rounded-2xl border-2 border-amber-500 bg-amber-50 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Bell className="h-5 w-5 text-amber-700" aria-hidden="true" />
                          <p className="text-sm font-extrabold text-amber-950">{alert.message}</p>
                        </div>
                        <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                          {alert.channel.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleBoardTaskAck(alert.taskId, 'mark_done')}
                          className="min-h-[40px] rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                        >
                          Done
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleBoardTaskAck(alert.taskId, 'snooze_task')}
                          className="min-h-[40px] rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                        >
                          Snooze 30m
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleBoardTaskAck(alert.taskId, 'not_today')}
                          className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                        >
                          Not today
                        </button>
                        {alert.stillNeedCheck && (
                          <button
                            type="button"
                            onClick={() => void handleBoardTaskAck(alert.taskId, 'keep_task')}
                            className="min-h-[40px] rounded-xl border border-blue-400 bg-blue-100 px-3.5 text-xs font-bold text-blue-900 hover:bg-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                          >
                            Yes, keep
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Workspace Panel Switcher */}
              <nav
                aria-label="Workspace sections"
                className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/90 p-1.5"
              >
                <button
                  type="button"
                  aria-pressed={activePanel === 'board'}
                  onClick={() => setActivePanel('board')}
                  className={`min-h-[40px] rounded-xl px-3 text-sm font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                    activePanel === 'board'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  Voice &amp; Board
                </button>
                <button
                  type="button"
                  aria-pressed={activePanel === 'whatsapp'}
                  onClick={() => setActivePanel('whatsapp')}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                    activePanel === 'whatsapp'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  aria-pressed={activePanel === 'settings'}
                  onClick={() => setActivePanel('settings')}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                    activePanel === 'settings'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  <span>Settings</span>
                </button>
              </nav>

              {/* TASK BOARD VIEW */}
              {activePanel === 'board' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                  <div className="mb-4 flex gap-1.5 rounded-xl bg-slate-100 p-1">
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
                        aria-pressed={activeTab === tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`tabular-nums min-h-[38px] flex-1 rounded-lg px-2 text-xs font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                          activeTab === tab.id
                            ? 'bg-blue-700 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-950'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {currentTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-10 text-center">
                      <p className="text-sm font-bold text-slate-800">No tasks in this view yet.</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Use Tap &amp; Speak or dictate a note in the Wispr Flow Pad to create your next task.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void sendToCore({
                            text: 'Kal subah DBMS revision karna hai aur physics lab notes check karne hain',
                            channel: 'web',
                          })
                        }
                        className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Try sample Hinglish brain-dump</span>
                      </button>
                    </div>
                  ) : (
                    <ul className="space-y-3" data-testid="task-board-list">
                      {currentTasks.map((task) => {
                        const urgencyStripe =
                          task.importance === 'critical'
                            ? 'bg-red-600'
                            : task.importance === 'important'
                              ? 'bg-amber-500'
                              : 'bg-slate-300';
                        return (
                          <li
                            key={task.id}
                            className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 pl-5 transition-all duration-150 hover:border-slate-300 hover:shadow-xs"
                          >
                            <span
                              aria-hidden="true"
                              className={`absolute inset-y-0 left-0 w-1.5 ${urgencyStripe}`}
                            />
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h3 className="text-base font-bold text-slate-950">{task.title}</h3>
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
                                      Beta
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-600">
                                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>{formatDueHuman(task.due_at, selectedLang)}</span>
                                </p>
                                {task.note && task.note !== task.title && (
                                  <p className="mt-1.5 text-sm text-slate-700">{task.note}</p>
                                )}
                              </div>
                            </div>

                            {task.status !== 'done' && (
                              <div className="mt-3 flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleBoardTaskAck(task.id, 'mark_done')}
                                  className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                                >
                                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                  <span>Done</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleBoardTaskAck(task.id, 'snooze_task')}
                                  className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                                >
                                  Snooze 30m
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {/* WHATSAPP VIEW */}
              {activePanel === 'whatsapp' && (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="font-display text-lg font-extrabold text-slate-950">
                        WhatsApp {envStatus.whatsappConfigured ? '(Meta Cloud API)' : '(Simulation)'}
                      </h2>
                      <p className="text-xs text-slate-600">
                        24-hour window:{' '}
                        {user?.last_whatsapp_inbound_at
                          ? `Open (last message ${new Date(user.last_whatsapp_inbound_at).toLocaleTimeString()})`
                          : 'Closed — outbound reminders log “needs template” until user messages first.'}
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
                      <p className="py-6 text-center text-xs text-slate-500">
                        No WhatsApp messages yet. Send a simulated message below to open the 24h window.
                      </p>
                    ) : (
                      simWhatsApp.map((m) => (
                        <div
                          key={m.id}
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                            m.direction === 'inbound'
                              ? 'border border-slate-200 bg-white text-slate-900'
                              : m.status === 'needs_template'
                                ? 'ml-auto border border-red-300 bg-red-50 text-red-900'
                                : 'ml-auto bg-emerald-700 text-white'
                          }`}
                        >
                          <p className="text-[10px] font-bold uppercase opacity-80">
                            {m.direction} • {m.message_type} • {m.status}
                          </p>
                          <p>{m.text}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendSimWhatsApp} className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <select
                        aria-label="WhatsApp message type"
                        value={waSimType}
                        onChange={(e) => setWaSimType(e.target.value as 'text' | 'voice_note')}
                        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                      >
                        <option value="text">WhatsApp Text</option>
                        <option value="voice_note">WhatsApp Voice Note</option>
                      </select>
                      <input
                        type="text"
                        aria-label="Simulated WhatsApp message"
                        value={waSimInput}
                        onChange={(e) => setWaSimInput(e.target.value)}
                        placeholder="Simulate WhatsApp message (e.g. Kal subah milk lana hai)…"
                        className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                      />
                      <button
                        type="submit"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                        <span>Send</span>
                      </button>
                    </div>
                    <p className="text-xs text-slate-500">
                      Safety rule: WhatsApp can create tasks and reply done/snooze, never approve local agent runs.
                    </p>
                  </form>
                </div>
              )}

              {/* SETTINGS VIEW */}
              {activePanel === 'settings' && (
                <div className="space-y-4">
                  <AuthPanel
                    isRemoteServer={envStatus.mode === 'server'}
                    googleOAuthConfigured={envStatus.googleOAuthConfigured}
                    user={user}
                    onAuthenticated={() => void fetchState()}
                  />

                  {/* Wispr Flow MCP Link Card */}
                  <div className="rounded-2xl border border-indigo-200 bg-white p-4 sm:p-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-slate-950">
                        <KeyRound className="h-4 w-4 text-blue-800" aria-hidden="true" />
                        <span>Link Wispr Flow MCP Account</span>
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          plansData?.wisprConnected
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {plansData?.wisprConnected ? 'Linked' : 'Not Linked'}
                      </span>
                    </div>
                    <p className="mb-3 text-xs leading-relaxed text-slate-600">
                      {envStatus.mode === 'server'
                        ? 'Connect your Wispr Flow account in 1 click (OAuth 2.1 + PKCE) or paste a manual token below (encrypted with AES-256-GCM).'
                        : 'Wispr Dictation Pad works right now in Demo Mode. Start cueify-server to enable 1-click Wispr Flow OAuth & note sync.'}
                    </p>
                    {envStatus.mode === 'server' && !user && (
                      <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                        Sign in above to connect your Wispr Flow account.
                      </p>
                    )}
                    {envStatus.mode === 'server' && user && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={cueifyClient.getWisprOAuthStartUrl()}
                            data-testid="wispr-oauth-connect-btn"
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-900 px-4 text-xs font-bold text-white hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{plansData?.wisprConnected ? 'Reconnect Wispr Flow' : 'Connect Wispr Flow'}</span>
                          </a>
                          {plansData?.wisprConnected && (
                            <button
                              type="button"
                              onClick={() => void handleDisconnectWispr()}
                              className="min-h-[42px] rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-900 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                            >
                              Disconnect
                            </button>
                          )}
                        </div>
                        <form onSubmit={handleSaveWisprToken} className="flex flex-wrap gap-2">
                          <input
                            type="password"
                            autoComplete="off"
                            spellCheck={false}
                            aria-label="Wispr Flow OAuth token"
                            value={wisprTokenInput}
                            onChange={(e) => setWisprTokenInput(e.target.value)}
                            placeholder="Optional fallback: paste Wispr OAuth token…"
                            className="min-h-[40px] flex-1 rounded-xl border border-slate-300 px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                          />
                          <button
                            type="submit"
                            disabled={!wisprTokenInput.trim()}
                            className="min-h-[40px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 disabled:opacity-50"
                          >
                            Save Manual Token
                          </button>
                        </form>
                      </div>
                    )}
                    {wisprStatusMsg && (
                      <p aria-live="polite" className="mt-2 text-xs font-semibold text-blue-900">
                        {wisprStatusMsg}
                      </p>
                    )}
                  </div>

                  {/* Channels & Quiet Hours */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                    <h2 className="font-display mb-3 text-base font-extrabold text-slate-950">
                      Channels &amp; Quiet Hours
                    </h2>
                    <div className="space-y-3 text-sm">
                      <label className="flex cursor-pointer items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">WhatsApp reminders opt-in</span>
                        <input
                          type="checkbox"
                          checked={Boolean(user?.whatsapp_opt_in)}
                          onChange={(e) => void updateSettings({ whatsapp_opt_in: e.target.checked })}
                          className="h-5 w-5 accent-blue-900"
                        />
                      </label>

                      <label className="flex cursor-pointer items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">Quiet hours (IST)</span>
                        <input
                          type="checkbox"
                          checked={Boolean(user?.quiet_hours.enabled)}
                          onChange={(e) =>
                            void updateSettings({
                              quiet_hours: { ...user?.quiet_hours, enabled: e.target.checked },
                            })
                          }
                          className="h-5 w-5 accent-blue-900"
                        />
                      </label>

                      {user?.quiet_hours.enabled && (
                        <div className="flex gap-2">
                          <label className="flex-1 text-xs font-semibold text-slate-700">
                            Start
                            <input
                              type="time"
                              value={user.quiet_hours.start}
                              onChange={(e) =>
                                void updateSettings({
                                  quiet_hours: { ...user?.quiet_hours, start: e.target.value },
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
                            />
                          </label>
                          <label className="flex-1 text-xs font-semibold text-slate-700">
                            End
                            <input
                              type="time"
                              value={user.quiet_hours.end}
                              onChange={(e) =>
                                void updateSettings({
                                  quiet_hours: { ...user?.quiet_hours, end: e.target.value },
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
                          try {
                            const p = await requestBrowserNotificationPermission();
                            if (p === 'granted' && cueifyClient.isRemoteServer()) {
                              const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
                              const subRes = await subscribeBrowserWebPush(vapidKey);
                              if (subRes.ok) {
                                await cueifyClient.subscribePush(subRes.subscription);
                                setAssistantReply('Browser notifications and background Web Push enabled.');
                                return;
                              }
                              setAssistantReply(`Browser notifications granted (${subRes.reason}).`);
                              return;
                            }
                            setAssistantReply(`Browser notification permission: ${p}`);
                          } catch (err) {
                            setAssistantReply(
                              err instanceof Error ? err.message : 'Could not enable browser push notifications.'
                            );
                          }
                        }}
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                      >
                        Enable Browser Notifications &amp; Push
                      </button>
                    </div>
                  </div>

                  {/* Cueify MCP Server Token Management */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h2 className="font-display text-base font-extrabold text-slate-950">
                        Cueify MCP Server (Your Agents)
                      </h2>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-900">
                        POST /mcp
                      </span>
                    </div>
                    <p className="mb-3 text-xs leading-relaxed text-slate-600">
                      {envStatus.mode === 'server'
                        ? 'Generate scoped personal access tokens so Claude, Cursor, Codex, or your own agents can read/add/complete Cueify tasks safely.'
                        : 'Connect cueify-server to mint personal tokens for linking Claude, Cursor, or custom AI agents to your Cueify board.'}
                    </p>
                    {envStatus.mode === 'server' && !user && (
                      <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                        Sign in above to mint or manage personal Cueify MCP tokens.
                      </p>
                    )}
                    {envStatus.mode === 'server' && user && (
                      <>
                        <form onSubmit={handleCreateMcpToken} className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            maxLength={60}
                            aria-label="MCP token label"
                            value={mcpLabelInput}
                            onChange={(e) => setMcpLabelInput(e.target.value)}
                            placeholder="Agent label (e.g. Claude Desktop)…"
                            className="min-h-[40px] flex-1 rounded-xl border border-slate-300 px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                          />
                          <button
                            type="submit"
                            className="min-h-[40px] rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                          >
                            Mint Token
                          </button>
                        </form>

                        {newMcpSecret && (
                          <div className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-bold">Endpoint: {newMcpSecret.mcpEndpoint}</p>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(newMcpSecret.rawToken).then(() => {
                                    setCopiedToken(true);
                                    setTimeout(() => setCopiedToken(false), 2000);
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                              >
                                {copiedToken ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                                <span>{copiedToken ? 'Copied' : 'Copy token'}</span>
                              </button>
                            </div>
                            <p className="mt-1.5 break-all font-mono text-[11px]">
                              Bearer {newMcpSecret.rawToken}
                            </p>
                          </div>
                        )}

                        {mcpTokens.length > 0 && (
                          <ul className="mt-3 space-y-1.5 text-xs">
                            {mcpTokens.map((t) => (
                              <li
                                key={t.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                              >
                                <span className="font-semibold text-slate-800">
                                  {t.label} ({t.scopes})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleRevokeMcpToken(t.id)}
                                  className="rounded px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
                                >
                                  Revoke
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                    {mcpMsg && (
                      <p aria-live="polite" className="mt-2 text-xs font-semibold text-blue-900">
                        {mcpMsg}
                      </p>
                    )}
                  </div>

                  {/* Auto-Update & GitHub Rolling Sync */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-slate-950">
                        <RefreshCw className="h-4 w-4 text-blue-800" aria-hidden="true" />
                        <span>Updates &amp; GitHub Sync</span>
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          versionInfo?.server.updateAvailable || versionInfo?.web.updateAvailable
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {versionInfo?.server.updateAvailable || versionInfo?.web.updateAvailable
                          ? 'Update Available'
                          : 'Up to Date'}
                      </span>
                    </div>
                    <p className="mb-3 text-xs leading-relaxed text-slate-600">
                      Checks GitHub <span className="font-mono">main</span> for new commits and triggers rolling builds while your server keeps running.
                    </p>
                    {versionInfo && (
                      <div className="mb-3 grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 sm:grid-cols-2">
                        <div>
                          <span className="font-bold">Web:</span>{' '}
                          <span className="font-mono">{versionInfo.web.currentSha}</span>
                          {versionInfo.web.latestSha && (
                            <span className="text-slate-500"> (latest {versionInfo.web.latestSha})</span>
                          )}
                        </div>
                        <div>
                          <span className="font-bold">Server:</span>{' '}
                          <span className="font-mono">{versionInfo.server.currentSha}</span>
                          {versionInfo.server.latestSha && (
                            <span className="text-slate-500"> (latest {versionInfo.server.latestSha})</span>
                          )}
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={updateBusy}
                        onClick={() => void handleCheckUpdates()}
                        className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 disabled:opacity-50"
                      >
                        {updateBusy ? 'Checking…' : 'Check for Updates'}
                      </button>
                      {envStatus.mode === 'server' && versionInfo?.canTriggerUpdate && (
                        <button
                          type="button"
                          disabled={updateBusy || Boolean(versionInfo.updateInProgress)}
                          onClick={() => void handleTriggerUpdate()}
                          className="min-h-[40px] rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 disabled:opacity-50"
                        >
                          {versionInfo.autoUpdateRequested || versionInfo.updateInProgress
                            ? 'Update Queued…'
                            : 'Update Now'}
                        </button>
                      )}
                    </div>
                    {versionInfo?.lastUpdate && (
                      <p className="mt-2 text-[11px] text-slate-500">
                        Last update ({versionInfo.lastUpdate.status}): {versionInfo.lastUpdate.message}
                      </p>
                    )}
                    {updateStatusMsg && (
                      <p aria-live="polite" className="mt-2 text-xs font-semibold text-blue-900">
                        {updateStatusMsg}
                      </p>
                    )}
                  </div>

                  {/* Privacy & Keys Status */}
                  <div className="rounded-2xl border border-red-200/80 bg-white p-4 shadow-xs sm:p-5">
                    <h2 className="font-display mb-3 flex items-center gap-1.5 text-base font-extrabold text-red-900">
                      <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                      <span>Privacy, Keys &amp; Data</span>
                    </h2>
                    <dl className="mb-4 grid gap-2 text-xs sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <dt className="font-medium text-slate-500">LLM Extraction</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">
                          {envStatus.llmConfigured ? 'Configured' : 'Key not set (local deterministic parser)'}
                        </dd>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <dt className="font-medium text-slate-500">Sarvam HD Voice</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">
                          {envStatus.sarvamConfigured ? 'Configured' : 'Key not set (Browser Speech)'}
                        </dd>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <dt className="font-medium text-slate-500">Account Sync</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">Email &amp; Phone OTP (SSE live sync)</dd>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <dt className="font-medium text-slate-500">WhatsApp Cloud API</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">
                          {envStatus.whatsappConfigured ? 'Configured' : 'Key not set (Simulation active)'}
                        </dd>
                      </div>
                    </dl>
                    <p className="mb-3 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Lock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Raw audio is never written to storage. Delete clears tasks, tokens, and session state.</span>
                    </p>
                    <button
                      type="button"
                      data-testid="delete-my-data-btn"
                      onClick={() => {
                        const ok = window.confirm(
                          'Permanently delete ALL your tasks, reminders and account data? This cannot be undone.'
                        );
                        if (!ok) return;
                        void (async () => {
                          // Server requires an explicit two-step confirmation for deletion.
                          await sendToCore({ text: 'delete my data', channel: 'web', silentSpeak: true });
                          await sendToCore({ text: 'yes delete', channel: 'web' });
                        })();
                      }}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-bold text-white transition-colors hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Delete My Data</span>
                    </button>
                  </div>

                  {/* Logs + Approximate Plans */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                    <h3 className="text-sm font-extrabold text-slate-950">
                      Recent Reminder Logs (<span className="tabular-nums">{reminderLogs.length}</span>)
                    </h3>
                    <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-xs text-slate-700">
                      {reminderLogs.length === 0 ? (
                        <li className="text-slate-500">No reminders fired yet.</li>
                      ) : (
                        reminderLogs.map((l) => (
                          <li key={l.id} className="rounded bg-slate-50 px-2 py-1">
                            {l.channel} • {l.status} • {new Date(l.sent_at).toLocaleTimeString()}
                          </li>
                        ))
                      )}
                    </ul>
                    <h3 className="mt-4 text-sm font-extrabold text-slate-950">
                      Agent Audit Log (<span className="tabular-nums">{agentJobs.length}</span>)
                    </h3>
                    <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-xs text-slate-700">
                      {agentJobs.length === 0 ? (
                        <li className="text-slate-500">No local agent runs yet.</li>
                      ) : (
                        agentJobs.map((j) => (
                          <li key={j.id} className="rounded bg-slate-50 px-2 py-1">
                            {j.agent_id} ({j.status}) approved by {j.approved_by}
                          </li>
                        ))
                      )}
                    </ul>
                  </div>

                  <div id="plans" className="rounded-2xl border border-dashed border-slate-300 bg-slate-100 p-4 sm:p-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-950">
                        <Sparkles className="h-4 w-4 text-blue-800" aria-hidden="true" />
                        <span>Plans (Approx. Preview — Payments Disabled)</span>
                      </h3>
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-800">
                        Preview
                      </span>
                    </div>
                    {plansData && (
                      <div className="text-xs text-slate-700">
                        <p className="tabular-nums font-semibold">
                          Usage: {plansData.usage.llmCallsToday} LLM today • {plansData.usage.mcpCallsToday ?? 0} MCP today •{' '}
                          {plansData.usage.sttSecondsMonth}s Sarvam STT this month
                        </p>
                        <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                          {plansData.plans.map((p) => (
                            <li key={p.id} className="rounded-xl border border-slate-200 bg-white p-3">
                              <div className="flex items-baseline justify-between gap-2">
                                <strong className="text-slate-950">{p.name}</strong>
                                <span className="tabular-nums font-bold text-blue-900">
                                  ₹{p.priceInrMonthly}/mo
                                </span>
                              </div>
                              <p className="mt-1 text-slate-600">{p.tagline}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Below-the-fold Editorial Architecture & Trust Showcase for cueify.in */}
        <section id="architecture" aria-labelledby="arch-heading" className="mt-16 border-t border-slate-200 pt-12">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="arch-heading" className="font-display text-2xl font-extrabold text-slate-950 sm:text-3xl">
                Built for everyday Hinglish speech and calm execution
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Cueify keeps the open-source frontend lightweight and runnable with zero keys while isolating account
                tokens, quiet-hours delivery, and external MCP integrations inside your private backend.
              </p>
            </div>
            <Link
              href="/analysis"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            >
              <BarChart3 className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>Inspect Live Project Analysis</span>
            </Link>
          </div>

          <div className="grid gap-8 border-t border-slate-200 pt-8 md:grid-cols-3">
            <article className="border-l-2 border-blue-700 pl-4">
              <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-800">
                <Mic className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-bold text-slate-950">
                Wispr Flow and hybrid voice fallback
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Dictate directly into the Wispr Flow Pad, connect notes via 1-click OAuth PKCE, or capture speech via
                Sarvam AI HD STT and Browser Speech without locking out offline users.
              </p>
            </article>

            <article className="border-l-2 border-emerald-700 pl-4">
              <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-bold text-slate-950">
                Editable confirmation and calm alerts
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Every extracted deadline renders inside an interactive confirmation card before saving. Background PWA
                Web Push and IST quiet-hours rules deliver alerts without spam.
              </p>
            </article>

            <article className="border-l-2 border-slate-900 pl-4">
              <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-bold text-slate-950">
                Cross-device sync and bidirectional MCP
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Sign in with Email or Phone OTP for real-time SSE board sync across devices, mint scoped SHA-256 PATs at
                POST /mcp for external AI agents, and roll updates cleanly.
              </p>
            </article>
          </div>
        </section>

        <footer className="mt-14 border-t border-slate-200 pt-8 text-xs text-slate-600">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2 sm:col-span-2">
              <div className="flex items-center gap-2 font-bold text-slate-950">
                <Globe className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <span className="font-display text-sm">Cueify (cueify.in)</span>
              </div>
              <p className="max-w-md leading-relaxed text-slate-500">
                Open-source voice-first task execution web client designed for Hinglish speech, A2UI verification cards,
                and transparent AI quota control.
              </p>
            </div>

            <div className="space-y-2">
              <p className="font-bold text-slate-900">Product</p>
              <ul className="space-y-1.5">
                <li>
                  <Link href="/" className="font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                    Voice Workspace
                  </Link>
                </li>
                <li>
                  <Link href="/analysis" className="font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                    Project Analysis
                  </Link>
                </li>
                <li>
                  <a href="#architecture" className="font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                    Security &amp; Architecture
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <p className="font-bold text-slate-900">Resources</p>
              <ul className="space-y-1.5">
                <li>
                  <a
                    href="https://github.com/UdaySoni32/cueify-web"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                  >
                    <span>GitHub Open Source</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a
                    href="mailto:hello@cueify.in"
                    className="font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                  >
                    hello@cueify.in
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-8 border-t border-slate-200/80 pt-4 text-[11px] text-slate-500">
            <span>MIT Licensed Public Frontend • Built for cueify.in</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
