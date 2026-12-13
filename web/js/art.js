/*
 * Every picture in the game is drawn here with Phaser Graphics and baked into
 * a texture at startup. All art is original to this project.
 * Drawing happens in "design units"; `k` converts them to texture pixels so
 * the art stays sharp on high-density screens.
 */
(function () {
  const OBSTACLE_CATS = [
    { key: "cat-ginger", fur: 0xf4a261, stripe: 0xd9773a, belly: 0xffe8cc },
    { key: "cat-gray", fur: 0x9aa5b1, stripe: 0x7b8794, belly: 0xd5dbe1 },
    { key: "cat-black", fur: 0x34303f, stripe: 0x34303f, belly: 0x4d475c },
    { key: "cat-cream", fur: 0xf2d6a2, stripe: 0xdcb377, belly: 0xfff4de },
    { key: "cat-calico", fur: 0xfaf3e6, stripe: 0xe07a3f, belly: 0xffffff, patches: 0x3a3340 },
  ];

  const INK = 0x3b1f0f;
  const PINK = 0xf28fa0;

  function bake(scene, key, w, h, k, draw, offsetY = 0) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    if (offsetY) g.translateCanvas(0, offsetY * k);
    const P = {
      fill(color, alpha = 1) {
        g.fillStyle(color, alpha);
        return P;
      },
      line(width, color, alpha = 1) {
        g.lineStyle(width * k, color, alpha);
        return P;
      },
      ellipse(x, y, ew, eh) {
        g.fillEllipse(x * k, y * k, ew * k, eh * k, 48);
        return P;
      },
      circle(x, y, r) {
        g.fillCircle(x * k, y * k, r * k);
        return P;
      },
      strokeCircle(x, y, r) {
        g.strokeCircle(x * k, y * k, r * k);
        return P;
      },
      tri(x1, y1, x2, y2, x3, y3) {
        g.fillTriangle(x1 * k, y1 * k, x2 * k, y2 * k, x3 * k, y3 * k);
        return P;
      },
      rect(x, y, rw, rh, r = 0) {
        if (r > 0) g.fillRoundedRect(x * k, y * k, rw * k, rh * k, r * k);
        else g.fillRect(x * k, y * k, rw * k, rh * k);
        return P;
      },
      strokeRect(x, y, rw, rh, r = 0) {
        if (r > 0) g.strokeRoundedRect(x * k, y * k, rw * k, rh * k, r * k);
        else g.strokeRect(x * k, y * k, rw * k, rh * k);
        return P;
      },
      arc(x, y, r, a0, a1, anticlockwise = false) {
        g.beginPath();
        g.arc(x * k, y * k, r * k, a0, a1, anticlockwise);
        g.strokePath();
        return P;
      },
      seg(x1, y1, x2, y2) {
        g.lineBetween(x1 * k, y1 * k, x2 * k, y2 * k);
        return P;
      },
      poly(points) {
        g.fillPoints(points.map(([x, y]) => ({ x: x * k, y: y * k })), true);
        return P;
      },
    };
    draw(P);
    g.generateTexture(key, Math.ceil(w * k), Math.ceil(h * k));
    g.destroy();
  }

  /* A loafed, sleeping cat facing the player. Design box 128 x 108. */
  function drawSleepingCat(P, c) {
    P.fill(0x000000, 0.18).ellipse(64, 100, 118, 14);
    // tail wrapped round the front
    P.fill(c.stripe).ellipse(92, 94, 50, 13);
    // body
    P.fill(c.fur).ellipse(64, 70, 120, 64);
    if (c.patches) {
      P.fill(c.stripe).ellipse(30, 64, 40, 34);
      P.fill(c.patches).ellipse(98, 70, 34, 30);
    } else if (c.stripe !== c.fur) {
      P.fill(c.stripe);
      [[16, 60], [22, 50], [106, 60], [112, 70]].forEach(([x, y]) => P.ellipse(x, y, 16, 6));
    }
    P.fill(c.belly).ellipse(64, 84, 72, 28);
    // paws
    P.fill(c.belly).ellipse(46, 97, 22, 12).ellipse(82, 97, 22, 12);
    // ears
    P.fill(c.fur).tri(36, 34, 40, 6, 60, 24).tri(92, 34, 88, 6, 68, 24);
    P.fill(PINK).tri(41, 28, 43, 13, 54, 24).tri(87, 28, 85, 13, 74, 24);
    // head
    P.fill(c.fur).ellipse(64, 44, 66, 52);
    if (c.patches) P.fill(c.patches).ellipse(48, 32, 26, 20);
    if (c.stripe !== c.fur && !c.patches) {
      P.fill(c.stripe).rect(61, 20, 6, 12, 3).rect(52, 22, 5, 9, 2.5).rect(71, 22, 5, 9, 2.5);
    }
    P.fill(c.belly).ellipse(64, 56, 34, 20);
    // cheeks
    P.fill(PINK, 0.45).circle(42, 54, 6).circle(86, 54, 6);
    // sleepy eyes
    const eye = c.fur === 0x34303f || c.fur === 0x2b2a33 ? 0xfff1c9 : INK;
    P.line(3, eye).arc(51, 44, 7, Math.PI * 0.15, Math.PI * 0.85).arc(77, 44, 7, Math.PI * 0.15, Math.PI * 0.85);
    // nose and mouth
    P.fill(PINK).tri(60, 52, 68, 52, 64, 57);
    P.line(2, eye).arc(60, 58, 4, 0, Math.PI * 0.9).arc(68, 58, 4, Math.PI * 0.1, Math.PI);
    // whiskers
    P.line(1.5, eye, 0.7).seg(30, 52, 12, 49).seg(30, 57, 12, 59).seg(98, 52, 116, 49).seg(98, 57, 116, 59);
  }

  /* The player: a cat on a skateboard, seen from behind. Design box 112 x 124. */
  function drawPlayer(P, skin) {
    P.fill(0x000000, 0.2).ellipse(56, 118, 98, 12);
    // board and wheels
    P.fill(0x2b2a33).circle(24, 112, 7).circle(88, 112, 7);
    P.fill(0xffd166).circle(24, 112, 3.5).circle(88, 112, 3.5);
    P.fill(0x5aa9e6).rect(8, 98, 96, 12, 6);
    P.fill(0xffffff, 0.35).rect(14, 100, 84, 3, 1.5);
    // tail curling up
    P.line(10, skin.fur).arc(90, 60, 20, Math.PI * 0.55, Math.PI * 1.6, true);
    if (skin.stripe !== skin.fur) P.line(10, skin.stripe).arc(90, 60, 20, Math.PI * 1.35, Math.PI * 1.6);
    P.fill(skin.fur).circle(98, 41, 5.5);
    // body
    P.fill(skin.fur).ellipse(56, 76, 74, 50);
    if (skin.patches) {
      P.fill(skin.stripe).ellipse(38, 74, 30, 26);
      P.fill(skin.patches).ellipse(74, 82, 26, 22);
    } else if (skin.stripe !== skin.fur) {
      P.fill(skin.stripe).ellipse(56, 62, 34, 7).ellipse(56, 76, 44, 7).ellipse(56, 90, 36, 7);
    }
    // back paws on the board
    P.fill(skin.fur).ellipse(34, 98, 22, 10).ellipse(78, 98, 22, 10);
    // head (back of head)
    P.fill(skin.fur).tri(32, 30, 34, 4, 52, 20).tri(80, 30, 78, 4, 60, 20);
    P.fill(PINK).tri(36, 26, 37, 11, 48, 21).tri(76, 26, 75, 11, 64, 21);
    P.fill(skin.fur).ellipse(56, 38, 56, 44);
    if (skin.patches) P.fill(skin.patches).ellipse(66, 30, 22, 18);
    if (skin.stripe !== skin.fur && !skin.patches) {
      P.fill(skin.stripe).rect(53, 18, 6, 14, 3).rect(44, 22, 5, 10, 2.5).rect(63, 22, 5, 10, 2.5);
    }
    drawAccessory(P, skin.accessory);
  }

  function drawAccessory(P, kind) {
    switch (kind) {
      case "scarf":
        P.fill(0xe63946).rect(30, 52, 52, 10, 5);
        P.fill(0xe63946).poly([[34, 58], [20, 74], [28, 78], [42, 60]]);
        P.fill(0xffffff, 0.5).rect(36, 54, 6, 6).rect(54, 54, 6, 6).rect(72, 54, 6, 6);
        break;
      case "helmet":
        P.fill(0x3a86ff).ellipse(56, 26, 60, 36);
        P.fill(0x3a86ff).rect(26, 24, 60, 10, 4);
        P.fill(0xffffff, 0.8).rect(52, 10, 8, 22, 4);
        break;
      case "bow":
        P.fill(0xff6fae).tri(56, 18, 38, 8, 40, 28).tri(56, 18, 74, 8, 72, 28);
        P.fill(0xd94f8f).circle(56, 18, 5);
        break;
      case "bandana":
        P.fill(0x2a9d8f).poly([[28, 24], [84, 24], [80, 32], [32, 32]]);
        P.fill(0x2a9d8f).poly([[78, 28], [96, 20], [94, 36]]);
        P.fill(0xffffff).circle(40, 28, 2).circle(56, 28, 2).circle(70, 28, 2);
        break;
      case "propeller":
        P.fill(0xffbe0b).ellipse(56, 18, 40, 20);
        P.fill(0xe63946).rect(38, 18, 36, 6, 2);
        P.fill(0x3a86ff).rect(54, 2, 4, 10);
        P.fill(0x3a86ff).ellipse(44, 3, 22, 6).ellipse(68, 3, 22, 6);
        break;
      case "tophat":
        P.fill(0x22202a).rect(30, 16, 52, 8, 4);
        P.fill(0x22202a).rect(40, -10, 32, 30, 3);
        P.fill(0xc1121f).rect(40, 10, 32, 6);
        break;
      case "crown":
        P.fill(0xffc300).poly([[36, 22], [36, 6], [46, 14], [56, 0], [66, 14], [76, 6], [76, 22]]);
        P.fill(0xe63946).circle(56, 14, 3.5);
        P.fill(0x3a86ff).circle(44, 17, 2.5).circle(68, 17, 2.5);
        break;
      default:
        break;
    }
  }

  function drawFish(P) {
    P.fill(0x000000, 0.15).ellipse(32, 50, 46, 8);
    P.fill(0xf9a03f).tri(46, 26, 62, 12, 62, 40);
    P.fill(0xffc94d).ellipse(28, 26, 50, 32);
    P.fill(0xf9a03f).tri(20, 12, 34, 10, 28, 18);
    P.fill(0xffe08a).ellipse(24, 32, 26, 10);
    P.fill(0xffffff).circle(14, 22, 5);
    P.fill(INK).circle(13, 22, 2.6);
    P.line(2, 0xd97b16).arc(34, 26, 9, -Math.PI * 0.4, Math.PI * 0.4);
  }

  function drawCactus(P) {
    P.fill(0x000000, 0.18).ellipse(40, 118, 60, 10);
    P.fill(0x2d6a4f).rect(30, 10, 22, 108, 11);
    P.fill(0x2d6a4f).rect(6, 44, 16, 40, 8).rect(6, 72, 30, 14, 7);
    P.fill(0x2d6a4f).rect(60, 30, 16, 44, 8).rect(46, 62, 30, 14, 7);
    P.fill(0x40916c).rect(36, 14, 6, 96, 3).rect(10, 48, 5, 30, 2.5).rect(64, 34, 5, 34, 2.5);
    P.fill(0xff8fab).circle(41, 10, 7);
    P.fill(0xffd6e0).circle(41, 10, 3);
  }

  function drawTumbleweed(P) {
    P.fill(0x000000, 0.18).ellipse(40, 76, 64, 10);
    P.fill(0xc9a26b).circle(40, 40, 34);
    P.fill(0xe6c48f).circle(40, 40, 26);
    P.line(3, 0x8c6a3f);
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      P.arc(40 + Math.cos(a) * 10, 40 + Math.sin(a) * 10, 18, a, a + 2.2);
    }
  }

  function drawBox(P) {
    P.fill(0x000000, 0.18).ellipse(36, 70, 64, 10);
    P.fill(0xc68642).rect(6, 22, 60, 46, 4);
    P.fill(0xa86b32).poly([[6, 22], [0, 8], [30, 8], [36, 22]]);
    P.fill(0xdda15e).poly([[36, 22], [42, 8], [72, 8], [66, 22]]);
    P.fill(0xe9c46a).rect(28, 22, 16, 46);
    P.fill(0xffffff, 0.9).rect(18, 36, 36, 16, 4);
    P.fill(0xe63946).circle(28, 44, 4).circle(36, 44, 4).tri(24, 45, 40, 45, 32, 53);
  }

  function drawCatnip(P) {
    P.fill(0x000000, 0.18).ellipse(36, 70, 56, 10);
    P.fill(0x80ed99).circle(36, 36, 32);
    P.fill(0x38b000).poly([[36, 8], [56, 30], [36, 64], [16, 30]]);
    P.fill(0x70e000).poly([[36, 14], [50, 30], [36, 56], [22, 30]]);
    P.line(2.5, 0x2b9348).seg(36, 14, 36, 60);
    P.line(2, 0x2b9348).seg(36, 30, 46, 24).seg(36, 40, 26, 34).seg(36, 48, 46, 42);
  }

  function drawRock(P) {
    P.fill(0x000000, 0.15).ellipse(30, 36, 56, 8);
    P.fill(0xb5651d).poly([[4, 36], [10, 14], [26, 4], [46, 10], [56, 36]]);
    P.fill(0xd08c4a).poly([[12, 30], [16, 16], [28, 9], [38, 14], [30, 30]]);
  }

  function drawShrub(P) {
    P.fill(0x000000, 0.12).ellipse(30, 36, 50, 8);
    P.fill(0x6a994e).circle(18, 26, 12).circle(34, 22, 14).circle(46, 28, 10);
    P.fill(0x8fbc5a).circle(30, 18, 7);
  }

  function drawCloud(P) {
    P.fill(0xffffff, 0.92).circle(30, 30, 18).circle(54, 22, 22).circle(80, 30, 16);
    P.rect(14, 30, 84, 16, 8);
  }

  const Art = {
    OBSTACLE_CATS,

    /** Bakes every texture. k = texture pixels per design unit. */
    bakeAll(scene, k) {
      OBSTACLE_CATS.forEach((c) => bake(scene, c.key, 128, 108, k, (P) => drawSleepingCat(P, c)));
      bake(scene, "fish", 64, 56, k, drawFish);
      bake(scene, "cactus", 82, 124, k, drawCactus);
      bake(scene, "tumbleweed", 80, 82, k, drawTumbleweed);
      bake(scene, "box", 72, 76, k, drawBox);
      bake(scene, "catnip", 72, 76, k, drawCatnip);
      bake(scene, "rock", 60, 40, k, drawRock);
      bake(scene, "shrub", 60, 40, k, drawShrub);
      bake(scene, "cloud", 112, 56, k, drawCloud);
      bake(scene, "dot", 8, 8, k, (P) => P.fill(0xffffff).circle(4, 4, 4));
      bake(scene, "spark", 12, 12, k, (P) => P.fill(0xffffff).poly([[6, 0], [7.5, 4.5], [12, 6], [7.5, 7.5], [6, 12], [4.5, 7.5], [0, 6], [4.5, 4.5]]));
      Progress.SKINS.forEach((skin) => this.bakePlayer(scene, skin, k));
    },

    bakePlayer(scene, skin, k) {
      // Extra headroom above so hats are not clipped.
      bake(scene, `player-${skin.id}`, 112, 136, k, (P) => drawPlayer(P, skin), 12);
    },
  };

  window.Art = Art;
})();
