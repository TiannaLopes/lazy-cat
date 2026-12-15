/*
 * All sound is synthesised with the Web Audio API at runtime: no audio files,
 * nothing to license. Music is a small looping chiptune pattern.
 */
(function () {
  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let noiseBuffer = null;

  const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function ensureContext() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      // Ambient: mixes with the player's own music and respects the silent switch.
      if (navigator.audioSession) navigator.audioSession.type = "ambient";
    } catch (_e) {
      /* ignore */
    }
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.55;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.0;
    musicBus.connect(master);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function tone({ freq, type = "square", start = 0, dur = 0.12, vol = 0.3, slideTo = null, bus = sfxBus }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ start = 0, dur = 0.2, vol = 0.3, freq = 1200, q = 0.8, type = "bandpass", sweepTo = null, bus = sfxBus }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + start;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(bus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /* ---------- Music: 8-bar loop in C major pentatonic ---------- */
  const BPM = 132;
  const STEP = 60 / BPM / 2; // eighth notes
  const MELODY = [
    72, null, 76, null, 79, 76, null, 74, 72, null, 69, null, 72, null, null, null,
    74, null, 76, null, 79, null, 81, 79, 76, null, 74, null, 72, null, null, null,
    81, null, 79, null, 76, 79, null, 81, 84, null, 81, null, 79, null, 76, null,
    74, null, 72, null, 69, 72, null, 74, 72, null, null, null, 67, null, null, null,
  ];
  const BASS = [48, 48, 55, 55, 45, 45, 52, 52, 41, 41, 48, 48, 43, 43, 50, 50];

  const music = {
    timer: null,
    step: 0,
    nextTime: 0,
    playing: false,
    tempo: 1,

    start() {
      if (!ctx || this.playing) return;
      this.playing = true;
      this.nextTime = ctx.currentTime + 0.1;
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setTargetAtTime(0.32, ctx.currentTime, 0.3);
      this.timer = setInterval(() => this.schedule(), 50);
    },

    stop() {
      if (!this.playing) return;
      this.playing = false;
      clearInterval(this.timer);
      this.timer = null;
      if (ctx) musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },

    schedule() {
      if (!ctx) return;
      const step = STEP / this.tempo;
      while (this.nextTime < ctx.currentTime + 0.25) {
        const i = this.step % MELODY.length;
        const start = this.nextTime - ctx.currentTime;
        const m = MELODY[i];
        if (m) tone({ freq: NOTE(m), type: "square", start, dur: step * 0.9, vol: 0.09, bus: musicBus });
        if (i % 4 === 0) {
          const b = BASS[Math.floor(i / 4) % BASS.length];
          tone({ freq: NOTE(b), type: "triangle", start, dur: step * 1.8, vol: 0.22, bus: musicBus });
        }
        if (i % 2 === 1) noise({ start, dur: 0.03, vol: 0.05, freq: 7000, type: "highpass", bus: musicBus });
        this.nextTime += step;
        this.step += 1;
      }
    },
  };

  const Sfx = {
    unlock() {
      if (!ensureContext()) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    },

    suspend() {
      if (ctx && ctx.state === "running") ctx.suspend().catch(() => {});
    },

    resume() {
      if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    },

    applySettings() {
      if (!ctx) return;
      const s = window.Save ? Save.data.settings : { sfx: true, music: true };
      sfxBus.gain.value = s.sfx ? 0.55 : 0;
      if (!s.music) music.stop();
    },

    startMusic() {
      if (!ctx || !Save.data.settings.music) return;
      music.start();
    },

    stopMusic() {
      music.stop();
    },

    setTempo(multiplier) {
      music.tempo = Math.max(1, Math.min(1.35, multiplier));
    },

    play(name, arg = 0) {
      if (!ctx || !Save.data.settings.sfx) return;
      switch (name) {
        case "lane":
          noise({ dur: 0.09, vol: 0.18, freq: 900, sweepTo: 2600, q: 1.2 });
          break;
        case "fish": {
          const base = 76 + Math.min(arg, 12);
          tone({ freq: NOTE(base), type: "square", dur: 0.07, vol: 0.18 });
          tone({ freq: NOTE(base + 7), type: "square", start: 0.06, dur: 0.1, vol: 0.16 });
          break;
        }
        case "multiplier":
          [0, 4, 7, 12].forEach((n, i) => tone({ freq: NOTE(79 + n), type: "square", start: i * 0.06, dur: 0.1, vol: 0.15 }));
          break;
        case "nearMiss":
          noise({ dur: 0.18, vol: 0.2, freq: 3000, sweepTo: 600, q: 2 });
          tone({ freq: NOTE(88), type: "triangle", start: 0.02, dur: 0.12, vol: 0.12, slideTo: NOTE(93) });
          break;
        case "powerup":
          [0, 3, 7, 12, 15].forEach((n, i) => tone({ freq: NOTE(72 + n), type: "triangle", start: i * 0.05, dur: 0.14, vol: 0.2 }));
          break;
        case "shieldPop":
          noise({ dur: 0.25, vol: 0.35, freq: 500, q: 0.7 });
          tone({ freq: NOTE(60), type: "square", dur: 0.2, vol: 0.18, slideTo: NOTE(48) });
          break;
        case "crash":
          noise({ dur: 0.45, vol: 0.5, freq: 400, q: 0.5, type: "lowpass", sweepTo: 80 });
          tone({ freq: 180, type: "sawtooth", dur: 0.35, vol: 0.25, slideTo: 50 });
          tone({ freq: NOTE(76), type: "square", start: 0.12, dur: 0.3, vol: 0.12, slideTo: NOTE(64) }); // "mrrow"
          break;
        case "click":
          tone({ freq: NOTE(84), type: "square", dur: 0.04, vol: 0.12 });
          break;
        case "unlock":
          [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone({ freq: NOTE(72 + n), type: "square", start: i * 0.07, dur: 0.16, vol: 0.14 }));
          break;
        case "newBest":
          [0, 4, 7, 12].forEach((n, i) => tone({ freq: NOTE(67 + n), type: "triangle", start: i * 0.11, dur: 0.22, vol: 0.22 }));
          break;
        case "tick":
          tone({ freq: NOTE(96), type: "triangle", dur: 0.03, vol: 0.06 });
          break;
        case "count":
          tone({ freq: NOTE(arg ? 84 : 72), type: "square", dur: 0.09, vol: 0.14 });
          break;
        default:
          break;
      }
    },
  };

  window.Sfx = Sfx;
})();
