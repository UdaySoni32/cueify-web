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
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3.5 text-slate-900 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-blue-800" aria-hidden="true" />
          <label
            htmlFor="wispr-dictation-input"
            className="text-xs font-extrabold tracking-tight text-slate-950"
          >
            Wispr Flow Dictation &amp; Brain-Dump Pad
          </label>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onSyncWisprNotes}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 disabled:opacity-50"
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
          placeholder="Tap here & dictate via Wispr Flow (e.g. Kal shaam DBMS assignment aur parson subah physics lab)…"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus-visible:border-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800/30"
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-slate-600">
            {isRemoteServer
              ? 'With Wispr Flow or Sarvam HD: multi-task brain-dumps split automatically.'
              : 'Demo mode: splits multi-task brain-dumps locally with zero API keys.'}
          </p>
          <button
            type="submit"
            disabled={disabled || !text.trim()}
            data-testid="fallback-send-btn"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-blue-900 px-4 text-xs font-bold text-white transition-colors hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Capture</span>
          </button>
        </div>
      </form>
    </div>
  );
}
