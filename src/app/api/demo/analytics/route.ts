import { NextRequest, NextResponse } from 'next/server';
import { getDemoAnalyticsReport } from '@/demo/analytics';

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('userId') || 'demo-student';
  const userId = /^[a-zA-Z0-9_-]{1,64}$/.test(raw) ? raw : 'demo-student';
  return NextResponse.json(getDemoAnalyticsReport(userId));
}
