# Cueify Web <-> Server API Contract (`v2` — Phases 0–2)

`cueify-web` communicates with `cueify-server` using `NEXT_PUBLIC_CUEIFY_API_URL`. When unset, `cueify-web` routes to `/api/demo/*` for zero-key standalone Docker execution.

## Auth Endpoints (`/auth`)
- `GET /auth/me` -> `{ authenticated, requireAuth, user }`
- `GET /auth/google` & `GET /auth/google/callback` & `POST /auth/google/exchange`
- `POST /auth/email/start` (`{ email }`) & `POST /auth/email/verify` (`{ challengeId, code }`)
- `POST /auth/whatsapp/start` (`{ mode: 'link' | 'login' }`) & `POST /auth/whatsapp/poll` (`{ challengeId, pollSecret }`)
- `POST /auth/logout`

## Core, Voice & Sync Endpoints (`/api`)
- `GET /health`
- `POST /api/events/ticket` & `GET /api/events?ticket=...` (SSE `board_updated`, `reminder_alert`)
- `POST /api/push/subscribe` (Web Push VAPID subscription)
- `GET /api/state`
- `POST /api/message` (single + multi-task batch brain-dump extraction, `confirm_batch`, A2UI v1.0 cards)
- `PATCH /api/settings`
- `POST /api/reminders/tick`
- `POST /api/stt` (`{ audioBase64, mimeType, durationSeconds, languageHint }` -> Sarvam AI `saarika`/`saaras` or Groq Whisper)
- `POST /api/wispr/token` & `POST /api/wispr/sync` (Wispr Flow MCP OAuth client -> `https://api.wisprflow.ai/connect/mcp`)
- `GET /api/plans` (approximate preview plans + usage counters; `paymentsEnabled: false`)
- `GET|POST /api/whatsapp/webhook` & `POST /api/whatsapp/simulate` (non-prod only)
