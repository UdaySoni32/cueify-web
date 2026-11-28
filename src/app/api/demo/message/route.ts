import { z } from 'zod';
import { getBoardViews } from '@/demo/board';
import { handleMessage } from '@/demo/handleMessage';
import {
  getOrCreateUser,
  getSession,
  listAgentJobsForUser,
  listReminderLogs,
  listSimWhatsAppMessages,
  listTasks,
} from '@/demo/store';

const DemoMessageSchema = z
  .object({
    userId: z.string().min(1).max(120).regex(/^[a-zA-Z0-9_.:@-]+$/).optional(),
    channel: z.enum(['web', 'call']).default('web'),
    text: z.string().max(4000).optional().default(''),
    languageHint: z.string().max(24).optional(),
    action: z
      .object({
        name: z.string().min(1).max(64),
        context: z.record(z.unknown()).optional(),
        source: z.enum(['tap', 'voice']).optional(),
      })
      .optional(),
  })
  .refine((v) => v.text.trim().length > 0 || Boolean(v.action), {
    message: 'Please speak or type a message.',
  });

export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => null);
    const parsed = DemoMessageSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0]?.message || 'Invalid request' }, { status: 400 });
    }

    const userId = parsed.data.userId || 'demo-student';
    const output = await handleMessage({
      userId,
      channel: parsed.data.channel,
      text: parsed.data.text,
      languageHint: parsed.data.languageHint,
      action: parsed.data.action,
    });

    const user = output.deletedData ? null : getOrCreateUser(userId);
    const tasks = output.deletedData ? [] : listTasks(userId);

    return Response.json({
      output,
      user,
      tasks,
      board: getBoardViews(tasks),
      reminderLogs: output.deletedData ? [] : listReminderLogs(userId, 25),
      agentJobs: output.deletedData ? [] : listAgentJobsForUser(userId),
      simWhatsApp: output.deletedData ? [] : listSimWhatsAppMessages(userId, 40),
      session: output.deletedData ? null : getSession(userId),
    });
  } catch (err) {
    console.error('[Demo API /message] error:', err);
    return Response.json({ error: 'Something went wrong processing your message.' }, { status: 500 });
  }
}
