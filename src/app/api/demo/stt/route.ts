import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'SARVAM_API_KEY not set in Zero-Key Demo Mode — use Browser Mic or Wispr Flow Dictation Pad.' },
    { status: 503 }
  );
}
