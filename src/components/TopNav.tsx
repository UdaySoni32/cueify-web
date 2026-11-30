'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Mic, ArrowUpRight } from 'lucide-react';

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
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="group flex items-center gap-2.5 rounded-xl pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B1221] text-white shadow-xs transition-transform duration-150 group-hover:scale-[1.03]">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="9" width="2.5" height="6" rx="1.25" fill="currentColor" opacity="0.65" />
                <rect x="7.5" y="5" width="2.5" height="14" rx="1.25" fill="currentColor" />
                <rect x="12" y="3" width="2.5" height="18" rx="1.25" fill="#10B981" />
                <rect x="16.5" y="7" width="2.5" height="10" rx="1.25" fill="currentColor" />
                <rect x="20.5" y="10" width="2" height="4" rx="1" fill="currentColor" opacity="0.65" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="font-display block truncate text-[17px] font-extrabold leading-tight text-slate-950">
                Cueify
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-500">cueify.in</span>
            </span>
          </Link>

          <span
            data-testid="runtime-mode-badge"
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold sm:inline-flex ${
              mode === 'server'
                ? 'border-emerald-200/90 bg-emerald-50/90 text-emerald-900'
                : 'border-slate-200 bg-slate-100/90 text-slate-700'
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
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1">
            <Link
              href="/"
              aria-current={isHome ? 'page' : undefined}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 sm:text-sm ${
                isHome
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Workspace</span>
            </Link>

            <Link
              href="/analysis"
              aria-current={isAnalysis ? 'page' : undefined}
              data-testid="nav-analysis-link"
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 sm:text-sm ${
                isAnalysis
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Analysis</span>
            </Link>
          </div>

          {onJumpToWorkspace && isHome && (
            <button
              type="button"
              onClick={onJumpToWorkspace}
              className="hidden min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 text-xs font-bold text-white shadow-xs transition-colors duration-150 hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 md:inline-flex"
            >
              <span>Open Studio</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          {userEmail && (
            <span
              title={userEmail}
              className="hidden max-w-[165px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 lg:inline"
            >
              {userEmail}
            </span>
          )}
        </nav>
      </div>
    </header>
  );
}
