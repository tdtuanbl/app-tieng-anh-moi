// Quản lý trạng thái toàn cục ứng dụng học tiếng Anh cho bé Đậu
const AppState = {
  voiceMode: localStorage.getItem("dau_voice_mode") || "bilingual", // "bilingual" | "english"
  playbackRate: parseFloat(localStorage.getItem("dau_playback_rate") || "1.2"),
  stars: parseInt(localStorage.getItem("dau_stars") || "0", 10),
  topics: [],
  currentTopic: null,
  audioPlayer: new Audio(),
  currentAudioResolve: null,
  audioCtx: null,
  playSequence: 0,
  ttsUrlCache: new Map(),
  currentTtsAbort: null,
  speechSessionId: 0,
  isSpeechRecording: false,

  // Trạng thái tải âm thanh & tải dữ liệu
  isAudioLoading: false,
  isAudioPlaying: false,
  topicFetchLoading: false,
  topicFetchError: false,
  audioListeners: [],

  // Đăng ký lắng nghe thay đổi trạng thái âm thanh
  addAudioListener(fn) {
    if (typeof fn === "function" && !this.audioListeners.includes(fn)) {
      this.audioListeners.push(fn);
    }
  },

  removeAudioListener(fn) {
    this.audioListeners = this.audioListeners.filter(listener => listener !== fn);
  },

  notifyAudioState(isLoading, isPlaying) {
    this.isAudioLoading = isLoading;
    this.isAudioPlaying = isPlaying;
    this.audioListeners.forEach(fn => {
      try { fn(isLoading, isPlaying); } catch (e) { console.error(e); }
    });
  },

  // Khởi tạo ban đầu
  async init() {
    this.updateStarsDisplay();
    this.updateVoiceModeUI();
    this.updatePlaybackRateUI();
    this.applyPlaybackRate();

    // Đảm bảo luôn giữ tốc độ đọc mỗi khi audio phát trên iPad/Safari
    if (this.audioPlayer) {
      this.audioPlayer.addEventListener("play", () => {
        this.applyPlaybackRate();
      });
    }

    await this.fetchTopics();
  },

  // Trả về chuỗi ngày YYYY-MM-DD theo giờ máy cục bộ
  getLocalDateKey(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  },

  // Đọc tiến độ sao hôm nay (tối đa mục tiêu 5 ⭐/ngày, tự reset khi sang ngày mới) & chuỗi ngày 🔥
  getDailyProgress() {
    const today = this.getLocalDateKey(0);
    const yesterday = this.getLocalDateKey(-1);
    let data = { date: today, starsToday: 0, streak: 0, lastActiveDate: "" };
    try {
      const raw = localStorage.getItem("dau_daily_progress");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const sameDay = parsed.date === today;
          const activeStreak = (parsed.lastActiveDate === today || parsed.lastActiveDate === yesterday)
            ? (parseInt(parsed.streak, 10) || 0)
            : 0;
          data = {
            date: today,
            starsToday: sameDay ? Math.max(0, parseInt(parsed.starsToday, 10) || 0) : 0,
            streak: activeStreak,
            lastActiveDate: parsed.lastActiveDate || ""
          };
        }
      }
    } catch {}
    return {
      date: data.date,
      starsToday: data.starsToday,
      goal: 5,
      streak: data.streak,
      lastActiveDate: data.lastActiveDate
    };
  },

  // Ghi nhận sao vào mục tiêu ngày & cập nhật chuỗi ngày 🔥
  recordDailyStar(amount = 1) {
    const today = this.getLocalDateKey(0);
    const yesterday = this.getLocalDateKey(-1);
    const cur = this.getDailyProgress();
    const nextStarsToday = cur.starsToday + Math.max(0, amount);
    let nextStreak = cur.streak;
    let nextLastActive = cur.lastActiveDate;

    if (amount > 0 && cur.lastActiveDate !== today) {
      nextStreak = (cur.lastActiveDate === yesterday) ? (cur.streak + 1) : 1;
      nextLastActive = today;
    }

    try {
      localStorage.setItem("dau_daily_progress", JSON.stringify({
        date: today,
        starsToday: nextStarsToday,
        streak: nextStreak,
        lastActiveDate: nextLastActive
      }));
    } catch {}
  },

  // Tăng sao & lưu bộ nhớ
  addStars(amount = 1) {
    this.stars += amount;
    localStorage.setItem("dau_stars", this.stars);
    this.recordDailyStar(amount);
    this.updateStarsDisplay();
  },

  updateStarsDisplay() {
    const el = document.getElementById("star-count");
    if (el) el.textContent = this.stars;
  },

  // Chuyển đổi chế độ giọng nói
  setVoiceMode(mode) {
    this.voiceMode = mode;
    localStorage.setItem("dau_voice_mode", mode);
    this.updateVoiceModeUI();
  },

  toggleVoiceMode() {
    const nextMode = this.voiceMode === "bilingual" ? "english" : "bilingual";
    this.setVoiceMode(nextMode);
  },

  updateVoiceModeUI() {
    const btn = document.getElementById("btn-voice-mode");
    if (!btn) return;
    if (this.voiceMode === "bilingual") {
      btn.innerHTML = `<span class="text-base sm:text-lg" aria-hidden="true">🇻🇳+🇬🇧</span> <span class="hidden xs:inline">Song ngữ</span>`;
      btn.className = "px-2.5 sm:px-3.5 py-1.5 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs sm:text-sm transition-all shadow-sm flex items-center gap-1.5 active:scale-95";
      btn.setAttribute("aria-label", "Chế độ hiện tại: Song ngữ Việt Anh. Chạm để đổi sang 100% tiếng Anh");
    } else {
      btn.innerHTML = `<span class="text-base sm:text-lg" aria-hidden="true">🇬🇧</span> <span class="hidden xs:inline">100% Tiếng Anh</span>`;
      btn.className = "px-2.5 sm:px-3.5 py-1.5 rounded-2xl bg-blue-100 hover:bg-blue-200 text-blue-900 font-bold text-xs sm:text-sm transition-all shadow-sm flex items-center gap-1.5 active:scale-95";
      btn.setAttribute("aria-label", "Chế độ hiện tại: 100% Tiếng Anh. Chạm để đổi sang Song ngữ");
    }
  },

  // Áp dụng tốc độ đọc cho AudioPlayer
  applyPlaybackRate() {
    if (this.audioPlayer) {
      this.audioPlayer.playbackRate = this.playbackRate;
      this.audioPlayer.defaultPlaybackRate = this.playbackRate;
    }
  },

  // Xoay vòng tốc độ đọc: 1.0x (Chậm) -> 1.2x (Vừa - Mặc định) -> 1.4x (Nhanh) -> 1.0x
  togglePlaybackRate() {
    let nextRate = 1.2;
    if (Math.abs(this.playbackRate - 1.0) < 0.05) {
      nextRate = 1.2;
    } else if (Math.abs(this.playbackRate - 1.2) < 0.05) {
      nextRate = 1.4;
    } else {
      nextRate = 1.0;
    }
    this.setPlaybackRate(nextRate);
  },

  setPlaybackRate(rate) {
    this.playbackRate = rate;
    localStorage.setItem("dau_playback_rate", rate.toString());
    this.applyPlaybackRate();
    this.updatePlaybackRateUI();
  },

  updatePlaybackRateUI() {
    const label = document.getElementById("speed-label");
    if (label) {
      label.textContent = `${this.playbackRate}x`;
    }
    const btn = document.getElementById("btn-speed");
    if (btn) {
      btn.setAttribute("aria-label", `Tốc độ đọc của cô giáo: ${this.playbackRate}x. Chạm để thay đổi`);
    }
  },

  // Quản lý danh sách từ bé hay quên (đọc <50% hoặc chọn sai) trong localStorage (tối đa 20 từ, không trùng)
  getWeakWords() {
    try {
      const raw = localStorage.getItem("dau_weak_words");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(w => w && w.id) : [];
    } catch {
      return [];
    }
  },

  recordWeakWord(word) {
    if (!word || !word.id) return;
    const list = this.getWeakWords().filter(w => w.id !== word.id);
    list.unshift({
      id: word.id,
      topicId: (this.currentTopic && this.currentTopic.id) || ""
    });
    try {
      localStorage.setItem("dau_weak_words", JSON.stringify(list.slice(0, 20)));
    } catch {}
  },

  clearWeakWord(wordId) {
    if (!wordId) return;
    const list = this.getWeakWords().filter(w => w.id !== wordId);
    try {
      localStorage.setItem("dau_weak_words", JSON.stringify(list));
    } catch {}
  },

  getWeakWordObjects(limit = 5) {
    const weakEntries = this.getWeakWords();
    if (weakEntries.length === 0 || !Array.isArray(this.topics)) return [];
    const wordMap = new Map();
    for (const topic of this.topics) {
      if (!topic || !Array.isArray(topic.words)) continue;
      for (const w of topic.words) {
        if (w && w.id && !wordMap.has(w.id)) {
          wordMap.set(w.id, w);
        }
      }
    }
    const result = [];
    for (const entry of weakEntries) {
      const obj = wordMap.get(entry.id);
      if (obj) result.push(obj);
      if (result.length >= limit) break;
    }
    return result;
  },

  // Lấy danh mục từ vựng với cơ chế bắt lỗi & Timeout 4s
  async fetchTopics() {
    this.topicFetchLoading = true;
    this.topicFetchError = false;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    try {
      const res = await fetch("/api/topics", { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        const data = await res.json();
        this.topics = data.topics || [];
        this.topicFetchError = (!this.topics || this.topics.length === 0);
      } else {
        this.topicFetchError = true;
      }
    } catch (err) {
      clearTimeout(timeoutId);
      console.error("Lỗi nạp topics:", err);
      this.topicFetchError = true;
    } finally {
      this.topicFetchLoading = false;
    }
  },

  // Thử tải lại danh mục chủ đề khi gặp lỗi
  async retryFetchTopics() {
    await this.fetchTopics();
    if (window.HomeScreen && typeof window.HomeScreen.render === "function") {
      window.HomeScreen.render();
    }
  },

  // Lấy hoặc khởi tạo AudioContext dùng chung toàn ứng dụng (tự khôi phục cả suspended & interrupted trên iPad Safari)
  getAudioContext() {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx && (this.audioCtx.state === "suspended" || this.audioCtx.state === "interrupted")) {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  },

  // Dừng âm thanh hiện tại, hủy fetch TTS đang dở và giải phóng Promise cũ an toàn
  stopAudio() {
    this.playSequence = (this.playSequence || 0) + 1;
    if (this.currentTtsAbort) {
      try { this.currentTtsAbort.abort(); } catch (e) {}
      this.currentTtsAbort = null;
    }
    if (this.currentAudioResolve) {
      const resolve = this.currentAudioResolve;
      this.currentAudioResolve = null;
      resolve();
    }
    if (this.audioPlayer) {
      this.audioPlayer.pause();
      this.audioPlayer.currentTime = 0;
      this.audioPlayer.ontimeupdate = null;
      this.audioPlayer.onended = null;
      this.audioPlayer.onerror = null;
    }
    this.notifyAudioState(false, false);
  },

  // Giải phóng Audio Session đồng bộ 0ms giữ trọn User Gesture trên Safari iPadOS trước khi mở micro
  prepareForSpeechRecognition() {
    this.speechSessionId = (this.speechSessionId || 0) + 1;
    const currentSessionId = this.speechSessionId;
    this.isSpeechRecording = true;
    this.stopAudio();

    if (window.speechSynthesis && typeof window.speechSynthesis.cancel === "function") {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }

    if (window.LearnScreen) {
      window.LearnScreen.playSequence = (window.LearnScreen.playSequence || 0) + 1;
      window.LearnScreen.isSpeaking = false;
      if (typeof window.LearnScreen.stopRealSound === "function") {
        window.LearnScreen.stopRealSound();
      }
    }

    const contexts = new Set(
      [this.audioCtx, window.LearnScreen && window.LearnScreen.audioCtx].filter(Boolean)
    );
    for (const ctx of contexts) {
      if (ctx.state === "running") {
        try {
          ctx.suspend().catch(() => {});
        } catch (e) {}
      }
    }

    return currentSessionId;
  },

  // Khôi phục lại AudioContext & giải phóng cờ ghi âm an toàn (không để kẹt cờ nếu sessionId hết hạn)
  async restoreAfterSpeechRecognition(sessionId) {
    const anyListening = !!(
      (window.LearnScreen && window.LearnScreen.isListening) ||
      (window.BlasterScreen && window.BlasterScreen.isListening)
    );
    if (typeof sessionId !== "number" || sessionId === this.speechSessionId || !anyListening) {
      this.isSpeechRecording = false;
    }
    if (typeof sessionId === "number" && sessionId !== this.speechSessionId) {
      return;
    }
    const contexts = new Set(
      [this.audioCtx, window.LearnScreen && window.LearnScreen.audioCtx].filter(Boolean)
    );
    for (const ctx of contexts) {
      if (ctx.state === "suspended" || ctx.state === "interrupted") {
        try {
          await ctx.resume();
        } catch (e) {}
      }
    }
  },

  // Nạp trước URL âm thanh TTS vào cache (tối đa 80 mục, không ảnh hưởng audio đang phát)
  async preloadTts(text, lang = "en") {
    if (!text) return null;
    if (!this.ttsUrlCache) this.ttsUrlCache = new Map();
    const cacheKey = `${lang}_${text}`;
    if (this.ttsUrlCache.has(cacheKey)) {
      return this.ttsUrlCache.get(cacheKey);
    }
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.url) {
        if (this.ttsUrlCache.size >= 80) {
          const oldestKey = this.ttsUrlCache.keys().next().value;
          if (oldestKey !== undefined) this.ttsUrlCache.delete(oldestKey);
        }
        this.ttsUrlCache.set(cacheKey, data.url);
        return data.url;
      }
      return null;
    } catch (e) {
      return null;
    }
  },

  // Phát âm thanh TTS qua backend (có ttsUrlCache + playSequence chống fetch cũ ghi đè câu mới)
  async speakText(text, lang = "en") {
    if (!text || this.isSpeechRecording) return;
    this.stopAudio();
    const seq = this.playSequence;

    try {
      if (!this.ttsUrlCache) this.ttsUrlCache = new Map();
      const cacheKey = `${lang}_${text}`;
      let audioUrl = this.ttsUrlCache.get(cacheKey) || null;

      if (!audioUrl) {
        this.notifyAudioState(true, false);

        const controller = new AbortController();
        this.currentTtsAbort = controller;
        const timeoutId = setTimeout(() => controller.abort(), 6000);

        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, lang }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (this.currentTtsAbort === controller) {
          this.currentTtsAbort = null;
        }

        // Chặn request cũ phản hồi muộn ghi đè lên câu mới hoặc phiên ghi âm mới
        if (seq !== this.playSequence || this.isSpeechRecording) return;

        if (!res.ok) {
          this.notifyAudioState(false, false);
          return;
        }
        const data = await res.json();
        if (seq !== this.playSequence || this.isSpeechRecording) return;
        if (!data || !data.url) {
          this.notifyAudioState(false, false);
          return;
        }
        audioUrl = data.url;
        if (this.ttsUrlCache.size >= 80) {
          const oldestKey = this.ttsUrlCache.keys().next().value;
          if (oldestKey !== undefined) this.ttsUrlCache.delete(oldestKey);
        }
        this.ttsUrlCache.set(cacheKey, audioUrl);
      }

      if (seq !== this.playSequence || this.isSpeechRecording) return;

      return new Promise((resolve) => {
        this.currentAudioResolve = resolve;

        const onFinish = () => {
          if (seq === this.playSequence) {
            this.notifyAudioState(false, false);
          }
          if (this.currentAudioResolve === resolve) {
            this.currentAudioResolve = null;
          }
          resolve();
        };

        this.audioPlayer.onended = onFinish;
        this.audioPlayer.onerror = onFinish;

        this.audioPlayer.src = audioUrl;
        this.applyPlaybackRate();

        this.audioPlayer.play().then(() => {
          if (seq === this.playSequence) {
            this.notifyAudioState(false, true);
          }
        }).catch(() => {
          onFinish();
        });
      });
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      console.error("Lỗi phát TTS:", err);
      if (seq === this.playSequence) {
        this.notifyAudioState(false, false);
      }
      if (this.currentAudioResolve) {
        const resolve = this.currentAudioResolve;
        this.currentAudioResolve = null;
        resolve();
      }
    }
  },

  // Phát từ theo chế độ âm thanh
  async speakWord(enText, viText) {
    if (this.voiceMode === "bilingual") {
      await this.speakText(enText, "en");
      const seqAfterEn = this.playSequence;
      await new Promise(r => setTimeout(r, 200));
      if (this.playSequence !== seqAfterEn || this.isSpeechRecording) return;
      await this.speakText(viText, "vi");
    } else {
      await this.speakText(enText, "en");
    }
  },

  // Điều hướng chuyển 5 màn hình & dọn dẹp tài nguyên/âm thanh/vòng lặp màn hình cũ
  showScreen(screenId) {
    this.stopAudio();
    if (screenId !== "screen-learn" && window.LearnScreen) {
      if (typeof window.LearnScreen.stopSpeechRecognition === "function") {
        window.LearnScreen.stopSpeechRecognition(true);
      }
      if (typeof window.LearnScreen.stopRealSound === "function") {
        window.LearnScreen.stopRealSound();
      }
      if (window.LearnScreen.advanceTimer) {
        clearTimeout(window.LearnScreen.advanceTimer);
        window.LearnScreen.advanceTimer = null;
      }
      window.LearnScreen.isSpeaking = false;
    }
    if (screenId !== "screen-blaster" && window.BlasterScreen) {
      if (typeof window.BlasterScreen.cleanup === "function") {
        window.BlasterScreen.cleanup();
      }
    }
    if (screenId !== "screen-racer" && window.RacerScreen) {
      if (typeof window.RacerScreen.cleanup === "function") {
        window.RacerScreen.cleanup();
      } else if (typeof window.RacerScreen.stop === "function") {
        window.RacerScreen.stop();
      }
      window.RacerScreen.isRacing = false;
      window.RacerScreen.isWaitingForQuestion = false;
      window.RacerScreen.isSpawningWave = false;
      window.RacerScreen.nextWaveData = null;
      if (window.RacerScreen.animId) {
        cancelAnimationFrame(window.RacerScreen.animId);
        window.RacerScreen.animId = null;
      }
    }
    if (screenId !== "screen-quiz" && window.QuizScreen) {
      if (typeof window.QuizScreen.cleanup === "function") {
        window.QuizScreen.cleanup();
      } else if (typeof window.QuizScreen.stop === "function") {
        window.QuizScreen.stop();
      }
    }

    const screens = ["screen-home", "screen-learn", "screen-quiz", "screen-racer", "screen-blaster"];
    screens.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        if (id === screenId) {
          el.classList.remove("hidden");
        } else {
          el.classList.add("hidden");
        }
      }
    });

    if (screenId === "screen-home") {
      if (window.HomeScreen && typeof window.HomeScreen.render === "function") {
        window.HomeScreen.render();
      }
    }
    if (screenId === "screen-learn") {
      if (window.LearnScreen && typeof window.LearnScreen.updateNavigationLockUI === "function") {
        window.LearnScreen.updateNavigationLockUI();
      }
    } else {
      const btnHome = document.getElementById("btn-home");
      if (btnHome) {
        btnHome.disabled = false;
        btnHome.classList.remove("opacity-40", "pointer-events-none", "cursor-not-allowed");
        const lockBadge = btnHome.querySelector("[data-lock-badge]");
        if (lockBadge) lockBadge.classList.add("hidden");
      }
    }
  }
};

window.AppState = AppState;
