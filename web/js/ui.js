/* global Save, Progress, Sfx, Native, AdService */
/*
 * Menus live in the DOM (real buttons, readable by VoiceOver).
 * The game canvas sits underneath.
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const PANELS = ["menu-panel", "pause-panel", "gameover-panel", "skins-panel", "trophies-panel", "settings-panel", "privacy-panel", "credits-panel"];

  const UI = {
    game: null,
    current: "menu-panel",
    returnTo: "menu-panel",
    subReturn: "settings-panel",
    paused: false,
    countdownTimer: null,
    toastTimer: null,
    seenSkins: null,

    world() {
      return this.game ? this.game.scene.getScene("WorldScene") : null;
    },

    init(game) {
      this.game = game;
      this.seenSkins = Save.data.unlockedSkins.length;

      const click = (id, fn) => $(id).addEventListener("click", () => {
        Sfx.unlock();
        Sfx.play("click");
        fn();
      });

      click("start-btn", () => this.startRun());
      click("retry-btn", () => this.startRun());
      click("home-btn", () => this.goHome());
      click("pause-home-btn", () => this.goHome());
      click("resume-btn", () => this.resume());
      click("restart-btn", () => this.startRun());
      click("skins-btn", () => this.openSkins());
      click("trophies-btn", () => this.openTrophies());
      click("settings-btn", () => this.show("settings-panel"));
      click("privacy-btn", () => this.show("privacy-panel"));
      click("credits-btn", () => this.show("credits-panel"));
      click("tutorial-btn", () => this.startRun(true));
      click("reset-btn", () => $("reset-confirm").classList.remove("hidden"));
      click("reset-no", () => $("reset-confirm").classList.add("hidden"));
      click("reset-yes", () => {
        Save.reset();
        this.seenSkins = Save.data.unlockedSkins.length;
        $("reset-confirm").classList.add("hidden");
        const w = this.world();
        if (w) w.setSkin(Save.data.selectedSkin);
        this.toast("Progress erased");
        this.refreshMenu();
      });
      click("continue-btn", () => this.continueRun());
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
        if ((e.code === "Enter" || e.code === "Space") && this.current === "menu-panel" && !$("overlay").classList.contains("hidden")) {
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
      PANELS.forEach((p) => $(p).classList.toggle("hidden", p !== id));
      this.current = id;
      if (["menu-panel", "pause-panel", "gameover-panel"].includes(id)) this.returnTo = id;
      if (id === "menu-panel") this.refreshMenu();
      const focusable = $(id).querySelector("button:not(.hidden)");
      if (focusable) focusable.focus({ preventScroll: true });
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

    skinImage(id) {
      try {
        return this.game.textures.getBase64(`player-${id}`);
      } catch (_e) {
        return "";
      }
    },

    refreshMenu() {
      Save.rollDaily();
      $("best-score").textContent = Save.data.best.toLocaleString();
      $("daily-score").textContent = Save.data.daily.best.toLocaleString();
      const skin = Progress.skin(Save.data.selectedSkin);
      const img = $("menu-skin");
      if (this.game && this.game.textures.exists(`player-${skin.id}`)) img.src = this.skinImage(skin.id);
      img.alt = `Your cat: ${skin.name}`;
      const fresh = Save.data.unlockedSkins.length - (this.seenSkins || 0);
      $("skins-badge").classList.toggle("hidden", fresh <= 0);
      $("skins-badge").textContent = fresh > 0 ? String(fresh) : "";
      $("skins-btn").setAttribute("aria-label", fresh > 0 ? `Cats, ${fresh} new` : "Cats");
    },

    openSkins() {
      this.seenSkins = Save.data.unlockedSkins.length;
      const grid = $("skin-grid");
      grid.innerHTML = "";
      Progress.SKINS.forEach((skin) => {
        const unlocked = Save.data.unlockedSkins.includes(skin.id);
        const selected = Save.data.selectedSkin === skin.id;
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `skin-card${unlocked ? "" : " locked"}${selected ? " selected" : ""}`;
        btn.setAttribute("aria-pressed", String(selected));
        btn.setAttribute("aria-label", unlocked ? `${skin.name}${selected ? ", selected" : ""}` : `${skin.name}, locked. ${skin.hint}`);
        const img = document.createElement("img");
        img.src = this.skinImage(skin.id);
        img.alt = "";
        const name = document.createElement("span");
        name.className = "skin-name";
        name.textContent = unlocked ? skin.name : "???";
        const hint = document.createElement("span");
        hint.className = "skin-hint";
        hint.textContent = unlocked ? (selected ? "Selected" : "Tap to wear") : skin.hint;
        btn.append(img, name, hint);
        btn.addEventListener("click", () => {
          if (!unlocked) {
            Native.haptic("warning");
            return;
          }
          Save.data.selectedSkin = skin.id;
          Save.persist();
          Sfx.play("click");
          Native.haptic("selection");
          const w = this.world();
          if (w) w.setSkin(skin.id);
          this.openSkins();
        });
        li.append(btn);
        grid.append(li);
      });
      this.show("skins-panel");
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
        li.innerHTML = `<span class="trophy-icon" aria-hidden="true">${got ? "🏆" : "🔒"}</span><span class="trophy-text"><strong></strong><span></span></span>`;
        li.querySelector("strong").textContent = a.name;
        li.querySelector(".trophy-text span").textContent = a.desc;
        li.setAttribute("aria-label", `${a.name}. ${a.desc}. ${got ? "Earned" : "Not earned yet"}`);
        list.append(li);
      });
      $("trophy-count").textContent = `${earned} of ${Progress.ACHIEVEMENTS.length} earned`;
      this.show("trophies-panel");
    },

    /* ---------------- run flow ---------------- */
    startRun(tutorial = false) {
      const w = this.world();
      if (!w) return;
      Sfx.unlock();
      this.clearCountdown();
      this.paused = false;
      this.hideOverlay();
      this.game.scene.getScene("WorldScene").scene.restart({ mode: "play", tutorial });
    },

    goHome() {
      this.clearCountdown();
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
        // Paused again during the resume countdown.
        this.clearCountdown();
        this.show("pause-panel");
        return;
      }
      if (this.paused) return;
      this.paused = true;
      w.scene.pause();
      Sfx.stopMusic();
      this.setPauseVisible(false);
      this.show("pause-panel");
    },

    resume() {
      const w = this.world();
      if (!w) return;
      this.hideOverlay();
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

    /** Called when the app goes to the background or loses focus. */
    autoPause() {
      if (this.isRunning() && (!this.paused || this.countdownTimer)) this.pause();
    },

    setPauseVisible(v) {
      $("pause-btn").classList.toggle("hidden", !v);
    },

    showGameOver(r) {
      $("crash-reason").textContent = r.reason;
      $("final-score").textContent = r.score.toLocaleString();
      $("final-fish").textContent = String(r.fish);
      $("final-best").textContent = Save.data.best.toLocaleString();
      $("final-daily").textContent = Save.data.daily.best.toLocaleString();
      const ribbon = $("new-best");
      ribbon.classList.toggle("hidden", !(r.newBest || r.newDailyBest));
      ribbon.textContent = r.newBest ? "New best!" : "New best today!";

      const ul = $("unlocks");
      ul.innerHTML = "";
      r.newSkins.forEach((s) => {
        const li = document.createElement("li");
        li.textContent = `New cat: ${s.name}`;
        ul.append(li);
      });
      r.newAchievements.forEach((a) => {
        const li = document.createElement("li");
        li.textContent = `Trophy: ${a.name}`;
        ul.append(li);
      });
      ul.classList.toggle("hidden", ul.children.length === 0);
      $("continue-btn").classList.toggle("hidden", !r.canContinue);
      if (r.newBest || r.newSkins.length) Native.haptic("success");
      this.show("gameover-panel");
    },

    async continueRun() {
      const ok = await AdService.showRewarded("continue");
      if (!ok) return;
      this.hideOverlay();
      const w = this.world();
      if (w) w.revive();
    },

    toast(msg) {
      const el = $("toast");
      el.textContent = msg;
      el.classList.remove("hidden");
      el.classList.remove("show");
      void el.offsetWidth;
      el.classList.add("show");
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.add("hidden"), 1600);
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
