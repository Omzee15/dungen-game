/* ============================================================
   Neha's Dungeon Town — a lively spirit-town exploration game
   ============================================================ */
'use strict';

// ---------------- Canvas setup ----------------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ---------------- Constants ----------------
const TILE = 32;
const MAP_W = 50, MAP_H = 38;
const WORLD_W = MAP_W * TILE, WORLD_H = MAP_H * TILE;
// dragon arena world
const AW = 30 * TILE, AH = 22 * TILE;
// home interior world
const HW = 16 * TILE, HH = 12 * TILE;

let scene = 'town'; // 'town' | 'arena' | 'home'

// ---------------- Input ----------------
const keys = {};
let uiLock = true; // unlocked when a mode is chosen on the title screen
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (dialog.active && ['Space', 'Enter', 'KeyE'].includes(e.code)) { dialog.advance(); return; }
  if (modalOpen && e.code === 'Escape') closeModal();
  if (mapOpen && (e.code === 'KeyM' || e.code === 'Escape')) { closeMapOverlay(); return; }
  if (!uiLock && scene === 'town' && e.code === 'KeyM') openMapOverlay();
  if (!uiLock && scene !== 'arena' && e.code === 'KeyE') tryInteract();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

// ---------------- Tiny seeded hash for texture variety ----------------
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

// ============================================================
//  MAP CONSTRUCTION
// ============================================================
// tiles: g grass · , road · . plaza · ~ water · = planks · # wall
//        r roof · b building front · D door · h hedge · w flowers
//        F fountain rim · f fountain water
const map = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('g'));
const tint = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(0)); // building hue id

function setRect(x0, y0, x1, y1, t, hue = 0) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) { map[y][x] = t; tint[y][x] = hue; }
  }
}

// border walls
setRect(0, 0, MAP_W - 1, 0, '#'); setRect(0, MAP_H - 1, MAP_W - 1, MAP_H - 1, '#');
setRect(0, 0, 0, MAP_H - 1, '#'); setRect(MAP_W - 1, 0, MAP_W - 1, MAP_H - 1, '#');

// canal on the east
setRect(42, 1, 45, MAP_H - 2, '~');

// roads (ring)
setRect(4, 12, 41, 13, ',');          // main road
setRect(6, 24, 40, 25, ',');          // south road
setRect(6, 12, 7, 25, ',');           // west road
setRect(38, 12, 39, 25, ',');         // east road
setRect(42, 12, 45, 13, '=');         // bridge over canal
setRect(46, 12, 47, 13, ',');         // east-bank path

// central plaza + fountain
setRect(15, 14, 29, 22, '.');
setRect(21, 17, 24, 19, 'F');
setRect(22, 18, 23, 18, 'f');
setRect(21, 23, 22, 23, ',');         // plaza -> south road connector

// buildings: door on the bottom (street-facing) row
function building(x0, y0, x1, y1, dx, hue) {
  setRect(x0, y0, x1, y1, 'r', hue);
  setRect(x0, y1, x1, y1, 'b', hue);
  map[y1][dx] = 'D'; tint[y1][dx] = hue;
}
building(8, 4, 16, 9, 12, 1);     // Tavern
building(26, 3, 34, 8, 30, 2);    // Library
building(19, 3, 23, 6, 21, 5);    // Neha's home
// Forge & Crypt face north (door on top row)
setRect(8, 28, 14, 33, 'r', 3);
setRect(8, 28, 14, 28, 'b', 3); map[28][11] = 'D'; tint[28][11] = 3;
setRect(30, 28, 36, 34, 'r', 4);
setRect(30, 28, 36, 28, 'b', 4); map[28][33] = 'D'; tint[28][33] = 4;

// door stubs to roads
setRect(12, 10, 13, 11, ',');     // tavern
setRect(30, 9, 31, 11, ',');      // library
setRect(21, 7, 22, 11, ',');      // neha's home
setRect(11, 26, 12, 27, ',');     // forge
setRect(33, 26, 34, 27, ',');     // crypt

// moonlit garden (hedge square w/ flowers)
setRect(17, 28, 27, 34, 'h');
setRect(18, 29, 26, 33, 'w');
map[28][21] = 'w'; map[28][22] = 'w';        // entrance gap
setRect(21, 26, 22, 27, ',');                // stub from south road

// docks (planks jutting into the canal)
setRect(40, 18, 41, 21, '=');
setRect(42, 19, 44, 20, '=');

const SOLID = new Set(['#', 'r', 'b', 'D', 'h', '~', 'f', 'F']);

// ---------------- Decorations (solid objects) ----------------
const trees = [
  [3, 4], [4, 8], [37, 4], [39, 7], [3, 17], [3, 28],
  [5, 34], [28, 35], [38, 31], [47, 5],
  [47, 20], [47, 30], [36, 16],
].filter(t => map[t[1]][t[0]] === 'g');

const lamps = [
  [5, 11], [17, 11], [25, 11], [36, 11], [5, 26], [15, 26], [27, 26], [37, 26],
  [14, 14], [30, 14], [14, 22], [30, 22], [41, 14], [46, 11], [39, 17],
].filter(l => !SOLID.has(map[l[1]][l[0]]));

// worktable (4,20)-(5,20) · dragon gate pillars (48,11)-(48,14)
const extraSolid = new Set(['4,20', '5,20', '48,11', '48,12', '48,13', '48,14']);

function solidAt(px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
  if (tx === 21 && ty === 6) return false; // home door — step in to enter
  if (SOLID.has(map[ty][tx])) return true;
  if (extraSolid.has(tx + ',' + ty)) return true;
  for (const [x, y] of trees) if (x === tx && y === ty) return true;
  for (const [x, y] of lamps) if (x === tx && y === ty) return true;
  return false;
}

// ============================================================
//  GROUND PRE-RENDER (town)
// ============================================================
const ground = document.createElement('canvas');
ground.width = WORLD_W; ground.height = WORLD_H;
const g = ground.getContext('2d');

const ROOF_HUES = { 1: '#5d4a8a', 2: '#3f6b6b', 3: '#7a4a3d', 4: '#44496b', 5: '#a85a78' };
const ROOF_DARK = { 1: '#473768', 2: '#2f5151', 3: '#5d382e', 4: '#333851', 5: '#824660' };

function drawTile(x, y) {
  const t = map[y][x], px = x * TILE, py = y * TILE, r = hash2(x, y);
  switch (t) {
    case 'g': {
      g.fillStyle = r < .5 ? '#2c3a54' : '#314162';
      g.fillRect(px, py, TILE, TILE);
      if (r > .82) { g.fillStyle = '#3d5078'; g.fillRect(px + 8, py + 12, 3, 3); g.fillRect(px + 20, py + 20, 2, 2); }
      if (r > .94) { g.fillStyle = '#4a7066'; g.fillRect(px + 14, py + 6, 2, 6); g.fillRect(px + 12, py + 8, 2, 4); }
      break;
    }
    case ',': case '.': {
      const base = t === ',' ? '#4a5474' : '#535e82';
      g.fillStyle = base; g.fillRect(px, py, TILE, TILE);
      // cobblestones
      g.strokeStyle = 'rgba(15,20,38,.5)'; g.lineWidth = 2;
      const off = (x + y) % 2 ? 8 : 0;
      g.strokeRect(px + 1 + off / 2, py + 1, 14, 14);
      g.strokeRect(px + 17 - off / 2, py + 1, 14, 14);
      g.strokeRect(px + 1, py + 17, 14, 14);
      g.strokeRect(px + 17, py + 17, 14, 14);
      if (r > .7) { g.fillStyle = 'rgba(150,170,220,.18)'; g.fillRect(px + 4, py + 4, 8, 8); }
      if (r < .12) { g.fillStyle = 'rgba(10,14,30,.25)'; g.fillRect(px + 18, py + 18, 10, 10); }
      break;
    }
    case '~': case 'f': {
      g.fillStyle = '#1d4470'; g.fillRect(px, py, TILE, TILE);
      g.fillStyle = '#245082'; if (r > .5) g.fillRect(px, py + 10, TILE, 6);
      break;
    }
    case '=': {
      g.fillStyle = '#6b5440'; g.fillRect(px, py, TILE, TILE);
      g.fillStyle = '#7d6450';
      g.fillRect(px, py + 2, TILE, 6); g.fillRect(px, py + 13, TILE, 6); g.fillRect(px, py + 24, TILE, 6);
      g.fillStyle = 'rgba(20,14,8,.5)'; g.fillRect(px, py + 9, TILE, 2); g.fillRect(px, py + 20, TILE, 2);
      break;
    }
    case '#': {
      g.fillStyle = '#232c44'; g.fillRect(px, py, TILE, TILE);
      g.fillStyle = '#2f3a58'; g.fillRect(px + 2, py + 2, 13, 6); g.fillRect(px + 17, py + 2, 13, 6);
      g.fillRect(px + 2, py + 12, 13, 6); g.fillRect(px + 17, py + 12, 13, 6);
      g.fillRect(px + 2, py + 22, 13, 6); g.fillRect(px + 17, py + 22, 13, 6);
      break;
    }
    case 'r': {
      const hue = tint[y][x];
      g.fillStyle = ROOF_HUES[hue];
      g.fillRect(px, py, TILE, TILE);
      // shingle rows
      g.fillStyle = ROOF_DARK[hue];
      g.fillRect(px, py + 13, TILE, 3); g.fillRect(px, py + 29, TILE, 3);
      const sOff = (y % 2) ? 0 : 16;
      g.fillRect(px + ((x * 13 + sOff) % 28), py + 4, 2, 9);
      g.fillRect(px + ((x * 7 + 16 - sOff) % 28) + 2, py + 19, 2, 9);
      g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(px, py, TILE, 3);
      if (r > .88) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(px + 6, py + 6, 5, 4); }
      break;
    }
    case 'b': {
      g.fillStyle = '#3a3550'; g.fillRect(px, py, TILE, TILE);
      g.strokeStyle = 'rgba(12,10,20,.6)'; g.lineWidth = 2;
      g.strokeRect(px + 1, py + 4, 14, 10); g.strokeRect(px + 17, py + 4, 14, 10);
      g.strokeRect(px + 1, py + 18, 14, 10); g.strokeRect(px + 17, py + 18, 14, 10);
      // little lit window
      if (hash2(x, y) > .6) { g.fillStyle = '#f4c95d'; g.fillRect(px + 11, py + 8, 10, 12); g.fillStyle = '#3a3550'; g.fillRect(px + 15, py + 8, 2, 12); g.fillRect(px + 11, py + 13, 10, 2); }
      break;
    }
    case 'D': {
      g.fillStyle = '#3a3550'; g.fillRect(px, py, TILE, TILE);
      g.fillStyle = '#16101e'; g.fillRect(px + 5, py + 6, 22, 26);
      g.fillStyle = '#5a4230'; g.fillRect(px + 7, py + 8, 18, 24);
      g.fillStyle = '#34261a'; g.fillRect(px + 15, py + 8, 2, 24);
      g.fillStyle = '#f4c95d'; g.fillRect(px + 11, py + 19, 3, 3);
      break;
    }
    case 'F': {
      g.fillStyle = '#5e6a92'; g.fillRect(px, py, TILE, TILE);
      g.fillStyle = '#475274'; g.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      g.fillStyle = '#707ca8'; g.fillRect(px, py, TILE, 4);
      break;
    }
    case 'h': {
      g.fillStyle = '#234a40'; g.fillRect(px, py, TILE, TILE);
      g.fillStyle = '#2e6254';
      for (let i = 0; i < 5; i++) {
        const rx = hash2(x * 7 + i, y) * 24, ry = hash2(x, y * 7 + i) * 24;
        g.beginPath(); g.arc(px + 4 + rx, py + 4 + ry, 5, 0, 7); g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(px, py + TILE - 4, TILE, 4);
      break;
    }
    case 'w': {
      g.fillStyle = '#2c3e58'; g.fillRect(px, py, TILE, TILE);
      const colors = ['#e08aaa', '#8fe0ef', '#f0d078', '#c8a2ec'];
      if (r > .35) {
        g.fillStyle = colors[Math.floor(r * 17) % 4];
        g.fillRect(px + 6 + r * 12, py + 6 + hash2(y, x) * 12, 4, 4);
        g.fillStyle = '#4a7066'; g.fillRect(px + 7 + r * 12, py + 10 + hash2(y, x) * 12, 2, 5);
      }
      break;
    }
  }
}
for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) drawTile(x, y);

// building outlines (crisper silhouettes)
for (const [x0, y0, x1, y1] of [[8, 4, 16, 9], [26, 3, 34, 8], [19, 3, 23, 6], [8, 28, 14, 33], [30, 28, 36, 34]]) {
  g.strokeStyle = 'rgba(8,10,22,.6)'; g.lineWidth = 3;
  g.strokeRect(x0 * TILE + 1.5, y0 * TILE + 1.5, (x1 - x0 + 1) * TILE - 3, (y1 - y0 + 1) * TILE - 3);
}
// hanging door signs
g.font = '11px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
for (const [x, y, em] of [[12, 9, '🍺'], [30, 8, '📜'], [21, 6, '🏡'], [11, 28, '🔥'], [33, 28, '💀']]) {
  const sx = x * TILE - 12, sy = y * TILE + 9;
  g.fillStyle = '#3a2c20'; g.fillRect(sx - 9, sy - 9, 18, 18);
  g.fillStyle = '#6b5440'; g.fillRect(sx - 7, sy - 7, 14, 14);
  g.fillText(em, sx, sy + 1);
}

// water tiles list (for live shimmer)
const waterTiles = [];
for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
  if (map[y][x] === '~' || map[y][x] === 'f') waterTiles.push([x, y]);

// ============================================================
//  SPRITES — Neha (sheet) + drawn spirit folk & animals
// ============================================================
const sheet = new Image();
sheet.src = 'assets/neha_sprite.png';
let sheetReady = false;
let FW = 0, FH = 0;
sheet.onload = () => { FW = sheet.width / 5; FH = sheet.height / 4; sheetReady = true; makeNehaPortrait(); };

const ROW_IDLE = 0, ROW_WALK = 1, ROW_RUN = 2;

// portraits
const portraits = {};
function makeNehaPortrait() {
  const c = document.createElement('canvas'); c.width = 84; c.height = 84;
  const p = c.getContext('2d');
  // head & shoulders crop from idle frame (row 0, col 2)
  const sx = FW * 2 + FW * 0.12, sy = FH * 0.06, sw = FW * 0.76, sh = FH * 0.52;
  const dw = 84, dh = dw * (sh / sw);
  p.drawImage(sheet, sx, sy, sw, sh, 0, (84 - dh) / 2 + 6, dw, dh);
  portraits.neha = c;
}
function makePortrait(fn) {
  const c = document.createElement('canvas'); c.width = 84; c.height = 84;
  fn(c.getContext('2d'));
  return c;
}

// ---- spirit folk: glowing wisp-people ----
function drawSpirit(c, x, y, color, t, s = 1) {
  const bob = Math.sin(t) * 3;
  c.save();
  c.translate(x, y + bob);
  c.scale(s, s);
  // soft ground light
  c.fillStyle = 'rgba(160,220,255,.16)';
  c.beginPath(); c.ellipse(0, 2, 13, 4, 0, 0, 7); c.fill();
  // aura
  c.globalAlpha = .22;
  c.fillStyle = color;
  c.beginPath(); c.arc(0, -20, 26, 0, 7); c.fill();
  c.globalAlpha = 1;
  // body: teardrop with wispy hem
  const w1 = Math.sin(t * 3) * 2;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-10, -8);
  c.quadraticCurveTo(-13, -32, 0, -36);
  c.quadraticCurveTo(13, -32, 10, -8);
  c.quadraticCurveTo(7, -2 + w1, 3, -7);
  c.quadraticCurveTo(0, -1 - w1, -3, -7);
  c.quadraticCurveTo(-7, -2 + w1, -10, -8);
  c.closePath(); c.fill();
  // little arms
  c.beginPath();
  c.ellipse(-12, -18, 3, 5, .5, 0, 7);
  c.ellipse(12, -18, 3, 5, -.5, 0, 7);
  c.fill();
  // flame tip
  c.beginPath(); c.ellipse(0, -40 - w1, 3, 5, 0, 0, 7); c.fill();
  // face
  c.fillStyle = '#22263a';
  c.beginPath();
  c.ellipse(-4, -24, 2.2, 3.2, 0, 0, 7);
  c.ellipse(4, -24, 2.2, 3.2, 0, 0, 7);
  c.fill();
  c.strokeStyle = '#22263a'; c.lineWidth = 1.6;
  c.beginPath(); c.arc(0, -19, 3, .3, Math.PI - .3); c.stroke();
  // rosy cheeks
  c.fillStyle = 'rgba(255,140,140,.55)';
  c.beginPath(); c.arc(-7, -20, 2, 0, 7); c.arc(7, -20, 2, 0, 7); c.fill();
  c.restore();
}

// ---- spirit animals ----
function drawFox(c, x, y, t, s = 1) {
  c.save();
  c.translate(x, y + Math.sin(t * 1.4) * 1.5);
  c.scale(s, s);
  c.fillStyle = 'rgba(255,190,120,.16)';
  c.beginPath(); c.ellipse(0, 1, 13, 4, 0, 0, 7); c.fill();
  // tail (curled up behind)
  const wag = Math.sin(t * 2.5) * .25;
  c.save(); c.rotate(wag * .3);
  c.fillStyle = '#f0a868';
  c.beginPath(); c.ellipse(-11, -10, 6, 10, .6 + wag, 0, 7); c.fill();
  c.fillStyle = '#fff3e0';
  c.beginPath(); c.ellipse(-14, -16, 3, 4.5, .6 + wag, 0, 7); c.fill();
  c.restore();
  // body (sitting)
  c.fillStyle = '#f0a868';
  c.beginPath(); c.ellipse(0, -8, 8, 10, 0, 0, 7); c.fill();
  // chest
  c.fillStyle = '#fff3e0';
  c.beginPath(); c.ellipse(1, -6, 4.5, 7, 0, 0, 7); c.fill();
  // head
  c.fillStyle = '#f0a868';
  c.beginPath(); c.arc(2, -20, 7, 0, 7); c.fill();
  // ears
  c.beginPath();
  c.moveTo(-4, -23); c.lineTo(-2, -32); c.lineTo(2, -25);
  c.moveTo(5, -25); c.lineTo(9, -31); c.lineTo(10, -23);
  c.closePath(); c.fill();
  // muzzle + eyes
  c.fillStyle = '#fff3e0';
  c.beginPath(); c.ellipse(6, -17, 4, 3, .3, 0, 7); c.fill();
  c.fillStyle = '#33222a';
  c.beginPath(); c.arc(9, -17.5, 1.2, 0, 7); c.arc(1, -21, 1.5, 0, 7); c.arc(6.5, -21.5, 1.5, 0, 7); c.fill();
  c.restore();
}

function drawDeer(c, x, y, t, s = 1) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = 'rgba(160,255,220,.14)';
  c.beginPath(); c.ellipse(0, 1, 14, 4, 0, 0, 7); c.fill();
  c.strokeStyle = '#8fd0b8'; c.lineWidth = 2.4;
  // legs
  const step = Math.sin(t * 2) * 1.5;
  c.beginPath();
  c.moveTo(-8, -14); c.lineTo(-8 - step, 0);
  c.moveTo(-3, -14); c.lineTo(-3 + step, 0);
  c.moveTo(4, -14); c.lineTo(4 - step, 0);
  c.moveTo(8, -14); c.lineTo(8 + step, 0);
  c.stroke();
  // body
  c.fillStyle = '#a8e0c8';
  c.beginPath(); c.ellipse(0, -17, 11, 7, 0, 0, 7); c.fill();
  // glowing spots
  c.fillStyle = '#eafff6';
  c.beginPath(); c.arc(-4, -18, 1.4, 0, 7); c.arc(2, -15, 1.2, 0, 7); c.arc(5, -19, 1.3, 0, 7); c.fill();
  // neck + head
  c.fillStyle = '#a8e0c8';
  c.beginPath(); c.ellipse(9, -25, 4, 6, .5, 0, 7); c.fill();
  c.beginPath(); c.arc(12, -31, 4.5, 0, 7); c.fill();
  c.beginPath(); c.ellipse(15.5, -29.5, 3, 2, .3, 0, 7); c.fill();
  // ears + antlers
  c.beginPath(); c.moveTo(9, -34); c.lineTo(6, -38); c.lineTo(10, -36); c.closePath(); c.fill();
  c.strokeStyle = '#e0fff2'; c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(11, -35); c.lineTo(9, -42); c.moveTo(9, -39); c.lineTo(6, -42);
  c.moveTo(13, -35); c.lineTo(16, -42); c.moveTo(15, -39); c.lineTo(18, -41);
  c.stroke();
  // eye
  c.fillStyle = '#23332c';
  c.beginPath(); c.arc(12.5, -31.5, 1.3, 0, 7); c.fill();
  c.restore();
}

function drawOwl(c, x, y, t, s = 1) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  // stump perch
  c.fillStyle = '#4a3a2c';
  c.fillRect(-7, -8, 14, 8);
  c.fillStyle = '#5e4a38';
  c.beginPath(); c.ellipse(0, -8, 7, 2.5, 0, 0, 7); c.fill();
  // body
  const breathe = 1 + Math.sin(t * 1.8) * .02;
  c.fillStyle = '#c0a8ec';
  c.beginPath(); c.ellipse(0, -19, 8 * breathe, 11, 0, 0, 7); c.fill();
  // belly
  c.fillStyle = '#e8defa';
  c.beginPath(); c.ellipse(0, -16, 5, 7, 0, 0, 7); c.fill();
  // ear tufts
  c.fillStyle = '#c0a8ec';
  c.beginPath();
  c.moveTo(-7, -27); c.lineTo(-9, -34); c.lineTo(-3, -29);
  c.moveTo(7, -27); c.lineTo(9, -34); c.lineTo(3, -29);
  c.closePath(); c.fill();
  // eyes (blink)
  const blink = (Math.sin(t * .7) > .97) ? .2 : 1;
  c.fillStyle = '#fff';
  c.beginPath(); c.ellipse(-3.5, -24, 3.4, 3.4 * blink, 0, 0, 7); c.ellipse(3.5, -24, 3.4, 3.4 * blink, 0, 0, 7); c.fill();
  c.fillStyle = '#2a2236';
  c.beginPath(); c.ellipse(-3.5, -24, 1.6, 1.6 * blink, 0, 0, 7); c.ellipse(3.5, -24, 1.6, 1.6 * blink, 0, 0, 7); c.fill();
  // beak
  c.fillStyle = '#f0c060';
  c.beginPath(); c.moveTo(-1.5, -21.5); c.lineTo(1.5, -21.5); c.lineTo(0, -18.5); c.closePath(); c.fill();
  c.restore();
}

function drawBunny(c, x, y, t, s = 1) {
  const hop = Math.abs(Math.sin(t * 2.2)) * 3;
  c.save();
  c.translate(x, y - hop);
  c.scale(s, s);
  c.fillStyle = 'rgba(220,230,255,.18)';
  c.beginPath(); c.ellipse(0, 1 + hop / s, 9, 3, 0, 0, 7); c.fill();
  c.fillStyle = '#f2f2ff';
  // body + head
  c.beginPath(); c.ellipse(0, -6, 6.5, 5.5, 0, 0, 7); c.fill();
  c.beginPath(); c.arc(4, -12, 4.5, 0, 7); c.fill();
  // ears
  c.beginPath();
  c.ellipse(2, -19, 1.8, 5.5, -.15, 0, 7);
  c.ellipse(6, -19, 1.8, 5.5, .15, 0, 7);
  c.fill();
  c.fillStyle = '#f8c8d8';
  c.beginPath();
  c.ellipse(2, -18.5, .8, 3.5, -.15, 0, 7);
  c.ellipse(6, -18.5, .8, 3.5, .15, 0, 7);
  c.fill();
  // tail + eye
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(-6, -6, 2.4, 0, 7); c.fill();
  c.fillStyle = '#33222a';
  c.beginPath(); c.arc(6, -13, 1.1, 0, 7); c.fill();
  c.restore();
}

// ============================================================
//  ENTITIES
// ============================================================
const player = {
  x: 22.5 * TILE, y: 21.5 * TILE,   // feet position
  speed: 150, runSpeed: 240,
  facing: 1,                         // 1 right, -1 left
  moving: false, running: false,
  animT: 0, invuln: 0,
};

const spirits = [
  {
    name: 'Ember', color: '#ffb45e', x: 26.5 * TILE, y: 19.5 * TILE,
    lines: [
      "Festival night is EVERY night in this town! Have you made a wish at the fountain yet?",
      "I keep the lantern flames dancing. Watch this— *the nearest lamp flares happily*",
      "You're travelling with Neha? She knows every secret corner of this place!",
    ],
  },
  {
    name: 'Mira', color: '#6fd8e8', x: 40.8 * TILE, y: 17.5 * TILE,
    lines: [
      "The canal sings at night if you listen closely. The fish do the harmonies!",
      "I race the moonlight across the water every evening. Undefeated, by the way.",
      "Past the bridge is the Dragon Gate. They say only a Spirit Sword can open it... exciting, right?!",
    ],
  },
  {
    name: 'Pip', color: '#9fe87f', x: 32.5 * TILE, y: 10.5 * TILE,
    lines: [
      "The Library runes glow brighter when you remember them right. Brains are magic!",
      "I read three hundred books last winter! Okay... I napped ON three hundred books.",
      "Neha's the kindest spirit in town. You're in good hands. Well — good glow.",
    ],
  },
];
spirits.forEach(sp => {
  sp.bob = Math.random() * 7;
  sp.portrait = makePortrait(p => drawSpirit(p, 42, 80, sp.color, 0, 2));
  sp.lineIdx = 0;
});

const animals = [
  {
    name: 'Kit the Spirit Fox', type: 'fox', x: 23 * TILE, y: 31.5 * TILE, wander: 70,
    lines: [
      "Kit yips happily and chases a moth of light around your feet! ✨",
      "Kit rolls around in the moon-flowers. The flowers seem to giggle.",
    ],
  },
  {
    name: 'Willow the Spirit Deer', type: 'deer', x: 5.5 * TILE, y: 6.5 * TILE, wander: 80,
    lines: [
      "Willow lowers her antlers gently — tiny lights drift off them like fireflies.",
      "Willow nuzzles Neha's shoulder. Old friends, clearly.",
    ],
  },
  {
    name: 'Sage the Spirit Owl', type: 'owl', x: 36.5 * TILE, y: 9.5 * TILE, wander: 0,
    lines: [
      "Sage blinks slowly. \"Hoo... the runes hold great wisdom. Also, mice.\"",
      "Sage swivels his head ALL the way around. Show-off.",
    ],
  },
  {
    name: 'Mochi the Spirit Bunny', type: 'bunny', x: 19.5 * TILE, y: 20.5 * TILE, wander: 60,
    lines: [
      "Mochi boings in a happy circle around you! +100 cuteness.",
      "Mochi's ears glow when she's excited. They are VERY glowy right now.",
    ],
  },
];
const ANIMAL_DRAW = { fox: drawFox, deer: drawDeer, owl: drawOwl, bunny: drawBunny };
const ANIMAL_PSCALE = { fox: 2.4, deer: 1.9, owl: 2.4, bunny: 3.2 };
animals.forEach(a => {
  a.bob = Math.random() * 7;
  a.homeX = a.x; a.homeY = a.y;
  a.vx = 0; a.vy = 0; a.timer = Math.random() * 2;
  a.lineIdx = 0;
  a.portrait = makePortrait(p => ANIMAL_DRAW[a.type](p, 42, 78, 0, ANIMAL_PSCALE[a.type]));
});

function updateAnimals(dt) {
  for (const a of animals) {
    if (!a.wander) continue;
    a.timer -= dt;
    if (a.timer <= 0) {
      if (Math.random() < .45) { a.vx = 0; a.vy = 0; a.timer = .8 + Math.random() * 1.6; }
      else {
        // drift, with a pull back home
        let ang = Math.random() * Math.PI * 2;
        if (Math.hypot(a.x - a.homeX, a.y - a.homeY) > a.wander)
          ang = Math.atan2(a.homeY - a.y, a.homeX - a.x);
        const sp = 26;
        a.vx = Math.cos(ang) * sp; a.vy = Math.sin(ang) * sp;
        a.timer = .6 + Math.random() * 1.2;
      }
    }
    const nx = a.x + a.vx * dt, ny = a.y + a.vy * dt;
    if (!solidAt(nx, ny)) { a.x = nx; a.y = ny; } else { a.vx = -a.vx; a.vy = -a.vy; }
  }
}

// ============================================================
//  INVENTORY & WORKBENCH
// ============================================================
const ITEMS = {
  sword: { icon: '⚔️', name: 'Spirit Sword', desc: 'A blade of moonlit spirit-steel. Opens the Dragon Gate.' },
  shield: { icon: '🛡️', name: 'Ember Shield', desc: 'Blocks one dragon hit per battle.' },
  potion: { icon: '🧪', name: 'Glow Potion', desc: 'Revives you once when you fall in battle.' },
  lantern: { icon: '🏮', name: 'Wisp Lantern', desc: 'A warm little light. Mostly for vibes.' },
};
const inventory = new Set();
function updateInvHUD() {
  const el = $('inv');
  if (inventory.size === 0) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.textContent = '🎒 ' + [...inventory].map(i => ITEMS[i].icon).join(' ');
}

function openWorkbench() {
  say([
    { who: 'neha', text: "My old spirit workbench! For now it can conjure anything we need — one day we'll gather raw materials and craft things properly." },
  ], () => {
    openModal('🛠 SPIRIT WORKBENCH 🛠', `
      <div class="wb-grid">${Object.entries(ITEMS).map(([id, it]) => `
        <div class="wb-card">
          <div class="wb-icon">${it.icon}</div>
          <div class="wb-info">
            <div class="wb-name">${it.name}</div>
            <div class="wb-desc">${it.desc}</div>
          </div>
          <button class="wb-take" data-id="${id}" ${inventory.has(id) ? 'disabled' : ''}>
            ${inventory.has(id) ? 'OWNED' : 'TAKE'}
          </button>
        </div>`).join('')}
      </div>
      <div class="mg-status" id="wbstat">Take whatever you need, traveler.</div>
    `);
    document.querySelectorAll('.wb-take').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      inventory.add(id);
      btn.disabled = true; btn.textContent = 'OWNED';
      updateInvHUD();
      storyEvent();
      $('wbstat').textContent = `${ITEMS[id].icon} ${ITEMS[id].name} conjured!` +
        (id === 'sword' ? ' The Dragon Gate awaits, past the bridge!' : '');
    }));
  });
}

// ============================================================
//  INTERACTABLES & REGIONS
// ============================================================
let dragonDefeated = false;

const interactables = [
  { x: 12.5 * TILE, y: 10.2 * TILE, label: 'The Old Tavern', action: () => openRPS() },
  { x: 30.5 * TILE, y: 9.2 * TILE, label: 'Arcane Library', action: () => openRunes() },
  { x: 11.5 * TILE, y: 27.4 * TILE, label: 'Smoldering Forge', action: () => openWires() },
  { x: 5 * TILE, y: 21.4 * TILE, label: 'Spirit Workbench', action: () => openWorkbench() },
  { x: 47.4 * TILE, y: 13 * TILE, label: 'Dragon Gate', action: () => gateAction() },
  {
    x: 33.5 * TILE, y: 27.4 * TILE, label: 'Forgotten Crypt', action: () => say([
      { who: 'neha', text: "The old crypt! Something ancient sleeps down there — an adventure for another day." },
      { who: 'neha', text: "First things first: have you seen the Dragon Gate past the bridge?" },
    ]),
  },
  {
    x: 23 * TILE, y: 20.2 * TILE, label: 'Wishing Fountain', action: () => {
      const wishes = [
        "You toss a spark into the water... The fountain hums. Luck +1 (probably).",
        "The water glows softly. Somewhere, a door unlocked. Or maybe a frog blinked.",
        "A tiny fish surfaces, judges you silently, and leaves. Wish granted?",
        "The moon's reflection winks at you. That's gotta mean something good.",
      ];
      say([{ who: 'neha', text: wishes[Math.floor(Math.random() * wishes.length)] }]);
    },
  },
  {
    x: 43.5 * TILE, y: 19.8 * TILE, label: 'Misty Docks', action: () => say([
      { who: 'neha', text: "The old docks! Ships used to come from beyond the mist — Mira keeps the harbor lights burning for them." },
      { who: 'neha', text: "Sometimes at midnight you can hear a bell out on the water. The town has so many stories!" },
    ]),
  },
  {
    x: 22 * TILE, y: 31 * TILE, label: 'Moonlit Garden', action: () => openFlowerPad(),
  },
];
// spirits & animals are interactable too (they move, so keep a live reference)
spirits.forEach(sp => interactables.push({
  ent: sp, yOff: -52, label: sp.name,
  action: () => {
    const line = sp.lines[sp.lineIdx % sp.lines.length]; sp.lineIdx++;
    story.spiritsMet.add(sp.name); storyEvent();
    say([{ who: sp, text: line }]);
  },
}));
animals.forEach(a => interactables.push({
  ent: a, yOff: -42, label: a.name,
  action: () => {
    const line = a.lines[a.lineIdx % a.lines.length]; a.lineIdx++;
    say([{ who: a, text: line }]);
  },
}));
function iPos(it) {
  return it.ent ? { x: it.ent.x, y: it.ent.y + (it.yOff ? 12 : 0) } : { x: it.x, y: it.y };
}

const regions = [
  { x0: 15, y0: 14, x1: 29, y1: 22, name: '✦ Town Square ✦' },
  { x0: 18, y0: 2, x1: 24, y1: 9, name: "🏡 Neha's Home" },
  { x0: 7, y0: 3, x1: 17, y1: 11, name: '🍺 The Old Tavern' },
  { x0: 25, y0: 2, x1: 35, y1: 11, name: '📜 Arcane Library' },
  { x0: 7, y0: 26, x1: 15, y1: 34, name: '🔥 Smoldering Forge' },
  { x0: 2, y0: 17, x1: 7, y1: 23, name: '🛠 Spirit Workshop' },
  { x0: 29, y0: 26, x1: 37, y1: 35, name: '💀 Forgotten Crypt' },
  { x0: 17, y0: 27, x1: 27, y1: 34, name: '🌙 Moonlit Garden' },
  { x0: 39, y0: 16, x1: 45, y1: 23, name: '🌊 Misty Docks' },
  { x0: 45, y0: 9, x1: 48, y1: 16, name: '🐉 Dragon Gate' },
  { x0: 46, y0: 1, x1: 48, y1: 36, name: '🌫 East Bank' },
];
let lastRegion = null;

// ============================================================
//  UI — dialog, toast, sparks
// ============================================================
const $ = id => document.getElementById(id);
let sparks = 0;
function addSpark(n) { sparks += n; $('sparks').textContent = `✦ Sparks: ${sparks}`; }

const dialog = {
  active: false, queue: [], charIdx: 0, text: '', timer: null,
  show(lines, onDone) {
    this.queue = lines.slice(); this.onDone = onDone || null;
    this.active = true; uiLock = true;
    $('dialog').classList.remove('hidden');
    this.next();
  },
  next() {
    const line = this.queue.shift();
    if (!line) { this.close(); return; }
    const who = line.who;
    const name = who === 'neha' ? 'Neha ✨' : who.name;
    const portrait = who === 'neha' ? portraits.neha : who.portrait;
    $('dialog-name').textContent = name;
    const pBox = $('dialog-portrait');
    pBox.innerHTML = '';
    if (portrait) pBox.appendChild(portrait);
    this.text = line.text; this.charIdx = 0;
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.charIdx += 1;
      $('dialog-text').textContent = this.text.slice(0, this.charIdx);
      if (this.charIdx >= this.text.length) clearInterval(this.timer);
    }, 18);
  },
  advance() {
    if (this.charIdx < this.text.length) {
      clearInterval(this.timer);
      this.charIdx = this.text.length;
      $('dialog-text').textContent = this.text;
    } else this.next();
  },
  close() {
    this.active = false; uiLock = modalOpen;
    clearInterval(this.timer);
    $('dialog').classList.add('hidden');
    if (this.onDone) { const f = this.onDone; this.onDone = null; f(); }
  },
};
function say(lines, onDone) { dialog.show(lines, onDone); }

let toastTimer = null;
function toast(text, ms = 2200) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ============================================================
//  MINIGAMES
// ============================================================
let modalOpen = false;
function openModal(title, bodyHTML) {
  modalOpen = true; uiLock = true;
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = bodyHTML;
  $('modal').classList.remove('hidden');
}
function closeModal() {
  modalOpen = false; uiLock = dialog.active;
  $('modal').classList.add('hidden');
}
$('modal-close').addEventListener('click', closeModal);

function winGame(msg, reward) {
  setTimeout(() => {
    closeModal();
    addSpark(reward);
    story.minigameWon = true; storyEvent();
    say([{ who: 'neha', text: `${msg} +${reward} Sparks! ✦` }]);
  }, 700);
}

// ---- Wires (forge) ----
function openWires() {
  say([{ who: 'neha', text: "The forge's enchantment circuits are fried! Connect each wire to its matching color." }], () => {
    const colors = ['#e23b3b', '#3b7be2', '#e2c83b', '#e23bb0'];
    const left = [...colors].sort(() => Math.random() - .5);
    const right = [...colors].sort(() => Math.random() - .5);
    openModal('⚡ FIX THE WIRES ⚡', `
      <div class="wire-board" id="wb">
        <svg class="wire-svg" id="wsvg" width="320" height="160"></svg>
        <div class="wire-col">${left.map(c => `<div class="wire-node" data-c="${c}" data-side="L" style="background:${c};color:${c}"></div>`).join('')}</div>
        <div class="wire-col">${right.map(c => `<div class="wire-node" data-c="${c}" data-side="R" style="background:${c};color:${c}"></div>`).join('')}</div>
      </div>
      <div class="mg-status" id="wstat">Click a left wire, then its matching right socket.</div>
    `);
    let sel = null, done = 0;
    document.querySelectorAll('.wire-node').forEach(node => {
      node.addEventListener('click', () => {
        if (node.classList.contains('done')) return;
        if (node.dataset.side === 'L') {
          document.querySelectorAll('.wire-node.sel').forEach(n => n.classList.remove('sel'));
          node.classList.add('sel'); sel = node;
        } else if (sel) {
          if (node.dataset.c === sel.dataset.c) {
            sel.classList.remove('sel'); sel.classList.add('done'); node.classList.add('done');
            const wb = $('wb').getBoundingClientRect();
            const a = sel.getBoundingClientRect(), b = node.getBoundingClientRect();
            const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            ln.setAttribute('x1', a.right - wb.left); ln.setAttribute('y1', a.top + a.height / 2 - wb.top);
            ln.setAttribute('x2', b.left - wb.left); ln.setAttribute('y2', b.top + b.height / 2 - wb.top);
            ln.setAttribute('stroke', node.dataset.c); ln.setAttribute('stroke-width', '5');
            $('wsvg').appendChild(ln);
            sel = null; done++;
            $('wstat').textContent = done === 4 ? '⚡ Power restored!' : `${done} / 4 connected`;
            if (done === 4) winGame('The forge roars back to life!', 3);
          } else {
            $('wstat').textContent = 'Bzzt! Wrong socket. Try again.';
          }
        }
      });
    });
  });
}

// ---- Memory runes (library) ----
function openRunes() {
  say([{ who: 'neha', text: "The library's rune lock! Watch the runes glow, then repeat the pattern. 3 rounds to open it." }], () => {
    const runes = [
      { sym: '◆', col: '#e25b5b' }, { sym: '✦', col: '#5bc9e2' },
      { sym: '☾', col: '#e2c85b' }, { sym: '✹', col: '#b07be2' },
    ];
    openModal('🔮 RUNE LOCK 🔮', `
      <div class="mg-row">${runes.map((r, i) =>
        `<button class="rune-btn" id="rune${i}" style="background:${r.col};color:#10162d">${r.sym}</button>`).join('')}</div>
      <div class="mg-status" id="rstat">Watch closely...</div>
    `);
    let seq = [], input = 0, round = 0, accepting = false;
    const stat = m => { const el = $('rstat'); if (el) el.textContent = m; };
    const flash = (i, d = 380) => new Promise(res => {
      const b = $(`rune${i}`); if (!b) return res();
      b.classList.add('lit');
      setTimeout(() => { b.classList.remove('lit'); setTimeout(res, 140); }, d);
    });
    async function playRound() {
      round++; input = 0; accepting = false;
      seq.push(Math.floor(Math.random() * 4));
      if (round === 1) seq.push(Math.floor(Math.random() * 4)); // start with 2
      stat(`Round ${round} / 3 — watch...`);
      await new Promise(r => setTimeout(r, 700));
      for (const i of seq) { if (!modalOpen) return; await flash(i); }
      stat('Your turn!');
      accepting = true;
    }
    runes.forEach((_, i) => $(`rune${i}`).addEventListener('click', async () => {
      if (!accepting) return;
      flash(i, 160);
      if (i === seq[input]) {
        input++;
        if (input === seq.length) {
          accepting = false;
          if (round === 3) { stat('✨ The lock clicks open!'); winGame('The rune lock opens — ancient knowledge is yours!', 4); }
          else { stat('Correct! Next round...'); setTimeout(playRound, 900); }
        }
      } else {
        accepting = false;
        stat('✖ Wrong rune! The pattern resets...');
        seq = []; round = 0;
        setTimeout(playRound, 1100);
      }
    }));
    playRound();
  });
}

// ---- Rock paper scissors (tavern) ----
function openRPS() {
  const boro = { name: 'Boro the Barkeep', portrait: makePortrait(p => drawSpirit(p, 42, 80, '#ffae5e', 0, 2)) };
  say([
    { who: boro, text: "Welcome to my tavern, traveler! Nobody drinks for free — beat me at Rock, Paper, Scissors. First to 3!" },
  ], () => {
    openModal('🍺 TAVERN SHOWDOWN 🍺', `
      <div class="rps-score" id="rscore">You 0 — 0 Boro</div>
      <div class="mg-row">
        <button class="rps-btn" data-m="0">🪨</button>
        <button class="rps-btn" data-m="1">📜</button>
        <button class="rps-btn" data-m="2">✂️</button>
      </div>
      <div class="mg-status" id="rpstat">Pick your weapon!</div>
    `);
    const icons = ['🪨', '📜', '✂️'];
    let you = 0, him = 0, locked = false;
    document.querySelectorAll('.rps-btn').forEach(b => b.addEventListener('click', () => {
      if (locked) return;
      const m = +b.dataset.m, o = Math.floor(Math.random() * 3);
      let msg = `You ${icons[m]}  vs  ${icons[o]} Boro — `;
      if (m === o) msg += 'tie!';
      else if ((m - o + 3) % 3 === 1) { you++; msg += 'you win the round!'; }
      else { him++; msg += 'Boro wins the round!'; }
      $('rscore').textContent = `You ${you} — ${him} Boro`;
      $('rpstat').textContent = msg;
      if (you === 3) { locked = true; winGame('Boro slides you a free moonberry fizz. Victory!', 3); }
      else if (him === 3) {
        locked = true;
        setTimeout(() => {
          closeModal();
          say([{ who: boro, text: "Ha! Better luck next time. Come back when your wrist game improves!" }]);
        }, 900);
      }
    }));
  });
}

// ============================================================
//  DRAGON GATE & ARENA
// ============================================================
function gateAction() {
  if (!inventory.has('sword')) {
    say([
      { who: 'neha', text: "The Dragon Gate! It's sealed tight — the emblem hums, waiting for a blade of spirit-steel." },
      { who: 'neha', text: "My old workbench is by the west road. Let's craft a Spirit Sword there first!" },
    ]);
  } else if (!dragonDefeated) {
    say([
      { who: 'neha', text: "The emblem recognizes the Spirit Sword! The gate is opening..." },
      { who: 'neha', text: "Beyond sleeps Pyra the Emberwing. When she charges up, RUN — then dart in close and slash with SPACE!" },
    ], enterArena);
  } else {
    say([
      { who: 'neha', text: "The lair is peaceful now. Pyra's always up for a friendly rematch, though!" },
    ], enterArena);
  }
}

const arena = {
  t: 0, over: false, hearts: 3, shieldUp: false, potionUsed: true,
  attackCd: 0, slashT: 0, hurtT: 0, shake: 0,
  dragon: null, fireballs: [],
};

function enterArena() {
  scene = 'arena';
  arena.t = 0; arena.over = false;
  arena.hearts = 3;
  arena.shieldUp = inventory.has('shield');
  arena.potionUsed = !inventory.has('potion');
  arena.attackCd = 0; arena.slashT = 0; arena.hurtT = 0; arena.shake = 0;
  arena.fireballs = [];
  arena.dragon = {
    hp: 10, maxHp: 10, x: AW / 2, y: 165,
    state: 'hover', t: 2.2, volley: 0, flash: 0, dying: 0,
  };
  player.x = AW / 2; player.y = AH - 80;
  player.invuln = 1;
  particles.length = 0;
  toast("🔥 Pyra's Lair 🔥");
}

function exitArena() {
  scene = 'town';
  player.x = 46.6 * TILE; player.y = 14.6 * TILE;
  player.invuln = 0;
  particles.length = 0;
}

function dragonSlain() {
  const d = arena.dragon;
  d.dying = 1.4; arena.over = true;
  for (let i = 0; i < 60; i++) particles.push({
    x: d.x + (Math.random() - .5) * 90, y: d.y + (Math.random() - .5) * 70,
    vy: -30 - Math.random() * 60, life: 1 + Math.random(), size: 2 + Math.random() * 3,
    col: Math.random() < .5 ? '255,180,90' : '255,230,150',
  });
  setTimeout(() => {
    const first = !dragonDefeated;
    dragonDefeated = true;
    storyEvent();
    exitArena();
    addSpark(first ? 10 : 3);
    say(first ? [
      { who: 'neha', text: "WE DID IT! Pyra is tamed — look, she's actually purring. Dragons just want respect (and a good spar)." },
      { who: 'neha', text: "You were AMAZING with that sword! The whole town will be talking about this. +10 Sparks! ✦" },
    ] : [
      { who: 'neha', text: "Another round to us! Pyra huffs a friendly smoke ring as we leave. +3 Sparks! ✦" },
    ]);
  }, 1300);
}

function playerDowned() {
  arena.over = true;
  setTimeout(() => {
    exitArena();
    say([
      { who: 'neha', text: "Whew— I pulled us out just in time! That fire is HOT." },
      { who: 'neha', text: "Let's catch our breath. Maybe grab a Glow Potion and an Ember Shield from the workbench, then try again!" },
    ]);
  }, 1000);
}

function fireVolley() {
  const d = arena.dragon;
  d.volley++;
  const mx = d.x, my = d.y + 52;
  if (d.volley % 3 === 0) {
    // ring of fire
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      arena.fireballs.push({ x: mx, y: my, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, r: 9 });
    }
  } else {
    // fan aimed at the player
    const base = Math.atan2(player.y - 36 - my, player.x - mx);
    for (let i = 0; i < 6; i++) {
      const a = base + (i - 2.5) * .22;
      arena.fireballs.push({ x: mx, y: my, vx: Math.cos(a) * 235, vy: Math.sin(a) * 235, r: 9 });
    }
  }
}

function hurtPlayer() {
  if (player.invuln > 0 || arena.over) return;
  if (arena.shieldUp) {
    arena.shieldUp = false;
    player.invuln = 1;
    toast('🛡️ Shield blocked the hit!', 1400);
    return;
  }
  arena.hearts--;
  arena.hurtT = .35;
  player.invuln = 1.2;
  arena.shake = .3;
  if (arena.hearts <= 0) {
    if (!arena.potionUsed) {
      arena.potionUsed = true;
      arena.hearts = 2;
      player.invuln = 2;
      toast('🧪 The Glow Potion revives you!', 1800);
    } else playerDowned();
  }
}

function updateArena(dt) {
  arena.t += dt;
  const d = arena.dragon;
  if (arena.attackCd > 0) arena.attackCd -= dt;
  if (arena.slashT > 0) arena.slashT -= dt;
  if (arena.hurtT > 0) arena.hurtT -= dt;
  if (arena.shake > 0) arena.shake -= dt;
  if (d.flash > 0) d.flash -= dt;
  if (player.invuln > 0) player.invuln -= dt;

  if (!arena.over) {
    // dragon brain
    d.t -= dt;
    if (d.state === 'hover') {
      d.x += ((AW / 2 + Math.sin(time * .55) * 230) - d.x) * dt * 2;
      d.y = 165 + Math.sin(time * 1.3) * 16;
      if (d.t <= 0) { d.state = 'charge'; d.t = 1.05; }
    } else if (d.state === 'charge') {
      if (d.t <= 0) { fireVolley(); d.state = 'hover'; d.t = 1.7 + Math.random() * 1.2; }
    }

    // sword slash
    if ((keys.Space || keys.KeyJ) && arena.attackCd <= 0 && !uiLock) {
      arena.attackCd = .5;
      arena.slashT = .18;
      const dist = Math.hypot(player.x - d.x, (player.y - 36) - (d.y + 26));
      if (dist < 135) {
        d.hp--;
        d.flash = .22;
        arena.shake = Math.max(arena.shake, .15);
        for (let i = 0; i < 10; i++) particles.push({
          x: d.x + (Math.random() - .5) * 60, y: d.y + 30 + (Math.random() - .5) * 40,
          vy: -40 - Math.random() * 50, life: .6, size: 2 + Math.random() * 2, col: '255,240,180',
        });
        if (d.hp <= 0) dragonSlain();
      }
    }
  }

  // fireballs
  for (let i = arena.fireballs.length - 1; i >= 0; i--) {
    const f = arena.fireballs[i];
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.x < -30 || f.x > AW + 30 || f.y < -30 || f.y > AH + 30) { arena.fireballs.splice(i, 1); continue; }
    if (!arena.over && Math.hypot(f.x - player.x, f.y - (player.y - 30)) < 24) {
      arena.fireballs.splice(i, 1);
      hurtPlayer();
    }
  }

  // rising embers
  if (Math.random() < .3) particles.push({
    x: Math.random() * AW, y: AH - 10 - Math.random() * 20,
    vy: -22 - Math.random() * 30, life: 1.4, size: 1.5 + Math.random() * 2, col: '255,160,80',
  });
}

// ---------------- Arena ground pre-render ----------------
const arenaGround = document.createElement('canvas');
arenaGround.width = AW; arenaGround.height = AH;
{
  const a = arenaGround.getContext('2d');
  for (let y = 0; y < AH / TILE; y++) for (let x = 0; x < AW / TILE; x++) {
    const px = x * TILE, py = y * TILE, r = hash2(x + 99, y + 99);
    const edge = x === 0 || y === 0 || x === AW / TILE - 1 || y === AH / TILE - 1;
    if (edge) { // lava moat
      a.fillStyle = '#9c3a14';
      a.fillRect(px, py, TILE, TILE);
      a.fillStyle = '#e2702c';
      a.fillRect(px + 4, py + 10, 10, 4); a.fillRect(px + 18, py + 20, 9, 3);
      continue;
    }
    a.fillStyle = r < .5 ? '#33283a' : '#3a2e42';
    a.fillRect(px, py, TILE, TILE);
    a.strokeStyle = 'rgba(10,6,14,.5)'; a.lineWidth = 2;
    a.strokeRect(px + 1, py + 1, 30, 30);
    if (r > .9) { a.fillStyle = '#4a3c54'; a.fillRect(px + 6, py + 8, 8, 5); }
    if (r < .02) { // glowing crack
      a.strokeStyle = '#ff8c4a'; a.lineWidth = 2;
      a.beginPath(); a.moveTo(px + 6, py + 24); a.lineTo(px + 14, py + 14); a.lineTo(px + 24, py + 18); a.stroke();
    }
    if (r > .78 && r < .8) { // bones
      a.strokeStyle = '#cfc4b0'; a.lineWidth = 2;
      a.beginPath(); a.moveTo(px + 8, py + 20); a.lineTo(px + 22, py + 14); a.stroke();
      a.fillStyle = '#cfc4b0';
      a.beginPath(); a.arc(px + 7, py + 20, 2.4, 0, 7); a.arc(px + 23, py + 14, 2.4, 0, 7); a.fill();
    }
  }
}

// ---------------- Dragon drawing ----------------
function drawDragon(d) {
  const t = time;
  const charging = d.state === 'charge';
  const flap = Math.sin(t * (charging ? 9 : 4.5)) * .5;
  ctx.save();
  ctx.translate(d.x, d.y);
  if (d.dying) {
    ctx.globalAlpha = Math.max(0, d.dying / 1.4);
    ctx.translate((Math.random() - .5) * 6, (1.4 - d.dying) * 40);
  }
  // shadow on ground below
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.ellipse(0, 150, 48, 11, 0, 0, 7); ctx.fill();

  // wings (behind body)
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.rotate(-flap * .45);
    ctx.fillStyle = '#6e2424';
    ctx.beginPath();
    ctx.moveTo(18, -6);
    ctx.quadraticCurveTo(70, -55 - flap * 24, 105, -30 - flap * 30);
    ctx.lineTo(88, -6); ctx.lineTo(102, 8); ctx.lineTo(70, 6);
    ctx.lineTo(82, 24); ctx.quadraticCurveTo(45, 26, 18, 14);
    ctx.closePath(); ctx.fill();
    // membrane ribs
    ctx.strokeStyle = '#581c1c'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(88, -8);
    ctx.moveTo(20, 6); ctx.lineTo(72, 8);
    ctx.stroke();
    ctx.restore();
  }
  // tail (swishes up behind)
  ctx.strokeStyle = '#8a3030'; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(Math.sin(t * 1.7) * 50, -70, Math.sin(t * 1.7) * 80, -95);
  ctx.stroke();
  ctx.fillStyle = '#e2702c';
  ctx.save();
  ctx.translate(Math.sin(t * 1.7) * 80, -98);
  ctx.beginPath(); ctx.moveTo(-8, 6); ctx.lineTo(0, -10); ctx.lineTo(8, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  // body
  ctx.fillStyle = '#8a3030';
  ctx.beginPath(); ctx.ellipse(0, 0, 40, 32, 0, 0, 7); ctx.fill();
  // belly plates
  ctx.fillStyle = '#d8a268';
  ctx.beginPath(); ctx.ellipse(0, 12, 24, 18, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b07c48'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 2 + i * 9, 20 - i * 3, .4, Math.PI - .4); ctx.stroke(); }
  // head (low, facing the player below)
  const headY = 44 + (charging ? Math.sin(t * 18) * 2 : 0);
  ctx.fillStyle = '#8a3030';
  ctx.beginPath(); ctx.ellipse(0, headY, 22, 18, 0, 0, 7); ctx.fill();
  // snout
  ctx.fillStyle = '#9c3c3c';
  ctx.beginPath(); ctx.ellipse(0, headY + 12, 14, 9, 0, 0, 7); ctx.fill();
  // nostril glow when charging
  if (charging) {
    const cp = 1 - Math.max(0, d.t) / 1.05;
    ctx.fillStyle = `rgba(255,${160 - cp * 80},60,${.3 + cp * .6})`;
    ctx.beginPath(); ctx.arc(0, headY + 16, 6 + cp * 16, 0, 7); ctx.fill();
  }
  // horns
  ctx.fillStyle = '#e8d8b8';
  ctx.beginPath();
  ctx.moveTo(-14, headY - 12); ctx.quadraticCurveTo(-26, headY - 30, -16, headY - 34); ctx.lineTo(-9, headY - 16);
  ctx.moveTo(14, headY - 12); ctx.quadraticCurveTo(26, headY - 30, 16, headY - 34); ctx.lineTo(9, headY - 16);
  ctx.closePath(); ctx.fill();
  // eyes
  ctx.fillStyle = charging ? '#ffe060' : '#ffc030';
  ctx.beginPath(); ctx.ellipse(-9, headY - 4, 4, 5, 0, 0, 7); ctx.ellipse(9, headY - 4, 4, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a1010';
  ctx.beginPath(); ctx.ellipse(-9, headY - 3, 1.6, 4, 0, 0, 7); ctx.ellipse(9, headY - 3, 1.6, 4, 0, 0, 7); ctx.fill();
  // hit flash
  if (d.flash > 0) {
    ctx.globalAlpha = d.flash * 3;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(0, 12, 44, 50, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ============================================================
//  GAME LOGIC
// ============================================================
function tryInteract() {
  const list = scene === 'home' ? homeInteractables : interactables;
  let best = null, bestD = Infinity;
  for (const it of list) {
    const p = iPos(it);
    const r = it.r || 64;
    const d = Math.hypot(player.x - p.x, player.y - p.y);
    if (d < r && d < bestD) { bestD = d; best = it; }
  }
  if (best) best.action();
}

function movePlayer(dt) {
  let dx = 0, dy = 0;
  if (keys.KeyW || keys.ArrowUp) dy -= 1;
  if (keys.KeyS || keys.ArrowDown) dy += 1;
  if (keys.KeyA || keys.ArrowLeft) dx -= 1;
  if (keys.KeyD || keys.ArrowRight) dx += 1;
  player.moving = (dx || dy) !== 0;
  if (!player.moving) return;
  if (dx) player.facing = dx;
  player.running = !!(keys.ShiftLeft || keys.ShiftRight) || scene === 'arena';
  const sp = (player.running ? player.runSpeed : player.speed) * dt;
  const len = Math.hypot(dx, dy);
  dx = dx / len * sp; dy = dy / len * sp;
  const tryMove = (nx, ny) => {
    if (scene === 'arena')
      return nx > 56 && nx < AW - 56 && ny > 150 && ny < AH - 44;
    const solid = scene === 'home' ? solidHome : solidAt;
    for (const [ox, oy] of [[-9, -4], [9, -4], [-9, 4], [9, 4]])
      if (solid(nx + ox, ny + oy)) return false;
    return true;
  };
  if (tryMove(player.x + dx, player.y)) player.x += dx;
  if (tryMove(player.x, player.y + dy)) player.y += dy;
  player.animT += dt * (player.running ? 11 : 8);
}

function currentRegion() {
  const tx = player.x / TILE, ty = player.y / TILE;
  for (const r of regions)
    if (tx >= r.x0 && tx <= r.x1 + 1 && ty >= r.y0 && ty <= r.y1 + 1) return r;
  return null;
}

// ambient particles (cyan sparkles in town, embers in arena)
const particles = [];
function spawnParticle() {
  particles.push({
    x: player.x + (Math.random() - .5) * 30,
    y: player.y - Math.random() * 50,
    vy: -12 - Math.random() * 16,
    life: 1, size: 1 + Math.random() * 2.2,
    col: '150,220,255',
  });
}

// ============================================================
//  RENDER
// ============================================================
let camX = 0, camY = 0, time = 0;

function render() {
  const vw = canvas.width, vh = canvas.height;
  const ww = scene === 'arena' ? AW : scene === 'home' ? HW : WORLD_W;
  const wh = scene === 'arena' ? AH : scene === 'home' ? HH : WORLD_H;
  // camera
  const tx = Math.max(0, Math.min(ww - vw, player.x - vw / 2));
  const ty = Math.max(0, Math.min(wh - vh, player.y - vh / 2));
  camX += (tx - camX) * 0.12; camY += (ty - camY) * 0.12;
  if (ww < vw) camX = (ww - vw) / 2;
  if (wh < vh) camY = (wh - vh) / 2;
  let sx = 0, sy = 0;
  if (scene === 'arena' && arena.shake > 0) {
    sx = (Math.random() - .5) * arena.shake * 24;
    sy = (Math.random() - .5) * arena.shake * 24;
  }

  ctx.fillStyle = scene === 'arena' ? '#160d18' : scene === 'home' ? '#241a26' : '#0b1020';
  ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  ctx.translate(-Math.round(camX + sx), -Math.round(camY + sy));

  if (scene === 'town') renderTown(vw, vh);
  else if (scene === 'home') renderHome();
  else renderArena();

  // ambient particles
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    ctx.fillStyle = `rgba(${p.col},${Math.max(0, Math.min(1, p.life)) * .55})`;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.restore();

  ctx.restore();

  if (scene === 'arena') renderArenaHUD(vw, vh);
}

function renderTown(vw, vh) {
  // ground
  ctx.drawImage(ground, 0, 0);

  // live water shimmer
  ctx.fillStyle = 'rgba(150,210,255,.16)';
  for (const [x, y] of waterTiles) {
    const px = x * TILE, py = y * TILE;
    if (px < camX - TILE || px > camX + vw || py < camY - TILE || py > camY + vh) continue;
    const w = Math.sin(time * 1.8 + x * 1.3 + y * 2.1);
    if (w > 0.2) ctx.fillRect(px + 4 + w * 8, py + 8 + Math.sin(time + x) * 6, 12, 2);
    if (w < -0.4) ctx.fillRect(px + 14, py + 20, 8, 2);
  }
  // depth-sorted drawables
  const drawables = [];
  for (const [x, y] of trees) drawables.push({ y: (y + 1) * TILE, draw: () => drawTree(x, y) });
  for (const [x, y] of lamps) drawables.push({ y: (y + 1) * TILE, draw: () => drawLamp(x, y) });
  drawables.push({ y: 21 * TILE, draw: drawWorktable });
  drawables.push({ y: 15.2 * TILE, draw: drawGate });
  drawables.push({ y: 19.4 * TILE, draw: drawFountain });
  for (const sp of spirits) drawables.push({ y: sp.y, draw: () => drawSpirit(ctx, sp.x, sp.y, sp.color, time * 2.2 + sp.bob, 1.1) });
  for (const a of animals) drawables.push({ y: a.y, draw: () => ANIMAL_DRAW[a.type](ctx, a.x, a.y, time * 1.6 + a.bob, 1.1) });
  for (const f of flowers) drawables.push({ y: f.y, draw: () => {
    const img = flowerImg(f.img);
    if (!img.complete || !img.naturalWidth) return;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(Math.sin(time * 1.1 + f.x * 0.01) * 0.07);
    ctx.drawImage(img, -16, -28, 32, 32);
    ctx.restore();
  }});
  drawables.push({ y: player.y, draw: drawPlayer });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  drawFireflies();

  // warm lamp glow (additive, gentle — no darkness overlay)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of lamps) {
    const lx = x * TILE + 16, ly = y * TILE + 6;
    const flick = .85 + Math.sin(time * 7 + x * 3.1) * .07 + hash2(x, y) * .08;
    const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, 85 * flick);
    grad.addColorStop(0, 'rgba(255,190,90,.22)');
    grad.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(lx - 90, ly - 90, 180, 180);
  }
  // Neha's gentle aura
  const pg = ctx.createRadialGradient(player.x, player.y - 28, 6, player.x, player.y - 28, 95);
  pg.addColorStop(0, 'rgba(150,215,255,.16)');
  pg.addColorStop(1, 'rgba(150,215,255,0)');
  ctx.fillStyle = pg;
  ctx.fillRect(player.x - 100, player.y - 128, 200, 200);
  ctx.restore();

  // interact prompt
  if (!uiLock) {
    for (const it of interactables) {
      const p = iPos(it);
      const d = Math.hypot(player.x - p.x, player.y - p.y);
      if (d < 64) {
        drawPrompt(p.x, p.y + (it.yOff || -44) + 8, 'E');
        break;
      } else if (d < 150 && !it.ent) {
        drawPrompt(p.x, p.y - 36, '!');
      }
    }
  }
}

function renderArena() {
  ctx.drawImage(arenaGround, 0, 0);
  // pulsing lava moat glow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pulse = .12 + Math.sin(time * 2.4) * .05;
  ctx.fillStyle = `rgba(255,120,40,${pulse})`;
  ctx.fillRect(0, 0, AW, TILE + 8); ctx.fillRect(0, AH - TILE - 8, AW, TILE + 8);
  ctx.fillRect(0, 0, TILE + 8, AH); ctx.fillRect(AW - TILE - 8, 0, TILE + 8, AH);
  ctx.restore();

  const d = arena.dragon;
  // fireballs (under dragon, over ground)
  for (const f of arena.fireballs) {
    const fg = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, f.r + 6);
    fg.addColorStop(0, 'rgba(255,240,170,.95)');
    fg.addColorStop(.5, 'rgba(255,140,50,.8)');
    fg.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r + 6, 0, 7); ctx.fill();
  }

  drawDragon(d);
  drawPlayer();

  // sword in hand
  drawSword();

  // slash arc
  if (arena.slashT > 0) {
    const pr = 1 - arena.slashT / .18;
    const dir = player.facing === 1 ? 0 : Math.PI;
    ctx.strokeStyle = `rgba(220,240,255,${.85 * (1 - pr * .6)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(player.x, player.y - 34, 46, dir - 1.25, dir - 1.25 + 2.5 * pr, false);
    ctx.stroke();
    ctx.strokeStyle = `rgba(150,200,255,${.4 * (1 - pr)})`;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(player.x, player.y - 34, 40, dir - 1.1, dir - 1.1 + 2.2 * pr, false);
    ctx.stroke();
  }
}

function drawSword() {
  const hover = Math.sin(time * 2.4) * 2.5;
  ctx.save();
  ctx.translate(player.x + player.facing * 15, player.y - 28 + hover);
  ctx.rotate(player.facing * .5);
  ctx.fillStyle = '#dfe8f8';
  ctx.fillRect(-2, -24, 4, 22);
  ctx.beginPath(); ctx.moveTo(-2, -24); ctx.lineTo(0, -29); ctx.lineTo(2, -24); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4c95d';
  ctx.fillRect(-6, -3, 12, 3);
  ctx.fillRect(-1.5, 0, 3, 7);
  ctx.restore();
}

function renderArenaHUD(vw, vh) {
  // hearts
  ctx.font = '26px monospace';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < arena.hearts ? '#ff5a6a' : 'rgba(90,70,90,.8)';
    ctx.fillText('♥', 18 + i * 30, 152);
  }
  if (arena.shieldUp) { ctx.fillText('🛡️', 18 + 3 * 30, 152); }
  // boss bar
  const d = arena.dragon;
  const bw = Math.min(380, vw - 100), bx = (vw - bw) / 2, by = 64;
  ctx.fillStyle = 'rgba(10,8,16,.75)';
  ctx.fillRect(bx - 4, by - 4, bw + 8, 26);
  ctx.strokeStyle = '#3b4a78'; ctx.lineWidth = 2;
  ctx.strokeRect(bx - 4, by - 4, bw + 8, 26);
  const hpw = Math.max(0, d.hp / d.maxHp) * bw;
  const bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  bg.addColorStop(0, '#e2702c'); bg.addColorStop(1, '#c23a3a');
  ctx.fillStyle = bg;
  ctx.fillRect(bx, by, hpw, 18);
  ctx.fillStyle = '#ffd9b0';
  ctx.font = '10px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PYRA THE EMBERWING', vw / 2, by + 30);
  // hint
  if (arena.t < 7) {
    ctx.fillStyle = `rgba(223,230,255,${Math.min(1, 7 - arena.t)})`;
    ctx.font = '11px "Press Start 2P", monospace';
    ctx.fillText('DODGE THE FIRE — GET CLOSE — SPACE TO SLASH', vw / 2, vh - 46);
  }
  // hurt flash
  if (arena.hurtT > 0) {
    ctx.fillStyle = `rgba(255,40,40,${arena.hurtT * .8})`;
    ctx.fillRect(0, 0, vw, vh);
  }
}

function drawPrompt(x, y, ch) {
  const bob = Math.sin(time * 4) * 3;
  ctx.fillStyle = 'rgba(13,18,38,.9)';
  ctx.strokeStyle = '#f4c95d';
  ctx.lineWidth = 2;
  const w = 22, h = 22;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h + bob, w, h, 5);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f4c95d';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(ch, x, y - h / 2 + 1 + bob);
}

function drawTree(x, y) {
  const px = x * TILE + 16, py = (y + 1) * TILE;
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(px, py - 4, 16, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a3628';
  ctx.fillRect(px - 4, py - 26, 8, 24);
  const sway = Math.sin(time * 1.2 + x) * 1.5;
  ctx.fillStyle = '#2a5a48';
  ctx.beginPath(); ctx.arc(px + sway, py - 44, 22, 0, 7); ctx.fill();
  ctx.fillStyle = '#377059';
  ctx.beginPath(); ctx.arc(px - 8 + sway, py - 38, 14, 0, 7); ctx.arc(px + 9 + sway, py - 36, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#479070';
  ctx.beginPath(); ctx.arc(px - 4 + sway, py - 50, 9, 0, 7); ctx.fill();
}

function drawLamp(x, y) {
  const px = x * TILE + 16, py = (y + 1) * TILE;
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(px, py - 2, 8, 3, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#262e40';
  ctx.fillRect(px - 2, py - 38, 4, 36);
  ctx.fillRect(px - 6, py - 4, 12, 4);
  ctx.fillStyle = '#181d2a';
  ctx.fillRect(px - 6, py - 46, 12, 10);
  const flick = .8 + Math.sin(time * 7 + x * 3.1) * .2;
  ctx.fillStyle = `rgba(255,205,110,${flick})`;
  ctx.fillRect(px - 4, py - 44, 8, 6);
  ctx.fillStyle = '#181d2a';
  ctx.fillRect(px - 7, py - 48, 14, 3);
}

function drawWorktable() {
  const px = 4 * TILE, py = 20 * TILE; // two tiles wide
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(px + 32, py + 32, 34, 7, 0, 0, 7); ctx.fill();
  // legs
  ctx.fillStyle = '#4a3628';
  ctx.fillRect(px + 4, py + 10, 6, 22); ctx.fillRect(px + 54, py + 10, 6, 22);
  // top
  ctx.fillStyle = '#7d6450';
  ctx.fillRect(px - 2, py - 2, 68, 16);
  ctx.fillStyle = '#8d7460';
  ctx.fillRect(px - 2, py - 2, 68, 5);
  // tools: hammer
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(px + 8, py - 8, 3, 10);
  ctx.fillStyle = '#9aa6c0';
  ctx.fillRect(px + 4, py - 12, 11, 6);
  // glowing flask
  const gl = .6 + Math.sin(time * 3) * .25;
  ctx.fillStyle = `rgba(120,230,190,${gl})`;
  ctx.beginPath(); ctx.arc(px + 38, py - 4, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#cfd8ec';
  ctx.fillRect(px + 36, py - 14, 4, 6);
  // scroll
  ctx.fillStyle = '#e8dcc0';
  ctx.fillRect(px + 50, py - 6, 12, 5);
  // sparkles above
  ctx.fillStyle = `rgba(180,255,230,${gl * .8})`;
  ctx.fillRect(px + 30 + Math.sin(time * 2) * 8, py - 22 - Math.sin(time * 1.4) * 5, 3, 3);
}

function drawGate() {
  const px = 48 * TILE, py = 11 * TILE; // spans (48,11)-(49,14)
  const open = dragonDefeated;
  const hasSword = inventory.has('sword');
  // arch frame
  ctx.fillStyle = '#3a4260';
  ctx.fillRect(px - 6, py - 10, 14, 4.2 * TILE + 10);
  ctx.fillRect(px + 28, py - 10, 14, 4.2 * TILE + 10);
  ctx.fillStyle = '#465078';
  ctx.fillRect(px - 10, py - 22, 56, 16);
  // pillar caps
  ctx.fillStyle = '#5a6691';
  ctx.fillRect(px - 8, py - 8, 18, 5); ctx.fillRect(px + 26, py - 8, 18, 5);
  // portal interior
  const glow = .5 + Math.sin(time * 2.2) * .2;
  const col = open ? `rgba(110,220,230,${glow})` : hasSword ? `rgba(255,210,110,${glow})` : `rgba(255,110,70,${glow})`;
  ctx.fillStyle = '#141022';
  ctx.fillRect(px + 8, py - 6, 20, 4 * TILE + 4);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pg = ctx.createRadialGradient(px + 18, py + 60, 4, px + 18, py + 60, 70);
  pg.addColorStop(0, col);
  pg.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = pg;
  ctx.fillRect(px - 50, py - 10, 140, 150);
  ctx.restore();
  // dragon emblem
  ctx.fillStyle = col;
  ctx.font = '22px monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🐉', px + 18, py + 56);
}

function drawPlayer() {
  // blink while invulnerable in the arena
  if (scene === 'arena' && player.invuln > 0 && Math.floor(time * 12) % 2 === 0) return;
  const h = 62;                          // draw height ~2 tiles
  const w = sheetReady ? h * (FW / FH) : 30;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.32)';
  ctx.beginPath(); ctx.ellipse(player.x, player.y, 12, 4.5, 0, 0, 7); ctx.fill();
  if (!sheetReady) return;
  const row = player.moving ? (player.running ? ROW_RUN : ROW_WALK) : ROW_IDLE;
  const frame = player.moving ? Math.floor(player.animT) % 5 : 1;
  const hover = Math.sin(time * 2.4) * 2.5;  // spirit float
  ctx.save();
  ctx.translate(player.x, player.y - h + hover);
  if (player.facing === -1) ctx.scale(-1, 1);
  ctx.globalAlpha = 0.97;
  ctx.drawImage(sheet, frame * FW, row * FH, FW, FH, -w / 2, 0, w, h);
  ctx.restore();
  ctx.globalAlpha = 1;
}

// ============================================================
//  MAIN LOOP
// ============================================================
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  time += dt;

  if (!uiLock) movePlayer(dt);

  if (scene === 'town') {
    updateAnimals(dt);
    // step onto the home door -> enter the house
    if (Math.floor(player.x / TILE) === 21 && Math.floor(player.y / TILE) === 6) enterHome();
    // region toast
    const r = currentRegion();
    if (r && r !== lastRegion) { lastRegion = r; toast(r.name); }
    else if (!r) lastRegion = null;
    if (Math.random() < 0.35) spawnParticle();
  } else if (scene === 'home') {
    // walk out through the bottom doorway
    if (player.y > 11.05 * TILE) exitHome();
  } else if (!uiLock) {
    updateArena(dt);
  }

  if (mapOpen) drawMapOverlay();

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.y += p.vy * dt; p.life -= dt * 0.8;
    if (p.life <= 0) particles.splice(i, 1);
  }

  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ============================================================
//  STORY MODE & QUESTS
// ============================================================
const story = { enabled: false, step: 0, spiritsMet: new Set(), minigameWon: false, letterRead: false };
const QUESTS = [
  'Meet the town spirits (0/3)',
  "Find Neha's home up north and read her letter",
  'Win any minigame (tavern, library or forge)',
  'Craft the Spirit Sword at the workbench',
  'Defeat Pyra beyond the Dragon Gate',
  'Lumen Hollow is at peace — explore freely! ✦',
];
function updateQuest() {
  const q = $('quest');
  if (!story.enabled) { q.classList.add('hidden'); return; }
  q.classList.remove('hidden');
  let txt = QUESTS[story.step];
  if (story.step === 0) txt = `Meet the town spirits (${story.spiritsMet.size}/3)`;
  $('quest-text').textContent = txt;
}
function storyEvent() {
  if (!story.enabled) return;
  let advanced = false;
  for (;;) {
    const s = story.step;
    if (s === 0 && story.spiritsMet.size >= 3) story.step = 1;
    else if (s === 1 && story.letterRead) story.step = 2;
    else if (s === 2 && story.minigameWon) story.step = 3;
    else if (s === 3 && inventory.has('sword')) story.step = 4;
    else if (s === 4 && dragonDefeated) story.step = 5;
    else break;
    advanced = true;
  }
  if (advanced) setTimeout(() => toast('★ Quest updated!', 1800), 500);
  updateQuest();
}

// ============================================================
//  TOWN MAP OVERLAY (M)
// ============================================================
let mapOpen = false;
const MAP_MARKS = [
  // buildings & landmarks
  ['🏡', 21, 4.5, 'Home'],    ['🍺', 12, 6.5, 'Tavern'],  ['📜', 30, 5.5, 'Library'],
  ['⛲', 22.7, 18.2, 'Fountain'], ['🛠', 4.7, 20.2, 'Forge'], ['💀', 33, 31, 'Crypt'],
  ['🌙', 22, 31, 'Garden'],   ['🌊', 40.5, 19.5, 'Docks'], ['🐉', 47.3, 12.7, 'Dragon Gate'],
  ['🔥', 11, 30.5, 'Campfire'],
  // spirits
  ['🟠', 26.5, 19.5, 'Ember'], ['🔵', 40.8, 17.5, 'Mira'], ['🟢', 32.5, 10.5, 'Pip'],
  // spirit animals
  ['🦊', 23, 31.5, 'Kit'],    ['🦌', 5.5, 6.5, 'Willow'], ['🦉', 36.5, 9.5, 'Sage'],
  ['🐰', 19.5, 20.5, 'Mochi'],
];
function openMapOverlay() { mapOpen = true; uiLock = true; $('map-overlay').classList.remove('hidden'); }
function closeMapOverlay() { mapOpen = false; uiLock = dialog.active || modalOpen; $('map-overlay').classList.add('hidden'); }
function drawMapOverlay() {
  const mc = $('map-canvas'), m = mc.getContext('2d');
  m.drawImage(ground, 0, 0, WORLD_W, WORLD_H, 0, 0, mc.width, mc.height);
  m.fillStyle = 'rgba(10,14,30,.22)';
  m.fillRect(0, 0, mc.width, mc.height);
  const sx = mc.width / WORLD_W, sy = mc.height / WORLD_H;
  for (const [em, x, y, label] of MAP_MARKS) {
    const px = x * TILE * sx, py = y * TILE * sy;
    // bubble background
    m.fillStyle = 'rgba(10,14,30,.72)';
    m.beginPath(); m.arc(px, py, 11, 0, 7); m.fill();
    // emoji icon
    m.font = '13px serif'; m.textAlign = 'center'; m.textBaseline = 'middle';
    m.fillText(em, px, py + 1);
    // label below
    if (label) {
      m.font = 'bold 6px "Press Start 2P", monospace';
      m.fillStyle = 'rgba(10,14,30,.7)';
      const tw = m.measureText(label).width;
      m.fillRect(px - tw / 2 - 2, py + 13, tw + 4, 9);
      m.fillStyle = '#dfe6ff';
      m.fillText(label, px, py + 18);
    }
  }
  // player position (pulsing)
  const ppx = player.x * sx, ppy = player.y * sy;
  m.strokeStyle = 'rgba(140,220,255,.85)'; m.lineWidth = 2;
  m.beginPath(); m.arc(ppx, ppy, 7 + Math.sin(time * 5) * 2.5, 0, 7); m.stroke();
  m.fillStyle = '#9fe0ff';
  m.beginPath(); m.arc(ppx, ppy, 4, 0, 7); m.fill();
}

// ============================================================
//  TOWN POLISH — fireflies & fountain centerpiece
// ============================================================
const fireflies = Array.from({ length: 16 }, (_, i) => ({
  x: 100 + hash2(i, 1) * (WORLD_W - 200),
  y: 80 + hash2(1, i) * (WORLD_H - 160),
  p: hash2(i, i + 3) * 7,
}));
function drawFireflies() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of fireflies) {
    const fx = f.x + Math.sin(time * .4 + f.p) * 30 + Math.sin(time * .9 + f.p * 2) * 12;
    const fy = f.y + Math.cos(time * .3 + f.p) * 22;
    const a = .25 + Math.sin(time * 2.2 + f.p * 3) * .25;
    if (a <= .05) continue;
    ctx.fillStyle = `rgba(255,240,150,${a})`;
    ctx.beginPath(); ctx.arc(fx, fy, 2, 0, 7); ctx.fill();
    ctx.fillStyle = `rgba(255,240,150,${a * .25})`;
    ctx.beginPath(); ctx.arc(fx, fy, 6, 0, 7); ctx.fill();
  }
  ctx.restore();
}
function drawFountain() {
  const cx = 23 * TILE, cy = 18.5 * TILE;
  ctx.fillStyle = '#475274';
  ctx.beginPath(); ctx.ellipse(cx, cy + 2, 16, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5e6a92';
  ctx.fillRect(cx - 5, cy - 26, 10, 28);
  ctx.beginPath(); ctx.ellipse(cx, cy - 26, 13, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#707ca8';
  ctx.beginPath(); ctx.ellipse(cx, cy - 28, 13, 5, 0, 0, 7); ctx.fill();
  // water arcs
  ctx.strokeStyle = 'rgba(170,220,255,.7)';
  ctx.lineWidth = 2.5;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30);
    ctx.quadraticCurveTo(cx + side * 16, cy - 38 - Math.sin(time * 3) * 3, cx + side * 22, cy - 6);
    ctx.stroke();
  }
  // droplets + ripple rings
  ctx.fillStyle = 'rgba(190,230,255,.8)';
  for (let i = 0; i < 5; i++) {
    const a = time * 2.4 + i * 1.26;
    ctx.fillRect(cx - 10 + Math.sin(a) * 16, cy - 18 - Math.abs(Math.cos(a * 1.2)) * 16, 3, 3);
  }
  const rp = (time * .7) % 1;
  ctx.strokeStyle = `rgba(190,230,255,${.5 * (1 - rp)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(cx, cy - 2, 8 + rp * 16, (8 + rp * 16) * .4, 0, 0, 7); ctx.stroke();
}

// ============================================================
//  NEHA'S HOME — interior scene
// ============================================================
const homeGround = document.createElement('canvas');
homeGround.width = HW; homeGround.height = HH;
{
  const h = homeGround.getContext('2d');
  // wooden floor
  for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) {
    const px = x * TILE, py = y * TILE, r = hash2(x + 7, y + 7);
    h.fillStyle = y % 2 ? '#8a684a' : '#7d5e42';
    h.fillRect(px, py, TILE, TILE);
    h.fillStyle = 'rgba(40,24,12,.35)';
    h.fillRect(px, py + (y % 2 ? 15 : 0), TILE, 2);
    if (r > .75) { h.fillStyle = 'rgba(60,40,20,.25)'; h.fillRect(px + 6 + r * 10, py + 8, 8, 2); }
  }
  // walls
  h.fillStyle = '#6a5468';
  h.fillRect(0, 0, HW, 2 * TILE);
  h.fillRect(0, 0, TILE, HH); h.fillRect(15 * TILE, 0, TILE, HH);
  h.fillRect(TILE, 11 * TILE, 6 * TILE, TILE); h.fillRect(9 * TILE, 11 * TILE, 7 * TILE, TILE);
  // wallpaper dots + baseboard
  h.fillStyle = 'rgba(255,220,235,.22)';
  for (let x = 1; x < 15; x++) { h.fillRect(x * TILE + 8, 12, 3, 3); h.fillRect(x * TILE + 24, 34, 3, 3); }
  h.fillStyle = '#4a3a4c';
  h.fillRect(0, 2 * TILE - 6, HW, 6);
  // window with moon (above the bed)
  h.fillStyle = '#2a3052'; h.fillRect(3 * TILE + 4, 8, 56, 44);
  h.fillStyle = '#101630'; h.fillRect(3 * TILE + 8, 12, 48, 36);
  h.fillStyle = '#f4eed8'; h.beginPath(); h.arc(3 * TILE + 42, 26, 8, 0, 7); h.fill();
  h.fillStyle = '#101630'; h.beginPath(); h.arc(3 * TILE + 38, 23, 7, 0, 7); h.fill();
  h.fillStyle = '#fff'; h.fillRect(3 * TILE + 16, 38, 2, 2); h.fillRect(3 * TILE + 48, 42, 2, 2);
  h.fillStyle = '#2a3052'; h.fillRect(3 * TILE + 30, 12, 3, 36);
  // photo frames on the wall (x10..14)
  const frames = [[10.3, .3, '#f0d078'], [11.6, .15, '#8fe0ef'], [12.8, .4, '#e08aaa'], [11.2, 1.05, '#c8a2ec'], [12.6, 1.15, '#9fe87f'], [13.8, .65, '#f0a868']];
  for (const [fx, fy, col] of frames) {
    h.save();
    h.translate(fx * TILE + 12, fy * TILE + 12);
    h.rotate((hash2(fx * 10, fy * 10) - .5) * .25);
    h.fillStyle = '#e8dcc8'; h.fillRect(-11, -9, 22, 18);
    h.fillStyle = col; h.fillRect(-8, -6, 16, 12);
    h.fillStyle = 'rgba(255,255,255,.5)'; h.fillRect(-8, -6, 16, 4);
    h.restore();
  }
  // rug
  h.fillStyle = '#b85a6e';
  h.beginPath(); h.roundRect(5 * TILE, 5 * TILE, 6 * TILE, 3 * TILE, 18); h.fill();
  h.strokeStyle = '#8a4254'; h.lineWidth = 3;
  h.beginPath(); h.roundRect(5 * TILE + 8, 5 * TILE + 8, 6 * TILE - 16, 3 * TILE - 16, 12); h.stroke();
  // bed (tiles 1..3 x 2..4)
  h.fillStyle = '#5a4230'; h.fillRect(TILE - 4, 2 * TILE - 4, 3 * TILE + 8, 3 * TILE + 4);
  h.fillStyle = '#7ec3d8'; h.fillRect(TILE, 2 * TILE + 16, 3 * TILE, 2 * TILE + 12);
  h.fillStyle = '#9fd8e8'; h.fillRect(TILE, 2 * TILE + 16, 3 * TILE, 12);
  h.fillStyle = '#fff'; h.fillRect(TILE + 26, 2 * TILE, 44, 15);
  // desk (tiles 6..9 x 2) with the letter
  h.fillStyle = '#6e5440'; h.fillRect(6 * TILE, 2 * TILE - 8, 4 * TILE, 34);
  h.fillStyle = '#7d6450'; h.fillRect(6 * TILE, 2 * TILE - 8, 4 * TILE, 6);
  h.fillStyle = '#fdf6e8'; h.save();
  h.translate(7.5 * TILE, 2 * TILE + 6); h.rotate(-.08);
  h.fillRect(-14, -9, 28, 18);
  h.fillStyle = '#d86a8a';
  h.font = '12px serif'; h.textAlign = 'center'; h.textBaseline = 'middle';
  h.fillText('♥', 0, 1);
  h.restore();
  // candle on desk
  h.fillStyle = '#e8e0d0'; h.fillRect(9 * TILE + 2, 2 * TILE - 2, 5, 12);
  // bookshelf (tiles 11..14 x 2)
  h.fillStyle = '#5a4230'; h.fillRect(11 * TILE, 2 * TILE - 12, 4 * TILE, 40);
  const bookCols = ['#c25b5b', '#5b8ac2', '#c2a85b', '#7bc25b', '#a25bc2', '#5bc2b0'];
  for (let i = 0; i < 12; i++) {
    h.fillStyle = bookCols[i % 6];
    h.fillRect(11 * TILE + 6 + i * 10, 2 * TILE - 8 + (i % 2) * 18, 7, 15);
  }
  // flower planter (tiles 1..5 x 8..9) — large visible garden bed
  h.fillStyle = '#7a5c42'; h.fillRect(TILE - 6, 8 * TILE - 6, 5 * TILE + 12, 2 * TILE + 12);
  h.fillStyle = '#a8826a'; h.fillRect(TILE - 6, 8 * TILE - 6, 5 * TILE + 12, 8); // bright rim
  h.strokeStyle = '#c09070'; h.lineWidth = 3;
  h.strokeRect(TILE - 6, 8 * TILE - 6, 5 * TILE + 12, 2 * TILE + 12);
  h.fillStyle = '#2e1e12'; h.fillRect(TILE + 4, 8 * TILE + 6, 5 * TILE - 8, 2 * TILE - 6); // dark soil
  h.fillStyle = '#3e2e1a';
  for (let i = 0; i < 18; i++) h.fillRect(TILE + 8 + hash2(i, 4) * 140, 8 * TILE + 10 + hash2(4, i) * 48, 6, 3);
  // small decorative stems so it looks like a flower bed
  const stemCols = ['#e08aaa','#f0d078','#8fe0ef','#c8a2ec','#9fe87f'];
  for (let i = 0; i < 7; i++) {
    const sx = TILE + 14 + i * 22, sy = 8 * TILE + 8;
    h.fillStyle = '#4a7a30'; h.fillRect(sx, sy + 12, 3, 30);
    h.fillStyle = stemCols[i % 5];
    h.beginPath(); h.arc(sx + 1, sy + 10, 6, 0, 7); h.fill();
    h.fillStyle = 'rgba(255,255,255,.4)'; h.beginPath(); h.arc(sx - 1, sy + 8, 2, 0, 7); h.fill();
  }
  // door mat at the exit gap (tiles 7..8 x 11)
  h.fillStyle = '#c9885e'; h.fillRect(7 * TILE + 2, 11 * TILE, 2 * TILE - 4, 22);
  h.fillStyle = '#a96e48'; h.fillRect(7 * TILE + 2, 11 * TILE + 4, 2 * TILE - 4, 3);
  h.fillStyle = '#7a4e34';
  h.font = '11px serif'; h.textAlign = 'center';
  h.fillText('♡', 8 * TILE, 11 * TILE + 15);
}

function solidHome(px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 1 || tx > 14) return true;
  if (ty < 3) return true;                                      // wall + desk/shelf row
  if (ty > 10 && !(tx >= 7 && tx <= 8)) return true;            // bottom wall except doorway
  if (tx >= 1 && tx <= 3 && ty >= 3 && ty <= 4) return true;    // bed
  if (tx >= 1 && tx <= 5 && ty >= 8 && ty <= 9) return true;    // planter
  return false;
}

function enterHome() {
  scene = 'home';
  player.x = 8 * TILE; player.y = 10 * TILE;
  toast("🏡 Neha's Home");
  if (story.enabled && story.step === 1 && !story.letterRead)
    setTimeout(() => {
      if (scene === 'home' && !dialog.active)
        say([{ who: 'neha', text: "This is my home! That letter on the desk... it's for you, actually. Go on, read it!" }]);
    }, 700);
}
function exitHome() {
  scene = 'town';
  player.x = 21.5 * TILE; player.y = 7.6 * TILE;
}

// ---- the house cat ----
function drawCat(c, x, y, t, s = 1) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const br = 1 + Math.sin(t * 1.5) * .03;
  c.fillStyle = 'rgba(0,0,0,.2)';
  c.beginPath(); c.ellipse(0, 2, 14, 4, 0, 0, 7); c.fill();
  c.fillStyle = '#8a7464';
  c.beginPath(); c.ellipse(0, -7, 13 * br, 9 * br, 0, 0, 7); c.fill();
  c.strokeStyle = '#7a6454'; c.lineWidth = 4; c.lineCap = 'round';
  c.beginPath(); c.arc(0, -4, 11, .3, Math.PI - .4); c.stroke();
  c.fillStyle = '#94806e';
  c.beginPath(); c.arc(8, -10, 6.5, 0, 7); c.fill();
  c.beginPath();
  c.moveTo(4, -14); c.lineTo(5, -19); c.lineTo(8, -15);
  c.moveTo(9, -15); c.lineTo(12, -19); c.lineTo(13, -14);
  c.closePath(); c.fill();
  c.strokeStyle = '#3a2e26'; c.lineWidth = 1.4;
  c.beginPath(); c.arc(6, -10, 1.8, .2, Math.PI - .2); c.stroke();
  c.beginPath(); c.arc(11, -10, 1.8, .2, Math.PI - .2); c.stroke();
  c.strokeStyle = '#6e5a4a'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(-6, -14); c.lineTo(-4, -10); c.moveTo(-1, -15); c.lineTo(1, -11); c.stroke();
  c.restore();
}
const mitten = { name: 'Mitten 🐾', portrait: null };
mitten.portrait = makePortrait(p => drawCat(p, 42, 62, 0, 2.6));
let catLine = 0;
function catAction() {
  const lines = [
    "Mitten stretches alllll the way out, yawns enormously, and curls back up.",
    "Prrrrrrrr. Mitten approves of you.",
    "Mitten blinks at you slowly. In cat, that means \"I love you.\" Probably.",
  ];
  say([{ who: mitten, text: lines[catLine++ % lines.length] }]);
}

// ---- the letter ----
function openLetter() {
  story.letterRead = true; storyEvent();
  openModal('💌 A LETTER FOR YOU 💌', `
    <div class="letter">
      <p>Dear friend,</p>
      <p>If you're reading this, you found my little home — welcome!
      Make yourself comfy. Mitten has claimed the rug, but the rest is all yours.</p>
      <p>I built this town with a whole lot of love. Every lantern, every flower,
      every silly minigame — it's all here so you'd smile while exploring it.</p>
      <p>Play with Kit in the garden. Beat Boro at his own game. And before you go,
      draw a flower for my flower bed — that way a little piece of you stays in
      Lumen Hollow forever.</p>
      <p class="letter-sign">with love,<br>— Neha ♡</p>
    </div>`);
}

// ---- the photo wall ----
const PHOTO_SRCS = []; // ← drop real photo paths here later, e.g. 'assets/photos/01.jpg'
const PHOTO_CAPS = ['♡', 'sunny days', '★', 'hehe', 'us', 'forever', '✿', '!!'];
let dummyPhotos = null;
function makeDummyPhoto(i) {
  const c = document.createElement('canvas'); c.width = 150; c.height = 118;
  const p = c.getContext('2d');
  const pals = [['#ffd9e8', '#ffb3c8'], ['#d2ecff', '#a8d4f0'], ['#fff3c4', '#ffd98a'], ['#e2d4ff', '#c4aef0'], ['#d4f5dc', '#a8e0b8'], ['#ffe2cc', '#ffc4a0']];
  const [c1, c2] = pals[i % pals.length];
  const grad = p.createLinearGradient(0, 0, 0, 118);
  grad.addColorStop(0, c1); grad.addColorStop(1, c2);
  p.fillStyle = grad; p.fillRect(0, 0, 150, 118);
  p.fillStyle = 'rgba(255,255,255,.85)';
  if (i % 4 === 0) {        // sun & hills
    p.beginPath(); p.arc(110, 34, 16, 0, 7); p.fill();
    p.fillStyle = 'rgba(120,160,120,.7)';
    p.beginPath(); p.ellipse(40, 118, 70, 38, 0, Math.PI, 0); p.fill();
    p.fillStyle = 'rgba(90,140,100,.7)';
    p.beginPath(); p.ellipse(120, 118, 70, 30, 0, Math.PI, 0); p.fill();
  } else if (i % 4 === 1) { // heart
    p.font = '46px serif'; p.textAlign = 'center'; p.textBaseline = 'middle';
    p.fillText('♥', 75, 60);
  } else if (i % 4 === 2) { // stars
    p.font = '20px serif'; p.textAlign = 'center'; p.textBaseline = 'middle';
    for (let k = 0; k < 6; k++) p.fillText('✦', 20 + hash2(i, k) * 110, 25 + hash2(k, i) * 80);
  } else {                  // flower doodle
    p.strokeStyle = 'rgba(255,255,255,.9)'; p.lineWidth = 5; p.lineCap = 'round';
    p.beginPath(); p.moveTo(75, 100); p.quadraticCurveTo(72, 75, 75, 58); p.stroke();
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2;
      p.beginPath(); p.ellipse(75 + Math.cos(a) * 12, 52 + Math.sin(a) * 12, 8, 8, 0, 0, 7); p.fill();
    }
    p.fillStyle = '#ffd98a'; p.beginPath(); p.arc(75, 52, 7, 0, 7); p.fill();
  }
  return c.toDataURL();
}
function getPhotos() {
  if (PHOTO_SRCS.length) return PHOTO_SRCS;
  if (!dummyPhotos) dummyPhotos = Array.from({ length: 8 }, (_, i) => makeDummyPhoto(i));
  return dummyPhotos;
}
function openPhotos() {
  openModal('📸 OUR MEMORIES 📸', `
    <div class="photo-grid">${getPhotos().map((s, i) =>
      `<div class="polaroid r${i % 5}"><img src="${s}" alt=""><div class="cap">${PHOTO_CAPS[i % PHOTO_CAPS.length]}</div></div>`).join('')}
    </div>
    <div class="mg-status">little moments, pinned with love ♡</div>`);
}

// ---- the flower bed (draw & plant your own) ----
let flowers = [];
try { flowers = JSON.parse(localStorage.getItem('lumen_flowers') || '[]'); } catch (e) { flowers = []; }
function saveFlowers() {
  try { localStorage.setItem('lumen_flowers', JSON.stringify(flowers)); } catch (e) { /* storage full / blocked */ }
}
const flowerImgs = new Map();
function flowerImg(src) {
  if (!flowerImgs.has(src)) {
    const img = new Image();
    img.src = src;
    flowerImgs.set(src, img);
  }
  return flowerImgs.get(src);
}
// Garden flower bed world bounds: inside the moonlit garden (tiles 18..26 x 29..33)
const GARDEN_X0 = 18 * TILE + 8, GARDEN_X1 = 26 * TILE - 8;
const GARDEN_Y0 = 29 * TILE + 10, GARDEN_Y1 = 33 * TILE - 4;

function openFlowerPad() {
  openModal('🌸 KIT\'S FLOWER GARDEN 🌸', `
    <div class="draw-wrap">
      <div style="color:#9fb4ef;font-size:9px;margin-bottom:4px;text-align:center;line-height:1.6">Draw a flower to plant in the Moonlit Garden! 🦊</div>
      <canvas id="draw-pad" width="220" height="220"></canvas>
      <div class="draw-tools">
        ${['#e25b8a', '#f0d078', '#8fe0ef', '#c8a2ec', '#7ec97f', '#5a8a3c', '#7a5230'].map((c, i) =>
          `<button class="swatch${i === 0 ? ' on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}
        <button id="draw-clear">✕</button>
      </div>
      <button id="plant-btn">🌱 PLANT IN GARDEN</button>
      <div class="mg-status" id="draw-stat">Draw a flower, then plant it! 🌼</div>
    </div>`);
  const pad = $('draw-pad'), px = pad.getContext('2d');
  let col = '#e25b8a', down = false, last = null, drawn = false;
  px.lineCap = 'round'; px.lineJoin = 'round';
  const pos = e => {
    const r = pad.getBoundingClientRect();
    return { x: (e.clientX - r.left) * 220 / r.width, y: (e.clientY - r.top) * 220 / r.height };
  };
  pad.addEventListener('mousedown', e => {
    down = true; drawn = true; last = pos(e);
    px.fillStyle = col;
    px.beginPath(); px.arc(last.x, last.y, 4, 0, 7); px.fill();
  });
  pad.addEventListener('mousemove', e => {
    if (!down) return;
    const p2 = pos(e);
    px.strokeStyle = col; px.lineWidth = 8;
    px.beginPath(); px.moveTo(last.x, last.y); px.lineTo(p2.x, p2.y); px.stroke();
    last = p2;
  });
  window.addEventListener('mouseup', () => { down = false; });
  document.querySelectorAll('.swatch').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.swatch').forEach(o => o.classList.remove('on'));
    b.classList.add('on');
    col = b.dataset.c;
  }));
  $('draw-clear').addEventListener('click', () => { px.clearRect(0, 0, 220, 220); drawn = false; });
  $('plant-btn').addEventListener('click', () => {
    if (!drawn) { $('draw-stat').textContent = 'Draw something first! 🌼'; return; }
    flowers.push({
      img: pad.toDataURL(),
      x: GARDEN_X0 + Math.random() * (GARDEN_X1 - GARDEN_X0),
      y: GARDEN_Y0 + Math.random() * (GARDEN_Y1 - GARDEN_Y0),
    });
    saveFlowers();
    closeModal();
    toast('🌸 A new flower blooms in the garden!');
  });
}

const homeInteractables = [
  { x: 7.6 * TILE, y: 3.6 * TILE, label: 'Letter', action: openLetter, r: 64 },
  { x: 12.5 * TILE, y: 3.4 * TILE, label: 'Photo Wall', action: openPhotos, r: 64 },
  { x: 10.5 * TILE, y: 6.9 * TILE, label: 'Mitten', action: catAction, r: 64 },
];

function renderHome() {
  ctx.drawImage(homeGround, 0, 0);
  // candle flame + warm glow
  const cf = .5 + Math.sin(time * 9) * .15 + Math.sin(time * 23) * .08;
  ctx.fillStyle = `rgba(255,200,90,${.6 + cf * .3})`;
  ctx.fillRect(9 * TILE + 2, 2 * TILE - 8, 5, 7);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cg = ctx.createRadialGradient(9 * TILE + 4, 2 * TILE - 4, 2, 9 * TILE + 4, 2 * TILE - 4, 50 + cf * 30);
  cg.addColorStop(0, 'rgba(255,190,100,.30)');
  cg.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = cg;
  ctx.fillRect(9 * TILE - 90, 2 * TILE - 100, 200, 200);
  const rg = ctx.createRadialGradient(HW / 2, HH / 2, 30, HW / 2, HH / 2, 330);
  rg.addColorStop(0, 'rgba(255,200,140,.10)');
  rg.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, HW, HH);
  ctx.restore();
  drawCat(ctx, 10.5 * TILE, 6.9 * TILE, time, 1.2);
  drawPlayer();
  if (!uiLock) {
    for (const it of homeInteractables) {
      const d = Math.hypot(player.x - it.x, player.y - it.y);
      if (d < (it.r || 64)) { drawPrompt(it.x, it.y - 34, 'E'); break; }
    }
  }
}

// ============================================================
//  TITLE SCREEN & INTRO
// ============================================================
function startGame(storyMode) {
  story.enabled = storyMode;
  $('title').classList.add('hidden');
  uiLock = false;
  updateQuest();
  const intro = [
    { who: 'neha', text: "Oh! A visitor! Welcome to Lumen Hollow — the liveliest little town this side of the mountains!" },
    { who: 'neha', text: "I'm Neha, the town's guardian spirit. I keep the lanterns lit and the flowers blooming. ✨" },
    { who: 'neha', text: "You can move me around with WASD (hold Shift to run!). Press E to interact, and M to check the town map." },
  ];
  intro.push(storyMode
    ? { who: 'neha', text: "Our quest is in the top-right corner — first stop: let's go meet my spirit friends! They're around the square and the docks." }
    : { who: 'neha', text: "There are spirit friends, minigames, my cozy home up north... and a DRAGON past the east gate! Let's explore the world together!" });
  setTimeout(() => say(intro, () => { toast('✦ Town Square ✦'); updateQuest(); }), 350);
}
$('btn-story').addEventListener('click', () => startGame(true));
$('btn-free').addEventListener('click', () => startGame(false));
