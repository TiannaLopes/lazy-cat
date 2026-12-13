/*
 * Thin wrapper over Capacitor plugins. In a desktop/mobile browser every call
 * falls back to a web API or does nothing, so the game runs the same in both.
 * Plugins are reached through window.Capacitor.Plugins, which the native shell
 * injects, so no bundler is needed.
 */
(function () {
  const cap = () => window.Capacitor;
  const plugin = (name) => {
    const c = cap();
    return c && c.Plugins ? c.Plugins[name] : undefined;
  };

  const Native = {
    isNative() {
      const c = cap();
      return !!(c && typeof c.isNativePlatform === "function" && c.isNativePlatform());
    },

    /** kind: "light" | "medium" | "heavy" | "success" | "warning" | "error" | "selection" */
    haptic(kind) {
      if (!window.Save || !Save.data.settings.haptics) return;
      const h = plugin("Haptics");
      try {
        if (h && this.isNative()) {
          if (kind === "selection") h.selectionChanged && h.selectionChanged();
          else if (kind === "success" || kind === "warning" || kind === "error") {
            h.notification({ type: kind.toUpperCase() });
          } else h.impact({ style: kind.toUpperCase() });
          return;
        }
        if (navigator.vibrate) {
          const ms = { light: 8, selection: 5, medium: 15, heavy: 30, success: 20, warning: 25, error: 40 }[kind] || 10;
          navigator.vibrate(ms);
        }
      } catch (_e) {
        /* haptics are optional */
      }
    },

    /** cb(isActive) when the app moves between foreground and background. */
    onAppStateChange(cb) {
      document.addEventListener("visibilitychange", () => cb(document.visibilityState === "visible"));
      window.addEventListener("pagehide", () => cb(false));
      window.addEventListener("blur", () => cb(false));
      const app = plugin("App");
      if (app && this.isNative() && app.addListener) {
        try {
          app.addListener("appStateChange", (state) => cb(!!state.isActive));
        } catch (_e) {
          /* ignore */
        }
      }
    },

    async prepareChrome() {
      if (!this.isNative()) return;
      try {
        const sb = plugin("StatusBar");
        if (sb && sb.hide) await sb.hide();
      } catch (_e) {
        /* ignore */
      }
    },

    async hideSplash() {
      try {
        const sp = plugin("SplashScreen");
        if (sp && this.isNative() && sp.hide) await sp.hide({ fadeOutDuration: 250 });
      } catch (_e) {
        /* ignore */
      }
    },
  };

  window.Native = Native;
})();
