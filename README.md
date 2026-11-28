# Cueify Web (`cueify-web`) — Open-Source Voice Task & Reminder Client

Public open-source frontend for **Cueify (`cueify.in`)**, built for Round 2 of the **India Runs on Voice** hackathon (Scaler × Wispr Flow).

## One-Command Docker Start (Zero Secrets Required)

Starts on port `3000` immediately with **no `.env` file and no API keys**:

```bash
docker compose up --build
```

Open `http://localhost:3000`. In Zero-Key Demo Mode, optional integrations (Google OAuth, LLM API, Sarvam HD Voice, Meta WhatsApp) display `"Key not set"` in Settings while the full voice/text capture, A2UI cards, board, reminders, and WhatsApp simulation work out of the box.

## Local Development (Without Docker)

```bash
npm install
npm run dev
```

To connect to a running `cueify-server` backend:
```bash
NEXT_PUBLIC_CUEIFY_API_URL=http://127.0.0.1:4000 npm run dev
```

## Testing

```bash
npm run typecheck
npm run build
npx playwright test
```
