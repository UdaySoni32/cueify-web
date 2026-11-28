import { z } from 'zod';
import { getBoardViews } from '@/demo/board';
import { handleMessage } from '@/demo/handleMessage';
import { isWhatsAppWindowOpen } from '@/demo/reminders';
import { addSimWhatsAppMessage, getOrCreateUser, listSimWhatsAppMessages, listTasks } from '@/demo/store';

const DemoWaSchema = z.object({
  userId: z.string().min(1).max(120).regex(/^[a-zA-Z0-9_.:@-]+$/).optional(),
  text: z.string().trim().min(1).max(2000),
  messageType: z.enum(['text', 'voice_note']).default('text'),
});

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = DemoWaSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message || 'Message text is required' }, { status: 400 });
  }

  const { userId = 'demo-student', text, messageType } = parsed.data;
  const user = getOrCreateUser(userId);
  addSimWhatsAppMessage({
    user_id: user.id,
    direction: 'inbound',
    message_type: messageType,
    text: messageType === 'voice_note' ? `[Voice note transcript]: ${text}` : text,
    status: 'received',
  });

  const output = await handleMessage({
    userId: user.id,
    channel: messageType === 'voice_note' ? 'whatsapp_voice' : 'whatsapp_text',
    text,
    languageHint: user.language,
  });

  const refreshed = getOrCreateUser(user.id);
  if (refreshed.whatsapp_opt_in && isWhatsAppWindowOpen(refreshed)) {
    addSimWhatsAppMessage({
      user_id: refreshed.id,
      direction: 'outbound',
      message_type: 'text',
      text: output.replyText,
      status: 'delivered',
    });
  }

  const tasks = listTasks(userId);
  return Response.json({
    output,
    user: refreshed,
    tasks,
    board: getBoardViews(tasks),
    simWhatsApp: listSimWhatsAppMessages(userId, 40),
  });
}
