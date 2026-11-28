'use client';

import React, { useState } from 'react';
import type { CueCardPayload, Importance } from '@/shared/types';

export interface FallbackCardRendererProps {
  card: CueCardPayload;
  onAction: (actionName: string, context: Record<string, unknown>) => void;
  disabled?: boolean;
}

export function FallbackCardRenderer({ card, onAction, disabled }: FallbackCardRendererProps) {
  const { fallbackData } = card;
  const [title, setTitle] = useState(fallbackData.title ?? '');
  const [dueAt, setDueAt] = useState(fallbackData.due_at ?? '');
  const [importance, setImportance] = useState<Importance>(fallbackData.importance ?? 'normal');

  return (
    <div
      data-testid="cue-fallback-card"
      className="rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-sm"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
          {card.cardType.replace(/_/g, ' ')}
        </span>
        {card.languageTier === 'beta' && (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
            {card.language} (beta)
          </span>
        )}
      </div>

      {card.cardType === 'task_confirmation' ? (
        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Task</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base font-medium text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Due (ISO / blank if none)</span>
            <input
              type="text"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              placeholder="No due time"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <div>
            <span className="text-xs font-semibold text-slate-600">Importance</span>
            <div className="mt-1 flex gap-2">
              {(['normal', 'important', 'critical'] as const).map((imp) => (
                <button
                  key={imp}
                  type="button"
                  onClick={() => setImportance(imp)}
                  className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-bold uppercase ${
                    importance === imp
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-slate-50 text-slate-700'
                  }`}
                >
                  {imp}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <h3 className="text-lg font-bold text-slate-900">{fallbackData.title}</h3>
          {fallbackData.question && <p className="text-base text-slate-700">{fallbackData.question}</p>}
          {fallbackData.agentId && (
            <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
              <p>
                <strong>Agent:</strong> {fallbackData.agentId}
              </p>
              <p>
                <strong>Folder:</strong> {fallbackData.targetFolder}
              </p>
            </div>
          )}
          {fallbackData.resultText && (
            <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-800">
              {fallbackData.resultText}
            </pre>
          )}
          {fallbackData.summaryItems && (
            <ul className="space-y-1 text-sm text-slate-800">
              {fallbackData.summaryItems.map((item) => (
                <li key={item.label} className="flex justify-between border-b border-slate-100 py-1">
                  <span className="font-medium">{item.label}</span>
                  <span className="font-bold">{item.value}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {fallbackData.buttons.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {fallbackData.buttons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={disabled}
              onClick={() =>
                onAction(btn.actionName, {
                  ...(btn.context ?? {}),
                  ...(card.cardType === 'task_confirmation' && btn.actionName === 'confirm_task'
                    ? { title, due_at: dueAt, importance }
                    : {}),
                })
              }
              className={`min-h-[48px] flex-1 rounded-xl px-4 py-2.5 text-sm font-bold ${
                btn.variant === 'primary'
                  ? 'bg-blue-700 text-white hover:bg-blue-800'
                  : btn.variant === 'danger'
                    ? 'bg-red-700 text-white hover:bg-red-800'
                    : 'border-2 border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
              }`}
            >
              {btn.label}{' '}
              <span className="ml-1 rounded bg-black/15 px-1.5 py-0.5 text-[11px] font-normal">
                &ldquo;{btn.voiceWord}&rdquo;
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
