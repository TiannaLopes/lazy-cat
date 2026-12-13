// Renders the app icon, launch screen and App Store screenshots from the
// game's own procedural art. Needs Playwright with Chromium:
//   npm run serve   (in another terminal)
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

const browser = await chromium.launch();

// App Store icons must not have an alpha channel: write an RGB PNG by hand.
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
  ihdr[9] = 2; // truecolour, no alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function bootPage(opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(URL);
  await page.waitForFunction(() => window.lazyCatGame && window.lazyCatGame.scene.getScene("WorldScene")?.player);
  return { ctx, page };
}

/* ---------- icon + splash ---------- */
{
  const { ctx, page } = await bootPage({ viewport: { width: 400, height: 800 } });
  const out = await page.evaluate(() => {
    const scene = lazyCatGame.scene.getScene("WorldScene");
    const skin = Progress.skin("ginger");
    Art.bakePlayer(scene, skin, 8);
    const catImg = scene.textures.get("player-ginger").getSourceImage();

    function backdrop(ctx, w, h, horizon) {
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, "#5fb4d9");
      sky.addColorStop(1, "#bfe6f2");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizon);
      ctx.fillStyle = "#e8c170";
      ctx.fillRect(0, horizon, w, h - horizon);
      ctx.fillStyle = "#4f4a52";
      ctx.beginPath();
      ctx.moveTo(w / 2 - w * 0.03, horizon);
      ctx.lineTo(w / 2 + w * 0.03, horizon);
      ctx.lineTo(w / 2 + w * 0.62, h);
      ctx.lineTo(w / 2 - w * 0.62, h);
      ctx.closePath();
      ctx.fill();
    }

    // Icon: 1024 x 1024, opaque.
    const ic = document.createElement("canvas");
    ic.width = 1024;
    ic.height = 1024;
    const c = ic.getContext("2d");
    backdrop(c, 1024, 1024, 560);
    c.fillStyle = "rgba(255,232,163,0.6)";
    c.beginPath(); c.arc(790, 230, 150, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#ffd166";
    c.beginPath(); c.arc(790, 230, 105, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#d08c4a";
    c.beginPath(); c.moveTo(0, 560); c.lineTo(40, 420); c.lineTo(300, 420); c.lineTo(360, 560); c.fill();
    const cw = 760;
    const ch = cw * (catImg.height / catImg.width);
    c.drawImage(catImg, (1024 - cw) / 2, 1024 - ch - 20, cw, ch);

    // Splash: 2732 x 2732, content kept in the middle third so any phone crop shows it.
    const sp = document.createElement("canvas");
    sp.width = 2732;
    sp.height = 2732;
    const s = sp.getContext("2d");
    backdrop(s, 2732, 2732, 1500);
    const sw = 620;
    const sh = sw * (catImg.height / catImg.width);
    s.drawImage(catImg, (2732 - sw) / 2, 1366 - sh / 2 + 120, sw, sh);
    s.textAlign = "center";
    s.lineJoin = "round";
    s.font = '900 190px ui-rounded, "Avenir Next", "Trebuchet MS", sans-serif';
    s.lineWidth = 28;
    s.strokeStyle = "#fff8f0";
    s.fillStyle = "#c2410c";
    s.strokeText("Lazy Fat Cat", 1366, 1050);
    s.fillText("Lazy Fat Cat", 1366, 1050);
    const bytes = ic.getContext("2d").getImageData(0, 0, 1024, 1024).data;
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { icon: btoa(bin), splash: sp.toDataURL("image/png").split(",")[1] };
  });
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
 * Recommended: large display (1320 x 2868).
 */
const SIZES = [
  { name: "iphone-medium-1206x2622", width: 402, height: 874 },
  { name: "iphone-large-1320x2868", width: 440, height: 956 },
];
for (const size of SIZES) {
  const { ctx, page } = await bootPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.evaluate(() => {
    Object.assign(Save.data, { best: 12840, totalRuns: 12, totalFish: 260, bestCombo: 5, tutorialDone: true });
    Save.data.daily = { date: Save.todayKey(), best: 6420 };
    Save.data.unlockedSkins = ["ginger", "midnight", "smokey", "snowball", "calico"];
    Save.data.achievements = { first_run: "x", fish_10: "x", combo_5: "x", near_10: "x" };
    Save.persist();
  });
  await page.reload();
  await page.waitForFunction(() => window.lazyCatGame && window.lazyCatGame.scene.getScene("WorldScene")?.player);
  await page.waitForTimeout(800);
  const dir = join(root, "store/screenshots", size.name);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, "1-menu.png") });

  await page.tap("#start-btn");
  await page.evaluate(() => {
    const w = lazyCatGame.scene.getScene("WorldScene");
    w.elapsed = 40;
    w.score = 3120;
    w.fish = 18;
    w.combo = 12;
    w.multiplier = 3;
    w.magnetUntil = 48;
    w.rowAcc = -99; // hold random spawns so the shot is composed
    w.addObstacle("cat", 1, { t: 0.82 });
    w.addObstacle("cat", -1, { t: 0.55 });
    w.addObstacle("cactus", 0, { t: 0.32 });
    w.addObstacle("fish", 0, { t: 0.62 });
    w.addObstacle("fish", 0, { t: 0.7 });
    w.addObstacle("tumbleweed", 1, { t: 0.2 });
    w.speed = 0.0001;
  });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(dir, "2-play.png") });
  await page.evaluate(() => {
    const w = lazyCatGame.scene.getScene("WorldScene");
    w.shieldUntil = w.elapsed + 10;
    w.magnetUntil = 0;
    w.obstacles.forEach((o) => w.release(o.img));
    w.obstacles.length = 0;
    w.addObstacle("box", -1, { t: 0.7 });
    w.addObstacle("catnip", 1, { t: 0.45 });
    w.addObstacle("cat", 0, { t: 0.3 });
    w.addObstacle("cat", 1, { t: 0.18 });
    w.currentLane = 0;
  });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(dir, "3-powerups.png") });
  await page.tap("#pause-btn");
  await page.tap("#pause-home-btn");
  await page.waitForTimeout(500);
  await page.tap("#skins-btn");
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(dir, "4-cats.png") });
  await page.tap("#skins-panel .back-btn");
  await page.tap("#trophies-btn");
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(dir, "5-trophies.png") });
  await ctx.close();
}

await browser.close();
console.log("Wrote resources/icon.png, resources/splash.png (copied into the Xcode asset catalog) and store/screenshots/*.png");
