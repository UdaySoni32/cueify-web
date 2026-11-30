# Cueify (`cueify.in`) — YouTube Demo Video Production Plan (3:00–3:30 min)

> **Goal:** Produce a high-retention, crystal-clear product demo YouTube video showing **Cueify live at `https://cueify.in`**, highlighting **Wispr Flow dictation & 1-click OAuth PKCE**, **editable A2UI v1.0 cards**, **calm Hinglish + English reminders**, **`/analysis` live telemetry**, **Cueify MCP (`POST /mcp`)**, and **zero-key Docker judge verification**.

---

## 1. Pre-Recording Setup Checklist (10 Minutes Before Recording)

### Display & Recording Specs (OBS Studio / Loom)
- **Resolution & FPS:** `1920x1080` (16:9 Landscape), `60 fps` (or `30 fps` sharp crisp screen text).
- **Browser Zoom:** Chrome / Edge at `110%` zoom (clean typography, zero squinting on YouTube mobile!). Close extra tabs and bookmarks bar (`Ctrl+Shift+B`).
- **Two Windows Ready:**
  1. **Browser Window A (`https://cueify.in`)** — signed in cleanly as `hello@cueify.in` (clear test tasks first or keep 1–2 realistic tasks, verify `Notifications & Push` allowed if demonstrating browser alert).
  2. **Terminal Window B (Clean dark font, 16pt)** — open in `cueify-web` ready to show `docker compose up --build` (pre-pulled images so judge boot takes seconds!) and optionally one Claude/Cursor or `curl` `/mcp` test call.
- **Audio & Mic:** Use clean mic (quiet room, ~15 cm from mouth, noise suppression filter ON). Keep system notification sounds muted except Cueify's test TTS playback if capturing desktop audio.

---

## 2. Scene-by-Scene Shot List & Voiceover Script (~3 min 15 sec)

| Time | Scene / Visual On Screen | Exact User Actions | Voiceover Script (Teleprompter) |
|---|---|---|---|
| **0:00 – 0:25** | **Hook & The Problem** (`https://cueify.in` Hero + Mobile/Desktop view) | Open `https://cueify.in`. Hover briefly over hero tagline + `Allow Voice & Start`. | *"If you are an Indian student or builder, deadlines don't live in clean calendars — they come in fast Hinglish voice bursts and messy chats: 'Kal 5pm DBMS viva hai, bahut zaroori.' Heavy apps add friction, and silent or spammy reminders break trust. That's why I built **Cueify (`cueify.in`)** — a calm, voice-first execution assistant powered by Wispr Flow and editable A2UI cards."* |
| **0:25 – 1:05** | **Wispr Flow Brain-Dump + Batch A2UI Card** | Focus **Wispr Flow Dictation & Brain-Dump Pad**. Dictate via Wispr Flow (or mic): *"Kal subah milk lana hai, Friday ko DBMS assignment submit karna hai bahut zaroori, aur Physics lab notes verify karne hain."* Hit submit. Show the multi-task **Batch Confirmation Card**. Toggle/edit one chip (`critical`), click **Save All**. | *"Instead of forcing me to type one task at a time, Cueify's **Wispr Flow Dictation Pad** accepts an entire messy Hinglish brain-dump at once. Behind the scenes, Groq (`qwen/qwen3.8-27b`) — or our zero-cost deterministic parser when offline — splits it into structured tasks with exact IST due dates and urgency chips. Notice Cueify never overwrites anything silently: every action renders as an editable **A2UI v1.0 confirmation card** so you approve with a tap or say 'Haan'."* |
| **1:05 – 1:35** | **Multilingual Voice Query, Transparency & Quiet Hours** | Switch/point to Language Picker (`Hindi / Hinglish (Tested)` vs `Telugu (Beta)`). Ask/click quick prompt `"Is hafte kya baaki hai?"`. Mark one task **Done** on the Pending board. | *"Cueify speaks back answers across Hindi, Hinglish, and English-India — while staying honest with Beta badges on Telugu and Tamil so untested voice prompts fall back to safe tap approval. Ask 'Is hafte kya baaki hai?' and it filters what's urgent right now."* |
| **1:35 – 2:10** | **Live `/analysis` Telemetry Dashboard** | Click **Analysis** (`/analysis`) in top nav. Slowly scroll through the live Completion Donut ring, 7-day capture trend bars, Language breakdown, Channel mix, and AI Quota meters. | *"Inside **Analysis (`/analysis`)**, Cueify tracks everything live: task completion rate, 7-day voice capture cadence, Hinglish-vs-English split, active reminder channels, and daily quota usage for LLM extraction, Sarvam AI HD voice (`saarika:v2.5`), and MCP tool calls."* |
| **2:10 – 2:45** | **1-Click Wispr OAuth, Web Push & Cueify MCP (`/mcp`)** | Open **Settings**. Show: (1) **Email OTP** (`hello@cueify.in` via Resend), (2) **Connect Wispr Flow** (1-click OAuth 2.1 + PKCE button), (3) **Enable Browser Notifications & Push** (`sw.js`), (4) **Cueify MCP Server** -> click **Mint Token** (`cue_mcp_...`), and optionally run 1 live `curl` / Claude `/mcp` task creation showing SSE sync updating the Board instantaneously! | *"Cueify works seamlessly across laptop and phone. Users verify cleanly with Email OTP, connect Wispr Flow notes in one click over OAuth 2.1 PKCE, enable background PWA Web Push alerts, and even mint scoped tokens for **Cueify MCP (`POST /mcp`)** — so Claude, Cursor, or external coding agents can read and check off tasks cleanly."* |
| **2:45 – 3:15** | **Zero-Key Open Source Docker Demo + Closing CTA** | Switch to Terminal Window B showing `git clone https://github.com/UdaySoni32/cueify-web && docker compose up --build`, open `http://localhost:3000` in incognito showing zero secrets + honest `"Key not set"` badges in Settings, then cut back to Slide 8 / `https://cueify.in`. | *"Best of all, the frontend is open-source and zero-key judge ready: run `docker compose up --build` on `cueify-web`, and the entire voice studio, brain-dump splitter, WhatsApp simulator, and `/analysis` dashboard boot on port 3000 with zero API keys required. Try it live at **cueify.in** — links in the description."* |

---

## 3. YouTube Upload Metadata (Copy-Paste Ready)

### Title Options (Pick #1 for Clarity + Search)
1. **`Cueify (cueify.in) — Hinglish Voice-First Task OS with Wispr Flow, A2UI Cards & MCP`**
2. `I Built a Calm Voice-First Execution OS for Hinglish Chaos (Wispr Flow + A2UI + MCP)`

### Description Template
```text
Cueify (`https://cueify.in`) turns messy Hinglish & English voice bursts into verified tasks, quiet-hours reminders, and agentic MCP workflows—without breaking user trust.

🌐 Try Live: https://cueify.in
📊 Live Project Telemetry: https://cueify.in/analysis
💻 Open-Source Frontend (Zero-Key Docker Demo): https://github.com/UdaySoni32/cueify-web

⏱️ Chapters:
0:00 Problem: WhatsApp & Hinglish Voice Chaos
0:25 Multi-Task Brain Dump with Wispr Flow + A2UI v1.0 Cards
1:05 Cross-Language Search, Multilingual Tiers & Board Sync
1:35 Live Project Analytics Dashboard (/analysis)
2:10 1-Click Wispr Flow OAuth PKCE, PWA Web Push & Cueify MCP (/mcp)
2:45 Zero-Key Judge Setup (docker compose up --build)

🛠️ Tech Stack:
- Next.js 16 (App Router), Tailwind CSS, A2UI Dynamic Cards, Installable PWA (`sw.js`)
- Express 5 + Node 24 (`node:sqlite`), Email/Phone OTP (Resend), SSE Real-Time Sync
- Wispr Flow MCP OAuth 2.1 + PKCE, Groq (`qwen/qwen3.8-27b`), Sarvam AI (`saarika:v2.5`)
- Hosted Cueify MCP Server (`POST /mcp`) with SHA-256 Scoped Personal Access Tokens
```

### YouTube Tags
`Wispr Flow, AI Voice Assistant, A2UI, Model Context Protocol, MCP Server, Hinglish AI, Sarvam AI, Next.js, Productivity App, Hackathon Demo, Cueify`

---

## 4. High-CTR Thumbnail Blueprint (`1280 x 720`)
- **Background:** Dark navy (`#0F172A`) gradient matching Slide 1 of [CUEIFY_PITCH_DECK.pdf](file:///home/widnows/orca/workspaces/Cue/cueify-web/CUEIFY_PITCH_DECK.pdf).
- **Left Half (Bold 3-4 Word Hook):**
  - Top Badge (Emerald `#10B981`): `LIVE ON CUEIFY.IN`
  - Headline (White, 84pt Heavy): `Speak Hinglish.` / `Never Miss.`
- **Right Half (Visual Proof):**
  - Clean slightly tilted screenshot cutout of an **A2UI Batch Card** showing `"Kal 5pm DBMS Assignment [Critical]"` with a glowing `"Save All"` button + subtle Wispr mic wave icon.
- **Keep Bottom-Right Clean:** Leave bottom-right empty so YouTube's video timestamp overlay (`3:15`) never covers your text.

---

## 5. Post-Recording Quick QA Before Uploading Unlisted/Public
- [ ] **No Secrets Visible:** Re-scrub the timeline carefully — make sure `.env`, Resend API keys, VAPID private keys, and OTP emails/codes or freshly minted unrevoked `cue_mcp_...` tokens are NOT visible (revoke any demo `cue_mcp_...` token right after recording!).
- [ ] **Captions / Subtitles:** Upload auto-captions or clean `.srt` after YouTube processes so Hinglish phrases (*"kal tak"*, *"bahut zaroori"*, *"haan"*) display accurately.
- [ ] **Check Audio Levels:** Spoken voice sits cleanly around `-14 LUFS`, crisp and louder than browser TTS chime.
