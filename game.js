/* global Phaser */

const HIGH_SCORE_KEY = "lazyCatDashHighScore";
const LANES = [-1, 0, 1];

const COLORS = {
  sky: 0x7ec8e3,
  sun: 0xffd166,
  mesaFar: 0xb5651d,
  mesaNear: 0x8b4513,
  sand: 0xe8c170,
  road: 0x4a4a4a,
  roadAlt: 0x575757,
  stripe: 0xffffff,
  stripeYellow: 0xffd166,
  cactus: 0x2d6a4f,
  ui: 0xfff8f0,
  uiBorder: 0xf4a261,
};

let phaserGame = null;

const ui = {
  overlay: null,
  menuPanel: null,
  gameoverPanel: null,
  bestScore: null,
  crashReason: null,
  finalScore: null,
  finalStats: null,

  init() {
    this.overlay = document.getElementById("overlay");
    this.menuPanel = document.getElementById("menu-panel");
    this.gameoverPanel = document.getElementById("gameover-panel");
    this.bestScore = document.getElementById("best-score");
    this.crashReason = document.getElementById("crash-reason");
    this.finalScore = document.getElementById("final-score");
    this.finalStats = document.getElementById("final-stats");

    document.getElementById("start-btn").addEventListener("click", () => ui.beginRun());
    document.getElementById("retry-btn").addEventListener("click", () => ui.beginRun());
    document.getElementById("menu-btn").addEventListener("click", () => ui.showMenu());

    window.addEventListener("keydown", (event) => {
      if (event.code !== "Enter" && event.code !== "Space") return;
      if (this.overlay.classList.contains("hidden")) return;
      if (!this.gameoverPanel.classList.contains("hidden")) return;
      event.preventDefault();
      this.beginRun();
    });
  },

  refreshBest() {
    const high = localStorage.getItem(HIGH_SCORE_KEY) || "0";
    if (this.bestScore) this.bestScore.textContent = `Best run: ${high}`;
  },

  showMenuOnly() {
    this.refreshBest();
    this.overlay.classList.remove("hidden");
    this.menuPanel.classList.remove("hidden");
    this.gameoverPanel.classList.add("hidden");
  },

  showMenu() {
    this.showMenuOnly();
    if (phaserGame) phaserGame.scene.start("MenuScene");
  },

  showGameOver(data) {
    this.overlay.classList.remove("hidden");
    this.menuPanel.classList.add("hidden");
    this.gameoverPanel.classList.remove("hidden");
    this.crashReason.textContent = data.reason;
    this.finalScore.textContent = `Score ${data.score}`;
    this.finalStats.textContent = `Treats ${data.treats} · Best ${data.high}`;
  },

  hide() {
    this.overlay.classList.add("hidden");
    this.menuPanel.classList.add("hidden");
    this.gameoverPanel.classList.add("hidden");
  },

  beginRun() {
    if (!phaserGame) return;
    this.hide();
    phaserGame.scene.start("GameScene");
  },
};

class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload() {
    const { width, height } = this.scale;
    const fill = this.add.rectangle(width / 2 - width * 0.3, height * 0.55, 0, 16, 0xe85d04).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height * 0.55, width * 0.6, 16, 0xffffff);
    this.add.text(width / 2, height * 0.45, "Loading chonks…", {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "20px",
      color: "#5c3d2e",
    }).setOrigin(0.5);

    this.load.on("progress", (value) => {
      fill.width = width * 0.6 * value;
    });

    this.load.on("loaderror", (file) => console.error("Failed to load:", file.key, file.url));

    this.load.image("cat-orange", "assets/sprites/cat-orange-sprite.png");
    this.load.image("cat-gray", "assets/sprites/cat-gray-sprite.png");
    this.load.image("cat-black", "assets/sprites/cat-black-sprite.png");
    this.load.image("treat", "assets/sprites/treat-sprite.png");
  }

  create() {
    document.getElementById("boot-fallback")?.remove();
    if (!this.textures.exists("cat-orange")) {
      this.scene.start("ErrorScene");
      return;
    }
    ui.showMenuOnly();
    this.scene.start("MenuScene");
  }
}

class ErrorScene extends Phaser.Scene {
  constructor() {
    super("ErrorScene");
  }

  create() {
    const { width, height } = this.scale;
    this.add.text(width / 2, height / 2,
      "Could not load game assets.\nRun: python3 serve.py\nThen open http://localhost:8080", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "18px",
        color: "#5c3d2e",
        align: "center",
      }).setOrigin(0.5);
  }
}

class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  create() {
    const { width, height } = this.scale;
    const g = this.add.graphics();
    const horizon = height * 0.34;

    g.fillStyle(COLORS.sky, 1);
    g.fillRect(0, 0, width, horizon);
    g.fillStyle(COLORS.sun, 1);
    g.fillCircle(width * 0.78, horizon * 0.42, 36);
    g.fillStyle(COLORS.mesaFar, 1);
    g.fillTriangle(width * 0.1, horizon, width * 0.35, horizon, width * 0.18, horizon - 60);
    g.fillStyle(COLORS.mesaNear, 1);
    g.fillTriangle(width * 0.55, horizon, width * 0.9, horizon, width * 0.72, horizon - 80);
    g.fillStyle(COLORS.sand, 1);
    g.fillRect(0, horizon, width, height - horizon);
  }
}

const CROP_FRAME = "crop";

class GameScene extends Phaser.Scene {
  constructor() {
    super("GameScene");
  }

  cropSprite(key, cropSize = 520) {
    if (!this.textures.exists(key)) return;
    const texture = this.textures.get(key);
    if (texture.has(CROP_FRAME)) return;

    const frame = texture.get();
    const w = frame.width;
    const h = frame.height;
    const size = Math.min(cropSize, w, h);
    const x = Math.floor((w - size) / 2);
    const y = Math.floor((h - size) / 2);
    texture.add(CROP_FRAME, 0, x, y, size, size);
  }

  renderDepth(y) {
    return 200 + Math.floor(y);
  }

  buildStaticWorld() {
    const { width, height } = this.scale;
    const horizon = this.horizonY;
    const cx = width / 2;

    this.add.rectangle(cx, horizon / 2, width, horizon, COLORS.sky).setDepth(0);

    const scenery = this.add.graphics().setDepth(1);
    scenery.fillStyle(COLORS.sun, 1);
    scenery.fillCircle(width * 0.78, horizon * 0.42, 36);
    scenery.fillStyle(COLORS.mesaFar, 1);
    scenery.fillTriangle(width * 0.08, horizon, width * 0.34, horizon, width * 0.17, horizon - 56);
    scenery.fillStyle(COLORS.mesaNear, 1);
    scenery.fillTriangle(width * 0.58, horizon, width * 0.92, horizon, width * 0.74, horizon - 72);

    const ground = this.add.graphics().setDepth(2);
    for (let i = 0; i < 18; i += 1) {
      const t0 = i / 18;
      const t1 = (i + 1) / 18;
      const w0 = 24 + t0 * width * 0.4;
      const w1 = 24 + t1 * width * 0.4;
      const y0 = Phaser.Math.Linear(horizon, height, t0);
      const y1 = Phaser.Math.Linear(horizon, height, t1);

      ground.fillStyle(COLORS.sand, 1);
      ground.fillTriangle(0, y0, cx - w0, y0, cx - w1, y1);
      ground.fillTriangle(cx + w0, y0, width, y0, cx + w1, y1);
      ground.fillTriangle(0, y0, cx - w1, y1, 0, y1);
      ground.fillTriangle(width, y0, width, y1, cx + w1, y1);

      ground.fillStyle(i % 2 ? COLORS.road : COLORS.roadAlt, 1);
      ground.fillTriangle(cx - w0, y0, cx + w0, y0, cx + w1, y1);
      ground.fillTriangle(cx - w0, y0, cx - w1, y1, cx + w1, y1);
    }

    this.laneLines = this.add.graphics().setDepth(3);
    const yTop = horizon + 8;
    const yBot = height - 8;
    const topHalf = 24 + width * 0.08;
    const botHalf = 24 + width * 0.4;
    this.laneLines.lineStyle(2, COLORS.stripeYellow, 0.55);
    this.laneLines.lineBetween(cx - topHalf * 0.33, yTop, cx - botHalf * 0.33, yBot);
    this.laneLines.lineBetween(cx + topHalf * 0.33, yTop, cx + botHalf * 0.33, yBot);

    this.stripes = this.add.graphics().setDepth(4);
  }

  updateStripes() {
    const { width } = this.scale;
    const cx = width / 2;
    this.stripes.clear();

    for (let i = 0; i < 10; i += 1) {
      const t = (i * 0.1 + this.stripeOffset) % 1;
      const y = Phaser.Math.Linear(this.horizonY, this.playerY, t);
      const half = 24 + t * width * 0.4;
      const stripeH = 8 + t * 18;
      this.stripes.fillStyle(i % 2 ? COLORS.stripeYellow : COLORS.stripe, 0.95);
      this.stripes.fillRect(cx - 4 - t * 4, y - stripeH / 2, 8 + t * 8, stripeH);
    }
  }

  progressFromY(y) {
    return Phaser.Math.Clamp((y - this.horizonY) / (this.playerY - this.horizonY), 0, 1.2);
  }

  scaleFromProgress(p) {
    return 0.22 + p * 0.78;
  }

  createPlayerCar(x, y) {
    const g = this.add.graphics();
    g.fillStyle(0xc68642, 1);
    g.fillRect(-24, -34, 48, 34);
    g.fillStyle(0x3b2f2f, 1);
    g.fillRect(-18, -30, 36, 12);
    g.fillStyle(0xff4444, 1);
    g.fillRect(-20, -10, 9, 5);
    g.fillRect(11, -10, 9, 5);
    g.fillStyle(0x222222, 1);
    g.fillRect(-26, -14, 5, 9);
    g.fillRect(21, -14, 5, 9);

    const car = this.add.container(x, y, [g]);
    car.setSize(52, 34);
    return car;
  }

  create() {
    ["cat-orange", "cat-gray", "cat-black", "treat"].forEach((key) => this.cropSprite(key));

    this.laneWidth = this.scale.width * 0.22;
    this.horizonY = this.scale.height * 0.32;
    this.playerY = this.scale.height * 0.84;
    this.currentLane = 0;
    this.speed = 280;
    this.distance = 0;
    this.score = 0;
    this.treats = 0;
    this.combo = 0;
    this.spawnMs = 900;
    this.spawnTimer = 0;
    this.stripeOffset = 0;
    this.running = true;
    this.obstacles = [];
    this.nearMissCooldown = 0;
    this.inputReadyAt = this.time.now + 200;
    this.catKeys = ["cat-orange", "cat-gray", "cat-black"];

    this.bg = null;
    this.road = null;

    this.buildStaticWorld();
    this.player = this.createPlayerCar(this.laneX(0), this.playerY);
    this.player.setDepth(this.renderDepth(this.playerY + 2));

    this.createHud();
    this.registerInput();
    this.updateStripes();
  }

  laneX(lane) {
    return this.scale.width / 2 + lane * this.laneWidth;
  }

  createHud() {
    const style = {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "18px",
      color: "#3b1f0f",
      fontStyle: "bold",
    };

    this.add.rectangle(16, 16, 280, 92, COLORS.ui).setOrigin(0).setStrokeStyle(3, COLORS.uiBorder).setDepth(5000);
    this.scoreText = this.add.text(28, 24, "Score 0", style).setDepth(5001);
    this.comboText = this.add.text(28, 48, "Combo x1", style).setDepth(5001);
    this.speedText = this.add.text(28, 72, "Speed 0", style).setDepth(5001);
    this.add.text(this.scale.width - 16, 24, `Best ${localStorage.getItem(HIGH_SCORE_KEY) || 0}`, style)
      .setOrigin(1, 0).setDepth(5001);
  }

  registerInput() {
    if (this.input.keyboard) {
      this.keys = this.input.keyboard.addKeys({
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        a: Phaser.Input.Keyboard.KeyCodes.A,
        d: Phaser.Input.Keyboard.KeyCodes.D,
      });
    }

    this.input.on("pointerdown", (pointer) => {
      if (!this.running || this.time.now < this.inputReadyAt) return;
      this.shiftLane(pointer.worldX < this.scale.width / 2 ? -1 : 1);
    });
  }

  shiftLane(dir) {
    if (!this.running) return;
    const next = Phaser.Math.Clamp(this.currentLane + dir, -1, 1);
    if (next === this.currentLane) return;
    this.currentLane = next;
    this.tweens.add({
      targets: this.player,
      x: this.laneX(next),
      duration: 120,
      ease: "Quad.easeOut",
    });
  }

  spawnObstacle() {
    const lane = Phaser.Utils.Array.GetRandom(LANES);
    const roll = Math.random();
    let kind = roll < 0.58 ? "cat" : roll < 0.82 ? "treat" : "cactus";

    const item = { kind, lane, y: this.horizonY + 16, sprite: null, cactus: null, passed: false };

    if (kind === "cactus") {
      item.lane = lane === 0 ? (Math.random() < 0.5 ? -1 : 1) : lane;
      item.cactus = this.add.graphics().setDepth(this.renderDepth(item.y));
      this.obstacles.push(item);
      return;
    }

    const texture = kind === "cat" ? Phaser.Utils.Array.GetRandom(this.catKeys) : "treat";
    item.sprite = this.add.image(this.laneX(lane), item.y, texture, CROP_FRAME)
      .setOrigin(0.5, 0.92);
    this.obstacles.push(item);
  }

  update(_time, delta) {
    if (!this.running) return;

    const dt = delta / 1000;
    this.distance += this.speed * dt;
    this.speed = Phaser.Math.Clamp(280 + this.distance * 0.08, 280, 720);
    this.spawnTimer += delta;
    this.stripeOffset = (this.stripeOffset + this.speed * dt * 0.0018) % 1;
    this.nearMissCooldown = Math.max(0, this.nearMissCooldown - delta);

    if (this.spawnTimer >= this.spawnMs) {
      this.spawnObstacle();
      this.spawnTimer = 0;
      this.spawnMs = Phaser.Math.Clamp(900 - this.distance * 0.05, 380, 900);
    }

    if (this.keys) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.left) || Phaser.Input.Keyboard.JustDown(this.keys.a)) {
        this.shiftLane(-1);
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.right) || Phaser.Input.Keyboard.JustDown(this.keys.d)) {
        this.shiftLane(1);
      }
    }

    this.updateStripes();
    this.updateObstacles(dt);
    this.updateHud();
  }

  drawCactus(g, x, y, scale) {
    const s = 52 * scale;
    g.clear();
    g.fillStyle(COLORS.cactus, 1);
    g.fillRect(x - s * 0.1, y - s, s * 0.22, s);
    g.fillRect(x - s * 0.35, y - s * 0.65, s * 0.22, s * 0.45);
    g.fillRect(x + s * 0.18, y - s * 0.6, s * 0.22, s * 0.4);
  }

  updateObstacles(dt) {
    const moveSpeed = (this.speed / 720) * this.scale.height * 0.55;

    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const o = this.obstacles[i];
      const progress = this.progressFromY(o.y);
      o.y += moveSpeed * dt * (0.35 + progress * 0.85);
      const x = this.laneX(o.lane);
      const scale = this.scaleFromProgress(progress);
      const depth = this.renderDepth(o.y);

      if (o.kind === "cactus" && o.cactus) {
        this.drawCactus(o.cactus, x, o.y, scale * 0.9);
        o.cactus.setDepth(depth);
      } else if (o.sprite) {
        const maxSize = o.kind === "treat" ? 40 : 110;
        const size = maxSize * scale;
        o.sprite.setPosition(x, o.y);
        o.sprite.setDisplaySize(size, size);
        o.sprite.setDepth(depth);
      }

      if (o.kind === "treat" && o.sprite && o.y > this.playerY - 70 && o.y < this.playerY + 10 && o.lane === this.currentLane) {
        this.collectTreat(o, x, o.y);
        this.obstacles.splice(i, 1);
        continue;
      }

      if (!o.passed && o.y > this.playerY - 28) {
        o.passed = true;
        if (o.kind === "cat" && o.lane === this.currentLane) {
          this.crash("Bonked a lazy fat cat!");
          return;
        }
        if (o.kind === "cactus" && o.lane === this.currentLane) {
          this.crash("Cactus crunch!");
          return;
        }
        if (o.kind === "cat" && o.lane !== this.currentLane && this.nearMissCooldown <= 0) {
          this.nearMissBonus();
        }
        if (o.kind === "treat" && o.lane !== this.currentLane) {
          this.breakCombo();
        }
      }

      if (o.y > this.scale.height + 40) {
        o.sprite?.destroy();
        o.cactus?.destroy();
        this.obstacles.splice(i, 1);
      }
    }

    this.player.setDepth(this.renderDepth(this.playerY + 2));
  }

  collectTreat(o, x, y) {
    o.sprite.destroy();
    this.treats += 1;
    this.combo += 1;
    const bonus = 100 * this.combo;
    this.score += bonus + Math.floor(this.speed * 0.05);
    this.floatText(x, y - 40, `+${bonus} x${this.combo}`, "#f9844a");
    this.tweens.add({ targets: this.player, scale: 0.92, duration: 80, yoyo: true });
  }

  nearMissBonus() {
    this.nearMissCooldown = 500;
    this.score += 25;
    this.floatText(this.player.x, this.player.y - 60, "NEAR MISS +25", "#2d6a4f");
  }

  breakCombo() {
    if (this.combo > 1) this.floatText(this.player.x, this.player.y - 50, "Combo broken", "#9c4202");
    this.combo = 0;
  }

  floatText(x, y, message, color) {
    const t = this.add.text(x, y, message, {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "18px",
      color,
      fontStyle: "bold",
      stroke: "#ffffff",
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(5002);

    this.tweens.add({
      targets: t,
      y: y - 40,
      alpha: 0,
      duration: 700,
      onComplete: () => t.destroy(),
    });
  }

  updateHud() {
    this.scoreText.setText(`Score ${Math.floor(this.score + this.distance * 0.2)}`);
    this.comboText.setText(`Combo x${Math.max(1, this.combo)} · Treats ${this.treats}`);
    this.speedText.setText(`Speed ${Math.floor(this.speed)}`);
  }

  crash(reason) {
    if (!this.running) return;
    this.running = false;

    const finalScore = Math.floor(this.score + this.distance * 0.2);
    const high = Number(localStorage.getItem(HIGH_SCORE_KEY) || 0);
    const newHigh = Math.max(high, finalScore);
    if (finalScore > high) localStorage.setItem(HIGH_SCORE_KEY, String(finalScore));

    this.cameras.main.shake(250, 0.015);
    this.time.delayedCall(450, () => {
      this.scene.start("GameOverScene", {
        score: finalScore,
        treats: this.treats,
        reason,
        high: newHigh,
      });
    });
  }
}

class GameOverScene extends Phaser.Scene {
  constructor() {
    super("GameOverScene");
  }

  init(data) {
    this.final = data || { score: 0, treats: 0, reason: "Game over", high: 0 };
  }

  create() {
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.35);
    ui.showGameOver(this.final);
  }
}

function bootPhaser() {
  const fallback = document.getElementById("boot-fallback");
  if (typeof Phaser === "undefined") {
    if (fallback) fallback.textContent = "Phaser failed to load. Run: python3 serve.py";
    return;
  }

  ui.init();

  phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game-container",
    width: 480,
    height: 800,
    backgroundColor: COLORS.sky,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, ErrorScene, MenuScene, GameScene, GameOverScene],
  });
}

window.addEventListener("load", bootPhaser);
