import { execFileSync } from 'node:child_process';
import { NextResponse } from 'next/server';

const GITHUB_WEB_URL = 'https://api.github.com/repos/UdaySoni32/cueify-web/commits/main';
const FORCE_COOLDOWN_MS = 30_000;
let cached: { sha: string | null; checkedAtMs: number; error?: string } | null = null;

function resolveLocalWebSha(): string {
  const fromEnv = process.env.NEXT_PUBLIC_BUILD_SHA?.trim();
  if (fromEnv && /^[a-f0-9]{7,40}$/i.test(fromEnv)) {
    return fromEnv.slice(0, 7).toLowerCase();
  }
  try {
    const out = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      timeout: 2000,
    }).trim();
    return /^[a-f0-9]{7,40}$/i.test(out) ? out.slice(0, 7).toLowerCase() : 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const force = searchParams.get('refresh') === '1' || searchParams.get('refresh') === 'true';
  const currentSha = resolveLocalWebSha();

  if (process.env.DISABLE_GITHUB_UPDATE_CHECK === 'true' || Boolean(process.env.NEXT_PUBLIC_CUEIFY_API_URL?.trim())) {
    return NextResponse.json({
      deployMode: 'local',
      autoUpdateRequested: false,
      updateInProgress: false,
      localSelfUpdateEnabled: false,
      canTriggerUpdate: false,
      lastUpdate: null,
      server: { currentSha: 'local-demo', latestSha: null, updateAvailable: false },
      web: { currentSha, latestSha: null, updateAvailable: false },
      checkedAt: new Date().toISOString(),
    });
  }

  const ageMs = cached ? Date.now() - cached.checkedAtMs : Number.POSITIVE_INFINITY;
  if (!cached || (force && ageMs >= FORCE_COOLDOWN_MS) || ageMs > 90_000) {
    try {
      const res = await fetch(GITHUB_WEB_URL, {
        headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'cueify-web/1.0' },
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) {
        cached = { sha: null, checkedAtMs: Date.now(), error: `GitHub HTTP ${res.status}` };
      } else {
        const txt = (await res.text()).trim();
        cached = /^[a-f0-9]{7,40}$/i.test(txt)
          ? { sha: txt.slice(0, 7).toLowerCase(), checkedAtMs: Date.now() }
          : { sha: null, checkedAtMs: Date.now(), error: 'Unexpected GitHub SHA response' };
      }
    } catch (err) {
      cached = { sha: null, checkedAtMs: Date.now(), error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  return NextResponse.json({
    deployMode: 'local',
    autoUpdateRequested: false,
    updateInProgress: false,
    localSelfUpdateEnabled: false,
    canTriggerUpdate: false,
    lastUpdate: null,
    server: { currentSha: 'local-demo', latestSha: null, updateAvailable: false },
    web: {
      currentSha,
      latestSha: cached.sha,
      updateAvailable: Boolean(cached.sha && currentSha !== 'unknown' && cached.sha !== currentSha),
      error: cached.error,
    },
    checkedAt: new Date().toISOString(),
  });
}
