# Adding ads later

Version 1 ships with **no ads**. The code is ready for them: every ad call goes through `AdService` in `web/js/ads.js`, which is a no-op today.

## Where ads would appear

| Placement | Call | Where it is called | v1 behaviour |
| --- | --- | --- | --- |
| Rewarded "Continue" after a crash (once per run) | `AdService.isRewardedReady()` and `AdService.showRewarded("continue")` | `UI.showGameOver` shows the Continue button only when a rewarded ad is ready; `UI.continueRun` plays it and calls `WorldScene.revive()` on success | Returns `false`, so the button never shows |
| Interstitial at game over, at most every 3 runs | `AdService.maybeShowInterstitial("gameover")` | `WorldScene.finishRun` | Does nothing |

Keep ads at natural breaks only (game over). Never show one during play, during the tutorial, or the first few runs. Apple rejects ads that are hard to close or that interrupt gameplay (guidelines 2.5.18 and 4.0).

## What has to change when real ads are added

1. **Ad SDK plugin.** Add a Capacitor ad plugin (for example a Google AdMob plugin) and implement the three `AdService` methods with it. Set `AdService.enabled = true`.
2. **App Tracking Transparency (ATT).** Personalised ads use the advertising identifier (IDFA), so the app must show Apple's ATT prompt before the SDK loads ads, and add `NSUserTrackingUsageDescription` to `ios/App/App/Info.plist`. If the user declines, serve non-personalised ads only. Show the prompt at a sensible moment (for example after the first finished run), never on first launch.
3. **Consent in the EU/UK.** Most ad networks need a consent message (GDPR/UMP) for players in the EU, UK and Switzerland.
4. **Privacy manifest.** Update `ios/App/App/PrivacyInfo.xcprivacy`: set `NSPrivacyTracking` to `true`, list the ad network's tracking domains in `NSPrivacyTrackingDomains`, and declare collected data types (device ID, advertising data, product interaction, coarse location if used). The ad SDK ships its own manifest too; make sure the versions you use include one.
5. **App Privacy answers in App Store Connect.** Change "Data Not Collected" to match what the ad SDK collects (typically Identifiers → Device ID, Usage Data → Advertising Data, Diagnostics), marked as used for third-party advertising and, if personalised, as tracking.
6. **Privacy policy.** Update `docs/privacy-policy.html` to name the ad network, what it collects and how to opt out, and update the date.
7. **Age rating and audience.** If you want to keep the app 4+ and appealing to kids, ad content must be filtered to be suitable for children, and an app that targets kids (Kids category) cannot use third-party ads with tracking at all. Re-answer the age rating questionnaire.
8. **Remove the in-app "no ads" wording.** The Privacy panel in `web/index.html` says the app has no ads and never connects to the internet; change it.
9. **Network access.** Ads need the internet. The pre-submission check (`scripts/check.mjs`) fails on remote URLs in our own code; ad SDKs load natively so they will not trip it, but review the check when you add them.
