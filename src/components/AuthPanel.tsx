'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, MessageSquare, Phone } from 'lucide-react';
import { cueifyClient } from '@/lib/apiClient';
import type { User } from '@/shared/types';

interface AuthPanelProps {
  isRemoteServer: boolean;
  googleOAuthConfigured?: boolean;
  user: User | null;
  onAuthenticated: () => void;
}

export function AuthPanel({ isRemoteServer, user, onAuthenticated }: AuthPanelProps) {
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');

  // Email OTP state
  const [email, setEmail] = useState(user?.email ?? '');
  const [emailChallengeId, setEmailChallengeId] = useState<string | null>(null);
  const [emailOtp, setEmailOtp] = useState('');

  // Phone OTP state
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [phoneChallengeId, setPhoneChallengeId] = useState<string | null>(null);
  const [phoneOtp, setPhoneOtp] = useState('');

  // Optional WhatsApp Reverse-OTP state (once Jio SIM webhook is active)
  const [waChallenge, setWaChallenge] = useState<{
    challengeId: string;
    code: string;
    whatsappLink: string | null;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.email) setEmail(user.email);
    if (user?.phone) setPhone(user.phone);
  }, [user?.email, user?.phone]);

  if (!isRemoteServer) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="font-display text-base font-extrabold text-slate-950">
          Email &amp; Phone Account Sync
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Running in <strong>Zero-Key Local Demo Mode</strong>. Point{' '}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">NEXT_PUBLIC_CUEIFY_API_URL</code> to your
          laptop/VPS <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">cueify-server</code> to sign in
          and verify accounts with Email OTP &amp; Phone Number OTP across laptop and phone.
        </p>
      </div>
    );
  }

  const handleEmailStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await cueifyClient.startEmailOtp(email);
      setEmailChallengeId(res.challengeId);
      setStatusMsg(
        res.delivery === 'dev_console'
          ? '6-digit verification code printed in your laptop cueify-server terminal.'
          : `Sent a 6-digit verification code to ${email}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send email verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailChallengeId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await cueifyClient.verifyEmailOtp(emailChallengeId, emailOtp);
      setEmailChallengeId(null);
      setEmailOtp('');
      setStatusMsg('Email verified and synced to your account.');
      onAuthenticated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid or expired email OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handlePhoneStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await cueifyClient.startPhoneOtp(phone);
      setPhoneChallengeId(res.challengeId);
      setStatusMsg(
        res.delivery === 'dev_console'
          ? `6-digit SMS code for ${res.phone} printed in your laptop cueify-server terminal.`
          : `Sent a 6-digit SMS verification code to ${res.phone}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send phone verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handlePhoneVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneChallengeId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await cueifyClient.verifyPhoneOtp(phoneChallengeId, phoneOtp);
      setPhoneChallengeId(null);
      setPhoneOtp('');
      setStatusMsg('Phone number verified and linked to your Cueify account.');
      onAuthenticated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid or expired phone OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveUnverifiedPhone = async () => {
    if (!user || !phone.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await cueifyClient.updateSettings({ userId: user.id, phone: phone.trim() });
      setStatusMsg('Phone number saved on profile (pending OTP or WhatsApp verification).');
      onAuthenticated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save phone number.');
    } finally {
      setBusy(false);
    }
  };

  const handleWaStart = async (mode: 'link' | 'login') => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await cueifyClient.startWhatsAppAuth(mode);
      setWaChallenge({ challengeId: res.challengeId, code: res.code, whatsappLink: res.whatsappLink });
      setStatusMsg(`Send "${res.code}" on WhatsApp, then tap Check Verification.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start WhatsApp verification.');
    } finally {
      setBusy(false);
    }
  };

  const handleWaPoll = async () => {
    if (!waChallenge) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await cueifyClient.pollWhatsAppAuth(waChallenge.challengeId);
      if (res.verified) {
        setWaChallenge(null);
        setStatusMsg('WhatsApp phone verified.');
        onAuthenticated();
      } else {
        setStatusMsg('Still waiting for your WhatsApp message…');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification check failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-extrabold text-slate-950">
            Email &amp; Phone Verification
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            {user
              ? `Signed in as ${user.email || user.phone || user.name}`
              : 'Sign in cleanly using Email OTP or Phone OTP to sync laptop & phone.'}
          </p>
        </div>

        {user && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              try {
                await cueifyClient.logout();
                onAuthenticated();
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Logout failed.');
              }
            }}
            className="min-h-[36px] rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
          >
            Sign Out
          </button>
        )}
      </div>

      {/* Verification Status Strip */}
      {user && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Mail className="h-3.5 w-3.5 text-blue-800" aria-hidden="true" />
              <span className="truncate">{user.email || 'No email'}</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                user.email_verified_at
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {user.email_verified_at ? (
                <>
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Verified
                </>
              ) : (
                'Pending'
              )}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Phone className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span className="truncate">{user.phone || 'No phone saved'}</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                user.phone_verified_at
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {user.phone_verified_at ? (
                <>
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Verified
                </>
              ) : (
                'Unverified'
              )}
            </span>
          </div>
        </div>
      )}

      {/* Email vs Phone OTP Switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          aria-pressed={authMethod === 'email'}
          onClick={() => setAuthMethod('email')}
          className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 ${
            authMethod === 'email' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
          }`}
        >
          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{user?.email_verified_at ? 'Update Email' : 'Verify / Login Email'}</span>
        </button>

        <button
          type="button"
          aria-pressed={authMethod === 'phone'}
          onClick={() => setAuthMethod('phone')}
          className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 ${
            authMethod === 'phone' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
          }`}
        >
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{user?.phone_verified_at ? 'Update Phone' : 'Verify / Login Phone'}</span>
        </button>
      </div>

      {/* Email OTP Flow */}
      {authMethod === 'email' && (
        <div className="space-y-2">
          {!emailChallengeId ? (
            <form onSubmit={handleEmailStart} className="flex flex-wrap gap-2">
              <input
                type="email"
                name="email"
                autoComplete="email"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@cueify.in…"
                className="min-h-[42px] flex-1 rounded-xl border border-slate-300 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] rounded-xl bg-blue-900 px-4 text-xs font-bold text-white hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 disabled:opacity-50"
              >
                {busy ? 'Sending…' : 'Send Email OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailVerify} className="flex flex-wrap gap-2">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={emailOtp}
                onChange={(e) => setEmailOtp(e.target.value)}
                placeholder="6-digit Email OTP…"
                className="min-h-[42px] flex-1 rounded-xl border border-slate-300 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:opacity-50"
              >
                Verify Email
              </button>
              <button
                type="button"
                onClick={() => setEmailChallengeId(null)}
                className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700"
              >
                Back
              </button>
            </form>
          )}
        </div>
      )}

      {/* Phone OTP + Optional Save Flow */}
      {authMethod === 'phone' && (
        <div className="space-y-2.5">
          {!phoneChallengeId ? (
            <form onSubmit={handlePhoneStart} className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  type="tel"
                  name="phone"
                  inputMode="tel"
                  autoComplete="tel"
                  spellCheck={false}
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210 or 10-digit mobile…"
                  className="min-h-[42px] flex-1 rounded-xl border border-slate-300 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[42px] rounded-xl bg-blue-900 px-4 text-xs font-bold text-white hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 disabled:opacity-50"
                >
                  {busy ? 'Sending…' : 'Send SMS OTP'}
                </button>
              </div>
              {user && (
                <button
                  type="button"
                  disabled={busy || !phone.trim()}
                  onClick={() => void handleSaveUnverifiedPhone()}
                  className="text-xs font-semibold text-slate-600 underline hover:text-slate-950 disabled:opacity-50"
                >
                  Or save number on profile &amp; verify later when Jio WhatsApp goes live
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handlePhoneVerify} className="flex flex-wrap gap-2">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={phoneOtp}
                onChange={(e) => setPhoneOtp(e.target.value)}
                placeholder="6-digit Phone OTP…"
                className="min-h-[42px] flex-1 rounded-xl border border-slate-300 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:opacity-50"
              >
                Verify Phone
              </button>
              <button
                type="button"
                onClick={() => setPhoneChallengeId(null)}
                className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700"
              >
                Back
              </button>
            </form>
          )}
        </div>
      )}

      {/* Optional Zero-Cost WhatsApp Reverse-OTP (when Jio SIM + Meta Cloud API is active) */}
      <div className="border-t border-slate-100 pt-3">
        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <MessageSquare className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          <span>Zero-SMS-cost WhatsApp Verification (Ready once Jio SIM webhook is connected):</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {user && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleWaStart('link')}
              className="min-h-[38px] flex-1 rounded-xl border border-emerald-600 bg-emerald-50 px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              Link via WhatsApp
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleWaStart('login')}
            className="min-h-[38px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
          >
            Login via WhatsApp
          </button>
        </div>

        {waChallenge && (
          <div className="mt-2.5 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-950">
            <p className="font-bold">Send code: {waChallenge.code}</p>
            <div className="mt-2 flex flex-wrap gap-2">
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
      </div>

      {statusMsg && (
        <p aria-live="polite" className="text-xs font-semibold text-blue-900">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="text-xs font-semibold text-red-700">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
