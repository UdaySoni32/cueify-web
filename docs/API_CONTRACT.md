# Cueify Web <-> Server API Contract (`v1`)

`cueify-web` communicates with `cueify-server` using `NEXT_PUBLIC_CUEIFY_API_URL` (e.g. `http://127.0.0.1:4000` in dev, `https://api.cueify.in` in production). When `NEXT_PUBLIC_CUEIFY_API_URL` is unset, `cueify-web` falls back to `/api/demo/*` for zero-key standalone Docker execution.

## Endpoints

### `GET /health`
Returns `{ ok: true, service: "cueify-server", phase: number }`.

### `GET /api/state?userId=<id>`
Returns `{ user, tasks, board, reminderLogs, agentJobs, simWhatsApp, session, envStatus }`.

### `POST /api/message`
Body:
```json
{
  "userId": "string",
  "channel": "web | call",
  "text": "string",
  "languageHint": "hi-IN | en-IN | te-IN | ...",
  "action": { "name": "string", "context": {}, "source": "tap | voice" }
}
```
Returns `{ output: CoreOutput, user, tasks, board, reminderLogs, agentJobs, simWhatsApp, session }`.
`output.cards` contains official A2UI `v1.0` message envelopes (`createSurface`, `updateComponents`, `updateDataModel`) targeting catalog `https://cue.local/catalogs/v1.json`, plus `fallbackData`.

### `PATCH /api/settings`
Updates `language`, `primary_channel`, `fallback_channel`, `whatsapp_opt_in`, `quiet_hours`, `consent_given`, `phone`.

### `POST /api/reminders/tick`
Runs the reminder engine and returns `{ alerts, logsCreated, tasks, board, reminderLogs, simWhatsApp }`.

### `POST /api/whatsapp/simulate`
Simulates inbound WhatsApp `text` or `voice_note` transcript through `handleMessage` and returns `{ output, user, tasks, board, simWhatsApp }`.
