'use client';

import React, { useState } from 'react';
import { cueifyClient } from '@/lib/apiClient';
import type { User } from '@/shared/types';

interface AuthPanelProps {
  isRemoteServer: boolean;
  googleOAuthConfigured: boolean;
  user: User | null;
  onAuthenticated: () => void;
}

export function AuthPanel({ isRemoteServer, googleOAuthConfigured, user, onAuthenticated }: AuthPanelProps) {
  const [email, setEmail] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [waChallenge, setWaChallenge] = useState<{ challengeId: string; code: string; whatsappLink: string | null } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!isRemoteServer) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Account &amp; Multi-Device Sync</h2>
        <p className="mt-1 text-xs text-slate-600">
          Running in <strong>Zero-Key Local Demo Mode</strong>. Set <code>NEXT_PUBLIC_CUEIFY_API_URL</code> to connect
          Google OAuth, Email OTP, and WhatsApp Reverse-OTP across laptop and phone.
        </p>
      </div>
    );
  }

  const googleUrl = cueifyClient.getGoogleAuthUrl();

  const handleEmailStart = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await cueifyClient.startEmailOtp(email);
      setChallengeId(res.challengeId);
      setStatusMsg(
        res.delivery === 'dev_console'
          ? 'Code generated in server dev logs. Enter the 6-digit code below.'
          : 'Check your email for the 6-digit verification code.'
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to send code');
    }
  };

  const handleEmailVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    try {
      await cueifyClient.verifyEmailOtp(challengeId, otp);
      setChallengeId(null);
      setOtp('');
      setStatusMsg('Signed in with Email!');
      onAuthenticated();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Invalid code');
    }
  };

  const handleWaStart = async (mode: 'link' | 'login') => {
    try {
      const res = await cueifyClient.startWhatsAppAuth(mode);
      setWaChallenge({ challengeId: res.challengeId, code: res.code, whatsappLink: res.whatsappLink });
      setStatusMsg(`Send "${res.code}" from WhatsApp to our Cueify number, then tap Check Verification.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not start WhatsApp verification');
    }
  };

  const handleWaPoll = async () => {
    if (!waChallenge) return;
    try {
      const res = await cueifyClient.pollWhatsAppAuth(waChallenge.challengeId);
      if (res.verified) {
        setWaChallenge(null);
        setStatusMsg('WhatsApp verified!');
        onAuthenticated();
      } else {
        setStatusMsg('Still waiting for your WhatsApp message...');
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Verification check failed');
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Account &amp; Verification</h2>
          <p className="text-xs text-slate-600">
            {user ? `Signed in as ${user.email || user.phone || user.name}` : 'Sign in to sync across laptop & phone'}
            {user?.phone_verified_at ? ` • Verified WhatsApp: ${user.phone}` : ' • WhatsApp phone not linked'}
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={async () => {
              try {
                await cueifyClient.logout();
                onAuthenticated();
              } catch (err) {
                setStatusMsg(err instanceof Error ? err.message : 'Logout failed');
              }
            }}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800"
          >
            Sign Out
          </button>
        )}
      </div>

      {googleOAuthConfigured && googleUrl ? (
        <a
          href={googleUrl}
          className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-bold text-white"
        >
          Continue with Google
        </a>
      ) : (
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Google OAuth: Key not set on server.
        </p>
      )}

      {!challengeId ? (
        <form onSubmit={handleEmailStart} className="flex gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Or sign in with email..."
            className="min-h-[42px] flex-1 rounded-xl border border-slate-300 px-3 text-sm"
          />
          <button type="submit" className="min-h-[42px] rounded-xl bg-blue-700 px-3 text-xs font-bold text-white">
            Send OTP
          </button>
        </form>
      ) : (
        <form onSubmit={handleEmailVerify} className="flex gap-2">
          <input
            type="text"
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            placeholder="6-digit OTP"
            className="min-h-[42px] flex-1 rounded-xl border border-slate-300 px-3 text-sm"
          />
          <button type="submit" className="min-h-[42px] rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white">
            Verify
          </button>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {user && (
          <button
            type="button"
            onClick={() => void handleWaStart('link')}
            className="min-h-[40px] flex-1 rounded-xl border border-emerald-600 bg-emerald-50 px-3 text-xs font-bold text-emerald-900"
          >
            Link / Verify WhatsApp
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleWaStart('login')}
          className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
        >
          Login via WhatsApp
        </button>
      </div>

      {waChallenge && (
        <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-950">
          <p className="font-bold">Send code: {waChallenge.code}</p>
          <div className="mt-2 flex gap-2">
            {waChallenge.whatsappLink && (
              <a
                href={waChallenge.whatsappLink}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white"
              >
                Open WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleWaPoll()}
              className="rounded-lg border border-emerald-700 bg-white px-3 py-1.5 font-bold text-emerald-900"
            >
              Check Verification
            </button>
          </div>
        </div>
      )}

      {statusMsg && <p className="text-xs font-semibold text-blue-800">{statusMsg}</p>}
    </div>
  );
}
