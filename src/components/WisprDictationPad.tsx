'use client';

import React, { useState } from 'react';
import { Sparkles, RefreshCw, Send } from 'lucide-react';

interface WisprDictationPadProps {
  disabled?: boolean;
  isRemoteServer: boolean;
  wisprConnected?: boolean;
  onSubmitDictation: (text: string) => Promise<boolean> | boolean;
  onSyncWisprNotes: () => void;
}

export function WisprDictationPad({
  disabled,
  isRemoteServer,
  wisprConnected,
  onSubmitDictation,
  onSyncWisprNotes,
}: WisprDictationPadProps) {
  const [text, setText] = useState('');

  const submitCurrentText = async () => {
    const cleaned = text.trim();
    if (disabled || !cleaned) return;
    const ok = await onSubmitDictation(cleaned);
    if (ok) {
      setText('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCurrentText();
  };

  return (
    <div className="mt-3 rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-indigo-700" />
          <span className="text-xs font-extrabold uppercase tracking-wide text-indigo-950">
            Wispr Flow Dictation &amp; Brain-Dump Pad
          </span>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onSyncWisprNotes}
          className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-900 hover:bg-indigo-100"
        >
          <RefreshCw className="h-3 w-3" />
          <span>{wisprConnected ? 'Sync Wispr Notes (MCP)' : 'Wispr MCP Sync'}</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2">
        <textarea
          rows={2}
          data-testid="fallback-text-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submitCurrentText();
            }
          }}
          placeholder="Tap here & trigger Wispr Flow (or type): e.g. 'Kal shaam DBMS assignment submit karna hai bahut zaroori aur parson subah physics lab print karna hai'"
          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-indigo-900/80">
            {isRemoteServer
              ? 'With Wispr Flow or Sarvam HD: multi-task brain-dumps split automatically.'
              : 'Demo mode: splits multi-task brain-dumps locally with zero API keys.'}
          </p>
          <button
            type="submit"
            disabled={disabled || !text.trim()}
            data-testid="fallback-send-btn"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Capture</span>
          </button>
        </div>
      </form>
    </div>
  );
}
