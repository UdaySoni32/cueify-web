'use client';

import { getSpeechLangCode } from '@/shared/language';

export interface SpeechSupportStatus {
  sttSupported: boolean;
  ttsSupported: boolean;
  availableVoices: string[];
  hasVoiceForLanguage: (lang: string) => boolean;
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function getSpeechSupportStatus(): SpeechSupportStatus {
  const sttSupported = Boolean(getSpeechRecognitionCtor());
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const voices = ttsSupported ? window.speechSynthesis.getVoices() : [];
  const availableVoices = voices.map((v) => v.lang);

  return {
    sttSupported,
    ttsSupported,
    availableVoices,
    hasVoiceForLanguage: (lang: string) => {
      if (!ttsSupported) return false;
      if (availableVoices.length === 0) return true; // voices load asynchronously on Chrome
      const targetPrefix = getSpeechLangCode(lang).split('-')[0].toLowerCase();
      return availableVoices.some((v) => v.toLowerCase().startsWith(targetPrefix));
    },
  };
}

export function listenOnce(options: {
  language: string;
  onResult: (transcript: string) => void;
  onError: (friendlyMessage: string) => void;
  onEnd?: () => void;
}): () => void {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError(
      'Voice capture works best in Chrome on Android or Desktop. You can use the text box below.'
    );
    options.onEnd?.();
    return () => {};
  }

  const recognition = new Ctor();
  recognition.lang = getSpeechLangCode(options.language);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  let settled = false;

  recognition.onresult = (event) => {
    settled = true;
    const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
    if (!transcript) {
      options.onError('I did not catch that. Please tap the mic and speak again.');
      return;
    }
    options.onResult(transcript);
  };

  recognition.onerror = (event) => {
    settled = true;
    switch (event.error) {
      case 'not-allowed':
      case 'service-not-allowed':
        options.onError('Microphone permission was denied. Allow mic access or type below.');
        break;
      case 'no-speech':
        options.onError('No speech detected. Try speaking closer to the mic.');
        break;
      case 'audio-capture':
        options.onError('No microphone was found on this device. Please use text entry.');
        break;
      case 'network':
        options.onError('Speech recognition network error. Check your connection or type below.');
        break;
      default:
        options.onError('Could not hear clearly. Please try again or type your task.');
    }
  };

  recognition.onend = () => {
    if (!settled) {
      // Ended quietly without result/error
    }
    options.onEnd?.();
  };

  try {
    recognition.start();
  } catch {
    options.onError('Microphone is busy. Please wait a second and try again.');
    options.onEnd?.();
  }

  return () => {
    try {
      recognition.abort();
    } catch {
      // ignore
    }
  };
}

export function speakText(
  text: string,
  language: string,
  onDone?: () => void
): { spoke: boolean; missingVoice: boolean } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    onDone?.();
    return { spoke: false, missingVoice: true };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = getSpeechLangCode(language);
    utterance.lang = targetLang;
    utterance.rate = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const prefix = targetLang.split('-')[0].toLowerCase();
    const matched = voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix));

    if (matched) {
      utterance.voice = matched;
    }

    const missingVoice = voices.length > 0 && !matched;
    utterance.onend = () => onDone?.();
    utterance.onerror = () => onDone?.();

    window.speechSynthesis.speak(utterance);
    return { spoke: true, missingVoice };
  } catch {
    onDone?.();
    return { spoke: false, missingVoice: true };
  }
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export function showCueBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  new Notification(title, { body, tag: `cue-${title}` });
  return true;
}
