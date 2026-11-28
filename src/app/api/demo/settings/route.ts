import { z } from 'zod';
import { getOrCreateUser, updateUser } from '@/demo/store';

const DemoSettingsSchema = z.object({
  userId: z.string().min(1).max(120).regex(/^[a-zA-Z0-9_.:@-]+$/).optional(),
  language: z.string().min(2).max(24).optional(),
  primary_channel: z.enum(['web', 'call', 'whatsapp_text', 'whatsapp_voice']).optional(),
  fallback_channel: z.enum(['web', 'call', 'whatsapp_text', 'whatsapp_voice']).optional(),
  whatsapp_opt_in: z.boolean().optional(),
  quiet_hours: z
    .object({
      enabled: z.boolean().optional(),
      start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    })
    .optional(),
  consent_given: z.boolean().optional(),
  phone: z.string().regex(/^\+?[1-9]\d{6,14}$/).optional(),
});

export async function PATCH(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = DemoSettingsSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: 'Invalid settings payload' }, { status: 400 });
  }

  const { userId = 'demo-student', ...patch } = parsed.data;
  const current = getOrCreateUser(userId);
  const updated = updateUser(userId, {
    language: patch.language ?? current.language,
    primary_channel: patch.primary_channel ?? current.primary_channel,
    fallback_channel: patch.fallback_channel ?? current.fallback_channel,
    whatsapp_opt_in: patch.whatsapp_opt_in ?? current.whatsapp_opt_in,
    quiet_hours: patch.quiet_hours ? { ...current.quiet_hours, ...patch.quiet_hours } : current.quiet_hours,
    consent_given: patch.consent_given ?? current.consent_given,
    consent_given_at:
      patch.consent_given === true && !current.consent_given_at
        ? new Date().toISOString()
        : current.consent_given_at,
    phone: patch.phone ?? current.phone,
  });

  return Response.json({ user: updated });
}
