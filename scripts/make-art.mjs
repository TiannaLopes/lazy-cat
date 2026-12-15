// Renders the app icon, launch screen and App Store screenshots from the
// game's own art. Needs Playwright with Chromium:
//   npm run serve                     (in another terminal)
//   npx playwright install chromium   (first time only)
//   node scripts/make-art.mjs
import { createRequire } from "node:module";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const URL = process.env.GAME_URL || "http://localhost:8080";

// App Store icons and screenshots must not have an alpha channel: write RGB PNGs by hand.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function rgbPng(width, height, rgba) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x += 1) {
      const si = (y * width + x) * 4;
      const di = y * (width * 3 + 1) + 1 + x * 3;
      raw[di] = rgba[si];
      raw[di + 1] = rgba[si + 1];
      raw[di + 2] = rgba[si + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const browser = await chromium.launch();

async function bootPage(opts, setup) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(URL);
  await page.waitForFunction(() => window.lazyCatGame && window.lazyCatGame.scene.getScene("WorldScene")?.player);
  if (setup) {
    await page.evaluate(setup);
    await page.reload();
    await page.waitForFunction(() => window.lazyCatGame && window.lazyCatGame.scene.getScene("WorldScene")?.player);
  }
  await page.waitForTimeout(900);
  return { ctx, page };
}

/** Reads a canvas from the page as raw RGBA, base64. */
const READ_RGBA = `(cv) => {
  const bytes = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}`;

/* ---------- icon + splash ---------- */
{
  const { ctx, page } = await bootPage({ viewport: { width: 400, height: 800 } });
  const out = await page.evaluate((readSrc) => {
    const read = eval(readSrc);
    const geo = { W: 1024, H: 1024, hy: 470, topHW: 26, botHW: 560 };
    const bg = Art.paintBackdropCanvas(geo, "day");

    const ic = document.createElement("canvas");
    ic.width = 1024;
    ic.height = 1024;
    const c = ic.getContext("2d");
    c.drawImage(bg, 0, 0);
    const loaf = Art.paintLoafCanvas("ginger", 7);
    const lw = 860;
    const lh = lw * (loaf.height / loaf.width);
    c.drawImage(loaf, (1024 - lw) / 2, 1024 - lh + 10, lw, lh);
    // Zzz
    c.font = '700 150px Fredoka, sans-serif';
    c.textAlign = "center";
    c.lineJoin = "round";
    c.lineWidth = 26;
    c.strokeStyle = "#ffffff";
    c.fillStyle = "#6c63ff";
    [[790, 330, 1], [880, 210, 0.7]].forEach(([x, y, s]) => {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      c.rotate(-0.2);
      c.strokeText("Z", 0, 0);
      c.fillText("Z", 0, 0);
      c.restore();
    });

    const sp = document.createElement("canvas");
    sp.width = 2732;
    sp.height = 2732;
    const s = sp.getContext("2d");
    s.drawImage(Art.paintBackdropCanvas({ W: 2732, H: 2732, hy: 1250, topHW: 40, botHW: 1500 }, "day"), 0, 0);
    const player = Art.paintPlayerCanvas("ginger", "none", "sky", 6);
    const pw = 620;
    const ph = pw * (player.height / player.width);
    s.drawImage(player, (2732 - pw) / 2, 1980 - ph, pw, ph);
    s.textAlign = "center";
    s.lineJoin = "round";
    const title = (text, y, size, fill) => {
      s.font = `700 ${size}px Fredoka, sans-serif`;
      s.lineWidth = size * 0.16;
      s.strokeStyle = "#3a2216";
      s.fillStyle = "#3a2216";
      s.fillText(text, 1366, y + size * 0.08);
      s.strokeText(text, 1366, y);
      const g = s.createLinearGradient(0, y - size, 0, y);
      fill.forEach(([stop, col]) => g.addColorStop(stop, col));
      s.fillStyle = g;
      s.fillText(text, 1366, y);
    };
    title("Lazy", 930, 170, [[0, "#ffffff"], [1, "#ffd9b8"]]);
    title("Fat Cat", 1150, 250, [[0, "#fff1a8"], [0.5, "#ffc22e"], [1, "#ff8a1f"]]);
    return { icon: read(ic), splash: sp.toDataURL("image/png").split(",")[1] };
  }, READ_RGBA);
  mkdirSync(join(root, "resources"), { recursive: true });
  writeFileSync(join(root, "resources/icon.png"), rgbPng(1024, 1024, Buffer.from(out.icon, "base64")));
  writeFileSync(join(root, "resources/splash.png"), Buffer.from(out.splash, "base64"));
  const xc = join(root, "ios/App/App/Assets.xcassets");
  copyFileSync(join(root, "resources/icon.png"), join(xc, "AppIcon.appiconset/AppIcon-512@2x.png"));
  ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"].forEach((f) =>
    copyFileSync(join(root, "resources/splash.png"), join(xc, "Splash.imageset", f)));
  await ctx.close();
}

/* ---------- App Store screenshots ----------
 * Required: iPhone with Dynamic Island, medium display (1206 x 2622).
 * Also made: large display (1320 x 2868).
 * Each is a captioned marketing frame around a real in-game capture.
 */
const SIZES = [
  { name: "iphone-medium-1206x2622", W: 1206, H: 2622 },
  { name: "iphone-large-1320x2868", W: 1320, H: 2868 },
];

const SHOTS = [
  { id: "1-title", caption: ["Skate past", "sleepy chonks!"], bg: ["#4fa8dc", "#9ad8f2"] },
  { id: "2-play", caption: ["Dodge. Dash.", "Grab the fish!"], bg: ["#ff9a4d", "#ffd27a"] },
  { id: "3-levels", caption: ["24 levels,", "3 boss rides"], bg: ["#e8590c", "#ffc078"] },
  { id: "4-sunset", caption: ["Beware: smug cats", "on robot vacuums"], bg: ["#7b4bb7", "#f2777a"] },
  { id: "5-night", caption: ["Chase laser dots", "till the stars come out"], bg: ["#1d2a63", "#4a5fa8"] },
  { id: "6-wardrobe", caption: ["Win hats", "& skateboards"], bg: ["#2b9348", "#8ce99a"] },
  { id: "7-missions", caption: ["Daily missions", "& treats"], bg: ["#f08c00", "#ffd43b"] },
];

async function captureRaw() {
  // Game captures at 3x of a 402 x 874 phone; they are scaled into each frame.
  const setup = () => {
    Object.assign(Save.data, { best: 12840, totalRuns: 14, totalFish: 260, bestCombo: 5, tutorialDone: true, wallet: 640, missionsDone: 4 });
    Save.data.lastTreat = Save.todayKey();
    Save.data.streak = 3;
    Save.data.daily = { date: Save.todayKey(), best: 6420 };
    Save.data.unlockedSkins = ["ginger", "midnight", "smokey", "snowball", "calico", "tux"];
    Save.data.ownedHats = ["none", "scarf", "cowboy", "bow", "headphones"];
    Save.data.ownedBoards = ["sky", "cherry", "mint"];
    Save.data.selectedHat = "cowboy";
    Save.data.selectedBoard = "cherry";
    Save.data.achievements = { first_run: "x", fish_10: "x", combo_5: "x", near_10: "x", shield_save: "x" };
    Save.data.missionsSeen = Save.todayKey();
    const stars = [3, 3, 2, 3, 3, 2, 3, 3, 1, 3, 2, 3];
    stars.forEach((n, i) => { Save.data.levelStars[i + 1] = n; });
    Save.data.ownedHats.push("cucumber");
    Save.data.ownedBoards.push("pickle");
    Save.persist();
  };
  const { ctx, page } = await bootPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, setup);
  const shots = {};
  const grab = async (id) => {
    shots[id] = (await page.screenshot({ type: "png" })).toString("base64");
  };
  await grab("1-title");

  await page.tap("#start-btn", { force: true });
  await page.waitForTimeout(400);
  const stage = async (fn, arg) => {
    await page.evaluate(() => lazyCatGame.scene.getScene("WorldScene").scene.resume());
    await page.evaluate(fn, arg);
    await page.waitForTimeout(350);
    await page.evaluate(() => lazyCatGame.scene.getScene("WorldScene").scene.pause());
    await page.waitForTimeout(150);
  };
  const compose = (cfg) => {
    const w = lazyCatGame.scene.getScene("WorldScene");
    w.obstacles.forEach((o) => w.releaseObstacle(o));
    w.obstacles.length = 0;
    w.elapsed = cfg.elapsed;
    w.score = cfg.score;
    w.fish = cfg.fish;
    w.combo = cfg.combo;
    w.multiplier = cfg.mult;
    w.rowAcc = -99;
    w.magnetUntil = cfg.magnet ? cfg.elapsed + 5 : 0;
    w.shieldUntil = cfg.shield ? cfg.elapsed + 8 : 0;
    w.zoomUntil = cfg.zoom ? cfg.elapsed + 4 : 0;
    w.currentLane = 0;
    w.player.x = w.laneX(0, w.playerY);
    cfg.items.forEach(([kind, lane, t, extra]) => w.addObstacle(kind, lane, { t, ...(extra || {}) }));
    if (cfg.think) w.think(cfg.think);
  };
  await stage(compose, {
    elapsed: 75, score: 3120, fish: 18, combo: 12, mult: 3,
    items: [["cat", 1, 0.84], ["cucumber", -1, 0.62], ["cactus", 1, 0.4], ["fish", 0, 0.6], ["fish", 0, 0.68], ["fish", 0, 0.76], ["tumbleweed", -1, 0.22, { from: 0 }], ["cat", 0, 0.14]],
  });
  await grab("2-play");

  const home = async () => {
    await page.evaluate(() => {
      lazyCatGame.scene.getScene("WorldScene").scene.resume();
      UI.goHome();
    });
    await page.waitForTimeout(700);
  };
  await home();
  await page.tap("#adventure-btn", { force: true });
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector("#levels-panel").scrollTo(0, 0));
  await page.waitForTimeout(200);
  await grab("3-levels");

  await page.evaluate(() => UI.startRun(false, 13));
  await page.waitForTimeout(2200);
  await stage(compose, {
    elapsed: 31, score: 4980, fish: 21, combo: 9, mult: 2, shield: true,
    items: [["vacuum", 1, 0.66, { from: 0 }], ["cat", -1, 0.7], ["fish", 0, 0.58], ["fish", 0, 0.66], ["vacuum", -1, 0.36, { from: 0 }], ["catnip", 1, 0.3], ["cat", 0, 0.18]],
  });
  await page.evaluate(() => { const w = lazyCatGame.scene.getScene("WorldScene"); w.paws = 2; w.lastHud = {}; w.updateHud(); });
  await grab("4-sunset");

  await home();
  await page.tap("#start-btn", { force: true });
  await page.waitForTimeout(400);
  await stage(compose, {
    elapsed: 150, score: 16420, fish: 63, combo: 8, mult: 2,
    think: "Judging you. Lovingly.",
    items: [["cat", 1, 0.72], ["laser", 0, 0.6], ["mega", -1, 0.3, { lanes: [-1, 0] }], ["fish", 1, 0.5], ["fish", 1, 0.58], ["cactus", 1, 0.18]],
  });
  await grab("5-night");

  await home();
  await page.tap("#skins-btn");
  await page.tap('.tab[data-tab="hats"]');
  await page.waitForTimeout(600);
  await grab("6-wardrobe");
  await page.tap("#skins-panel .back-btn");
  await page.evaluate(() => {
    const list = Save.data.missions.list;
    list[0].progress = Math.ceil(Progress.missions()[0].target * 0.6);
    list[1].done = true;
    list[1].progress = Progress.missions()[1].target;
    Save.persist();
  });
  await page.tap("#missions-btn");
  await page.waitForTimeout(600);
  await grab("7-missions");
  await ctx.close();
  return shots;
}

const raw = await captureRaw();

{
  const ctx = await browser.newContext({ viewport: { width: 400, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(URL);
  await page.waitForFunction(() => document.fonts && window.lazyCatGame);
  await page.evaluate(() => document.fonts.load("700 40px Fredoka"));
  for (const size of SIZES) {
    const dir = join(root, "store/screenshots", size.name);
    mkdirSync(dir, { recursive: true });
    for (const shot of SHOTS) {
      const b64 = await page.evaluate(async ({ size, shot, img, readSrc }) => {
        const read = eval(readSrc);
        const { W, H } = size;
        const cv = document.createElement("canvas");
        cv.width = W;
        cv.height = H;
        const x = cv.getContext("2d");
        const g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, shot.bg[0]);
        g.addColorStop(1, shot.bg[1]);
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
        // soft rays
        x.save();
        x.translate(W / 2, H * 0.12);
        x.fillStyle = "rgba(255,255,255,0.08)";
        for (let i = 0; i < 12; i += 1) {
          x.rotate((Math.PI * 2) / 12);
          x.beginPath();
          x.moveTo(0, 0);
          x.lineTo(-W * 0.12, -H);
          x.lineTo(W * 0.12, -H);
          x.fill();
        }
        x.restore();
        // caption
        x.textAlign = "center";
        x.lineJoin = "round";
        const fs = W * 0.098;
        shot.caption.forEach((line, i) => {
          const y = H * 0.085 + i * fs * 1.08;
          x.font = `700 ${fs}px Fredoka, sans-serif`;
          x.lineWidth = fs * 0.18;
          x.strokeStyle = "#3a2216";
          x.fillStyle = "#3a2216";
          x.fillText(line, W / 2, y + fs * 0.07);
          x.strokeText(line, W / 2, y);
          x.fillStyle = i === 0 ? "#ffffff" : "#ffe066";
          x.fillText(line, W / 2, y);
        });
        // device frame
        const im = new Image();
        im.src = `data:image/png;base64,${img}`;
        await im.decode();
        const top = H * 0.2;
        const dh = H - top - H * 0.035;
        const dw = dh * (im.width / im.height);
        const dx = (W - dw) / 2;
        const r = dw * 0.1;
        const pad = dw * 0.028;
        x.save();
        x.shadowColor = "rgba(40,20,10,0.45)";
        x.shadowBlur = W * 0.04;
        x.shadowOffsetY = W * 0.015;
        x.fillStyle = "#1f1a24";
        x.beginPath();
        x.roundRect(dx - pad, top - pad, dw + pad * 2, dh + pad * 2, r + pad);
        x.fill();
        x.restore();
        x.save();
        x.beginPath();
        x.roundRect(dx, top, dw, dh, r);
        x.clip();
        x.drawImage(im, dx, top, dw, dh);
        x.restore();
        return read(cv);
      }, { size, shot, img: raw[shot.id], readSrc: READ_RGBA });
      writeFileSync(join(dir, `${shot.id}.png`), rgbPng(size.W, size.H, Buffer.from(b64, "base64")));
    }
  }
  await ctx.close();
}

await browser.close();
console.log("Wrote resources/icon.png, resources/splash.png (copied into the Xcode asset catalog) and store/screenshots/*/*.png");
