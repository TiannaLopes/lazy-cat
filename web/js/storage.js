/* Save data: one JSON blob in localStorage. Nothing leaves the device. */
(function () {
  const SAVE_KEY = "lazyCatSave.v1";
  const LEGACY_HIGH_SCORE_KEY = "lazyCatDashHighScore";

  const prefersReducedMotion = () =>
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function defaults() {
    return {
      version: 1,
      best: 0,
      daily: { date: "", best: 0 },
      daysPlayed: [],
      totalFish: 0,
      totalRuns: 0,
      totalNearMisses: 0,
      bestCombo: 1,
      longestRunSec: 0,
      selectedSkin: "ginger",
      unlockedSkins: ["ginger"],
      wallet: 0,
      selectedHat: "none",
      selectedBoard: "sky",
      ownedHats: ["none"],
      ownedBoards: ["sky"],
      missions: null,
      missionsDone: 0,
      missionsSeen: "",
      lastTreat: "",
      streak: 0,
      levelStars: {},
      lastLevel: 1,
      achievements: {},
      tutorialDone: false,
      settings: {
        music: true,
        sfx: true,
        haptics: true,
        reducedMotion: prefersReducedMotion(),
        controls: "tap",
        chill: false,
        markers: true,
      },
    };
  }

  function todayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function merge(base, extra) {
    if (!extra || typeof extra !== "object") return base;
    Object.keys(base).forEach((k) => {
      if (!(k in extra)) return;
      const b = base[k];
      const e = extra[k];
      if (b && typeof b === "object" && !Array.isArray(b)) {
        // Empty default objects are open-ended maps (e.g. achievements): copy as is.
        if (Object.keys(b).length === 0) base[k] = e && typeof e === "object" && !Array.isArray(e) ? { ...e } : b;
        else base[k] = merge(b, e);
      }
      else if (Array.isArray(b)) base[k] = Array.isArray(e) ? e.slice() : b;
      else if (typeof e === typeof b) base[k] = e;
    });
    return base;
  }

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_e) {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_e) {
      /* storage full or unavailable: keep playing without saving */
    }
  }

  const Save = {
    data: defaults(),

    load() {
      const raw = safeGet(SAVE_KEY);
      let parsed = null;
      if (raw) {
        try {
          parsed = JSON.parse(raw);
        } catch (_e) {
          parsed = null;
        }
      }
      this.data = merge(defaults(), parsed);
      const legacy = Number(safeGet(LEGACY_HIGH_SCORE_KEY) || 0);
      if (legacy > this.data.best) this.data.best = legacy;
      if (!this.data.unlockedSkins.includes("ginger")) this.data.unlockedSkins.unshift("ginger");
      if (!this.data.ownedHats.includes("none")) this.data.ownedHats.unshift("none");
      if (!this.data.ownedBoards.includes("sky")) this.data.ownedBoards.unshift("sky");
      this.rollDaily();
      return this.data;
    },

    persist() {
      safeSet(SAVE_KEY, JSON.stringify(this.data));
    },

    rollDaily() {
      const key = todayKey();
      if (this.data.daily.date !== key) this.data.daily = { date: key, best: 0 };
    },

    markPlayedToday() {
      const key = todayKey();
      if (!this.data.daysPlayed.includes(key)) {
        this.data.daysPlayed.push(key);
        if (this.data.daysPlayed.length > 60) this.data.daysPlayed.shift();
      }
    },

    setSetting(name, value) {
      this.data.settings[name] = value;
      this.persist();
    },

    reset() {
      const keepSettings = this.data.settings;
      this.data = defaults();
      this.data.settings = keepSettings;
      this.data.tutorialDone = false;
      this.persist();
      try {
        window.localStorage.removeItem(LEGACY_HIGH_SCORE_KEY);
      } catch (_e) {
        /* ignore */
      }
    },

    todayKey,
  };

  window.Save = Save;
})();
