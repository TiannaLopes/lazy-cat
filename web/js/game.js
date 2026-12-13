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
  const FONT = 'ui-rounded, "SF Pro Rounded", "Avenir Next", "Trebuchet MS", system-ui, sans-serif';

  const COLORS = {
    skyTop: 0x5fb4d9,
    skyBottom: 0xbfe6f2,
    sun: 0xffd166,
    sunGlow: 0xffe8a3,
    mesaFar: 0xd08c4a,
    mesaNear: 0xb5651d,
    sand: 0xe8c170,
    sandDark: 0xdcae5a,
    road: 0x4f4a52,
    roadEdge: 0xfff8f0,
    dash: 0xffd166,
  };

  const CRASH_LINES = {
    cat: ["You bonked a napping cat.", "That cat was VERY asleep.", "Rude awakening for a chonk."],
    cactus: ["Ouch, cactus!", "Prickly situation.", "Hugged a cactus."],
    tumbleweed: ["Tumbleweed tangle!", "Rolled up by a tumbleweed."],
  };

  class WorldScene extends Phaser.Scene {
    constructor() {
      super("WorldScene");
    }

    init(data) {
      this.mode = (data && data.mode) || "menu";
      this.withTutorial = !!(data && data.tutorial);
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

    /* ---------------- setup ---------------- */
    create() {
      const { width: W, height: H } = this.scale;
      this.W = W;
      this.H = H;
      this.U = W / 480;
      this.k = this.U; // texture pixels per design unit
      this.horizonY = Math.round(H * 0.3);
      this.playerY = Math.round(H * 0.8);
      this.topHW = 12 * this.U;
      this.botHW = W * 0.5;
      this.safeTop = UI.safeTopIn(W);
      this.reduced = () => Save.data.settings.reducedMotion;

      if (!this.textures.exists("fish")) Art.bakeAll(this, this.k);

      this.pool = [];
      this.obstacles = [];
      this.dashes = [];
      this.decor = [];
      this.floaters = [];

      this.buildBackdrop();
      this.dashGfx = this.add.graphics().setDepth(5);
      this.auraGfx = this.add.graphics().setDepth(this.depthFor(this.playerY) - 1);

      this.player = this.add.image(this.laneX(0, this.playerY), this.playerY, `player-${Save.data.selectedSkin}`)
        .setOrigin(0.5, 0.9)
        .setDepth(this.depthFor(this.playerY) + 0.5);
      this.playerBaseScale = (this.halfWidthAt(this.playerY) * 0.8) / this.player.width;
      this.player.setScale(this.playerBaseScale);

      this.dust = this.add.particles(0, 0, "dot", {
        lifespan: 380,
        speedY: { min: 60 * this.U, max: 140 * this.U },
        speedX: { min: -40 * this.U, max: 40 * this.U },
        scale: { start: 0.9, end: 0 },
        alpha: { start: 0.55, end: 0 },
        tint: 0xd9b27a,
        frequency: 45,
        emitting: true,
      }).setDepth(this.depthFor(this.playerY) - 0.5);

      this.sparkles = this.add.particles(0, 0, "spark", {
        lifespan: 520,
        speed: { min: 80 * this.U, max: 220 * this.U },
        scale: { start: 1.4, end: 0 },
        rotate: { min: 0, max: 360 },
        tint: [0xffd166, 0xffffff, 0xf9844a],
        emitting: false,
      }).setDepth(9000);

      this.puffs = this.add.particles(0, 0, "dot", {
        lifespan: 600,
        speed: { min: 60 * this.U, max: 200 * this.U },
        scale: { start: 2.2, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint: [0xffffff, 0xf3e1c0],
        emitting: false,
      }).setDepth(9000);

      this.resetRunState();
      this.registerInput();
      this.createHud();

      // Pre-scroll so the road is full of dashes and decor from the first frame.
      for (let i = 0; i < 240; i += 1) this.scrollWorld(1 / 60);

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

    buildBackdrop() {
      const { W, H, horizonY: hy } = this;
      const g = this.add.graphics().setDepth(0);
      const bands = 24;
      for (let i = 0; i < bands; i += 1) {
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(
          Phaser.Display.Color.ValueToColor(COLORS.skyTop),
          Phaser.Display.Color.ValueToColor(COLORS.skyBottom),
          bands - 1,
          i,
        );
        g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
        g.fillRect(0, (hy / bands) * i, W, hy / bands + 1);
      }
      g.fillStyle(COLORS.sunGlow, 0.5).fillCircle(W * 0.76, hy * 0.42, 54 * this.U);
      g.fillStyle(COLORS.sun, 1).fillCircle(W * 0.76, hy * 0.42, 36 * this.U);

      g.fillStyle(COLORS.mesaFar, 1);
      g.fillPoints([
        { x: 0, y: hy }, { x: 0, y: hy - 40 * this.U }, { x: W * 0.08, y: hy - 44 * this.U },
        { x: W * 0.12, y: hy - 70 * this.U }, { x: W * 0.3, y: hy - 70 * this.U }, { x: W * 0.34, y: hy - 30 * this.U },
        { x: W * 0.42, y: hy },
      ], true);
      g.fillPoints([
        { x: W * 0.55, y: hy }, { x: W * 0.62, y: hy - 50 * this.U }, { x: W * 0.7, y: hy - 56 * this.U },
        { x: W * 0.74, y: hy - 90 * this.U }, { x: W * 0.92, y: hy - 90 * this.U }, { x: W * 0.95, y: hy - 48 * this.U },
        { x: W, y: hy - 44 * this.U }, { x: W, y: hy },
      ], true);
      g.fillStyle(COLORS.mesaNear, 1);
      g.fillPoints([
        { x: W * 0.18, y: hy }, { x: W * 0.22, y: hy - 26 * this.U }, { x: W * 0.36, y: hy - 30 * this.U },
        { x: W * 0.4, y: hy },
      ], true);

      g.fillStyle(COLORS.sand, 1).fillRect(0, hy, W, H - hy);
      g.fillStyle(COLORS.sandDark, 1);
      for (let i = 0; i < 6; i += 1) {
        const y = hy + (H - hy) * Math.pow((i + 0.5) / 6, 1.6);
        g.fillRect(0, y, W, 2 * this.U * (1 + i * 0.4));
      }

      const cx = W / 2;
      const hwB = this.halfWidthAt(H);
      g.fillStyle(COLORS.road, 1);
      g.fillPoints([
        { x: cx - this.topHW, y: hy }, { x: cx + this.topHW, y: hy },
        { x: cx + hwB, y: H }, { x: cx - hwB, y: H },
      ], true);
      g.fillStyle(COLORS.roadEdge, 1);
      const edge = (side) => {
        const inner = 0.94;
        g.fillPoints([
          { x: cx + side * this.topHW, y: hy }, { x: cx + side * this.topHW * inner, y: hy },
          { x: cx + side * hwB * inner, y: H }, { x: cx + side * hwB, y: H },
        ], true);
      };
      edge(-1);
      edge(1);

      this.clouds = [0, 1, 2].map((i) => this.add.image(W * (0.15 + i * 0.35), hy * (0.2 + (i % 2) * 0.22), "cloud")
        .setDepth(1).setAlpha(0.9).setScale(0.6 + i * 0.15));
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
      this.shieldUntil = 0;
      this.magnetUntil = 0;
      this.invulnerableUntil = 0;
      this.continued = false;
      this.passedBest = Save.data.best <= 0;
      this.currentLane = 0;
      this.prevLane = 0;
      this.laneChangedAt = -10;
      this.rowAcc = 0.4;
      this.nextRowGap = 0.6;
      this.nextPowerupAt = 16;
      this.lastFree = [-1, 0, 1];
      this.dashAcc = 0;
      this.decorAcc = 0;
      this.tutorial = null;
      this.speed = 0.55;
    }

    startRun() {
      this.mode = "play";
      this.resetRunState();
      this.running = true;
      this.hud.setVisible(true);
      UI.setPauseVisible(true);
      if (this.withTutorial || !Save.data.tutorialDone) this.beginTutorial();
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
        // Bump against the road edge: tiny nudge so the tap feels acknowledged.
        this.tweens.add({ targets: this.player, angle: dir * 6, duration: 60, yoyo: true });
        return;
      }
      this.prevLane = this.currentLane;
      this.currentLane = next;
      this.laneChangedAt = this.elapsed;
      this.tweens.killTweensOf(this.player);
      this.player.setScale(this.playerBaseScale);
      this.tweens.add({ targets: this.player, x: this.laneX(next, this.playerY), duration: 110, ease: "Quad.easeOut" });
      this.tweens.add({ targets: this.player, angle: { from: dir * 12, to: 0 }, duration: 220, ease: "Sine.easeOut" });
      Sfx.play("lane");
      Native.haptic("selection");
      if (this.tutorial && this.tutorial.step === 0) this.tutorial.moved = true;
    }

    /* ---------------- pooled sprites ---------------- */
    acquire(texture) {
      const img = this.pool.pop() || this.add.image(0, 0, texture);
      img.setTexture(texture).setVisible(true).setAlpha(1).setAngle(0).setOrigin(0.5, 0.92);
      return img;
    }

    release(img) {
      this.tweens.killTweensOf(img);
      img.setVisible(false);
      this.pool.push(img);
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
      if (this.decorAcc > 0.22) {
        this.decorAcc = 0;
        const side = Math.random() < 0.5 ? -1 : 1;
        const tex = Phaser.Utils.Array.GetRandom(["rock", "shrub", "shrub", "cactus"]);
        const img = this.acquire(tex);
        this.decor.push({ img, t: 0, side, spread: 1.2 + Math.random() * 1.1, base: tex === "cactus" ? 0.55 : 0.7 });
      }
      for (let i = this.decor.length - 1; i >= 0; i -= 1) {
        const d = this.decor[i];
        d.t = this.advanceT(d.t, dt);
        const y = this.yAt(d.t);
        if (y > this.H + 80 * this.U) {
          this.release(d.img);
          this.decor.splice(i, 1);
          continue;
        }
        const x = this.W / 2 + d.side * this.halfWidthAt(y) * d.spread;
        d.img.setPosition(x, y).setScale(this.sizeAt(y) * d.base).setDepth(this.depthFor(y) - 0.2);
      }

      this.clouds.forEach((c, i) => {
        c.x -= dt * (6 + i * 3) * this.U;
        if (c.x < -c.displayWidth) c.x = this.W + c.displayWidth;
      });
    }

    drawDashes() {
      const g = this.dashGfx;
      g.clear();
      g.fillStyle(COLORS.dash, 0.95);
      this.dashes.forEach((t) => {
        const y = this.yAt(t);
        if (y > this.H) return;
        const len = (6 + 40 * t) * this.U * 0.5;
        const w = (1 + 5 * t) * this.U;
        [-1 / 3, 1 / 3].forEach((f) => {
          const x = this.W / 2 + f * this.halfWidthAt(y) * 2;
          const x2 = this.W / 2 + f * this.halfWidthAt(y + len) * 2;
          g.fillPoints([
            { x: x - w / 2, y }, { x: x + w / 2, y },
            { x: x2 + w / 2, y: y + len }, { x: x2 - w / 2, y: y + len },
          ], true);
        });
      });
    }

    /* ---------------- difficulty & spawning ---------------- */
    difficulty() {
      const e = this.elapsed;
      if (e < 30) return (e / 30) * 0.2;
      if (e < 180) return 0.2 + ((e - 30) / 150) * 0.8;
      // After 3 minutes keep creeping up, slowly, so great runs still end.
      return Math.min(1.4, 1 + (e - 180) / 600);
    }

    spawnRow() {
      const d = this.difficulty();
      const e = this.elapsed;

      if (e > 6 && Math.random() < 0.13) {
        this.spawnFishTrail(Phaser.Utils.Array.GetRandom(this.lastFree));
        this.nextRowGap = 0.55 + 0.25 * (1 - d);
        return;
      }

      const twoBlocks = e >= 30 && Math.random() < 0.12 + 0.43 * d;
      let blocked;
      if (twoBlocks) {
        // Keep the open lane reachable from the last row's open lanes.
        const anchor = Phaser.Utils.Array.GetRandom(this.lastFree);
        const options = LANES.filter((l) => Math.abs(l - anchor) <= 1);
        const free = Phaser.Utils.Array.GetRandom(options);
        blocked = LANES.filter((l) => l !== free);
      } else {
        blocked = [Phaser.Utils.Array.GetRandom(LANES)];
      }

      const useTumble = !twoBlocks && e >= 45 && Math.random() < 0.2 + 0.2 * d;
      if (useTumble) {
        const to = blocked[0];
        const fromOptions = LANES.filter((l) => Math.abs(l - to) === 1);
        this.addObstacle("tumbleweed", to, { from: Phaser.Utils.Array.GetRandom(fromOptions) });
      } else {
        blocked.forEach((lane) => {
          const kind = e >= 15 && Math.random() < 0.3 ? "cactus" : "cat";
          this.addObstacle(kind, lane);
        });
      }

      const free = LANES.filter((l) => !blocked.includes(l));
      this.lastFree = free;

      if (this.elapsed >= this.nextPowerupAt && free.length > 0) {
        this.nextPowerupAt = this.elapsed + 22 + Math.random() * 12;
        const kind = Math.random() < 0.5 ? "box" : "catnip";
        this.addObstacle(kind, Phaser.Utils.Array.GetRandom(free));
      } else if (Math.random() < 0.45 && free.length > 0) {
        this.addObstacle("fish", Phaser.Utils.Array.GetRandom(free));
      }

      this.nextRowGap = Math.max(0.45, 0.85 - 0.3 * d) + (twoBlocks ? 0.08 : 0);
    }

    spawnFishTrail(lane, count) {
      const n = count || Phaser.Math.Between(4, 6);
      for (let i = 0; i < n; i += 1) {
        this.addObstacle("fish", lane, { t: -i * 0.06, trail: true });
      }
      this.lastFree = [lane];
    }

    addObstacle(kind, lane, opts = {}) {
      let texture = kind;
      if (kind === "cat") texture = Phaser.Utils.Array.GetRandom(Art.OBSTACLE_CATS).key;
      const img = this.acquire(texture);
      const o = {
        kind,
        lane,
        t: opts.t !== undefined ? opts.t : 0,
        img,
        from: opts.from !== undefined ? opts.from : lane,
        trail: !!opts.trail,
        phase: Math.random() * Math.PI * 2,
        done: false,
        tutorial: !!opts.tutorial,
      };
      img.setVisible(o.t >= 0);
      this.obstacles.push(o);
      return o;
    }

    baseSize(kind) {
      switch (kind) {
        case "cat": return 0.95;
        case "cactus": return 0.55;
        case "tumbleweed": return 0.62;
        case "fish": return 0.5;
        default: return 0.58;
      }
    }

    /* ---------------- main loop ---------------- */
    update(_time, deltaMs) {
      const dt = Math.min(deltaMs, 50) / 1000;

      if (this.running) {
        this.elapsed += dt;
        if (!this.tutorial) {
          const d = this.difficulty();
          this.speed = 0.55 + 0.7 * d;
          Sfx.setTempo(1 + 0.25 * Math.min(d, 1));
          this.score += this.speed * dt * 90;
          this.rowAcc += this.speed * dt;
          if (this.rowAcc >= this.nextRowGap) {
            this.rowAcc = 0;
            this.spawnRow();
          }
        } else {
          this.updateTutorial(dt);
        }
      }

      this.scrollWorld(dt);
      this.drawDashes();
      this.updateObstacles(dt);
      this.updatePlayer();
      if (this.mode === "play") this.updateHud();
    }

    updatePlayer() {
      const now = this.time.now;
      if (!this.crashed) {
        const bob = Math.sin(now / 90) * 1.2 * this.U;
        this.player.y = this.playerY + bob;
      }
      this.dust.setPosition(this.player.x, this.playerY);
      this.dust.emitting = !this.crashed && (this.mode === "menu" || this.running);

      const g = this.auraGfx;
      g.clear();
      const r = this.halfWidthAt(this.playerY) * 0.42;
      const cy = this.playerY - r * 0.8;
      if (this.running && this.elapsed < this.shieldUntil) {
        const left = this.shieldUntil - this.elapsed;
        const blink = left < 2 && Math.floor(left * 8) % 2 === 0;
        if (!blink) {
          g.lineStyle(4 * this.U, 0xc68642, 0.9).strokeCircle(this.player.x, cy, r);
          g.fillStyle(0xe9c46a, 0.18).fillCircle(this.player.x, cy, r);
        }
      }
      if (this.running && this.elapsed < this.magnetUntil) {
        const pulse = 1 + Math.sin(now / 120) * 0.06;
        g.lineStyle(3 * this.U, 0x70e000, 0.7).strokeCircle(this.player.x, cy, r * 1.15 * pulse);
      }
      if (this.running && this.elapsed < this.invulnerableUntil) {
        this.player.setAlpha(Math.floor(now / 80) % 2 ? 0.45 : 1);
      } else if (!this.crashed) {
        this.player.setAlpha(1);
      }
    }

    updateObstacles(dt) {
      const magnet = this.running && this.elapsed < this.magnetUntil;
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
        let laneF = o.lane;
        if (o.kind === "tumbleweed") {
          const p = Phaser.Math.Clamp((o.t - 0.15) / 0.55, 0, 1);
          laneF = Phaser.Math.Linear(o.from, o.lane, Phaser.Math.Easing.Sine.InOut(p));
        }
        if (o.kind === "fish" && magnet && o.t > 0.45 && !o.done) {
          o.lane = this.currentLane;
          o.magnetX = o.magnetX === undefined ? o.img.x : o.magnetX;
        }
        let x = this.W / 2 + laneF * this.halfWidthAt(y) * (2 / 3);
        if (o.magnetX !== undefined && !o.done) {
          o.magnetX = Phaser.Math.Linear(o.magnetX, this.player.x, 0.25);
          x = o.magnetX;
        }

        if (!o.done) {
          const size = this.sizeAt(y);
          const targetW = this.halfWidthAt(this.playerY) * (2 / 3) * this.baseSize(o.kind) * size;
          const s = targetW / o.img.frame.width;
          let sy = s;
          if (o.kind === "cat") sy = s * (1 + Math.sin(this.time.now / 400 + o.phase) * 0.03);
          if (o.kind === "fish" || o.kind === "box" || o.kind === "catnip") {
            o.img.setAngle(Math.sin(this.time.now / 200 + o.phase) * 8);
          }
          if (o.kind === "tumbleweed") o.img.setAngle(o.img.angle + dt * 360 * this.speed);
          o.img.setPosition(x, y).setScale(s, sy).setDepth(this.depthFor(y));
          o.img.setAlpha(Phaser.Math.Clamp(o.t * 12, 0, 1));
        }

        if (!o.done && this.running && prevT < 0.97 && o.t >= 0.97) this.resolveContact(o);

        if (o.t > T_END && !o.done) {
          this.release(o.img);
          this.obstacles.splice(i, 1);
        }
      }
    }

    resolveContact(o) {
      const inLane = o.lane === this.currentLane;
      if (o.kind === "fish") {
        if (inLane) this.collectFish(o);
        else if (o.trail) this.breakCombo();
        return;
      }
      if (o.kind === "box" || o.kind === "catnip") {
        if (inLane) this.collectPowerup(o);
        return;
      }
      // Hazards
      if (inLane) {
        if (this.tutorial) {
          this.tutorialBonk(o);
        } else if (this.elapsed < this.invulnerableUntil) {
          this.knockAway(o);
        } else if (this.elapsed < this.shieldUntil) {
          this.shieldUntil = 0;
          this.shieldSaves += 1;
          this.knockAway(o);
          Sfx.play("shieldPop");
          Native.haptic("medium");
          this.floatText(this.player.x, this.playerY - 120 * this.U, "Saved by the box!", "#8a4b12");
          if (!this.reduced()) this.cameras.main.shake(120, 0.006);
        } else {
          this.crash(o);
        }
        return;
      }
      if (o.lane === this.prevLane && this.elapsed - this.laneChangedAt < 0.35 && !this.tutorial) {
        this.nearMiss();
      }
      if (this.tutorial && this.tutorial.step === 1 && o.tutorial) this.tutorial.dodged = true;
    }

    knockAway(o) {
      o.done = true;
      const dir = o.img.x < this.W / 2 ? -1 : 1;
      this.puffs.explode(this.reduced() ? 4 : 10, o.img.x, o.img.y - o.img.displayHeight / 2);
      this.tweens.add({
        targets: o.img,
        x: o.img.x + dir * 160 * this.U,
        y: o.img.y - 220 * this.U,
        angle: dir * 360,
        alpha: 0,
        duration: 600,
        ease: "Quad.easeOut",
        onComplete: () => this.release(o.img),
      });
    }

    collectFish(o) {
      o.done = true;
      this.release(o.img);
      this.fish += 1;
      this.combo += 1;
      const prevMult = this.multiplier;
      this.multiplier = Math.min(5, 1 + Math.floor(this.combo / 5));
      this.maxMultiplier = Math.max(this.maxMultiplier, this.multiplier);
      const gain = 25 * this.multiplier;
      this.score += gain;
      this.sparkles.explode(this.reduced() ? 4 : 10, this.player.x, this.playerY - 60 * this.U);
      this.floatText(this.player.x, this.playerY - 110 * this.U, `+${gain}`, "#d9480f");
      Sfx.play("fish", this.combo);
      Native.haptic("light");
      if (this.multiplier > prevMult) {
        Sfx.play("multiplier");
        this.popHud(this.multText);
        this.floatText(this.W / 2, this.H * 0.45, `x${this.multiplier} multiplier!`, "#2b9348", 1.3);
      }
    }

    breakCombo() {
      if (this.combo >= 3) this.floatText(this.player.x, this.playerY - 100 * this.U, "Combo lost", "#6c757d", 0.8);
      this.combo = 0;
      this.multiplier = 1;
    }

    nearMiss() {
      this.nearMisses += 1;
      const gain = 50 * this.multiplier;
      this.score += gain;
      this.floatText(this.player.x, this.playerY - 140 * this.U, `Close! +${gain}`, "#1d6fa5");
      Sfx.play("nearMiss");
      Native.haptic("light");
    }

    collectPowerup(o) {
      o.done = true;
      this.release(o.img);
      Sfx.play("powerup");
      Native.haptic("success");
      this.puffs.explode(this.reduced() ? 4 : 12, this.player.x, this.playerY - 50 * this.U);
      if (o.kind === "box") {
        this.shieldUntil = this.elapsed + 12;
        this.floatText(this.W / 2, this.H * 0.45, "Box shield!", "#8a4b12", 1.3);
      } else {
        this.magnetUntil = this.elapsed + 8;
        this.floatText(this.W / 2, this.H * 0.45, "Catnip magnet!", "#2b9348", 1.3);
      }
      if (!this.reduced()) this.cameras.main.flash(120, 255, 255, 255, false);
    }

    crash(o) {
      this.running = false;
      this.crashed = true;
      this.crashKind = o.kind;
      UI.setPauseVisible(false);
      Sfx.play("crash");
      Sfx.stopMusic();
      Native.haptic("error");
      this.puffs.explode(this.reduced() ? 6 : 18, this.player.x, this.playerY - 40 * this.U);
      if (!this.reduced()) this.cameras.main.shake(260, 0.014);
      this.tweens.killTweensOf(this.player);
      this.tweens.add({
        targets: this.player,
        angle: this.reduced() ? 20 : 540,
        y: this.playerY - 60 * this.U,
        duration: 380,
        ease: "Quad.easeOut",
        yoyo: true,
      });
      this.speed = 0;
      this.time.delayedCall(800, () => this.finishRun());
    }

    finishRun() {
      const run = {
        score: Math.floor(this.score),
        fish: this.fish,
        nearMisses: this.nearMisses,
        maxMultiplier: this.maxMultiplier,
        seconds: this.elapsed,
        shieldSaves: this.shieldSaves,
      };
      const result = Progress.recordRun(run);
      if (result.newBest) Sfx.play("newBest");
      else if (result.newSkins.length) Sfx.play("unlock");
      const reason = Phaser.Utils.Array.GetRandom(CRASH_LINES[this.crashKind] || CRASH_LINES.cat);
      UI.showGameOver({
        ...run,
        ...result,
        reason,
        canContinue: !this.continued && AdService.isRewardedReady(),
      });
      AdService.maybeShowInterstitial("gameover");
    }

    /** Continue the same run (only reachable once real rewarded ads exist). */
    revive() {
      this.continued = true;
      this.crashed = false;
      this.running = true;
      this.invulnerableUntil = this.elapsed + 2;
      this.player.setAngle(0).setY(this.playerY);
      this.obstacles.forEach((o) => {
        if (!o.done && o.t > 0.4 && o.kind !== "fish") this.knockAway(o);
      });
      UI.setPauseVisible(true);
      Sfx.startMusic();
    }

    /* ---------------- tutorial ---------------- */
    beginTutorial() {
      this.tutorial = { step: 0, timer: 0, moved: false, dodged: false };
      this.speed = 0.5;
      this.tutGfx = this.add.graphics().setDepth(9500);
      const swipe = Save.data.settings.controls === "swipe";
      this.tutText = this.add.text(this.W / 2, this.H * 0.47, swipe ? "Swipe to move" : "Tap a side to move", this.textStyle(30, "#3b1f0f"))
        .setOrigin(0.5).setDepth(9501);
      this.drawTutorialHands(swipe);
    }

    drawTutorialHands(swipe) {
      const g = this.tutGfx;
      g.clear();
      const U = this.U;
      const y = this.H * 0.62;
      if (!swipe) {
        g.fillStyle(0xffffff, 0.16).fillRect(0, this.horizonY, this.W / 2 - 2 * U, this.H - this.horizonY);
        g.fillStyle(0xffffff, 0.16).fillRect(this.W / 2 + 2 * U, this.horizonY, this.W / 2, this.H - this.horizonY);
      }
      g.fillStyle(0xffffff, 0.95);
      g.fillTriangle(this.W * 0.12, y, this.W * 0.22, y - 28 * U, this.W * 0.22, y + 28 * U);
      g.fillTriangle(this.W * 0.88, y, this.W * 0.78, y - 28 * U, this.W * 0.78, y + 28 * U);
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
      this.rowAcc += this.speed * dt;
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
        const lane = this.currentLane === 0 ? 1 : 0;
        this.spawnFishTrail(lane, 4);
      } else if (tut.step === 2 && tut.timer > 3.6) {
        tut.step = 3;
        tut.timer = 0;
        this.setTutorialText("Boxes and catnip help.\nHave fun!");
      } else if (tut.step === 3 && tut.timer > 1.8) {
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
      this.rowAcc = 0;
      this.nextRowGap = 0.5;
      this.nextPowerupAt = 16;
    }

    /* ---------------- HUD ---------------- */
    textStyle(size, color, stroke = "#ffffff") {
      return {
        fontFamily: FONT,
        fontSize: `${Math.round(size * this.U)}px`,
        fontStyle: "bold",
        color,
        stroke,
        strokeThickness: Math.max(2, Math.round(size * this.U * 0.18)),
        align: "center",
      };
    }

    createHud() {
      const U = this.U;
      const top = this.safeTop + 14 * U;
      this.scoreText = this.add.text(18 * U, top, "0", this.textStyle(38, "#3b1f0f")).setOrigin(0, 0);
      this.fishIcon = this.add.image(18 * U, top + 64 * U, "fish").setOrigin(0, 0.5).setScale((26 * U) / this.textures.get("fish").get().width * 1.2);
      this.fishText = this.add.text(56 * U, top + 64 * U, "0", this.textStyle(24, "#3b1f0f")).setOrigin(0, 0.5);
      this.multText = this.add.text(18 * U, top + 100 * U, "x1", this.textStyle(24, "#2b9348")).setOrigin(0, 0.5);
      this.pips = this.add.graphics();
      this.powerGfx = this.add.graphics();
      this.hud = this.add.container(0, 0, [this.scoreText, this.fishIcon, this.fishText, this.multText, this.pips, this.powerGfx])
        .setDepth(10000).setVisible(false);
      this.hudTop = top;
      this.lastHud = {};
    }

    popHud(target) {
      if (this.reduced()) return;
      this.tweens.add({ targets: target, scale: { from: 1.35, to: 1 }, duration: 260, ease: "Back.easeOut" });
    }

    updateHud() {
      const U = this.U;
      const score = Math.floor(this.score);
      if (this.lastHud.score !== score) {
        this.scoreText.setText(score.toLocaleString());
        this.lastHud.score = score;
        if (!this.passedBest && score > Save.data.best && !this.tutorial) {
          this.passedBest = true;
          UI.toast("New best!");
          Sfx.play("newBest");
        }
      }
      if (this.lastHud.fish !== this.fish) {
        this.fishText.setText(String(this.fish));
        if (this.lastHud.fish !== undefined) this.popHud(this.fishText);
        this.lastHud.fish = this.fish;
      }
      if (this.lastHud.mult !== this.multiplier || this.lastHud.combo !== this.combo) {
        this.multText.setText(`x${this.multiplier}`);
        this.lastHud.mult = this.multiplier;
        this.lastHud.combo = this.combo;
        const g = this.pips;
        g.clear();
        const filled = this.multiplier >= 5 ? 5 : this.combo % 5;
        for (let i = 0; i < 5; i += 1) {
          g.fillStyle(i < filled ? 0x2b9348 : 0xffffff, i < filled ? 1 : 0.7);
          g.fillCircle(62 * U + i * 14 * U, this.hudTop + 100 * U, 5 * U);
        }
      }

      const g = this.powerGfx;
      g.clear();
      let x = this.W - 18 * U;
      const y = this.hudTop + 100 * U;
      [[this.shieldUntil, 12, 0xc68642], [this.magnetUntil, 8, 0x38b000]].forEach(([until, total, color]) => {
        const left = until - this.elapsed;
        if (left <= 0 || !this.running) return;
        const w = 70 * U;
        g.fillStyle(0xffffff, 0.8).fillRoundedRect(x - w, y, w, 12 * U, 6 * U);
        g.fillStyle(color, 1).fillRoundedRect(x - w, y, w * (left / total), 12 * U, 6 * U);
        x -= w + 10 * U;
      });
    }

    floatText(x, y, message, color, scale = 1) {
      let t = this.floaters.find((f) => !f.visible);
      if (!t) {
        t = this.add.text(0, 0, "", this.textStyle(24, color)).setOrigin(0.5).setDepth(9800);
        this.floaters.push(t);
      }
      t.setText(message).setColor(color).setPosition(x, y).setAlpha(1).setScale(scale).setVisible(true);
      this.tweens.add({
        targets: t,
        y: y - 50 * this.U,
        alpha: 0,
        duration: 800,
        ease: "Quad.easeOut",
        onComplete: () => t.setVisible(false),
      });
    }

    setSkin(id) {
      this.player.setTexture(`player-${id}`);
    }
  }

  window.WorldScene = WorldScene;
})();
