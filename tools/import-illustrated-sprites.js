#!/usr/bin/env node
// Turns the "Illustrated Game Sprites" bundle (a folder with sprites.csv and one folder of
// PNGs per category) into the pack illustrated-sprites/.
//
//   node tools/import-illustrated-sprites.js <unzipped IllustratedGameSprites folder>
//
// Each category becomes a folder (Characters, Space and Sci-Fi, …). The animated strips
// (animations/*_animated.png) go in "Animated <category>" folders beside the still ones,
// under the same name. pack.json gets each file's size and, for a strip, its sprite info
// (frame size, one animation with the CSV's frame count, fps and loop), so picking one in
// power5.cc sets up the sheet. Run `node tools/make-manifest.js` afterwards.
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = process.argv[2];
if (!SRC || !fs.existsSync(path.join(SRC, 'sprites.csv'))) {
  console.error('usage: node tools/import-illustrated-sprites.js <folder with sprites.csv>');
  process.exit(1);
}
const OUT = path.join(__dirname, '..', 'illustrated-sprites');

// a small CSV reader (quoted fields may hold commas)
function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] == null ? '' : r[i]])));
}

const FOLDER = {
  animals: 'Animals', buildings: 'Buildings', characters: 'Characters', collectibles: 'Collectibles',
  effects: 'Effects', enemies: 'Enemies', food: 'Food', interactive: 'Interactive', nature: 'Nature',
  space_scifi: 'Space and Sci-Fi', terrain: 'Terrain', ui: 'UI', vehicles: 'Vehicles', weapons_tools: 'Weapons and Tools',
};
const SMALL = new Set(['and', 'of', 'the', 'a', 'on', 'in']);
const UPPER = new Set(['ui', 'hp', 'mp', 'xp', 'ufo', 'tnt', 'ok']);
const title = (s) => s.split(/[_\s]+/).filter(Boolean).map((w, i) => (UPPER.has(w) ? w.toUpperCase() : i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');

// the animation's name in a scene file, from the CSV's description of it
function animName(desc) {
  const d = desc.toLowerCase();
  if (/locomotion/.test(d)) return 'move';
  if (/\brun/.test(d)) return 'run';
  if (/\bwalk/.test(d)) return 'walk';
  if (/cast/.test(d)) return 'cast';
  if (/leap|hop|jump/.test(d)) return 'hop';
  if (/fly|wing|projectile/.test(d)) return 'fly';
  return 'play';
}
// effects the CSV marks "loop: no" that only look right looping (flames, auras, things in flight)
const ALWAYS_LOOP = /^(flame|blue_flame|heal_aura|shield_aura|teleport_swirl|laser_red|laser_blue|bullet|arrow_projectile|meteor|comet|fireball|iceball|poison_cloud|lightning)$/;

function tilingNote(t) {
  if (t === 'horizontal and vertical repeat') return ' A 64 × 64 tile: it repeats seamlessly side to side and up and down.';
  if (t === 'horizontal repeat') return ' A 64 × 64 tile: it repeats seamlessly side to side (top edge, for the surface row).';
  if (t === 'horizontal platform repeat') return ' A 64 × 32 platform piece: it repeats seamlessly side to side.';
  if (t === '64 grid piece') return ' Fits the 64 × 64 tile grid.';
  return '';
}

const rows = parseCSV(fs.readFileSync(path.join(SRC, 'sprites.csv'), 'utf8'));
const byName = new Map(rows.map((r) => [r.name, r]));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const files = {};
let stills = 0, sheets = 0;
for (const r of rows) {
  const fw = Number(r.frame_width), fh = Number(r.frame_height), n = Number(r.frames);
  const sw = Number(r.sheet_width), sh = Number(r.sheet_height);
  if (!(fw > 0 && fh > 0 && n > 0) || fw * n !== sw || fh !== sh) throw new Error(r.filename + ': the CSV sizes don’t add up');
  let cat = r.category, name = r.name;
  if (n > 1) {
    // a strip: file it beside the still picture it animates
    const of = byName.get(r.animation_of);
    cat = of ? of.category : /burst|splash|sparkle|explosion|ball/.test(r.name) ? 'effects' : r.category;
    name = of ? of.name : r.name.replace(/_animated$/, '');
  }
  if (!FOLDER[cat]) throw new Error(r.filename + ': unknown category ' + cat);
  const folder = (n > 1 ? 'Animated ' : '') + FOLDER[cat];
  const rel = folder + '/' + title(name) + '.png';
  if (files[rel]) throw new Error('two files called ' + rel);
  fs.mkdirSync(path.join(OUT, folder), { recursive: true });
  fs.copyFileSync(path.join(SRC, r.filename), path.join(OUT, rel));
  const entry = { about: '', size: [sw, sh] };
  if (n > 1) {
    const a = animName(r.animation);
    const fps = Number(r.recommended_fps) > 0 ? Number(r.recommended_fps) : 8;
    const loop = r.loop === 'yes' || ALWAYS_LOOP.test(name);
    const anim = { frames: '0-' + (n - 1), fps };
    if (!loop) anim.loop = false;
    entry.sprite = { frameWidth: fw, frameHeight: fh, frames: n, animations: { [a]: anim }, play: a };
    const desc = r.animation === 'locomotion cycle (four illustrated poses)' ? 'moving' : r.animation === 'effect cycle' ? 'animated' : r.animation.replace(/, right-facing$/, '');
    entry.about = title(name) + ', ' + desc + ': ' + n + ' frames of ' + fw + ' × ' + fh + ' (' + a + ', ' + fps + ' fps' + (loop ? '' : ', plays once') + ')' + (/right-facing/.test(r.animation) ? '. It faces right.' : '.');
    sheets++;
  } else {
    entry.about = title(name) + ', ' + fw + ' × ' + fh + '.' + tilingNote(r.tiling);
    stills++;
  }
  files[rel] = entry;
}

const sorted = Object.fromEntries(Object.keys(files).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((k) => [k, files[k]]));
const pack = {
  name: 'Illustrated Sprites',
  description: stills + ' illustrated pictures (characters, enemies, animals, nature, buildings, food, vehicles, tiles and more) and ' + sheets + ' animated sprite sheets of the characters, enemies, animals and effects. Transparent PNGs; sheets are one row of frames.',
  credit: 'Illustrated Game Sprites',
  license: 'MIT',
  files: sorted,
};
fs.writeFileSync(path.join(OUT, 'pack.json'), JSON.stringify(pack, null, 1) + '\n');
console.log('illustrated-sprites: ' + stills + ' pictures, ' + sheets + ' sprite sheets');
