/*
 * Progression: cats (earned by milestones), hats and boards (bought with fish
 * collected in play), trophies, daily missions and a daily treat streak.
 * Everything is earned by playing. There are no real-money purchases.
 */
(function () {
  const SKINS = [
    { id: "ginger", name: "Ginger", coat: "ginger", hint: "Your starting cat", test: () => true },
    { id: "midnight", name: "Midnight", coat: "black", hint: "Play 3 runs", test: (s) => s.totalRuns >= 3 },
    { id: "smokey", name: "Smokey", coat: "gray", hint: "Score 1,500 in one run", test: (s) => s.best >= 1500 },
    { id: "snowball", name: "Snowball", coat: "snow", hint: "Collect 150 fish in total", test: (s) => s.totalFish >= 150 },
    { id: "calico", name: "Patches", coat: "calico", hint: "Reach a x5 multiplier", test: (s) => s.bestCombo >= 5 },
    { id: "tux", name: "Tux", coat: "tux", hint: "Play on 3 different days", test: (s) => s.daysPlayed.length >= 3 },
    { id: "mochi", name: "Mochi", coat: "siamese", hint: "Finish 6 daily missions", test: (s) => s.missionsDone >= 6 },
    { id: "chonk", name: "Sir Chonkington", coat: "cream", hint: "Score 7,500 in one run", test: (s) => s.best >= 7500 },
    { id: "royal", name: "Duchess", coat: "lilac", hint: "Survive 3 minutes in one run", test: (s) => s.longestRunSec >= 180 },
  ];

  const HATS = [
    { id: "none", name: "No hat", price: 0 },
    { id: "scarf", name: "Cozy Scarf", price: 50 },
    { id: "bandana", name: "Bandana", price: 80 },
    { id: "bow", name: "Big Bow", price: 80 },
    { id: "flower", name: "Desert Bloom", price: 120 },
    { id: "helmet", name: "Safety Helmet", price: 150 },
    { id: "headphones", name: "Headphones", price: 200 },
    { id: "cowboy", name: "Cowboy Hat", price: 250 },
    { id: "propeller", name: "Propeller Cap", price: 300 },
    { id: "party", name: "Party Hat", price: 350 },
    { id: "tophat", name: "Top Hat", price: 450 },
    { id: "wizard", name: "Wizard Hat", price: 600 },
    { id: "crown", name: "Royal Crown", price: 900 },
    { id: "cucumber", name: "Face Your Fears", stars: 6 },
    { id: "halo", name: "Angel (Allegedly)", stars: 40 },
  ];

  const BOARDS = [
    { id: "sky", name: "Sky Deck", price: 0 },
    { id: "mint", name: "Mint Cruiser", price: 100 },
    { id: "cherry", name: "Hot Cherry", price: 180 },
    { id: "wood", name: "Old Oak", price: 220 },
    { id: "grape", name: "Starry Grape", price: 300 },
    { id: "rainbow", name: "Rainbow", price: 500 },
    { id: "gold", name: "Golden Deck", price: 1000 },
    { id: "pickle", name: "Pickle Plank", stars: 15 },
    { id: "laser", name: "Laser Deck", stars: 28 },
    { id: "galaxy", name: "Galaxy Deck", stars: 60 },
  ];

  const ACHIEVEMENTS = [
    { id: "first_run", name: "First Waddle", desc: "Finish your first run", test: (s) => s.totalRuns >= 1 },
    { id: "fish_10", name: "Snack Attack", desc: "Grab 10 fish in one run", test: (_s, r) => r && r.fish >= 10 },
    { id: "combo_5", name: "Combo Cat", desc: "Reach a x5 multiplier", test: (s) => s.bestCombo >= 5 },
    { id: "near_10", name: "Whisker Close", desc: "10 near misses in one run", test: (_s, r) => r && r.nearMisses >= 10 },
    { id: "shield_save", name: "Box Fort", desc: "Let a box save you from a bonk", test: (_s, r) => r && r.shieldSaves >= 1 },
    { id: "zoomies", name: "Zoomies!", desc: "Smash 5 things in one Zoomies dash", test: (_s, r) => r && r.bestSmash >= 5 },
    { id: "mega", name: "Chonk Dodger", desc: "Dodge 5 Mega Chonks in one run", test: (_s, r) => r && r.megaDodges >= 5 },
    { id: "night", name: "Night Rider", desc: "Ride until the stars come out", test: (s) => s.longestRunSec >= 120 },
    { id: "score_5000", name: "High Roller", desc: "Score 5,000 in one run", test: (s) => s.best >= 5000 },
    { id: "score_15000", name: "Legend of the Dunes", desc: "Score 15,000 in one run", test: (s) => s.best >= 15000 },
    { id: "fish_500", name: "Fish Hoarder", desc: "Collect 500 fish in total", test: (s) => s.totalFish >= 500 },
    { id: "shopper", name: "Dressed to Nap", desc: "Buy a hat and a board", test: (s) => s.ownedHats.length > 1 && s.ownedBoards.length > 1 },
    { id: "missions_3", name: "Busy Cat", desc: "Finish all 3 daily missions in a day", test: (s) => s.missions && s.missions.bonusClaimed },
    { id: "streak_7", name: "Creature of Habit", desc: "Reach a 7-day treat streak", test: (s) => s.streak >= 7 },
    { id: "level8", name: "Parade Crasher", desc: "Beat the Chonk Parade (level 8)", test: (s) => (s.levelStars[8] || 0) > 0 },
    { id: "level24", name: "You Know What You Did", desc: "Beat the Vet Appointment (level 24)", test: (s) => (s.levelStars[24] || 0) > 0 },
    { id: "stars36", name: "Star Napper", desc: "Earn 36 level stars", test: (s) => Object.values(s.levelStars).reduce((a, b) => a + b, 0) >= 36 },
    { id: "laser", name: "Got It! (Didn't)", desc: "Catch 3 laser dots in one run", test: (_s, r) => r && r.lasers >= 3 },
    { id: "wardrobe", name: "Fashion Cat", desc: "Unlock every cat", test: (s) => s.unlockedSkins.length >= SKINS.length },
  ];


  /*
   * Adventure levels. Each is a fixed ride to a "nap spot" finish line.
   * len: seconds of riding. d: difficulty at the start and end (0..1.2).
   * mix: hazard weights. extra: special spawns. fish: fish needed for the 2nd star.
   * The 3rd star is for finishing without losing a paw (a life).
   */
  const WORLDS = [
    { id: 1, name: "Sunny Stretch", time: "day" },
    { id: 2, name: "Golden Hour", time: "sunset" },
    { id: 3, name: "Starry Night", time: "night" },
  ];
  const L = (n, name, quip, len, d0, d1, mix, fish, extra = {}) => ({ n, name, quip, len, d: [d0, d1], mix, fish, world: Math.ceil(n / 8), ...extra });
  const LEVELS = [
    L(1, "Monday", "Ugh. Fine. One short ride.", 30, 0, 0.12, { cat: 1 }, 8, { trails: 0.25 }),
    L(2, "Snack Run", "The fish won't eat themselves. Well. They might.", 34, 0.05, 0.2, { cat: 1 }, 22, { trails: 0.45 }),
    L(3, "Cactus Garden", "Pointy. Rude. Very photogenic.", 38, 0.1, 0.3, { cat: 1, cactus: 1 }, 12),
    L(4, "If It Fits", "Boxes everywhere. You know what to do.", 40, 0.15, 0.35, { cat: 1, cactus: 0.5 }, 14, { power: ["box"], powerEvery: 7 }),
    L(5, "Tumble Town", "The tumbleweeds have places to be.", 42, 0.2, 0.4, { cat: 1, tumbleweed: 0.8 }, 14),
    L(6, "Cucumber Alert", "Nobody warned you about the cucumbers.", 44, 0.25, 0.45, { cat: 1, cucumber: 1 }, 15),
    L(7, "Robo Rodeo", "The vacuum has a passenger. He's thrilled.", 46, 0.3, 0.5, { cat: 1, vacuum: 0.8, cactus: 0.4 }, 16),
    L(8, "Boss: Chonk Parade", "The parade waits for no cat.", 55, 0.35, 0.55, { cat: 0.6, mega: 1.2 }, 18, { boss: true }),
    L(9, "Laser Pointer", "It's right there. It's always right there.", 46, 0.35, 0.55, { cat: 1, cactus: 0.5 }, 16, { lasers: 0.35 }),
    L(10, "Golden Snacks", "Sunset fish taste fancier. Scientifically.", 48, 0.4, 0.6, { cat: 1, tumbleweed: 0.5 }, 26, { trails: 0.45 }),
    L(11, "Pickle Panic", "Cucumbers, but in a hurry.", 50, 0.45, 0.65, { cat: 0.8, cucumber: 1, tumbleweed: 0.4 }, 18),
    L(12, "Zoomies Hour", "Unexplained burst of energy at 6pm.", 50, 0.45, 0.7, { cat: 1, cactus: 0.6 }, 18, { power: ["zoomies"], powerEvery: 9 }),
    L(13, "Vacuum Convoy", "Every robot in town. Every smug cat.", 52, 0.5, 0.72, { cat: 0.6, vacuum: 1.2 }, 18),
    L(14, "Catnip Fields", "Purely for research.", 52, 0.5, 0.75, { cat: 1, cactus: 0.6, tumbleweed: 0.4 }, 30, { power: ["catnip"], powerEvery: 9 }),
    L(15, "Desert Gauntlet", "A little of everything. Mostly regret.", 55, 0.55, 0.8, { cat: 1, cactus: 0.6, cucumber: 0.5, vacuum: 0.5, tumbleweed: 0.5 }, 20, { lasers: 0.2 }),
    L(16, "Boss: Bath Time", "Run. Just run.", 62, 0.6, 0.85, { cat: 0.5, mega: 0.8, cucumber: 0.8, tumbleweed: 0.6 }, 22, { boss: true }),
    L(17, "Night Shift", "Cats are nocturnal. Allegedly.", 50, 0.6, 0.85, { cat: 1, cactus: 0.6 }, 20),
    L(18, "3 AM Zoomies", "Nobody knows why. Least of all you.", 52, 0.65, 0.9, { cat: 1, tumbleweed: 0.6 }, 20, { power: ["zoomies"], powerEvery: 8 }),
    L(19, "Laser Disco", "So many dots. So little dignity.", 54, 0.65, 0.92, { cat: 1, cucumber: 0.6 }, 22, { lasers: 0.5 }),
    L(20, "Robot Uprising", "The vacuums have formed a union.", 56, 0.7, 0.95, { cat: 0.5, vacuum: 1.4, cactus: 0.5 }, 22),
    L(21, "Moonlit Snacks", "A midnight snack is still a snack.", 56, 0.7, 0.98, { cat: 1, mega: 0.4, tumbleweed: 0.5 }, 34, { trails: 0.45 }),
    L(22, "Cucumber Kingdom", "They were never just vegetables.", 58, 0.75, 1, { cat: 0.6, cucumber: 1.4, vacuum: 0.5 }, 24),
    L(23, "The Long Nap Home", "So close to the sofa you can smell it.", 64, 0.85, 1.15, { cat: 1, cactus: 0.6, cucumber: 0.6, vacuum: 0.6, tumbleweed: 0.6, mega: 0.4 }, 26, { lasers: 0.2 }),
    L(24, "Boss: Vet Appointment", "You know what you did.", 72, 0.95, 1.3, { cat: 0.7, mega: 1, cucumber: 0.8, vacuum: 0.8, tumbleweed: 0.6 }, 28, { boss: true }),
  ];
  LEVELS.forEach((lv) => {
    lv.time = WORLDS[lv.world - 1].time;
    // Fish for the 2nd star: tuned from bot playtests to need some deliberate fish hunting.
    if (lv.n > 1) lv.fish = Math.round(lv.len * ((lv.trails || 0) >= 0.4 ? 0.85 : 0.55) * (1 + 0.35 * (lv.world - 1)));
  });

  /* Daily missions. `stat` names a field of the run summary; `today` sums over the day. */
  const MISSION_POOL = [
    { id: "fish15", text: "Grab 15 fish in one run", stat: "fish", target: 15, reward: 30 },
    { id: "fish30", text: "Grab 30 fish in one run", stat: "fish", target: 30, reward: 60 },
    { id: "fishday", text: "Collect 60 fish today", stat: "fish", target: 60, reward: 50, today: true },
    { id: "score3k", text: "Score 3,000 in one run", stat: "score", target: 3000, reward: 40 },
    { id: "score8k", text: "Score 8,000 in one run", stat: "score", target: 8000, reward: 80 },
    { id: "near5", text: "Make 5 near misses in one run", stat: "nearMisses", target: 5, reward: 40 },
    { id: "nearday", text: "Make 15 near misses today", stat: "nearMisses", target: 15, reward: 50, today: true },
    { id: "power2", text: "Grab 2 power-ups in one run", stat: "powerups", target: 2, reward: 40 },
    { id: "powerday", text: "Grab 5 power-ups today", stat: "powerups", target: 5, reward: 50, today: true },
    { id: "runs3", text: "Play 3 runs", stat: "runs", target: 3, reward: 30, today: true },
    { id: "mult3", text: "Reach a x3 multiplier", stat: "maxMultiplier", target: 3, reward: 40 },
    { id: "mult4", text: "Reach a x4 multiplier", stat: "maxMultiplier", target: 4, reward: 60 },
    { id: "survive60", text: "Survive 60 seconds", stat: "seconds", target: 60, reward: 40 },
    { id: "survive100", text: "Survive 100 seconds", stat: "seconds", target: 100, reward: 70 },
    { id: "mega2", text: "Dodge 2 Mega Chonks in one run", stat: "megaDodges", target: 2, reward: 50 },
  ];
  const MISSION_BONUS = 100;

  const STREAK_REWARDS = [20, 30, 40, 50, 60, 80, 150];

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function daysBetween(a, b) {
    const da = new Date(`${a}T12:00:00`);
    const db = new Date(`${b}T12:00:00`);
    return Math.round((db - da) / 86400000);
  }

  const Progress = {
    SKINS,
    HATS,
    BOARDS,
    ACHIEVEMENTS,
    STREAK_REWARDS,
    MISSION_BONUS,
    LEVELS,
    WORLDS,

    level(n) {
      return LEVELS[n - 1] || null;
    },
    totalStars() {
      return Object.values(Save.data.levelStars).reduce((a, b) => a + b, 0);
    },
    levelUnlocked(n) {
      return n === 1 || (Save.data.levelStars[n - 1] || 0) > 0;
    },
    /** Star prizes are hats and boards that unlock at a star total. */
    starPrizes() {
      return [...HATS.filter((h) => h.stars).map((h) => ({ ...h, kind: "hat" })), ...BOARDS.filter((b) => b.stars).map((b) => ({ ...b, kind: "board" }))]
        .sort((a, b) => a.stars - b.stars);
    },
    nextPrize() {
      const t = this.totalStars();
      return this.starPrizes().find((p) => p.stars > t) || null;
    },
    grantStarPrizes() {
      const t = this.totalStars();
      const fresh = [];
      this.starPrizes().forEach((p) => {
        const owned = p.kind === "hat" ? Save.data.ownedHats : Save.data.ownedBoards;
        if (t >= p.stars && !owned.includes(p.id)) {
          owned.push(p.id);
          fresh.push(p);
        }
      });
      return fresh;
    },

    /**
     * Records a finished (or failed) level. run adds { completed, pawsLost }.
     * Returns { stars, prevStars, reward, prizes, ...recordRun result }.
     */
    recordLevel(n, run) {
      const lv = this.level(n);
      const s = Save.data;
      const prevStars = s.levelStars[n] || 0;
      let stars = 0;
      if (run.completed) {
        stars = 1 + (run.fish >= lv.fish ? 1 : 0) + (run.pawsLost === 0 ? 1 : 0);
      }
      let reward = 0;
      if (run.completed) {
        if (!prevStars) reward += 20 + n * 5;
        reward += Math.max(0, stars - prevStars) * 15;
        if (stars > prevStars) s.levelStars[n] = stars;
        if (n < LEVELS.length) s.lastLevel = Math.max(s.lastLevel, n + 1);
        this.addFish(reward);
      }
      const prizes = this.grantStarPrizes();
      const base = this.recordRun(run);
      base.fishEarned += reward;
      return { ...base, stars, prevStars, reward, prizes, newBest: false, newDailyBest: false };
    },

    skin(id) {
      return SKINS.find((s) => s.id === id) || SKINS[0];
    },
    hat(id) {
      return HATS.find((h) => h.id === id) || HATS[0];
    },
    board(id) {
      return BOARDS.find((b) => b.id === id) || BOARDS[0];
    },

    /* ---------- wallet & shop ---------- */
    addFish(n) {
      Save.data.wallet += n;
    },

    buy(kind, id) {
      const list = kind === "hat" ? HATS : BOARDS;
      const owned = kind === "hat" ? Save.data.ownedHats : Save.data.ownedBoards;
      const item = list.find((i) => i.id === id);
      if (!item || item.price === undefined || owned.includes(id) || Save.data.wallet < item.price) return false;
      Save.data.wallet -= item.price;
      owned.push(id);
      this.checkAchievements(null);
      Save.persist();
      return true;
    },

    /* ---------- daily missions ---------- */
    missions() {
      const today = Save.todayKey();
      const m = Save.data.missions;
      if (!m || m.date !== today) {
        const seed = hash(today);
        const picked = [];
        const stats = new Set();
        for (let i = 0; picked.length < 3 && i < 50; i += 1) {
          const cand = MISSION_POOL[(seed + i * 7919) % MISSION_POOL.length];
          if (picked.includes(cand) || stats.has(cand.stat)) continue;
          picked.push(cand);
          stats.add(cand.stat);
        }
        Save.data.missions = {
          date: today,
          list: picked.map((p) => ({ id: p.id, progress: 0, done: false })),
          bonusClaimed: false,
        };
        Save.persist();
      }
      return Save.data.missions.list.map((entry) => ({ ...MISSION_POOL.find((p) => p.id === entry.id), ...entry }));
    },

    /** Applies a finished run to today's missions. Returns missions completed now. */
    updateMissions(run) {
      const list = this.missions();
      const completed = [];
      list.forEach((m, i) => {
        if (m.done) return;
        const value = m.stat === "runs" ? 1 : Math.floor(run[m.stat] || 0);
        const entry = Save.data.missions.list[i];
        entry.progress = m.today ? entry.progress + value : Math.max(entry.progress, value);
        if (entry.progress >= m.target) {
          entry.progress = m.target;
          entry.done = true;
          Save.data.missionsDone += 1;
          this.addFish(m.reward);
          completed.push(m);
        }
      });
      let bonus = 0;
      if (!Save.data.missions.bonusClaimed && Save.data.missions.list.every((e) => e.done)) {
        Save.data.missions.bonusClaimed = true;
        bonus = MISSION_BONUS;
        this.addFish(bonus);
      }
      return { completed, bonus };
    },

    /* ---------- daily treat ---------- */
    /** Returns { day, reward } if today's treat is waiting, else null. */
    pendingTreat() {
      const today = Save.todayKey();
      const last = Save.data.lastTreat;
      if (last === today) return null;
      const gap = last ? daysBetween(last, today) : 99;
      const streak = gap === 1 ? Save.data.streak + 1 : 1;
      const day = ((streak - 1) % 7) + 1;
      return { day, streak, reward: STREAK_REWARDS[day - 1] };
    },

    claimTreat() {
      const t = this.pendingTreat();
      if (!t) return null;
      Save.data.lastTreat = Save.todayKey();
      Save.data.streak = t.streak;
      this.addFish(t.reward);
      this.checkAchievements(null);
      Save.persist();
      return t;
    },

    /* ---------- runs ---------- */
    checkAchievements(run) {
      const s = Save.data;
      const fresh = [];
      ACHIEVEMENTS.forEach((a) => {
        if (!s.achievements[a.id] && a.test(s, run)) {
          s.achievements[a.id] = Save.todayKey();
          fresh.push(a);
        }
      });
      return fresh;
    },

    /**
     * Records a finished run and returns what it earned.
     * run: { score, fish, nearMisses, maxMultiplier, seconds, shieldSaves, powerups, megaDodges, bestSmash }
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
      // Endless runs set the best scores; adventure levels have their own stars.
      if (!run.level) {
        s.best = Math.max(s.best, run.score);
        s.daily.best = Math.max(s.daily.best, run.score);
      }
      this.addFish(run.fish);

      const missions = this.updateMissions(run);

      const newSkins = [];
      SKINS.forEach((skin) => {
        if (!s.unlockedSkins.includes(skin.id) && skin.test(s)) {
          s.unlockedSkins.push(skin.id);
          newSkins.push(skin);
        }
      });

      const newAchievements = this.checkAchievements(run);
      Save.persist();
      return {
        newBest: !run.level && run.score > prevBest && run.score > 0,
        newDailyBest: !run.level && run.score > prevDaily && run.score > 0,
        newSkins,
        newAchievements,
        missions,
        fishEarned: run.fish + missions.completed.reduce((n, m) => n + m.reward, 0) + missions.bonus,
      };
    },
  };

  window.Progress = Progress;
})();
