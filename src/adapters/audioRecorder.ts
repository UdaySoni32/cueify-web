'use client';

export interface RecordedClip {
  audioBase64: string;
  mimeType: string;
  durationSeconds: number;
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return '';
}

/**
 * Records a short voice clip (up to maxMs) before uploading to /api/stt (Sarvam AI).
 */
export async function startAudioClipRecorder(options: {
  maxMs?: number;
  onStop: (clip: RecordedClip) => void;
  onError: (msg: string) => void;
}): Promise<() => void> {
  if (!isMediaRecorderSupported()) {
    options.onError('Audio recording is not supported in this browser.');
    return () => {};
  }

  let cancelledBeforeStart = false;
  let stopImpl: () => void = () => {
    cancelledBeforeStart = true;
  };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    options.onError('Microphone permission denied. Allow mic access or use Wispr Flow Dictation Pad.');
    return () => {};
  }

  if (cancelledBeforeStart) {
    stream.getTracks().forEach((t) => t.stop());
    return () => {};
  }

  const chosenMime = pickSupportedAudioMime();
  let recorder: MediaRecorder;
  try {
    recorder = chosenMime
      ? new MediaRecorder(stream, { mimeType: chosenMime, audioBitsPerSecond: 32000 })
      : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
  } catch {
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      options.onError('Audio recording format is not supported on this device.');
      return () => {};
    }
  }

  const resolvedMime = recorder.mimeType || chosenMime || 'audio/webm';
  const chunks: Blob[] = [];
  const startedAt = Date.now();
  let stopped = false;

  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.onerror = () => {
    stream.getTracks().forEach((t) => t.stop());
    options.onError('Audio recording error. Please try again.');
  };

  recorder.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    try {
      if (chunks.length === 0) {
        options.onError('No audio captured.');
        return;
      }
      const blob = new Blob(chunks, { type: resolvedMime });
      const durationSeconds = Math.max(1, Math.min(60, Math.round((Date.now() - startedAt) / 1000)));
      const arrayBuffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      options.onStop({
        audioBase64: btoa(binary),
        mimeType: resolvedMime.split(';')[0] || 'audio/webm',
        durationSeconds,
      });
    } catch {
      options.onError('Failed to encode recorded audio clip.');
    }
  };

  try {
    recorder.start(250);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    options.onError('Could not start audio recorder.');
    return () => {};
  }

  const maxTimer = setTimeout(() => {
    if (!stopped && recorder.state !== 'inactive') {
      stopped = true;
      recorder.stop();
    }
  }, options.maxMs ?? 45_000);

  stopImpl = () => {
    clearTimeout(maxTimer);
    if (!stopped && recorder.state !== 'inactive') {
      stopped = true;
      recorder.stop();
    }
  };

  return stopImpl;
}
