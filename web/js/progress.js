/* Skins and achievements: everything is earned by playing. No purchases. */
(function () {
  const SKINS = [
    { id: "ginger", name: "Ginger", fur: 0xf4a261, stripe: 0xd9773a, belly: 0xffe8cc, accessory: "none", hint: "Your starting cat", test: () => true },
    { id: "midnight", name: "Midnight", fur: 0x34303f, stripe: 0x34303f, belly: 0x4d475c, accessory: "scarf", hint: "Play 3 runs", test: (s) => s.totalRuns >= 3 },
    { id: "smokey", name: "Smokey", fur: 0x9aa5b1, stripe: 0x7b8794, belly: 0xd5dbe1, accessory: "helmet", hint: "Score 1,500 in one run", test: (s) => s.best >= 1500 },
    { id: "snowball", name: "Snowball", fur: 0xf7f3ee, stripe: 0xf7f3ee, belly: 0xffffff, accessory: "bow", hint: "Collect 150 fish in total", test: (s) => s.totalFish >= 150 },
    { id: "calico", name: "Patches", fur: 0xfaf3e6, stripe: 0xe07a3f, belly: 0xffffff, accessory: "bandana", patches: 0x3a3340, hint: "Reach a x5 multiplier", test: (s) => s.bestCombo >= 5 },
    { id: "tux", name: "Tux", fur: 0x2b2a33, stripe: 0x2b2a33, belly: 0xffffff, accessory: "propeller", hint: "Play on 3 different days", test: (s) => s.daysPlayed.length >= 3 },
    { id: "chonk", name: "Sir Chonkington", fur: 0xf2d6a2, stripe: 0xdcb377, belly: 0xfff4de, accessory: "tophat", hint: "Score 7,500 in one run", test: (s) => s.best >= 7500 },
    { id: "royal", name: "Duchess", fur: 0xb8b3d6, stripe: 0x9a94c2, belly: 0xebe8fa, accessory: "crown", hint: "Survive 3 minutes in one run", test: (s) => s.longestRunSec >= 180 },
  ];

  /* Run-scoped achievements look at the finished run (r); others at the save (s). */
  const ACHIEVEMENTS = [
    { id: "first_run", name: "First Waddle", desc: "Finish your first run", test: (s) => s.totalRuns >= 1 },
    { id: "fish_10", name: "Snack Attack", desc: "Grab 10 fish in one run", test: (_s, r) => r && r.fish >= 10 },
    { id: "combo_5", name: "Combo Cat", desc: "Reach a x5 multiplier", test: (s) => s.bestCombo >= 5 },
    { id: "near_10", name: "Whisker Close", desc: "10 near misses in one run", test: (_s, r) => r && r.nearMisses >= 10 },
    { id: "shield_save", name: "Box Fort", desc: "Let a box save you from a bonk", test: (_s, r) => r && r.shieldSaves >= 1 },
    { id: "survive_120", name: "Marathon Mouser", desc: "Survive 2 minutes", test: (s) => s.longestRunSec >= 120 },
    { id: "score_5000", name: "High Roller", desc: "Score 5,000 in one run", test: (s) => s.best >= 5000 },
    { id: "score_15000", name: "Legend of the Dunes", desc: "Score 15,000 in one run", test: (s) => s.best >= 15000 },
    { id: "fish_500", name: "Fish Hoarder", desc: "Collect 500 fish in total", test: (s) => s.totalFish >= 500 },
    { id: "days_3", name: "Daily Dasher", desc: "Play on 3 different days", test: (s) => s.daysPlayed.length >= 3 },
    { id: "wardrobe", name: "Fashion Cat", desc: "Unlock every cat", test: (s) => s.unlockedSkins.length >= SKINS.length },
  ];

  const Progress = {
    SKINS,
    ACHIEVEMENTS,

    skin(id) {
      return SKINS.find((s) => s.id === id) || SKINS[0];
    },

    /**
     * Records a finished run in the save and returns what it earned.
     * run: { score, fish, nearMisses, maxMultiplier, seconds, shieldSaves }
     */
    recordRun(run) {
      const s = Save.data;
      Save.rollDaily();
      Save.markPlayedToday();
      const prevBest = s.best;
      const prevDaily = s.daily.best;

      s.totalRuns += 1;
      s.totalFish += run.fish;
      s.totalNearMisses += run.nearMisses;
      s.bestCombo = Math.max(s.bestCombo, run.maxMultiplier);
      s.longestRunSec = Math.max(s.longestRunSec, Math.floor(run.seconds));
      s.best = Math.max(s.best, run.score);
      s.daily.best = Math.max(s.daily.best, run.score);

      const newSkins = [];
      SKINS.forEach((skin) => {
        if (!s.unlockedSkins.includes(skin.id) && skin.test(s)) {
          s.unlockedSkins.push(skin.id);
          newSkins.push(skin);
        }
      });

      const newAchievements = [];
      ACHIEVEMENTS.forEach((a) => {
        if (!s.achievements[a.id] && a.test(s, run)) {
          s.achievements[a.id] = Save.todayKey();
          newAchievements.push(a);
        }
      });

      Save.persist();
      return {
        newBest: run.score > prevBest && run.score > 0,
        newDailyBest: run.score > prevDaily && run.score > 0,
        newSkins,
        newAchievements,
      };
    },
  };

  window.Progress = Progress;
})();
