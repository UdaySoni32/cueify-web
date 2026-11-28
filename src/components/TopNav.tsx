'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Mic, Sparkles } from 'lucide-react';

interface TopNavProps {
  mode: 'server' | 'local-demo';
  userEmail?: string | null;
  onJumpToWorkspace?: () => void;
}

export function TopNav({ mode, userEmail, onJumpToWorkspace }: TopNavProps) {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const isAnalysis = pathname === '/analysis';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-900 text-white">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="text-white"
              >
                <rect x="3" y="9" width="2.5" height="6" rx="1.25" fill="currentColor" opacity="0.7" />
                <rect x="7.5" y="5" width="2.5" height="14" rx="1.25" fill="currentColor" />
                <rect x="12" y="3" width="2.5" height="18" rx="1.25" fill="#34D399" />
                <rect x="16.5" y="7" width="2.5" height="10" rx="1.25" fill="currentColor" />
                <rect x="20.5" y="10" width="2" height="4" rx="1" fill="currentColor" opacity="0.7" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="font-display block truncate text-lg font-extrabold leading-none text-slate-950">
                Cueify
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-500">cueify.in</span>
            </span>
          </Link>

          <span
            data-testid="runtime-mode-badge"
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold sm:inline-flex ${
              mode === 'server'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-100 text-slate-700'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${mode === 'server' ? 'bg-emerald-600' : 'bg-blue-700'}`}
            />
            {mode === 'server' ? 'Server Connected' : 'Zero-Key Demo'}
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex items-center gap-1.5 sm:gap-2">
          <Link
            href="/"
            aria-current={isHome ? 'page' : undefined}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 sm:text-sm ${
              isHome
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Home</span>
          </Link>

          <Link
            href="/analysis"
            aria-current={isAnalysis ? 'page' : undefined}
            data-testid="nav-analysis-link"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 sm:text-sm ${
              isAnalysis
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Analysis</span>
          </Link>

          {onJumpToWorkspace && isHome && (
            <button
              type="button"
              onClick={onJumpToWorkspace}
              className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-900 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 md:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Voice Studio</span>
            </button>
          )}

          {userEmail && (
            <span className="hidden max-w-[160px] truncate rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 lg:inline">
              {userEmail}
            </span>
          )}
        </nav>
      </div>
    </header>
  );
}
