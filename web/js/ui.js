/* global Save, Progress, Sfx, Native, AdService, Art */
/*
 * Menus live in the DOM (real buttons, readable by VoiceOver).
 * The game canvas sits underneath.
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const PANELS = ["menu-panel", "treat-panel", "pause-panel", "continue-panel", "gameover-panel", "skins-panel", "missions-panel", "trophies-panel", "settings-panel", "privacy-panel", "credits-panel", "levels-panel", "level-panel", "result-panel"];
  const CONTINUE_SECONDS = 5;
  const MAX_CONTINUES = 2;

  const UI = {
    game: null,
    current: "menu-panel",
    returnTo: "menu-panel",
    paused: false,
    countdownTimer: null,
    toastTimer: null,
    continueTimer: null,
    countUp: null,
    seenSkins: null,
    tab: "cats",
    previewCache: {},

    world() {
      return this.game ? this.game.scene.getScene("WorldScene") : null;
    },

    init(game) {
      this.game = game;
      this.seenSkins = Save.data.unlockedSkins.length;

      const fishUrl = Art.paintFishCanvas(1.5).toDataURL("image/png");
      document.querySelectorAll(".fish-ic").forEach((img) => { img.src = fishUrl; });
      this.fishUrl = fishUrl;
      this.starUrl = Art.starDataUrl("#ffd43b", 1);
      this.starOffUrl = Art.starDataUrl("#e9dccd", 1);
      document.querySelectorAll(".star-ic").forEach((img) => { img.src = this.starUrl; });

      const click = (id, fn) => $(id).addEventListener("click", () => {
        Sfx.unlock();
        Sfx.play("click");
        fn();
      });

      click("start-btn", () => this.startRun());
      click("adventure-btn", () => this.openLevels());
      click("level-go", () => this.startRun(false, this.pickedLevel));
      click("level-back", () => this.openLevels());
      click("result-next", () => this.openLevel(Math.min(Progress.LEVELS.length, this.pickedLevel + 1)));
      click("result-retry", () => this.startRun(false, this.pickedLevel));
      click("result-map", () => this.openLevels());
      click("retry-btn", () => this.startRun());
      click("home-btn", () => this.goHome());
      click("pause-home-btn", () => this.goHome());
      click("resume-btn", () => this.resume());
      click("restart-btn", () => this.startRun(false, this.activeLevel || 0));
      click("skins-btn", () => this.openWardrobe());
      click("missions-btn", () => this.openMissions());
      click("trophies-btn", () => this.openTrophies());
      click("settings-btn", () => this.show("settings-panel"));
      click("privacy-btn", () => this.show("privacy-panel"));
      click("credits-btn", () => this.show("credits-panel"));
      click("tutorial-btn", () => this.startRun(true));
      click("treat-claim", () => this.claimTreat());
      click("continue-fish-btn", () => this.payContinue());
      click("continue-ad-btn", () => this.adContinue());
      click("continue-skip", () => this.skipContinue());
      click("reset-btn", () => $("reset-confirm").classList.remove("hidden"));
      click("reset-no", () => $("reset-confirm").classList.add("hidden"));
      click("reset-yes", () => {
        Save.reset();
        this.seenSkins = Save.data.unlockedSkins.length;
        $("reset-confirm").classList.add("hidden");
        const w = this.world();
        if (w) w.refreshPlayer();
        this.toast("Progress erased");
        this.refreshMenu();
      });
      $("pause-btn").addEventListener("click", () => {
        Sfx.play("click");
        this.pause();
      });

      document.querySelectorAll(".back-btn").forEach((b) => b.addEventListener("click", () => {
        Sfx.play("click");
        $("reset-confirm").classList.add("hidden");
        this.show(this.returnTo);
      }));
      document.querySelectorAll(".sub-back-btn").forEach((b) => b.addEventListener("click", () => {
        Sfx.play("click");
        this.show("settings-panel");
      }));
      document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
        Sfx.play("click");
        this.tab = b.dataset.tab;
        this.renderWardrobe();
      }));

      document.querySelectorAll(".toggle").forEach((btn) => {
        btn.addEventListener("click", () => {
          const key = btn.dataset.setting;
          Save.setSetting(key, !Save.data.settings[key]);
          Sfx.unlock();
          Sfx.applySettings();
          if (key === "music" && Save.data.settings.music && this.isRunning()) Sfx.startMusic();
          if (key === "haptics" && Save.data.settings.haptics) Native.haptic("medium");
          Sfx.play("click");
          this.syncToggles();
        });
      });
      document.querySelectorAll(".seg").forEach((btn) => {
        btn.addEventListener("click", () => {
          Save.setSetting("controls", btn.dataset.controls);
          Sfx.play("click");
          this.syncToggles();
        });
      });

      window.addEventListener("keydown", (e) => {
        if ((e.code === "Enter" || e.code === "Space") && this.current === "menu-panel") {
          e.preventDefault();
          this.startRun();
        }
      });

      this.syncToggles();
      this.refreshMenu();
    },

    isRunning() {
      const w = this.world();
      return !!(w && w.mode === "play" && w.running);
    },

    show(id) {
      $("overlay").classList.remove("hidden");
      $("overlay").classList.toggle("dim", id !== "menu-panel");
      PANELS.forEach((p) => $(p).classList.toggle("hidden", p !== id));
      this.current = id;
      if (["menu-panel", "pause-panel", "gameover-panel"].includes(id)) this.returnTo = id;
      if (id === "menu-panel") {
        this.refreshMenu();
        const treat = Progress.pendingTreat();
        if (treat) setTimeout(() => this.current === "menu-panel" && this.openTreat(), 500);
      }
      // Move focus into dialogs so VoiceOver lands on them; the title screen keeps its natural order.
      if (id !== "menu-panel") {
        const focusable = $(id).querySelector("button:not(.hidden):not([disabled])");
        if (focusable) focusable.focus({ preventScroll: true });
      }
    },

    hideOverlay() {
      $("overlay").classList.add("hidden");
      this.current = null;
    },

    syncToggles() {
      const s = Save.data.settings;
      document.querySelectorAll(".toggle").forEach((btn) => {
        const on = !!s[btn.dataset.setting];
        btn.setAttribute("aria-checked", String(on));
        btn.classList.toggle("on", on);
      });
      document.querySelectorAll(".seg").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.controls === s.controls));
      });
      document.body.classList.toggle("reduced-motion", !!s.reducedMotion);
    },

    preview(skin, hat, board) {
      const key = `${skin}|${hat}|${board}`;
      if (!this.previewCache[key]) this.previewCache[key] = Art.previewDataUrl(skin, hat, board, 1.6);
      return this.previewCache[key];
    },

    refreshWallet() {
      document.querySelectorAll(".wallet-amount").forEach((el) => { el.textContent = Save.data.wallet.toLocaleString(); });
    },

    refreshMenu() {
      Save.rollDaily();
      $("best-score").textContent = Save.data.best.toLocaleString();
      $("daily-score").textContent = Save.data.daily.best.toLocaleString();
      $("daily-line").classList.toggle("hidden", Save.data.daily.best <= 0);
      this.refreshWallet();
      const fresh = Save.data.unlockedSkins.length - (this.seenSkins || 0);
      $("skins-badge").classList.toggle("hidden", fresh <= 0);
      $("skins-badge").textContent = fresh > 0 ? String(fresh) : "";
      $("skins-btn").setAttribute("aria-label", fresh > 0 ? `Wardrobe, ${fresh} new` : "Wardrobe");
      const missions = Progress.missions();
      const left = missions.filter((m) => !m.done).length;
      const unseen = Save.data.missionsSeen !== Save.todayKey();
      $("missions-badge").classList.toggle("hidden", !(unseen && left > 0));
      $("missions-badge").textContent = String(left);
      $("missions-btn").setAttribute("aria-label", `Missions, ${left} left today`);
      const stars = Progress.totalStars();
      const max = Progress.LEVELS.length * 3;
      $("adventure-stars").lastChild.textContent = `${stars} / ${max}`;
      $("adventure-btn").setAttribute("aria-label", `Levels, ${stars} of ${max} stars`);
      $("endless-sub").textContent = Save.data.best > 0 ? `Best ${Save.data.best.toLocaleString()}` : "How far can you go?";
    },

    /* ---------------- levels ---------------- */
    openLevels() {
      const s = Save.data;
      const total = Progress.totalStars();
      $("star-total").textContent = String(total);
      const prize = Progress.nextPrize();
      $("next-prize").textContent = prize ? `Next star prize: ${prize.name} at ${prize.stars} stars` : "You've won every star prize!";
      const list = $("world-list");
      list.innerHTML = "";
      Progress.WORLDS.forEach((w) => {
        const sec = document.createElement("section");
        sec.className = `world world-${w.time}`;
        const h = document.createElement("h3");
        h.textContent = `World ${w.id}: ${w.name}`;
        const ul = document.createElement("ul");
        ul.className = "level-grid";
        Progress.LEVELS.filter((lv) => lv.world === w.id).forEach((lv) => {
          const open = Progress.levelUnlocked(lv.n);
          const stars = s.levelStars[lv.n] || 0;
          const li = document.createElement("li");
          const b = document.createElement("button");
          b.type = "button";
          b.className = `level-btn${open ? "" : " locked"}${lv.boss ? " boss" : ""}${open && !stars ? " current" : ""}`;
          b.setAttribute("aria-label", open ? `Level ${lv.n}, ${lv.name}, ${stars} of 3 stars` : `Level ${lv.n}, locked. Finish level ${lv.n - 1} first.`);
          b.innerHTML = `<span class="level-num">${open ? lv.n : ""}</span><span class="level-stars" aria-hidden="true"></span>`;
          if (!open) b.querySelector(".level-num").innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0110 0v3h1a1 1 0 011 1v9a1 1 0 01-1 1H6a1 1 0 01-1-1v-9a1 1 0 011-1zm2 0h6V7a3 3 0 00-6 0z"/></svg>';
          const st = b.querySelector(".level-stars");
          for (let i = 0; i < 3; i += 1) {
            const im = document.createElement("img");
            im.alt = "";
            im.src = i < stars ? this.starUrl : this.starOffUrl;
            st.append(im);
          }
          b.addEventListener("click", () => {
            Sfx.play("click");
            if (!open) {
              Native.haptic("warning");
              this.toast(`Finish level ${lv.n - 1} first`);
              return;
            }
            this.openLevel(lv.n);
          });
          li.append(b);
          ul.append(li);
        });
        sec.append(h, ul);
        list.append(sec);
      });
      this.returnTo = "menu-panel";
      this.show("levels-panel");
      const cur = list.querySelector(".level-btn.current");
      if (cur) cur.scrollIntoView({ block: "center" });
    },

    openLevel(n) {
      if (!Progress.levelUnlocked(n)) {
        this.openLevels();
        return;
      }
      const lv = Progress.level(n);
      this.pickedLevel = n;
      const stars = Save.data.levelStars[n] || 0;
      $("level-title").textContent = lv.boss ? `Level ${n} · Boss` : `Level ${n}`;
      $("level-name").textContent = lv.name.replace(/^Boss: /, "");
      $("level-quip").textContent = lv.quip;
      this.renderGoals($("level-goals"), lv, [stars >= 1, stars >= 2, stars >= 3]);
      const NEW = { 6: "New: cucumbers. Do not panic. (Panic.)", 7: "New: robot vacuums change lanes.", 9: "New: laser dots dart between lanes. Bonus points!" };
      $("level-new").textContent = NEW[n] || "";
      $("level-new").classList.toggle("hidden", !NEW[n]);
      this.show("level-panel");
    },

    renderGoals(ul, lv, got) {
      ul.innerHTML = "";
      const paws = Save.data.settings.chill ? 5 : 3;
      [`Reach the nap spot`, `Grab ${lv.fish} fish`, `Don't lose a paw (you have ${paws})`].forEach((txt, i) => {
        const li = document.createElement("li");
        li.className = got[i] ? "got" : "";
        const im = document.createElement("img");
        im.alt = "";
        im.src = got[i] ? this.starUrl : this.starOffUrl;
        const sp = document.createElement("span");
        sp.textContent = txt;
        li.setAttribute("aria-label", `${txt}${got[i] ? ", done" : ""}`);
        li.append(im, sp);
        ul.append(li);
      });
    },

    showLevelResult(r) {
      const lv = r.level;
      const won = r.completed;
      $("result-title").textContent = won ? (r.stars === 3 ? "Purrfect!" : "Nap time!") : "So close!";
      $("result-reason").textContent = won ? lv.quip : r.reason;
      const got = [won, won && r.fish >= lv.fish, won && r.pawsLost === 0];
      this.renderGoals($("result-goals"), lv, got);
      const box = $("result-stars");
      box.innerHTML = "";
      box.setAttribute("aria-label", `${r.stars} of 3 stars`);
      for (let i = 0; i < 3; i += 1) {
        const im = document.createElement("img");
        im.alt = "";
        im.src = i < r.stars ? this.starUrl : this.starOffUrl;
        if (i < r.stars) {
          im.className = "pop";
          im.style.animationDelay = `${0.25 + i * 0.3}s`;
          setTimeout(() => this.current === "result-panel" && Sfx.play("fish", i * 3), 250 + i * 300);
        }
        box.append(im);
      }
      $("result-score").textContent = r.score.toLocaleString();
      $("result-fish").textContent = String(r.fishEarned);
      const card = $("prize-card");
      if (r.prizes.length) {
        const p = r.prizes[0];
        const s = Save.data;
        $("prize-img").src = p.kind === "hat" ? this.preview(s.selectedSkin, p.id, s.selectedBoard) : this.preview(s.selectedSkin, s.selectedHat, p.id);
        $("prize-name").textContent = r.prizes.map((x) => x.name).join(", ");
        card.classList.remove("hidden");
      } else card.classList.add("hidden");
      const ul = $("result-unlocks");
      ul.innerHTML = "";
      [...r.newSkins.map((k) => `New cat: ${k.name}`), ...r.newAchievements.map((a) => `Trophy: ${a.name}`), ...r.missions.completed.map((m) => `Mission done: ${m.text}`)].forEach((t) => {
        const li = document.createElement("li");
        li.textContent = t;
        ul.append(li);
      });
      ul.classList.toggle("hidden", !ul.children.length);
      const hasNext = won && lv.n < Progress.LEVELS.length;
      $("result-next").classList.toggle("hidden", !hasNext);
      $("result-retry").className = hasNext ? "secondary" : "primary";
      $("result-retry").textContent = won ? "Replay" : "Try again";
      if (won) Native.haptic("success");
      this.returnTo = "result-panel";
      this.show("result-panel");
    },

    /* ---------------- daily treat ---------------- */
    openTreat() {
      const t = Progress.pendingTreat();
      if (!t) return;
      const ol = $("treat-days");
      ol.innerHTML = "";
      Progress.STREAK_REWARDS.forEach((reward, i) => {
        const day = i + 1;
        const li = document.createElement("li");
        li.className = day < t.day ? "claimed" : day === t.day ? "today" : "";
        li.innerHTML = `<span class="treat-day">Day ${day}</span><img alt=""><span class="treat-amt">${reward}</span>`;
        li.querySelector("img").src = this.fishUrl;
        li.setAttribute("aria-label", `Day ${day}: ${reward} fish${day === t.day ? ", today" : day < t.day ? ", claimed" : ""}`);
        ol.append(li);
      });
      $("treat-claim").textContent = `Claim ${t.reward} fish`;
      this.show("treat-panel");
    },

    claimTreat() {
      const t = Progress.claimTreat();
      if (t) {
        Sfx.play("unlock");
        Native.haptic("success");
        this.toast(`+${t.reward} fish!`);
      }
      this.show("menu-panel");
    },

    /* ---------------- wardrobe ---------------- */
    openWardrobe() {
      this.seenSkins = Save.data.unlockedSkins.length;
      this.renderWardrobe();
      this.show("skins-panel");
    },

    renderWardrobe() {
      const s = Save.data;
      this.refreshWallet();
      $("wardrobe-preview").src = this.preview(s.selectedSkin, s.selectedHat, s.selectedBoard);
      $("wardrobe-preview").alt = `${Progress.skin(s.selectedSkin).name} wearing ${Progress.hat(s.selectedHat).name} on ${Progress.board(s.selectedBoard).name}`;
      document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === this.tab)));
      const grid = $("skin-grid");
      grid.innerHTML = "";

      const items = this.tab === "cats" ? Progress.SKINS : this.tab === "hats" ? Progress.HATS : Progress.BOARDS;
      items.forEach((item) => {
        let owned;
        let selected;
        let img;
        let hint;
        if (this.tab === "cats") {
          owned = s.unlockedSkins.includes(item.id);
          selected = s.selectedSkin === item.id;
          img = this.preview(item.id, s.selectedHat, s.selectedBoard);
          hint = owned ? (selected ? "Wearing" : "Tap to wear") : item.hint;
        } else if (this.tab === "hats") {
          owned = s.ownedHats.includes(item.id);
          selected = s.selectedHat === item.id;
          img = this.preview(s.selectedSkin, item.id, s.selectedBoard);
          hint = owned ? (selected ? "Wearing" : "Tap to wear") : "";
        } else {
          owned = s.ownedBoards.includes(item.id);
          selected = s.selectedBoard === item.id;
          img = this.preview(s.selectedSkin, s.selectedHat, item.id);
          hint = owned ? (selected ? "Riding" : "Tap to ride") : "";
        }
        const prize = !owned && item.stars !== undefined;
        const canAfford = !owned && item.price !== undefined && s.wallet >= item.price;
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `skin-card${owned ? "" : " locked"}${selected ? " selected" : ""}${canAfford ? " affordable" : ""}`;
        btn.setAttribute("aria-pressed", String(selected));
        let label = owned ? `${item.name}${selected ? ", selected" : ""}` : this.tab === "cats" ? `${item.name}, locked. ${item.hint}` : `${item.name}, costs ${item.price} fish${canAfford ? "" : ", not enough fish yet"}`;
        if (prize) label = `${item.name}, star prize. Unlocks at ${item.stars} level stars.`;
        btn.setAttribute("aria-label", label);
        const im = document.createElement("img");
        im.src = img;
        im.alt = "";
        const name = document.createElement("span");
        name.className = "skin-name";
        name.textContent = owned || this.tab !== "cats" ? item.name : "???";
        const foot = document.createElement("span");
        foot.className = "skin-hint";
        if (prize) {
          foot.className = "price-tag star-tag";
          foot.innerHTML = `<img alt="">${item.stars}`;
          foot.querySelector("img").src = this.starUrl;
        } else if (!owned && this.tab !== "cats") {
          foot.className = "price-tag";
          foot.innerHTML = `<img alt="">${item.price}`;
          foot.querySelector("img").src = this.fishUrl;
        } else {
          foot.textContent = hint;
        }
        btn.append(im, name, foot);
        btn.addEventListener("click", () => this.wardrobeTap(item, owned));
        li.append(btn);
        grid.append(li);
      });
    },

    wardrobeTap(item, owned) {
      const s = Save.data;
      if (!owned) {
        if (this.tab === "cats") {
          Native.haptic("warning");
          this.toast(item.hint);
          return;
        }
        if (item.stars !== undefined) {
          Native.haptic("warning");
          this.toast(`Earn ${item.stars} level stars to unlock`);
          return;
        }
        const kind = this.tab === "hats" ? "hat" : "board";
        if (!Progress.buy(kind, item.id)) {
          Native.haptic("warning");
          this.toast(`Need ${item.price - s.wallet} more fish`);
          return;
        }
        Sfx.play("unlock");
        Native.haptic("success");
        this.toast(`${item.name} is yours!`);
      }
      if (this.tab === "cats") s.selectedSkin = item.id;
      else if (this.tab === "hats") s.selectedHat = item.id;
      else s.selectedBoard = item.id;
      Save.persist();
      Native.haptic("selection");
      const w = this.world();
      if (w) w.refreshPlayer();
      this.renderWardrobe();
    },

    /* ---------------- missions ---------------- */
    openMissions() {
      Save.data.missionsSeen = Save.todayKey();
      Save.persist();
      const list = $("mission-list");
      list.innerHTML = "";
      Progress.missions().forEach((m) => {
        const li = document.createElement("li");
        li.className = `mission${m.done ? " done" : ""}`;
        const pct = Math.round((m.progress / m.target) * 100);
        li.innerHTML = `<div class="mission-top"><span class="mission-text"></span><span class="price-tag"><img alt="">${m.reward}</span></div>
          <div class="bar" aria-hidden="true"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="mission-progress">${m.done ? "Done!" : `${m.progress.toLocaleString()} / ${m.target.toLocaleString()}`}</span>`;
        li.querySelector(".mission-text").textContent = m.text;
        li.querySelector("img").src = this.fishUrl;
        li.setAttribute("aria-label", `${m.text}. ${m.done ? "Done" : `${m.progress} of ${m.target}`}. Reward ${m.reward} fish.`);
        list.append(li);
      });
      const bonusDone = Save.data.missions && Save.data.missions.bonusClaimed;
      $("missions-bonus").textContent = bonusDone ? `All done today! Bonus ${Progress.MISSION_BONUS} fish collected.` : `Finish all three for a ${Progress.MISSION_BONUS} fish bonus.`;
      const now = new Date();
      const mid = new Date(now);
      mid.setHours(24, 0, 0, 0);
      const hrs = Math.max(1, Math.round((mid - now) / 3600000));
      $("missions-reset").textContent = `New missions in about ${hrs} hour${hrs === 1 ? "" : "s"}.`;
      this.show("missions-panel");
    },

    openTrophies() {
      const list = $("trophy-list");
      list.innerHTML = "";
      let earned = 0;
      Progress.ACHIEVEMENTS.forEach((a) => {
        const got = !!Save.data.achievements[a.id];
        if (got) earned += 1;
        const li = document.createElement("li");
        li.className = `trophy${got ? " got" : ""}`;
        li.innerHTML = `<span class="trophy-icon" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M14 6h20v12c0 6-4 11-10 11s-10-5-10-11z"/><path d="M20 29h8l2 8h-12zM14 37h20v5H14z"/></svg></span><span class="trophy-text"><strong></strong><span></span></span>`;
        li.querySelector("strong").textContent = a.name;
        li.querySelector(".trophy-text span").textContent = a.desc;
        li.setAttribute("aria-label", `${a.name}. ${a.desc}. ${got ? "Earned" : "Not earned yet"}`);
        list.append(li);
      });
      $("trophy-count").textContent = `${earned} of ${Progress.ACHIEVEMENTS.length} earned`;
      this.show("trophies-panel");
    },

    /* ---------------- run flow ---------------- */
    startRun(tutorial = false, level = 0) {
      const w = this.world();
      if (!w) return;
      this.activeLevel = level;
      if (level) {
        this.pickedLevel = level;
        Save.data.lastLevel = Math.max(Save.data.lastLevel || 1, level);
      }
      Sfx.unlock();
      this.clearCountdown();
      this.clearContinue();
      this.paused = false;
      this.hideOverlay();
      w.scene.restart({ mode: "play", tutorial, level });
    },

    goHome() {
      this.clearCountdown();
      this.clearContinue();
      this.paused = false;
      Sfx.stopMusic();
      this.setPauseVisible(false);
      const w = this.world();
      if (w) w.scene.restart({ mode: "menu" });
      this.show("menu-panel");
    },

    pause() {
      const w = this.world();
      if (!w || w.mode !== "play" || !w.running) return;
      if (this.paused && this.countdownTimer) {
        this.clearCountdown();
        this.show("pause-panel");
        return;
      }
      if (this.paused) return;
      this.paused = true;
      w.scene.pause();
      if (w.hud) w.hud.setVisible(false);
      Sfx.stopMusic();
      this.setPauseVisible(false);
      this.show("pause-panel");
    },

    resume() {
      const w = this.world();
      if (!w) return;
      this.hideOverlay();
      if (w.hud) w.hud.setVisible(true);
      let n = 3;
      const el = $("countdown");
      const tick = () => {
        if (n === 0) {
          this.clearCountdown();
          this.paused = false;
          this.setPauseVisible(true);
          w.scene.resume();
          Sfx.startMusic();
          return;
        }
        el.textContent = String(n);
        el.classList.remove("hidden");
        el.classList.remove("pop");
        void el.offsetWidth;
        el.classList.add("pop");
        Sfx.play("count", 0);
        n -= 1;
        this.countdownTimer = setTimeout(tick, 600);
      };
      this.setPauseVisible(true);
      tick();
    },

    clearCountdown() {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
      $("countdown").classList.add("hidden");
    },

    autoPause() {
      if (this.isRunning() && (!this.paused || this.countdownTimer)) this.pause();
      if (this.continueTimer) this.stopContinueTimer();
    },

    setPauseVisible(v) {
      $("pause-btn").classList.toggle("hidden", !v);
    },

    /* ---------------- continue ---------------- */
    continueCost(continues) {
      return 50 * Math.pow(2, continues);
    },

    showContinueOffer({ score, reason, continues }) {
      this.pendingReason = reason;
      const cost = this.continueCost(continues);
      const canPay = Save.data.wallet >= cost;
      const canAd = AdService.isRewardedReady();
      if (continues >= MAX_CONTINUES || score < 200 || (!canPay && !canAd)) {
        this.world().endRun(reason);
        return;
      }
      $("continue-reason").textContent = reason;
      $("continue-cost").textContent = String(cost);
      $("continue-fish-btn").classList.toggle("hidden", !canPay);
      $("continue-fish-btn").setAttribute("aria-label", `Continue for ${cost} fish. You have ${Save.data.wallet}.`);
      $("continue-ad-btn").classList.toggle("hidden", !canAd);
      this.show("continue-panel");
      this.startContinueTimer();
    },

    startContinueTimer() {
      const ring = $("continue-ring");
      const len = 2 * Math.PI * 44;
      ring.style.strokeDasharray = String(len);
      const start = performance.now();
      const step = () => {
        const left = Math.max(0, CONTINUE_SECONDS - (performance.now() - start) / 1000);
        ring.style.strokeDashoffset = String(len * (1 - left / CONTINUE_SECONDS));
        $("continue-count").textContent = String(Math.ceil(left));
        if (left <= 0) {
          this.skipContinue();
          return;
        }
        this.continueTimer = requestAnimationFrame(step);
      };
      this.continueTimer = requestAnimationFrame(step);
    },

    stopContinueTimer() {
      cancelAnimationFrame(this.continueTimer);
      this.continueTimer = null;
    },

    clearContinue() {
      this.stopContinueTimer();
    },

    payContinue() {
      const w = this.world();
      const cost = this.continueCost(w.continues);
      if (Save.data.wallet < cost) return;
      this.stopContinueTimer();
      Save.data.wallet -= cost;
      Save.persist();
      this.hideOverlay();
      Native.haptic("success");
      w.revive();
    },

    async adContinue() {
      this.stopContinueTimer();
      const ok = await AdService.showRewarded("continue");
      if (!ok) {
        this.skipContinue();
        return;
      }
      this.hideOverlay();
      this.world().revive();
    },

    skipContinue() {
      if (this.current !== "continue-panel") return;
      this.stopContinueTimer();
      this.world().endRun(this.pendingReason);
    },

    /* ---------------- game over ---------------- */
    showGameOver(r) {
      $("crash-reason").textContent = r.reason;
      $("final-best").textContent = Save.data.best.toLocaleString();
      $("final-daily").textContent = Save.data.daily.best.toLocaleString();
      $("final-fish").textContent = String(r.fishEarned);
      const ribbon = $("new-best");
      ribbon.classList.toggle("hidden", !(r.newBest || r.newDailyBest));
      ribbon.textContent = r.newBest ? "New best!" : "New best today!";

      const mu = $("mission-updates");
      mu.innerHTML = "";
      r.missions.completed.forEach((m) => {
        const li = document.createElement("li");
        li.innerHTML = `<span></span><span class="price-tag"><img alt="">+${m.reward}</span>`;
        li.querySelector("span").textContent = `Mission done: ${m.text}`;
        li.querySelector("img").src = this.fishUrl;
        mu.append(li);
      });
      if (r.missions.bonus) {
        const li = document.createElement("li");
        li.innerHTML = `<span>All missions done!</span><span class="price-tag"><img alt="">+${r.missions.bonus}</span>`;
        li.querySelector("img").src = this.fishUrl;
        mu.append(li);
      }
      mu.classList.toggle("hidden", mu.children.length === 0);

      const card = $("unlock-card");
      if (r.newSkins.length) {
        const skin = r.newSkins[0];
        $("unlock-img").src = this.preview(skin.id, "none", "sky");
        $("unlock-name").textContent = r.newSkins.map((x) => x.name).join(", ");
        card.classList.remove("hidden");
      } else {
        card.classList.add("hidden");
      }

      const ul = $("unlocks");
      ul.innerHTML = "";
      r.newAchievements.forEach((a) => {
        const li = document.createElement("li");
        li.textContent = `Trophy: ${a.name}`;
        ul.append(li);
      });
      ul.classList.toggle("hidden", ul.children.length === 0);
      if (r.newBest || r.newSkins.length) Native.haptic("success");
      this.show("gameover-panel");
      this.animateScore(r.score);
    },

    animateScore(target) {
      const el = $("final-score");
      cancelAnimationFrame(this.countUp);
      if (Save.data.settings.reducedMotion) {
        el.textContent = target.toLocaleString();
        return;
      }
      const start = performance.now();
      const dur = Math.min(1200, 400 + target / 20);
      let lastTick = 0;
      const step = (now) => {
        const p = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased).toLocaleString();
        if (now - lastTick > 70 && p < 1) {
          lastTick = now;
          Sfx.play("tick");
        }
        if (p < 1) this.countUp = requestAnimationFrame(step);
        else el.classList.add("landed");
      };
      el.classList.remove("landed");
      this.countUp = requestAnimationFrame(step);
    },

    /** Speaks a short message to VoiceOver without showing anything. */
    announce(msg) {
      const el = $("sr-status");
      el.textContent = "";
      setTimeout(() => { el.textContent = msg; }, 50);
    },

    toast(msg) {
      const el = $("toast");
      el.textContent = msg;
      el.classList.remove("hidden");
      el.classList.remove("show");
      void el.offsetWidth;
      el.classList.add("show");
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.add("hidden"), 1800);
    },

    /** Height of the top safe area (notch / Dynamic Island) in game pixels. */
    safeTopIn(gameWidth) {
      const probe = $("safe-probe");
      const css = probe ? parseFloat(getComputedStyle(probe).paddingTop) || 0 : 0;
      const cssWidth = document.getElementById("game-container").clientWidth || window.innerWidth;
      return css * (gameWidth / cssWidth);
    },
  };

  window.UI = UI;
})();
