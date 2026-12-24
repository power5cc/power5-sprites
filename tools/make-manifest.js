#!/usr/bin/env node
// Writes manifest.json, the list of sprites that power5.cc and power5.js read. Run it after
// adding, changing or removing pictures, then commit and tag a new version:
//   node tools/make-manifest.js
//
// Each folder at the top with a pack.json is a pack: { name, description, credit, license,
// files: { "<folder>/<file>.png": { about, size: [w, h], sprite: {...} } } }. Its pictures
// are in folders. Sizes come from the pictures; "about", and "sprite" (a sheet's frame
// size and animations), from pack.json when it has them.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;
const folders = (dir) => fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort(byName);

const packs = [];
for (const id of folders(ROOT)) {
  const infoFile = path.join(ROOT, id, 'pack.json');
  if (!fs.existsSync(infoFile)) continue;
  const info = JSON.parse(fs.readFileSync(infoFile, 'utf8'));
  const known = info.files || {};
  const files = [];
  for (const folder of folders(path.join(ROOT, id))) {
    for (const file of fs.readdirSync(path.join(ROOT, id, folder)).filter((f) => /\.png$/i.test(f)).sort(byName)) {
      const rel = folder + '/' + file;
      const png = fs.readFileSync(path.join(ROOT, id, rel));
      if (png.toString('latin1', 1, 4) !== 'PNG') throw new Error(id + '/' + rel + ' isn’t a PNG');
      const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
      const more = known[rel] || {};
      const sp = more.sprite;
      if (sp && (size[0] % sp.frameWidth || size[1] % sp.frameHeight)) console.warn(id + '/' + rel + ': ' + size.join(' × ') + ' isn’t a whole number of its frames');
      const entry = { path: id + '/' + rel, name: file.replace(/\.[^.]+$/, ''), folder, bytes: png.length };
      if (more.about) entry.about = more.about;
      if (sp) entry.sprite = sp;
      entry.size = size;
      files.push(entry);
    }
  }
  for (const rel of Object.keys(known)) if (!fs.existsSync(path.join(ROOT, id, rel))) console.warn(id + '/pack.json lists ' + rel + ', which isn’t there');
  packs.push({ id, name: info.name || id, description: info.description || '', credit: info.credit || '', license: info.license || '', files });
}
const manifest = { format: 1, prefix: 'factory:sprites/', kinds: { sprites: { label: 'Sprites', packs } } };
fs.writeFileSync(path.join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
console.log('manifest.json: ' + packs.map((p) => p.name + ' ' + p.files.length).join(', '));
