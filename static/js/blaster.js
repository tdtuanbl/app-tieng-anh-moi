// Trò chơi Phi Thuyền Phá Thiên Thạch cho bé Đậu cùng Cô giáo
const BlasterScreen = {
  topic: null,
  words: [],
  currentIndex: 0,
  totalTargets: 5,
  combo: 0,
  failCount: 0,
  starsEarned: 0,
  isFiring: false,
  isDestroyed: false,
  isVictory: false,
  isActive: false,

  // Canvas & Animation State
  canvas: null,
  ctx: null,
  rafId: null,
  loopId: 0,
  lastTime: 0,
  width: 960,
  height: 460,
  dpr: 1,

  // Space Entities
  starsBg: [],
  planets: [],
  _nebulaCanvas: null,
  _nebulaW: 0,
  _nebulaH: 0,
  _sprites: null,
  _shipGrads: null,
  _wordBadgeCache: null,
  screenShake: 0,
  warpTimer: 0,
  ship: { x: 135, y: 230, baseY: 230, bobPhase: 0, recoil: 0, flash: 0 },
  asteroid: {
    x: 780,
    y: 220,
    targetX: 660,
    minSafeX: 340,
    baseRadius: 66,
    radius: 66,
    rot: 0,
    rotSpeed: 0.35,
    scale: 1,
    hitShake: 0,
    visible: true,
    enteredTarget: false,
    type: "crystal",
    vertices: []
  },
  ASTEROID_TYPES: {
    crystal: {
      id: "crystal",
      label: "Pha Lê Tím",
      scale: 1,
      fill: "#7E22CE",
      stroke: "#F0ABFC",
      highlight: "rgba(233, 213, 255, 0.24)",
      radar: "rgba(236, 72, 153, 0.85)",
      tick: "#22D3EE",
      badgeBorder: "#FDE047",
      shockA: "#38BDF8",
      shockB: "#FACC15",
      shards: ["#C084FC", "#A855F7", "#E879F9", "#38BDF8", "#F472B6"]
    },
    ice: {
      id: "ice",
      label: "Băng Xanh",
      scale: 1,
      fill: "#0284C7",
      stroke: "#BAE6FD",
      highlight: "rgba(224, 242, 254, 0.34)",
      radar: "rgba(56, 189, 248, 0.9)",
      tick: "#E0F2FE",
      badgeBorder: "#7DD3FC",
      shockA: "#7DD3FC",
      shockB: "#E0F2FE",
      shards: ["#E0F2FE", "#7DD3FC", "#38BDF8", "#0EA5E9", "#FFFFFF"]
    },
    gold: {
      id: "gold",
      label: "Vàng Ròng",
      scale: 1.04,
      fill: "#D97706",
      stroke: "#FEF08A",
      highlight: "rgba(254, 240, 138, 0.34)",
      radar: "rgba(250, 204, 21, 0.92)",
      tick: "#FEF08A",
      badgeBorder: "#FACC15",
      shockA: "#FACC15",
      shockB: "#FEF08A",
      shards: ["#FEF08A", "#FACC15", "#F59E0B", "#FDE047", "#FFFFFF"]
    },
    boss: {
      id: "boss",
      label: "Thiên Thạch Vua",
      scale: 1.22,
      fill: "#9D174D",
      stroke: "#FDE047",
      highlight: "rgba(253, 224, 71, 0.26)",
      radar: "rgba(250, 204, 21, 0.95)",
      tick: "#F472B6",
      badgeBorder: "#FACC15",
      shockA: "#F472B6",
      shockB: "#FACC15",
      shards: ["#FACC15", "#F472B6", "#FB7185", "#FDE047", "#38BDF8"]
    }
  },
  projectiles: [],
  flashes: [],
  shockwaves: [],
  fireballs: [],
  shards: [],
  sparks: [],
  flyingStars: [],
  floatingTexts: [],
  confetti: [],
  imageCache: new Map(),

  // Audio, Speech Recognition & Timers
  audioCtx: null,
  timers: [],
  speechSeq: 0,
  speechSessionId: 0,
  speechRecognition: null,
  speechTimeoutTimer: null,
  isListening: false,
  isPlayingSample: false,
  _isStarting: false,
  _lastSpeechTapAt: 0,
  _lastSampleAt: 0,
  _lastStartAt: 0,
  lastPraise: "",
  lastEnPraise: "",

  VI_PRAISES: [
    "Bùm! Đậu bắn trúng siêu đỉnh!",
    "Tuyệt vời Đậu ơi, thiên thạch nổ tung rồi!",
    "Phi thuyền của Đậu siêu quá đi!",
    "Chính xác rồi! Thêm một viên pha lê nữa nè!"
  ],

  EN_PRAISES: [
    "Boom! Direct hit, Đậu!",
    "Awesome shot, Space Captain Đậu!",
    "Super laser blast, Đậu!",
    "Target destroyed! Great job, Đậu!"
  ],

  getAudioContext() {
    if (!this.audioCtx) {
      if (window.AppState && typeof AppState.getAudioContext === "function") {
        this.audioCtx = AppState.getAudioContext();
      } else {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.audioCtx = new AudioCtx();
      }
    }
    if (this.audioCtx && (this.audioCtx.state === "suspended" || this.audioCtx.state === "interrupted")) {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  },

  // Nạp trước URL các câu khen VI/EN vào AppState.ttsUrlCache để phát khen 0ms ngay khi nổ thiên thạch
  preloadPraisesStaggered() {
    if (!window.AppState || typeof AppState.preloadTts !== "function") return;
    const isBi = AppState.voiceMode === "bilingual";
    const primary = (isBi ? this.VI_PRAISES : this.EN_PRAISES).map(text => ({
      text,
      lang: isBi ? "vi" : "en"
    }));
    const secondary = (isBi ? this.EN_PRAISES : this.VI_PRAISES).map(text => ({
      text,
      lang: isBi ? "en" : "vi"
    }));
    [...primary, ...secondary].forEach((item, idx) => {
      this.addTimer(() => {
        if (!this.isActive) return;
        AppState.preloadTts(item.text, item.lang);
      }, 400 + idx * 350);
    });
  },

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

  // Xáo trộn Fisher-Yates
  shuffle(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  },

  // Khởi tạo màn chơi theo chủ đề đang chọn (5 từ mỗi chặng bay)
  start(topicArg) {
    const now = Date.now();
    if (this._isStarting || now - (this._lastStartAt || 0) < 400) return;
    this._isStarting = true;
    this._lastStartAt = now;

    try {
      this.cleanup();
      this.isActive = true;

      const fallbackTopic = (window.AppState && AppState.topics && AppState.topics[0]) || {
        id: "default",
        title: "Vũ trụ Từ vựng",
        icon: "🚀",
        words: []
      };
      const chosenTopic = topicArg || (window.AppState && AppState.currentTopic) || fallbackTopic;
      this.topic = chosenTopic;

      const pool = Array.isArray(chosenTopic.words) ? chosenTopic.words : [];
      const shuffled = this.shuffle(pool);
      this.words = shuffled.slice(0, Math.min(5, shuffled.length));
      this.totalTargets = this.words.length;
      this.currentIndex = 0;
      this.combo = 0;
      this.failCount = 0;
      this.starsEarned = 0;
      this.isFiring = false;
      this.isDestroyed = false;
      this.isVictory = false;
      this.warpTimer = 0;
      this.screenShake = 0;

      this.getAudioContext();
      this.renderShell();

      if (this.totalTargets === 0) {
        this.renderEmptyState();
        return;
      }

      this.initCanvas();
      this.loadCurrentTarget();
      this.startLoop();
      this.preloadPraisesStaggered();
    } finally {
      this._isStarting = false;
    }
  },

  renderEmptyState() {
    const stage = document.getElementById("blaster-stage-wrap");
    if (!stage) return;
    stage.innerHTML = `
      <div class="flex flex-col items-center justify-center h-full text-center p-6 text-white">
        <div class="text-6xl mb-3 animate-bounce">🛸✨</div>
        <h2 class="text-2xl font-black mb-2">Chủ đề này chưa có thiên thạch nào!</h2>
        <p class="text-sky-200 font-bold mb-6">Đậu quay về chọn chủ đề khác để phóng phi thuyền nhé!</p>
        <button onclick="BlasterScreen.goHome()" class="px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-500 text-slate-900 font-black text-lg shadow-lg cursor-pointer active:scale-95 transition-all">
          🏠 Về chọn chủ đề
        </button>
      </div>
    `;
  },

  renderShell() {
    const container = document.getElementById("screen-blaster");
    if (!container) return;

    // Khớp khít chiều cao khung nhìn iPad ngang (1024x768) & điện thoại dọc (390x844), hết cuộn dọc thừa
    container.classList.remove("min-h-[calc(100vh-5.5rem)]", "overflow-y-auto");
    container.classList.add("h-[calc(100dvh-8.25rem)]", "sm:h-[calc(100dvh-8rem)]", "overflow-hidden");

    const topicIcon = (this.topic && this.topic.icon) || "🚀";
    const topicTitle = (this.topic && this.topic.title) || "Vũ trụ Từ vựng";

    container.innerHTML = `
      <div class="w-full h-full flex-1 flex flex-col justify-between rounded-[1.5rem] sm:rounded-[2rem] bg-gradient-to-b from-[#0B1026] via-[#131C42] to-[#1B234A] border-2 sm:border-4 border-indigo-400/30 shadow-2xl overflow-hidden relative select-none">
        
        <!-- 1. THANH TRÊN: VỀ NHÀ, CHỦ ĐỀ & 5 VIÊN PHA LÊ TIẾN ĐỘ -->
        <div class="relative z-20 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-5 py-1.5 sm:py-2 bg-slate-950/85 border-b border-indigo-400/20 shrink-0">
          <div class="flex items-center gap-1.5 sm:gap-3">
            <button onclick="BlasterScreen.goHome()" aria-label="Về trang chủ" class="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl bg-white/10 hover:bg-white/20 text-white font-black text-xs sm:text-sm border border-white/20 flex items-center gap-1 sm:gap-1.5 active:scale-95 transition-all cursor-pointer">
              <span>🏠</span>
              <span>Về nhà</span>
            </button>

            <div class="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl sm:rounded-2xl bg-indigo-500/30 border border-indigo-300/30 text-white font-black text-xs sm:text-sm flex items-center gap-1 sm:gap-1.5 shadow-inner">
              <span aria-hidden="true">${topicIcon}</span>
              <span class="truncate max-w-[110px] sm:max-w-[240px]">${topicTitle}</span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 sm:gap-3">
            <div id="blaster-combo-pill" class="hidden px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-cyan-400 text-slate-950 font-black text-[11px] sm:text-xs shadow-md animate-pulse">
              🌈 SIÊU PHÁO x<span id="blaster-combo-val">3</span>
            </div>

            <div id="blaster-gems" class="flex items-center gap-0.5 sm:gap-1.5 bg-slate-900/80 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full border border-cyan-400/30 shadow-inner" aria-label="Tiến độ 5 viên pha lê">
              ${Array.from({ length: Math.max(1, this.totalTargets) }).map((_, i) => `
                <span id="blaster-gem-${i}" class="text-sm sm:text-xl transition-all duration-300 opacity-35 grayscale">💎</span>
              `).join("")}
            </div>
          </div>
        </div>

        <!-- 2. SÀN BAY TRUNG TÂM: BẦU TRỜI SAO, PHI THUYỀN & THIÊN THẠCH PHA LÊ -->
        <div id="blaster-stage-wrap" class="relative flex-1 w-full min-h-[200px] sm:min-h-[260px] overflow-hidden">
          <canvas id="blaster-canvas" class="absolute inset-0 w-full h-full block"></canvas>

          <!-- Nhãn HUD trạng thái gọn tối đa 2 dòng, không cắt chữ 2 đầu trên 390px -->
          <div id="blaster-feedback-banner" class="pointer-events-none absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-10 w-[calc(100%-1rem)] max-w-xl px-3 sm:px-4 py-1 sm:py-1.5 rounded-2xl sm:rounded-full bg-slate-900/90 border border-cyan-400/40 text-cyan-100 font-black text-[11px] sm:text-sm leading-snug text-center line-clamp-2 shadow-lg transition-all">
            🚀 Khóa mục tiêu! Bé đọc to từ tiếng Anh để bắn nhé!
          </div>

          <!-- Thẻ từ tiếng Anh ẩn dự phòng (nhãn chính vẽ trực tiếp dưới Thiên Thạch trên canvas) -->
          <div id="blaster-word-hud" class="hidden pointer-events-none absolute bottom-3 right-4 sm:right-10 md:right-16 z-10 flex flex-col items-center transition-all duration-300" aria-hidden="true">
            <div class="px-4 sm:px-6 py-2 rounded-2xl bg-slate-950/90 border-2 border-purple-400/70 shadow-[0_0_24px_rgba(168,85,247,0.45)] text-center">
              <div id="blaster-word-en" class="text-xl sm:text-3xl font-black text-white tracking-wide capitalize leading-tight">...</div>
              <div id="blaster-word-vi" class="text-xs sm:text-sm font-bold text-amber-300 mt-0.5">...</div>
            </div>
          </div>
        </div>

        <!-- 3. BẢNG ĐIỀU KHIỂN ĐÁY MÀN HÌNH (GỌN 2 HÀNG TRÊN MOBILE 390px, 1 HÀNG TRÊN iPAD) -->
        <div class="relative z-20 px-2.5 sm:px-5 py-2 sm:py-2.5 bg-slate-950/90 border-t border-indigo-400/20 flex flex-wrap sm:flex-nowrap items-center justify-center gap-2 sm:gap-3.5 shrink-0">
          <button id="btn-blaster-listen" onclick="BlasterScreen.playSample()" aria-label="Nghe mẫu từ vựng" class="order-2 sm:order-1 flex-1 sm:flex-initial justify-center px-3 sm:px-5 py-2 sm:py-3 rounded-xl sm:rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-white font-black text-xs sm:text-base shadow-lg shadow-sky-500/30 border-2 border-sky-200/60 flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap">
            <span class="text-base sm:text-xl" aria-hidden="true">🔊</span>
            <span>Nghe mẫu</span>
          </button>

          <button id="btn-blaster-fire" onclick="BlasterScreen.triggerSpeechFire()" aria-label="Đọc từ để bắn laser" class="order-1 sm:order-2 w-full sm:w-auto sm:min-w-[260px] px-4 sm:px-7 py-2.5 sm:py-3.5 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 active:scale-95 text-slate-950 font-black text-sm sm:text-lg shadow-[0_0_22px_rgba(250,204,21,0.5)] border-2 border-white flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap">
            <span class="text-lg sm:text-2xl" aria-hidden="true">🎙️</span>
            <span>Đọc từ để bắn laser!</span>
          </button>

          <button id="btn-blaster-assist" onclick="BlasterScreen.triggerAssistFire()" disabled aria-label="Bắn trợ giúp cho bé" class="order-3 flex-1 sm:flex-initial justify-center px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl bg-slate-700/60 text-slate-300 font-bold text-[11px] sm:text-sm border border-slate-500/40 flex items-center gap-1 transition-all opacity-50 cursor-not-allowed whitespace-nowrap">
            <span>🔒 Bắn trợ giúp (0/3 lần thử)</span>
          </button>
        </div>

        <!-- 4. MODAL RƯƠNG KHO BÁU VŨ TRỤ KHI HOÀN THÀNH CHẶNG -->
        <div id="blaster-victory-modal" class="hidden absolute inset-0 z-30 bg-slate-950/90 flex items-center justify-center p-4">
          <div class="relative bg-gradient-to-b from-indigo-900 via-slate-900 to-indigo-950 rounded-[2.5rem] p-6 sm:p-8 max-w-md w-full border-4 border-amber-400 shadow-[0_0_50px_rgba(250,204,21,0.4)] text-center text-white">
            <div class="text-6xl sm:text-7xl mb-2 animate-bounce" aria-hidden="true">🧰✨</div>
            <h2 class="text-2xl sm:text-3xl font-black text-amber-300 tracking-tight mb-1">Rương Kho Báu Vũ Trụ!</h2>
            <p class="text-sm sm:text-base font-bold text-sky-100 mb-4">
              Đậu bắn nổ trọn <span id="blaster-victory-count" class="text-amber-300 font-black">5</span> thiên thạch xuất sắc quá!
            </p>
            <div class="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-amber-400/20 border-2 border-amber-300 text-amber-300 font-black text-xl mb-6">
              <span>⭐</span>
              <span>+5 Ngôi Sao Vũ Trụ</span>
            </div>
            <div class="flex flex-col sm:flex-row gap-3 justify-center">
              <button onclick="BlasterScreen.start(BlasterScreen.topic)" class="flex-1 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-95 text-slate-950 font-black text-base sm:text-lg shadow-lg border-2 border-white cursor-pointer transition-all">
                🚀 Bay chặng mới
              </button>
              <button onclick="BlasterScreen.goHome()" class="flex-1 py-3.5 px-5 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 text-white font-black text-base sm:text-lg border border-white/30 cursor-pointer transition-all">
                🏠 Về nhà
              </button>
            </div>
          </div>
        </div>

      </div>
    `;
  },

  initCanvas() {
    this.canvas = document.getElementById("blaster-canvas");
    const wrap = document.getElementById("blaster-stage-wrap");
    if (!this.canvas || !wrap) return;
    this.ctx = this.canvas.getContext("2d");

    this.buildEffectSprites();

    const resize = () => {
      if (!this.canvas || !wrap) return;
      const rect = wrap.getBoundingClientRect();
      this.width = Math.max(320, rect.width || 960);
      this.height = Math.max(240, rect.height || 420);
      // Giới hạn dpr <= 1.5 trên màn hình Retina/iPad lớn để giảm ~44% pixel fill-rate mà vẫn sắc nét
      const maxDpr = this.width >= 600 ? 1.5 : 2;
      this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this._nebulaCanvas = null;
      this._wordBadgeCache = null;
      this.buildShipGradients();

      this.ship.x = Math.max(92, Math.min(165, this.width * 0.16));
      this.ship.baseY = this.height * 0.48;
      this.asteroid.baseRadius = Math.max(50, Math.min(72, Math.min(this.width, this.height) * 0.155));
      this.applyAsteroidRadius();
      this.asteroid.targetX = this.computeAsteroidTargetX();
      this.asteroid.minSafeX = this.computeAsteroidSafeMinX();
      if (this.asteroid.visible) {
        this.asteroid.x = Math.min(this.asteroid.x, this.width - this.asteroid.radius - 32);
        if (this.asteroid.x < this.asteroid.minSafeX) {
          this.asteroid.x = this.asteroid.minSafeX;
        }
      }
      this.asteroid.y = this.height * 0.4;
    };

    this._onResize = resize;
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    resize();

    // Tạo bầu trời sao 3 lớp (parallax depth)
    this.starsBg = Array.from({ length: 75 }, (_, i) => {
      const layer = i % 3;
      return {
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: layer === 0 ? 1.2 : layer === 1 ? 2.1 : 3.1,
        speed: layer === 0 ? 22 : layer === 1 ? 52 : 95,
        alpha: 0.35 + Math.random() * 0.65,
        hue: i % 7 === 0 ? "#7DD3FC" : i % 11 === 0 ? "#FDE68A" : "#FFFFFF"
      };
    });

    // 2 hành tinh xa trôi parallax chậm tạo chiều sâu vũ trụ
    this.planets = [
      {
        type: "ringed",
        x: this.width * 0.44,
        y: this.height * 0.24,
        radius: 34,
        speed: 6.5,
        bodyA: "#818CF8",
        bodyB: "#312E81",
        ringColor: "rgba(253, 224, 71, 0.32)"
      },
      {
        type: "moon",
        x: this.width * 0.84,
        y: this.height * 0.78,
        radius: 22,
        speed: 11,
        bodyA: "#38BDF8",
        bodyB: "#1E3A8A"
      }
    ];
  },

  // Tạo sẵn sprite offscreen cho cầu lửa, chớp nổ, đạn plasma & hào quang để tránh tạo gradient mỗi frame
  buildEffectSprites() {
    if (this._sprites) return;
    const makeRadialSprite = (size, stops) => {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d");
      const half = size / 2;
      const grad = g.createRadialGradient(half, half, 1, half, half, half);
      for (const [offset, color] of stops) {
        grad.addColorStop(offset, color);
      }
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return c;
    };

    const rainbowPalette = ["#F43F5E", "#FBBF24", "#34D399", "#38BDF8", "#A855F7"];
    this._sprites = {
      fireOrange: makeRadialSprite(64, [
        [0, "#FFFFFF"],
        [0.4, "#F97316"],
        [1, "rgba(249, 115, 22, 0)"]
      ]),
      fireYellow: makeRadialSprite(64, [
        [0, "#FFFFFF"],
        [0.4, "#FDE047"],
        [1, "rgba(250, 204, 21, 0)"]
      ]),
      flashCyan: makeRadialSprite(96, [
        [0, "#FFFFFF"],
        [0.45, "#67E8F9"],
        [1, "rgba(56, 189, 248, 0)"]
      ]),
      plasmaCyan: makeRadialSprite(64, [
        [0, "#FFFFFF"],
        [0.45, "#22D3EE"],
        [1, "rgba(34, 211, 238, 0)"]
      ]),
      plasmaRainbow: rainbowPalette.map(hex =>
        makeRadialSprite(64, [
          [0, "#FFFFFF"],
          [0.45, hex],
          [1, "rgba(34, 211, 238, 0)"]
        ])
      ),
      thrusterGlow: makeRadialSprite(64, [
        [0, "rgba(56, 189, 248, 0.75)"],
        [0.5, "rgba(249, 115, 22, 0.35)"],
        [1, "rgba(249, 115, 22, 0)"]
      ])
    };
  },

  // Cache 3 gradient thân tàu & lửa động cơ (chỉ tạo lại khi init/resize, 0 createLinearGradient mỗi frame)
  buildShipGradients() {
    const ctx = this.ctx;
    if (!ctx) return;

    const bodyGrad = ctx.createLinearGradient(-44, -22, 62, 22);
    bodyGrad.addColorStop(0, "#E2E8F0");
    bodyGrad.addColorStop(0.6, "#FFFFFF");
    bodyGrad.addColorStop(1, "#38BDF8");

    const flameCyan = ctx.createLinearGradient(0, 0, -56, 0);
    flameCyan.addColorStop(0, "#38BDF8");
    flameCyan.addColorStop(0.55, "#F97316");
    flameCyan.addColorStop(1, "rgba(250, 204, 21, 0)");

    const flamePink = ctx.createLinearGradient(0, 0, -56, 0);
    flamePink.addColorStop(0, "#F472B6");
    flamePink.addColorStop(0.55, "#F97316");
    flamePink.addColorStop(1, "rgba(250, 204, 21, 0)");

    this._shipGrads = { bodyGrad, flameCyan, flamePink };
  },

  // Cache nền tinh vân đa sắc theo kích thước canvas (chỉ vẽ lại khi resize)
  buildNebulaCanvas() {
    const w = Math.max(1, Math.floor(this.width));
    const h = Math.max(1, Math.floor(this.height));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");

    // Tinh vân tím trung tâm-phải
    const neb1 = g.createRadialGradient(w * 0.72, h * 0.4, 24, w * 0.66, h * 0.44, w * 0.56);
    neb1.addColorStop(0, "rgba(139, 92, 246, 0.28)");
    neb1.addColorStop(0.5, "rgba(14, 165, 233, 0.12)");
    neb1.addColorStop(1, "rgba(11, 16, 38, 0)");
    g.fillStyle = neb1;
    g.fillRect(0, 0, w, h);

    // Dải bụi vũ trụ hồng-xanh mờ phía trên trái
    const neb2 = g.createRadialGradient(w * 0.22, h * 0.2, 16, w * 0.26, h * 0.24, w * 0.42);
    neb2.addColorStop(0, "rgba(236, 72, 153, 0.16)");
    neb2.addColorStop(0.55, "rgba(56, 189, 248, 0.08)");
    neb2.addColorStop(1, "rgba(11, 16, 38, 0)");
    g.fillStyle = neb2;
    g.fillRect(0, 0, w, h);

    // Ánh xanh lục lam sâu góc dưới trái
    const neb3 = g.createRadialGradient(w * 0.18, h * 0.85, 12, w * 0.22, h * 0.85, w * 0.36);
    neb3.addColorStop(0, "rgba(34, 211, 238, 0.14)");
    neb3.addColorStop(1, "rgba(11, 16, 38, 0)");
    g.fillStyle = neb3;
    g.fillRect(0, 0, w, h);

    this._nebulaCanvas = c;
    this._nebulaW = w;
    this._nebulaH = h;
  },

  buildAsteroidPolygon() {
    const pts = [];
    const count = 11;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const jitter = 0.84 + Math.random() * 0.28;
      pts.push({ angle, jitter });
    }
    return pts;
  },

  preloadWordImage(word) {
    if (!word || !word.image_url) return;
    if (this.imageCache.has(word.id)) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    const entry = { img, loaded: false, failed: false };
    img.onload = () => { entry.loaded = true; };
    img.onerror = () => { entry.failed = true; };
    img.src = word.image_url;
    this.imageCache.set(word.id, entry);
  },

  getAsteroidTypeConfig(typeId) {
    const key = typeId || (this.asteroid && this.asteroid.type) || "crystal";
    return (this.ASTEROID_TYPES && this.ASTEROID_TYPES[key]) || this.ASTEROID_TYPES.crystal;
  },

  resolveAsteroidType(index) {
    if (this.totalTargets > 0 && index >= this.totalTargets - 1) {
      return "boss";
    }
    const cycle = ["crystal", "ice", "gold"];
    return cycle[index % cycle.length];
  },

  applyAsteroidRadius() {
    const cfg = this.getAsteroidTypeConfig();
    const base = this.asteroid.baseRadius || Math.max(50, Math.min(72, Math.min(this.width, this.height) * 0.155));
    const maxSafeR = Math.min(86, Math.floor(this.height * 0.22), Math.floor(this.width * 0.22));
    this.asteroid.radius = Math.max(48, Math.min(Math.round(base * (cfg.scale || 1)), maxSafeR));
  },

  computeAsteroidSafeMinX() {
    const minGap = Math.max(96, Math.round(this.width * 0.14));
    return Math.min(this.width - this.asteroid.radius - 36, this.ship.x + this.asteroid.radius + minGap);
  },

  computeAsteroidTargetX() {
    const safeMax = this.width - this.asteroid.radius - 32;
    const safeMin = this.computeAsteroidSafeMinX();
    return Math.max(safeMin, Math.min(this.width * 0.74, safeMax));
  },

  loadCurrentTarget() {
    const word = this.words[this.currentIndex];
    if (!word) return;

    this.isFiring = false;
    this.isDestroyed = false;
    this.failCount = 0;

    // Xoay vòng 3 loại thiên thạch (Pha Lê, Băng Xanh, Vàng Ròng) và Thiên Thạch Vua ở lượt cuối (5/5)
    const typeId = this.resolveAsteroidType(this.currentIndex);
    const typeCfg = this.getAsteroidTypeConfig(typeId);
    this.asteroid.type = typeId;
    this.applyAsteroidRadius();

    // Thiên thạch bắt đầu bên phải, bay vào dứt khoát rồi trôi áp sát cực chậm tới mốc an toàn
    this.asteroid.x = this.width + this.asteroid.radius + 40;
    this.asteroid.targetX = this.computeAsteroidTargetX();
    this.asteroid.minSafeX = this.computeAsteroidSafeMinX();
    this.asteroid.enteredTarget = false;
    this.asteroid.y = this.height * 0.4;
    this.asteroid.scale = typeCfg.scale || 1;
    this.asteroid.hitShake = 0;
    this.asteroid.visible = true;
    this.asteroid.vertices = this.buildAsteroidPolygon();

    this.preloadWordImage(word);
    if (this.words[this.currentIndex + 1]) {
      this.preloadWordImage(this.words[this.currentIndex + 1]);
    }

    if (window.LearnScreen && typeof LearnScreen.preloadRealSound === "function") {
      LearnScreen.preloadRealSound(word.id);
    }

    const enEl = document.getElementById("blaster-word-en");
    const viEl = document.getElementById("blaster-word-vi");
    const hud = document.getElementById("blaster-word-hud");
    if (enEl) enEl.textContent = word.en || "";
    if (viEl) viEl.textContent = word.vi || "";
    if (hud) hud.classList.remove("opacity-0", "scale-75");

    this.updateGemsUI();
    this.updateComboUI();
    this.updateAssistButtonUI();
    if (typeId === "boss") {
      this.setBanner(`👑 THIÊN THẠCH VUA ${this.currentIndex + 1}/${this.totalTargets}: Đọc "${word.en}" để phá vỡ nào!`);
      this.playBossEntranceSound();
    } else {
      this.setBanner(`🎯 ${typeCfg.label} (${this.currentIndex + 1}/${this.totalTargets}): Đọc "${word.en}" để phóng đạn Plasma!`);
    }

    // Tự động đọc mẫu nhẹ khi khóa mục tiêu mới
    this.addTimer(() => {
      if (this.isActive && !this.isDestroyed && !this.isFiring) {
        this.playSample();
      }
    }, 220);
  },

  setBanner(text) {
    const el = document.getElementById("blaster-feedback-banner");
    if (el) el.textContent = text;
  },

  updateGemsUI() {
    for (let i = 0; i < this.totalTargets; i++) {
      const gem = document.getElementById(`blaster-gem-${i}`);
      if (!gem) continue;
      if (i < this.currentIndex) {
        gem.className = "text-base sm:text-xl transition-all duration-300 scale-110 drop-shadow-[0_0_8px_rgba(34,211,238,0.9)]";
      } else if (i === this.currentIndex && !this.isVictory) {
        gem.className = "text-base sm:text-xl transition-all duration-300 opacity-90 animate-pulse";
      } else {
        gem.className = "text-base sm:text-xl transition-all duration-300 opacity-35 grayscale";
      }
    }
  },

  updateComboUI() {
    const pill = document.getElementById("blaster-combo-pill");
    const val = document.getElementById("blaster-combo-val");
    if (!pill) return;
    if (this.combo >= 3) {
      pill.classList.remove("hidden");
      if (val) val.textContent = String(this.combo);
    } else {
      pill.classList.add("hidden");
    }
  },

  updateAssistButtonUI() {
    const btn = document.getElementById("btn-blaster-assist");
    if (!btn) return;
    if (this.failCount < 3) {
      btn.disabled = true;
      btn.className = "order-3 flex-1 sm:flex-initial justify-center px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl bg-slate-700/60 text-slate-300 font-bold text-[11px] sm:text-sm border border-slate-500/40 flex items-center gap-1 transition-all opacity-50 cursor-not-allowed whitespace-nowrap";
      btn.innerHTML = `<span>🔒 Bắn trợ giúp (${this.failCount}/3 lần thử)</span>`;
    } else {
      btn.disabled = false;
      btn.className = "order-3 flex-1 sm:flex-initial justify-center px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl bg-indigo-500 hover:bg-indigo-400 active:scale-95 text-white font-black text-[11px] sm:text-sm shadow-lg shadow-indigo-500/40 border-2 border-indigo-200 flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap";
      btn.innerHTML = `<span>⚡ Bắn trợ giúp (Đã mở)</span>`;
    }
  },

  async playSample() {
    const now = Date.now();
    if (this.isPlayingSample || now - (this._lastSampleAt || 0) < 400) return;
    const word = this.words[this.currentIndex];
    if (!word || !this.isActive) return;

    this.isPlayingSample = true;
    this._lastSampleAt = now;
    try {
      if (window.LearnScreen && typeof LearnScreen.playRealSound === "function") {
        LearnScreen.playRealSound(word.id);
      }
      if (window.AppState && typeof AppState.speakWord === "function") {
        await AppState.speakWord(word.en, word.vi);
      } else if (window.AppState && typeof AppState.speakText === "function") {
        await AppState.speakText(word.en, "en");
      }
    } finally {
      this.isPlayingSample = false;
    }
  },

  updateMicButtonUI(listening = false) {
    const btn = document.getElementById("btn-blaster-fire");
    if (!btn) return;
    if (listening) {
      btn.className = "order-1 sm:order-2 w-full sm:w-auto sm:min-w-[260px] px-4 sm:px-7 py-2.5 sm:py-3.5 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 text-white font-black text-sm sm:text-lg shadow-[0_0_26px_rgba(244,63,94,0.65)] border-2 border-white ring-4 ring-cyan-300/80 animate-pulse flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap";
      btn.innerHTML = `<span class="text-lg sm:text-2xl" aria-hidden="true">🎙️</span><span>Đang nghe Đậu đọc...</span>`;
    } else {
      btn.className = "order-1 sm:order-2 w-full sm:w-auto sm:min-w-[260px] px-4 sm:px-7 py-2.5 sm:py-3.5 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 active:scale-95 text-slate-950 font-black text-sm sm:text-lg shadow-[0_0_22px_rgba(250,204,21,0.5)] border-2 border-white flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap";
      btn.innerHTML = `<span class="text-lg sm:text-2xl" aria-hidden="true">🎙️</span><span>Đọc từ để bắn laser!</span>`;
    }
  },

  stopSpeechRecognition(silent = true) {
    this.speechSessionId += 1;
    if (this.speechTimeoutTimer) {
      clearTimeout(this.speechTimeoutTimer);
      this.speechTimeoutTimer = null;
    }
    const rec = this.speechRecognition;
    this.speechRecognition = null;
    this.isListening = false;
    if (window.AppState) {
      AppState.isSpeechRecording = false;
    }
    if (rec) {
      try {
        rec.onaudiostart = null;
        rec.onspeechstart = null;
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
      } catch (e) {}
      try { rec.abort(); } catch (e) {}
    }
    if (!silent) {
      this.updateMicButtonUI(false);
      if (window.AppState && typeof AppState.restoreAfterSpeechRecognition === "function") {
        AppState.restoreAfterSpeechRecognition();
      }
    }
  },

  // Đợt 2: Thu âm thực tế chuẩn Safari iPadOS (new SpeechRecognition + start() đồng bộ 0ms)
  triggerSpeechFire() {
    if (this.isFiring || this.isDestroyed || this.isVictory || !this.isActive) return;

    const now = Date.now();
    if (now - (this._lastSpeechTapAt || 0) < 400) return;
    this._lastSpeechTapAt = now;

    if (this.isListening) {
      this.stopSpeechRecognition(false);
      this.setBanner("🎙️ Đã dừng nghe. Chạm Micro để đọc lại nhé!");
      return;
    }

    const word = this.words[this.currentIndex];
    if (!word) return;

    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) {
      this.failCount = Math.max(this.failCount, 3);
      this.updateAssistButtonUI();
      this.setBanner("⚠️ Trình duyệt chưa hỗ trợ Micro — dùng nút ⚡ Bắn trợ giúp nhé!");
      return;
    }

    // Hủy phiên cũ & giải phóng Audio Session đồng bộ 0ms giữ trọn User Gesture trên Safari iPadOS
    this.stopSpeechRecognition(true);
    const appSessionId = (window.AppState && typeof AppState.prepareForSpeechRecognition === "function")
      ? AppState.prepareForSpeechRecognition()
      : null;
    const sessionId = ++this.speechSessionId;

    this.isListening = true;
    this.updateMicButtonUI(true);
    this.setBanner(`🎙️ Cô đang nghe... Đậu đọc to "${word.en}" nhé!`);

    let hasHandledResult = false;
    let hasHandledError = false;
    let latestInterimAlts = [];

    const scoreBestAlts = (alts) => {
      let evalRes = { bestScore: 0, bestTranscript: alts[0] || "" };
      const topAlts = Array.isArray(alts) ? alts.slice(0, 10) : [];
      if (window.LearnScreen && typeof LearnScreen.evaluatePronunciation === "function") {
        evalRes = LearnScreen.evaluatePronunciation(word.en, topAlts);
      } else if (window.LearnScreen && typeof LearnScreen.scoreSingleTranscript === "function") {
        let best = 0;
        let bestTxt = "";
        topAlts.forEach(a => {
          const s = LearnScreen.scoreSingleTranscript(word.en, a);
          if (s > best) { best = s; bestTxt = a; }
        });
        evalRes = { bestScore: best, bestTranscript: bestTxt };
      }
      return Math.round(evalRes.bestScore || 0);
    };

    const evaluateAndHandleAlts = (alts) => {
      const score = scoreBestAlts(alts);
      if (score >= 50) {
        this.combo += 1;
        this.updateComboUI();
        this.setBanner(`🎯 ${score}% — Chuẩn rồi! Phóng đạn ${this.combo >= 3 ? "Cầu Vồng" : "Plasma"}!`);
        this.firePlasmaVolley(false);
      } else {
        this.combo = 0;
        this.updateComboUI();
        this.handleLowPronunciationScore(score);
      }
    };

    try {
      const rec = new Rec();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.maxAlternatives = 10;
      this.speechRecognition = rec;

      rec.onaudiostart = () => {
        if (sessionId !== this.speechSessionId || !this.isListening) return;
        this.setBanner(`🎙️ Mic đã sẵn sàng — Đậu đọc "${word.en}" nhé!`);
      };

      rec.onspeechstart = () => {
        if (sessionId !== this.speechSessionId || !this.isListening) return;
        this.setBanner(`🔊 Cô đang nghe thấy tiếng Đậu rồi...`);
      };

      // Watchdog 7000ms: tự đặt lại isListening = false & khôi phục nút Micro nếu Safari nuốt mất onend
      this.speechTimeoutTimer = setTimeout(() => {
        if (sessionId === this.speechSessionId && this.isListening) {
          this.stopSpeechRecognition(false);
          if (window.AppState && typeof AppState.restoreAfterSpeechRecognition === "function") {
            AppState.restoreAfterSpeechRecognition(appSessionId);
          }
          if (!hasHandledResult && !hasHandledError && latestInterimAlts.length > 0) {
            hasHandledResult = true;
            evaluateAndHandleAlts(latestInterimAlts);
            return;
          }
          this.setBanner("🎙️ Hết giờ nghe rồi — Đậu chạm Micro đọc lại để bắn laser nhé!");
        }
      }, 7000);

      rec.onresult = async (event) => {
        if (sessionId !== this.speechSessionId || !this.isActive || hasHandledResult) return;

        const results = event.results;
        const lastResult = results && results.length > 0 ? results[results.length - 1] : null;
        if (!lastResult) return;

        const alts = [];
        for (let i = 0; i < lastResult.length && i < 10; i++) {
          if (lastResult[i] && lastResult[i].transcript) {
            alts.push(lastResult[i].transcript);
          }
        }

        if (lastResult.isFinal === false) {
          if (alts.length > 0) {
            latestInterimAlts = alts;
            if (scoreBestAlts(alts) >= 50) {
              hasHandledResult = true;
              if (this.speechTimeoutTimer) {
                clearTimeout(this.speechTimeoutTimer);
                this.speechTimeoutTimer = null;
              }
              this.isListening = false;
              if (this.speechRecognition === rec) this.speechRecognition = null;
              this.updateMicButtonUI(false);
              try { rec.stop(); } catch (e) {}
              if (window.AppState && typeof AppState.restoreAfterSpeechRecognition === "function") {
                await AppState.restoreAfterSpeechRecognition(appSessionId);
              }
              if (sessionId !== this.speechSessionId || !this.isActive) return;
              evaluateAndHandleAlts(alts);
              return;
            }
            this.setBanner(`🔊 Cô nghe thoáng qua: "${alts[0]}"...`);
          }
          return;
        }

        hasHandledResult = true;

        if (this.speechTimeoutTimer) {
          clearTimeout(this.speechTimeoutTimer);
          this.speechTimeoutTimer = null;
        }
        this.isListening = false;
        if (this.speechRecognition === rec) this.speechRecognition = null;
        this.updateMicButtonUI(false);
        try { rec.stop(); } catch (e) {}

        if (window.AppState && typeof AppState.restoreAfterSpeechRecognition === "function") {
          await AppState.restoreAfterSpeechRecognition(appSessionId);
        }
        if (sessionId !== this.speechSessionId || !this.isActive) return;

        evaluateAndHandleAlts(alts.length > 0 ? alts : latestInterimAlts);
      };

      rec.onerror = async (event) => {
        if (sessionId !== this.speechSessionId || hasHandledResult || hasHandledError) return;
        hasHandledError = true;

        if (this.speechTimeoutTimer) {
          clearTimeout(this.speechTimeoutTimer);
          this.speechTimeoutTimer = null;
        }
        this.isListening = false;
        if (this.speechRecognition === rec) this.speechRecognition = null;
        this.updateMicButtonUI(false);

        if (window.AppState && typeof AppState.restoreAfterSpeechRecognition === "function") {
          await AppState.restoreAfterSpeechRecognition(appSessionId);
        }
        if (sessionId !== this.speechSessionId || !this.isActive) return;

        const errCode = event && event.error ? event.error : "unknown";
        if (errCode === "not-allowed" || errCode === "service-not-allowed") {
          this.failCount = Math.max(this.failCount, 3);
          this.updateAssistButtonUI();
          this.setBanner("🔒 Chưa bật quyền Micro — Bố mẹ cấp quyền hoặc nhấn ⚡ Bắn trợ giúp nhé!");
        } else if (latestInterimAlts.length > 0 && errCode !== "aborted") {
          hasHandledResult = true;
          evaluateAndHandleAlts(latestInterimAlts);
        } else if (errCode === "no-speech") {
          this.failCount += 1;
          this.updateAssistButtonUI();
          this.setBanner("🤫 Cô chưa nghe rõ — Đậu chạm Micro và đọc to hơn chút nhé!");
        } else if (errCode !== "aborted") {
          this.failCount += 1;
          this.updateAssistButtonUI();
          this.setBanner("🎙️ Sóng vũ trụ hơi nhiễu — Đậu chạm Micro đọc lại nhé!");
        }
      };

      rec.onend = async () => {
        if (sessionId !== this.speechSessionId) return;
        if (this.speechTimeoutTimer) {
          clearTimeout(this.speechTimeoutTimer);
          this.speechTimeoutTimer = null;
        }
        this.isListening = false;
        if (this.speechRecognition === rec) this.speechRecognition = null;
        this.updateMicButtonUI(false);

        if (window.AppState && typeof AppState.restoreAfterSpeechRecognition === "function") {
          await AppState.restoreAfterSpeechRecognition(appSessionId);
        }
        if (sessionId !== this.speechSessionId || !this.isActive) return;

        if (!hasHandledResult && !hasHandledError) {
          if (latestInterimAlts.length > 0) {
            hasHandledResult = true;
            evaluateAndHandleAlts(latestInterimAlts);
            return;
          }
          this.failCount += 1;
          this.updateAssistButtonUI();
          this.setBanner("🤫 Cô chưa nghe thấy tiếng Đậu — Con chạm Micro đọc lại nhé!");
        }
      };

      // Gọi start() đồng bộ 0ms trong handler chạm nút
      rec.start();
    } catch (err) {
      console.warn("Lỗi khởi động SpeechRecognition:", err);
      this.stopSpeechRecognition(false);
      if (window.AppState && typeof AppState.restoreAfterSpeechRecognition === "function") {
        AppState.restoreAfterSpeechRecognition(appSessionId);
      }
      this.setBanner("⚠️ Chưa mở được Micro — Đậu thử lại hoặc nhấn ⚡ Bắn trợ giúp nhé!");
    }
  },

  // Phản hồi nhẹ nhàng khi bé phát âm < 70%: tia lửa xẹt nhẹ + thiên thạch rung lắc + lời nhắc dịu dàng
  handleLowPronunciationScore(score) {
    this.failCount += 1;
    this.updateAssistButtonUI();
    this.setBanner(`✨ ${score}% — Gần trúng rồi! Đọc to và rõ hơn chút nữa nhé!`);
    this.fireMissSparks();
    this.playSparkFizzleSound();

    if (window.AppState && typeof AppState.speakText === "function") {
      const msg = AppState.voiceMode === "bilingual"
        ? "Gần trúng rồi Đậu ơi, đọc to và rõ hơn một chút nữa nhé!"
        : "Almost hit, Đậu! Say it a bit louder and clearer!";
      AppState.speakText(msg, AppState.voiceMode === "bilingual" ? "vi" : "en");
    }
  },

  fireMissSparks() {
    this.ship.recoil = 6;
    this.ship.flash = 0.6;
    this.asteroid.hitShake = 1.0;

    const startX = this.ship.x + 56;
    const startY = this.ship.y;
    const targetX = this.asteroid.x - this.asteroid.radius * 0.7;
    const targetY = this.asteroid.y;

    for (let i = 0; i < 12; i++) {
      const sx = startX + (targetX - startX) * (0.45 + Math.random() * 0.55);
      const sy = startY + (targetY - startY) * (0.45 + Math.random() * 0.55) + (Math.random() - 0.5) * 40;
      this.sparks.push({
        x: sx,
        y: sy,
        vx: (Math.random() - 0.3) * 180,
        vy: (Math.random() - 0.5) * 200,
        size: 2.5 + Math.random() * 3,
        alpha: 1,
        color: i % 2 === 0 ? "#FDE047" : "#FB923C"
      });
    }
    if (this.sparks.length > 40) {
      this.sparks.splice(0, this.sparks.length - 40);
    }
  },

  playSparkFizzleSound() {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.22);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try { osc.disconnect(); gain.disconnect(); } catch (e) {}
      };
      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {}
  },

  triggerAssistFire() {
    if (this.failCount < 3) return;
    if (this.isFiring || this.isDestroyed || this.isVictory || !this.isActive) return;
    this.stopSpeechRecognition(false);
    this.combo = 0;
    this.updateComboUI();
    this.firePlasmaVolley(true);
  },

  // Phóng 2 quả cầu Plasma (hoặc Siêu Pháo Cầu Vồng xoắn ốc nếu Combo >= 3)
  firePlasmaVolley(isAssist = false) {
    if (this.isFiring || this.isDestroyed || !this.isActive) return;
    this.isFiring = true;

    if (window.AppState) AppState.stopAudio();
    if (window.LearnScreen && typeof LearnScreen.stopRealSound === "function") {
      LearnScreen.stopRealSound();
    }

    const isRainbowSuper = !isAssist && this.combo >= 3;
    this.ship.recoil = 14;
    this.ship.flash = 1;
    this.playLaserSound(isRainbowSuper);

    if (isRainbowSuper) {
      this.setBanner("🌈 SIÊU PHÁO CẦU VỒNG XOẮN ỐC! Phóng!!!");
    } else {
      this.setBanner("⚡ Bắn đạn Plasma 2 nòng pháo!");
    }

    const startX = this.ship.x + 58;
    const topGunY = this.ship.y - 26;
    const botGunY = this.ship.y + 26;

    [topGunY, botGunY].forEach((gunY, idx) => {
      this.projectiles.push({
        x: startX,
        y: gunY,
        baseY: gunY,
        vx: isRainbowSuper ? 860 : 780,
        radius: isRainbowSuper ? 12 : 9,
        rainbow: isRainbowSuper,
        spiralPhase: idx * Math.PI,
        age: 0,
        trail: []
      });
    });
  },

  // Vụ nổ 5 tầng khi đạn Plasma chạm Thiên thạch (đồng bộ màu theo 4 loại thiên thạch)
  triggerFiveLayerExplosion(impactX, impactY) {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.isFiring = false;
    this.asteroid.visible = false;
    const typeCfg = this.getAsteroidTypeConfig();
    const isBoss = typeCfg.id === "boss";
    this.warpTimer = isBoss ? 1.45 : 1.25; // Kích hoạt Turbo Warp Speed bầu trời sao
    this.screenShake = isBoss ? 10 : (this.combo >= 3 ? 9 : 6.5); // Rung nhẹ khung cảnh tạo cảm giác va chạm đã mắt

    const hud = document.getElementById("blaster-word-hud");
    if (hud) hud.classList.add("opacity-0", "scale-75");

    // Chữ nổi động bay lên tại tâm nổ
    const mainLabel = isBoss
      ? "👑 VICTORY!"
      : this.combo >= 3
        ? `COMBO x${this.combo}!`
        : this.combo === 2
          ? "SUPER!"
          : "BOOM!";
    const mainColor = isBoss
      ? "#FACC15"
      : this.combo >= 3
        ? "#F472B6"
        : this.combo === 2
          ? "#38BDF8"
          : "#FDE047";
    this.floatingTexts.push({
      text: mainLabel,
      x: impactX,
      y: impactY - 12,
      vy: -58,
      age: 0,
      duration: 1.05,
      size: isBoss || this.combo >= 3 ? 30 : 28,
      color: mainColor,
      stroke: "#0F172A"
    });
    this.floatingTexts.push({
      text: "+⭐",
      x: impactX + 34,
      y: impactY - 40,
      vy: -74,
      age: -0.08,
      duration: 1.0,
      size: 24,
      color: "#FACC15",
      stroke: "#78350F"
    });

    // Tầng 1: Chớp sáng tâm nổ
    this.flashes.push({ x: impactX, y: impactY, radius: 18, maxRadius: isBoss ? 185 : 155, alpha: 1 });

    // Tầng 2: 2 vòng sóng xung kích lan tỏa đồng bộ màu loại thiên thạch
    this.shockwaves.push({ x: impactX, y: impactY, radius: 16, speed: isBoss ? 460 : 420, alpha: 1, color: typeCfg.shockA, lineWidth: isBoss ? 8 : 7 });
    this.shockwaves.push({ x: impactX, y: impactY, radius: 8, speed: 290, alpha: 0.95, color: typeCfg.shockB, lineWidth: 5 });

    // Tầng 3: Cầu lửa bung nở (dùng sprite cache offscreen)
    const fbCount = isBoss ? 18 : 14;
    for (let i = 0; i < fbCount; i++) {
      const ang = (i / fbCount) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 45 + Math.random() * 140;
      this.fireballs.push({
        x: impactX,
        y: impactY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 16 + Math.random() * 24,
        alpha: 0.95,
        isYellow: i % 2 !== 0
      });
    }

    // Tầng 4: Mảnh đá văng theo trọng lực khớp màu loại thiên thạch
    const shardColors = typeCfg.shards;
    const shardCount = isBoss ? 26 : 20;
    for (let i = 0; i < shardCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 120 + Math.random() * 280;
      this.shards.push({
        x: impactX + (Math.random() - 0.5) * 20,
        y: impactY + (Math.random() - 0.5) * 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        gravity: 520,
        size: 6 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        alpha: 1,
        color: shardColors[i % shardColors.length]
      });
    }

    // Tầng 5: 5 ngôi sao vàng bay hút về buồng lái phi thuyền
    for (let i = 0; i < 5; i++) {
      const spreadAngle = -Math.PI / 2 + (i - 2) * 0.55;
      this.flyingStars.push({
        x: impactX,
        y: impactY,
        vx: Math.cos(spreadAngle) * 180,
        vy: Math.sin(spreadAngle) * 180 - 60,
        age: 0,
        delay: i * 0.06,
        size: 15,
        done: false
      });
    }

    // Giới hạn trần an toàn cho các mảng hạt tránh phình bộ nhớ sau nhiều phút chơi liên tục
    if (this.flashes.length > 8) this.flashes.splice(0, this.flashes.length - 8);
    if (this.shockwaves.length > 10) this.shockwaves.splice(0, this.shockwaves.length - 10);
    if (this.fireballs.length > 36) this.fireballs.splice(0, this.fireballs.length - 36);
    if (this.shards.length > 50) this.shards.splice(0, this.shards.length - 50);
    if (this.flyingStars.length > 15) this.flyingStars.splice(0, this.flyingStars.length - 15);
    if (this.floatingTexts.length > 10) this.floatingTexts.splice(0, this.floatingTexts.length - 10);

    this.playExplosionSound();
    const capturedIndex = this.currentIndex;
    const praisePromise = Promise.resolve(this.speakPraise()).catch(() => {});
    const minWait = new Promise(resolve => this.addTimer(resolve, 1550));
    const maxWait = new Promise(resolve => this.addTimer(resolve, 2600));

    Promise.race([
      Promise.all([minWait, praisePromise]),
      maxWait
    ]).then(() => {
      if (!this.isActive || this.currentIndex !== capturedIndex) return;
      this.currentIndex += 1;
      this.updateGemsUI();
      if (this.currentIndex >= this.totalTargets) {
        this.showVictoryModal();
      } else {
        this.loadCurrentTarget();
      }
    });
  },

  speakPraise() {
    if (!window.AppState || typeof AppState.speakText !== "function") {
      return Promise.resolve();
    }
    // Đảm bảo không còn cờ ghi âm treo chặn câu khen sau khi đạn đã trúng
    if (!this.isListening && AppState.isSpeechRecording) {
      AppState.isSpeechRecording = false;
    }
    const isBi = AppState.voiceMode === "bilingual";
    const pool = isBi ? this.VI_PRAISES : this.EN_PRAISES;
    const last = isBi ? this.lastPraise : this.lastEnPraise;
    const candidates = pool.filter(p => p !== last);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
    if (isBi) this.lastPraise = chosen;
    else this.lastEnPraise = chosen;

    this.setBanner(`🎉 ${chosen}`);
    return AppState.speakText(chosen, isBi ? "vi" : "en");
  },

  showVictoryModal() {
    this.isVictory = true;
    this.updateGemsUI();
    if (window.AppState && typeof AppState.addStars === "function") {
      AppState.addStars(5);
    }

    // Tung pháo giấy trên canvas
    const colors = ["#FACC15", "#38BDF8", "#F472B6", "#34D399", "#A855F7"];
    for (let i = 0; i < 55; i++) {
      this.confetti.push({
        x: this.width * 0.5 + (Math.random() - 0.5) * 120,
        y: this.height * 0.45,
        vx: (Math.random() - 0.5) * 420,
        vy: -180 - Math.random() * 260,
        gravity: 480,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length],
        alpha: 1
      });
    }
    if (this.confetti.length > 80) {
      this.confetti.splice(0, this.confetti.length - 80);
    }

    this.playVictoryFanfare();
    const countEl = document.getElementById("blaster-victory-count");
    if (countEl) countEl.textContent = String(this.totalTargets);

    const modal = document.getElementById("blaster-victory-modal");
    if (modal) modal.classList.remove("hidden");

    if (window.AppState && typeof AppState.speakText === "function") {
      const msg = AppState.voiceMode === "bilingual"
        ? "Hoan hô! Đậu đã mở Rương Kho Báu Vũ Trụ và nhận năm ngôi sao rực rỡ!"
        : "Woohoo! You opened the Cosmic Treasure Chest and earned five stars, Đậu!";
      AppState.speakText(msg, AppState.voiceMode === "bilingual" ? "vi" : "en");
    }
  },

  // Âm thanh bắn Laser 0ms (Web Audio + disconnect node sau khi phát xong)
  playLaserSound(isRainbow = false) {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isRainbow ? "triangle" : "sawtooth";
      osc.frequency.setValueAtTime(isRainbow ? 1120 : 880, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.22);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try { osc.disconnect(); gain.disconnect(); } catch (e) {}
      };
      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {}
  },

  // Âm thanh nổ thiên thạch vui tai 0ms (trầm ấm + cao độ tăng dần theo Combo: C5 -> D5 -> E5 -> G5)
  playExplosionSound() {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Bass boom
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.38);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try { osc.disconnect(); gain.disconnect(); } catch (e) {}
      };
      osc.start(now);
      osc.stop(now + 0.42);

      // Crystal sparkle chime tăng dần cao độ theo mức combo (C5 -> D5 -> E5 -> G5)
      const comboRoots = [523.25, 587.33, 659.25, 783.99];
      const comboStep = Math.min(comboRoots.length - 1, Math.max(0, (this.combo || 1) - 1));
      const root = comboRoots[comboStep];
      const arpeggio = [root, root * 1.25, root * 1.5, root * 2];

      arpeggio.forEach((freq, idx) => {
        const sOsc = ctx.createOscillator();
        const sGain = ctx.createGain();
        sOsc.type = "sine";
        sOsc.frequency.setValueAtTime(freq, now + 0.08 + idx * 0.052);
        sGain.gain.setValueAtTime(0.13, now + 0.08 + idx * 0.052);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38 + idx * 0.052);
        sOsc.connect(sGain);
        sGain.connect(ctx.destination);
        sOsc.onended = () => {
          try { sOsc.disconnect(); sGain.disconnect(); } catch (e) {}
        };
        sOsc.start(now + 0.08 + idx * 0.052);
        sOsc.stop(now + 0.4 + idx * 0.052);
      });
    } catch (e) {}
  },

  // Âm báo ngắn vui nhộn khi Thiên Thạch Vua 5/5 xuất hiện
  playBossEntranceSound() {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [392.0, 493.88, 587.33, 783.99]; // G4 -> B4 -> D5 -> G5
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        const t0 = now + idx * 0.075;
        const dur = idx === notes.length - 1 ? 0.28 : 0.12;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.14, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.onended = () => {
          try { osc.disconnect(); gain.disconnect(); } catch (e) {}
        };
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      });
    } catch (e) {}
  },

  playVictoryFanfare() {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.18, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.onended = () => {
          try { osc.disconnect(); gain.disconnect(); } catch (e) {}
        };
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.46);
      });
    } catch (e) {}
  },

  stopLoop() {
    this.loopId = (this.loopId || 0) + 1;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  },

  startLoop() {
    this.stopLoop();
    const myLoopId = this.loopId;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.isActive || myLoopId !== this.loopId) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt, now / 1000);
      this.draw(now / 1000);
      if (this.isActive && myLoopId === this.loopId) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  },

  update(dt, timeSec) {
    // 1. Warp, rung khung cảnh, hành tinh parallax & bầu trời sao
    if (this.warpTimer > 0) this.warpTimer = Math.max(0, this.warpTimer - dt);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 24);
    const warpMult = this.warpTimer > 0 ? 5.2 : 1;

    const planetMult = this.warpTimer > 0 ? 2.4 : 1;
    for (const pl of this.planets) {
      pl.x -= pl.speed * planetMult * dt;
      if (pl.x < -pl.radius * 2.4) {
        pl.x = this.width + pl.radius * 2.2;
      }
    }

    for (const s of this.starsBg) {
      s.x -= s.speed * warpMult * dt;
      if (s.x < -16) {
        s.x = this.width + 8;
        s.y = Math.random() * this.height;
      }
    }

    // 2. Phi thuyền lơ lửng + giật nòng nhẹ
    this.ship.bobPhase += dt * 2.6;
    this.ship.y = this.ship.baseY + Math.sin(this.ship.bobPhase) * 8;
    this.ship.recoil = Math.max(0, this.ship.recoil - dt * 42);
    this.ship.flash = Math.max(0, this.ship.flash - dt * 6);

    // 3. Thiên thạch bay vào ~420 px/s, sau đó trôi áp sát cực chậm kèm lơ lửng sin/cos và dừng tại mốc an toàn
    if (this.asteroid.visible) {
      if (!this.asteroid.enteredTarget) {
        if (this.asteroid.x > this.asteroid.targetX) {
          this.asteroid.x = Math.max(this.asteroid.targetX, this.asteroid.x - 420 * dt);
        }
        if (this.asteroid.x <= this.asteroid.targetX + 0.5) {
          this.asteroid.enteredTarget = true;
        }
      } else {
        const approachSpeed = this.width < 480 ? 7 : 11;
        const minSafeX = this.asteroid.minSafeX || this.computeAsteroidSafeMinX();
        if (this.asteroid.x > minSafeX) {
          this.asteroid.x = Math.max(minSafeX, this.asteroid.x - approachSpeed * dt);
        }
      }
      this.asteroid.x = Math.min(this.asteroid.x, Math.max(this.asteroid.targetX, this.width - this.asteroid.radius - 32));
      this.asteroid.rot += this.asteroid.rotSpeed * dt;
      this.asteroid.hitShake = Math.max(0, this.asteroid.hitShake - dt * 2.4);
      const shakeY = this.asteroid.hitShake > 0 ? Math.sin(timeSec * 55) * 9 * this.asteroid.hitShake : 0;
      this.asteroid.y = this.height * 0.4 + Math.sin(timeSec * 1.7) * 7 + shakeY;
    }

    // 4. Đạn Plasma / Siêu Pháo Cầu Vồng
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 10) p.trail.shift();

      p.x += p.vx * dt;
      const targetY = this.asteroid.y;
      p.y += (targetY - p.y) * Math.min(1, dt * 6.5);
      if (p.rainbow) {
        p.y += Math.sin(p.age * 24 + p.spiralPhase) * 2.6;
      }

      if (this.asteroid.visible && p.x >= this.asteroid.x - this.asteroid.radius * 0.65) {
        this.projectiles.splice(i, 1);
        if (!this.isDestroyed) {
          this.triggerFiveLayerExplosion(this.asteroid.x, this.asteroid.y);
        }
      } else if (p.x > this.width + 50) {
        this.projectiles.splice(i, 1);
      }
    }

    // 5. Cập nhật 5 tầng nổ & chữ nổi động
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.radius += 520 * dt;
      f.alpha -= dt * 3.4;
      if (f.alpha <= 0) this.flashes.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const w = this.shockwaves[i];
      w.radius += w.speed * dt;
      w.alpha -= dt * 1.5;
      if (w.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;
      fb.radius += 28 * dt;
      fb.alpha -= dt * 1.75;
      if (fb.alpha <= 0) this.fireballs.splice(i, 1);
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.vy += sh.gravity * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.rot += sh.vRot * dt;
      sh.alpha -= dt * 0.85;
      if (sh.alpha <= 0) this.shards.splice(i, 1);
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.alpha -= dt * 2.2;
      if (sp.alpha <= 0) this.sparks.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.age += dt;
      if (ft.age < 0) continue;
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
      if (ft.age >= ft.duration) {
        this.floatingTexts.splice(i, 1);
      }
    }

    const cockpitX = this.ship.x + 10;
    const cockpitY = this.ship.y - 4;
    for (let i = this.flyingStars.length - 1; i >= 0; i--) {
      const st = this.flyingStars[i];
      st.age += dt;
      if (st.age < st.delay) continue;
      const dx = cockpitX - st.x;
      const dy = cockpitY - st.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 18 || st.age > 2.2) {
        this.flyingStars.splice(i, 1);
        continue;
      }
      const pull = Math.min(1, (st.age - st.delay) * 3.2);
      st.vx = st.vx * (1 - pull * 0.14) + (dx / dist) * 580 * pull;
      st.vy = st.vy * (1 - pull * 0.14) + (dy / dist) * 580 * pull;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.vy += c.gravity * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vRot * dt;
      c.alpha -= dt * 0.42;
      if (c.alpha <= 0) this.confetti.splice(i, 1);
    }
  },

  draw(timeSec) {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);

    // Áp dụng rung khung cảnh tinh tế khi nổ (tắt dần về 0)
    ctx.save();
    if (this.screenShake > 0.2) {
      const shakeX = (Math.random() - 0.5) * 2 * this.screenShake;
      const shakeY = (Math.random() - 0.5) * 2 * this.screenShake;
      ctx.translate(shakeX, shakeY);
    }

    // 0. Tinh vân đa sắc đã cache sẵn thành offscreen canvas
    if (!this._nebulaCanvas || this._nebulaW !== Math.floor(this.width) || this._nebulaH !== Math.floor(this.height)) {
      this.buildNebulaCanvas();
    }
    if (this._nebulaCanvas) {
      ctx.drawImage(this._nebulaCanvas, 0, 0, this.width, this.height);
    }

    // 0.5. Hành tinh xa & vành đai sao Thổ mờ trôi parallax chậm
    this.drawPlanets(ctx);

    // 1. Sao nền + Turbo Warp streaks (không gọi save/restore 75 lần mỗi frame)
    for (const s of this.starsBg) {
      ctx.globalAlpha = s.alpha;
      if (this.warpTimer > 0) {
        ctx.strokeStyle = s.hue;
        ctx.lineWidth = s.size;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + 26 + s.size * 5, s.y);
        ctx.stroke();
      } else {
        ctx.fillStyle = s.hue;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 2. Đường ngắm laser cường hóa theo Combo (combo >= 2: tia đôi, combo >= 3: tia cầu vồng + hào quang Siêu Pháo)
    if (this.asteroid.visible && !this.isDestroyed) {
      const hoverX = this.asteroid.enteredTarget ? Math.cos(timeSec * 1.35) * 4 : 0;
      const aimEndX = this.asteroid.x + hoverX - this.asteroid.radius;
      const aimEndY = this.asteroid.y;
      const gunX = this.ship.x - this.ship.recoil + 50;

      ctx.save();
      if (this.combo >= 3) {
        const dashOff = -timeSec * 65;
        ctx.lineDashOffset = dashOff;
        ctx.setLineDash([12, 8]);
        // Tia cầu vồng đôi hội tụ từ 2 nòng pháo
        ctx.strokeStyle = "rgba(244, 114, 182, 0.55)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(gunX, this.ship.y - 28);
        ctx.lineTo(aimEndX, aimEndY - 6);
        ctx.stroke();

        ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
        ctx.beginPath();
        ctx.moveTo(gunX, this.ship.y + 28);
        ctx.lineTo(aimEndX, aimEndY + 6);
        ctx.stroke();

        // Tia lõi xanh lam trung tâm
        ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gunX + 12, this.ship.y);
        ctx.lineTo(aimEndX, aimEndY);
        ctx.stroke();
      } else if (this.combo === 2) {
        ctx.lineDashOffset = -timeSec * 42;
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.42)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(gunX, this.ship.y - 28);
        ctx.lineTo(aimEndX, aimEndY - 4);
        ctx.moveTo(gunX, this.ship.y + 28);
        ctx.lineTo(aimEndX, aimEndY + 4);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.24)";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(this.ship.x + 62, this.ship.y);
        ctx.lineTo(aimEndX, aimEndY);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Phi thuyền Siêu Anh Hùng của Đậu (bên trái)
    this.drawShip(ctx, timeSec);

    // 4. Thiên thạch Pha lê, Vòng ngắm Radar & Nhãn từ tiếng Anh (bên phải)
    if (this.asteroid.visible) {
      this.drawAsteroid(ctx, timeSec);
    }

    // 5. Đạn Plasma / Cầu Vồng (dùng sprite cache)
    for (const p of this.projectiles) {
      this.drawProjectile(ctx, p);
    }

    // 6. Vụ nổ 5 tầng (dùng offscreen sprite cache — 0 createRadialGradient trong vòng lặp)
    const sprites = this._sprites;
    if (sprites) {
      for (const fb of this.fireballs) {
        ctx.globalAlpha = Math.max(0, fb.alpha);
        const spr = fb.isYellow ? sprites.fireYellow : sprites.fireOrange;
        const d = fb.radius * 2;
        ctx.drawImage(spr, fb.x - fb.radius, fb.y - fb.radius, d, d);
      }
      ctx.globalAlpha = 1;
    }

    for (const w of this.shockwaves) {
      ctx.globalAlpha = Math.max(0, w.alpha);
      ctx.strokeStyle = w.color;
      ctx.lineWidth = w.lineWidth;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (sprites) {
      for (const f of this.flashes) {
        ctx.globalAlpha = Math.max(0, f.alpha);
        const d = f.radius * 2;
        ctx.drawImage(sprites.flashCyan, f.x - f.radius, f.y - f.radius, d, d);
      }
      ctx.globalAlpha = 1;
    }

    for (const sh of this.shards) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sh.alpha);
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.color;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -sh.size);
      ctx.lineTo(sh.size * 0.85, 0);
      ctx.lineTo(0, sh.size);
      ctx.lineTo(-sh.size * 0.7, sh.size * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (const st of this.flyingStars) {
      this.drawStar(ctx, st.x, st.y, st.size, "#FACC15", "#FEF08A");
    }

    for (const sp of this.sparks) {
      ctx.globalAlpha = Math.max(0, sp.alpha);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 7. Chữ nổi BOOM! / SUPER! / COMBO x3! / +⭐
    this.drawFloatingTexts(ctx);

    for (const c of this.confetti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, c.alpha);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.66);
      ctx.restore();
    }

    ctx.restore();
  },

  drawPlanets(ctx) {
    for (const pl of this.planets) {
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.globalAlpha = 0.42;

      if (pl.type === "ringed") {
        // Vành đai sau hành tinh
        ctx.strokeStyle = pl.ringColor;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(0, 0, pl.radius * 1.95, pl.radius * 0.52, -0.28, Math.PI, Math.PI * 2);
        ctx.stroke();

        // Thân hành tinh
        ctx.fillStyle = pl.bodyB;
        ctx.beginPath();
        ctx.arc(0, 0, pl.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pl.bodyA;
        ctx.beginPath();
        ctx.arc(-pl.radius * 0.18, -pl.radius * 0.18, pl.radius * 0.78, 0, Math.PI * 2);
        ctx.fill();

        // Vành đai trước hành tinh
        ctx.strokeStyle = pl.ringColor;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(0, 0, pl.radius * 1.95, pl.radius * 0.52, -0.28, 0, Math.PI);
        ctx.stroke();
      } else {
        ctx.fillStyle = pl.bodyB;
        ctx.beginPath();
        ctx.arc(0, 0, pl.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pl.bodyA;
        ctx.beginPath();
        ctx.arc(-pl.radius * 0.2, -pl.radius * 0.2, pl.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();

        // Miệng hố mặt trăng nhẹ
        ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
        ctx.beginPath();
        ctx.arc(pl.radius * 0.22, pl.radius * 0.12, pl.radius * 0.22, 0, Math.PI * 2);
        ctx.arc(-pl.radius * 0.28, pl.radius * 0.26, pl.radius * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  },

  drawFloatingTexts(ctx) {
    if (!this.floatingTexts.length) return;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const ft of this.floatingTexts) {
      if (ft.age < 0) continue;
      const t = Math.min(1, ft.age / ft.duration);
      const popScale = t < 0.18 ? 0.6 + (t / 0.18) * 0.58 : t < 0.34 ? 1.18 - ((t - 0.18) / 0.16) * 0.18 : 1;
      const alpha = t > 0.62 ? Math.max(0, 1 - (t - 0.62) / 0.38) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.x, ft.y);
      ctx.scale(popScale, popScale);
      ctx.font = `900 ${ft.size}px system-ui, -apple-system, sans-serif`;
      ctx.lineWidth = 6;
      ctx.lineJoin = "round";
      ctx.strokeStyle = ft.stroke;
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  },

  drawShip(ctx, timeSec) {
    const sx = this.ship.x - this.ship.recoil;
    const sy = this.ship.y;
    const flameLen = 28 + Math.sin(timeSec * 36) * 9 + (this.warpTimer > 0 ? 28 : 0) + Math.min(14, this.combo * 4);

    ctx.save();
    ctx.translate(sx, sy);

    // Hào quang động cơ phản lực (dùng sprite cache, không tạo gradient)
    if (this._sprites && this._sprites.thrusterGlow) {
      const pulse = 0.72 + Math.sin(timeSec * 24) * 0.18 + (this.warpTimer > 0 ? 0.25 : 0);
      const glowR = 34 + Math.min(16, this.combo * 5);
      ctx.globalAlpha = Math.min(1, pulse * 0.75);
      ctx.drawImage(this._sprites.thrusterGlow, -48 - glowR * 0.75, -glowR, glowR * 2, glowR * 2);
      ctx.globalAlpha = 1;
    }

    // Lửa động cơ xanh-cam đôi (dùng gradient đã cache — 0 createLinearGradient mỗi frame)
    if (!this._shipGrads) this.buildShipGradients();
    const flameGrad = this._shipGrads
      ? (this.combo >= 3 ? this._shipGrads.flamePink : this._shipGrads.flameCyan)
      : "#F97316";
    const flameScaleX = flameLen / 56;
    [-12, 12].forEach(fy => {
      ctx.save();
      ctx.translate(-40, fy);
      ctx.scale(flameScaleX, 1);
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(-56, 0);
      ctx.lineTo(0, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // 2 nòng pháo đầu cánh (trên & dưới)
    ctx.fillStyle = "#38BDF8";
    ctx.strokeStyle = "#E0F2FE";
    ctx.lineWidth = 2;
    [-28, 28].forEach(cy => {
      ctx.beginPath();
      ctx.roundRect(12, cy - 5, 36, 10, 5);
      ctx.fill();
      ctx.stroke();
      // Đèn đầu nòng + hào quang nạp Siêu Pháo khi Combo >= 3 (dùng sprite cache)
      if (this.combo >= 3 && this._sprites && this._sprites.plasmaRainbow) {
        const idx = Math.floor(timeSec * 10 + (cy > 0 ? 2 : 0)) % this._sprites.plasmaRainbow.length;
        const chargeR = 14 + Math.sin(timeSec * 16) * 3;
        ctx.globalAlpha = 0.85;
        ctx.drawImage(this._sprites.plasmaRainbow[idx], 48 - chargeR, cy - chargeR, chargeR * 2, chargeR * 2);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = this.ship.flash > 0 ? "#FFFFFF" : this.combo >= 3 ? "#FDE047" : "#22D3EE";
      ctx.beginPath();
      ctx.arc(48, cy, 4 + this.ship.flash * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#38BDF8";
    });

    // Cánh phi thuyền
    ctx.fillStyle = "#F59E0B";
    ctx.strokeStyle = "#FEF3C7";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-26, -12);
    ctx.lineTo(-8, -38);
    ctx.lineTo(24, -30);
    ctx.lineTo(14, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-26, 12);
    ctx.lineTo(-8, 38);
    ctx.lineTo(24, 30);
    ctx.lineTo(14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Thân phi thuyền (dùng gradient đã cache)
    ctx.fillStyle = (this._shipGrads && this._shipGrads.bodyGrad) || "#FFFFFF";
    ctx.strokeStyle = "#BAE6FD";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-42, -16);
    ctx.quadraticCurveTo(10, -24, 60, 0);
    ctx.quadraticCurveTo(10, 24, -42, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kính buồng lái + Bé Đậu 🥑
    ctx.fillStyle = "#0EA5E9";
    ctx.strokeStyle = "#E0F2FE";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(10, 0, 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = "18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🥑", 10, 1);

    // Vòng khiên năng lượng sáng dần theo mức Combo (>= 1)
    if (this.combo >= 1) {
      const shieldPulse = 0.85 + Math.sin(timeSec * 8) * 0.15;
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, (0.28 + this.combo * 0.16) * shieldPulse);
      ctx.strokeStyle = this.combo >= 3 ? "#FDE047" : this.combo === 2 ? "#38BDF8" : "#67E8F9";
      ctx.lineWidth = this.combo >= 3 ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.ellipse(12, 0, 62, 46, 0, -Math.PI * 0.62, Math.PI * 0.62);
      ctx.stroke();

      if (this.combo >= 3) {
        ctx.strokeStyle = "#F472B6";
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.ellipse(12, 0, 69, 52, 0, -Math.PI * 0.55, Math.PI * 0.55);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    ctx.restore();
  },

  drawAsteroid(ctx, timeSec) {
    const hoverX = this.asteroid.enteredTarget ? Math.cos(timeSec * 1.35) * 4 : 0;
    const ax = this.asteroid.x + hoverX;
    const ay = this.asteroid.y;
    const r = this.asteroid.radius;
    const word = this.words[this.currentIndex];
    const typeCfg = this.getAsteroidTypeConfig();
    const isBoss = typeCfg.id === "boss";

    // Vòng ngắm radar xoay ngoài thiên thạch (Boss có thêm vòng năng lượng vàng xoay ngược)
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(-timeSec * (isBoss ? 1.15 : 0.9));
    ctx.strokeStyle = typeCfg.radar;
    ctx.lineWidth = isBoss ? 3.5 : 3;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isBoss) {
      ctx.rotate(timeSec * 2.1);
      ctx.strokeStyle = "rgba(244, 114, 182, 0.75)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4 góc tâm ngắm
    ctx.strokeStyle = typeCfg.tick;
    ctx.lineWidth = 3.5;
    [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach(ang => {
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(r + 10, 0);
      ctx.lineTo(r + 22, 0);
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();

    // Khối đá thiên thạch xoay theo 4 biến thể (Pha Lê, Băng Xanh, Vàng Ròng, Thiên Thạch Vua)
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(this.asteroid.rot);

    ctx.fillStyle = typeCfg.fill;
    ctx.strokeStyle = typeCfg.stroke;
    ctx.lineWidth = isBoss ? 4 : 3.5;

    ctx.beginPath();
    this.asteroid.vertices.forEach((pt, idx) => {
      const px = Math.cos(pt.angle) * r * pt.jitter;
      const py = Math.sin(pt.angle) * r * pt.jitter;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lớp sáng 3D nhẹ & chi tiết tinh thể theo từng loại (0 radialGradient)
    ctx.fillStyle = typeCfg.highlight;
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.2, r * 0.56, 0, Math.PI * 2);
    ctx.fill();

    if (typeCfg.id === "ice") {
      // Các tia tinh thể băng lạnh lấp lánh
      ctx.strokeStyle = "rgba(224, 242, 254, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const ang = i * (Math.PI / 2) + 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.62, Math.sin(ang) * r * 0.62);
        ctx.lineTo(Math.cos(ang) * r * 0.9, Math.sin(ang) * r * 0.9);
        ctx.stroke();
      }
    } else if (typeCfg.id === "gold" || isBoss) {
      // Đốm ánh kim vàng ròng lấp lánh quanh viền đá
      const glintAlpha = 0.55 + Math.sin(timeSec * 9) * 0.35;
      ctx.fillStyle = `rgba(254, 249, 195, ${glintAlpha.toFixed(2)})`;
      for (let i = 0; i < 4; i++) {
        const ang = i * (Math.PI / 2) + 0.8;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * r * 0.76, Math.sin(ang) * r * 0.76, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Vương miện vàng dễ thương phía trên Thiên Thạch Vua (giữ thẳng đứng, không cắt mép trên)
    if (isBoss) {
      const crownY = Math.max(22, ay - r - 6);
      const cw = Math.round(r * 0.56);
      const ch = Math.round(r * 0.3);
      ctx.save();
      ctx.translate(ax, crownY);
      ctx.fillStyle = "#FACC15";
      ctx.strokeStyle = "#FEF08A";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-cw / 2, ch * 0.45);
      ctx.lineTo(-cw * 0.44, -ch * 0.45);
      ctx.lineTo(-cw * 0.16, 0);
      ctx.lineTo(0, -ch * 0.65);
      ctx.lineTo(cw * 0.16, 0);
      ctx.lineTo(cw * 0.44, -ch * 0.45);
      ctx.lineTo(cw / 2, ch * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Viên ngọc hồng trên đỉnh vương miện
      ctx.fillStyle = "#F43F5E";
      ctx.beginPath();
      ctx.arc(0, -ch * 0.12, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Vòng tròn trắng sáng ở tâm để ảnh từ vựng nổi bật rõ ràng
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
    ctx.strokeStyle = typeCfg.badgeBorder;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ax, ay, r * 0.64, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Vẽ image_url (fallback visual emoji)
    if (word) {
      const cached = this.imageCache.get(word.id);
      const imgSize = r * 0.96;
      if (cached && cached.loaded && !cached.failed) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ax, ay, r * 0.58, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(cached.img, ax - imgSize / 2, ay - imgSize / 2, imgSize, imgSize);
        ctx.restore();
      } else {
        ctx.font = `${Math.round(r * 0.72)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(word.visual || "🌟", ax, ay + 2);
      }
    }
    ctx.restore();

    // Gắn nhãn từ tiếng Anh sắc nét ngay dưới thiên thạch để bé gắn kết Hình <-> Chữ tức thì
    if (word) {
      this.drawAsteroidWordBadge(ctx, ax, ay, r, word, typeCfg.badgeBorder);
    }
  },

  drawAsteroidWordBadge(ctx, ax, ay, r, word, borderColor = "#FDE047") {
    const rawEn = String(word.en || "").trim();
    if (!rawEn) return;

    const isCompact = this.width < 480;
    const cacheKey = `${word.id || rawEn}|${isCompact ? 1 : 0}|${Math.floor(this.width)}`;
    let m = this._wordBadgeCache;

    if (!m || m.key !== cacheKey) {
      const enLabel = rawEn.charAt(0).toUpperCase() + rawEn.slice(1);
      const viLabel = String(word.vi || "").trim();
      const enSize = isCompact ? 18 : 23;
      const viSize = isCompact ? 11 : 13;
      const enFont = `900 ${enSize}px system-ui, -apple-system, sans-serif`;
      const viFont = `700 ${viSize}px system-ui, -apple-system, sans-serif`;

      ctx.save();
      ctx.font = enFont;
      const enW = ctx.measureText(enLabel).width;
      ctx.font = viFont;
      const viW = viLabel ? ctx.measureText(viLabel).width : 0;
      ctx.restore();

      const padX = isCompact ? 14 : 20;
      const badgeW = Math.min(this.width - 24, Math.max(enW, viW) + padX * 2);
      const badgeH = viLabel ? (isCompact ? 46 : 54) : (isCompact ? 34 : 40);

      m = {
        key: cacheKey,
        enLabel,
        viLabel,
        enFont,
        viFont,
        badgeW,
        badgeH,
        isCompact
      };
      this._wordBadgeCache = m;
    }

    const cx = Math.max(m.badgeW / 2 + 12, Math.min(this.width - m.badgeW / 2 - 12, ax));
    const cy = Math.min(this.height - m.badgeH / 2 - 10, ay + r + 26 + m.badgeH / 2);

    ctx.save();
    // Nền viên thuốc tương phản cao + viền phát sáng theo loại thiên thạch
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx - m.badgeW / 2, cy - m.badgeH / 2, m.badgeW, m.badgeH, 16);
    ctx.fill();
    ctx.stroke();

    // Chữ tiếng Anh nổi bật
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = m.enFont;
    ctx.fillText(m.enLabel, cx, m.viLabel ? cy - (m.isCompact ? 7 : 9) : cy);

    // Nghĩa tiếng Việt hỗ trợ bên dưới
    if (m.viLabel) {
      ctx.fillStyle = "#FDE047";
      ctx.font = m.viFont;
      ctx.fillText(m.viLabel, cx, cy + (m.isCompact ? 12 : 14));
    }
    ctx.restore();
  },

  drawProjectile(ctx, p) {
    const rainbowPalette = ["#F43F5E", "#FBBF24", "#34D399", "#38BDF8", "#A855F7"];
    // Đuôi sao chổi (giảm save/restore trong vòng lặp)
    for (let i = 0; i < p.trail.length; i++) {
      const t = p.trail[i];
      const frac = (i + 1) / p.trail.length;
      ctx.globalAlpha = frac * 0.65;
      ctx.fillStyle = p.rainbow ? rainbowPalette[i % rainbowPalette.length] : "#38BDF8";
      ctx.beginPath();
      ctx.arc(t.x, t.y, p.radius * frac * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Quả cầu Plasma (dùng sprite cache offscreen — 0 createRadialGradient)
    const sprites = this._sprites;
    if (sprites) {
      const spr = p.rainbow
        ? sprites.plasmaRainbow[Math.floor(p.age * 20) % sprites.plasmaRainbow.length]
        : sprites.plasmaCyan;
      const rGlow = p.radius * 2.2;
      ctx.drawImage(spr, p.x - rGlow, p.y - rGlow, rGlow * 2, rGlow * 2);
    }
  },

  drawStar(ctx, x, y, r, fill, stroke) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const outer = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const inner = outer + Math.PI / 5;
      if (i === 0) ctx.moveTo(Math.cos(outer) * r, Math.sin(outer) * r);
      else ctx.lineTo(Math.cos(outer) * r, Math.sin(outer) * r);
      ctx.lineTo(Math.cos(inner) * (r * 0.45), Math.sin(inner) * (r * 0.45));
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  },

  goHome() {
    this.cleanup();
    if (window.AppState && typeof AppState.showScreen === "function") {
      AppState.showScreen("screen-home");
    }
  },

  cleanup() {
    this.isActive = false;
    this.isPlayingSample = false;
    this.stopSpeechRecognition(true);
    this.clearTimers();
    this.stopLoop();
    if (this._onResize) {
      window.removeEventListener("resize", this._onResize);
      window.removeEventListener("orientationchange", this._onResize);
      this._onResize = null;
    }
    this._nebulaCanvas = null;
    this._shipGrads = null;
    this._wordBadgeCache = null;
    this.screenShake = 0;
    if (this.imageCache && this.imageCache.size > 20) {
      this.imageCache.clear();
    }
    this.planets = [];
    this.projectiles = [];
    this.flashes = [];
    this.shockwaves = [];
    this.fireballs = [];
    this.shards = [];
    this.sparks = [];
    this.flyingStars = [];
    this.floatingTexts = [];
    this.confetti = [];
    if (window.AppState && typeof AppState.stopAudio === "function") {
      AppState.stopAudio();
    }
    if (window.LearnScreen && typeof LearnScreen.stopRealSound === "function") {
      LearnScreen.stopRealSound();
    }
  }
};

window.BlasterScreen = BlasterScreen;
