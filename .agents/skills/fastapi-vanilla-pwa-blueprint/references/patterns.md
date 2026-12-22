# Reference Patterns: FastAPI + Vanilla JS PWA

Reusable implementation patterns extracted from `D:\antigravity\app-hoc-tieng-anh`.

## 1. FastAPI No-Cache Root & MD5 TTS Cache (`main.py`)

```python
import hashlib
from pathlib import Path
from typing import Literal
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
import edge_tts

static_dir = Path("static")
audio_cache_dir = static_dir / "audio_cache"
audio_cache_dir.mkdir(parents=True, exist_ok=True)

VOICE_MAP = {"vi": "vi-VN-HoaiMyNeural", "en": "en-US-AnaNeural"}

class TTSRequest(BaseModel):
    text: str = Field(..., max_length=200)
    lang: Literal["vi", "en"] = "en"

@app.get("/")
def read_root():
    return FileResponse(
        static_dir / "index.html",
        headers={
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0",
        },
    )

@app.post("/api/tts")
async def generate_tts(req: TTSRequest):
    clean_text = req.text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text không được để trống")

    voice = VOICE_MAP.get(req.lang, "en-US-AnaNeural")
    cache_key = hashlib.md5(f"{req.lang}_{clean_text}".encode("utf-8")).hexdigest()
    filename = f"{cache_key}.mp3"
    file_path = audio_cache_dir / filename

    if not file_path.exists() or file_path.stat().st_size == 0:
        file_path.unlink(missing_ok=True)
        try:
            communicate = edge_tts.Communicate(clean_text, voice)
            await communicate.save(str(file_path))
            if not file_path.exists() or file_path.stat().st_size == 0:
                file_path.unlink(missing_ok=True)
                raise HTTPException(status_code=500, detail="Edge TTS sinh file rỗng")
        except HTTPException:
            raise
        except Exception as e:
            file_path.unlink(missing_ok=True)
            raise HTTPException(status_code=500, detail=f"Lỗi TTS: {str(e)}")

    return {"url": f"/static/audio_cache/{filename}"}
```

## 2. Fetch with Timeout (`AbortController`)

```javascript
async fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timeoutId);
  }
}
```

## 3. Screen Module Lifecycle & Timer Hygiene (`static/js/<screen>.js`)

```javascript
const FeatureScreen = {
  isActive: false,
  isLocked: false,
  rafId: null,
  timers: [],
  _lastTapAt: 0,

  addTimer(fn, delay) {
    const id = setTimeout(() => {
      this.timers = this.timers.filter(t => t !== id);
      if (this.isActive) fn();
    }, delay);
    this.timers.push(id);
    return id;
  },

  clearTimers() {
    this.timers.forEach(id => clearTimeout(id));
    this.timers = [];
  },

  cleanup() {
    this.isActive = false;
    this.isLocked = false;
    this.clearTimers();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
};

window.FeatureScreen = FeatureScreen;
```

## 4. Safari iPadOS 0ms Audio-to-Mic Handoff

```javascript
prepareForSpeechRecognition() {
  this.speechSessionId = (this.speechSessionId || 0) + 1;
  this.isSpeechRecording = true;
  this.playSequence = (this.playSequence || 0) + 1;
  this.stopAudio(); // Dừng HTMLAudioElement & resolve Promise cũ đồng bộ

  if (window.speechSynthesis?.cancel) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
  if (this.audioCtx && this.audioCtx.state === "running") {
    try { this.audioCtx.suspend().catch(() => {}); } catch {}
  }
  return this.speechSessionId;
}

async restoreAfterSpeechRecognition(sessionId) {
  if (typeof sessionId === "number" && sessionId !== this.speechSessionId) return;
  this.isSpeechRecording = false;
  if (this.audioCtx && (this.audioCtx.state === "suspended" || this.audioCtx.state === "interrupted")) {
    try { await this.audioCtx.resume(); } catch {}
  }
}
```

## 5. Offline Media Optimization Guidelines (`scripts/`)

- **Images**: Fetch from Wikimedia/Commons with descriptive `User-Agent`, retry on HTTP 429 with linear/exponential backoff, convert to `RGB`, `thumbnail((512, 512), Image.Resampling.LANCZOS)`, save as `JPEG` (`quality=85, optimize=True`).
- **Sounds**: Normalize via `ffmpeg` to `.mp3`, duration `1.2–1.8s`, size `< 60KB`, stored under `static/sounds/<word_id>.mp3`.
- **Randomization**: Always use Fisher-Yates shuffle and avoid repeating the immediately previous prompt/praise (`lastPraise`, `lastQuestionIndex`).

## 6. Deployment Blueprint (`render.yaml`)

```yaml
services:
  - type: web
    name: my-fastapi-pwa
    runtime: python
    plan: free
    buildCommand: pip install -r requirements.txt
    startCommand: uvicorn main:app --host 0.0.0.0 --port $PORT
    envVars:
      - key: PYTHON_VERSION
        value: 3.10.14
```
