'use client';

import { listenOnce, speakText } from './webVoice';

export interface CallModeController {
  stop: () => void;
}

export function startCallModeLoop(params: {
  language: string;
  initialPrompt: string;
  onUserUtterance: (transcript: string) => Promise<{ spokenLine: string; endCall?: boolean }>;
  onStateChange: (state: 'speaking' | 'listening' | 'processing' | 'ended') => void;
  onError: (msg: string) => void;
}): CallModeController {
  let stopped = false;
  let cancelListen: (() => void) | null = null;

  const listenNext = () => {
    if (stopped) return;
    params.onStateChange('listening');
    cancelListen = listenOnce({
      language: params.language,
      onResult: async (transcript) => {
        if (stopped) return;
        if (/^(stop|bye|end call|band karo|ruk jao)\b/i.test(transcript.trim())) {
          stopped = true;
          params.onStateChange('ended');
          speakText('Call ended. Talk soon.', params.language);
          return;
        }
        params.onStateChange('processing');
        try {
          const res = await params.onUserUtterance(transcript);
          if (stopped) return;
          params.onStateChange('speaking');
          speakText(res.spokenLine, params.language, () => {
            if (stopped || res.endCall) {
              stopped = true;
              params.onStateChange('ended');
              return;
            }
            listenNext();
          });
        } catch {
          params.onError('Could not process your call turn.');
          if (!stopped) listenNext();
        }
      },
      onError: (msg) => {
        if (stopped) return;
        params.onError(msg);
        stopped = true;
        params.onStateChange('ended');
      },
    });
  };

  params.onStateChange('speaking');
  queueMicrotask(() => {
    if (stopped) return;
    speakText(params.initialPrompt, params.language, () => {
      listenNext();
    });
  });

  return {
    stop: () => {
      stopped = true;
      cancelListen?.();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      params.onStateChange('ended');
    },
  };
}
