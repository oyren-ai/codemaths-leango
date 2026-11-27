#!/usr/bin/env node
/**
 * Compiles the human-readable manifest.json graph + unit JSONs + tactic JSONs
 * into a single deterministic bundle (`dist/leango-content.bundle.json`) and
 * per-track JSON files (`dist/tracks/<trackId>.json`) for LeanGo & CDN consumers.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExerciseEntry } from './editor-exercises.mjs';
import { loadAndValidateContent } from './validate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const bundle = loadAndValidateContent();
fs.mkdirSync(path.join(DIST, 'tracks'), { recursive: true });

// Keep output deterministic (omit volatile timestamp from diff unless requested)
const { generatedAt: _ts, ...deterministicBundle } = bundle;
const outFile = path.join(DIST, 'content.bundle.json');
fs.writeFileSync(outFile, JSON.stringify(deterministicBundle, null, 2) + '\n');

const exercises = bundle.units.flatMap((unit) =>
  unit.lessons.flatMap((lesson) => lesson.exercises.map((ex) => buildExerciseEntry(unit, lesson, ex)))
);
fs.writeFileSync(path.join(DIST, 'editor-exercises.json'), JSON.stringify(exercises, null, 2) + '\n');

for (const track of deterministicBundle.tracks) {
  const trackUnits = deterministicBundle.units.filter((u) => u.trackId === track.id);
  fs.writeFileSync(
    path.join(DIST, 'tracks', `${track.id}.json`),
    JSON.stringify({ track, units: trackUnits }, null, 2) + '\n'
  );
}

console.log(`Built ${path.relative(ROOT, outFile)} (${(fs.statSync(outFile).size / 1024).toFixed(1)} KB)`);
