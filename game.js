(() => {
  'use strict';

  // --- Safe localStorage helper ---
  const storage = {
    get(key, fallback) {
      try {
        const val = window.localStorage.getItem(key);
        return val === null ? fallback : val;
      } catch {
        return fallback;
      }
    },
    set(key, val) {
      try {
        window.localStorage.setItem(key, String(val));
      } catch {
        // ignore storage errors on restricted origins
      }
    }
  };

  // --- DOM references ---
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const hudEl = document.getElementById('hud');
  const hudRoom = document.getElementById('hud-room');
  const hudStars = document.getElementById('hud-stars');
  const hudBest = document.getElementById('hud-best');
  const controlsBar = document.getElementById('controls-bar');
  const touchControls = document.getElementById('touch-controls');

  const roomStamp = document.getElementById('room-stamp');
  const roomStampText = document.getElementById('room-stamp-text');

  const overlayStart = document.getElementById('overlay-start');
  const overlayInstructions = document.getElementById('overlay-instructions');
  const overlayPause = document.getElementById('overlay-pause');
  const overlayWin = document.getElementById('overlay-win');

  const startBestRoom = document.getElementById('start-best-room');
  const startBestStars = document.getElementById('start-best-stars');
  const winStars = document.getElementById('win-stars');
  const winBestStars = document.getElementById('win-best-stars');

  const btnPlay = document.getElementById('btn-play');
  const btnInstructions = document.getElementById('btn-instructions');
  const btnRestartTitle = document.getElementById('btn-restart-title');
  const btnInstructionsPlay = document.getElementById('btn-instructions-play');
  const btnInstructionsBack = document.getElementById('btn-instructions-back');
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnRestartHud = document.getElementById('btn-restart-hud');
  const btnRestartPause = document.getElementById('btn-restart-pause');
  const btnMenuPause = document.getElementById('btn-menu-pause');
  const btnWinRestart = document.getElementById('btn-win-restart');
  const btnWinMenu = document.getElementById('btn-win-menu');
  const btnMute = document.getElementById('btn-mute');
  const btnMuteFloat = document.getElementById('btn-mute-float');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const iconFloatOn = document.getElementById('icon-float-on');
  const iconFloatOff = document.getElementById('icon-float-off');

  const touchLeft = document.getElementById('touch-btn-left');
  const touchRight = document.getElementById('touch-btn-right');
  const touchDown = document.getElementById('touch-btn-down');
  const touchJump = document.getElementById('touch-btn-jump');

  // --- Synthesized Craft & Paper Sound Engine ---
  class PaperAudio {
    constructor() {
      this.ctx = null;
      this.muted = storage.get('paper_tower_muted', '0') === '1';
      this.syncIcons();
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
          this.ctx = new AC();
        } catch {
          return;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      storage.set('paper_tower_muted', this.muted ? '1' : '0');
      this.syncIcons();
      if (!this.muted) {
        this.unlock();
        this.playClick();
      }
    }

    syncIcons() {
      iconSoundOn.classList.toggle('hidden', this.muted);
      iconSoundOff.classList.toggle('hidden', !this.muted);
      iconFloatOn.classList.toggle('hidden', this.muted);
      iconFloatOff.classList.toggle('hidden', !this.muted);
    }

    ready() {
      return !this.muted && this.ctx && this.ctx.state === 'running';
    }

    playTone(freq, endFreq, duration, type = 'triangle', gain = 0.06, delay = 0) {
      if (!this.ready()) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(amp);
      amp.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playNoise(duration = 0.08, freq = 1400, gain = 0.045) {
      if (!this.ready()) return;
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * duration);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 1.1;
      const amp = this.ctx.createGain();
      const now = this.ctx.currentTime;
      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(amp);
      amp.connect(this.ctx.destination);
      src.start(now);
    }

    playClick() {
      this.playTone(460, 620, 0.06, 'triangle', 0.045);
    }

    playJump() {
      this.playNoise(0.09, 1200, 0.032);
      this.playTone(240, 460, 0.12, 'triangle', 0.055);
    }

    playLand(soft = false) {
      this.playNoise(soft ? 0.05 : 0.08, soft ? 950 : 620, soft ? 0.02 : 0.04);
      if (!soft) this.playTone(150, 82, 0.07, 'sine', 0.04);
    }

    playBounce() {
      this.playTone(190, 620, 0.22, 'sine', 0.09);
      this.playTone(290, 740, 0.18, 'triangle', 0.055, 0.02);
      this.playNoise(0.09, 1800, 0.03);
    }

    playStep() {
      this.playNoise(0.035, 1600 + Math.random() * 500, 0.014);
    }

    playFoldTear() {
      this.playNoise(0.14, 2100, 0.045);
      this.playTone(320, 170, 0.1, 'triangle', 0.03);
    }

    playStar(count) {
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66];
      const f = notes[count % notes.length];
      this.playTone(f, f * 1.01, 0.18, 'sine', 0.068);
      this.playTone(f * 1.5, null, 0.11, 'triangle', 0.03, 0.035);
    }

    playRoomUp() {
      this.playTone(392.0, null, 0.13, 'triangle', 0.05, 0);
      this.playTone(493.88, null, 0.13, 'triangle', 0.05, 0.07);
      this.playTone(587.33, null, 0.15, 'triangle', 0.055, 0.14);
      this.playTone(783.99, null, 0.28, 'sine', 0.06, 0.21);
    }

    playWin() {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, i) => {
        this.playTone(f, null, 0.36, 'triangle', 0.065, i * 0.09);
      });
      this.playTone(1046.5, 1318.5, 0.48, 'sine', 0.06, 0.36);
    }

    playElevatorDing() {
      this.playTone(880, null, 0.14, 'sine', 0.02);
    }
  }

  const audio = new PaperAudio();

  // --- Room Color Palettes (4 stacked stories, distinct tactile themes) ---
  const PALETTES = [
    {
      name: 'Mint Workshop',
      wall: '#6dc4b6',
      wallDark: '#4d9f92',
      trim: '#e46350',
      platformTop: '#fffaf0',
      platformFold: '#f2e0c0',
      platformUnder: '#d6be96',
      bunting: ['#e46350', '#f6c453', '#fff8ea', '#4a89c7'],
      motif: 'dots',
      windowTint: '#dff4ff'
    },
    {
      name: 'Marigold Studio',
      wall: '#f2c15a',
      wallDark: '#d69e35',
      trim: '#3ea395',
      platformTop: '#fffaf2',
      platformFold: '#f3e5c7',
      platformUnder: '#d7c199',
      bunting: ['#3ea395', '#e46350', '#fff8ea', '#5f87c9'],
      motif: 'stripes',
      windowTint: '#e9f6ff'
    },
    {
      name: 'Coral Parlor',
      wall: '#e98977',
      wallDark: '#cc6855',
      trim: '#f2c15a',
      platformTop: '#fffaf0',
      platformFold: '#f5e2c6',
      platformUnder: '#d6be98',
      bunting: ['#f2c15a', '#6dc4b6', '#fff8ea', '#6279b8'],
      motif: 'grid',
      windowTint: '#fff3da'
    },
    {
      name: 'Blueprint Attic',
      wall: '#79addf',
      wallDark: '#5587ba',
      trim: '#f0805c',
      platformTop: '#fffbf2',
      platformFold: '#efe3cd',
      platformUnder: '#cfc0a2',
      bunting: ['#f0805c', '#f6c453', '#fff8ea', '#55b89e'],
      motif: 'chevrons',
      windowTint: '#eef8ff'
    }
  ];

  // --- Procedural Cardboard & Paper Texture Atlas ---
  const textures = {
    kraft: null,
    corrugateHoriz: null,
    paperGrain: null,
    deskWood: null,
    wallPatterns: new Map()
  };

  function seededRand(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function buildTextures() {
    // Kraft corrugated cardboard surface
    {
      const c = makeCanvas(180, 180);
      const g = c.getContext('2d');
      const r = seededRand(101);
      g.fillStyle = '#cc9f6e';
      g.fillRect(0, 0, 180, 180);

      for (let y = 0; y < 180; y += 8) {
        g.fillStyle = 'rgba(92, 58, 28, 0.07)';
        g.fillRect(0, y, 180, 3);
        g.fillStyle = 'rgba(255, 232, 198, 0.08)';
        g.fillRect(0, y + 4, 180, 2);
      }

      for (let i = 0; i < 650; i++) {
        const x = r() * 180;
        const y = r() * 180;
        g.fillStyle = r() > 0.42
          ? `rgba(88, 56, 26, ${0.06 + r() * 0.14})`
          : `rgba(255, 238, 210, ${0.07 + r() * 0.12})`;
        g.fillRect(x, y, 1 + r() * 2.2, 1 + r() * 1.4);
      }
      g.lineWidth = 0.8;
      for (let i = 0; i < 85; i++) {
        const x = r() * 180;
        const y = r() * 180;
        const ang = (r() - 0.5) * 1.2;
        const len = 4 + r() * 9;
        g.strokeStyle = r() > 0.5 ? 'rgba(90, 56, 24, 0.14)' : 'rgba(255, 240, 215, 0.15)';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        g.stroke();
      }
      textures.kraft = ctx.createPattern(c, 'repeat');
    }

    // Exposed wavy corrugated flute edge tile
    {
      const c = makeCanvas(22, 22);
      const g = c.getContext('2d');
      g.fillStyle = '#8b5d33';
      g.fillRect(0, 0, 22, 22);
      g.fillStyle = '#d9b181';
      g.fillRect(0, 0, 22, 4);
      g.fillRect(0, 18, 22, 4);
      g.strokeStyle = '#c89b6a';
      g.lineWidth = 2.4;
      g.beginPath();
      for (let x = -2; x <= 24; x += 1) {
        const y = 11 + Math.sin((x / 11) * Math.PI * 2) * 5.2;
        if (x === -2) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      g.strokeStyle = 'rgba(255, 232, 194, 0.38)';
      g.lineWidth = 0.9;
      g.beginPath();
      for (let x = -2; x <= 24; x += 1) {
        const y = 10.2 + Math.sin((x / 11) * Math.PI * 2) * 5.2;
        if (x === -2) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      textures.corrugateHoriz = c;
    }

    // Subtle paper grain overlay
    {
      const c = makeCanvas(140, 140);
      const g = c.getContext('2d');
      const r = seededRand(303);
      for (let i = 0; i < 400; i++) {
        g.fillStyle = r() > 0.5
          ? `rgba(255, 255, 255, ${0.03 + r() * 0.04})`
          : `rgba(60, 40, 20, ${0.025 + r() * 0.04})`;
        g.fillRect(r() * 140, r() * 140, 1.5, 1.5);
      }
      textures.paperGrain = ctx.createPattern(c, 'repeat');
    }

    // Cozy wooden studio desk/wall backdrop
    {
      const c = makeCanvas(220, 220);
      const g = c.getContext('2d');
      const r = seededRand(707);
      g.fillStyle = '#332720';
      g.fillRect(0, 0, 220, 220);
      for (let x = 0; x < 220; x += 28) {
        g.fillStyle = 'rgba(255, 225, 190, 0.022)';
        g.fillRect(x, 0, 12, 220);
        g.fillStyle = 'rgba(0, 0, 0, 0.06)';
        g.fillRect(x + 26, 0, 2, 220);
      }
      for (let i = 0; i < 240; i++) {
        g.fillStyle = `rgba(255, 232, 205, ${0.015 + r() * 0.025})`;
        g.fillRect(r() * 220, r() * 220, 2, 1.2);
      }
      textures.deskWood = ctx.createPattern(c, 'repeat');
    }
  }

  function getWallPattern(palette) {
    const key = `${palette.wall}_${palette.motif}`;
    if (textures.wallPatterns.has(key)) return textures.wallPatterns.get(key);

    const c = makeCanvas(80, 80);
    const g = c.getContext('2d');
    g.fillStyle = palette.wall;
    g.fillRect(0, 0, 80, 80);

    if (palette.motif === 'dots') {
      g.fillStyle = 'rgba(255, 250, 240, 0.17)';
      for (let y = 10; y < 80; y += 20) {
        for (let x = 10; x < 80; x += 20) {
          const ox = (y / 20) % 2 === 0 ? 0 : 10;
          g.beginPath();
          g.arc((x + ox) % 80, y, 2.7, 0, Math.PI * 2);
          g.fill();
        }
      }
    } else if (palette.motif === 'stripes') {
      g.fillStyle = 'rgba(255, 250, 240, 0.12)';
      for (let x = 0; x < 80; x += 20) {
        g.fillRect(x, 0, 8, 80);
      }
    } else if (palette.motif === 'grid') {
      g.strokeStyle = 'rgba(255, 250, 240, 0.15)';
      g.lineWidth = 1.2;
      for (let i = 0; i <= 80; i += 20) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, 80);
        g.stroke();
        g.beginPath();
        g.moveTo(0, i);
        g.lineTo(80, i);
        g.stroke();
      }
    } else if (palette.motif === 'chevrons') {
      g.strokeStyle = 'rgba(255, 250, 240, 0.14)';
      g.lineWidth = 2.6;
      for (let y = -10; y <= 90; y += 20) {
        g.beginPath();
        g.moveTo(0, y + 8);
        g.lineTo(20, y);
        g.lineTo(40, y + 8);
        g.lineTo(60, y);
        g.lineTo(80, y + 8);
        g.stroke();
      }
    }

    const r = seededRand(palette.wall.charCodeAt(1) * 97 + palette.motif.length * 31);
    for (let i = 0; i < 120; i++) {
      g.fillStyle = r() > 0.48
        ? 'rgba(255, 255, 255, 0.055)'
        : 'rgba(55, 34, 18, 0.05)';
      g.fillRect(r() * 80, r() * 80, 1.3, 1.3);
    }

    const pat = ctx.createPattern(c, 'repeat');
    textures.wallPatterns.set(key, pat);
    return pat;
  }

  // --- Single-Screen 4-Room Tower Geometry (0,0 = top-left of outer boundary!) ---
  const ROOM_COUNT = 4;
  const TOWER_W = 920;        // crisp wide interior per room
  const WALL_T = 32;          // thick outer cardboard side boundary
  const ROOF_T = 26;          // solid top cardboard roof slab
  const BASE_T = 32;          // solid bottom cardboard base plinth
  const SLAB_T = 22;          // corrugated floor divider between stacked rooms
  const ROOM_H = 166;         // clear interior height per room
  const FLOOR_PITCH = ROOM_H + SLAB_T; // 188px floor-to-floor

  const WORLD_W = TOWER_W + WALL_T * 2; // 984 px total exterior width
  const WORLD_H = ROOF_T + ROOM_COUNT * ROOM_H + (ROOM_COUNT - 1) * SLAB_T + BASE_T; // 788 px total exterior height
  const INNER_LEFT = WALL_T;            // 32 px
  const INNER_RIGHT = WALL_T + TOWER_W; // 952 px
  const INNER_TOP = ROOF_T;             // 26 px
  const INNER_BOTTOM = WORLD_H - BASE_T;// 756 px

  function roomFloorY(roomNum) {
    // Room 1 is bottom (index 3), Room 4 is top (index 0)
    const idxFromTop = ROOM_COUNT - roomNum;
    return INNER_TOP + idxFromTop * FLOOR_PITCH + ROOM_H;
  }

  function roomCeilY(roomNum) {
    return roomFloorY(roomNum) - ROOM_H;
  }

  // Player physics tuned precisely to 188px floor pitch
  const GRAVITY = 1520;
  const MAX_FALL = 740;
  const MOVE_SPEED = 290;
  const JUMP_VEL = -548;    // max jump height ≈ 99px (comfortably reaches 70px ledges!)
  const BOUNCE_VEL = -820;  // accordion height ≈ 221px (clears 188px upper floor easily!)
  const COYOTE_TIME = 0.12;
  const JUMP_BUFFER = 0.12;

  // --- Game State ---
  const STATE = {
    MENU: 'menu',
    INSTRUCTIONS: 'instructions',
    PLAYING: 'playing',
    PAUSED: 'paused',
    WIN: 'win'
  };

  let gameState = STATE.MENU;
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let viewScale = 1;
  let originX = 0;
  let originY = 0;

  let rooms = [];
  let platforms = [];
  let elevators = [];
  let stars = [];
  let goalFlag = null;
  let particles = [];
  let floaters = [];

  let currentRoom = 1;
  let highestRoom = 1;
  let starsCollected = 0;
  let bestRoom = Math.max(1, parseInt(storage.get('paper_tower_best_room', '1'), 10) || 1);
  let bestStars = Math.max(0, parseInt(storage.get('paper_tower_best_stars', '0'), 10) || 0);
  let stampTimer = 0;
  let worldTime = 0;

  const player = {
    x: INNER_LEFT + 90,
    y: roomFloorY(1) - 34,
    vx: 0,
    vy: 0,
    w: 24,
    h: 34,
    facing: 1,
    grounded: true,
    onPlatform: null,
    onElevator: null,
    coyote: 0,
    jumpBuffer: 0,
    dropTimer: 0,
    squashX: 1,
    squashY: 1,
    walkCycle: 0,
    stepTimer: 0,
    scarf: []
  };

  const keys = Object.create(null);
  const touchInput = { left: false, right: false, down: false, jump: false };

  // --- Helpers ---
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function formatRoom(n) {
    return String(n).padStart(2, '0');
  }

  function showRoomStamp(num) {
    roomStampText.textContent = `ROOM ${formatRoom(num)}`;
    roomStamp.classList.add('show');
    stampTimer = 1.9;
  }

  function spawnPaperBurst(x, y, count, colors, speedMin = 40, speedMax = 165) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speedMin + Math.random() * (speedMax - speedMin);
      const life = 0.35 + Math.random() * 0.45;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        w: 4 + Math.random() * 4.5,
        h: 3 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        color: colors[i % colors.length],
        life,
        maxLife: life
      });
    }
  }

  function spawnFloater(x, y, text, color = '#fffaf0') {
    floaters.push({ x, y, vy: -42, text, color, life: 0.85, maxLife: 0.85 });
  }

  function updateHUD() {
    hudRoom.textContent = `${formatRoom(currentRoom)}/${formatRoom(ROOM_COUNT)}`;
    hudStars.textContent = `${starsCollected}/${stars.length}`;
    hudBest.textContent = `${bestStars}`;
    startBestRoom.textContent = formatRoom(bestRoom);
    startBestStars.textContent = String(bestStars);
  }

  function syncUI() {
    const onTitleOrGuide = gameState === STATE.MENU || gameState === STATE.INSTRUCTIONS;
    overlayStart.classList.toggle('hidden', gameState !== STATE.MENU);
    overlayInstructions.classList.toggle('hidden', gameState !== STATE.INSTRUCTIONS);
    overlayPause.classList.toggle('hidden', gameState !== STATE.PAUSED);
    overlayWin.classList.toggle('hidden', gameState !== STATE.WIN);
    hudEl.classList.toggle('hidden', onTitleOrGuide);
    controlsBar.classList.toggle('hidden', gameState !== STATE.PLAYING);
    btnMuteFloat.classList.toggle('hidden', !onTitleOrGuide);
    const isTouch = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 780;
    touchControls.classList.toggle('hidden', !(gameState === STATE.PLAYING && isTouch));
  }

  // --- Single-Screen Level Builder (4 Handcrafted Stacked Rooms) ---
  function addPlatform(x, y, w, type = 'fold', palette = null) {
    platforms.push({
      x,
      y,
      w,
      h: type === 'accordion' ? 20 : 14,
      type,
      accent: palette.trim,
      topColor: palette.platformTop,
      foldColor: palette.platformFold,
      underColor: palette.platformUnder,
      spring: 0,
      springVel: 0,
      state: 'solid',
      timer: 0,
      tilt: (Math.random() - 0.5) * 0.012,
      tapeSide: Math.random() < 0.55 ? 'both' : 'left'
    });
  }

  function addElevator(x, w, bottomY, topY, palette, phase = 0, speed = 82) {
    elevators.push({
      x,
      w,
      h: 14,
      cabH: 64,
      bottomY,
      topY,
      y: bottomY,
      prevY: bottomY,
      vy: 0,
      dir: -1,
      dwell: 0.6 + phase * 0.6,
      speed,
      pulleyAngle: 0,
      accent: palette.trim
    });
  }

  function addStar(x, y) {
    stars.push({
      x,
      y,
      baseY: y,
      phase: Math.random() * Math.PI * 2,
      collected: false
    });
  }

  function makeDecor(roomNum, palette, cutouts) {
    const r = seededRand(roomNum * 1777 + 19);
    const props = [];

    const safeX = (minW) => {
      for (let i = 0; i < 12; i++) {
        const x = INNER_LEFT + 70 + r() * (TOWER_W - 140 - minW);
        const hit = cutouts.some((c) => x + minW > c.x - 16 && x < c.x + c.w + 16);
        if (!hit) return x;
      }
      return INNER_LEFT + 90;
    };

    // Windows with drifting cut-paper clouds
    props.push({
      type: roomNum % 2 === 0 ? 'archWindow' : 'window',
      x: safeX(74),
      y: 28,
      w: 72,
      h: 78,
      tint: palette.windowTint
    });

    // Small geometric paper poster pinned to wall
    props.push({
      type: 'poster',
      x: safeX(54),
      y: 38,
      w: 50,
      h: 60,
      rot: (r() - 0.5) * 0.08,
      art: (roomNum - 1) % 3,
      accent: palette.trim
    });

    // Hanging bunting flags strung cleanly across top of room
    props.push({
      type: 'bunting',
      x1: INNER_LEFT + 22,
      x2: INNER_RIGHT - 22,
      y: 12,
      colors: palette.bunting,
      sag: 14
    });

    // Cute potted plant & cardboard boxes resting along bottom edge
    props.push({
      type: 'plant',
      x: INNER_LEFT + 44 + (roomNum % 2) * 32,
      y: ROOM_H,
      accent: palette.trim
    });

    props.push({
      type: 'boxes',
      x: INNER_RIGHT - 74 - ((roomNum + 1) % 2) * 28,
      y: ROOM_H,
      accent: palette.trim
    });

    // Pinned kraft room number tag on left inner wall
    props.push({
      type: 'roomTag',
      x: INNER_LEFT + 34,
      y: 44,
      label: formatRoom(roomNum),
      rot: (r() - 0.5) * 0.06
    });

    return props;
  }

  function buildTower() {
    rooms = [];
    platforms = [];
    elevators = [];
    stars = [];
    particles = [];
    floaters = [];

    for (let num = 1; num <= ROOM_COUNT; num++) {
      const palette = PALETTES[num - 1];
      const floorY = roomFloorY(num);
      const ceilY = roomCeilY(num);
      const cutouts = []; // ceiling cutouts opening into Room (num + 1)

      if (num === 1) {
        // Room 01 (Mint Workshop): Staircase left + bounce pad center + Elevator right
        cutouts.push({ x: INNER_LEFT + 290, w: 120, kind: 'hatch' });
        cutouts.push({ x: INNER_LEFT + 720, w: 108, kind: 'shaft' });

        addPlatform(INNER_LEFT + 115, floorY - 66, 130, 'fold', palette);
        addPlatform(INNER_LEFT + 225, floorY - 128, 122, 'fold', palette);
        addPlatform(INNER_LEFT + 520, floorY - 82, 135, 'flap', palette);
        addPlatform(INNER_LEFT + 314, floorY - 20, 82, 'accordion', palette);

        addElevator(INNER_LEFT + 732, 84, floorY, roomFloorY(2), palette, 0, 84);

        addStar(INNER_LEFT + 180, floorY - 100);
        addStar(INNER_LEFT + 355, floorY - 165);
        addStar(INNER_LEFT + 774, floorY - 108);
      } else if (num === 2) {
        // Room 02 (Marigold Studio): Elevator left + zig-zag flaps & folded shelves
        cutouts.push({ x: INNER_LEFT + 86, w: 108, kind: 'shaft' });
        cutouts.push({ x: INNER_LEFT + 560, w: 120, kind: 'hatch' });

        addPlatform(INNER_LEFT + 230, floorY - 68, 132, 'fold', palette);
        addPlatform(INNER_LEFT + 400, floorY - 126, 128, 'flap', palette);
        addPlatform(INNER_LEFT + 575, floorY - 64, 120, 'fold', palette);
        addPlatform(INNER_LEFT + 610, floorY - 134, 118, 'fold', palette);

        addElevator(INNER_LEFT + 98, 84, floorY, roomFloorY(3), palette, 0.4, 88);

        addStar(INNER_LEFT + 140, floorY - 108);
        addStar(INNER_LEFT + 464, floorY - 158);
        addStar(INNER_LEFT + 635, floorY - 100);
      } else if (num === 3) {
        // Room 03 (Coral Parlor): Center elevator + bounce pad right + side shelves
        cutouts.push({ x: INNER_LEFT + 406, w: 108, kind: 'shaft' });
        cutouts.push({ x: INNER_LEFT + 700, w: 120, kind: 'hatch' });

        addPlatform(INNER_LEFT + 120, floorY - 72, 138, 'fold', palette);
        addPlatform(INNER_LEFT + 275, floorY - 128, 116, 'flap', palette);
        addPlatform(INNER_LEFT + 550, floorY - 66, 130, 'fold', palette);
        addPlatform(INNER_LEFT + 716, floorY - 20, 82, 'accordion', palette);

        addElevator(INNER_LEFT + 418, 84, floorY, roomFloorY(4), palette, 0.25, 92);

        addStar(INNER_LEFT + 189, floorY - 108);
        addStar(INNER_LEFT + 460, floorY - 115);
        addStar(INNER_LEFT + 757, floorY - 124);
      } else {
        // Room 04 (Blueprint Attic): Final sunlit summit room with celebratory Goal Flag!
        addPlatform(INNER_LEFT + 125, floorY - 62, 135, 'fold', palette);
        addPlatform(INNER_LEFT + 340, floorY - 84, 180, 'fold', palette);
        addPlatform(INNER_LEFT + 610, floorY - 62, 135, 'fold', palette);

        addStar(INNER_LEFT + 193, floorY - 96);
        addStar(INNER_LEFT + 678, floorY - 96);

        // Goal flag on raised top platform
        goalFlag = {
          x: INNER_LEFT + 430,
          y: floorY - 84,
          reached: false
        };
      }

      // Build solid ceiling slab segments between cutouts (Room 4 has solid exterior roof!)
      const slabs = [];
      if (num < ROOM_COUNT) {
        cutouts.sort((a, b) => a.x - b.x);
        let cursor = INNER_LEFT;
        for (const c of cutouts) {
          if (c.x > cursor) slabs.push({ x: cursor, w: c.x - cursor });
          cursor = c.x + c.w;
        }
        if (cursor < INNER_RIGHT) slabs.push({ x: cursor, w: INNER_RIGHT - cursor });
      }

      rooms.push({
        num,
        palette,
        floorY,
        ceilY,
        cutouts,
        slabs,
        props: makeDecor(num, palette, cutouts),
        entered: num === 1
      });
    }

    currentRoom = 1;
    highestRoom = 1;
    starsCollected = 0;

    player.x = INNER_LEFT + 92;
    player.y = roomFloorY(1) - player.h;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.grounded = true;
    player.onPlatform = null;
    player.onElevator = null;
    player.coyote = 0;
    player.jumpBuffer = 0;
    player.dropTimer = 0;
    player.squashX = 1;
    player.squashY = 1;
    player.scarf = [];
    for (let i = 0; i < 6; i++) {
      player.scarf.push({ x: player.x - i * 3.5, y: player.y + 16 });
    }

    roomStamp.classList.remove('show');
    stampTimer = 0;
    updateHUD();
  }

  // --- Responsive Single-Screen Sizing (fits entire tower + boundaries on screen!) ---
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Reserve clean safe margins so HUD & bottom bar never overlap tower boundaries
    const isNarrow = width <= 780;
    const padX = isNarrow ? 10 : 28;
    const padTop = isNarrow ? 62 : 76;
    const padBottom = isNarrow ? 90 : 52;

    const availW = Math.max(200, width - padX * 2);
    const availH = Math.max(200, height - padTop - padBottom);
    viewScale = Math.min(availW / WORLD_W, availH / WORLD_H);

    originX = (width - WORLD_W * viewScale) * 0.5;
    originY = padTop + (availH - WORLD_H * viewScale) * 0.5;

    syncUI();
  }

  // --- State Transitions ---
  function startGame() {
    audio.unlock();
    audio.playRoomUp();
    buildTower();
    gameState = STATE.PLAYING;
    syncUI();
  }

  function openInstructions() {
    audio.unlock();
    audio.playClick();
    gameState = STATE.INSTRUCTIONS;
    syncUI();
  }

  function closeInstructions() {
    audio.unlock();
    audio.playClick();
    gameState = STATE.MENU;
    syncUI();
  }

  function pauseGame() {
    if (gameState !== STATE.PLAYING) return;
    gameState = STATE.PAUSED;
    syncUI();
  }

  function resumeGame() {
    if (gameState !== STATE.PAUSED) return;
    audio.unlock();
    audio.playClick();
    gameState = STATE.PLAYING;
    syncUI();
  }

  function goToMenu() {
    audio.playClick();
    buildTower();
    gameState = STATE.MENU;
    syncUI();
  }

  // --- Simulation ---
  function updateElevators(dt) {
    for (const ev of elevators) {
      ev.prevY = ev.y;
      if (ev.dwell > 0) {
        ev.dwell -= dt;
        ev.vy = 0;
        if (ev.dwell <= 0 && gameState === STATE.PLAYING) {
          audio.playElevatorDing();
        }
        continue;
      }

      ev.vy = ev.dir * ev.speed;
      ev.y += ev.vy * dt;
      ev.pulleyAngle += (ev.vy * dt) / 11;

      if (ev.dir < 0 && ev.y <= ev.topY) {
        ev.y = ev.topY;
        ev.vy = 0;
        ev.dir = 1;
        ev.dwell = 0.9;
      } else if (ev.dir > 0 && ev.y >= ev.bottomY) {
        ev.y = ev.bottomY;
        ev.vy = 0;
        ev.dir = -1;
        ev.dwell = 0.9;
      }
    }
  }

  function updatePlatforms(dt) {
    for (const p of platforms) {
      const k = 200;
      const damp = 12;
      p.springVel += (-k * p.spring - damp * p.springVel) * dt;
      p.spring += p.springVel * dt;

      if (p.type === 'flap') {
        if (p.state === 'shake') {
          p.timer -= dt;
          if (p.timer <= 0) {
            p.state = 'gone';
            p.timer = 2.4;
            audio.playFoldTear();
            spawnPaperBurst(p.x + p.w * 0.5, p.y + 6, 9, [p.topColor, p.foldColor, p.accent], 25, 110);
          }
        } else if (p.state === 'gone') {
          p.timer -= dt;
          if (p.timer <= 0) {
            p.state = 'solid';
            p.spring = -6;
            p.springVel = 0;
          }
        }
      }
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 420 * dt;
      p.vx *= Math.exp(-1.5 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }

    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        floaters.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= Math.exp(-2 * dt);
    }

    if (stampTimer > 0) {
      stampTimer -= dt;
      if (stampTimer <= 0) roomStamp.classList.remove('show');
    }
  }

  function updateScarf(dt) {
    if (player.scarf.length === 0) return;
    player.scarf[0].x = player.x - player.facing * 4;
    player.scarf[0].y = player.y + 16;
    for (let i = 1; i < player.scarf.length; i++) {
      const prev = player.scarf[i - 1];
      const cur = player.scarf[i];
      cur.x -= player.facing * 22 * dt;
      cur.y += (Math.sin(worldTime * 9 + i) * 12 + 24) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const seg = 4.6;
      if (d > seg) {
        cur.x = prev.x + (dx / d) * seg;
        cur.y = prev.y + (dy / d) * seg;
      }
    }
  }

  function getFloorSlabsForRoom(roomNum) {
    if (roomNum === 1) {
      return [{ x: INNER_LEFT, w: TOWER_W, y: roomFloorY(1) }];
    }
    const below = rooms[roomNum - 2];
    return below ? below.slabs.map((s) => ({ x: s.x, w: s.w, y: roomFloorY(roomNum) })) : [];
  }

  function updatePlayer(dt) {
    const moveL = keys.ArrowLeft || keys.KeyA || touchInput.left;
    const moveR = keys.ArrowRight || keys.KeyD || touchInput.right;
    const downHeld = keys.ArrowDown || keys.KeyS || touchInput.down;

    let dir = 0;
    if (moveL) dir -= 1;
    if (moveR) dir += 1;

    const accel = player.grounded ? 2500 : 1750;
    const targetVx = dir * MOVE_SPEED;
    if (dir !== 0) {
      player.facing = dir;
      if (player.vx < targetVx) player.vx = Math.min(targetVx, player.vx + accel * dt);
      else if (player.vx > targetVx) player.vx = Math.max(targetVx, player.vx - accel * dt);
    } else {
      const fric = player.grounded ? 2300 : 520;
      if (Math.abs(player.vx) <= fric * dt) player.vx = 0;
      else player.vx -= Math.sign(player.vx) * fric * dt;
    }

    if (downHeld && player.grounded && player.onPlatform) {
      player.dropTimer = 0.22;
      player.grounded = false;
      player.onPlatform = null;
      player.y += 4;
      player.vy = Math.max(player.vy, 90);
      audio.playStep();
    }
    if (player.dropTimer > 0) player.dropTimer -= dt;

    // Move smoothly with standing elevator cab
    if (player.grounded && player.onElevator) {
      player.y += player.onElevator.y - player.onElevator.prevY;
    }

    if (player.grounded) player.coyote = COYOTE_TIME;
    else player.coyote = Math.max(0, player.coyote - dt);

    if (player.jumpBuffer > 0) player.jumpBuffer -= dt;

    if (player.jumpBuffer > 0 && player.coyote > 0) {
      player.vy = JUMP_VEL;
      player.grounded = false;
      player.onPlatform = null;
      player.onElevator = null;
      player.coyote = 0;
      player.jumpBuffer = 0;
      player.squashX = 0.8;
      player.squashY = 1.22;
      audio.playJump();
      spawnPaperBurst(player.x, player.y + player.h, 5, ['#fffaf0', '#f2e0c0', '#e46350'], 22, 85);
    }

    player.vy = Math.min(MAX_FALL, player.vy + GRAVITY * dt);

    // Horizontal motion clamped sharply against outer cardboard side boundaries
    player.x += player.vx * dt;
    const halfW = player.w * 0.5;
    if (player.x - halfW < INNER_LEFT + 2) {
      player.x = INNER_LEFT + 2 + halfW;
      player.vx = 0;
    } else if (player.x + halfW > INNER_RIGHT - 2) {
      player.x = INNER_RIGHT - 2 - halfW;
      player.vx = 0;
    }

    // Vertical motion & landing resolution
    const prevBottom = player.y + player.h;
    const wasGrounded = player.grounded;
    const prevElev = player.onElevator;
    player.y += player.vy * dt;
    const newBottom = player.y + player.h;

    let landed = false;
    let bestY = Infinity;
    let hitPlatform = null;
    let hitElevator = null;

    if (player.vy >= 0) {
      // Room floor slabs
      for (let rn = 1; rn <= ROOM_COUNT; rn++) {
        for (const s of getFloorSlabsForRoom(rn)) {
          if (player.x + halfW * 0.72 > s.x && player.x - halfW * 0.72 < s.x + s.w) {
            if (prevBottom <= s.y + 10 && newBottom >= s.y && s.y < bestY) {
              bestY = s.y;
              hitPlatform = null;
              hitElevator = null;
              landed = true;
            }
          }
        }
      }

      // Folded paper platforms
      if (player.dropTimer <= 0) {
        for (const p of platforms) {
          if (p.type === 'flap' && p.state === 'gone') continue;
          if (player.x + halfW * 0.72 > p.x && player.x - halfW * 0.72 < p.x + p.w) {
            if (prevBottom <= p.y + 10 && newBottom >= p.y && p.y < bestY) {
              bestY = p.y;
              hitPlatform = p;
              hitElevator = null;
              landed = true;
            }
          }
        }
      }

      // Moving cardboard elevators
      for (const ev of elevators) {
        if (player.x + halfW * 0.7 > ev.x && player.x - halfW * 0.7 < ev.x + ev.w) {
          const snapUp = prevElev === ev ? 20 : 12;
          if (prevBottom <= ev.prevY + snapUp && newBottom >= ev.y - 4 && ev.y < bestY) {
            bestY = ev.y;
            hitPlatform = null;
            hitElevator = ev;
            landed = true;
          }
        }
      }
    }

    if (landed) {
      player.y = bestY - player.h;
      const impact = player.vy;
      player.vy = 0;
      player.grounded = true;
      player.onPlatform = hitPlatform;
      player.onElevator = hitElevator;

      if (hitPlatform) {
        if (hitPlatform.type === 'accordion') {
          player.vy = BOUNCE_VEL;
          player.grounded = false;
          player.onPlatform = null;
          hitPlatform.spring = 12;
          hitPlatform.springVel = -240;
          player.squashX = 0.74;
          player.squashY = 1.28;
          audio.playBounce();
          spawnPaperBurst(player.x, hitPlatform.y, 11, [hitPlatform.accent, '#f6c453', '#fffaf0'], 45, 170);
        } else {
          if (!wasGrounded && impact > 110) {
            hitPlatform.spring = clamp(impact / 95, 2, 6);
            player.squashX = 1.16;
            player.squashY = 0.85;
            audio.playLand(impact < 240);
            spawnPaperBurst(player.x, bestY, 4, [hitPlatform.topColor, hitPlatform.foldColor], 18, 65);
          }
          if (hitPlatform.type === 'flap' && hitPlatform.state === 'solid') {
            hitPlatform.state = 'shake';
            hitPlatform.timer = 0.65;
          }
        }
      } else if (!wasGrounded && impact > 110) {
        player.squashX = 1.14;
        player.squashY = 0.87;
        audio.playLand(impact < 240);
        spawnPaperBurst(player.x, bestY, 4, ['#d7ad7d', '#fff8ea'], 16, 60);
      }
    } else {
      player.grounded = false;
      player.onPlatform = null;
      player.onElevator = null;
    }

    // Solid outer top roof boundary & interior slab bottom collision
    if (player.y < INNER_TOP + 2) {
      player.y = INNER_TOP + 2;
      if (player.vy < 0) player.vy = 20;
    } else if (player.vy < 0) {
      for (const r of rooms) {
        const slabBottom = r.ceilY;
        const slabTop = slabBottom - SLAB_T;
        if (player.y <= slabBottom && player.y >= slabTop + 4 && player.y - player.vy * dt >= slabBottom - 10) {
          for (const s of r.slabs) {
            if (player.x + halfW * 0.65 > s.x && player.x - halfW * 0.65 < s.x + s.w) {
              player.y = slabBottom;
              player.vy = 20;
              break;
            }
          }
        }
      }
    }

    // Hard safety clamp against bottom base floor
    if (player.y + player.h > INNER_BOTTOM) {
      player.y = INNER_BOTTOM - player.h;
      player.vy = 0;
      player.grounded = true;
    }

    // Collect origami stars
    for (const st of stars) {
      if (st.collected) continue;
      if (Math.hypot(player.x - st.x, player.y + player.h * 0.5 - st.baseY) < 26) {
        st.collected = true;
        starsCollected++;
        audio.playStar(starsCollected);
        spawnPaperBurst(st.x, st.baseY, 12, ['#f6c453', '#ffe38c', '#fffaf0', '#e46350'], 38, 150);
        spawnFloater(st.x, st.baseY - 12, '+1 ★', '#ffe38c');
        if (starsCollected > bestStars) {
          bestStars = starsCollected;
          storage.set('paper_tower_best_stars', String(bestStars));
        }
        updateHUD();
      }
    }

    // Track current room number cleanly
    const feetY = player.y + player.h;
    const idxFromTop = clamp(Math.floor((feetY - INNER_TOP - 10) / FLOOR_PITCH), 0, ROOM_COUNT - 1);
    const nowRoom = ROOM_COUNT - idxFromTop;
    if (nowRoom !== currentRoom) {
      currentRoom = nowRoom;
      if (currentRoom > highestRoom) {
        highestRoom = currentRoom;
        audio.playRoomUp();
        showRoomStamp(highestRoom);
        if (highestRoom > bestRoom) {
          bestRoom = highestRoom;
          storage.set('paper_tower_best_room', String(bestRoom));
        }
      }
      updateHUD();
    }

    // Check Goal Flag at summit of Room 04!
    if (goalFlag && !goalFlag.reached) {
      if (Math.hypot(player.x - goalFlag.x, player.y + player.h * 0.5 - (goalFlag.y - 26)) < 32) {
        goalFlag.reached = true;
        gameState = STATE.WIN;
        audio.playWin();
        spawnPaperBurst(goalFlag.x, goalFlag.y - 36, 42, ['#f6c453', '#e46350', '#6dc4b6', '#79addf', '#fffaf0'], 60, 260);
        winStars.textContent = `${starsCollected} / ${stars.length}`;
        winBestStars.textContent = String(bestStars);
        syncUI();
      }
    }

    player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

    if (player.grounded && Math.abs(player.vx) > 25) {
      player.walkCycle += dt * (Math.abs(player.vx) / 24);
      player.stepTimer -= dt;
      if (player.stepTimer <= 0) {
        player.stepTimer = 0.24;
        audio.playStep();
      }
    } else {
      player.walkCycle = 0;
    }

    updateScarf(dt);
  }

  // --- Handcrafted Rendering Helpers ---
  function drawMaskingTape(x, y, w, h, angle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(255, 244, 204, 0.78)';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(202, 170, 108, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2 + 1);
    ctx.lineTo(-w / 2, h / 2 - 1);
    ctx.moveTo(w / 2, -h / 2 + 1);
    ctx.lineTo(w / 2, h / 2 - 1);
    ctx.stroke();
    ctx.restore();
  }

  function drawBrad(x, y, color = '#e0a93f') {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(x - 1.1, y - 1.1, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(65, 38, 16, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawCorrugatedSlab(x, y, w, h, outlineBold = false) {
    // Drop shadow onto room interior beneath
    ctx.fillStyle = 'rgba(28, 16, 6, 0.24)';
    ctx.fillRect(x, y + h, w, 9);

    // Top kraft liner sheet
    ctx.fillStyle = '#e0ba8c';
    ctx.fillRect(x, y, w, 5);

    // Exposed wavy corrugated flute edge
    const tile = textures.corrugateHoriz;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y + 4, w, h - 4);
    ctx.clip();
    const scaleY = (h - 4) / tile.height;
    for (let tx = x; tx < x + w; tx += tile.width) {
      ctx.drawImage(tile, tx, y + 4, tile.width, tile.height * scaleY);
    }
    ctx.restore();

    // Crisp visible boundary outline
    ctx.strokeStyle = outlineBold ? '#452811' : 'rgba(68, 38, 16, 0.72)';
    ctx.lineWidth = outlineBold ? 2.4 : 1.6;
    ctx.strokeRect(x, y, w, h);

    // Light bevel along top walking surface
    ctx.strokeStyle = 'rgba(255, 244, 220, 0.62)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 1.5);
    ctx.lineTo(x + w - 2, y + 1.5);
    ctx.stroke();
  }

  function drawHatchTrim(cutout, slabY) {
    // Crisp painted trim caps along left & right edges of every floor opening so shafts/hatches pop!
    const color = cutout.kind === 'shaft' ? '#f6c453' : '#fff8ea';
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(cutout.x - 4, slabY - 1, 5, SLAB_T + 2);
    ctx.fillRect(cutout.x + cutout.w - 1, slabY - 1, 5, SLAB_T + 2);
    ctx.strokeStyle = '#5c391b';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(cutout.x - 4, slabY - 1, 5, SLAB_T + 2);
    ctx.strokeRect(cutout.x + cutout.w - 1, slabY - 1, 5, SLAB_T + 2);
    ctx.restore();
  }

  function drawRoomProps(room) {
    const baseY = room.ceilY;
    for (const p of room.props) {
      if (p.type === 'window' || p.type === 'archWindow') {
        ctx.save();
        ctx.translate(p.x, baseY + p.y);

        // Warm diagonal sunlight beam
        const beam = ctx.createLinearGradient(0, 0, 80, 120);
        beam.addColorStop(0, 'rgba(255, 252, 232, 0.22)');
        beam.addColorStop(1, 'rgba(255, 252, 232, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(p.w, 0);
        ctx.lineTo(p.w + 68, 134);
        ctx.lineTo(36, 134);
        ctx.closePath();
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        if (p.type === 'archWindow') {
          ctx.arc(p.w / 2, p.w / 2, p.w / 2 - 3, Math.PI, 0);
          ctx.lineTo(p.w - 3, p.h - 3);
          ctx.lineTo(3, p.h - 3);
        } else {
          ctx.rect(3, 3, p.w - 6, p.h - 6);
        }
        ctx.clip();
        ctx.fillStyle = p.tint;
        ctx.fillRect(0, 0, p.w, p.h);

        // Slowly drifting paper cloud
        const cx = ((worldTime * 7 + p.x) % (p.w + 42)) - 21;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
        ctx.beginPath();
        ctx.arc(cx, p.h * 0.36, 10, 0, Math.PI * 2);
        ctx.arc(cx + 12, p.h * 0.32, 13, 0, Math.PI * 2);
        ctx.arc(cx + 24, p.h * 0.38, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Crisp paper mullions
        ctx.strokeStyle = '#fffaf0';
        ctx.lineWidth = 4.5;
        if (p.type === 'archWindow') {
          ctx.beginPath();
          ctx.arc(p.w / 2, p.w / 2, p.w / 2 - 2, Math.PI, 0);
          ctx.lineTo(p.w - 2, p.h - 2);
          ctx.lineTo(2, p.h - 2);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.strokeRect(2, 2, p.w - 4, p.h - 4);
        }
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.w / 2, 4);
        ctx.lineTo(p.w / 2, p.h - 2);
        ctx.moveTo(4, p.h * 0.56);
        ctx.lineTo(p.w - 4, p.h * 0.56);
        ctx.stroke();

        ctx.fillStyle = '#f2e0c0';
        ctx.fillRect(-5, p.h - 2, p.w + 10, 7);
        ctx.restore();
      } else if (p.type === 'poster') {
        ctx.save();
        ctx.translate(p.x + p.w / 2, baseY + p.y + p.h / 2);
        ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(30, 18, 8, 0.18)';
        ctx.fillRect(-p.w / 2 + 3, -p.h / 2 + 3, p.w, p.h);
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.fillStyle = p.accent;
        if (p.art === 0) {
          ctx.beginPath();
          ctx.arc(0, -5, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#3ea395';
          ctx.beginPath();
          ctx.moveTo(-15, 18);
          ctx.lineTo(0, -1);
          ctx.lineTo(15, 18);
          ctx.closePath();
          ctx.fill();
        } else if (p.art === 1) {
          ctx.fillRect(-14, -16, 28, 12);
          ctx.fillStyle = '#f6c453';
          ctx.beginPath();
          ctx.arc(0, 8, 11, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -18);
          ctx.lineTo(14, 1);
          ctx.lineTo(0, 18);
          ctx.lineTo(-14, 1);
          ctx.closePath();
          ctx.fill();
        }
        drawMaskingTape(0, -p.h / 2 + 1, 24, 8, -0.06);
        ctx.restore();
      } else if (p.type === 'bunting') {
        const y0 = baseY + p.y;
        const count = 13;
        const sway = Math.sin(worldTime * 1.4 + room.num) * 2.5;
        ctx.save();
        ctx.strokeStyle = 'rgba(72, 48, 28, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x1, y0);
        ctx.quadraticCurveTo((p.x1 + p.x2) * 0.5, y0 + p.sag * 2 + sway, p.x2, y0);
        ctx.stroke();

        for (let i = 1; i < count; i++) {
          const t = i / count;
          const x = p.x1 + (p.x2 - p.x1) * t;
          const y = y0 + 4 * p.sag * t * (1 - t) + sway * 4 * t * (1 - t);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.sin(worldTime * 2 + i + room.num) * 0.05);
          ctx.fillStyle = p.colors[i % p.colors.length];
          ctx.beginPath();
          ctx.moveTo(-9, 0);
          ctx.lineTo(9, 0);
          ctx.lineTo(0, 18);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (p.type === 'plant') {
        const fy = baseY + p.y;
        ctx.save();
        ctx.translate(p.x, fy);
        const leaves = [
          { a: -0.5, len: 24, w: 8, c: '#3f8f66' },
          { a: -0.1, len: 30, w: 9, c: '#54ab78' },
          { a: 0.3, len: 27, w: 8, c: '#3f8f66' }
        ];
        for (const lf of leaves) {
          ctx.save();
          ctx.translate(0, -18);
          ctx.rotate(lf.a + Math.sin(worldTime * 1.5 + lf.a * 3) * 0.03);
          ctx.fillStyle = lf.c;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(-lf.w, -lf.len * 0.55, 0, -lf.len);
          ctx.quadraticCurveTo(lf.w, -lf.len * 0.55, 0, 0);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#c86a4d';
        ctx.beginPath();
        ctx.moveTo(-12, -20);
        ctx.lineTo(12, -20);
        ctx.lineTo(9, 0);
        ctx.lineTo(-9, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#dc7f60';
        ctx.fillRect(-14, -24, 28, 6);
        ctx.restore();
      } else if (p.type === 'boxes') {
        const fy = baseY + p.y;
        ctx.save();
        ctx.translate(p.x, fy);
        ctx.fillStyle = '#c79761';
        ctx.fillRect(-26, -24, 52, 24);
        ctx.fillStyle = '#d9ae7b';
        ctx.fillRect(-26, -24, 52, 5);
        drawMaskingTape(0, -22, 24, 7, 0);
        ctx.fillStyle = '#b98752';
        ctx.fillRect(-16, -42, 32, 18);
        ctx.fillStyle = p.accent;
        ctx.fillRect(-16, -35, 32, 5);
        ctx.strokeStyle = 'rgba(72, 42, 18, 0.38)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-26, -24, 52, 24);
        ctx.strokeRect(-16, -42, 32, 18);
        ctx.restore();
      } else if (p.type === 'roomTag') {
        ctx.save();
        ctx.translate(p.x, baseY + p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(30, 18, 8, 0.2)';
        ctx.fillRect(-18, -11, 38, 24);
        ctx.fillStyle = '#ead0a8';
        ctx.fillRect(-19, -12, 38, 24);
        ctx.strokeStyle = '#9c6e3b';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-19, -12, 38, 24);
        ctx.fillStyle = '#3f2e22';
        ctx.font = '900 14px ui-rounded, "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label, 0, 1);
        drawBrad(0, -9, '#c14a39');
        ctx.restore();
      }
    }
  }

  function drawRoom(room) {
    // Painted cardstock back wall
    ctx.fillStyle = getWallPattern(room.palette);
    ctx.fillRect(INNER_LEFT, room.ceilY, TOWER_W, ROOM_H);

    // Shadowbox ambient occlusion along ceiling & side boundaries
    const topAO = ctx.createLinearGradient(0, room.ceilY, 0, room.ceilY + 24);
    topAO.addColorStop(0, 'rgba(30, 16, 6, 0.28)');
    topAO.addColorStop(1, 'rgba(30, 16, 6, 0)');
    ctx.fillStyle = topAO;
    ctx.fillRect(INNER_LEFT, room.ceilY, TOWER_W, 24);

    const sideAO = ctx.createLinearGradient(INNER_LEFT, 0, INNER_LEFT + 22, 0);
    sideAO.addColorStop(0, 'rgba(30, 16, 6, 0.22)');
    sideAO.addColorStop(1, 'rgba(30, 16, 6, 0)');
    ctx.fillStyle = sideAO;
    ctx.fillRect(INNER_LEFT, room.ceilY, 22, ROOM_H);

    const sideAOR = ctx.createLinearGradient(INNER_RIGHT, 0, INNER_RIGHT - 22, 0);
    sideAOR.addColorStop(0, 'rgba(30, 16, 6, 0.22)');
    sideAOR.addColorStop(1, 'rgba(30, 16, 6, 0)');
    ctx.fillStyle = sideAOR;
    ctx.fillRect(INNER_RIGHT - 22, room.ceilY, 22, ROOM_H);

    // Cream baseboard trim strip
    ctx.fillStyle = 'rgba(255, 248, 232, 0.26)';
    ctx.fillRect(INNER_LEFT, room.floorY - 9, TOWER_W, 9);

    drawRoomProps(room);

    // Horizontal corrugated divider slabs above this room (with crisp hatch trim!)
    if (room.num < ROOM_COUNT) {
      for (const s of room.slabs) {
        drawCorrugatedSlab(s.x, room.ceilY - SLAB_T, s.w, SLAB_T, false);
      }
      for (const c of room.cutouts) {
        drawHatchTrim(c, room.ceilY - SLAB_T);
      }
    }
  }

  function drawExteriorBoundaries() {
    // Crisp drop shadow framing the entire single-screen cardboard dollhouse
    ctx.save();
    ctx.fillStyle = 'rgba(14, 8, 4, 0.5)';
    ctx.beginPath();
    ctx.roundRect(12, 14, WORLD_W, WORLD_H, 6);
    ctx.fill();
    ctx.restore();

    // Left outer corrugated cardboard wall
    ctx.fillStyle = textures.kraft;
    ctx.fillRect(0, 0, WALL_T, WORLD_H);
    ctx.fillStyle = 'rgba(255, 236, 204, 0.3)';
    ctx.fillRect(WALL_T - 4, 0, 4, WORLD_H);
    ctx.strokeStyle = '#3f240f';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(0, 0, WALL_T, WORLD_H);

    // Right outer corrugated cardboard wall
    ctx.fillStyle = textures.kraft;
    ctx.fillRect(INNER_RIGHT, 0, WALL_T, WORLD_H);
    ctx.fillStyle = 'rgba(255, 236, 204, 0.3)';
    ctx.fillRect(INNER_RIGHT, 0, 4, WORLD_H);
    ctx.strokeStyle = '#3f240f';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(INNER_RIGHT, 0, WALL_T, WORLD_H);

    // Solid Top Cardboard Roof Lid
    drawCorrugatedSlab(0, 0, WORLD_W, ROOF_T, true);

    // Solid Bottom Cardboard Base Plinth
    drawCorrugatedSlab(0, INNER_BOTTOM, WORLD_W, BASE_T, true);

    // Bold exterior die-cut boundary frame + brass corner rivets for unmistakable visibility!
    ctx.strokeStyle = '#f8e6c2';
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, WORLD_W - 6, WORLD_H - 6);

    const corners = [
      [15, 13],
      [WORLD_W - 15, 13],
      [15, WORLD_H - 15],
      [WORLD_W - 15, WORLD_H - 15]
    ];
    for (const [cx, cy] of corners) {
      drawBrad(cx, cy, '#f0b842');
    }
  }

  function drawFoldedPlatform(p) {
    if (p.type === 'flap' && p.state === 'gone') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 232, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(p.x + 2, p.y + 1, p.w - 4, 10);
      ctx.restore();
      return;
    }

    const shakeX = p.type === 'flap' && p.state === 'shake' ? Math.sin(worldTime * 55) * 2.2 : 0;
    ctx.save();
    ctx.translate(p.x + p.w * 0.5 + shakeX, p.y + p.spring);
    ctx.rotate(p.tilt);
    const hw = p.w * 0.5;

    if (p.type === 'accordion') {
      ctx.fillStyle = 'rgba(28, 16, 6, 0.2)';
      ctx.fillRect(-hw + 3, 6, p.w, p.h);

      const bellowsH = Math.max(7, 19 - p.spring * 0.6);
      const zigCount = 4;
      const segW = (p.w - 14) / zigCount;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-hw + 7, bellowsH);
      for (let i = 0; i < zigCount; i++) {
        const zx = -hw + 7 + segW * (i + 0.5);
        ctx.lineTo(zx, i % 2 === 0 ? 4 : bellowsH);
        ctx.lineTo(-hw + 7 + segW * (i + 1), i % 2 === 0 ? bellowsH : 4);
      }
      ctx.stroke();

      ctx.strokeStyle = '#ffdf8c';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#f6c453';
      ctx.fillRect(-hw, -2, p.w, 8);
      ctx.fillStyle = p.accent;
      ctx.fillRect(-hw, 5, p.w, 3);
      ctx.strokeStyle = 'rgba(72, 42, 18, 0.5)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-hw, -2, p.w, 10);
      ctx.strokeStyle = '#7f3e1b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(0, 0.5);
      ctx.lineTo(6, 4);
      ctx.stroke();
    } else {
      // Soft shadow cast on room wall
      ctx.fillStyle = 'rgba(28, 16, 6, 0.22)';
      ctx.beginPath();
      ctx.moveTo(-hw + 4, 5);
      ctx.lineTo(hw + 5, 5);
      ctx.lineTo(hw - 3, 22);
      ctx.lineTo(-hw + 10, 22);
      ctx.closePath();
      ctx.fill();

      // Origami triangular underside fold
      ctx.fillStyle = p.underColor;
      ctx.beginPath();
      ctx.moveTo(-hw + 4, 8);
      ctx.lineTo(hw - 4, 8);
      ctx.lineTo(0, 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(65, 38, 18, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(hw - 4, 8);
      ctx.lineTo(0, 20);
      ctx.closePath();
      ctx.fill();

      // Front fold lip & accent stripe
      ctx.fillStyle = p.foldColor;
      ctx.fillRect(-hw, 4, p.w, 7);
      ctx.fillStyle = p.accent;
      ctx.fillRect(-hw, 8.5, p.w, 3);

      // Top angled cardstock deck
      ctx.fillStyle = p.topColor;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, -3);
      ctx.lineTo(hw - 5, -3);
      ctx.lineTo(hw, 4);
      ctx.lineTo(-hw, 4);
      ctx.closePath();
      ctx.fill();

      // Crisp center crease
      ctx.strokeStyle = 'rgba(130, 96, 58, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(-3, 4);
      ctx.lineTo(0, 19);
      ctx.stroke();

      if (p.type === 'flap') {
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3.5]);
        ctx.beginPath();
        ctx.moveTo(-hw + 7, 1);
        ctx.lineTo(hw - 7, 1);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.strokeStyle = 'rgba(72, 46, 24, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-hw, 4, p.w, 7);

      drawMaskingTape(-hw + 14, -3, 20, 8, -0.16);
      if (p.tapeSide === 'both') drawMaskingTape(hw - 14, -3, 20, 8, 0.14);
    }

    ctx.restore();
  }

  function drawElevator(ev) {
    const cx = ev.x + ev.w * 0.5;
    const pulleyY = ev.topY - 122;

    ctx.save();
    // Guide rail frame connecting lower & upper room cleanly
    ctx.fillStyle = 'rgba(55, 34, 16, 0.22)';
    ctx.fillRect(ev.x - 5, ev.topY - ev.cabH - 12, 5, ev.bottomY - ev.topY + ev.cabH + 16);
    ctx.fillRect(ev.x + ev.w, ev.topY - ev.cabH - 12, 5, ev.bottomY - ev.topY + ev.cabH + 16);

    // Twin twine cables
    ctx.strokeStyle = '#6f4f2f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 18, pulleyY);
    ctx.lineTo(cx - 18, ev.y - ev.cabH + 4);
    ctx.moveTo(cx + 18, pulleyY);
    ctx.lineTo(cx + 18, ev.y - ev.cabH + 4);
    ctx.stroke();

    // Pulley bar & rotating brass wheels
    ctx.fillStyle = '#9c6e3b';
    ctx.fillRect(cx - 28, pulleyY - 10, 56, 10);
    for (const px of [cx - 18, cx + 18]) {
      ctx.save();
      ctx.translate(px, pulleyY);
      ctx.rotate(ev.pulleyAngle);
      ctx.fillStyle = '#e0a93f';
      ctx.strokeStyle = '#7a5216';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 8);
      ctx.stroke();
      drawBrad(0, 0, '#fff2c2');
      ctx.restore();
    }

    // Cardboard Lift Cab
    const cabTop = ev.y - ev.cabH;
    ctx.fillStyle = 'rgba(28, 16, 6, 0.28)';
    ctx.fillRect(ev.x + 5, cabTop + 5, ev.w, ev.cabH + ev.h);

    ctx.fillStyle = '#5a3f29';
    ctx.fillRect(ev.x + 5, cabTop + 8, ev.w - 10, ev.cabH - 8);

    // Overhead warm lantern glow
    const bulb = ctx.createRadialGradient(cx, cabTop + 12, 2, cx, cabTop + 22, 36);
    bulb.addColorStop(0, 'rgba(255, 242, 180, 0.85)');
    bulb.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = bulb;
    ctx.fillRect(ev.x + 5, cabTop + 8, ev.w - 10, 48);
    ctx.fillStyle = '#fff3b8';
    ctx.beginPath();
    ctx.arc(cx, cabTop + 12, 4, 0, Math.PI * 2);
    ctx.fill();

    // Side frame struts
    ctx.fillStyle = textures.kraft;
    ctx.fillRect(ev.x, cabTop, 6, ev.cabH);
    ctx.fillRect(ev.x + ev.w - 6, cabTop, 6, ev.cabH);

    // Roof canopy
    ctx.fillStyle = '#d7ad7d';
    ctx.fillRect(ev.x - 3, cabTop, ev.w + 6, 10);
    ctx.strokeStyle = '#523015';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(ev.x - 3, cabTop, ev.w + 6, 10);
    drawBrad(ev.x + 3, cabTop + 5, '#e9a92a');
    drawBrad(ev.x + ev.w - 3, cabTop + 5, '#e9a92a');

    // Direction tag
    const arrowDir = ev.dir < 0 ? '▲' : '▼';
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(cx - 12, cabTop - 14, 24, 14);
    ctx.strokeStyle = '#8b5e2e';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(cx - 12, cabTop - 14, 24, 14);
    ctx.fillStyle = ev.dir < 0 ? '#3ea395' : '#e46350';
    ctx.font = '900 10px ui-rounded, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(arrowDir, cx, cabTop - 6.5);

    // Safety-striped landing threshold deck
    ctx.fillStyle = '#f6c453';
    ctx.fillRect(ev.x - 3, ev.y, ev.w + 6, ev.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(ev.x - 3, ev.y, ev.w + 6, ev.h);
    ctx.clip();
    ctx.fillStyle = '#4a3525';
    for (let sx = ev.x - 16; sx < ev.x + ev.w + 16; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx, ev.y + ev.h);
      ctx.lineTo(sx + 7, ev.y + ev.h);
      ctx.lineTo(sx + 14, ev.y);
      ctx.lineTo(sx + 7, ev.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#fff8ea';
    ctx.fillRect(ev.x - 3, ev.y, ev.w + 6, 4);
    ctx.strokeStyle = '#4c2c12';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(ev.x - 3, ev.y, ev.w + 6, ev.h);
    ctx.restore();
  }

  function drawGoalFlag() {
    if (!goalFlag) return;
    const wave = Math.sin(worldTime * 4.5) * 3;
    ctx.save();
    ctx.translate(goalFlag.x, goalFlag.y);
    // Wooden dowel pole
    ctx.fillStyle = '#8b5e2e';
    ctx.fillRect(-3, -58, 6, 58);
    // Brass finial ball
    ctx.fillStyle = '#f6c453';
    ctx.beginPath();
    ctx.arc(0, -61, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5d10';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Waving paper pennant
    ctx.fillStyle = '#e46350';
    ctx.beginPath();
    ctx.moveTo(3, -54);
    ctx.quadraticCurveTo(22, -56 + wave, 44, -44 + wave);
    ctx.quadraticCurveTo(22, -32 + wave, 3, -30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Tiny star stamped on pennant
    ctx.fillStyle = '#ffe38c';
    ctx.save();
    ctx.translate(18, -42 + wave * 0.45);
    drawStarPath(ctx, 6.5, 3);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawStar(st) {
    if (st.collected) return;
    const bob = Math.sin(worldTime * 3.4 + st.phase) * 3.8;
    const spin = Math.cos(worldTime * 2.2 + st.phase);
    const sx = st.x;
    const sy = st.baseY + bob;

    ctx.save();
    ctx.translate(sx, sy);

    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    g.addColorStop(0, 'rgba(255, 224, 120, 0.55)');
    g.addColorStop(1, 'rgba(255, 224, 120, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    // Shadow
    ctx.save();
    ctx.fillStyle = 'rgba(30, 18, 8, 0.2)';
    ctx.translate(2, 2.5);
    ctx.scale(Math.max(0.28, Math.abs(spin)), 1);
    drawStarPath(ctx, 12, 5);
    ctx.fill();
    ctx.restore();

    // Actual origami star
    ctx.scale(Math.max(0.28, Math.abs(spin)), 1);
    ctx.fillStyle = '#f6c453';
    drawStarPath(ctx, 12, 5);
    ctx.fill();
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(145, 92, 16, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawStarPath(c, outerR, innerR) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
  }

  function drawPlayer() {
    ctx.save();

    if (player.scarf.length > 1) {
      ctx.strokeStyle = '#e46350';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(player.scarf[0].x, player.scarf[0].y);
      for (let i = 1; i < player.scarf.length; i++) {
        ctx.lineTo(player.scarf[i].x, player.scarf[i].y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#fff2df';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    ctx.translate(player.x, player.y + player.h);

    if (player.grounded) {
      ctx.fillStyle = 'rgba(30, 18, 8, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.scale(player.facing * player.squashX, player.squashY);

    const swing = Math.sin(player.walkCycle) * 4.5;
    ctx.strokeStyle = '#3b2b20';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.5, -8);
    ctx.lineTo(-3.5 + swing, -2);
    ctx.moveTo(3.5, -8);
    ctx.lineTo(3.5 - swing, -2);
    ctx.stroke();

    // Crisp white die-cut sticker outline
    ctx.fillStyle = '#fffdf7';
    ctx.shadowColor = 'rgba(28, 16, 6, 0.34)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -30, 22, 23, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.fillStyle = '#3ea395';
    ctx.beginPath();
    ctx.roundRect(-8.5, -17, 17, 10, 3.5);
    ctx.fill();

    ctx.fillStyle = '#fff6e3';
    ctx.beginPath();
    ctx.roundRect(-8.5, -28, 17, 13, 5);
    ctx.fill();

    // Origami explorer cap
    ctx.fillStyle = '#e46350';
    ctx.beginPath();
    ctx.moveTo(-10, -25);
    ctx.lineTo(11, -25);
    ctx.lineTo(1.5, -39);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f28b79';
    ctx.beginPath();
    ctx.moveTo(-10, -25);
    ctx.lineTo(1.5, -25);
    ctx.lineTo(1.5, -39);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#35271f';
    ctx.beginPath();
    ctx.arc(0, -21, 1.7, 0, Math.PI * 2);
    ctx.arc(5.5, -21, 1.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(228, 99, 80, 0.44)';
    ctx.beginPath();
    ctx.arc(-2.5, -18, 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 15px ui-rounded, "Segoe UI", system-ui, sans-serif';
    for (const f of floaters) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(42, 26, 12, 0.55)';
      ctx.fillText(f.text, f.x + 1.2, f.y + 1.2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  function render() {
    // Cozy warm craft-studio background filling entire viewport
    ctx.save();
    ctx.fillStyle = textures.deskWood;
    ctx.fillRect(0, 0, width, height);

    const lamp = ctx.createRadialGradient(
      width * 0.5,
      height * 0.14,
      30,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    lamp.addColorStop(0, 'rgba(255, 236, 198, 0.22)');
    lamp.addColorStop(0.55, 'rgba(44, 30, 20, 0.1)');
    lamp.addColorStop(1, 'rgba(16, 10, 6, 0.62)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // Single-screen fitted diorama tower (all 4 rooms + outer frame visible!)
    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(viewScale, viewScale);

    // Outer frame walls, roof & base plinth
    drawExteriorBoundaries();

    // All 4 colorful stacked rooms & corrugated floor dividers
    for (const room of rooms) {
      drawRoom(room);
    }

    // Moving cardboard elevators passing cleanly through room cutouts
    for (const ev of elevators) {
      drawElevator(ev);
    }

    // Folded paper platforms
    for (const p of platforms) {
      drawFoldedPlatform(p);
    }

    // Summit flag in Room 04
    drawGoalFlag();

    // Origami stars
    for (const st of stars) {
      drawStar(st);
    }

    // Die-cut paper scout player
    drawPlayer();

    // Paper confetti & floating score tags
    drawParticles();

    ctx.restore();

    // Subtle global paper grain tying the scene together
    ctx.save();
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = textures.paperGrain;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // --- Main Loop ---
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.04);
    lastTime = now;

    if (gameState !== STATE.PAUSED) {
      worldTime += dt;
      updateElevators(dt);
      updatePlatforms(dt);
      updateParticles(dt);

      if (gameState === STATE.PLAYING) {
        updatePlayer(dt);
      } else {
        updateScarf(dt);
      }
    }

    render();
    window.requestAnimationFrame(loop);
  }

  // --- Events ---
  window.addEventListener('resize', resize);

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    const wasDown = !!keys[code];
    keys[code] = true;

    if (code === 'KeyM' && !wasDown) {
      audio.toggleMute();
      return;
    }

    if ((code === 'KeyP' || code === 'Escape') && !wasDown) {
      if (gameState === STATE.PLAYING) pauseGame();
      else if (gameState === STATE.PAUSED) resumeGame();
      else if (gameState === STATE.INSTRUCTIONS) closeInstructions();
      return;
    }

    if (code === 'KeyI' && !wasDown && gameState === STATE.MENU) {
      openInstructions();
      return;
    }

    if (code === 'KeyR' && !wasDown && gameState !== STATE.INSTRUCTIONS) {
      startGame();
      return;
    }

    if ((gameState === STATE.MENU || gameState === STATE.WIN) && !wasDown && (code === 'Enter' || code === 'Space')) {
      startGame();
      return;
    }

    if (gameState === STATE.INSTRUCTIONS && !wasDown && code === 'Enter') {
      startGame();
      return;
    }

    if (gameState === STATE.PLAYING && !wasDown && (code === 'Space' || code === 'ArrowUp' || code === 'KeyW')) {
      audio.unlock();
      player.jumpBuffer = JUMP_BUFFER;
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (gameState === STATE.PLAYING && ['Space', 'ArrowUp', 'KeyW'].includes(e.code) && player.vy < -220) {
      player.vy *= 0.58;
    }
  });

  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
    touchInput.left = touchInput.right = touchInput.down = touchInput.jump = false;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && gameState === STATE.PLAYING) pauseGame();
  });

  function bindTouch(el, onDown, onUp) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      onDown();
    });
    const end = (e) => {
      e.preventDefault();
      onUp();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
  }
  bindTouch(touchLeft, () => (touchInput.left = true), () => (touchInput.left = false));
  bindTouch(touchRight, () => (touchInput.right = true), () => (touchInput.right = false));
  bindTouch(touchDown, () => (touchInput.down = true), () => (touchInput.down = false));
  bindTouch(
    touchJump,
    () => {
      touchInput.jump = true;
      player.jumpBuffer = JUMP_BUFFER;
    },
    () => {
      touchInput.jump = false;
      if (player.vy < -220) player.vy *= 0.58;
    }
  );

  // UI Buttons
  btnPlay.addEventListener('click', startGame);
  btnInstructions.addEventListener('click', openInstructions);
  btnRestartTitle.addEventListener('click', startGame);
  btnInstructionsPlay.addEventListener('click', startGame);
  btnInstructionsBack.addEventListener('click', closeInstructions);
  btnPause.addEventListener('click', pauseGame);
  btnResume.addEventListener('click', resumeGame);
  btnRestartHud.addEventListener('click', startGame);
  btnRestartPause.addEventListener('click', startGame);
  btnMenuPause.addEventListener('click', goToMenu);
  btnWinRestart.addEventListener('click', startGame);
  btnWinMenu.addEventListener('click', goToMenu);
  btnMute.addEventListener('click', () => audio.toggleMute());
  btnMuteFloat.addEventListener('click', () => audio.toggleMute());

  // --- Boot ---
  buildTextures();
  buildTower();
  resize();
  syncUI();
  window.requestAnimationFrame(loop);
})();
