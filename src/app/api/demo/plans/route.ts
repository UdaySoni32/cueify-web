import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    paymentsEnabled: false,
    note: 'Approximate preview plans (Zero-Key Local Demo Mode — payments disabled).',
    plans: [
      {
        id: 'free',
        name: 'Free (Starter)',
        priceInrMonthly: 0,
        tagline: 'Browser Mic, Wispr Flow Dictation Pad & local parsing forever free.',
        limits: { llmCallsPerDay: 5, sarvamSttSecondsPerMonth: 0, waTemplatesPerMonth: 0 },
      },
      {
        id: 'student',
        name: 'Starter / Student',
        priceInrMonthly: 49,
        tagline: 'WhatsApp reminders + 10 mins/mo hybrid Sarvam HD Voice.',
        limits: { llmCallsPerDay: 100, sarvamSttSecondsPerMonth: 600, waTemplatesPerMonth: 25 },
      },
      {
        id: 'voice_pro',
        name: 'Voice Pro',
        priceInrMonthly: 149,
        tagline: '60 mins/mo Sarvam HD Voice anywhere + Cueify MCP Server.',
        limits: { llmCallsPerDay: 300, sarvamSttSecondsPerMonth: 3600, waTemplatesPerMonth: 60 },
      },
    ],
    usage: { llmCallsToday: 0, sttSecondsMonth: 0, waTemplatesMonth: 0, mcpCallsToday: 0 },
    wisprConnected: false,
  });
}
