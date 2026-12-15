// Pre-submission checks for things App Review rejects. Run: npm run check
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "web");
const problems = [];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const ours = walk(web).filter((f) => !f.includes(`${join("web", "lib")}`));
const textFiles = ours.filter((f) => /\.(html|css|js)$/.test(f));

// 1. Fully offline: no remote URLs in our code (Phaser's own source is excluded).
for (const f of textFiles) {
  const src = readFileSync(f, "utf8");
  const remote = src.match(/(src|href)\s*=\s*["']https?:\/\//g) || src.match(/fetch\(\s*["']https?:/g);
  if (remote) problems.push(`${f}: loads something from the internet (${remote[0]})`);
}

// 2. No placeholder / beta wording visible to players (guideline 2.1 / 2.3).
const html = readFileSync(join(web, "index.html"), "utf8");
for (const word of ["lorem", "TODO", "beta", "test build", "coming soon", "placeholder", "localhost", "serve.py"]) {
  if (html.toLowerCase().includes(word.toLowerCase())) problems.push(`index.html contains "${word}"`);
}

// 3. Every script and stylesheet referenced by index.html exists.
for (const m of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) {
  if (!existsSync(join(web, m[1]))) problems.push(`index.html references missing file ${m[1]}`);
}

// 4. iOS project settings.
const plistPath = join(root, "ios/App/App/Info.plist");
if (existsSync(plistPath)) {
  const plist = readFileSync(plistPath, "utf8");
  if (/LandscapeLeft|LandscapeRight|PortraitUpsideDown/.test(plist)) problems.push("Info.plist allows non-portrait orientations");
  if (!plist.includes("ITSAppUsesNonExemptEncryption")) problems.push("Info.plist is missing ITSAppUsesNonExemptEncryption");
  if (!existsSync(join(root, "ios/App/App/PrivacyInfo.xcprivacy"))) problems.push("PrivacyInfo.xcprivacy is missing");
  const pbx = readFileSync(join(root, "ios/App/App.xcodeproj/project.pbxproj"), "utf8");
  if (!pbx.includes("PrivacyInfo.xcprivacy in Resources")) problems.push("PrivacyInfo.xcprivacy is not in the app target's resources");
  if (/TARGETED_DEVICE_FAMILY = "1,2"/.test(pbx)) problems.push("iPad is enabled but the game is designed for iPhone only");
  const versionInPbx = (pbx.match(/MARKETING_VERSION = ([^;]+);/) || [])[1];
  const versionInGame = (html.match(/id="app-version">([^<]+)</) || [])[1];
  if (versionInPbx && versionInGame && versionInPbx !== versionInGame) {
    problems.push(`Version mismatch: Xcode ${versionInPbx}, game settings screen ${versionInGame}`);
  }
  const cfg = JSON.parse(readFileSync(join(root, "capacitor.config.json"), "utf8"));
  if (cfg.appId.startsWith("com.yourname")) {
    console.warn(`warning: capacitor.config.json appId is still the placeholder "${cfg.appId}". Set your own bundle ID before archiving.`);
  }
} else {
  problems.push("ios/ project not found: run npx cap add ios");
}

if (problems.length) {
  console.error("Pre-submission check failed:\n - " + problems.join("\n - "));
  process.exit(1);
}
console.log("Pre-submission check passed.");
