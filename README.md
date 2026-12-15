# Lazy Fat Cat: Desert Dash

A free arcade lane runner for iPhone. You ride a skateboard down a desert highway, dodge chonky cats napping in the road, grab fish to build a combo multiplier, and unlock new cats by playing.

- Built with **Phaser 3.80.1**, bundled locally in `web/lib/` (no CDN, works fully offline)
- Plain JavaScript, no bundler or build step
- Wrapped as a native iOS app with **Capacitor 9**
- All art is drawn by the game's own code and all sound is synthesised live, so there are no third-party assets to license (see [CREDITS.md](CREDITS.md))
- No ads, no in-app purchases, no tracking, no network access. Progress is saved on the device.

## Play it in a browser

```bash
python3 serve.py          # or: npm run serve
```

Open **http://localhost:8080**. Use a phone-sized window (or your browser's device mode) for the intended layout.

## Controls

- **Tap** the left or right side of the screen to change lanes (or switch to **Swipe** in Settings)
- Keyboard: **← →** or **A / D**, **P** or **Esc** to pause
- The game pauses itself when the app goes to the background

## What's in the game

- **Levels**: 24 levels in 3 worlds (day, sunset, night), each a ride to a "nap spot" finish. 3 paws (lives) per level, up to 3 stars (finish, fish goal, no paws lost), and boss levels 8, 16 and 24. Level data lives in `web/js/progress.js`.
- **Endless**: rising speed with new hazards over time and the day → sunset → night cycle; best and daily best scores.
- Hazards: napping cats, two-lane Mega Chonks, cacti, tumbleweeds, cucumbers, and cats riding robot vacuums that change lanes. Laser dots dart between lanes for bonus points.
- Fish combo multiplier up to x5, near-miss bonus, power-ups (box shield, catnip magnet, Zoomies).
- Fish wallet and wardrobe: 9 cats, hats and boards bought with fish, plus star-prize items unlocked by level stars.
- Daily missions, daily treat streak, 19 trophies, cat "thoughts" during runs.
- Accessibility: Chill mode, hazard rings, VoiceOver labels and announcements, reduce motion, 44pt touch targets.

## Project layout

```
lazy-cat/
├── web/                     # the game (Capacitor webDir)
│   ├── index.html           # menus are real HTML buttons (VoiceOver friendly)
│   ├── css/style.css
│   ├── js/
│   │   ├── main.js          # boot, sizing, app lifecycle
│   │   ├── game.js          # WorldScene: road, spawning, scoring, tutorial, HUD
│   │   ├── art.js           # procedural textures (cats, fish, scenery)
│   │   ├── audio.js         # Web Audio sound effects and music
│   │   ├── ui.js            # menus, pause, game over, cats, trophies, settings
│   │   ├── progress.js      # cat unlocks and trophies
│   │   ├── storage.js       # save data in localStorage
│   │   ├── native.js        # Capacitor plugins (haptics, app state, status bar)
│   │   └── ads.js           # AdService stub (no ads in v1)
│   └── lib/phaser.min.js
├── ios/                     # Capacitor iOS project (open App.xcodeproj... via npx cap open ios)
├── resources/               # source icon and launch image
├── store/screenshots/       # App Store screenshots (medium and large iPhone)
├── docs/                    # privacy policy + support page (host these), ads-later notes
├── scripts/check.mjs        # pre-submission checks
├── scripts/make-art.mjs     # regenerates icon, launch image and screenshots
├── design/legacy-art/       # the original sprite and photo art (not shipped)
├── SUBMISSION.md            # App Store submission guide
└── CREDITS.md
```

## Building for iPhone

Needs a Mac with Xcode 27 or newer and Node.js 24 or newer. Full steps, store text and the review checklist are in [SUBMISSION.md](SUBMISSION.md).

```bash
npm install
npm run sync     # runs the checks, then copies web/ into the iOS project
npx cap open ios # opens Xcode
```

After any change in `web/`, run `npm run sync` again before building in Xcode.

## Regenerating the icon, launch screen and screenshots

```bash
npm run serve                       # in one terminal
npx playwright install chromium     # first time only
node scripts/make-art.mjs           # in another terminal
```

## Adding ads later

All ad calls go through `web/js/ads.js`. Read [docs/ADS-LATER.md](docs/ADS-LATER.md) first: adding ads changes the privacy manifest, the App Privacy answers and needs App Tracking Transparency.

## Inkscape MCP (optional, for editing SVG art in Cursor)

`.cursor/mcp.json` launches the [inkscape-mcp-server](https://github.com/jjjsood/inkscape-mcp-server) for this workspace. It needs `uv` and Inkscape installed, then enable the **inkscape** server under Cursor Settings → Tools & MCP. The SVGs it was used for now live in `design/legacy-art/`.
