# 🌙 Lumen Hollow

A cozy 2D top-down spirit-town adventure built with vanilla JavaScript and the HTML5 Canvas — no frameworks, no build step. Explore a lantern-lit dungeon town as **Neha**, a little spirit, meet the spirit folk and spirit animals who live there, play minigames, craft a Spirit Sword, and face the dragon **Pyra the Emberwing** beyond the Dragon Gate.

🎮 **Play it live:** https://lumen-hollow-neha.netlify.app

## ✨ Features

- **Explore a hand-built town** — a tavern, arcane library, smoldering forge, wishing fountain, misty docks, a forgotten crypt, and a moonlit garden, all rendered with procedural Canvas 2D art.
- **Spirit folk & spirit animals** — chat with Ember, Mira, and Pip, or play with Kit the Fox, Willow the Deer, Sage the Owl, and Mochi the Bunny.
- **Story Mode & Free Roam** — follow a quest line with an on-screen tracker, or wander freely.
- **Minigames** — wire-matching at the forge, rune sequences in the library, and rock-paper-scissors at the tavern.
- **Craft the Spirit Sword** at the Spirit Workbench to unlock the Dragon Gate.
- **Dragon boss fight** — dodge Pyra's fire volleys and slash back, with hearts, an Ember Shield, and a one-time Glow Potion revive.
- **Neha's Home** — step through the door into an interior scene with a hand-written letter and a crooked polaroid photo wall.
- **Kit's Flower Garden** — draw your own flower on a canvas and plant it in the moonlit garden; it blooms in the world and persists across visits (localStorage).
- **Town map overlay** (press **M**) with live player position and markers for every location and character.
- **Cozy polish** — animated fountain, drifting fireflies, warm lamp glow, building signs, and a soft vignette. No dark overlay — it's a bright, lively night.

## 🕹 Controls

| Key | Action |
| --- | --- |
| **WASD** | Move |
| **Shift** | Run |
| **E** | Interact |
| **Space** | Advance dialog / slash (in the dragon fight) |
| **M** | Toggle town map |

## 🛠 Tech

- Plain HTML / CSS / JavaScript — open `index.html` and play, or serve the folder with any static server.
- Single `requestAnimationFrame` game loop, tile-based map, depth-sorted rendering, procedural sprite art, and a sprite-sheet-animated player.
- Deployed as a static site on Netlify.

## 🚀 Running locally

```bash
# any static file server works, e.g.
npx serve .
# then open the printed localhost URL
```

---

Made with 💛 — a little spirit town to wander through.
