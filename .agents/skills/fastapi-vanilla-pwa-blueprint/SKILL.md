---
name: fastapi-vanilla-pwa-blueprint
description: >-
  Replicates the user's preferred full-stack architecture, tech stack, coding style,
  and Safari iPadOS PWA conventions (FastAPI + Vanilla JS/Tailwind CDN + edge-tts +
  Render/Cloudflare Tunnel) learned from app-hoc-tieng-anh. Use when starting a new
  lightweight web app, educational/interactive PWA, or extending projects built with
  this FastAPI + zero-build Vanilla JS stack.
---

# FastAPI + Vanilla JS PWA Blueprint

Use this skill when building or extending lightweight, touch-first, zero-build web applications and PWAs following the user's established architecture and conventions.

## 1. Tech Stack & Directory Layout

Prefer a **zero-build, single-repo** structure stored under `D:\antigravity\<project-name>\`:

```text
<project-name>/
├── main.py                  # Single-file FastAPI app (REST API + StaticFiles + no-cache "/")
├── requirements.txt         # Minimal pinned-floor deps (fastapi, uvicorn, pydantic>=2, edge-tts)
├── render.yaml              # Render free-tier web service blueprint (Python 3.10.14)
├── .env.example             # Documented env vars (e.g., RENDER_DEPLOY_HOOK); .env gitignored
├── .gitignore               # Ignores .venv/, __pycache__/, .env, audio_cache/*.mp3, *.log, *.bat
├── data/
│   └── <dataset>.json       # UTF-8 structured app data (topics, items, dialogues)
├── scripts/                 # Offline Python ETL/media scripts (Pillow, ffmpeg, retry/backoff)
└── static/
    ├── index.html           # PWA shell, Tailwind CDN, Start Overlay, multi-section <main>
    ├── manifest.json        # Standalone PWA manifest (landscape/portrait, inline SVG icon)
    ├── js/
    │   ├── state.js         # Global AppState singleton (state, localStorage, fetch, audio, router)
    │   └── <screen>.js      # One singleton object per screen (HomeScreen, LearnScreen, ...)
    ├── images/              # Optimized 512x512 JPEG (quality=85)
    ├── sounds/              # Short real MP3 clips (1.2-1.8s, <60KB)
    └── audio_cache/         # Generated edge-tts MP3 cache (.gitkeep tracked, *.mp3 ignored)
```

## 2. Backend Conventions (`main.py`)

1. **Pydantic v2 Validation**: Validate all request payloads strictly with `BaseModel`, `Field(max_length=...)`, and `Literal[...]`.
2. **No-Cache Root HTML**: Serve `static/index.html` at `/` with `Cache-Control: no-cache, no-store, must-revalidate` so Safari PWA always picks up updated JS versions.
3. **Health Check**: Expose `GET /api/ping` returning `{"status": "ok", ...}`.
4. **MD5-Cached TTS (`POST /api/tts`)**:
   - Use `edge-tts` (`vi-VN-HoaiMyNeural` for `vi`, `en-US-AnaNeural` for `en`).
   - Cache to `static/audio_cache/{md5(lang_text)}.mp3`.
   - Always check for and delete `0`-byte corrupted cache files before regenerating.
5. **Runtime Port**: Support `PORT` env var (`int(os.environ.get("PORT", 8000))`) bound to `0.0.0.0` for both LAN Wi-Fi access and Render deployment.

## 3. Frontend Architecture (`static/`)

1. **Zero-Build Global Modules**:
   - Use Tailwind CSS via CDN and plain ES6+ JS files loaded via `<script src="/static/js/<name>.js?v=XX">`.
   - **Cache Busting Rule**: Whenever editing any file in `static/js/`, bump `?v=XX` consistently across all `<script>` tags in `static/index.html`.
2. **Single-Page Multi-Screen Routing**:
   - Declare `<section id="screen-<name>" class="hidden ...">` in `index.html`.
   - Route exclusively through `AppState.showScreen(screenId)`.
   - Every interactive screen MUST implement `cleanup()` (canceling `requestAnimationFrame`, clearing tracked `timers[]`, stopping speech/audio, and resetting flags) and `AppState.showScreen()` MUST invoke it before switching screens.
3. **Resilient Networking & UI States**:
   - Wrap every `fetch()` with `AbortController` timeouts (4s for JSON data, 6s for TTS).
   - Always implement **Loading**, **Error (with Retry button)**, and **Empty** states.
4. **Namespaced `localStorage`**:
   - Prefix all keys with `<app>_` (e.g., `dau_stars`, `dau_daily_progress`, `dau_weak_words`, `dau_learned_${topicId}`).
   - Always wrap `localStorage.getItem/setItem` and `JSON.parse` in `try/catch` with safe defaults.
5. **Anti-Spam & Touch Ergonomics**:
   - Guard tap handlers with lock flags (`isLocked`, `_isStarting`) and timestamp debouncing (`Date.now() - _lastTapAt < 400`).
   - Apply `touch-action: manipulation` on buttons, `-webkit-user-select: none` on `html, body`, `@media (prefers-reduced-motion: reduce)`, semantic `aria-label`s, and `aria-hidden="true"` on decorative emojis.

## 4. Safari iPadOS Audio & Speech Rules

Consult [references/patterns.md](./references/patterns.md) for drop-in code templates before implementing audio or microphone features:

- **First-Tap Audio Unlock**: Render a full-screen `#start-overlay` modal that resumes the shared `AudioContext` and primes `AppState.audioPlayer` inside the user's first click.
- **Singleton Audio & 0ms Feedback**: Use one shared `AppState.audioPlayer` + `AppState.getAudioContext()`. Synthesize instant 0ms feedback chimes via Web Audio API oscillators; pre-fetch upcoming TTS URLs (`ttsUrlCache`, `preloadPromise`).
- **0ms Mic Handoff**: Before starting `SpeechRecognition`, synchronously stop HTML audio and suspend `AudioContext` inside the tap gesture (`prepareForSpeechRecognition()`), tracking a monotonically increasing `speechSessionId`. Always resume safely in `restoreAfterSpeechRecognition(sessionId)`.

## 5. Coding Style, Git & Workflow Rules

- **Language**: Write code comments and user-facing copy in natural, concise Vietnamese; use English identifiers (`camelCase` in JS, `snake_case` in Python/JSON IDs, `UPPER_SNAKE_CASE` for constants).
- **Commits**: Use Conventional Commits (`feat(scope): ...`, `fix(scope): ...`) with clear Vietnamese summaries (include `(?v=XX)` when bumping static scripts).
- **Local Python Execution**: Always run Python via the project's virtual environment (`.venv\Scripts\python.exe`), never assuming global `python` is on PATH.
- **HTTPS Local Testing**: When testing Web Speech API / PWA on iPadOS over LAN, pair `uvicorn` (port 8000) with `cloudflared tunnel --url http://127.0.0.1:8000` (auto-reconnect `.bat` scripts kept gitignored).
- **Verification**: Before finishing any change, verify syntax/imports with `.venv\Scripts\python.exe`, confirm `/api/ping` and `/api/topics` return HTTP 200, and check `git status` to ensure `.env`, `.log`, and `audio_cache/*.mp3` are not staged.
