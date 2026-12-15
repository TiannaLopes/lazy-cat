/* global Phaser, Save, Progress, Art, Sfx, Native, UI, AdService */
/*
 * WorldScene runs both the menu backdrop ("menu" mode) and a run ("play").
 * The road is pseudo-3D: every object has a track position t, where t = 0 is
 * the horizon and t = 1 is the player's row. Objects advance with
 * dt/dtime = speed * (0.3 + 1.4 t), which makes near things move faster.
 */
(function () {
  const LANES = [-1, 0, 1];
  const T_END = 1.35;
  const FONT = 'Fredoka, ui-rounded, "SF Pro Rounded", "Avenir Next", system-ui, sans-serif';
  const PHASE_SECONDS = 60; // length of day, sunset and night during a run
  const HAZARDS = ["cat", "cactus", "tumbleweed", "mega", "cucumber", "vacuum"];
  const PICKUPS = ["fish", "box", "catnip", "zoomies", "laser"];
  const MOVERS = ["tumbleweed", "vacuum"];

  /* Things the cat thinks while riding. Shown in a little bubble now and then. */
  const THOUGHTS = [
    "I could stop anytime.",
    "This counts as cardio.",
    "Who put a road here?",
    "Is it dinner yet?",
    "Not lazy. Energy efficient.",
    "I meant to go this way.",
    "My paws hurt. Emotionally.",
    "Nap later. Probably.",
    "Fish first, feelings later.",
    "I've been told I'm a big boy.",
    "Judging you. Lovingly.",
  ];
  const LASER_LINES = ["Got it!", "Got it! (Didn't.)", "Caught it. Maybe.", "MINE."];

  const CRASH_LINES = {
    cat: ["You bonked a napping cat.", "That cat was VERY asleep.", "Rude awakening for a chonk."],
    mega: ["A Mega Chonk blocked the way!", "Too much cat to get around."],
    cactus: ["Ouch, cactus!", "Prickly situation.", "Hugged a cactus."],
    tumbleweed: ["Tumbleweed tangle!", "Rolled up by a tumbleweed."],
    cucumber: ["A CUCUMBER?! Absolutely not.", "Startled by a cucumber. Classic.", "The cucumber won this round."],
    vacuum: ["Run over by a smug cat on a vacuum.", "The vacuum always wins.", "Beep boop. Bonk."],
  };

  const lerpColor = (a, b, t) => {
    const ca = Phaser.Display.Color.ValueToColor(a);
    const cb = Phaser.Display.Color.ValueToColor(b);
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(ca, cb, 1000, Math.round(t * 1000));
    return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
  };

  class WorldScene extends Phaser.Scene {
    constructor() {
      super("WorldScene");
    }

    init(data) {
      this.mode = (data && data.mode) || "menu";
      this.withTutorial = !!(data && data.tutorial);
      this.levelN = (data && data.level) || 0;
      this.level = this.levelN ? Progress.level(this.levelN) : null;
    }

    /* ---------------- geometry ---------------- */
    yAt(t) {
      return this.horizonY + t * (this.playerY - this.horizonY);
    }

    halfWidthAt(y) {
      const f = (y - this.horizonY) / (this.H - this.horizonY);
      return this.topHW + f * (this.botHW - this.topHW);
    }

    laneX(lane, y) {
      return this.W / 2 + lane * this.halfWidthAt(y) * (2 / 3);
    }

    sizeAt(y) {
      return this.halfWidthAt(y) / this.halfWidthAt(this.playerY);
    }

    advanceT(t, dt) {
      return t + this.speed * dt * (0.3 + 1.4 * t);
    }

    reduced() {
      return Save.data.settings.reducedMotion;
    }

    /* ---------------- setup ---------------- */
    create() {
      const { width: W, height: H } = this.scale;
      this.W = W;
      this.H = H;
      this.U = W / 480;
      this.k = this.U;
      this.horizonY = Math.round(H * 0.27);
      // On the title screen the cat rides higher so the menu buttons don't cover it.
      // In a run it sits low and smaller, so the road ahead stays clear.
      this.playerY = Math.round(H * (this.mode === "menu" ? 0.6 : 0.87));
      // A wide far end keeps distant obstacles big enough to read early.
      this.topHW = 30 * this.U;
      this.botHW = W * 0.5;
      this.safeTop = UI.safeTopIn(W);

      if (!this.textures.exists("fish")) Art.bakeAll(this, this.k);
      if (!this.textures.exists("backdrop-day")) {
        Art.bakeBackdrops(this, { W, H, hy: this.horizonY, topHW: this.topHW, botHW: this.botHW });
      }

      this.pool = [];
      this.obstacles = [];
      this.dashes = [];
      this.decor = [];
      this.floaters = [];

      this.backdrops = ["day", "sunset", "night"].map((n, i) => this.add.image(0, 0, `backdrop-${n}`).setOrigin(0).setDepth(0).setAlpha(i === 0 ? 1 : 0));
      this.clouds = [0, 1, 2, 3].map((i) => this.add.image(W * (0.1 + i * 0.28), this.horizonY * (0.16 + (i % 2) * 0.2), "cloud")
        .setDepth(1).setAlpha(0.95).setScale(this.U * (0.55 + (i % 3) * 0.18)));
      this.dashGfx = this.add.graphics().setDepth(5);
      this.auraGfx = this.add.graphics().setDepth(this.depthFor(this.playerY) - 1);

      this.player = this.add.image(this.laneX(0, this.playerY), this.playerY, "player")
        .setOrigin(0.5, 0.96)
        .setDepth(this.depthFor(this.playerY) + 0.5);
      this.playerBaseScale = (this.halfWidthAt(this.playerY) * (this.mode === "menu" ? 1.15 : 0.58)) / this.player.width;
      this.player.setScale(this.playerBaseScale);
      this.pw = this.player.width * this.playerBaseScale;
      this.headY = this.playerY - this.player.height * this.playerBaseScale * 0.92;
      this.beam = this.add.image(0, 0, "beam").setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(6).setVisible(false);
      this.playerGlow = this.add.image(0, 0, "glow-blue").setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(this.depthFor(this.playerY) + 0.4).setVisible(false);

      this.dust = this.add.particles(0, 0, "dot", {
        lifespan: 420,
        speedY: { min: 60 * this.U, max: 150 * this.U },
        speedX: { min: -50 * this.U, max: 50 * this.U },
        scale: { start: 0.9 * this.U, end: 0 },
        alpha: { start: 0.5, end: 0 },
        tint: 0xd9b27a,
        frequency: 40,
      }).setDepth(this.depthFor(this.playerY) - 0.5);

      this.sparkles = this.add.particles(0, 0, "spark", {
        lifespan: 560,
        speed: { min: 90 * this.U, max: 260 * this.U },
        scale: { start: 1.1 * this.U, end: 0 },
        rotate: { min: 0, max: 360 },
        tint: [0xffd166, 0xffffff, 0xf9844a],
        emitting: false,
      }).setDepth(9000);

      this.puffs = this.add.particles(0, 0, "dot", {
        lifespan: 650,
        speed: { min: 60 * this.U, max: 220 * this.U },
        scale: { start: 2.2 * this.U, end: 0 },
        alpha: { start: 0.85, end: 0 },
        tint: [0xffffff, 0xf3e1c0],
        emitting: false,
      }).setDepth(9000);

      this.speedLines = this.add.particles(0, 0, "speedline", {
        x: { min: 0, max: W },
        y: { min: this.horizonY, max: H * 0.55 },
        lifespan: 380,
        speedY: { min: 900 * this.U, max: 1500 * this.U },
        scaleX: this.U * 0.6,
        scaleY: { start: this.U * 0.4, end: this.U * 1.2 },
        alpha: { start: 0.55, end: 0 },
        frequency: 26,
        emitting: false,
      }).setDepth(9500);

      this.resetRunState();
      this.registerInput();
      this.createHud();

      for (let i = 0; i < 300; i += 1) this.scrollWorld(1 / 60);

      if (this.mode === "play") this.startRun();
      else {
        this.speed = 0.35;
        UI.refreshMenu();
      }

      this.events.once("shutdown", () => this.tweens.killAll());
    }

    depthFor(y) {
      return 100 + y;
    }

    resetRunState() {
      this.running = false;
      this.crashed = false;
      this.elapsed = 0;
      this.score = 0;
      this.fish = 0;
      this.combo = 0;
      this.multiplier = 1;
      this.maxMultiplier = 1;
      this.nearMisses = 0;
      this.shieldSaves = 0;
      this.powerups = 0;
      this.megaDodges = 0;
      this.smashCount = 0;
      this.bestSmash = 0;
      this.shieldUntil = 0;
      this.magnetUntil = 0;
      this.zoomUntil = 0;
      this.invulnerableUntil = 0;
      this.continues = 0;
      this.passedBest = Save.data.best <= 0;
      this.currentLane = 0;
      this.prevLane = 0;
      this.laneChangedAt = -10;
      this.rowAcc = 0.4;
      this.nextRowGap = 0.6;
      this.nextPowerupAt = 14;
      this.lastFree = [-1, 0, 1];
      this.dashAcc = 0;
      this.decorAcc = 0;
      this.poleAcc = 0;
      this.tutorial = null;
      this.speed = 0.55;
      this.tint = 0xffffff;
      this.objTint = 0xffffff;
      const chill = Save.data.settings.chill;
      this.paws = this.level ? (chill ? 5 : 3) : chill ? 2 : 1;
      this.maxPaws = this.paws;
      this.pawsLost = 0;
      this.lasers = 0;
      this.finishSpawned = false;
      this.completed = false;
      this.nextThoughtAt = 12 + Math.random() * 8;
    }

    startRun() {
      this.mode = "play";
      this.resetRunState();
      this.running = true;
      this.hud.setVisible(true);
      UI.setPauseVisible(true);
      if (this.withTutorial || (!Save.data.tutorialDone && !this.level)) this.beginTutorial();
      else if (this.level) {
        this.banner(`Level ${this.level.n}`, "#c2410c", this.level.name);
        UI.announce(`Level ${this.level.n}, ${this.level.name}. Reach the nap spot.`);
      }
      Sfx.startMusic();
    }

    /* ---------------- input ---------------- */
    registerInput() {
      if (this.input.keyboard) {
        this.input.keyboard.on("keydown", (e) => {
          if (this.mode !== "play") return;
          if (e.code === "ArrowLeft" || e.code === "KeyA") this.shiftLane(-1);
          else if (e.code === "ArrowRight" || e.code === "KeyD") this.shiftLane(1);
          else if (e.code === "Escape" || e.code === "KeyP") UI.pause();
        });
      }

      this.swipe = null;
      this.input.on("pointerdown", (p) => {
        if (!this.running) return;
        if (Save.data.settings.controls === "tap") {
          this.shiftLane(p.x < this.W / 2 ? -1 : 1);
        } else {
          this.swipe = { x: p.x, y: p.y, at: this.time.now, moved: false };
        }
      });
      this.input.on("pointermove", (p) => {
        if (!this.running || !this.swipe || !p.isDown) return;
        const dx = p.x - this.swipe.x;
        // A short flick moves one lane; keep dragging a good way to move another.
        const threshold = this.swipe.moved ? this.W * 0.22 : this.W * 0.06;
        if (Math.abs(dx) > threshold) {
          this.shiftLane(Math.sign(dx));
          this.swipe.x = p.x;
          this.swipe.moved = true;
        }
      });
      this.input.on("pointerup", (p) => {
        if (!this.running || !this.swipe) return;
        if (!this.swipe.moved && this.time.now - this.swipe.at < 300) this.shiftLane(p.x < this.W / 2 ? -1 : 1);
        this.swipe = null;
      });
    }

    shiftLane(dir) {
      if (!this.running) return;
      const next = Phaser.Math.Clamp(this.currentLane + dir, -1, 1);
      if (next === this.currentLane) {
        this.tweens.add({ targets: this.player, angle: dir * 6, duration: 60, yoyo: true });
        return;
      }
      this.prevLane = this.currentLane;
      this.currentLane = next;
      this.laneChangedAt = this.elapsed;
      this.tweens.killTweensOf(this.player);
      this.tweens.add({ targets: this.player, x: this.laneX(next, this.playerY), duration: 110, ease: "Quad.easeOut" });
      this.tweens.add({ targets: this.player, angle: { from: dir * 14, to: 0 }, duration: 240, ease: "Sine.easeOut" });
      this.tweens.add({
        targets: this.player,
        scaleX: { from: this.playerBaseScale * 0.88, to: this.playerBaseScale },
        scaleY: { from: this.playerBaseScale * 1.1, to: this.playerBaseScale },
        duration: 200,
        ease: "Back.easeOut",
      });
      Sfx.play("lane");
      Native.haptic("selection");
      if (this.tutorial && this.tutorial.step === 0) this.tutorial.moved = true;
    }

    /* ---------------- pooled sprites ---------------- */
    acquire(texture) {
      const img = this.pool.pop() || this.add.image(0, 0, texture);
      img.setTexture(texture).setVisible(true).setAlpha(1).setAngle(0).setOrigin(0.5, 0.92)
        .setBlendMode(Phaser.BlendModes.NORMAL).setTint(this.tint).setScale(1);
      return img;
    }

    release(img) {
      if (!img) return;
      this.tweens.killTweensOf(img);
      img.setVisible(false);
      this.pool.push(img);
    }

    /* ---------------- day / sunset / night ---------------- */
    updateTimeOfDay() {
      if (this.mode !== "play" || this.tutorial) return;
      const fixed = this.level ? ["day", "sunset", "night"].indexOf(this.level.time) : -1;
      const phase = fixed >= 0 ? fixed : (this.elapsed / PHASE_SECONDS) % 3;
      const seg = Math.floor(phase);
      const f = phase - seg;
      const blend = Phaser.Math.Clamp((f - 0.82) / 0.18, 0, 1);
      const weights = [0, 0, 0];
      weights[seg] = 1 - blend;
      weights[(seg + 1) % 3] += blend;
      // Only the current sky is drawn, plus the next one while it fades in.
      const next = (seg + 1) % 3;
      this.backdrops.forEach((b, i) => {
        if (i === seg) b.setVisible(true).setAlpha(1).setDepth(0);
        else if (i === next && blend > 0) b.setVisible(true).setAlpha(blend).setDepth(0.1);
        else b.setVisible(false);
      });
      const names = ["day", "sunset", "night"];
      const pal = (i) => Art.PALETTES[names[i]];
      this.tint = lerpColor(pal(seg).tint, pal((seg + 1) % 3).tint, blend);
      this.dashColor = lerpColor(pal(seg).dash, pal((seg + 1) % 3).dash, blend);
      // Hazards and pickups only take part of the sky tint so they stay easy to see at night.
      this.objTint = lerpColor(0xffffff, this.tint, 0.4);
      const nightness = weights[2];
      this.nightness = nightness;
      this.clouds.forEach((c) => c.setAlpha(0.95 * (1 - nightness * 0.75)).setTint(this.tint));
      this.player.setTint(lerpColor(0xffffff, this.tint, 0.6));
    }

    /* ---------------- world scrolling (dashes, decor, clouds) ---------------- */
    scrollWorld(dt) {
      const step = this.speed * dt;
      this.dashAcc += step;
      while (this.dashAcc > 0.09) {
        this.dashAcc -= 0.09;
        this.dashes.push(0);
      }
      for (let i = this.dashes.length - 1; i >= 0; i -= 1) {
        this.dashes[i] = this.advanceT(this.dashes[i], dt);
        if (this.dashes[i] > T_END) this.dashes.splice(i, 1);
      }

      this.decorAcc += step;
      if (this.decorAcc > 0.16) {
        this.decorAcc = 0;
        const side = Math.random() < 0.5 ? -1 : 1;
        const tex = Phaser.Utils.Array.GetRandom(["rock", "shrub", "shrub", "barrel", "cactus", "rock", "flowers", "flowers", "skull", "cactus"]);
        const base = tex === "cactus" ? 0.5 + Math.random() * 0.35 : tex === "flowers" ? 0.7 : 0.8;
        this.addDecor(tex, side, 1.22 + Math.random() * 1.3, base);
      }
      this.poleAcc += step;
      if (this.poleAcc > 0.7) {
        this.poleAcc = 0;
        this.addDecor("pole", 1, 1.22, 0.75);
        if (Math.random() < 0.25) this.addDecor("sign", -1, 1.2, 0.6);
      }
      this.billAcc = (this.billAcc || 0) + step;
      if (this.billAcc > 2.4) {
        this.billAcc = 0;
        this.billIdx = ((this.billIdx === undefined ? Math.floor(Math.random() * Art.BILLBOARD_COUNT) : this.billIdx) + 1) % Art.BILLBOARD_COUNT;
        this.addDecor(`bill-${this.billIdx}`, Math.random() < 0.5 ? -1 : 1, 1.5, 0.95);
      }

      for (let i = this.decor.length - 1; i >= 0; i -= 1) {
        const d = this.decor[i];
        d.t = this.advanceT(d.t, dt);
        const y = this.yAt(d.t);
        if (y > this.H + 260 * this.U) {
          this.release(d.img);
          this.decor.splice(i, 1);
          continue;
        }
        const x = this.W / 2 + d.side * this.halfWidthAt(y) * d.spread;
        d.img.setPosition(x, y).setScale(this.sizeAt(y) * d.base).setDepth(this.depthFor(y) - 0.2).setTint(this.tint);
        d.img.setAlpha(Phaser.Math.Clamp(d.t * 10, 0, 1));
      }

      this.clouds.forEach((c, i) => {
        c.x -= dt * (5 + i * 2.5) * this.U;
        if (c.x < -c.displayWidth) c.x = this.W + c.displayWidth;
      });
    }

    addDecor(tex, side, spread, base) {
      const img = this.acquire(tex);
      img.setOrigin(0.5, 0.95);
      this.decor.push({ img, t: 0, side, spread, base });
    }

    drawDashes() {
      const g = this.dashGfx;
      g.clear();
      const dashColor = this.dashColor || Art.PALETTES.day.dash;
      this.dashes.forEach((t, idx) => {
        const y = this.yAt(t);
        if (y > this.H) return;
        const len = (6 + 40 * t) * this.U * 0.5;
        const w = (1 + 5 * t) * this.U;
        g.fillStyle(dashColor, 0.95);
        [-1 / 3, 1 / 3].forEach((f) => {
          const x = this.W / 2 + f * this.halfWidthAt(y) * 2;
          const x2 = this.W / 2 + f * this.halfWidthAt(y + len) * 2;
          g.fillPoints([
            { x: x - w / 2, y }, { x: x + w / 2, y },
            { x: x2 + w / 2, y: y + len }, { x: x2 - w / 2, y: y + len },
          ], true);
        });
        // rumble strips along both edges
        const ry = y + len * 0.5;
        const rlen = len * 1.4;
        g.fillStyle(idx % 2 ? 0xe63946 : 0xffffff, 0.9);
        [-1, 1].forEach((s) => {
          const a = this.halfWidthAt(ry) * 1.0;
          const b = this.halfWidthAt(ry + rlen) * 1.0;
          const ww = w * 1.6;
          g.fillPoints([
            { x: this.W / 2 + s * a, y: ry }, { x: this.W / 2 + s * (a + ww), y: ry },
            { x: this.W / 2 + s * (b + ww), y: ry + rlen }, { x: this.W / 2 + s * b, y: ry + rlen },
          ], true);
        });
      });
    }

    /* ---------------- difficulty & spawning ---------------- */
    difficulty() {
      const e = this.elapsed;
      if (this.level) {
        const [a, b] = this.level.d;
        return a + (b - a) * Math.min(1, e / this.level.len);
      }
      if (e < 30) return (e / 30) * 0.2;
      if (e < 180) return 0.2 + ((e - 30) / 150) * 0.8;
      // After 3 minutes keep creeping up, slowly, so great runs still end.
      return Math.min(1.4, 1 + (e - 180) / 600);
    }

    /** Hazard weights right now: fixed per level, growing over time in endless. */
    mixNow() {
      if (this.level) return this.level.mix;
      const e = this.elapsed;
      const m = { cat: 1 };
      if (e >= 15) m.cactus = 0.45;
      if (e >= 40) m.mega = 0.16;
      if (e >= 45) m.tumbleweed = 0.3;
      if (e >= 60) m.cucumber = 0.35;
      if (e >= 90) m.vacuum = 0.3;
      return m;
    }

    pickWeighted(weights, kinds) {
      const list = kinds.filter((k) => weights[k]);
      if (!list.length) return null;
      let r = Math.random() * list.reduce((n, k) => n + weights[k], 0);
      for (const k of list) {
        r -= weights[k];
        if (r <= 0) return k;
      }
      return list[list.length - 1];
    }

    spawnRow() {
      const d = this.difficulty();
      const e = this.elapsed;
      const lv = this.level;
      const mix = this.mixNow();
      const total = Object.values(mix).reduce((a, b) => a + b, 0);

      const trailChance = lv ? lv.trails || 0.12 : e > 6 ? 0.13 : 0;
      if (Math.random() < trailChance) {
        this.spawnFishTrail(Phaser.Utils.Array.GetRandom(this.lastFree));
        this.nextRowGap = 0.55 + 0.25 * (1 - Math.min(d, 1));
        return;
      }

      const laserChance = lv ? lv.lasers || 0 : e > 50 ? 0.06 : 0;
      if (Math.random() < laserChance) {
        this.addObstacle("laser", 0);
        this.lastFree = LANES.slice();
        this.nextRowGap = 0.55;
        return;
      }

      // Mega Chonk: one big cat across two lanes.
      if (mix.mega && Math.random() < (mix.mega / total) * (lv ? 0.9 : 0.75)) {
        const anchor = Phaser.Utils.Array.GetRandom(this.lastFree);
        const options = [-1, 0].filter((a) => {
          const free = a === -1 ? 1 : -1;
          return Math.abs(free - anchor) <= 1;
        });
        const a = Phaser.Utils.Array.GetRandom(options.length ? options : [-1, 0]);
        this.addObstacle("mega", a, { lanes: [a, a + 1] });
        const free = a === -1 ? 1 : -1;
        this.lastFree = [free];
        if (Math.random() < 0.6) this.addObstacle("fish", free);
        this.nextRowGap = Math.max(0.5, 0.9 - 0.3 * d);
        return;
      }

      const twoChance = lv ? 0.08 + 0.45 * Math.min(d, 1) : e >= 30 ? 0.12 + 0.43 * Math.min(d, 1) : 0;
      const twoBlocks = Math.random() < twoChance;
      let blocked;
      if (twoBlocks) {
        const anchor = Phaser.Utils.Array.GetRandom(this.lastFree);
        const options = LANES.filter((l) => Math.abs(l - anchor) <= 1);
        const free = Phaser.Utils.Array.GetRandom(options);
        blocked = LANES.filter((l) => l !== free);
      } else {
        blocked = [Phaser.Utils.Array.GetRandom(LANES)];
      }

      const moverWeight = (mix.tumbleweed || 0) + (mix.vacuum || 0);
      const useMover = !twoBlocks && moverWeight > 0 && Math.random() < Math.min(0.6, (moverWeight / total) * 1.4);
      if (useMover) {
        const to = blocked[0];
        const fromOptions = LANES.filter((l) => Math.abs(l - to) === 1);
        this.addObstacle(this.pickWeighted(mix, MOVERS), to, { from: Phaser.Utils.Array.GetRandom(fromOptions) });
      } else {
        blocked.forEach((lane) => this.addObstacle(this.pickWeighted(mix, ["cat", "cactus", "cucumber"]) || "cat", lane));
      }

      const free = LANES.filter((l) => !blocked.includes(l));
      this.lastFree = free;

      if (this.elapsed >= this.nextPowerupAt && free.length > 0) {
        const every = lv && lv.powerEvery ? lv.powerEvery : 20 + Math.random() * 12;
        this.nextPowerupAt = this.elapsed + every;
        const kinds = lv && lv.power ? lv.power : this.elapsed > 25 ? ["box", "catnip", "zoomies"] : ["box", "catnip"];
        this.addObstacle(Phaser.Utils.Array.GetRandom(kinds), Phaser.Utils.Array.GetRandom(free));
      } else if (Math.random() < 0.45 && free.length > 0) {
        this.addObstacle("fish", Phaser.Utils.Array.GetRandom(free));
      }

      let gap = Math.max(0.45, 0.85 - 0.3 * d) + (twoBlocks ? 0.08 : 0);
      if (lv && lv.boss) gap *= 0.9;
      if (Save.data.settings.chill) gap *= 1.15;
      this.nextRowGap = gap;
    }

    spawnFishTrail(lane, count) {
      const n = count || Phaser.Math.Between(4, 6);
      for (let i = 0; i < n; i += 1) this.addObstacle("fish", lane, { t: -i * 0.06, trail: true });
      this.lastFree = [lane];
    }

    addObstacle(kind, lane, opts = {}) {
      let texture = kind;
      if (kind === "cat") texture = Phaser.Utils.Array.GetRandom(Art.OBSTACLE_CATS).key;
      if (kind === "mega") texture = Math.random() < 0.5 ? "cat-mega" : "cat-mega-gray";
      if (kind === "vacuum") texture = Math.random() < 0.5 ? "vacuum" : "vacuum-2";
      const img = this.acquire(texture);
      const o = {
        kind,
        lane,
        lanes: opts.lanes || [lane],
        t: opts.t !== undefined ? opts.t : 0,
        img,
        from: opts.from !== undefined ? opts.from : lane,
        trail: !!opts.trail,
        phase: Math.random() * Math.PI * 2,
        done: false,
        tutorial: !!opts.tutorial,
        glow: null,
        zzz: null,
        marker: null,
      };
      if (PICKUPS.includes(kind)) {
        const glowTex = kind === "catnip" ? "glow-green" : kind === "zoomies" ? "glow-blue" : kind === "laser" ? "laser" : "glow-gold";
        o.glow = this.acquire(glowTex).setBlendMode(Phaser.BlendModes.ADD).setOrigin(0.5).clearTint();
      }
      if (kind === "laser") img.setBlendMode(Phaser.BlendModes.ADD);
      if (HAZARDS.includes(kind) && Save.data.settings.markers) {
        o.marker = this.acquire("warn").setOrigin(0.5).clearTint();
        o.marker.setVisible(false);
      }
      if ((kind === "cat" || kind === "mega") && Math.random() < 0.7) {
        o.zzz = this.acquire("zzz").setOrigin(0.5).clearTint();
      }
      img.setVisible(o.t >= 0);
      if (o.glow) o.glow.setVisible(false);
      if (o.zzz) o.zzz.setVisible(false);
      this.obstacles.push(o);
      return o;
    }

    releaseObstacle(o) {
      this.release(o.img);
      this.releaseExtras(o);
    }

    releaseExtras(o) {
      if (o.glow) this.release(o.glow);
      if (o.zzz) this.release(o.zzz);
      if (o.marker) this.release(o.marker);
      o.glow = null;
      o.zzz = null;
      o.marker = null;
    }

    baseSize(kind) {
      switch (kind) {
        case "cat": return 1.0;
        case "mega": return 1.9;
        case "cactus": return 0.62;
        case "tumbleweed": return 0.66;
        case "fish": return 0.52;
        case "cucumber": return 0.82;
        case "vacuum": return 0.95;
        case "laser": return 0.5;
        case "finish": return 3.4;
        default: return 0.6;
      }
    }

    /* ---------------- main loop ---------------- */
    update(_time, deltaMs) {
      const dt = Math.min(deltaMs, 50) / 1000;

      if (this.running) {
        this.elapsed += dt;
        if (!this.tutorial) {
          const d = this.difficulty();
          const zoom = this.elapsed < this.zoomUntil ? 1.45 : 1;
          this.speed = (0.55 + 0.7 * d) * zoom;
          Sfx.setTempo(1 + 0.25 * Math.min(d, 1));
          this.score += this.speed * dt * 90;
          if (Save.data.settings.chill) this.speed *= 0.82;
          if (this.level && !this.finishSpawned && this.elapsed >= this.level.len) {
            this.finishSpawned = true;
            this.addObstacle("finish", 0, { lanes: LANES.slice() });
            this.banner("Nap spot ahead!", "#2b9348");
            UI.announce("Nap spot ahead");
          }
          this.rowAcc += this.speed * dt;
          // Stop new rows a little before the finish so the last stretch is clear.
          const nearEnd = this.level && this.elapsed >= this.level.len - 1.6;
          if (this.rowAcc >= this.nextRowGap && !nearEnd) {
            this.rowAcc = 0;
            this.spawnRow();
          }
          if (this.elapsed >= this.nextThoughtAt) {
            this.nextThoughtAt = this.elapsed + 22 + Math.random() * 14;
            this.think(Phaser.Utils.Array.GetRandom(THOUGHTS));
          }
        } else {
          this.updateTutorial(dt);
        }
        if (this.zoomUntil && this.elapsed >= this.zoomUntil) this.endZoomies();
      }

      this.updateTimeOfDay();
      this.scrollWorld(dt);
      this.drawDashes();
      this.updateObstacles(dt);
      this.updatePlayer();
      this.speedLines.emitting = !this.reduced() && this.running && (this.elapsed < this.zoomUntil || this.speed > 1.15);
      if (this.mode === "play") this.updateHud();
    }

    updatePlayer() {
      const now = this.time.now;
      if (!this.crashed) {
        const bob = Math.sin(now / 90) * 1.4 * this.U;
        this.player.y = this.playerY + bob;
      }
      this.dust.setPosition(this.player.x, this.playerY);
      const night = this.mode === "play" ? this.nightness || 0 : 0;
      this.beam.setVisible(night > 0.05);
      if (night > 0.05) {
        const len = (this.playerY - this.horizonY) * 0.62;
        this.beam.setPosition(this.player.x, this.playerY - this.pw * 0.12).setDisplaySize(this.pw * 2.6, len).setAlpha(night * 0.9);
      }
      this.dust.emitting = !this.crashed && (this.mode === "menu" || this.running);

      const zooming = this.running && this.elapsed < this.zoomUntil;
      this.playerGlow.setVisible(zooming);
      if (zooming) {
        const r = this.pw * 1.2;
        this.playerGlow.setPosition(this.player.x, this.playerY - r * 0.45).setDisplaySize(r * 2.2, r * 2.2)
          .setAlpha(0.6 + Math.sin(now / 60) * 0.2);
      }

      const g = this.auraGfx;
      g.clear();
      const r = this.pw * 0.58;
      const cy = this.playerY - r * 0.9;
      if (this.running && this.elapsed < this.shieldUntil) {
        const left = this.shieldUntil - this.elapsed;
        const blink = left < 2 && Math.floor(left * 8) % 2 === 0;
        if (!blink) {
          g.fillStyle(0xffd8a8, 0.22).fillCircle(this.player.x, cy, r);
          g.lineStyle(4 * this.U, 0xf4a261, 0.95).strokeCircle(this.player.x, cy, r);
          g.lineStyle(2 * this.U, 0xffffff, 0.8).beginPath()
            .arc(this.player.x, cy, r * 0.82, Math.PI * 1.1, Math.PI * 1.45).strokePath();
        }
      }
      if (this.running && this.elapsed < this.magnetUntil) {
        const pulse = 1 + Math.sin(now / 120) * 0.06;
        g.lineStyle(3 * this.U, 0x70e000, 0.75).strokeCircle(this.player.x, cy, r * 1.18 * pulse);
        g.lineStyle(2 * this.U, 0xb7f399, 0.5).strokeCircle(this.player.x, cy, r * 1.32 * pulse);
      }
      if (this.running && this.elapsed < this.invulnerableUntil && !zooming) {
        this.player.setAlpha(Math.floor(now / 80) % 2 ? 0.45 : 1);
      } else if (!this.crashed) {
        this.player.setAlpha(1);
      }
    }

    updateObstacles(dt) {
      const magnet = this.running && this.elapsed < this.magnetUntil;
      const now = this.time.now;
      for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
        const o = this.obstacles[i];
        if (o.done) {
          this.obstacles.splice(i, 1);
          continue;
        }
        const prevT = o.t;
        o.t = o.t < 0 ? o.t + this.speed * dt * 0.3 : this.advanceT(o.t, dt);
        if (o.t < 0) continue;
        o.img.setVisible(true);

        const y = this.yAt(o.t);
        let laneF = o.lanes.length === 2 ? (o.lanes[0] + o.lanes[1]) / 2 : o.lane;
        if (MOVERS.includes(o.kind)) {
          const p = Phaser.Math.Clamp((o.t - 0.15) / 0.55, 0, 1);
          laneF = Phaser.Math.Linear(o.from, o.lane, Phaser.Math.Easing.Sine.InOut(p));
        }
        if (o.kind === "laser") {
          // The dot darts between lanes and settles on one just before it arrives.
          const wob = Math.sin(o.t * 11 + o.phase);
          laneF = o.t < 0.8 ? wob : Math.round(Math.sin(0.8 * 11 + o.phase));
          o.lanes = [Math.round(laneF)];
        }
        if (o.kind === "finish") laneF = 0;
        if (o.kind === "fish" && magnet && o.t > 0.45) {
          o.lane = this.currentLane;
          o.lanes = [o.lane];
          if (o.magnetX === undefined) o.magnetX = o.img.x;
        }
        let x = this.W / 2 + laneF * this.halfWidthAt(y) * (2 / 3);
        if (o.magnetX !== undefined) {
          o.magnetX = Phaser.Math.Linear(o.magnetX, this.player.x, 0.25);
          x = o.magnetX;
        }

        const size = this.sizeAt(y);
        const targetW = o.kind === "finish"
          ? this.halfWidthAt(y) * 2.3
          : this.halfWidthAt(this.playerY) * (2 / 3) * this.baseSize(o.kind) * size;
        const s = targetW / o.img.frame.width;
        let sy = s;
        let bobY = 0;
        if (o.kind === "cat" || o.kind === "mega") sy = s * (1 + Math.sin(now / 420 + o.phase) * 0.035);
        if (o.kind === "fish" || o.kind === "box" || o.kind === "catnip" || o.kind === "zoomies" || o.kind === "laser") {
          o.img.setAngle(Math.sin(now / 200 + o.phase) * 8);
          bobY = -Math.abs(Math.sin(now / 260 + o.phase)) * 10 * this.U * size;
        }
        if (o.kind === "tumbleweed") o.img.setAngle(o.img.angle + dt * 360 * this.speed);
        const fade = Phaser.Math.Clamp(o.t * 12, 0, 1);
        if (o.kind === "vacuum") o.img.setAngle(Math.sin(now / 90 + o.phase) * 2);
        o.img.setPosition(x, y + bobY).setScale(s, sy).setDepth(this.depthFor(y)).setAlpha(fade);
        if (o.kind === "laser") o.img.clearTint();
        else o.img.setTint(this.objTint);
        if (o.marker) {
          const mw = targetW * (o.kind === "mega" ? 1.0 : 1.25);
          o.marker.setVisible(true).setPosition(x, y - mw * 0.02).setDisplaySize(mw, mw / 3)
            .setDepth(this.depthFor(y) - 0.3).setAlpha(fade * 0.95);
        }

        if (o.glow) {
          const gs = targetW * 2.1;
          o.glow.setVisible(true).setPosition(x, y + bobY - o.img.displayHeight * 0.45).setDisplaySize(gs, gs)
            .setDepth(this.depthFor(y) - 0.1).setAlpha(fade * (0.55 + Math.sin(now / 180 + o.phase) * 0.2));
        }
        if (o.zzz) {
          const cycle = ((now / 1400 + o.phase) % 1);
          const zs = size * this.U * 0.9 * (0.6 + cycle * 0.6);
          o.zzz.setVisible(o.t > 0.12 && o.t < 0.95)
            .setPosition(x + (14 + cycle * 18) * this.U * size, y - o.img.displayHeight * (0.85 + cycle * 0.5))
            .setScale(zs).setAlpha(fade * (1 - cycle) * 0.95).setDepth(this.depthFor(y) + 0.1);
        }

        if (this.running && prevT < 0.97 && o.t >= 0.97) this.resolveContact(o);
        if (o.done) continue;

        if (o.t > T_END) {
          this.releaseObstacle(o);
          this.obstacles.splice(i, 1);
        }
      }
    }

    resolveContact(o) {
      const inLane = o.lanes.includes(this.currentLane);
      if (o.kind === "fish") {
        if (inLane) this.collectFish(o);
        else if (o.trail) this.breakCombo();
        return;
      }
      if (o.kind === "box" || o.kind === "catnip" || o.kind === "zoomies") {
        if (inLane) this.collectPowerup(o);
        return;
      }
      if (o.kind === "laser") {
        if (inLane) this.collectLaser(o);
        return;
      }
      if (o.kind === "finish") {
        this.finishLevel(o);
        return;
      }
      if (inLane) {
        if (this.tutorial) {
          this.tutorialBonk(o);
        } else if (this.elapsed < this.zoomUntil) {
          this.smash(o);
        } else if (this.elapsed < this.invulnerableUntil) {
          this.knockAway(o);
        } else if (this.elapsed < this.shieldUntil) {
          this.shieldUntil = 0;
          this.shieldSaves += 1;
          this.knockAway(o);
          Sfx.play("shieldPop");
          Native.haptic("medium");
          this.floatText(this.player.x, this.headY - 30 * this.U, "Saved by the box!", "#8a4b12");
          if (!this.reduced()) this.cameras.main.shake(120, 0.006);
        } else if (this.paws > 1) {
          this.losePaw(o);
        } else {
          this.paws = 0;
          this.crash(o);
        }
        return;
      }
      if (o.kind === "mega") this.megaDodges += 1;
      if (o.kind === "cucumber" && Math.abs(o.lane - this.currentLane) === 1 && Math.random() < 0.6) this.nope();
      if (o.lanes.includes(this.prevLane) && this.elapsed - this.laneChangedAt < 0.35 && !this.tutorial) {
        this.nearMiss(o);
      } else if ((o.kind === "cat" || o.kind === "mega") && Math.random() < 0.3) {
        this.catReact(o);
      }
      if (this.tutorial && this.tutorial.step === 1 && o.tutorial) this.tutorial.dodged = true;
    }

    /** A dodged cat wakes up for a second: "!" and a little hop. */
    catReact(o) {
      if (o.zzz) {
        this.release(o.zzz);
        o.zzz = null;
      }
      const ex = this.acquire("exclaim").setOrigin(0.5).clearTint();
      const s = this.sizeAt(o.img.y) * this.U * 1.3;
      ex.setPosition(o.img.x, o.img.y - o.img.displayHeight * 1.05).setScale(0).setDepth(this.depthFor(o.img.y) + 0.2);
      this.tweens.add({ targets: ex, scale: s, duration: 140, ease: "Back.easeOut" });
      this.tweens.add({ targets: ex, alpha: 0, delay: 380, duration: 200, onComplete: () => this.release(ex) });
      const baseY = o.img.y;
      if (!this.reduced()) this.tweens.add({ targets: o.img, y: baseY - 16 * this.U, duration: 110, yoyo: true, ease: "Quad.easeOut" });
    }

    knockAway(o) {
      o.done = true;
      this.releaseExtras(o);
      const dir = o.img.x < this.W / 2 ? -1 : 1;
      const img = o.img;
      this.puffs.explode(this.reduced() ? 4 : 12, img.x, img.y - img.displayHeight / 2);
      this.tweens.add({
        targets: img,
        x: img.x + dir * 180 * this.U,
        y: img.y - 240 * this.U,
        angle: dir * 380,
        alpha: 0,
        duration: 620,
        ease: "Quad.easeOut",
        onComplete: () => this.release(img),
      });
    }

    smash(o) {
      this.smashCount += 1;
      this.bestSmash = Math.max(this.bestSmash, this.smashCount);
      const gain = 100 * this.multiplier;
      this.score += gain;
      this.knockAway(o);
      Sfx.play("shieldPop");
      Native.haptic("medium");
      this.floatText(this.player.x, this.headY - 30 * this.U, `SMASH! +${gain}`, "#1971c2");
      if (!this.reduced()) this.cameras.main.shake(90, 0.005);
    }

    collectFish(o) {
      o.done = true;
      this.releaseObstacle(o);
      this.fish += 1;
      this.combo += 1;
      const prevMult = this.multiplier;
      this.multiplier = Math.min(5, 1 + Math.floor(this.combo / 5));
      this.maxMultiplier = Math.max(this.maxMultiplier, this.multiplier);
      const gain = 25 * this.multiplier;
      this.score += gain;
      this.sparkles.explode(this.reduced() ? 4 : 12, this.player.x, this.headY + 20 * this.U);
      this.floatText(this.player.x, this.headY - 20 * this.U, `+${gain}`, "#e8590c");
      Sfx.play("fish", this.combo);
      Native.haptic("light");
      this.popHud(this.fishText);
      if (this.multiplier > prevMult) {
        Sfx.play("multiplier");
        this.popHud(this.multText);
        this.banner(`x${this.multiplier} MULTIPLIER!`, "#2b9348");
      }
    }

    breakCombo() {
      if (this.combo >= 3) this.floatText(this.player.x, this.headY - 10 * this.U, "Combo lost", "#868e96", 0.8);
      this.combo = 0;
      this.multiplier = 1;
    }

    nearMiss(o) {
      this.nearMisses += 1;
      const gain = 50 * this.multiplier;
      this.score += gain;
      this.floatText(this.player.x, this.headY - 40 * this.U, `Close! +${gain}`, "#1d6fa5");
      Sfx.play("nearMiss");
      Native.haptic("light");
      if (o.kind === "cat" || o.kind === "mega") this.catReact(o);
    }

    collectPowerup(o) {
      o.done = true;
      this.releaseObstacle(o);
      this.powerups += 1;
      Sfx.play("powerup");
      Native.haptic("success");
      this.puffs.explode(this.reduced() ? 4 : 14, this.player.x, this.playerY - 50 * this.U);
      if (o.kind === "box") {
        this.shieldUntil = this.elapsed + 12;
        this.banner("BOX SHIELD!", "#c2410c");
      } else if (o.kind === "catnip") {
        this.magnetUntil = this.elapsed + 8;
        this.banner("CATNIP MAGNET!", "#2b9348");
      } else {
        this.zoomUntil = this.elapsed + 5;
        this.smashCount = 0;
        this.banner("ZOOMIES!", "#1971c2");
      }
      if (!this.reduced()) this.cameras.main.flash(140, 255, 255, 255, false);
    }

    losePaw(o) {
      this.paws -= 1;
      this.pawsLost += 1;
      this.invulnerableUntil = this.elapsed + 1.6;
      this.breakCombo();
      this.knockAway(o);
      Sfx.play("crash");
      Native.haptic("error");
      if (!this.reduced()) {
        this.cameras.main.shake(180, 0.01);
        this.cameras.main.flash(120, 255, 140, 140, false);
      }
      this.floatText(this.player.x, this.headY - 20 * this.U, this.paws === 1 ? "Last paw!" : "Ouch! -1 paw", "#c92a2a");
      UI.announce(this.paws === 1 ? "Last paw left" : `${this.paws} paws left`);
    }

    collectLaser(o) {
      o.done = true;
      this.releaseObstacle(o);
      this.lasers += 1;
      const gain = 150 * this.multiplier;
      this.score += gain;
      this.sparkles.explode(this.reduced() ? 6 : 18, this.player.x, this.headY);
      this.floatText(this.player.x, this.headY - 30 * this.U, `${Phaser.Utils.Array.GetRandom(LASER_LINES)} +${gain}`, "#d6336c");
      Sfx.play("multiplier");
      Native.haptic("success");
    }

    /** The cat sees a cucumber in the next lane and is NOT okay. */
    nope() {
      this.floatText(this.player.x, this.headY - 20 * this.U, "NOPE.", "#2f9e44", 0.9);
      if (!this.reduced() && !this.crashed) {
        this.tweens.add({ targets: this.player, y: this.playerY - 26 * this.U, duration: 120, yoyo: true, ease: "Quad.easeOut" });
      }
    }

    think(msg) {
      if (this.reduced() && !msg) return;
      const U = this.U;
      const c = this.thought;
      this.tweens.killTweensOf(c);
      c.list[1].setText(msg);
      const w = c.list[1].width + 28 * U;
      const h = c.list[1].height + 16 * U;
      const g = c.list[0];
      g.clear();
      g.fillStyle(0xffffff, 0.96).fillRoundedRect(-w / 2, -h / 2, w, h, 16 * U);
      g.lineStyle(3 * U, 0x3a2216, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 16 * U);
      // Up in the sky, under the HUD, so it never hides the road.
      c.setPosition(this.W / 2, this.hudTop + (this.level ? 136 : 122) * U).setAlpha(0).setVisible(true);
      this.tweens.add({ targets: c, alpha: 1, duration: 200 });
      this.tweens.add({ targets: c, alpha: 0, delay: 2400, duration: 300, onComplete: () => c.setVisible(false) });
    }

    finishLevel(o) {
      if (this.completed) return;
      this.completed = true;
      this.running = false;
      UI.setPauseVisible(false);
      Sfx.stopMusic();
      Sfx.play("newBest");
      Native.haptic("success");
      this.sparkles.explode(this.reduced() ? 10 : 40, this.W / 2, this.headY);
      this.banner("NAP TIME!", "#2b9348");
      this.tweens.killTweensOf(this.player);
      if (!this.reduced()) {
        this.tweens.add({ targets: this.player, y: this.playerY - 50 * this.U, angle: 360, duration: 520, ease: "Quad.easeOut", yoyo: false });
        this.tweens.add({ targets: this.player, y: this.playerY, delay: 520, duration: 240, ease: "Bounce.easeOut" });
      }
      this.time.delayedCall(700, () => { this.speed = 0; });
      this.time.delayedCall(1300, () => this.endRun(""));
    }

    endZoomies() {
      this.zoomUntil = 0;
      this.invulnerableUntil = this.elapsed + 1;
    }

    crash(o) {
      this.running = false;
      this.crashed = true;
      this.crashKind = o.kind;
      UI.setPauseVisible(false);
      Sfx.play("crash");
      Sfx.stopMusic();
      Native.haptic("error");
      this.puffs.explode(this.reduced() ? 6 : 20, this.player.x, this.playerY - 40 * this.U);
      if (!this.reduced()) {
        this.cameras.main.shake(260, 0.014);
        this.cameras.main.flash(160, 255, 120, 120, false);
      }
      this.catReact(o);
      this.tweens.killTweensOf(this.player);
      this.tweens.add({
        targets: this.player,
        angle: this.reduced() ? 20 : 540,
        y: this.playerY - 70 * this.U,
        duration: 380,
        ease: "Quad.easeOut",
        yoyo: true,
      });
      this.speed = 0;
      this.time.delayedCall(850, () => this.finishRun());
    }

    runSummary() {
      return {
        score: Math.floor(this.score),
        fish: this.fish,
        nearMisses: this.nearMisses,
        maxMultiplier: this.maxMultiplier,
        seconds: this.elapsed,
        shieldSaves: this.shieldSaves,
        powerups: this.powerups,
        megaDodges: this.megaDodges,
        bestSmash: this.bestSmash,
        lasers: this.lasers,
      };
    }

    finishRun() {
      this.hud.setVisible(false);
      if (this.thought) this.thought.setVisible(false);
      if (this.level) {
        this.endRun(Phaser.Utils.Array.GetRandom(CRASH_LINES[this.crashKind] || CRASH_LINES.cat));
        return;
      }
      UI.showContinueOffer({
        score: Math.floor(this.score),
        reason: Phaser.Utils.Array.GetRandom(CRASH_LINES[this.crashKind] || CRASH_LINES.cat),
        continues: this.continues,
      });
    }

    /** Called by the UI when the player declines (or cannot) continue. */
    endRun(reason) {
      const run = this.runSummary();
      this.hud.setVisible(false);
      if (this.level) {
        const res = Progress.recordLevel(this.levelN, { ...run, level: this.levelN, completed: this.completed, pawsLost: this.pawsLost });
        UI.showLevelResult({ ...run, ...res, reason, level: this.level, completed: this.completed });
        return;
      }
      const result = Progress.recordRun(run);
      if (result.newBest) Sfx.play("newBest");
      else if (result.newSkins.length) Sfx.play("unlock");
      UI.showGameOver({ ...run, ...result, reason });
      AdService.maybeShowInterstitial("gameover");
    }

    /** Continue the same run after paying fish (or, later, a rewarded ad). */
    revive() {
      this.continues += 1;
      this.crashed = false;
      this.running = true;
      this.paws = 1;
      this.hud.setVisible(true);
      this.invulnerableUntil = this.elapsed + 2.5;
      this.tweens.killTweensOf(this.player);
      this.player.setAngle(0).setY(this.playerY).setScale(this.playerBaseScale).setAlpha(1);
      this.obstacles.forEach((o) => {
        if (!o.done && o.t > 0.3 && HAZARDS.includes(o.kind)) this.knockAway(o);
      });
      UI.setPauseVisible(true);
      Sfx.startMusic();
      this.banner("KEEP ROLLING!", "#c2410c");
    }

    /* ---------------- tutorial ---------------- */
    beginTutorial() {
      this.tutorial = { step: 0, timer: 0, moved: false, dodged: false };
      this.speed = 0.5;
      this.tutGfx = this.add.graphics().setDepth(9600);
      const swipe = Save.data.settings.controls === "swipe";
      this.tutText = this.add.text(this.W / 2, this.hudTop + 96 * this.U, swipe ? "Swipe to move" : "Tap a side to move", this.textStyle(24, "#3b1f0f"))
        .setOrigin(0.5).setDepth(9601);
      this.drawTutorialHands(swipe);
    }

    drawTutorialHands(swipe) {
      const g = this.tutGfx;
      g.clear();
      const U = this.U;
      // Small arrows beside the cat, low on the screen, so the road ahead stays clear.
      const y = this.playerY - 30 * U;
      g.fillStyle(0xffffff, 0.95);
      g.lineStyle(4 * U, 0x3a2216, 1);
      [[this.W * 0.06, this.W * 0.13], [this.W * 0.94, this.W * 0.87]].forEach(([tip, back]) => {
        g.fillTriangle(tip, y, back, y - 20 * U, back, y + 20 * U);
        g.strokeTriangle(tip, y, back, y - 20 * U, back, y + 20 * U);
      });
      this.tutGfx.setAlpha(1);
      this.tweens.add({ targets: [this.tutGfx], alpha: 0.4, duration: 600, yoyo: true, repeat: -1 });
    }

    setTutorialText(msg) {
      this.tutText.setText(msg);
      this.tutText.setScale(0.8);
      this.tweens.add({ targets: this.tutText, scale: 1, duration: 200, ease: "Back.easeOut" });
    }

    updateTutorial(dt) {
      const tut = this.tutorial;
      tut.timer += dt;
      if (tut.step === 0 && (tut.moved || tut.timer > 6)) {
        tut.step = 1;
        tut.timer = 0;
        this.tweens.killTweensOf(this.tutGfx);
        this.tutGfx.clear();
        this.setTutorialText("Dodge the napping cats");
        this.addObstacle("cat", this.currentLane, { tutorial: true });
      } else if (tut.step === 1 && tut.dodged) {
        tut.step = 2;
        tut.timer = 0;
        this.setTutorialText("Grab fish for points");
        this.spawnFishTrail(this.currentLane === 0 ? 1 : 0, 4);
      } else if (tut.step === 2 && tut.timer > 3.6) {
        tut.step = 3;
        tut.timer = 0;
        this.setTutorialText("Bubbles hold power-ups.\nHave fun!");
        this.addObstacle("box", this.currentLane);
      } else if (tut.step === 3 && tut.timer > 2.6) {
        this.endTutorial();
      }
    }

    tutorialBonk(o) {
      this.knockAway(o);
      Sfx.play("shieldPop");
      Native.haptic("warning");
      this.setTutorialText("Oops! Try again");
      this.time.delayedCall(700, () => {
        if (this.tutorial && this.tutorial.step === 1) {
          this.setTutorialText("Dodge the napping cats");
          this.addObstacle("cat", this.currentLane, { tutorial: true });
        }
      });
    }

    endTutorial() {
      this.tutorial = null;
      this.tutText.destroy();
      this.tutGfx.destroy();
      Save.data.tutorialDone = true;
      Save.persist();
      this.elapsed = 0;
      this.score = 0;
      this.fish = 0;
      this.combo = 0;
      this.multiplier = 1;
      this.maxMultiplier = 1;
      this.powerups = 0;
      this.shieldUntil = 0;
      this.rowAcc = 0;
      this.nextRowGap = 0.5;
      this.nextPowerupAt = 14;
    }

    /* ---------------- HUD ---------------- */
    textStyle(size, color, stroke = "#ffffff") {
      return {
        fontFamily: FONT,
        fontSize: `${Math.round(size * this.U)}px`,
        fontStyle: "bold",
        color,
        stroke,
        strokeThickness: Math.max(2, Math.round(size * this.U * 0.2)),
        align: "center",
        shadow: { offsetX: 0, offsetY: Math.round(3 * this.U), color: "rgba(58,34,22,0.35)", blur: 0, fill: true, stroke: true },
      };
    }

    createHud() {
      const U = this.U;
      const top = this.safeTop + 8 * U;
      this.hudTop = top;
      const ink = 0x3a2216;
      const panel = this.add.graphics();
      // Score: centred pill.
      const sw = 142 * U;
      const sh = 44 * U;
      panel.fillStyle(0x3a2216, 0.22).fillRoundedRect(this.W / 2 - sw / 2, top + 4 * U, sw, sh, sh / 2);
      panel.fillStyle(0xfff8f0, 0.96).fillRoundedRect(this.W / 2 - sw / 2, top, sw, sh, sh / 2);
      panel.lineStyle(3 * U, ink, 1).strokeRoundedRect(this.W / 2 - sw / 2, top, sw, sh, sh / 2);
      // Fish: small pill on the left.
      const fw = 84 * U;
      const fh = 36 * U;
      const fy = top + 4 * U;
      panel.fillStyle(0x3a2216, 0.22).fillRoundedRect(10 * U, fy + 3 * U, fw, fh, fh / 2);
      panel.fillStyle(0xfff8f0, 0.96).fillRoundedRect(10 * U, fy, fw, fh, fh / 2);
      panel.lineStyle(2.5 * U, ink, 1).strokeRoundedRect(10 * U, fy, fw, fh, fh / 2);
      this.scoreText = this.add.text(this.W / 2, top + sh / 2 + 1 * U, "0", this.textStyle(28, "#3a2216", "#fff8f0")).setOrigin(0.5);
      this.fishIcon = this.add.image(30 * U, fy + fh / 2, "fish").setOrigin(0.5);
      this.fishIcon.setScale((26 * U) / this.fishIcon.width);
      this.fishText = this.add.text(48 * U, fy + fh / 2 + 1 * U, "0", this.textStyle(20, "#c2410c", "#fff8f0")).setOrigin(0, 0.5);
      // Multiplier + combo pips under the score.
      this.multText = this.add.text(this.W / 2 - 46 * U, top + sh + 13 * U, "x1", this.textStyle(17, "#2b8a3e")).setOrigin(0.5);
      this.pips = this.add.graphics();
      this.pawGfx = this.add.graphics();
      this.progressGfx = this.add.graphics();
      this.progressCat = this.add.image(0, 0, "player").setOrigin(0.5, 0.9);
      this.progressCat.setScale((20 * U) / this.progressCat.width).setVisible(!!this.level);
      this.progressStar = this.add.image(0, 0, "star").setOrigin(0.5);
      this.progressStar.setScale((16 * U) / this.progressStar.width).setVisible(!!this.level);
      this.powerGfx = this.add.graphics();
      this.powerIcons = ["box", "catnip", "zoomies"].map((k) => this.add.image(0, 0, k).setVisible(false));
      // Banners sit in the sky, under the HUD, so they never cover the road.
      const by = top + (this.level ? 104 : 90) * U;
      this.bannerText = this.add.text(this.W / 2, by, "", this.textStyle(30, "#c2410c")).setOrigin(0.5).setAlpha(0);
      this.bannerSub = this.add.text(this.W / 2, by + 30 * U, "", this.textStyle(19, "#3a2216")).setOrigin(0.5).setAlpha(0);
      this.hud = this.add.container(0, 0, [panel, this.scoreText, this.fishIcon, this.fishText, this.multText, this.pips, this.pawGfx,
        this.progressGfx, this.progressCat, this.progressStar, this.powerGfx, ...this.powerIcons, this.bannerText, this.bannerSub])
        .setDepth(10000).setVisible(false);
      const tt = this.add.text(0, 0, "", { ...this.textStyle(16, "#3a2216"), strokeThickness: 0, shadow: {} }).setOrigin(0.5);
      this.thought = this.add.container(0, 0, [this.add.graphics(), tt]).setDepth(9900).setVisible(false);
      this.lastHud = {};
    }

    popHud(target) {
      if (this.reduced()) return;
      const base = target.scaleX;
      this.tweens.add({ targets: target, scale: { from: base * 1.35, to: base }, duration: 260, ease: "Back.easeOut" });
    }

    banner(msg, color, sub = "") {
      const t = this.bannerText;
      const st = this.bannerSub;
      this.tweens.killTweensOf([t, st]);
      t.setText(msg).setColor(color).setAlpha(1).setScale(this.reduced() ? 1 : 0.4);
      st.setText(sub).setAlpha(sub ? 1 : 0);
      if (!this.reduced()) this.tweens.add({ targets: t, scale: 1, duration: 320, ease: "Back.easeOut" });
      const hold = sub ? 1600 : 900;
      this.tweens.add({ targets: [t, st], alpha: 0, delay: hold, duration: 300 });
    }

    drawPaw(g, x, y, r, filled) {
      g.fillStyle(filled ? 0xff6b8b : 0xe9dccd, 1);
      g.lineStyle(2.4 * this.U, 0x3a2216, 1);
      g.fillEllipse(x, y + r * 0.35, r * 1.5, r * 1.15).strokeEllipse(x, y + r * 0.35, r * 1.5, r * 1.15);
      [[-0.75, -0.45], [-0.26, -0.85], [0.26, -0.85], [0.75, -0.45]].forEach(([dx, dy]) => {
        g.fillCircle(x + dx * r, y + dy * r, r * 0.3).strokeCircle(x + dx * r, y + dy * r, r * 0.3);
      });
    }

    updateHud() {
      const U = this.U;
      const top = this.hudTop;
      const score = Math.floor(this.score);
      if (this.lastHud.score !== score) {
        this.scoreText.setText(score.toLocaleString());
        const maxW = 124 * U;
        this.scoreText.setScale(this.scoreText.width > maxW ? maxW / this.scoreText.width : 1);
        this.lastHud.score = score;
        if (!this.passedBest && score > Save.data.best && !this.tutorial && !this.level) {
          this.passedBest = true;
          UI.toast("New best!");
          Sfx.play("newBest");
        }
      }
      if (this.lastHud.fish !== this.fish) {
        this.fishText.setText(String(this.fish));
        this.lastHud.fish = this.fish;
      }
      if (this.lastHud.mult !== this.multiplier || this.lastHud.combo !== this.combo) {
        this.multText.setText(`x${this.multiplier}`);
        this.lastHud.mult = this.multiplier;
        this.lastHud.combo = this.combo;
        const g = this.pips;
        g.clear();
        const filled = this.multiplier >= 5 ? 5 : this.combo % 5;
        const py = top + 57 * U;
        for (let i = 0; i < 5; i += 1) {
          const px = this.W / 2 - 22 * U + i * 15 * U;
          g.fillStyle(0x3a2216, 1).fillCircle(px, py, 5.5 * U);
          g.fillStyle(i < filled ? 0x51cf66 : 0xfff8f0, 1).fillCircle(px, py, 3.8 * U);
        }
      }
      if (this.lastHud.paws !== this.paws) {
        this.lastHud.paws = this.paws;
        const g = this.pawGfx;
        g.clear();
        if (this.maxPaws > 1) {
          for (let i = 0; i < this.maxPaws; i += 1) this.drawPaw(g, 22 * U + i * 22 * U, top + 56 * U, 8 * U, i < this.paws);
        }
      }

      if (this.level) {
        const g = this.progressGfx;
        g.clear();
        const pw = 170 * U;
        const px = this.W / 2 - pw / 2;
        const py = top + 72 * U;
        const p = Phaser.Math.Clamp(this.elapsed / this.level.len, 0, 1);
        g.fillStyle(0x3a2216, 1).fillRoundedRect(px - 2 * U, py - 2 * U, pw + 4 * U, 11 * U, 5 * U);
        g.fillStyle(0xfff8f0, 1).fillRoundedRect(px, py, pw, 7 * U, 3.5 * U);
        if (p > 0.02) g.fillStyle(0xff922b, 1).fillRoundedRect(px, py, pw * p, 7 * U, 3.5 * U);
        this.progressCat.setPosition(px + pw * p, py + 5 * U);
        this.progressStar.setPosition(px + pw + 8 * U, py + 3.5 * U);
      }

      const g = this.powerGfx;
      g.clear();
      let y = top + 84 * U;
      const timers = [[this.shieldUntil, 12, 0xf4a261], [this.magnetUntil, 8, 0x38b000], [this.zoomUntil, 5, 0x1c7ed6]];
      timers.forEach(([until, total, color], i) => {
        const left = until - this.elapsed;
        const icon = this.powerIcons[i];
        if (left <= 0 || !this.running) {
          icon.setVisible(false);
          return;
        }
        const cx = this.W - 28 * U;
        const r = 14 * U;
        icon.setVisible(true).setPosition(cx, y).setDisplaySize(r * 1.7, r * 1.7);
        g.lineStyle(5.5 * U, 0x3a2216, 0.85).strokeCircle(cx, y, r);
        g.lineStyle(3.5 * U, color, 1).beginPath()
          .arc(cx, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Phaser.Math.Clamp(left / total, 0, 1), false).strokePath();
        y += 38 * U;
      });
    }

    floatText(x, y, message, color, scale = 1) {
      let t = this.floaters.find((f) => !f.visible);
      if (!t) {
        t = this.add.text(0, 0, "", this.textStyle(26, color)).setOrigin(0.5).setDepth(9800);
        this.floaters.push(t);
      }
      t.setText(message).setColor(color).setPosition(x, y).setAlpha(1).setScale(scale * 0.6).setVisible(true);
      this.tweens.add({ targets: t, scale, duration: 160, ease: "Back.easeOut" });
      this.tweens.add({
        targets: t,
        y: y - 60 * this.U,
        alpha: 0,
        delay: 250,
        duration: 650,
        ease: "Quad.easeOut",
        onComplete: () => t.setVisible(false),
      });
    }

    refreshPlayer() {
      Art.bakePlayer(this, this.k);
      this.player.setTexture("player");
    }
  }

  window.WorldScene = WorldScene;
})();
