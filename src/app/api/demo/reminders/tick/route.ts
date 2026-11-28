import { NextResponse } from 'next/server';
import { getBoardViews } from '@/demo/board';
import { runReminderTick } from '@/demo/reminders';
import { listReminderLogs, listSimWhatsAppMessages, listTasks } from '@/demo/store';

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { userId?: string };
    const userId = body.userId || 'demo-student';
    const { alerts, logs } = await runReminderTick(new Date());
    const userAlerts = alerts.filter((a) => a.userId === userId);
    const tasks = listTasks(userId);

    return NextResponse.json({
      alerts: userAlerts,
      logsCreated: logs.length,
      tasks,
      board: getBoardViews(tasks),
      reminderLogs: listReminderLogs(userId, 25),
      simWhatsApp: listSimWhatsAppMessages(userId, 40),
    });
  } catch {
    return NextResponse.json({ error: 'Reminder tick failed' }, { status: 500 });
  }
}
