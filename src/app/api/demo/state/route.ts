import { NextResponse } from 'next/server';
import { getBoardViews } from '@/demo/board';
import {
  getOrCreateUser,
  getSession,
  listAgentJobsForUser,
  listReminderLogs,
  listSimWhatsAppMessages,
  listTasks,
} from '@/demo/store';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('userId') || 'demo-student';

  const user = getOrCreateUser(userId);
  const tasks = listTasks(userId);
  const board = getBoardViews(tasks);
  const reminderLogs = listReminderLogs(userId, 25);
  const agentJobs = listAgentJobsForUser(userId);
  const simWhatsApp = listSimWhatsAppMessages(userId, 40);
  const session = getSession(userId);

  return NextResponse.json({
    user,
    tasks,
    board,
    reminderLogs,
    agentJobs,
    simWhatsApp,
    session,
    envStatus: {
      mode: 'local-demo',
      llmConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
      sarvamConfigured: Boolean(process.env.SARVAM_API_KEY),
      googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
      whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      bridgeConfigured: Boolean(process.env.CUE_BRIDGE_TOKEN),
    },
  });
}
