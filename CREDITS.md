# Credits and licences

App Review guidelines 4.1 and 5.2 require that everything in the app is original or properly licensed. This file records where every part of the shipped app comes from.

## Shipped in the app (`web/`)

| Part | Source | Licence |
| --- | --- | --- |
| Game code (`web/js/`, `web/css/`, `web/index.html`) | Written for this project | Owned by the project owner |
| All art: cats, player, hats, skateboards, billboards, skulls, flowers, fish, cactus, tumbleweed, box, catnip, rocks, shrubs, clouds, road, sky, sun, moon, stars | Drawn at runtime by `web/js/art.js` with the Canvas 2D API. No image files. | Owned by the project owner |
| Music and sound effects | Synthesised at runtime by `web/js/audio.js` with the Web Audio API. No audio files. | Owned by the project owner |
| Font: Fredoka (`web/fonts/`, from the @fontsource/fredoka package) | © 2016 The Fredoka Project Authors, https://github.com/hafontia/Fredoka-One | SIL Open Font License 1.1 (`web/fonts/OFL.txt`) |
| Menu icons | Inline SVG written for this project | Owned by the project owner |
| Phaser 3.80.1 (`web/lib/phaser.min.js`) | https://phaser.io | MIT, © 2013-2024 Phaser Studio Inc. / Richard Davey |

## Native shell (`ios/`, `node_modules/`)

| Part | Licence |
| --- | --- |
| Capacitor 9 core, iOS runtime | MIT, © Ionic / Drifty Co. |
| @capacitor/app, @capacitor/haptics, @capacitor/status-bar, @capacitor/splash-screen | MIT, © Ionic / Drifty Co. |

## Store art (`resources/`, `store/`)

The app icon, launch image and screenshots are rendered from the game's own procedural art by `scripts/make-art.mjs`. Screenshot captions use Fredoka.

## Not shipped

`design/legacy-art/` holds the sprite sheets and cat photos from the earlier prototype. They are not part of the app bundle. Their origin is not documented, so do not ship them, or use them in store listings or marketing, unless you can confirm you have the rights.

## Names

"Lazy Fat Cat", "Desert Dash" and the cat names (Ginger, Midnight, Smokey, Snowball, Patches, Tux, Sir Chonkington, Duchess) are original to this game. Before submitting, search the App Store for the app name to make sure it is not already taken or confusingly similar to another app.
