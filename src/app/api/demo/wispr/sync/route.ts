import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json({
    synced: false,
    source: 'unconfigured',
    message:
      'Wispr MCP requires cueify-server + Wispr OAuth. In Zero-Key Demo Mode, paste or dictate your Wispr notes directly into the Wispr Flow Dictation Pad!',
    cards: [],
  });
}
