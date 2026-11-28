import type { Importance, LanguageTier } from './types';

export const TESTED_BASE_LANGUAGES = new Set(['en-IN', 'en', 'hi-IN', 'hi', 'hinglish']);

export function getTestedLanguages(): Set<string> {
  const tested = new Set(TESTED_BASE_LANGUAGES);
  if (process.env.CUE_TESTED_TELUGU === 'true') {
    tested.add('te-IN');
    tested.add('te');
  }
  return tested;
}

export function normalizeLanguage(lang?: string | null, text?: string): string {
  if (text) {
    if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
    if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
    if (/\b(kal|parson|shaam|subah|raat|karna|hai|zaroori|baaki|haan|nahi|bol do|hafte|kya|abhi|mera)\b/i.test(text)) {
      return 'hinglish';
    }
    if (/\b(repu|ellundi|cheyali|chala|mukhyam|enti)\b/i.test(text)) {
      return 'te-IN';
    }
  }
  if (!lang) return 'en-IN';
  const lower = lang.trim().toLowerCase();
  if (lower === 'hinglish') return 'hinglish';
  if (lower.startsWith('hi')) return 'hi-IN';
  if (lower.startsWith('te')) return 'te-IN';
  if (lower.startsWith('en')) return 'en-IN';
  return lang.trim();
}

export function getLanguageTier(language: string): LanguageTier {
  const tested = getTestedLanguages();
  const normalized = normalizeLanguage(language);
  return tested.has(normalized) ? 'tested' : 'beta';
}

export function getSpeechLangCode(language: string): string {
  if (language === 'hinglish' || language.startsWith('hi')) return 'hi-IN';
  if (language.startsWith('te')) return 'te-IN';
  if (language.startsWith('en')) return 'en-IN';
  return language;
}

export function isVoiceAffirmative(text: string): boolean {
  const clean = text.trim().toLowerCase();
  return /^(haan|ha|han|yes|yeah|yep|confirm|approve|ok|okay|theek hai|thik hai|kar do|sure|ji|sahi hai|avunu|sare)\b/.test(clean);
}

export function isVoiceNegative(text: string): boolean {
  const clean = text.trim().toLowerCase();
  return /^(nahi|na|no|cancel|mat karo|stop|ruko|reject|vaddu|kadu)\b/.test(clean);
}

export function isVoiceApprovalAllowed(language: string): boolean {
  return getLanguageTier(language) === 'tested';
}

export function formatDueHuman(dueAt: string | null, language: string): string {
  if (!dueAt) {
    if (language === 'hi-IN' || language === 'hinglish') return 'samay tay nahi';
    if (language === 'te-IN') return 'samayam nirnayinchaledu';
    return 'no due time';
  }
  const date = new Date(dueAt);
  if (Number.isNaN(date.getTime())) return dueAt;
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  return formatted;
}

export function importanceLabel(importance: Importance, language: string): string {
  if (language === 'hi-IN' || language === 'hinglish') {
    if (importance === 'critical') return 'bahut zaroori';
    if (importance === 'important') return 'zaroori';
    return 'normal';
  }
  if (language === 'te-IN') {
    if (importance === 'critical') return 'chala mukhyam';
    if (importance === 'important') return 'mukhyam';
    return 'sadharana';
  }
  return importance;
}

export function getConsentPrompt(language: string): { text: string; spoken: string } {
  if (language === 'hi-IN' || language === 'hinglish') {
    return {
      text: 'Main aapki aawaz sirf task banane ke liye sunungi aur audio save nahi karungi. Kya main shuru kar sakti hoon? Haan ya Start bolein.',
      spoken: 'Main aapki aawaz sirf task banane ke liye sunungi, audio save nahi hoga. Kya main shuru karoon?',
    };
  }
  if (language === 'te-IN') {
    return {
      text: '[Beta] Task create cheyadaniki matrame mee voice vintanu, audio save cheyanu. Start cheyamantara?',
      spoken: 'Task create cheyadaniki matrame mee voice vintanu, audio save cheyanu. Start cheyamantara?',
    };
  }
  return {
    text: 'I only use your voice to create and manage tasks and never store raw audio. Can I start listening?',
    spoken: 'I only use your voice for tasks and never store raw audio. Can I start listening?',
  };
}

export function buildConfirmationCopy(
  title: string,
  dueAt: string | null,
  importance: Importance,
  language: string,
  tier: LanguageTier
): { reply: string; spoken: string } {
  const dueStr = formatDueHuman(dueAt, language);
  const impStr = importanceLabel(importance, language);
  const betaPrefix = tier === 'beta' ? '[Beta] ' : '';

  if (language === 'hi-IN' || language === 'hinglish') {
    const line = `${betaPrefix}Task: ${title}, samay ${dueStr}, ${impStr}. Confirm karne ke liye haan bolein ya button dabayein.`;
    return { reply: line, spoken: line };
  }
  if (language === 'te-IN') {
    const line = `${betaPrefix}Task: ${title}, samayam ${dueStr}, ${impStr}. Confirm cheyadaniki button nokkandi.`;
    return { reply: line, spoken: line };
  }
  const line = `${betaPrefix}Task: ${title}, due ${dueStr}, ${impStr}. Say yes or tap confirm.`;
  return { reply: line, spoken: line };
}
