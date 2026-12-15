/* global Phaser, Save, UI, Native, Sfx, AdService, WorldScene */
(function () {
  function gameSize() {
    // Render at device resolution (capped) so text and art stay sharp.
    const cssW = Math.max(320, window.innerWidth);
    const cssH = Math.max(480, window.innerHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const scale = Math.min(ratio, 1290 / cssW);
    return { width: Math.round(cssW * scale), height: Math.round(cssH * scale) };
  }

  async function boot() {
    Save.load();
    // Make sure the bundled font is ready before the canvas draws any text.
    try {
      await Promise.race([
        Promise.all(["500", "700"].map((w) => document.fonts.load(`${w} 24px Fredoka`))),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    } catch (_e) {
      /* fall back to the system font */
    }
    AdService.init();

    if (typeof Phaser === "undefined") {
      document.body.classList.add("boot-failed");
      return;
    }

    const size = gameSize();
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: "game-container",
      width: size.width,
      height: size.height,
      backgroundColor: "#7ec8e3",
      banner: false,
      disableContextMenu: true,
      render: { antialias: true, powerPreference: "high-performance" },
      input: { activePointers: 2 },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [WorldScene],
      callbacks: {
        postBoot: () => {
          UI.init(game);
          UI.show("menu-panel");
          Native.prepareChrome();
          Native.hideSplash();
        },
      },
    });

    window.lazyCatGame = game;

    Native.onAppStateChange((active) => {
      if (!active) {
        UI.autoPause();
        Sfx.suspend();
      } else {
        Sfx.resume();
      }
    });

    // Block pinch-zoom and double-tap zoom gestures in WKWebView.
    ["gesturestart", "gesturechange", "gestureend"].forEach((evt) => {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    });
    document.addEventListener("touchmove", (e) => {
      if (!e.target.closest || !e.target.closest(".panel")) e.preventDefault();
    }, { passive: false });
  }

  window.addEventListener("load", boot);
})();
