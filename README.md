# Lazy Fat Cat — Desert Dash

Arcade **lane runner** built with **[Phaser 3](https://phaser.io)** — flat-color desert highway, matching **pixel-art cat sprites**, combo treats, near-miss bonuses, and saved high scores.

## Run locally (required)

You **must** use a local web server — opening `index.html` directly will not work.

```bash
python3 serve.py
```

Then open **http://localhost:8080** in your browser.

Wait for the loading bar to finish, then tap **START RUN**.

## Stack

- **Phaser 3.80** (CDN) — scenes, tweens, particles, camera shake
- **Consistent sprites** in `assets/sprites/` — cats, treats, player car (same retro art style)

## Controls

- **← →** or **A / D** — change lanes
- **Tap** left/right half of screen on mobile
- Dodge cats & cacti · chain treats for combo multiplier · beat your best score

## Inkscape MCP setup

This project includes `.cursor/mcp.json` so Cursor can launch the [inkscape-mcp-server](https://github.com/jjjsood/inkscape-mcp-server) for this workspace.

### Prerequisites

1. **uv** (Python tool runner):
   ```bash
   curl -LsSf https://astral.sh/uv/install.sh | sh
   ```

2. **Inkscape** (for render/export tools):
   ```bash
   brew install --cask inkscape
   ```

### Enable in Cursor

1. Open **Cursor Settings → Tools & MCP**
2. Confirm the **inkscape** server appears
3. Toggle it on or refresh
4. Start a new Agent chat — Inkscape tools should be available

### Example prompts once connected

- "Open `assets/cats/orange-cat.svg`, change the body color to purple, and save as `assets/cats/purple-cat.svg`"
- "List all objects in the gray cat SVG and make the eyes bigger"
- "Export each cat SVG as a 128px PNG into `assets/exports/`"
- "Add a striped tabby variant and register it in `game.js`"

## Game

A super cute **match-3 puzzle**: swap neighboring cats to line up 3 or more in a row. Matched kitties curl up for a nap, new ones tumble in, and you work toward each level's cozy nap goal before moves run out.

## Project layout

```
lazy-cat/
├── .cursor/mcp.json
├── assets/cats/
├── index.html
├── style.css
└── game.js
```
