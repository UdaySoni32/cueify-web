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
    <div className="mt-4 rounded-2xl border border-slate-700/70 bg-slate-900/90 p-3.5 text-slate-100 ring-1 ring-white/5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <label
            htmlFor="wispr-dictation-input"
            className="text-xs font-bold tracking-tight text-white"
          >
            Wispr Flow Dictation &amp; Brain-Dump Pad
          </label>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onSyncWisprNotes}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs font-semibold text-slate-100 transition-colors duration-150 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{wisprConnected ? 'Sync Wispr Notes' : 'Wispr MCP Sync'}</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <textarea
          id="wispr-dictation-input"
          name="wisprDictation"
          rows={2}
          autoComplete="off"
          data-testid="fallback-text-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submitCurrentText();
            }
          }}
          placeholder="Tap here and dictate via Wispr Flow (e.g. Kal shaam DBMS assignment aur parson physics lab)…"
          className="w-full rounded-xl border border-slate-700 bg-[#070B15] px-3 py-2.5 text-sm text-white placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] leading-snug text-slate-400">
            {isRemoteServer
              ? 'Multi-task brain-dumps split automatically. Press Enter to capture.'
              : 'Demo mode: splits multi-task brain-dumps locally with zero keys. Enter captures.'}
          </p>
          <button
            type="submit"
            disabled={disabled || !text.trim()}
            data-testid="fallback-send-btn"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white shadow-xs transition-colors duration-150 hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Capture</span>
          </button>
        </div>
      </form>
    </div>
  );
}
