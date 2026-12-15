# App Store submission guide

Everything that could be done in the repo is done. This file is the hand-off: the steps only you can do, the text to paste into App Store Connect, and the checklist to run on a real iPhone before you submit.

## 1. Steps only you can do

### One-time setup

1. **Join the Apple Developer Program** at https://developer.apple.com/programs/ (US$99 per year, the only real cost). Enrol as an individual unless you have a company; your legal name then shows as the seller.
2. **Get a Mac with Xcode 27 or newer** (Capacitor 9 needs it; Apple requires apps uploaded to be built with Xcode 26 or later and the iOS 26 SDK). Install **Node.js 24 or newer** from https://nodejs.org.
3. **Pick a bundle ID** you will keep forever, such as `com.<yourname>.lazyfatcat`. Put it in two places:
   - `capacitor.config.json` → `"appId"`
   - Xcode → App target → Signing & Capabilities → Bundle Identifier
4. **Fill in your support email.** Replace `SUPPORT_EMAIL` in `docs/privacy-policy.html` and `docs/support.html`.
5. **Host the privacy policy and support page** at public URLs. Easiest options:
   - GitHub Pages: repo Settings → Pages → deploy from branch `main`, folder `/docs`. URLs become `https://<user>.github.io/lazy-cat/privacy-policy.html` and `.../support.html`. (Pages on a private repo needs a paid GitHub plan; otherwise make a tiny public repo just for these two files.)
   - Or any free static host (Netlify, Cloudflare Pages).

### Build and upload

```bash
git clone https://github.com/TiannaLopes/lazy-cat.git
cd lazy-cat
npm install
npm run sync        # runs the pre-submission checks, then copies web/ into ios/
npx cap open ios    # opens the project in Xcode
```

In Xcode:

1. Select the **App** target → **Signing & Capabilities** → tick *Automatically manage signing* and choose your **Team**.
2. Plug in your iPhone, pick it as the run destination, press **Run** (⌘R). Go through the device checklist in section 4.
3. Set the destination to **Any iOS Device (arm64)**, then **Product → Archive**.
4. In the Organizer window: **Distribute App → App Store Connect → Upload**.
5. In App Store Connect → your app → **TestFlight**, add yourself as an internal tester and install the build from the TestFlight app. Play it for a few days.
6. When happy: **App Store** tab → fill in section 2 → **Add for Review** → **Submit**.

For each update: bump the version (Xcode → General → Version, and the `app-version` text in `web/index.html`; `npm run check` fails if they differ), raise Build by 1, `npm run sync`, archive, upload.

## 2. App Store Connect: what to enter

Create the app under **Apps → + → New App**: platform iOS, name below, primary language English (U.S.), your bundle ID, SKU `lazyfatcat001`, full access.

| Field | Value |
| --- | --- |
| Name (30 max) | `Lazy Fat Cat: Desert Dash` (if taken, try `Lazy Fat Cat Dash`) |
| Subtitle (30 max) | `Dodge napping cats, grab fish` |
| Category | Games → primary **Arcade**, secondary **Casual** |
| Price | Free (Pricing and Availability → Free, all countries) |
| In-App Purchases | None |
| Privacy Policy URL | your hosted `privacy-policy.html` |
| Support URL | your hosted `support.html` |
| Marketing URL | leave empty |
| Copyright | `2026 <your legal name>` |
| Version | 1.0.0 |

**Promotional text** (170 max)

> 24 levels of chonky cats, judgy cucumbers and smug cats on robot vacuums! Skate to the nap spot, earn 3 stars and win hats and boards. Free, no ads.

**Description**

> The desert highway is full of very lazy, very round cats, and they are NOT moving. Hop on your skateboard and weave between them!
>
> • 24 hand-made levels across 3 worlds, with boss rides like the Chonk Parade and the Vet Appointment
> • Earn up to 3 stars per level and unlock exclusive star-prize hats and boards
> • Endless mode for chasing high scores
> • Tap left or right (or swipe) to change lanes
> • Dodge napping cats, giant Mega Chonks, cacti, tumbleweeds, suspicious cucumbers and smug cats riding robot vacuums
> • Chase darting laser dots for bonus points (you will not catch them. You will try.)
> • Grab fish in a row to build your multiplier up to x5
> • Box shields, catnip magnets and Zoomies dashes that smash through anything
> • Ride from sunny noon through a golden sunset into a starry night
> • Spend the fish you collect on hats and skateboards, all earned by playing
> • Unlock 9 cats, from Midnight and Snowball to Sir Chonkington and the Duchess
> • 3 new daily missions every day, a daily treat streak, and 19 trophies
> • Short tutorial, quick runs, perfect for a coffee break
>
> Free, with no ads, no in-app purchases, no accounts and no tracking. Works offline. Includes Chill mode (slower roads and extra lives), hazard rings that mark every obstacle, VoiceOver support, sound and vibration toggles, and a reduce-motion option.

**Keywords** (100 max, comma separated, no spaces needed)

```
cat,cats,runner,arcade,levels,dodge,kitty,casual,skateboard,fish,cute,offline,chonk,cucumber,funny
```

**What's New** (for 1.0.0 you can leave it empty)

### Screenshots

Upload from `store/screenshots/`:

- **iPhone with Dynamic Island, medium display** (required): `iphone-medium-1206x2622/` 1 to 7
- **iPhone with Dynamic Island, large display**: `iphone-large-1320x2868/` 1 to 7

Order: 1 title, 2 gameplay, 3 level map, 4 sunset level with robot vacuums, 5 night ride with a laser dot, 6 wardrobe, 7 daily missions. Each is a real in-game capture inside a captioned marketing frame; the captions only describe features that are in the game. You can regenerate them with `node scripts/make-art.mjs` (see README). No iPad screenshots are needed because the app is iPhone-only.

### App Privacy

App Store Connect → App Privacy → Get Started:

- *Do you or your third-party partners collect data from this app?* → **No, we do not collect data from this app.**
- Result shown on the store: **Data Not Collected**.

### Age rating

Answer **None / No** to every question (violence, fear, gambling, contests, mature themes, medical, user-generated content, messaging, web access, in-app controls). Expected result: **4+**. The only "violence" is a cartoon bump with no injury; if you prefer to be cautious, *Cartoon or Fantasy Violence: Infrequent/Mild* still gives 4+ or 9+ depending on region.

### Export compliance

Already answered in the build: `ITSAppUsesNonExemptEncryption = NO` in Info.plist (the app uses no encryption), so App Store Connect won't ask.

### App Review information

- Sign-in required: **No**
- Contact: your name, phone, email
- Notes (paste):

> Lazy Fat Cat: Desert Dash is a free, offline arcade game. No account, no ads, no in-app purchases and no network access. Tap Levels to pick a level (level 1 is open; each finished level unlocks the next) or Endless for a score run. On the first Endless run a short tutorial explains the controls (tap the left or right side of the screen to change lanes). Dodge the cats, collect fish. The pause button is in the top right; the game also pauses automatically when sent to the background. Cats and trophies unlock through play. "Fish" are an in-game reward earned only by playing. They buy cosmetic hats and skateboards and an optional "continue" after a crash. They cannot be bought with real money and have no cash value. Daily missions and the daily treat are offline and use the device clock. Settings → Chill mode makes the game slower and gives extra lives if a reviewer wants to see later levels quickly. All art is drawn by the game's code and all audio is synthesised at runtime.

## 3. How v1 addresses the review guidelines

| Guideline | What the app does |
| --- | --- |
| 2.1 App completeness | No placeholder text, no beta/test wording, every button works, no dev-only error screens. `npm run check` guards the obvious ones. Bot playtests ran 200 seconds with no errors and flat memory. |
| 2.3 Accurate metadata | Screenshots are real in-game captures with captions; description only claims what exists. |
| 3.1.1 In-app purchase | None. The fish currency is earned only by playing and cannot be bought, so no IAP rules apply. |
| 2.5.1 / 4.2 Minimum functionality, not a "web wrapper" | Fully offline game with native haptics, native status bar and splash handling, auto-pause on backgrounding, safe-area aware layout, no browser UI, no scrolling or zooming, real progression (24 levels with star ratings, 9 cats, 15 hats, 10 boards earned with fish or stars, 19 trophies, daily missions, daily treat streak). |
| 4.1 / 5.2 Copycats and IP | Original concept, names and art; procedural art and synth audio; licences in CREDITS.md. The old prototype art in `design/legacy-art/` is not shipped. |
| 5.1.1 / 5.1.2 Privacy | No data collected; PrivacyInfo.xcprivacy declares no tracking and no collected data; in-app Privacy screen; hosted privacy policy; Reset progress option. |
| Accessibility | Chill mode (slower, more space, extra lives); hazard rings mark every obstacle by shape, not only colour; VoiceOver announces level start, lost lives and the finish; all buttons at least 44pt; menus are real buttons with labels for VoiceOver; no text smaller than 14px, most 16px or larger; colour contrast at least 4.5:1 on menus; reduce-motion setting (defaults to the system setting) turns off screen shake, flashes and menu animations; sound and vibration can be turned off. |
| Devices | iPhone only, portrait only, iOS 16+. Tested layouts from iPhone SE (375×667) to 6.9-inch (440×956). On iPad it runs in iPhone compatibility mode, which App Review also checks: it works there because the layout scales to any portrait size. |

## 4. Device checklist (do this on a real iPhone before each submission)

- [ ] First launch: launch screen shows the cat, then the menu. No white flash, no status bar.
- [ ] Tutorial appears on the first Play, can be completed, and does not appear again. Settings → Replay tutorial brings it back.
- [ ] Taps change lanes instantly; swipe mode works after switching in Settings.
- [ ] Music and sound play; ringer switch on silent mutes them; toggles in Settings and Pause work.
- [ ] Vibration toggle works.
- [ ] Pause button pauses; Resume shows 3-2-1; Home returns to the menu.
- [ ] Press the Home gesture mid-run, reopen: the game is paused, not lost.
- [ ] Incoming call / Control Centre / notification pull-down mid-run: game pauses.
- [ ] Game over shows score, best, today, unlocks; Play again and Home work.
- [ ] Cats screen: locked cats show what they need; unlocked cats can be worn and show in game.
- [ ] Trophies screen lists all 11.
- [ ] Settings → Reset progress → Erase clears scores and cats.
- [ ] Force-quit and relaunch: best score, cats and settings are kept.
- [ ] Airplane mode: everything still works.
- [ ] Nothing is hidden under the notch / Dynamic Island or the home indicator.
- [ ] Turn on VoiceOver: menus read sensibly ("Play, button", "Music, switch, on").
- [ ] Turn on Settings → Accessibility → Motion → Reduce Motion before first launch: the game's Reduce motion starts on.
- [ ] Play for 10 minutes: no slowdown, no heat warnings.

## 5. Nice to have later (not needed for approval)

- **Game Center leaderboard** for best score. Needs a native plugin and a leaderboard set up in App Store Connect. Worth adding in 1.1.
- **App preview video** (15 to 30 seconds of gameplay) for the store page.
- **Ads** – read [docs/ADS-LATER.md](docs/ADS-LATER.md) first.
