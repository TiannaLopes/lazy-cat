/*
 * Every picture in the game is painted here with the Canvas 2D API and handed
 * to Phaser as a texture at startup. All art is original to this project.
 *
 * Style: chunky cartoon. Dark warm outline, soft top light, shaded undersides,
 * a glossy highlight and a soft contact shadow on everything.
 * Drawing happens in design units; k converts them to texture pixels so the
 * art stays sharp on any screen.
 */
(function () {
  const INK = "#3a2216";
  const PINK = "#f48fa3";
  const PINK_DARK = "#d96a82";

  /* ---------------- colour helpers ---------------- */
  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex([r, g, b]) {
    return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
  }
  /** amt > 0 lightens toward white, < 0 darkens toward black. */
  function tone(hex, amt) {
    const c = hexToRgb(hex);
    const t = amt >= 0 ? 255 : 0;
    const a = Math.abs(amt);
    return rgbToHex(c.map((v) => v + (t - v) * a));
  }
  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }
  function mix(a, b, t) {
    const ca = hexToRgb(a);
    const cb = hexToRgb(b);
    return rgbToHex(ca.map((v, i) => v + (cb[i] - v) * t));
  }
  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /* ---------------- canvas helpers ---------------- */
  function canvas(w, h, k) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w * k));
    c.height = Math.max(1, Math.ceil(h * k));
    const x = c.getContext("2d");
    x.scale(k, k);
    x.lineJoin = "round";
    x.lineCap = "round";
    return [c, x];
  }

  function register(scene, key, c) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    scene.textures.addCanvas(key, c);
  }

  function ellipsePath(cx, cy, rx, ry) {
    return (x) => x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }

  function roundRectPath(rx, ry, w, h, r) {
    return (x) => {
      x.moveTo(rx + r, ry);
      x.arcTo(rx + w, ry, rx + w, ry + h, r);
      x.arcTo(rx + w, ry + h, rx, ry + h, r);
      x.arcTo(rx, ry + h, rx, ry, r);
      x.arcTo(rx, ry, rx + w, ry, r);
      x.closePath();
    };
  }

  /**
   * Fills a shape with soft cartoon shading and outlines it.
   * box: [x, y, w, h] bounds of the shape, used to place light and shade.
   * opts.detail(x): extra drawing clipped inside the shape (stripes, patches).
   */
  function shape(x, path, fill, box, opts = {}) {
    const [bx, by, bw, bh] = box;
    x.save();
    x.beginPath();
    path(x);
    x.fillStyle = fill;
    x.fill();
    x.clip();
    if (opts.detail) opts.detail(x);
    if (opts.shade !== false) {
      const g = x.createLinearGradient(0, by, 0, by + bh);
      g.addColorStop(0, "rgba(255,255,255,0.28)");
      g.addColorStop(0.42, "rgba(255,255,255,0)");
      g.addColorStop(0.7, "rgba(60,25,10,0)");
      g.addColorStop(1, `rgba(60,25,10,${opts.shadeAmt || 0.26})`);
      x.fillStyle = g;
      x.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
      const s = x.createLinearGradient(bx, 0, bx + bw, 0);
      s.addColorStop(0, "rgba(255,255,255,0.06)");
      s.addColorStop(0.75, "rgba(60,25,10,0)");
      s.addColorStop(1, "rgba(60,25,10,0.14)");
      x.fillStyle = s;
      x.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    }
    if (opts.gloss !== false) {
      x.fillStyle = "rgba(255,255,255,0.32)";
      x.beginPath();
      x.ellipse(bx + bw * 0.32, by + bh * 0.2, bw * 0.16, bh * 0.08, -0.5, 0, Math.PI * 2);
      x.fill();
    }
    x.restore();
    if (opts.outline !== false) {
      x.beginPath();
      path(x);
      x.lineWidth = opts.lw || 3.2;
      x.strokeStyle = opts.ink || INK;
      x.stroke();
    }
  }

  function contactShadow(x, cx, cy, rx, ry, a = 0.32) {
    x.save();
    x.translate(cx, cy);
    x.scale(1, ry / rx);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(40,20,10,${a})`);
    g.addColorStop(0.65, `rgba(40,20,10,${a * 0.5})`);
    g.addColorStop(1, "rgba(40,20,10,0)");
    x.fillStyle = g;
    x.beginPath();
    x.arc(0, 0, rx, 0, Math.PI * 2);
    x.fill();
    x.restore();
  }

  /** A thick outlined stroke (tails). */
  function tube(x, path, width, color) {
    x.beginPath();
    path(x);
    x.lineWidth = width + 6.4;
    x.strokeStyle = INK;
    x.stroke();
    x.beginPath();
    path(x);
    x.lineWidth = width;
    x.strokeStyle = color;
    x.stroke();
    x.beginPath();
    path(x);
    x.lineWidth = width * 0.35;
    x.strokeStyle = "rgba(255,255,255,0.22)";
    x.stroke();
  }

  /* ---------------- coats ---------------- */
  const COATS = {
    ginger: { fur: "#f6a04d", stripe: "#d9702b", light: "#ffe3c2", pattern: "tabby" },
    gray: { fur: "#9aa6b4", stripe: "#6f7b8a", light: "#e3e8ee", pattern: "tabby" },
    black: { fur: "#3b3546", stripe: "#3b3546", light: "#5a5268", pattern: "solid", eye: "#ffe7a8" },
    cream: { fur: "#f3d7a5", stripe: "#ddb279", light: "#fff4df", pattern: "tabby" },
    calico: { fur: "#fbf4e8", stripe: "#ec8a45", light: "#ffffff", pattern: "calico", patch2: "#3b3546" },
    tux: { fur: "#2f2c38", stripe: "#2f2c38", light: "#ffffff", pattern: "tux", eye: "#ffe7a8" },
    siamese: { fur: "#f6ead6", stripe: "#6b4f3f", light: "#fffaf0", pattern: "points" },
    snow: { fur: "#fbf8f4", stripe: "#fbf8f4", light: "#ffffff", pattern: "solid" },
    lilac: { fur: "#c3bde0", stripe: "#a39cc9", light: "#f1eefb", pattern: "tabby" },
  };

  const OBSTACLE_CATS = ["ginger", "gray", "black", "cream", "calico", "tux", "siamese"].map((id) => ({ key: `cat-${id}`, coat: id }));

  /* ---------------- sleeping cat (front view, loaf) ---------------- */
  function drawLoaf(x, coatId, W) {
    const c = COATS[coatId];
    const cx = W / 2;
    const wide = W > 160;
    contactShadow(x, cx, 110, W * 0.46, 11);

    // tail wrapped round the front
    tube(x, (p) => {
      p.moveTo(W - 22, 98);
      p.quadraticCurveTo(W - 14, 112, cx + 20, 111);
    }, 11, c.pattern === "points" ? c.stripe : c.fur);

    // body
    const body = (p) => {
      p.moveTo(14, 104);
      p.bezierCurveTo(4, 70, 30, 40, cx, 40);
      p.bezierCurveTo(W - 30, 40, W - 4, 70, W - 14, 104);
      p.quadraticCurveTo(cx, 116, 14, 104);
      p.closePath();
    };
    shape(x, body, c.fur, [8, 40, W - 16, 72], {
      detail: (d) => {
        if (c.pattern === "tabby") {
          d.strokeStyle = c.stripe;
          d.lineWidth = 5;
          const n = wide ? 7 : 4;
          for (let i = 0; i < n; i += 1) {
            const sx = 22 + i * ((W - 44) / (n - 1));
            if (Math.abs(sx - cx) < 34) continue;
            d.beginPath();
            d.moveTo(sx - 6, 52);
            d.quadraticCurveTo(sx + 4, 70, sx - 2, 88);
            d.stroke();
          }
        } else if (c.pattern === "calico") {
          d.fillStyle = c.stripe;
          d.beginPath();
          d.ellipse(26, 70, 26, 22, 0.3, 0, Math.PI * 2);
          d.fill();
          d.fillStyle = c.patch2;
          d.beginPath();
          d.ellipse(W - 28, 66, 22, 20, -0.3, 0, Math.PI * 2);
          d.fill();
        } else if (c.pattern === "tux") {
          d.fillStyle = c.light;
          d.beginPath();
          d.ellipse(cx, 104, 30, 26, 0, 0, Math.PI * 2);
          d.fill();
        } else if (c.pattern === "points") {
          const g = d.createLinearGradient(0, 40, 0, 112);
          g.addColorStop(0.6, "rgba(107,79,63,0)");
          g.addColorStop(1, "rgba(107,79,63,0.35)");
          d.fillStyle = g;
          d.fillRect(0, 40, W, 80);
        }
      },
    });

    // front paws
    const pawColor = c.pattern === "points" ? c.stripe : c.light;
    const paws = wide ? [cx - 62, cx - 18, cx + 18, cx + 62] : [cx - 17, cx + 17];
    paws.forEach((px) => shape(x, ellipsePath(px, 106, 12, 7.5), pawColor, [px - 12, 98, 24, 16], { gloss: false, lw: 2.6 }));
    x.strokeStyle = rgba(INK, 0.55);
    x.lineWidth = 1.4;
    paws.forEach((px) => {
      x.beginPath();
      x.moveTo(px - 3, 102);
      x.lineTo(px - 3, 108);
      x.moveTo(px + 3, 102);
      x.lineTo(px + 3, 108);
      x.stroke();
    });

    // ears
    const earFur = c.pattern === "points" ? c.stripe : c.fur;
    [-1, 1].forEach((s) => {
      const ear = (p) => {
        p.moveTo(cx + s * 34, 50);
        p.lineTo(cx + s * 32, 18);
        p.quadraticCurveTo(cx + s * 31, 12, cx + s * 26, 15);
        p.lineTo(cx + s * 8, 32);
        p.closePath();
      };
      shape(x, ear, earFur, [cx - 36, 12, 72, 40], { gloss: false });
      x.fillStyle = PINK;
      x.beginPath();
      x.moveTo(cx + s * 29, 40);
      x.lineTo(cx + s * 28.5, 22);
      x.lineTo(cx + s * 16, 33);
      x.closePath();
      x.fill();
    });

    // head
    const head = (p) => {
      p.moveTo(cx - 38, 62);
      p.bezierCurveTo(cx - 38, 34, cx - 20, 26, cx, 26);
      p.bezierCurveTo(cx + 20, 26, cx + 38, 34, cx + 38, 62);
      p.bezierCurveTo(cx + 38, 84, cx + 20, 92, cx, 92);
      p.bezierCurveTo(cx - 20, 92, cx - 38, 84, cx - 38, 62);
      p.closePath();
    };
    shape(x, head, c.fur, [cx - 38, 26, 76, 66], {
      detail: (d) => {
        if (c.pattern === "tabby") {
          d.strokeStyle = c.stripe;
          d.lineWidth = 4;
          [[0, 28, 0, 42], [-9, 29, -7, 40], [9, 29, 7, 40]].forEach(([x1, y1, x2, y2]) => {
            d.beginPath();
            d.moveTo(cx + x1, y1);
            d.lineTo(cx + x2, y2);
            d.stroke();
          });
          d.lineWidth = 3;
          [-1, 1].forEach((s) => {
            d.beginPath();
            d.moveTo(cx + s * 38, 62);
            d.lineTo(cx + s * 28, 64);
            d.moveTo(cx + s * 38, 70);
            d.lineTo(cx + s * 29, 70);
            d.stroke();
          });
        } else if (c.pattern === "calico") {
          d.fillStyle = c.patch2;
          d.beginPath();
          d.ellipse(cx - 20, 40, 18, 15, 0.4, 0, Math.PI * 2);
          d.fill();
          d.fillStyle = c.stripe;
          d.beginPath();
          d.ellipse(cx + 22, 36, 16, 12, -0.4, 0, Math.PI * 2);
          d.fill();
        } else if (c.pattern === "tux") {
          d.fillStyle = c.light;
          d.beginPath();
          d.moveTo(cx, 46);
          d.quadraticCurveTo(cx + 22, 70, cx + 18, 94);
          d.lineTo(cx - 18, 94);
          d.quadraticCurveTo(cx - 22, 70, cx, 46);
          d.fill();
        } else if (c.pattern === "points") {
          const g = d.createRadialGradient(cx, 72, 4, cx, 70, 30);
          g.addColorStop(0, c.stripe);
          g.addColorStop(0.55, rgba(c.stripe, 0.75));
          g.addColorStop(1, rgba(c.stripe, 0));
          d.fillStyle = g;
          d.fillRect(cx - 40, 40, 80, 60);
        }
      },
    });

    // muzzle
    if (c.pattern !== "tux" && c.pattern !== "points") {
      x.fillStyle = rgba(c.light, 0.95);
      x.beginPath();
      x.ellipse(cx - 7, 73, 10, 8, 0, 0, Math.PI * 2);
      x.ellipse(cx + 7, 73, 10, 8, 0, 0, Math.PI * 2);
      x.fill();
    }

    // blush
    [-1, 1].forEach((s) => {
      const g = x.createRadialGradient(cx + s * 24, 72, 0, cx + s * 24, 72, 9);
      g.addColorStop(0, rgba(PINK, 0.75));
      g.addColorStop(1, rgba(PINK, 0));
      x.fillStyle = g;
      x.beginPath();
      x.arc(cx + s * 24, 72, 9, 0, Math.PI * 2);
      x.fill();
    });

    // sleepy eyes with lashes
    const eye = c.eye ? c.eye : INK;
    x.strokeStyle = eye;
    [-1, 1].forEach((s) => {
      x.lineWidth = 3.2;
      x.beginPath();
      x.arc(cx + s * 15, 58, 7, Math.PI * 0.12, Math.PI * 0.88);
      x.stroke();
      x.lineWidth = 1.6;
      x.beginPath();
      x.moveTo(cx + s * 21.5, 61);
      x.lineTo(cx + s * 25, 59);
      x.stroke();
    });

    // nose and mouth
    x.fillStyle = PINK;
    x.strokeStyle = PINK_DARK;
    x.lineWidth = 1.2;
    x.beginPath();
    x.moveTo(cx - 4.5, 67);
    x.quadraticCurveTo(cx, 65, cx + 4.5, 67);
    x.quadraticCurveTo(cx, 73, cx - 4.5, 67);
    x.fill();
    x.stroke();
    x.strokeStyle = eye;
    x.lineWidth = 1.8;
    x.beginPath();
    x.arc(cx - 3.5, 72, 3.5, 0.1, Math.PI * 0.9);
    x.moveTo(cx + 7, 72);
    x.arc(cx + 3.5, 72, 3.5, 0.1, Math.PI * 0.9);
    x.stroke();

    // whiskers
    x.strokeStyle = rgba(c.eye ? "#ffffff" : INK, 0.55);
    x.lineWidth = 1.2;
    [-1, 1].forEach((s) => {
      x.beginPath();
      x.moveTo(cx + s * 26, 75);
      x.quadraticCurveTo(cx + s * 40, 72, cx + s * 50, 74);
      x.moveTo(cx + s * 26, 79);
      x.quadraticCurveTo(cx + s * 40, 80, cx + s * 49, 84);
      x.stroke();
    });
  }

  /* ---------------- player cat (back view) on a skateboard ---------------- */
  const BOARDS = {
    sky: { deck: "#4aa3e8", trim: "#ffffff", wheel: "#ffd166" },
    cherry: { deck: "#e63946", trim: "#ffd166", wheel: "#ffffff", flames: true },
    mint: { deck: "#3ccf91", trim: "#e9fff4", wheel: "#ff8fab" },
    grape: { deck: "#8f5bd7", trim: "#ffd6f5", wheel: "#70e0ff", stars: true },
    wood: { deck: "#b07a45", trim: "#e7c59a", wheel: "#f4e3c1", wood: true },
    rainbow: { deck: "#ff6b6b", trim: "#ffffff", wheel: "#ffffff", rainbow: true },
    gold: { deck: "#f6c344", trim: "#fff3c4", wheel: "#2f2c38", shine: true },
    laser: { deck: "#2b2d42", trim: "#ff4d6d", wheel: "#ff4d6d", laser: true },
    pickle: { deck: "#6a994e", trim: "#d8f3a6", wheel: "#f2e8cf", pickle: true },
    galaxy: { deck: "#3c1874", trim: "#c8b6ff", wheel: "#ffe066", stars: true, galaxy: true },
  };

  function drawBoard(x, b) {
    contactShadow(x, 60, 146, 54, 8, 0.38);
    [24, 96].forEach((wx) => {
      shape(x, ellipsePath(wx, 140, 8.5, 8.5), "#2f2c38", [wx - 9, 131, 18, 18], { gloss: false, lw: 2.6 });
      shape(x, ellipsePath(wx, 140, 4, 4), b.wheel, [wx - 4, 136, 8, 8], { gloss: false, outline: false });
    });
    shape(x, roundRectPath(6, 122, 108, 14, 7), b.deck, [6, 122, 108, 14], {
      gloss: false,
      detail: (d) => {
        if (b.rainbow) {
          ["#ff6b6b", "#ffa94d", "#ffd43b", "#69db7c", "#4dabf7", "#9775fa"].forEach((col, i) => {
            d.fillStyle = col;
            d.fillRect(6 + i * 18, 122, 18, 14);
          });
        }
        if (b.flames) {
          d.fillStyle = "#ffd166";
          for (let i = 0; i < 4; i += 1) {
            d.beginPath();
            d.moveTo(14 + i * 22, 136);
            d.quadraticCurveTo(22 + i * 22, 124, 30 + i * 22, 136);
            d.fill();
          }
        }
        if (b.stars) {
          d.fillStyle = b.trim;
          [20, 48, 76, 100].forEach((sx) => {
            d.beginPath();
            d.arc(sx, 130, 2.2, 0, Math.PI * 2);
            d.fill();
          });
        }
        if (b.wood) {
          d.strokeStyle = rgba("#6b4423", 0.5);
          d.lineWidth = 1;
          for (let i = 0; i < 3; i += 1) {
            d.beginPath();
            d.moveTo(8, 127 + i * 3);
            d.bezierCurveTo(40, 125 + i * 3, 70, 131 + i * 3, 112, 127 + i * 3);
            d.stroke();
          }
        }
        if (b.galaxy) {
          const gg = d.createLinearGradient(6, 0, 114, 0);
          gg.addColorStop(0, "#3c1874");
          gg.addColorStop(0.5, "#6930c3");
          gg.addColorStop(1, "#1b1b3a");
          d.fillStyle = gg;
          d.fillRect(6, 122, 108, 14);
          d.fillStyle = "#ffe066";
          [18, 40, 63, 88, 104].forEach((sx, i) => {
            d.beginPath();
            d.arc(sx, 127 + (i % 2) * 5, 1.8, 0, Math.PI * 2);
            d.fill();
          });
        }
        if (b.laser) {
          d.fillStyle = "#ff4d6d";
          d.fillRect(6, 128, 108, 2.4);
          d.fillStyle = "rgba(255,77,109,0.35)";
          d.fillRect(6, 126, 108, 6);
          d.fillStyle = "#ff4d6d";
          d.beginPath();
          d.arc(96, 129, 3.4, 0, Math.PI * 2);
          d.fill();
        }
        if (b.pickle) {
          d.fillStyle = "rgba(216,243,166,0.7)";
          [16, 34, 52, 70, 88, 104].forEach((sx, i) => {
            d.beginPath();
            d.ellipse(sx, 129 + (i % 2 ? 2 : -2), 2.6, 1.6, 0, 0, Math.PI * 2);
            d.fill();
          });
        }
        if (b.shine) {
          d.fillStyle = "rgba(255,255,255,0.55)";
          d.fillRect(30, 122, 8, 14);
          d.fillRect(42, 122, 3, 14);
        }
        d.fillStyle = b.trim;
        d.fillRect(6, 122, 108, 3);
      },
    });
  }

  function drawPlayerCat(x, coatId) {
    const c = COATS[coatId];
    const furBack = c.pattern === "points" ? mix(c.fur, c.stripe, 0.15) : c.fur;
    const tail = (p) => {
      p.moveTo(84, 112);
      p.bezierCurveTo(112, 108, 116, 76, 104, 58);
      p.quadraticCurveTo(100, 50, 106, 44);
    };
    tube(x, tail, 11, c.pattern === "points" ? c.stripe : c.fur);
    if (c.pattern === "tabby") {
      x.strokeStyle = c.stripe;
      x.lineWidth = 11;
      x.lineCap = "butt";
      x.setLineDash([5, 7]);
      x.beginPath();
      tail(x);
      x.stroke();
      x.setLineDash([]);
      x.lineCap = "round";
    }

    const body = (p) => {
      p.moveTo(60, 60);
      p.bezierCurveTo(94, 60, 102, 96, 98, 116);
      p.quadraticCurveTo(60, 128, 22, 116);
      p.bezierCurveTo(18, 96, 26, 60, 60, 60);
      p.closePath();
    };
    shape(x, body, furBack, [18, 60, 84, 64], {
      detail: (d) => {
        if (c.pattern === "tabby") {
          d.strokeStyle = c.stripe;
          d.lineWidth = 5;
          [74, 88, 102].forEach((y, i) => {
            d.beginPath();
            d.moveTo(32 - i * 2, y);
            d.quadraticCurveTo(60, y + 6, 88 + i * 2, y);
            d.stroke();
          });
        } else if (c.pattern === "calico") {
          d.fillStyle = c.stripe;
          d.beginPath();
          d.ellipse(38, 86, 18, 16, 0.2, 0, Math.PI * 2);
          d.fill();
          d.fillStyle = c.patch2;
          d.beginPath();
          d.ellipse(80, 100, 16, 14, 0, 0, Math.PI * 2);
          d.fill();
        }
      },
    });

    [36, 84].forEach((fx) => shape(x, ellipsePath(fx, 120, 15, 7), furBack, [fx - 15, 113, 30, 14], { gloss: false, lw: 2.8 }));

    [-1, 1].forEach((s) => {
      const ear = (p) => {
        p.moveTo(60 + s * 26, 38);
        p.lineTo(60 + s * 26, 8);
        p.quadraticCurveTo(60 + s * 25, 3, 60 + s * 20, 6);
        p.lineTo(60 + s * 6, 22);
        p.closePath();
      };
      shape(x, ear, c.pattern === "points" ? c.stripe : c.fur, [30, 3, 60, 36], { gloss: false });
    });

    shape(x, ellipsePath(60, 40, 30, 27), furBack, [30, 13, 60, 54], {
      detail: (d) => {
        if (c.pattern === "tabby") {
          d.strokeStyle = c.stripe;
          d.lineWidth = 4;
          [[0, 14, 0, 30], [-10, 16, -8, 28], [10, 16, 8, 28]].forEach(([x1, y1, x2, y2]) => {
            d.beginPath();
            d.moveTo(60 + x1, y1);
            d.lineTo(60 + x2, y2);
            d.stroke();
          });
        } else if (c.pattern === "calico") {
          d.fillStyle = c.patch2;
          d.beginPath();
          d.ellipse(72, 28, 16, 13, 0, 0, Math.PI * 2);
          d.fill();
        } else if (c.pattern === "points") {
          d.fillStyle = rgba(c.stripe, 0.35);
          d.beginPath();
          d.ellipse(60, 14, 26, 10, 0, 0, Math.PI * 2);
          d.fill();
        }
      },
    });
    x.fillStyle = furBack;
    x.strokeStyle = INK;
    x.lineWidth = 2.4;
    [-1, 1].forEach((s) => {
      x.beginPath();
      x.moveTo(60 + s * 28, 44);
      x.lineTo(60 + s * 35, 50);
      x.lineTo(60 + s * 27, 54);
      x.fill();
      x.stroke();
    });
  }

  /* ---------------- hats (top of the player's head is at y ~ 14) ---------------- */
  const HATS = {
    none: () => {},
    scarf: (x) => {
      shape(x, roundRectPath(30, 58, 60, 11, 5.5), "#e63946", [30, 58, 60, 11], { gloss: false });
      shape(x, (p) => {
        p.moveTo(36, 64);
        p.lineTo(20, 84);
        p.lineTo(30, 88);
        p.lineTo(44, 68);
        p.closePath();
      }, "#d62839", [20, 64, 24, 24], { gloss: false });
      x.fillStyle = "rgba(255,255,255,0.7)";
      [38, 52, 66, 80].forEach((sx) => x.fillRect(sx, 60, 5, 7));
    },
    helmet: (x) => {
      shape(x, (p) => {
        p.moveTo(28, 34);
        p.bezierCurveTo(28, 6, 92, 6, 92, 34);
        p.lineTo(28, 34);
        p.closePath();
      }, "#3a86ff", [28, 8, 64, 26]);
      shape(x, roundRectPath(54, 8, 12, 26, 6), "#ffffff", [54, 8, 12, 26], { gloss: false, lw: 2 });
      shape(x, roundRectPath(24, 31, 72, 7, 3.5), "#2667cc", [24, 31, 72, 7], { gloss: false });
    },
    bow: (x) => {
      [-1, 1].forEach((s) => shape(x, (p) => {
        p.moveTo(60, 18);
        p.quadraticCurveTo(60 + s * 24, 0, 60 + s * 22, 26);
        p.closePath();
      }, "#ff6fae", [36, 2, 48, 26], { gloss: false }));
      shape(x, ellipsePath(60, 18, 6, 6), "#e0478f", [54, 12, 12, 12], { gloss: false });
    },
    bandana: (x) => {
      shape(x, (p) => {
        p.moveTo(30, 30);
        p.bezierCurveTo(40, 12, 80, 12, 90, 30);
        p.lineTo(30, 30);
        p.closePath();
      }, "#2a9d8f", [30, 14, 60, 16], {
        detail: (d) => {
          d.fillStyle = "#ffffff";
          [[42, 24], [56, 20], [70, 22], [80, 27]].forEach(([dx, dy]) => {
            d.beginPath();
            d.arc(dx, dy, 2, 0, Math.PI * 2);
            d.fill();
          });
        },
      });
      shape(x, (p) => {
        p.moveTo(84, 26);
        p.lineTo(102, 18);
        p.lineTo(98, 36);
        p.closePath();
      }, "#238b7e", [84, 18, 18, 18], { gloss: false });
    },
    propeller: (x) => {
      shape(x, (p) => {
        p.moveTo(36, 24);
        p.bezierCurveTo(36, 4, 84, 4, 84, 24);
        p.closePath();
      }, "#ffbe0b", [36, 6, 48, 18], {
        detail: (d) => {
          d.fillStyle = "#e63946";
          d.beginPath();
          d.moveTo(60, 6);
          d.lineTo(70, 24);
          d.lineTo(50, 24);
          d.fill();
        },
      });
      x.fillStyle = INK;
      x.fillRect(58.5, -2, 3, 9);
      shape(x, ellipsePath(48, -2, 12, 3.5), "#3a86ff", [36, -6, 24, 7], { gloss: false, lw: 2 });
      shape(x, ellipsePath(72, -2, 12, 3.5), "#e63946", [60, -6, 24, 7], { gloss: false, lw: 2 });
    },
    cowboy: (x) => {
      shape(x, (p) => {
        p.moveTo(14, 26);
        p.quadraticCurveTo(60, 40, 106, 26);
        p.quadraticCurveTo(96, 18, 86, 22);
        p.lineTo(34, 22);
        p.quadraticCurveTo(24, 18, 14, 26);
        p.closePath();
      }, "#a0652e", [14, 18, 92, 18], { gloss: false });
      shape(x, (p) => {
        p.moveTo(36, 24);
        p.bezierCurveTo(34, -4, 50, 2, 60, 6);
        p.bezierCurveTo(70, 2, 86, -4, 84, 24);
        p.closePath();
      }, "#b8773a", [34, 0, 52, 24]);
      x.fillStyle = "#5c3a1d";
      x.fillRect(36, 17, 48, 5);
    },
    flower: (x) => {
      const cx = 80;
      const cy = 18;
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        shape(x, ellipsePath(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7, 5.5, 5.5), "#ff8fab", [cx - 13, cy - 13, 26, 26], { gloss: false, lw: 1.8 });
      }
      shape(x, ellipsePath(cx, cy, 5, 5), "#ffd166", [cx - 5, cy - 5, 10, 10], { gloss: false, lw: 1.8 });
    },
    headphones: (x) => {
      x.strokeStyle = INK;
      x.lineWidth = 9;
      x.beginPath();
      x.arc(60, 40, 32, Math.PI * 1.08, Math.PI * 1.92);
      x.stroke();
      x.strokeStyle = "#ff595e";
      x.lineWidth = 5;
      x.stroke();
      [-1, 1].forEach((s) => shape(x, roundRectPath(60 + s * 32 - 7, 30, 14, 22, 6), "#2f2c38", [60 + s * 32 - 7, 30, 14, 22], { gloss: false }));
    },
    tophat: (x) => {
      shape(x, roundRectPath(26, 18, 68, 9, 4.5), "#26232e", [26, 18, 68, 9], { gloss: false });
      shape(x, roundRectPath(38, -14, 44, 34, 4), "#2f2c38", [38, -14, 44, 34]);
      x.fillStyle = "#c1121f";
      x.fillRect(39.6, 10, 40.8, 6);
    },
    party: (x) => {
      shape(x, (p) => {
        p.moveTo(42, 24);
        p.lineTo(62, -22);
        p.lineTo(80, 24);
        p.closePath();
      }, "#4cc9f0", [42, -22, 38, 46], {
        detail: (d) => {
          d.strokeStyle = "#ff4d6d";
          d.lineWidth = 5;
          [-6, 6, 18].forEach((yy) => {
            d.beginPath();
            d.moveTo(40, yy + 6);
            d.lineTo(84, yy - 6);
            d.stroke();
          });
        },
      });
      shape(x, ellipsePath(62, -22, 6, 6), "#ffd166", [56, -28, 12, 12], { gloss: false, lw: 2 });
    },
    wizard: (x) => {
      shape(x, ellipsePath(60, 24, 40, 8), "#4c3b8f", [20, 16, 80, 16], { gloss: false });
      shape(x, (p) => {
        p.moveTo(38, 24);
        p.quadraticCurveTo(56, 4, 70, -28);
        p.quadraticCurveTo(74, 0, 84, 24);
        p.closePath();
      }, "#5a47a8", [38, -28, 46, 52], {
        detail: (d) => {
          d.fillStyle = "#ffd166";
          [[56, 10], [68, -4], [72, 14]].forEach(([sx, sy]) => {
            d.beginPath();
            d.arc(sx, sy, 2.4, 0, Math.PI * 2);
            d.fill();
          });
        },
      });
    },
    crown: (x) => {
      shape(x, (p) => {
        p.moveTo(36, 26);
        p.lineTo(34, 2);
        p.lineTo(46, 12);
        p.lineTo(60, -4);
        p.lineTo(74, 12);
        p.lineTo(86, 2);
        p.lineTo(84, 26);
        p.closePath();
      }, "#ffc300", [34, -4, 52, 30]);
      [[60, 14, "#e63946"], [45, 19, "#3a86ff"], [75, 19, "#2a9d8f"]].forEach(([gx, gy, col]) => shape(x, ellipsePath(gx, gy, 3.6, 3.6), col, [gx - 4, gy - 4, 8, 8], { lw: 1.6, gloss: false }));
    },
  };

  Object.assign(HATS, {
    halo: (x) => {
      x.save();
      x.shadowColor = "rgba(255,224,102,0.9)";
      x.shadowBlur = 8;
      x.lineWidth = 6;
      x.strokeStyle = "#ffd43b";
      x.beginPath();
      x.ellipse(60, 2, 24, 7, 0, 0, Math.PI * 2);
      x.stroke();
      x.restore();
      x.lineWidth = 2;
      x.strokeStyle = INK;
      x.beginPath();
      x.ellipse(60, 2, 27.5, 10, 0, 0, Math.PI * 2);
      x.stroke();
      x.beginPath();
      x.ellipse(60, 2, 20.5, 4, 0, 0, Math.PI * 2);
      x.stroke();
    },
    cucumber: (x) => {
      x.save();
      x.translate(60, 10);
      x.rotate(-0.35);
      drawCucumberShape(x, -30, -9, 60, 18);
      x.restore();
    },
  });

  function drawCucumberShape(x, bx, by, w, h) {
    shape(x, roundRectPath(bx, by, w, h, h / 2), "#4f8f3a", [bx, by, w, h], {
      detail: (d) => {
        d.fillStyle = "rgba(200,240,150,0.55)";
        for (let i = 0; i < 7; i += 1) {
          d.beginPath();
          d.ellipse(bx + w * (0.12 + i * 0.13), by + h * (i % 2 ? 0.35 : 0.62), w * 0.025, h * 0.09, 0, 0, Math.PI * 2);
          d.fill();
        }
        d.fillStyle = "#2f6b22";
        d.fillRect(bx, by + h * 0.78, w, h * 0.22);
      },
    });
    shape(x, ellipsePath(bx + w - h * 0.25, by + h / 2, h * 0.2, h * 0.32), "#cde8a0", [bx + w - h * 0.45, by, h * 0.4, h], { gloss: false, lw: 1.6 });
  }

  /* ---------------- level & hazard extras ---------------- */
  function drawCucumber(x) {
    contactShadow(x, 50, 64, 40, 7);
    drawCucumberShape(x, 8, 26, 84, 32);
    // judging eyes: it knows what it did
    x.fillStyle = "#ffffff";
    [[34, 38], [50, 38]].forEach(([ex, ey]) => {
      x.beginPath();
      x.ellipse(ex, ey, 6, 7, 0, 0, Math.PI * 2);
      x.fill();
      x.lineWidth = 1.8;
      x.strokeStyle = INK;
      x.stroke();
      x.fillStyle = INK;
      x.beginPath();
      x.arc(ex + 1.5, ey + 1.5, 2.8, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#ffffff";
    });
    x.lineWidth = 2.2;
    x.strokeStyle = INK;
    x.beginPath();
    x.moveTo(36, 50);
    x.quadraticCurveTo(42, 46, 48, 50);
    x.stroke();
  }

  function drawVacuum(x, coat) {
    contactShadow(x, 60, 104, 56, 9, 0.4);
    shape(x, ellipsePath(60, 88, 54, 18), "#495057", [6, 70, 108, 36], { gloss: false });
    shape(x, ellipsePath(60, 82, 50, 14), "#dee2e6", [10, 68, 100, 28], { gloss: true, lw: 2.6 });
    shape(x, ellipsePath(60, 80, 10, 3.6), "#51cf66", [50, 76, 20, 8], { gloss: false, lw: 1.6, shade: false });
    // a smug cat riding along
    x.save();
    x.translate(20, 2);
    x.scale(80 / 140, 80 / 140);
    drawLoaf(x, coat, 140);
    x.restore();
  }

  function drawLaser(x) {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.18, "rgba(255,77,109,1)");
    g.addColorStop(0.45, "rgba(255,77,109,0.45)");
    g.addColorStop(1, "rgba(255,77,109,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }

  function drawWarn(x) {
    // Hazard ground marker: a ring with a gap pattern so it reads without colour.
    x.save();
    x.translate(60, 20);
    x.scale(1, 0.32);
    x.lineWidth = 10;
    x.strokeStyle = "rgba(255,255,255,0.95)";
    x.beginPath();
    x.arc(0, 0, 52, 0, Math.PI * 2);
    x.stroke();
    x.lineWidth = 7;
    x.strokeStyle = "#e63946";
    x.setLineDash([22, 10]);
    x.beginPath();
    x.arc(0, 0, 52, 0, Math.PI * 2);
    x.stroke();
    x.restore();
  }

  function drawFinish(x) {
    const W = 320;
    [[14, 0], [W - 26, 1]].forEach(([px]) => shape(x, roundRectPath(px, 40, 12, 132, 4), "#f8f9fa", [px, 40, 12, 132], { gloss: false, lw: 2.6 }));
    shape(x, roundRectPath(4, 18, W - 8, 46, 14), "#ffffff", [4, 18, W - 8, 46], {
      gloss: false,
      detail: (d) => {
        const sq = 11.5;
        for (let r = 0; r < 4; r += 1) {
          for (let c = 0; c < 28; c += 1) {
            if ((r + c) % 2 === 0) {
              d.fillStyle = INK;
              d.fillRect(4 + c * sq, 18 + r * sq, sq, sq);
            }
          }
        }
      },
    });
    shape(x, roundRectPath(W / 2 - 86, 4, 172, 50, 18), "#ff7a3d", [W / 2 - 86, 4, 172, 50], {});
    x.font = "700 30px Fredoka, ui-rounded, sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.lineWidth = 6;
    x.strokeStyle = INK;
    x.strokeText("NAP SPOT", W / 2, 30);
    x.fillStyle = "#ffffff";
    x.fillText("NAP SPOT", W / 2, 30);
  }

  function drawStar(x, fill) {
    shape(x, (p) => {
      for (let i = 0; i < 10; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 13 : 30;
        const px = 32 + Math.cos(a) * r;
        const py = 34 + Math.sin(a) * r;
        if (i) p.lineTo(px, py);
        else p.moveTo(px, py);
      }
      p.closePath();
    }, fill, [2, 4, 60, 60], { lw: 3.4 });
  }

  /* ---------------- roadside extras ---------------- */
  const BILLBOARDS = [
    ["NAP ZONE", "next 40 miles", "#ff8a3d"],
    ["FISH", "2 MI →", "#4aa3e8"],
    ["BEWARE OF", "CUCUMBERS", "#3f9e5a"],
    ["SLOW", "cats napping", "#ffc300"],
    ["NO DOGS", "(obviously)", "#e63946"],
    ["LITTER BOX", "5 MI", "#8f5bd7"],
  ];

  function drawBillboard(x, [l1, l2, col]) {
    contactShadow(x, 80, 150, 66, 6, 0.3);
    [36, 118].forEach((px) => shape(x, roundRectPath(px, 60, 8, 92, 2), "#8a5a32", [px, 60, 8, 92], { gloss: false, lw: 2.4 }));
    shape(x, roundRectPath(6, 8, 148, 80, 10), "#fff4e0", [6, 8, 148, 80], {
      gloss: false,
      detail: (d) => {
        d.fillStyle = col;
        d.fillRect(6, 8, 148, 14);
        d.fillRect(6, 78, 148, 10);
      },
    });
    // a sleepy cat peeking over the top
    shape(x, (p) => {
      p.moveTo(112, 12);
      p.lineTo(114, -2);
      p.lineTo(122, 6);
      p.lineTo(132, 6);
      p.lineTo(140, -2);
      p.lineTo(142, 12);
      p.closePath();
    }, "#f39c4a", [112, -2, 30, 14], { gloss: false, lw: 2.2 });
    x.strokeStyle = INK;
    x.lineWidth = 1.6;
    x.beginPath();
    x.moveTo(119, 10);
    x.quadraticCurveTo(122, 12, 125, 10);
    x.moveTo(129, 10);
    x.quadraticCurveTo(132, 12, 135, 10);
    x.stroke();
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = INK;
    x.font = `700 ${l1.length > 8 ? 22 : 28}px Fredoka, ui-rounded, sans-serif`;
    x.fillText(l1, 80, 42);
    x.font = "600 15px Fredoka, ui-rounded, sans-serif";
    x.fillStyle = tone(col, -0.35);
    x.fillText(l2, 80, 66);
  }

  function drawSkull(x) {
    contactShadow(x, 40, 44, 30, 5, 0.3);
    // horns
    shape(x, (p) => {
      p.moveTo(26, 22);
      p.quadraticCurveTo(6, 22, 4, 6);
      p.quadraticCurveTo(14, 14, 28, 14);
      p.closePath();
    }, "#f1e6d0", [4, 6, 24, 16], { gloss: false, lw: 2.2 });
    shape(x, (p) => {
      p.moveTo(54, 22);
      p.quadraticCurveTo(74, 22, 76, 6);
      p.quadraticCurveTo(66, 14, 52, 14);
      p.closePath();
    }, "#f1e6d0", [52, 6, 24, 16], { gloss: false, lw: 2.2 });
    shape(x, (p) => {
      p.moveTo(24, 14);
      p.quadraticCurveTo(40, 6, 56, 14);
      p.quadraticCurveTo(58, 30, 48, 40);
      p.quadraticCurveTo(40, 46, 32, 40);
      p.quadraticCurveTo(22, 30, 24, 14);
      p.closePath();
    }, "#fbf4e6", [22, 6, 36, 40], { lw: 2.4 });
    x.fillStyle = INK;
    [[33, 22], [47, 22]].forEach(([ex, ey]) => {
      x.beginPath();
      x.ellipse(ex, ey, 4, 4.5, 0, 0, Math.PI * 2);
      x.fill();
    });
    x.beginPath();
    x.ellipse(37, 35, 1.4, 2, 0, 0, Math.PI * 2);
    x.ellipse(43, 35, 1.4, 2, 0, 0, Math.PI * 2);
    x.fill();
    // a tiny flower on the skull: it's a cute desert
    x.fillStyle = "#ff8fab";
    [[0, -3], [3, 0], [0, 3], [-3, 0]].forEach(([dx, dy]) => {
      x.beginPath();
      x.arc(52 + dx, 14 + dy, 2.4, 0, Math.PI * 2);
      x.fill();
    });
    x.fillStyle = "#ffd43b";
    x.beginPath();
    x.arc(52, 14, 1.8, 0, Math.PI * 2);
    x.fill();
  }

  function drawFlowers(x) {
    contactShadow(x, 32, 40, 26, 4, 0.25);
    x.strokeStyle = "#3f7d3a";
    x.lineWidth = 2.2;
    const heads = [[14, 16, "#ff6b8b"], [30, 8, "#ffd43b"], [46, 14, "#c77dff"], [24, 22, "#ff922b"], [40, 24, "#ff6b8b"]];
    heads.forEach(([hx, hy]) => {
      x.beginPath();
      x.moveTo(32, 40);
      x.quadraticCurveTo((32 + hx) / 2, 32, hx, hy);
      x.stroke();
    });
    shape(x, ellipsePath(32, 36, 18, 6), "#5c9e4a", [14, 30, 36, 12], { gloss: false, lw: 2 });
    heads.forEach(([hx, hy, col]) => {
      x.fillStyle = col;
      for (let k = 0; k < 5; k += 1) {
        const a = (k / 5) * Math.PI * 2;
        x.beginPath();
        x.arc(hx + Math.cos(a) * 3.4, hy + Math.sin(a) * 3.4, 3, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = "#fff3bf";
      x.beginPath();
      x.arc(hx, hy, 2, 0, Math.PI * 2);
      x.fill();
    });
  }

  function drawBeam(x) {
    // A forward light cone: narrow and bright at the board, wide and faint ahead.
    const g = x.createLinearGradient(0, 400, 0, 0);
    g.addColorStop(0, "rgba(255,236,170,0.55)");
    g.addColorStop(0.5, "rgba(255,226,150,0.22)");
    g.addColorStop(1, "rgba(255,220,140,0)");
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(80, 400);
    x.lineTo(120, 400);
    x.lineTo(200, 0);
    x.lineTo(0, 0);
    x.closePath();
    x.fill();
  }

  /* ---------------- items ---------------- */
  function drawFish(x) {
    contactShadow(x, 38, 50, 26, 4, 0.25);
    shape(x, (p) => {
      p.moveTo(54, 22);
      p.lineTo(70, 8);
      p.quadraticCurveTo(66, 22, 70, 36);
      p.closePath();
    }, "#f08c1f", [54, 8, 16, 28], { gloss: false });
    shape(x, (p) => {
      p.moveTo(6, 22);
      p.bezierCurveTo(14, 4, 46, 2, 58, 22);
      p.bezierCurveTo(46, 42, 14, 40, 6, 22);
      p.closePath();
    }, "#ffc53d", [6, 6, 52, 34], {
      detail: (d) => {
        const g = d.createLinearGradient(0, 6, 0, 40);
        g.addColorStop(0, "#ffe27a");
        g.addColorStop(1, "#f59f1b");
        d.fillStyle = g;
        d.fillRect(0, 0, 70, 50);
        d.strokeStyle = rgba("#d97706", 0.65);
        d.lineWidth = 1.4;
        for (let i = 0; i < 4; i += 1) {
          for (let j = 0; j < 3; j += 1) {
            d.beginPath();
            d.arc(24 + i * 8, 14 + j * 8 + (i % 2) * 4, 4, -Math.PI * 0.5, Math.PI * 0.5);
            d.stroke();
          }
        }
      },
    });
    shape(x, (p) => {
      p.moveTo(24, 10);
      p.quadraticCurveTo(32, 0, 40, 8);
      p.closePath();
    }, "#f08c1f", [24, 0, 16, 10], { gloss: false, lw: 2.2 });
    shape(x, ellipsePath(17, 19, 5, 5), "#ffffff", [12, 14, 10, 10], { gloss: false, shade: false, lw: 2 });
    x.fillStyle = INK;
    x.beginPath();
    x.arc(16.4, 19.5, 2.6, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#ffffff";
    x.beginPath();
    x.arc(15.6, 18.4, 1, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = INK;
    x.lineWidth = 1.6;
    x.beginPath();
    x.arc(12, 26, 3, 0.2, Math.PI * 0.8);
    x.stroke();
  }

  function drawGlow(x, color) {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, rgba(color, 0.85));
    g.addColorStop(0.4, rgba(color, 0.35));
    g.addColorStop(1, rgba(color, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }

  function drawCactus(x) {
    contactShadow(x, 46, 136, 34, 7);
    const green = "#3f9e5a";
    const cyl = (d, bx, bw) => {
      const g = d.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, "#2f7d45");
      g.addColorStop(0.35, "#5cc27a");
      g.addColorStop(0.7, green);
      g.addColorStop(1, "#246b3a");
      d.fillStyle = g;
      d.fillRect(bx - 2, 0, bw + 4, 150);
      d.strokeStyle = rgba("#1d5a30", 0.55);
      d.lineWidth = 1.4;
      for (let i = 1; i < 4; i += 1) {
        d.beginPath();
        d.moveTo(bx + (bw * i) / 4, 0);
        d.lineTo(bx + (bw * i) / 4, 150);
        d.stroke();
      }
    };
    shape(x, (p) => {
      p.moveTo(36, 88);
      p.lineTo(22, 88);
      p.quadraticCurveTo(10, 88, 10, 76);
      p.lineTo(10, 48);
      p.quadraticCurveTo(10, 38, 18, 38);
      p.quadraticCurveTo(26, 38, 26, 48);
      p.lineTo(26, 72);
      p.lineTo(36, 72);
      p.closePath();
    }, green, [10, 38, 26, 50], { detail: (d) => cyl(d, 10, 16), gloss: false });
    shape(x, (p) => {
      p.moveTo(56, 74);
      p.lineTo(70, 74);
      p.quadraticCurveTo(82, 74, 82, 62);
      p.lineTo(82, 32);
      p.quadraticCurveTo(82, 22, 74, 22);
      p.quadraticCurveTo(66, 22, 66, 32);
      p.lineTo(66, 58);
      p.lineTo(56, 58);
      p.closePath();
    }, green, [56, 22, 26, 52], { detail: (d) => cyl(d, 66, 16), gloss: false });
    shape(x, roundRectPath(32, 10, 28, 128, 14), green, [32, 10, 28, 128], { detail: (d) => cyl(d, 32, 28), gloss: false });
    x.strokeStyle = "#fff6d5";
    x.lineWidth = 1.2;
    const r = seeded(7);
    for (let i = 0; i < 26; i += 1) {
      const sx = 34 + r() * 24;
      const sy = 18 + r() * 110;
      x.beginPath();
      x.moveTo(sx, sy);
      x.lineTo(sx + (r() < 0.5 ? -3 : 3), sy - 2);
      x.stroke();
    }
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      shape(x, ellipsePath(46 + Math.cos(a) * 5, 9 + Math.sin(a) * 5, 4.5, 4.5), "#ff7aa2", [38, 1, 16, 16], { gloss: false, lw: 1.6 });
    }
    shape(x, ellipsePath(46, 9, 3.2, 3.2), "#ffd166", [43, 6, 6, 6], { gloss: false, lw: 1.4 });
  }

  function drawTumbleweed(x) {
    contactShadow(x, 44, 86, 32, 6);
    const r = seeded(42);
    x.beginPath();
    x.arc(44, 44, 36, 0, Math.PI * 2);
    x.fillStyle = "rgba(201,162,107,0.35)";
    x.fill();
    for (let pass = 0; pass < 2; pass += 1) {
      const rr = seeded(42);
      for (let i = 0; i < 34; i += 1) {
        const a0 = rr() * Math.PI * 2;
        const a1 = a0 + 1 + rr() * 2.5;
        const rad = 12 + rr() * 24;
        const ox = (rr() - 0.5) * 14;
        const oy = (rr() - 0.5) * 14;
        x.beginPath();
        x.arc(44 + ox, 44 + oy, rad, a0, a1);
        x.lineWidth = pass === 0 ? 4.6 : 2;
        x.strokeStyle = pass === 0 ? INK : r() < 0.5 ? "#c99a5b" : "#e8c48d";
        x.stroke();
      }
    }
  }

  function drawBoxIcon(x) {
    shape(x, (p) => {
      p.moveTo(12, 30);
      p.lineTo(4, 14);
      p.lineTo(36, 10);
      p.lineTo(40, 30);
      p.closePath();
    }, "#b5793e", [4, 10, 36, 20], { gloss: false });
    shape(x, (p) => {
      p.moveTo(40, 30);
      p.lineTo(46, 10);
      p.lineTo(78, 14);
      p.lineTo(68, 30);
      p.closePath();
    }, "#d9a066", [40, 10, 38, 20], { gloss: false });
    shape(x, roundRectPath(10, 28, 60, 50, 4), "#d39a5b", [10, 28, 60, 50], {
      detail: (d) => {
        d.fillStyle = "#ebc48e";
        d.fillRect(33, 28, 14, 50);
        d.fillStyle = "#e63946";
        d.beginPath();
        d.moveTo(40, 64);
        d.bezierCurveTo(28, 55, 31, 44, 40, 50);
        d.bezierCurveTo(49, 44, 52, 55, 40, 64);
        d.fill();
      },
    });
  }

  function drawBubble(x, color, icon) {
    const g = x.createRadialGradient(30, 26, 4, 36, 36, 34);
    g.addColorStop(0, rgba("#ffffff", 0.95));
    g.addColorStop(0.55, rgba(color, 0.6));
    g.addColorStop(1, rgba(color, 0.9));
    x.fillStyle = g;
    x.beginPath();
    x.arc(36, 36, 32, 0, Math.PI * 2);
    x.fill();
    x.lineWidth = 3.2;
    x.strokeStyle = tone(color, -0.5);
    x.stroke();
    icon(x);
    x.fillStyle = "rgba(255,255,255,0.75)";
    x.beginPath();
    x.ellipse(24, 18, 10, 5, -0.6, 0, Math.PI * 2);
    x.fill();
  }

  function catnipIcon(x) {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      x.save();
      x.translate(36, 38);
      x.rotate(a);
      shape(x, (p) => {
        p.moveTo(0, 0);
        p.quadraticCurveTo(9, -8, 0, -20);
        p.quadraticCurveTo(-9, -8, 0, 0);
        p.closePath();
      }, "#4caf50", [-9, -20, 18, 20], { gloss: false, lw: 2 });
      x.restore();
    }
    shape(x, ellipsePath(36, 38, 4.5, 4.5), "#c77dff", [31, 33, 10, 10], { gloss: false, lw: 1.8 });
  }

  function zoomIcon(x) {
    shape(x, (p) => {
      p.moveTo(40, 10);
      p.lineTo(22, 40);
      p.lineTo(35, 40);
      p.lineTo(30, 62);
      p.lineTo(52, 30);
      p.lineTo(39, 30);
      p.closePath();
    }, "#ffd23f", [22, 10, 30, 52], { lw: 2.6 });
  }

  function boxIcon(x) {
    x.save();
    x.translate(13, 12);
    x.scale(0.58, 0.58);
    drawBoxIcon(x);
    x.restore();
  }

  function drawRock(x) {
    contactShadow(x, 32, 40, 28, 5);
    shape(x, (p) => {
      p.moveTo(6, 40);
      p.lineTo(10, 18);
      p.lineTo(26, 6);
      p.lineTo(46, 10);
      p.lineTo(58, 40);
      p.closePath();
    }, "#c77d3b", [6, 6, 52, 34], {
      gloss: false,
      detail: (d) => {
        d.fillStyle = "#e0a15e";
        d.beginPath();
        d.moveTo(12, 34);
        d.lineTo(14, 20);
        d.lineTo(27, 11);
        d.lineTo(32, 30);
        d.fill();
      },
    });
  }

  function drawShrub(x) {
    contactShadow(x, 32, 38, 26, 5, 0.22);
    [[18, 28, 12], [46, 28, 11], [32, 22, 15]].forEach(([cx, cy, r]) => shape(x, ellipsePath(cx, cy, r, r * 0.85), "#7fb24a", [cx - r, cy - r, r * 2, r * 1.8], { gloss: false, lw: 2.4 }));
    x.fillStyle = "#ffd166";
    [[24, 18], [40, 16], [34, 28]].forEach(([fx, fy]) => {
      x.beginPath();
      x.arc(fx, fy, 2.2, 0, Math.PI * 2);
      x.fill();
    });
  }

  function drawBarrel(x) {
    contactShadow(x, 26, 44, 22, 5);
    shape(x, ellipsePath(26, 28, 18, 16), "#4aa35f", [8, 12, 36, 32], {
      detail: (d) => {
        d.strokeStyle = rgba("#1d5a30", 0.6);
        d.lineWidth = 1.4;
        [-10, -4, 2, 8].forEach((o) => {
          d.beginPath();
          d.ellipse(26 + o, 28, 3, 16, 0, 0, Math.PI * 2);
          d.stroke();
        });
      },
    });
    for (let i = 0; i < 4; i += 1) shape(x, ellipsePath(20 + i * 4, 12, 2.6, 2.6), "#ff9f1c", [16, 9, 20, 6], { gloss: false, lw: 1.2, shade: false });
  }

  function drawPole(x) {
    contactShadow(x, 20, 196, 12, 3, 0.25);
    shape(x, roundRectPath(16, 10, 8, 188, 3), "#8b5a2b", [16, 10, 8, 188], { gloss: false, lw: 2.4 });
    shape(x, roundRectPath(2, 22, 36, 6, 2), "#7a4d24", [2, 22, 36, 6], { gloss: false, lw: 2.2 });
    [6, 20, 34].forEach((ix) => shape(x, ellipsePath(ix, 20, 2.6, 3.2), "#bde0fe", [ix - 3, 17, 6, 6], { gloss: false, lw: 1.4, shade: false }));
  }

  function drawSign(x) {
    contactShadow(x, 30, 116, 14, 3, 0.25);
    shape(x, roundRectPath(27, 40, 6, 76, 2), "#9aa5b1", [27, 40, 6, 76], { gloss: false, lw: 2.2 });
    x.save();
    x.translate(30, 30);
    x.rotate(Math.PI / 4);
    shape(x, roundRectPath(-20, -20, 40, 40, 5), "#ffc300", [-20, -20, 40, 40], { gloss: false });
    x.restore();
    x.fillStyle = INK;
    x.beginPath();
    x.ellipse(32, 35, 12, 6, 0, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.arc(23, 30, 5.5, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.moveTo(18.5, 27);
    x.lineTo(19, 21);
    x.lineTo(23, 25);
    x.lineTo(27, 21);
    x.lineTo(27.5, 27);
    x.fill();
    x.font = "700 9px Fredoka, ui-rounded, sans-serif";
    x.textAlign = "center";
    x.fillText("z", 37, 25);
  }

  function drawCloud(x) {
    const g = x.createLinearGradient(0, 8, 0, 56);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, "#dbeef7");
    x.fillStyle = g;
    x.beginPath();
    x.arc(32, 34, 18, 0, Math.PI * 2);
    x.arc(56, 26, 22, 0, Math.PI * 2);
    x.arc(82, 34, 16, 0, Math.PI * 2);
    x.arc(98, 40, 10, 0, Math.PI * 2);
    x.fill();
    x.fillRect(16, 34, 86, 16);
  }

  function drawGlyph(x, ch, color, size) {
    x.font = `700 ${size}px Fredoka, ui-rounded, sans-serif`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.lineWidth = size * 0.2;
    x.strokeStyle = "#ffffff";
    x.strokeText(ch, 16, 17);
    x.fillStyle = color;
    x.fillText(ch, 16, 17);
  }

  /* ---------------- backdrop (sky, scenery, sand, road) ---------------- */
  const PALETTES = {
    day: {
      sky: ["#4fa8dc", "#8fd0ee", "#d9f1f8"],
      sun: "#ffe066",
      far: "#c99a7a",
      mesa: "#cf7f43",
      mesaShade: "#a95f2c",
      haze: "rgba(217,241,248,0.45)",
      sand: ["#eac27a", "#e0b062"],
      road: "#57505a",
      tint: 0xffffff,
      dash: 0xffd166,
    },
    sunset: {
      sky: ["#5b3c88", "#f2777a", "#ffc98a"],
      sun: "#ff9f43",
      far: "#9b5a73",
      mesa: "#b5543a",
      mesaShade: "#7d3427",
      haze: "rgba(255,180,140,0.35)",
      sand: ["#e39a63", "#c97b4f"],
      road: "#4b3c4a",
      tint: 0xffd9c4,
      dash: 0xffc46b,
    },
    night: {
      sky: ["#0b1033", "#1d2a63", "#3b4c8a"],
      sun: "#f5f3ce",
      far: "#2c335f",
      mesa: "#3b3f6e",
      mesaShade: "#252850",
      haze: "rgba(70,90,160,0.3)",
      sand: ["#6c6596", "#55507c"],
      road: "#2e2b3e",
      tint: 0xaab8ee,
      dash: 0xe9e3a6,
    },
  };

  function paintBackdrop(geo, pal, name) {
    const { W, H, hy, topHW, botHW } = geo;
    const [c, x] = canvas(W, H, 1);
    const U = W / 480;

    const sky = x.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, pal.sky[0]);
    sky.addColorStop(0.6, pal.sky[1]);
    sky.addColorStop(1, pal.sky[2]);
    x.fillStyle = sky;
    x.fillRect(0, 0, W, hy + 2);

    if (name === "night") {
      const r = seeded(99);
      for (let i = 0; i < 110; i += 1) {
        const sx = r() * W;
        const sy = r() * hy * 0.85;
        const s = (0.6 + r() * 1.6) * U;
        x.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`;
        x.beginPath();
        x.arc(sx, sy, s, 0, Math.PI * 2);
        x.fill();
      }
    }

    if (name === "night") {
      // Milky Way: a soft diagonal band of light with extra tiny stars.
      x.save();
      x.translate(W * 0.5, hy * 0.45);
      x.rotate(-0.42);
      const mw = x.createLinearGradient(0, -hy * 0.22, 0, hy * 0.22);
      mw.addColorStop(0, "rgba(160,170,255,0)");
      mw.addColorStop(0.5, "rgba(190,180,255,0.22)");
      mw.addColorStop(1, "rgba(160,170,255,0)");
      x.fillStyle = mw;
      x.fillRect(-W, -hy * 0.22, W * 2, hy * 0.44);
      const rm = seeded(42);
      for (let i = 0; i < 160; i += 1) {
        x.fillStyle = `rgba(255,255,255,${0.25 + rm() * 0.5})`;
        x.fillRect((rm() * 2 - 1) * W, (rm() + rm() - 1) * hy * 0.18, 0.9 * U, 0.9 * U);
      }
      x.restore();
      // a few bright, cross-shaped stars
      const rb = seeded(7);
      for (let i = 0; i < 9; i += 1) {
        const sx = rb() * W;
        const sy = rb() * hy * 0.7;
        const r = (3 + rb() * 3) * U;
        x.fillStyle = "rgba(255,255,240,0.9)";
        x.beginPath();
        x.moveTo(sx, sy - r);
        x.quadraticCurveTo(sx, sy, sx + r, sy);
        x.quadraticCurveTo(sx, sy, sx, sy + r);
        x.quadraticCurveTo(sx, sy, sx - r, sy);
        x.quadraticCurveTo(sx, sy, sx, sy - r);
        x.fill();
      }
    }

    const sunX = name === "sunset" ? W * 0.3 : name === "night" ? W * 0.8 : W * 0.55;
    const sunY = name === "sunset" ? hy * 0.8 : name === "night" ? hy * 0.62 : hy * 0.5;
    const sunR = (name === "sunset" ? 46 : 34) * U;
    if (name !== "night") {
      // soft sun rays
      x.save();
      x.translate(sunX, sunY);
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * Math.PI * 2;
        const ray = x.createLinearGradient(0, 0, Math.cos(a) * W * 0.6, Math.sin(a) * W * 0.6);
        ray.addColorStop(0, rgba(pal.sun, name === "sunset" ? 0.22 : 0.16));
        ray.addColorStop(1, rgba(pal.sun, 0));
        x.fillStyle = ray;
        x.beginPath();
        x.moveTo(0, 0);
        x.arc(0, 0, W * 0.7, a - 0.07, a + 0.07);
        x.closePath();
        x.fill();
      }
      x.restore();
    }
    const glow = x.createRadialGradient(sunX, sunY, sunR * 0.6, sunX, sunY, sunR * 3.6);
    glow.addColorStop(0, rgba(pal.sun, 0.55));
    glow.addColorStop(1, rgba(pal.sun, 0));
    x.fillStyle = glow;
    x.fillRect(0, 0, W, hy);
    x.fillStyle = pal.sun;
    x.beginPath();
    x.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    x.fill();
    if (name === "night") {
      // moon craters, then the shadow that makes the crescent
      x.fillStyle = "rgba(180,175,140,0.35)";
      [[-0.35, 0.2, 0.18], [-0.1, -0.35, 0.12], [-0.45, -0.15, 0.1]].forEach(([dx, dy, rr]) => {
        x.beginPath();
        x.arc(sunX + dx * sunR, sunY + dy * sunR, rr * sunR, 0, Math.PI * 2);
        x.fill();
      });
      x.fillStyle = pal.sky[1];
      x.beginPath();
      x.arc(sunX + sunR * 0.45, sunY - sunR * 0.2, sunR * 0.85, 0, Math.PI * 2);
      x.fill();
    } else {
      x.fillStyle = "rgba(255,255,255,0.35)";
      x.beginPath();
      x.arc(sunX - sunR * 0.3, sunY - sunR * 0.3, sunR * 0.35, 0, Math.PI * 2);
      x.fill();
    }

    // Low cloud bank resting on the horizon.
    const rc = seeded(21);
    const bank = name === "night" ? "rgba(120,130,200,0.18)" : name === "sunset" ? "rgba(255,200,170,0.4)" : "rgba(255,255,255,0.55)";
    x.fillStyle = bank;
    for (let i = 0; i < 16; i += 1) {
      const bx = rc() * W;
      const br = (18 + rc() * 26) * U;
      x.beginPath();
      x.ellipse(bx, hy - (40 + rc() * 30) * U, br * 1.6, br * 0.55, 0, 0, Math.PI * 2);
      x.fill();
    }

    // Far range: two hazy layers of soft peaks.
    const range = (seed, base, amp, col, n) => {
      const rr = seeded(seed);
      x.fillStyle = col;
      x.beginPath();
      x.moveTo(0, hy);
      let px = 0;
      x.lineTo(0, hy - base * U);
      while (px < W) {
        const w = (W / n) * (0.6 + rr() * 0.8);
        const peak = hy - (base + rr() * amp) * U;
        x.quadraticCurveTo(px + w * 0.5, peak - amp * 0.3 * U, px + w, hy - (base + rr() * amp * 0.4) * U);
        px += w;
      }
      x.lineTo(W, hy);
      x.fill();
    };
    range(5, 46, 30, mix(pal.far, pal.sky[2], 0.45), 6);
    range(9, 22, 26, pal.far, 9);
    x.fillStyle = pal.haze;
    x.fillRect(0, hy - 60 * U, W, 60 * U);

    // Mesas with rock strata, a sunlit rim and shadowed gullies.
    const mesa = (x0, x1, h, topIn, seed) => {
      const rr = seeded(seed);
      const top = hy - h;
      const path = () => {
        x.beginPath();
        x.moveTo(x0, hy);
        x.lineTo(x0 + topIn * 0.6, top + h * 0.35);
        x.lineTo(x0 + topIn, top + h * 0.12);
        x.lineTo(x0 + topIn * 1.1, top);
        x.lineTo(x1 - topIn * 1.1, top);
        x.lineTo(x1 - topIn, top + h * 0.1);
        x.lineTo(x1 - topIn * 0.5, top + h * 0.4);
        x.lineTo(x1, hy);
        x.closePath();
      };
      x.save();
      path();
      x.fillStyle = pal.mesa;
      x.fill();
      x.clip();
      // strata bands
      const bands = 6;
      for (let i = 0; i < bands; i += 1) {
        const by = top + (h / bands) * i + rr() * 4 * U;
        const bh = (h / bands) * (0.35 + rr() * 0.3);
        x.fillStyle = i % 2 ? rgba(tone(pal.mesa, 0.18), 0.55) : rgba(tone(pal.mesa, -0.12), 0.5);
        x.beginPath();
        x.moveTo(x0, by);
        x.quadraticCurveTo((x0 + x1) / 2, by + (rr() * 2 - 1) * 5 * U, x1, by + (rr() * 2 - 1) * 3 * U);
        x.lineTo(x1, by + bh);
        x.lineTo(x0, by + bh);
        x.fill();
      }
      // shadow side
      const sh = x.createLinearGradient(x0, 0, x1, 0);
      sh.addColorStop(0, "rgba(0,0,0,0)");
      sh.addColorStop(0.55, "rgba(0,0,0,0)");
      sh.addColorStop(0.62, rgba(pal.mesaShade, 0.85));
      sh.addColorStop(1, rgba(pal.mesaShade, 0.95));
      x.fillStyle = sh;
      x.fillRect(x0, top, x1 - x0, h);
      // gullies
      x.strokeStyle = rgba(pal.mesaShade, 0.7);
      x.lineWidth = 2.2 * U;
      for (let i = 0; i < 6; i += 1) {
        const gx = x0 + topIn + rr() * (x1 - x0 - topIn * 2);
        const gy = top + h * (0.15 + rr() * 0.3);
        x.beginPath();
        x.moveTo(gx, gy);
        x.quadraticCurveTo(gx + (rr() * 2 - 1) * 6 * U, gy + h * 0.3, gx + (rr() * 2 - 1) * 10 * U, hy);
        x.stroke();
      }
      // base haze
      const bh = x.createLinearGradient(0, hy - h * 0.4, 0, hy);
      bh.addColorStop(0, "rgba(0,0,0,0)");
      bh.addColorStop(1, pal.haze);
      x.fillStyle = bh;
      x.fillRect(x0, hy - h * 0.4, x1 - x0, h * 0.4);
      x.restore();
      // sunlit rim
      x.fillStyle = "rgba(255,240,210,0.35)";
      x.fillRect(x0 + topIn * 1.1, top, (x1 - x0 - topIn * 2.2) * 0.6, 3 * U);
      path();
      x.lineWidth = 2.4 * U;
      x.strokeStyle = rgba(tone(pal.mesaShade, -0.35), 0.55);
      x.stroke();
    };
    mesa(-20 * U, W * 0.36, 86 * U, 22 * U, 31);
    mesa(W * 0.62, W + 30 * U, 108 * U, 26 * U, 32);
    mesa(W * 0.24, W * 0.46, 42 * U, 12 * U, 33);
    // a lone hoodoo spire
    x.fillStyle = pal.mesaShade;
    x.beginPath();
    x.moveTo(W * 0.53, hy);
    x.lineTo(W * 0.535, hy - 40 * U);
    x.quadraticCurveTo(W * 0.545, hy - 50 * U, W * 0.555, hy - 40 * U);
    x.lineTo(W * 0.56, hy);
    x.fill();

    // Sand: gradient, rolling dunes with lit and shaded faces, ripples and pebbles.
    const sand = x.createLinearGradient(0, hy, 0, H);
    sand.addColorStop(0, pal.sand[1]);
    sand.addColorStop(0.25, pal.sand[0]);
    sand.addColorStop(1, pal.sand[0]);
    x.fillStyle = sand;
    x.fillRect(0, hy, W, H - hy);
    const rd = seeded(13);
    for (let i = 0; i < 7; i += 1) {
      const t = Math.pow((i + 0.6) / 7, 1.5);
      const y = hy + (H - hy) * t;
      const side = i % 2 ? -1 : 1;
      const dx = side > 0 ? W * (0.72 + rd() * 0.2) : W * (0.08 + rd() * 0.2);
      const dw = (60 + t * 220) * U;
      const dh = (6 + t * 40) * U;
      const lit = x.createLinearGradient(dx - dw, 0, dx + dw, 0);
      lit.addColorStop(0, rgba(tone(pal.sand[0], 0.18), 0.7));
      lit.addColorStop(0.5, rgba(tone(pal.sand[0], 0.05), 0.5));
      lit.addColorStop(0.55, rgba(tone(pal.sand[0], -0.14), 0.6));
      lit.addColorStop(1, rgba(tone(pal.sand[0], -0.1), 0));
      x.fillStyle = lit;
      x.beginPath();
      x.moveTo(dx - dw, y);
      x.quadraticCurveTo(dx, y - dh * 2, dx + dw, y);
      x.fill();
    }
    x.strokeStyle = rgba(tone(pal.sand[0], -0.12), 0.55);
    for (let i = 0; i < 14; i += 1) {
      const t = Math.pow((i + 0.5) / 14, 1.7);
      const y = hy + (H - hy) * t;
      x.lineWidth = (0.8 + t * 2.2) * U;
      for (let k = 0; k < 3; k += 1) {
        const sx = rd() * W;
        const len = (40 + t * 140) * U;
        x.beginPath();
        x.moveTo(sx, y);
        x.quadraticCurveTo(sx + len * 0.5, y - (2 + t * 6) * U, sx + len, y);
        x.stroke();
      }
    }
    const r3 = seeded(11);
    for (let i = 0; i < 700; i += 1) {
      const y = hy + Math.pow(r3(), 0.7) * (H - hy);
      const t = (y - hy) / (H - hy);
      const sz = (1 + t * 2.5) * U;
      if (r3() < 0.08) {
        // pebble with a highlight
        const px = r3() * W;
        x.fillStyle = rgba(tone(pal.sand[0], -0.3), 0.7);
        x.beginPath();
        x.ellipse(px, y, sz * 1.4, sz, 0, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = "rgba(255,255,255,0.35)";
        x.fillRect(px - sz * 0.5, y - sz * 0.6, sz * 0.6, sz * 0.4);
      } else {
        x.fillStyle = r3() < 0.5 ? "rgba(255,255,255,0.18)" : "rgba(122,74,29,0.14)";
        x.fillRect(r3() * W, y, sz, sz);
      }
    }

    const cx = W / 2;
    const hwAt = (y) => topHW + ((y - hy) / (H - hy)) * (botHW - topHW);
    x.fillStyle = rgba(tone(pal.sand[0], -0.2), 0.9);
    x.beginPath();
    x.moveTo(cx - topHW * 1.25, hy);
    x.lineTo(cx + topHW * 1.25, hy);
    x.lineTo(cx + botHW * 1.12, H);
    x.lineTo(cx - botHW * 1.12, H);
    x.fill();
    const rg = seeded(19);
    for (let i = 0; i < 260; i += 1) {
      const t = Math.pow(rg(), 0.8);
      const y = hy + t * (H - hy);
      const hw = hwAt(y);
      const side = rg() < 0.5 ? -1 : 1;
      const gx = cx + side * hw * (1.0 + rg() * 0.12);
      const sz = (0.8 + t * 2.4) * U;
      x.fillStyle = rg() < 0.5 ? "rgba(255,255,255,0.25)" : "rgba(0,0,0,0.22)";
      x.beginPath();
      x.arc(gx, y, sz, 0, Math.PI * 2);
      x.fill();
    }
    const road = x.createLinearGradient(0, hy, 0, H);
    road.addColorStop(0, tone(pal.road, 0.18));
    road.addColorStop(1, pal.road);
    x.fillStyle = road;
    x.beginPath();
    x.moveTo(cx - topHW, hy);
    x.lineTo(cx + topHW, hy);
    x.lineTo(cx + botHW, H);
    x.lineTo(cx - botHW, H);
    x.closePath();
    x.fill();
    x.save();
    x.clip();
    const r4 = seeded(3);
    for (let i = 0; i < 1400; i += 1) {
      const y = hy + Math.pow(r4(), 0.8) * (H - hy);
      const t = (y - hy) / (H - hy);
      const hw = hwAt(y);
      x.fillStyle = r4() < 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.12)";
      const s = (0.8 + t * 2.2) * U;
      x.fillRect(cx + (r4() * 2 - 1) * hw, y, s, s);
    }
    // tar patches and cracks
    const rk = seeded(17);
    for (let i = 0; i < 14; i += 1) {
      const t = 0.15 + rk() * 0.85;
      const y = hy + t * t * (H - hy);
      const hw = hwAt(y);
      const px = cx + (rk() * 2 - 1) * hw * 0.85;
      const sz = (4 + t * 26) * U;
      if (i % 2) {
        x.fillStyle = "rgba(0,0,0,0.14)";
        x.beginPath();
        x.ellipse(px, y, sz * 1.3, sz * 0.35, 0, 0, Math.PI * 2);
        x.fill();
      } else {
        x.strokeStyle = "rgba(0,0,0,0.25)";
        x.lineWidth = (0.6 + t * 1.6) * U;
        x.beginPath();
        x.moveTo(px - sz, y);
        x.lineTo(px - sz * 0.3, y + sz * 0.12);
        x.lineTo(px + sz * 0.2, y - sz * 0.05);
        x.lineTo(px + sz, y + sz * 0.1);
        x.moveTo(px - sz * 0.3, y + sz * 0.12);
        x.lineTo(px - sz * 0.2, y + sz * 0.3);
        x.stroke();
      }
    }
    // centre sheen where the road catches the sky
    const sheen = x.createLinearGradient(cx - botHW, 0, cx + botHW, 0);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(0.5, name === "night" ? "rgba(160,170,255,0.06)" : "rgba(255,255,255,0.07)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = sheen;
    x.fillRect(0, hy, W, H - hy);
    [-2 / 3, 0, 2 / 3].forEach((f) => {
      x.fillStyle = "rgba(0,0,0,0.08)";
      x.beginPath();
      x.moveTo(cx + f * topHW - 1, hy);
      x.lineTo(cx + f * topHW + 1, hy);
      x.lineTo(cx + f * botHW + botHW * 0.12, H);
      x.lineTo(cx + f * botHW - botHW * 0.12, H);
      x.fill();
    });
    const haze = x.createLinearGradient(0, hy, 0, hy + (H - hy) * 0.35);
    haze.addColorStop(0, pal.haze);
    haze.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = haze;
    x.fillRect(0, hy, W, H - hy);
    x.restore();
    x.fillStyle = name === "night" ? "#d8dcf0" : "#fff8ec";
    [-1, 1].forEach((s) => {
      x.beginPath();
      x.moveTo(cx + s * topHW, hy);
      x.lineTo(cx + s * topHW * 0.95, hy);
      x.lineTo(cx + s * botHW * 0.955, H);
      x.lineTo(cx + s * botHW, H);
      x.fill();
    });
    // soft vignette, baked in so it costs nothing per frame
    const v = x.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.4, W / 2, H * 0.55, Math.max(W, H) * 0.8);
    v.addColorStop(0, "rgba(40,15,5,0)");
    v.addColorStop(1, "rgba(40,15,5,0.32)");
    x.fillStyle = v;
    x.fillRect(0, 0, W, H);
    return c;
  }

  function paintSpeedLine() {
    const [c, x] = canvas(8, 120, 2);
    const g = x.createLinearGradient(0, 0, 0, 120);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(2, 0, 4, 120);
    return c;
  }

  function paintPlayer(skinId, hatId, boardId, k) {
    const skin = Progress.skin(skinId);
    const [c, x] = canvas(120, 190, k);
    x.translate(0, 38); // headroom for tall hats
    drawBoard(x, BOARDS[boardId] || BOARDS.sky);
    drawPlayerCat(x, skin.coat);
    (HATS[hatId] || HATS.none)(x);
    return c;
  }

  const Art = {
    COATS,
    HATS,
    BOARDS,
    PALETTES,
    OBSTACLE_CATS,
    BILLBOARD_COUNT: BILLBOARDS.length,

    /** Bakes every texture. k = texture pixels per design unit. */
    bakeAll(scene, k) {
      const add = (key, w, h, draw, kk = k) => {
        const [c, x] = canvas(w, h, kk);
        draw(x);
        register(scene, key, c);
      };
      OBSTACLE_CATS.forEach((cat) => add(cat.key, 140, 120, (x) => drawLoaf(x, cat.coat, 140)));
      add("cat-mega", 260, 120, (x) => drawLoaf(x, "ginger", 260));
      add("cat-mega-gray", 260, 120, (x) => drawLoaf(x, "gray", 260));
      add("fish", 74, 54, drawFish);
      add("glow-gold", 64, 64, (x) => drawGlow(x, "#ffd166"), 2);
      add("glow-green", 64, 64, (x) => drawGlow(x, "#7bed9f"), 2);
      add("glow-blue", 64, 64, (x) => drawGlow(x, "#74c0fc"), 2);
      add("cactus", 92, 144, drawCactus);
      add("tumbleweed", 88, 92, drawTumbleweed);
      add("box", 72, 72, (x) => drawBubble(x, "#f4a261", boxIcon));
      add("catnip", 72, 72, (x) => drawBubble(x, "#7bed9f", catnipIcon));
      add("zoomies", 72, 72, (x) => drawBubble(x, "#74c0fc", zoomIcon));
      add("rock", 64, 44, drawRock);
      add("shrub", 64, 42, drawShrub);
      add("barrel", 52, 48, drawBarrel);
      add("pole", 40, 200, drawPole);
      add("sign", 60, 118, drawSign);
      add("cloud", 112, 60, drawCloud);
      add("cucumber", 100, 70, drawCucumber);
      add("vacuum", 120, 112, (x) => drawVacuum(x, "black"));
      add("vacuum-2", 120, 112, (x) => drawVacuum(x, "tux"));
      add("laser", 64, 64, drawLaser, 2);
      add("warn", 120, 40, drawWarn);
      add("finish", 320, 176, drawFinish);
      add("star", 64, 66, (x) => drawStar(x, "#ffd43b"));
      BILLBOARDS.forEach((b, i) => add(`bill-${i}`, 160, 154, (x) => drawBillboard(x, b)));
      add("skull", 80, 50, drawSkull);
      add("flowers", 64, 44, drawFlowers);
      add("beam", 200, 400, drawBeam, 1);
      add("zzz", 32, 34, (x) => drawGlyph(x, "Z", "#6c63ff", 28));
      add("exclaim", 32, 34, (x) => drawGlyph(x, "!", "#e63946", 30));
      add("dot", 8, 8, (x) => {
        x.fillStyle = "#ffffff";
        x.beginPath();
        x.arc(4, 4, 4, 0, Math.PI * 2);
        x.fill();
      });
      add("spark", 16, 16, (x) => {
        x.fillStyle = "#ffffff";
        x.beginPath();
        x.moveTo(8, 0);
        x.quadraticCurveTo(9, 7, 16, 8);
        x.quadraticCurveTo(9, 9, 8, 16);
        x.quadraticCurveTo(7, 9, 0, 8);
        x.quadraticCurveTo(7, 7, 8, 0);
        x.fill();
      });
      register(scene, "speedline", paintSpeedLine());
      this.bakePlayer(scene, k);
    },

    /** The player's look is coat + hat + board, baked into the "player" texture. */
    bakePlayer(scene, k) {
      const s = Save.data;
      register(scene, "player", paintPlayer(s.selectedSkin, s.selectedHat, s.selectedBoard, k));
    },

    /** Small preview image for menus (data URL). */
    previewDataUrl(skinId, hatId, boardId, k = 2) {
      return paintPlayer(skinId, hatId, boardId, k).toDataURL("image/png");
    },

    bakeBackdrops(scene, geo) {
      Object.keys(PALETTES).forEach((name) => register(scene, `backdrop-${name}`, paintBackdrop(geo, PALETTES[name], name)));
    },

    /* Raw canvases for store art (icon, splash, screenshots). */
    paintPlayerCanvas: paintPlayer,
    paintLoafCanvas(coat, k, W = 140) {
      const [c, x] = canvas(W, 120, k);
      drawLoaf(x, coat, W);
      return c;
    },
    paintBackdropCanvas(geo, name) {
      return paintBackdrop(geo, PALETTES[name], name);
    },
    starDataUrl(fill = "#ffd43b", k = 2) {
      const [c, x] = canvas(64, 66, k);
      drawStar(x, fill);
      return c.toDataURL("image/png");
    },
    iconDataUrl(name, k = 2) {
      const sizes = { cucumber: [100, 70, drawCucumber], vacuum: [120, 112, (x) => drawVacuum(x, "black")] };
      const [w, h, fn] = sizes[name];
      const [c, x] = canvas(w, h, k);
      fn(x);
      return c.toDataURL("image/png");
    },
    paintFishCanvas(k) {
      const [c, x] = canvas(74, 54, k);
      drawFish(x);
      return c;
    },
  };

  window.Art = Art;
})();
