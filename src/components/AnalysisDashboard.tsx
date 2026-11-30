'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Globe,
  MessageSquare,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { TopNav } from '@/components/TopNav';
import { cueifyClient } from '@/lib/apiClient';
import type { AnalyticsReport } from '@/shared/analytics-types';

const LANGUAGE_LABELS: Record<string, string> = {
  'hi-IN': 'Hindi / Hinglish',
  hinglish: 'Hinglish',
  'en-IN': 'English (India)',
  'te-IN': 'Telugu',
  'ta-IN': 'Tamil',
};

const CHANNEL_LABELS: Record<string, string> = {
  web: 'Web App',
  call: 'Call Mode',
  whatsapp_text: 'WhatsApp Text',
  whatsapp_voice: 'WhatsApp Voice',
};

function CompletionRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 42;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
      <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" role="img" aria-label={`Task completion rate ${clamped}%`}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="#E2E8F0" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="#059669"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display tabular-nums text-2xl font-extrabold text-slate-950">{clamped}%</span>
        <span className="text-[11px] font-semibold text-slate-500">Done rate</span>
      </div>
    </div>
  );
}

function QuotaProgressBar({
  label,
  used,
  limit,
  unit,
}: {
  label: string;
  used: number;
  limit: number;
  unit: string;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800">{label}</span>
        <span className="tabular-nums font-bold text-slate-900">
          {used} / {limit} {unit}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            pct >= 90 ? 'bg-red-600' : pct >= 70 ? 'bg-amber-600' : 'bg-blue-800'
          }`}
          style={{ width: `${limit === 0 ? 0 : Math.max(pct, used > 0 ? 4 : 0)}%` }}
        />
      </div>
    </div>
  );
}

export function AnalysisDashboard() {
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await cueifyClient.getAnalytics('demo-student');
      setReport(data);
      try {
        const state = await cueifyClient.getState('demo-student');
        setUserEmail(state.user?.email ?? null);
      } catch {
        // non-blocking metadata check
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load project analysis.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const mode = report?.mode ?? (cueifyClient.isRemoteServer() ? 'server' : 'local-demo');
  const maxSeriesVal = Math.max(
    1,
    ...(report?.recentActivitySeries.map((d) => Math.max(d.created, d.completed)) ?? [1])
  );
  const totalImportance =
    (report?.importanceBreakdown.critical ?? 0) +
    (report?.importanceBreakdown.important ?? 0) +
    (report?.importanceBreakdown.normal ?? 0);

  return (
    <div className="min-h-screen bg-[var(--cue-bg)] text-slate-900">
      <TopNav mode={mode} userEmail={userEmail} />

      <main id="main-content" className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">
        {/* Page Header */}
        <div className="cue-hero-backdrop mb-8 flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="max-w-2xl">
            <h1 className="font-display text-3xl font-extrabold text-slate-950 sm:text-4xl">
              Cueify Project Analysis
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
              Live telemetry computed directly from your Cueify store: task completion health, voice channel
              distribution, multilingual capture mix, AI quota headroom, and integration readiness.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={loading}
              data-testid="refresh-analysis-btn"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{loading ? 'Refreshing…' : 'Refresh data'}</span>
            </button>

            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>Open Voice Studio</span>
            </Link>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900"
          >
            <p>{error}</p>
            <p className="mt-1 text-xs font-normal text-red-800">
              If Server Connected mode is enabled,{' '}
              <Link href="/" className="font-bold underline hover:text-red-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700">
                sign in on the Home workspace
              </Link>{' '}
              first to view your personal analytics.
            </p>
          </div>
        )}

        {report && (
          <div className="space-y-8" data-testid="analysis-dashboard-content">
            {/* KPI Summary Row */}
            <section aria-labelledby="kpi-heading" className="grid gap-4 lg:grid-cols-12">
              <h2 id="kpi-heading" className="sr-only">
                Execution Summary Metrics
              </h2>

              <div className="flex items-center gap-5 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
                <CompletionRing pct={report.summary.completionRatePct} />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Execution Health</p>
                  <p className="font-display tabular-nums text-2xl font-extrabold text-slate-950">
                    {report.summary.doneTasks} of {report.summary.totalTasks} tasks done
                  </p>
                  <p className="text-xs text-slate-600">
                    <span className="tabular-nums font-semibold text-slate-900">
                      {report.summary.pendingTasks}
                    </span>{' '}
                    pending •{' '}
                    <span className="tabular-nums font-semibold text-amber-800">
                      {report.summary.dueNext24hTasks}
                    </span>{' '}
                    due in 24h •{' '}
                    <span className="tabular-nums font-semibold text-red-700">
                      {report.summary.overdueTasks}
                    </span>{' '}
                    overdue
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-7">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-xs font-semibold">Reminder Ack Rate</span>
                    <Activity className="h-4 w-4 text-blue-800" aria-hidden="true" />
                  </div>
                  <p className="font-display tabular-nums mt-2 text-2xl font-extrabold text-slate-950">
                    {report.summary.ackRatePct}%
                  </p>
                  <p className="tabular-nums mt-1 text-xs text-slate-600">
                    {report.summary.acknowledgedReminders} / {report.summary.totalRemindersSent} acknowledged
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-xs font-semibold">WhatsApp Activity</span>
                    <MessageSquare className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  </div>
                  <p className="font-display tabular-nums mt-2 text-2xl font-extrabold text-slate-950">
                    {report.summary.whatsappMessagesTotal}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">Messages logged in window</p>
                </div>

                <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-1">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-xs font-semibold">Agent Hand-offs</span>
                    <Cpu className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                  </div>
                  <p className="font-display tabular-nums mt-2 text-2xl font-extrabold text-slate-950">
                    {report.summary.agentJobsCompleted} / {report.summary.agentJobsTotal}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">Approved local runs done</p>
                </div>
              </div>
            </section>

            {/* 7-Day Trend + Urgency/Language Split */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-slate-950">
                      7-Day Task Capture &amp; Completion (IST)
                    </h2>
                    <p className="text-xs text-slate-600">
                      Daily created vs completed tasks across your Cueify workspace
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-semibold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-blue-800" aria-hidden="true" />
                      Created
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                      Completed
                    </span>
                  </div>
                </div>

                {/* Accessible SVG Grouped Bar Chart */}
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox="0 0 560 190"
                    className="h-44 w-full sm:h-48"
                    role="img"
                    aria-label="7-day bar chart of created versus completed tasks"
                  >
                    <line x1="28" y1="150" x2="545" y2="150" stroke="#CBD5E1" strokeWidth="1" />
                    <line x1="28" y1="90" x2="545" y2="90" stroke="#F1F5F9" strokeWidth="1" />
                    <line x1="28" y1="30" x2="545" y2="30" stroke="#F1F5F9" strokeWidth="1" />
                    {report.recentActivitySeries.map((day, idx) => {
                      const groupX = 42 + idx * 72;
                      const createdH = Math.round((day.created / maxSeriesVal) * 110);
                      const completedH = Math.round((day.completed / maxSeriesVal) * 110);
                      return (
                        <g key={day.dateKey}>
                          <rect
                            x={groupX}
                            y={150 - createdH}
                            width="18"
                            height={Math.max(createdH, day.created > 0 ? 4 : 2)}
                            rx="4"
                            fill="#1E3A8A"
                          />
                          {day.created > 0 && (
                            <text
                              x={groupX + 9}
                              y={144 - createdH}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill="#1E3A8A"
                            >
                              {day.created}
                            </text>
                          )}
                          <rect
                            x={groupX + 22}
                            y={150 - completedH}
                            width="18"
                            height={Math.max(completedH, day.completed > 0 ? 4 : 2)}
                            rx="4"
                            fill="#059669"
                          />
                          {day.completed > 0 && (
                            <text
                              x={groupX + 31}
                              y={144 - completedH}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill="#059669"
                            >
                              {day.completed}
                            </text>
                          )}
                          <text
                            x={groupX + 20}
                            y="170"
                            textAnchor="middle"
                            fontSize="11"
                            fill="#475569"
                            fontWeight="600"
                          >
                            {day.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Screen-reader & numeric table fallback */}
                <details className="mt-2 text-xs text-slate-600">
                  <summary className="inline-block cursor-pointer rounded font-semibold text-slate-700 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800">
                    View numeric breakdown table
                  </summary>
                  <table className="mt-2 w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1.5">Day (IST)</th>
                        <th className="py-1.5 text-right">Created</th>
                        <th className="py-1.5 text-right">Completed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.recentActivitySeries.map((day) => (
                        <tr key={day.dateKey} className="border-b border-slate-100">
                          <td className="py-1.5 font-medium text-slate-800">{day.label}</td>
                          <td className="tabular-nums py-1.5 text-right">{day.created}</td>
                          <td className="tabular-nums py-1.5 text-right">{day.completed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </div>

              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-slate-950">Priority &amp; Type Mix</h2>
                  <p className="text-xs text-slate-600">How urgent and agent-delegated tasks distribute</p>

                  <div className="mt-4 h-3.5 w-full overflow-hidden rounded-full bg-slate-100 flex">
                    {totalImportance > 0 && (
                      <>
                        <div
                          className="bg-red-700"
                          style={{ width: `${(report.importanceBreakdown.critical / totalImportance) * 100}%` }}
                          title={`Critical: ${report.importanceBreakdown.critical}`}
                        />
                        <div
                          className="bg-amber-600"
                          style={{ width: `${(report.importanceBreakdown.important / totalImportance) * 100}%` }}
                          title={`Important: ${report.importanceBreakdown.important}`}
                        />
                        <div
                          className="bg-slate-400"
                          style={{ width: `${(report.importanceBreakdown.normal / totalImportance) * 100}%` }}
                          title={`Normal: ${report.importanceBreakdown.normal}`}
                        />
                      </>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-red-50 px-3 py-2">
                      <span className="block font-semibold text-red-900">Critical</span>
                      <span className="tabular-nums font-display text-lg font-bold text-red-950">
                        {report.importanceBreakdown.critical}
                      </span>
                    </div>
                    <div className="rounded-xl bg-amber-50 px-3 py-2">
                      <span className="block font-semibold text-amber-900">Important</span>
                      <span className="tabular-nums font-display text-lg font-bold text-amber-950">
                        {report.importanceBreakdown.important}
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-100 px-3 py-2">
                      <span className="block font-semibold text-slate-700">Normal</span>
                      <span className="tabular-nums font-display text-lg font-bold text-slate-900">
                        {report.importanceBreakdown.normal}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Multilingual Voice Mix</h3>
                    <Globe className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  </div>
                  {report.languageBreakdown.length === 0 ? (
                    <p className="text-xs text-slate-500">No tasks captured yet. Add a task on Home to inspect language metrics.</p>
                  ) : (
                    <ul className="space-y-2">
                      {report.languageBreakdown.map((item) => (
                        <li key={item.language} className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 font-semibold text-slate-800">
                            <span>{LANGUAGE_LABELS[item.language] || item.language}</span>
                            {item.tier === 'beta' && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                Beta
                              </span>
                            )}
                          </span>
                          <span className="tabular-nums rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-900">
                            {item.count}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>

            {/* Quota & Channel Health */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-slate-950">
                      Plan Quotas &amp; AI Cost Guardrails
                    </h2>
                    <p className="text-xs text-slate-600">
                      Active tier: <strong>{report.quota.planName}</strong> (Payments disabled preview)
                    </p>
                  </div>
                  <Sparkles className="h-5 w-5 text-blue-800" aria-hidden="true" />
                </div>

                <div className="space-y-4">
                  <QuotaProgressBar
                    label="Smart LLM / Ollama Brain-Dumps Today"
                    used={report.quota.llmCallsToday}
                    limit={report.quota.llmLimitPerDay}
                    unit="calls"
                  />
                  <QuotaProgressBar
                    label="Sarvam HD Voice Monthly Allocation"
                    used={report.quota.sttSecondsMonth}
                    limit={report.quota.sttLimitPerMonth}
                    unit="sec"
                  />
                  <QuotaProgressBar
                    label="WhatsApp Proactive Templates"
                    used={report.quota.waTemplatesMonth}
                    limit={report.quota.waTemplatesLimitPerMonth}
                    unit="msgs"
                  />
                  <QuotaProgressBar
                    label="Wispr Flow MCP Syncs Today"
                    used={report.quota.mcpCallsToday}
                    limit={report.quota.mcpLimitPerDay}
                    unit="syncs"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
                <h2 className="font-display text-lg font-extrabold text-slate-950">
                  Channel Activity &amp; Reminder Status
                </h2>
                <p className="text-xs text-slate-600">
                  Distribution across capture/reminder surfaces and 24-hour WhatsApp policy enforcement
                </p>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <h3 className="text-xs font-bold text-slate-700">Events by Channel</h3>
                    {report.channelActivity.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">No reminder or WhatsApp events yet.</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5 text-xs">
                        {report.channelActivity.map((ch) => (
                          <li key={ch.channel} className="flex items-center justify-between">
                            <span className="font-medium text-slate-800">
                              {CHANNEL_LABELS[ch.channel] || ch.channel}
                            </span>
                            <span className="tabular-nums font-bold text-slate-950">{ch.count}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <h3 className="text-xs font-bold text-slate-700">Reminder Outcomes</h3>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      <li className="flex items-center justify-between">
                        <span className="text-slate-700">Acknowledged</span>
                        <span className="tabular-nums font-bold text-emerald-700">
                          {report.reminderStatusBreakdown.acknowledged}
                        </span>
                      </li>
                      <li className="flex items-center justify-between">
                        <span className="text-slate-700">Dispatched</span>
                        <span className="tabular-nums font-bold text-blue-800">
                          {report.reminderStatusBreakdown.sent}
                        </span>
                      </li>
                      <li className="flex items-center justify-between">
                        <span className="text-slate-700">Needs WA Template</span>
                        <span className="tabular-nums font-bold text-amber-800">
                          {report.reminderStatusBreakdown.needs_template}
                        </span>
                      </li>
                      <li className="flex items-center justify-between">
                        <span className="text-slate-700">Quiet Hours Held</span>
                        <span className="tabular-nums font-bold text-slate-800">
                          {report.reminderStatusBreakdown.suppressed_quiet_hours}
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </section>

            {/* Launch & Integration Readiness Matrix */}
            <section aria-labelledby="readiness-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="readiness-heading" className="font-display text-xl font-extrabold text-slate-950">
                    Launch &amp; Integration Readiness (cueify.in)
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                    Live verification of what runs locally right now vs production services configured for Domain, Email OTP, Groq/Sarvam, Web Push, and Jio SIM WhatsApp
                  </p>
                </div>
                <ShieldCheck className="h-6 w-6 text-emerald-700" aria-hidden="true" />
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {report.readinessChecks.map((check) => (
                  <div
                    key={check.id}
                    className={`rounded-xl border p-4 ${
                      check.ready
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-950">{check.label}</h3>
                      {check.ready ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                      )}
                    </div>
                    <p
                      className={`mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        check.ready
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {check.modeLabel}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{check.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
