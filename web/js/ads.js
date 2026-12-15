/*
 * AdService: the only place the game talks to ads.
 *
 * Version 1 ships with NO ads. Every method is a safe no-op, and
 * isRewardedReady() returns false, so the "Continue" button stays hidden and
 * no ad UI is ever shown. See docs/ADS-LATER.md for what changes when real
 * ads are added (App Tracking Transparency, privacy manifest, App Privacy
 * answers, age rating).
 */
(function () {
  const AdService = {
    enabled: false,
    runsSinceInterstitial: 0,
    /** Show at most one interstitial every N finished runs (when enabled). */
    interstitialEvery: 3,

    init() {
      /* v1: nothing to initialise. A real SDK would start here, after ATT. */
    },

    isRewardedReady() {
      return this.enabled && false;
    },

    /**
     * Rewarded ad, used for "Continue run". Resolves true only when the player
     * watched it to the end and earned the reward.
     */
    async showRewarded(_placement) {
      return false;
    },

    /** Called after each finished run, at a natural break (game over screen). */
    async maybeShowInterstitial(_placement) {
      if (!this.enabled) return false;
      this.runsSinceInterstitial += 1;
      if (this.runsSinceInterstitial < this.interstitialEvery) return false;
      this.runsSinceInterstitial = 0;
      return false;
    },
  };

  window.AdService = AdService;
})();
