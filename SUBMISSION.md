# Cueify (`cueify.in`) — Scaler × Wispr Flow Hackathon Submission Guide

## 1. Repository & Zero-Key Judge Verification Checklist
- **Public GitHub Repo:** `https://github.com/UdaySoni32/cueify-web`
- **One-command startup (`docker-compose.yml`, port `3000`):**
  ```bash
  git clone https://github.com/UdaySoni32/cueify-web.git
  cd cueify-web
  docker compose up --build
  ```
- Starts on **`http://localhost:3000`** immediately with **no `.env` file and zero secret keys**.
- `.env.example` documents all optional keys cleanly.
- Missing keys show honest `"Key not set"` statuses inside Settings while the full Home & Voice Studio (`/`), multi-task brain-dump splitting, A2UI v1.0 cards, WhatsApp simulator, and Project Analysis (`/analysis`) run locally in SQLite demo mode.

---

## 2. Pitch Deck Text Summary (Ready for PDF Export)

### Problem & Solution
- **Problem:** Indian students and founders constantly think of tasks in messy Hinglish/English voice bursts during lectures, commutes, or calls—typing them into heavy apps adds friction, while aggressive alarm/timer apps cause notification fatigue.
- **Solution:** **Cueify (`cueify.in`)** is a calm, voice-first multilingual assistant. Users dictate messy multi-task thoughts via **Wispr Flow** (Desktop / Mobile Keyboard / MCP Notes Sync) or built-in voice, confirm editable **A2UI v1.0** cards before saving, and receive context-aware reminders via Web Push and WhatsApp without spam.

### Who It Is For
- **Primary users:** Indian college students and early-stage builders comfortable with Hinglish, English, Telugu, and Tamil (~40M+ college/early-career knowledge workers in India, ~10M+ active AI-voice & WhatsApp power users).

### Key Dependencies & Fallbacks
- **Voice & Dictation:** Built natively around **Wispr Flow** (Keyboard Dictation Pad + MCP JSON-RPC sync) with hybrid fallback to free **Browser Web Speech API** and **Sarvam AI (`saarika:v2.5`)** HD STT (`POST /api/stt`) when server keys are enabled.
- **LLM Extraction:** Supports **Local Ollama** (GPU testing), **Sarvam AI**, or **Gemini**, degrading cleanly to a **deterministic zero-cost Hinglish/English parser + brain-dump splitter** if external LLM APIs go down or exceed daily plan quotas.
- **Reminders & Auth:** Uses **Email 6-digit OTP**, **Phone OTP / WhatsApp Reverse-OTP**, **SSE real-time sync**, and **installable PWA Web Push** so reminders continue working even without paid SMS/WhatsApp templates.

### Launch Plan
1. Launch live on **`https://cueify.in`** (open-source `cueify-web` + VPS `cueify-server`) for Scaler & Wispr Flow builders.
2. Seed initial **50–200 daily active testers** through campus cohorts, Founder/Builder WhatsApp groups, and Product Hunt / Wispr Flow community showcases.
3. Convert heavy voice/WhatsApp users to approximate **Starter (₹49/mo)** and **Voice Pro (₹149/mo)** tiers while keeping **Free (₹0)** self-sustaining via zero-cost Browser Speech, Wispr Dictation Pad, and PWA Web Push.

---

## 3. 3-Minute Demo Video Walkthrough Script
1. **0:00–0:35 (`cueify.in` Home & Zero-Friction Capture):** Show `cueify.in`, grant voice consent, dictate a multi-task Hinglish brain-dump using **Wispr Flow** inside the **Wispr Dictation Pad**, review & save the Batch Card.
2. **0:35–1:15 (Single A2UI Card + Search/Q&A):** Tap quick prompt `"Is hafte kya baaki hai?"`, show filtered Board + urgency badges, mark a task Done.
3. **1:15–1:55 (Live `/analysis` Page):** Open **Analysis** (`/analysis`) showing live completion donut ring, 7-day capture trend, multilingual split, AI quota meters, and readiness matrix.
4. **1:55–2:35 (Server Sync, Wispr MCP & Cueify MCP):** Show Settings -> Email/Phone OTP sync, linking **Wispr Flow MCP**, generating a **Cueify MCP (`POST /mcp`)** token, and PWA Web Push enablement.
5. **2:35–3:00 (Clean-Room Docker & Open Source):** Show `cueify-web` starting cleanly on `:3000` with zero keys (`Key not set` indicators).
