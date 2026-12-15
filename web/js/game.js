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
  const HAZARDS = ["cat", "cactus", "tumbleweed", "mega"];

  const CRASH_LINES = {
    cat: ["You bonked a napping cat.", "That cat was VERY asleep.", "Rude awakening for a chonk."],
    mega: ["A Mega Chonk blocked the way!", "Too much cat to get around."],
    cactus: ["Ouch, cactus!", "Prickly situation.", "Hugged a cactus."],
    tumbleweed: ["Tumbleweed tangle!", "Rolled up by a tumbleweed."],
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
      this.horizonY = Math.round(H * 0.3);
      // On the title screen the cat rides higher so the menu buttons don't cover it.
      this.playerY = Math.round(H * (this.mode === "menu" ? 0.6 : 0.8));
      this.topHW = 12 * this.U;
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
      this.playerBaseScale = (this.halfWidthAt(this.playerY) * (this.mode === "menu" ? 1.15 : 0.82)) / this.player.width;
      this.player.setScale(this.playerBaseScale);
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
      const phase = (this.elapsed / PHASE_SECONDS) % 3;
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
      const nightness = weights[2];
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
        const tex = Phaser.Utils.Array.GetRandom(["rock", "shrub", "shrub", "barrel", "cactus", "rock"]);
        this.addDecor(tex, side, 1.25 + Math.random() * 1.3, tex === "cactus" ? 0.55 : 0.8);
      }
      this.poleAcc += step;
      if (this.poleAcc > 0.7) {
        this.poleAcc = 0;
        this.addDecor("pole", 1, 1.22, 0.75);
        if (Math.random() < 0.25) this.addDecor("sign", -1, 1.2, 0.6);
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
        this.nextRowGap = 0.55 + 0.25 * (1 - Math.min(d, 1));
        return;
      }

      // Mega Chonk: one big cat across two lanes.
      if (e >= 40 && Math.random() < 0.1 + 0.08 * d) {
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

      const twoBlocks = e >= 30 && Math.random() < 0.12 + 0.43 * Math.min(d, 1);
      let blocked;
      if (twoBlocks) {
        const anchor = Phaser.Utils.Array.GetRandom(this.lastFree);
        const options = LANES.filter((l) => Math.abs(l - anchor) <= 1);
        const free = Phaser.Utils.Array.GetRandom(options);
        blocked = LANES.filter((l) => l !== free);
      } else {
        blocked = [Phaser.Utils.Array.GetRandom(LANES)];
      }

      const useTumble = !twoBlocks && e >= 45 && Math.random() < 0.2 + 0.2 * Math.min(d, 1);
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
        this.nextPowerupAt = this.elapsed + 20 + Math.random() * 12;
        const kind = Phaser.Utils.Array.GetRandom(this.elapsed > 25 ? ["box", "catnip", "zoomies"] : ["box", "catnip"]);
        this.addObstacle(kind, Phaser.Utils.Array.GetRandom(free));
      } else if (Math.random() < 0.45 && free.length > 0) {
        this.addObstacle("fish", Phaser.Utils.Array.GetRandom(free));
      }

      this.nextRowGap = Math.max(0.45, 0.85 - 0.3 * d) + (twoBlocks ? 0.08 : 0);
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
      };
      if (kind === "fish" || kind === "box" || kind === "catnip" || kind === "zoomies") {
        const glowTex = kind === "fish" ? "glow-gold" : kind === "catnip" ? "glow-green" : kind === "zoomies" ? "glow-blue" : "glow-gold";
        o.glow = this.acquire(glowTex).setBlendMode(Phaser.BlendModes.ADD).setOrigin(0.5).clearTint();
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
      if (o.glow) this.release(o.glow);
      if (o.zzz) this.release(o.zzz);
      o.glow = null;
      o.zzz = null;
    }

    baseSize(kind) {
      switch (kind) {
        case "cat": return 1.0;
        case "mega": return 1.9;
        case "cactus": return 0.62;
        case "tumbleweed": return 0.66;
        case "fish": return 0.52;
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
          this.rowAcc += this.speed * dt;
          if (this.rowAcc >= this.nextRowGap) {
            this.rowAcc = 0;
            this.spawnRow();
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
      this.dust.emitting = !this.crashed && (this.mode === "menu" || this.running);

      const zooming = this.running && this.elapsed < this.zoomUntil;
      this.playerGlow.setVisible(zooming);
      if (zooming) {
        const r = this.halfWidthAt(this.playerY);
        this.playerGlow.setPosition(this.player.x, this.playerY - r * 0.45).setDisplaySize(r * 2.2, r * 2.2)
          .setAlpha(0.6 + Math.sin(now / 60) * 0.2);
      }

      const g = this.auraGfx;
      g.clear();
      const r = this.halfWidthAt(this.playerY) * 0.46;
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
        if (o.kind === "tumbleweed") {
          const p = Phaser.Math.Clamp((o.t - 0.15) / 0.55, 0, 1);
          laneF = Phaser.Math.Linear(o.from, o.lane, Phaser.Math.Easing.Sine.InOut(p));
        }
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
        const targetW = this.halfWidthAt(this.playerY) * (2 / 3) * this.baseSize(o.kind) * size;
        const s = targetW / o.img.frame.width;
        let sy = s;
        let bobY = 0;
        if (o.kind === "cat" || o.kind === "mega") sy = s * (1 + Math.sin(now / 420 + o.phase) * 0.035);
        if (o.kind === "fish" || o.kind === "box" || o.kind === "catnip" || o.kind === "zoomies") {
          o.img.setAngle(Math.sin(now / 200 + o.phase) * 8);
          bobY = -Math.abs(Math.sin(now / 260 + o.phase)) * 10 * this.U * size;
        }
        if (o.kind === "tumbleweed") o.img.setAngle(o.img.angle + dt * 360 * this.speed);
        const fade = Phaser.Math.Clamp(o.t * 12, 0, 1);
        o.img.setPosition(x, y + bobY).setScale(s, sy).setDepth(this.depthFor(y)).setAlpha(fade).setTint(this.tint);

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
          this.floatText(this.player.x, this.playerY - 130 * this.U, "Saved by the box!", "#8a4b12");
          if (!this.reduced()) this.cameras.main.shake(120, 0.006);
        } else {
          this.crash(o);
        }
        return;
      }
      if (o.kind === "mega") this.megaDodges += 1;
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
      if (o.glow) this.release(o.glow);
      if (o.zzz) this.release(o.zzz);
      o.glow = null;
      o.zzz = null;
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
      this.floatText(this.player.x, this.playerY - 140 * this.U, `SMASH! +${gain}`, "#1971c2");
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
      this.sparkles.explode(this.reduced() ? 4 : 12, this.player.x, this.playerY - 70 * this.U);
      this.floatText(this.player.x, this.playerY - 120 * this.U, `+${gain}`, "#e8590c");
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
      if (this.combo >= 3) this.floatText(this.player.x, this.playerY - 100 * this.U, "Combo lost", "#868e96", 0.8);
      this.combo = 0;
      this.multiplier = 1;
    }

    nearMiss(o) {
      this.nearMisses += 1;
      const gain = 50 * this.multiplier;
      this.score += gain;
      this.floatText(this.player.x, this.playerY - 150 * this.U, `Close! +${gain}`, "#1d6fa5");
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
      };
    }

    finishRun() {
      UI.showContinueOffer({
        score: Math.floor(this.score),
        reason: Phaser.Utils.Array.GetRandom(CRASH_LINES[this.crashKind] || CRASH_LINES.cat),
        continues: this.continues,
      });
    }

    /** Called by the UI when the player declines (or cannot) continue. */
    endRun(reason) {
      const run = this.runSummary();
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
      this.invulnerableUntil = this.elapsed + 2.5;
      this.tweens.killTweensOf(this.player);
      this.player.setAngle(0).setY(this.playerY).setScale(this.playerBaseScale);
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
      this.tutText = this.add.text(this.W / 2, this.H * 0.47, swipe ? "Swipe to move" : "Tap a side to move", this.textStyle(32, "#3b1f0f"))
        .setOrigin(0.5).setDepth(9601);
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
      g.lineStyle(4 * U, 0x3a2216, 1);
      [[this.W * 0.12, this.W * 0.22], [this.W * 0.88, this.W * 0.78]].forEach(([tip, back]) => {
        g.fillTriangle(tip, y, back, y - 28 * U, back, y + 28 * U);
        g.strokeTriangle(tip, y, back, y - 28 * U, back, y + 28 * U);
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
      const top = this.safeTop + 12 * U;
      this.hudTop = top;
      const panel = this.add.graphics();
      panel.fillStyle(0xfff8f0, 0.92).fillRoundedRect(12 * U, top, 190 * U, 118 * U, 22 * U);
      panel.lineStyle(4 * U, 0xf4a261, 1).strokeRoundedRect(12 * U, top, 190 * U, 118 * U, 22 * U);
      this.scoreText = this.add.text(28 * U, top + 8 * U, "0", this.textStyle(40, "#3a2216")).setOrigin(0, 0);
      this.fishIcon = this.add.image(30 * U, top + 74 * U, "fish").setOrigin(0, 0.5);
      this.fishIcon.setScale((30 * U) / this.fishIcon.width);
      this.fishText = this.add.text(68 * U, top + 74 * U, "0", this.textStyle(26, "#e8590c")).setOrigin(0, 0.5);
      this.multText = this.add.text(150 * U, top + 74 * U, "x1", this.textStyle(26, "#2b9348")).setOrigin(0.5, 0.5);
      this.pips = this.add.graphics();
      this.powerGfx = this.add.graphics();
      this.powerIcons = ["box", "catnip", "zoomies"].map((k) => this.add.image(0, 0, k).setScale((30 * U) / 72 / (this.k)).setVisible(false));
      this.bannerText = this.add.text(this.W / 2, this.H * 0.42, "", this.textStyle(44, "#c2410c")).setOrigin(0.5).setAlpha(0);
      this.hud = this.add.container(0, 0, [panel, this.scoreText, this.fishIcon, this.fishText, this.multText, this.pips, this.powerGfx, ...this.powerIcons, this.bannerText])
        .setDepth(10000).setVisible(false);
      this.lastHud = {};
    }

    popHud(target) {
      if (this.reduced()) return;
      this.tweens.add({ targets: target, scale: { from: 1.35, to: 1 }, duration: 260, ease: "Back.easeOut" });
    }

    banner(msg, color) {
      const t = this.bannerText;
      this.tweens.killTweensOf(t);
      t.setText(msg).setColor(color).setAlpha(1).setScale(this.reduced() ? 1 : 0.4);
      if (!this.reduced()) this.tweens.add({ targets: t, scale: 1, duration: 320, ease: "Back.easeOut" });
      this.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 300 });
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
          g.fillStyle(i < filled ? 0x2b9348 : 0xe9dccd, 1);
          g.fillCircle(32 * U + i * 16 * U, this.hudTop + 102 * U, 5 * U);
        }
      }

      const g = this.powerGfx;
      g.clear();
      let y = this.hudTop + 132 * U;
      const timers = [[this.shieldUntil, 12, 0xf4a261], [this.magnetUntil, 8, 0x38b000], [this.zoomUntil, 5, 0x1c7ed6]];
      timers.forEach(([until, total, color], i) => {
        const left = until - this.elapsed;
        const icon = this.powerIcons[i];
        if (left <= 0 || !this.running) {
          icon.setVisible(false);
          return;
        }
        icon.setVisible(true).setPosition(30 * U, y + 6 * U).setDisplaySize(30 * U, 30 * U);
        const w = 110 * U;
        g.fillStyle(0xfff8f0, 0.92).fillRoundedRect(50 * U, y, w, 12 * U, 6 * U);
        g.fillStyle(color, 1).fillRoundedRect(50 * U, y, w * (left / total), 12 * U, 6 * U);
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
