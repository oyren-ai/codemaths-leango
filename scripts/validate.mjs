#!/usr/bin/env node
/**
 * Validates the entire leango-content graph:
 * 1. Checks manifest.json tracks, graph nodes, and tacticFiles exist and parse cleanly.
 * 2. Verifies graph acyclicity (DAG — no circular `requires` edges) and no broken prerequisite IDs.
 * 3. Validates every Unit, Lesson (inline or external `lessonFiles`), Exercise (all 6 kinds),
 *    correctIndex bounds, fill_sorry hole placeholder counts, and global uniqueness of unit/lesson/exercise/tactic IDs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXERCISE_KINDS = new Set([
  'assemble',
  'tactic_step',
  'order_lines',
  'fill_sorry',
  'predict_goal',
  'match_pairs',
]);
const TACTIC_CATEGORIES = new Set([
  'Core',
  'Logic',
  'Equality',
  'Automation',
  'Quantifiers',
  'Symbols',
  'Mathlib',
]);

function readJson(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing referenced file: ${relPath}`);
  }
  const resolved = fs.realpathSync(full);
  assert(resolved.startsWith(ROOT + path.sep), `Referenced file outside content root: ${relPath}`);
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function checkAlternatives(ex, bank, holeCount) {
  if (ex.altAnswers === undefined) return;
  assert(Array.isArray(ex.altAnswers), `${ex.id}: altAnswers must be an array`);
  for (const answer of ex.altAnswers) {
    assert(Array.isArray(answer) && answer.length > 0 &&
      (holeCount === undefined || answer.length === holeCount), `${ex.id}: invalid alternate length`);
    const available = [...bank];
    for (const token of answer) {
      const index = available.indexOf(token);
      assert(index >= 0, `${ex.id}: alternate answer unavailable: ${token}`);
      if (holeCount === undefined) available.splice(index, 1);
    }
  }
}

export function loadAndValidateContent() {
  const manifest = readJson('manifest.json');
  assert(manifest.schemaVersion === 1, 'manifest.schemaVersion must be 1');
  assert(Array.isArray(manifest.tracks) && manifest.tracks.length > 0, 'manifest.tracks must be non-empty');
  assert(Array.isArray(manifest.graph?.nodes) && manifest.graph.nodes.length > 0, 'manifest.graph.nodes must be non-empty');

  const trackIds = new Set();
  for (const track of manifest.tracks) {
    assert(track.id && !trackIds.has(track.id), `Duplicate or missing track id: ${track.id}`);
    trackIds.add(track.id);
    assert(typeof track.title === 'string' && track.title.length > 0, `Track ${track.id} missing title`);
  }

  // Validate graph node structure & DAG acyclicity
  const nodeMap = new Map();
  for (const node of manifest.graph.nodes) {
    assert(node.id && !nodeMap.has(node.id), `Duplicate or missing graph node id: ${node.id}`);
    assert(trackIds.has(node.trackId), `Graph node ${node.id} references unknown trackId ${node.trackId}`);
    assert(typeof node.file === 'string' && node.file.endsWith('.json'), `Graph node ${node.id} missing JSON file`);
    assert(Array.isArray(node.requires), `Graph node ${node.id} requires must be an array`);
    nodeMap.set(node.id, node);
  }
  for (const node of manifest.graph.nodes) {
    for (const reqId of node.requires) {
      assert(nodeMap.has(reqId), `Graph node ${node.id} requires unknown node ${reqId}`);
    }
  }

  // Cycle detection via Kahn's topological sort
  const inDegree = new Map();
  const dependents = new Map();
  for (const node of manifest.graph.nodes) {
    inDegree.set(node.id, node.requires.length);
    dependents.set(node.id, []);
  }
  for (const node of manifest.graph.nodes) {
    for (const reqId of node.requires) {
      dependents.get(reqId).push(node.id);
    }
  }
  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const topoOrder = [];
  while (queue.length > 0) {
    const curr = queue.shift();
    topoOrder.push(curr);
    for (const next of dependents.get(curr)) {
      const nextDeg = inDegree.get(next) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }
  assert(
    topoOrder.length === manifest.graph.nodes.length,
    'Cycle detected in manifest.graph.nodes `requires` edges!'
  );

  // Load and validate every unit, lesson, and exercise
  const unitIds = new Set();
  const lessonIds = new Set();
  const exerciseIds = new Set();
  const units = [];
  let globalLessonOrder = 1;

  for (const node of manifest.graph.nodes) {
    const rawUnit = readJson(node.file);
    assert(rawUnit.id === node.id, `Unit file ${node.file} id (${rawUnit.id}) !== graph node id (${node.id})`);
    assert(!unitIds.has(rawUnit.id), `Duplicate unit id: ${rawUnit.id}`);
    unitIds.add(rawUnit.id);

    // Support both inline `lessons` and modular `lessonFiles`
    let lessons = Array.isArray(rawUnit.lessons) ? rawUnit.lessons : [];
    if (Array.isArray(rawUnit.lessonFiles) && rawUnit.lessonFiles.length > 0) {
      const unitDir = path.dirname(node.file);
      lessons = [
        ...lessons,
        ...rawUnit.lessonFiles.map((lf) => readJson(path.join(unitDir, lf))),
      ];
    }
    assert(lessons.length > 0, `Unit ${rawUnit.id} must have at least 1 lesson`);

    const cleanLessons = lessons.map((lesson) => {
      assert(lesson.id && !lessonIds.has(lesson.id), `Duplicate or missing lesson id in ${rawUnit.id}: ${lesson.id}`);
      lessonIds.add(lesson.id);
      assert(lesson.unitId === rawUnit.id, `Lesson ${lesson.id} unitId (${lesson.unitId}) !== ${rawUnit.id}`);
      assert(Array.isArray(lesson.exercises) && lesson.exercises.length > 0, `Lesson ${lesson.id} has no exercises`);

      for (const ex of lesson.exercises) {
        assert(ex.id && !exerciseIds.has(ex.id), `Duplicate or missing exercise id: ${ex.id}`);
        exerciseIds.add(ex.id);
        assert(EXERCISE_KINDS.has(ex.kind), `Exercise ${ex.id} has invalid kind: ${ex.kind}`);
        assert(typeof ex.prompt === 'string' && ex.prompt.length > 0, `Exercise ${ex.id} missing prompt`);
        assert(typeof ex.hint === 'string' && ex.hint.length > 0, `Exercise ${ex.id} missing hint`);
        assert(typeof ex.explanation === 'string' && ex.explanation.length > 0, `Exercise ${ex.id} missing explanation`);

        if (ex.kind === 'assemble') {
          assert(Array.isArray(ex.answerTokens) && ex.answerTokens.length > 0, `${ex.id}: empty answerTokens`);
          assert(Array.isArray(ex.distractors), `${ex.id}: distractors must be array`);
          if (ex.editorTemplate !== undefined) {
            assert(typeof ex.editorTemplate === 'string' && ex.editorTemplate.split('{{answer}}').length === 2,
              `${ex.id}: editorTemplate must contain {{answer}} once`);
          }
          checkAlternatives(ex, [...ex.answerTokens, ...ex.distractors]);
        } else if (ex.kind === 'tactic_step') {
          assert(Array.isArray(ex.steps) && ex.steps.length > 0, `${ex.id}: empty steps`);
          for (const [idx, st] of ex.steps.entries()) {
            assert(
              Number.isInteger(st.correctIndex) && st.correctIndex >= 0 && st.correctIndex < st.options.length,
              `${ex.id} step ${idx}: correctIndex out of range`
            );
          }
        } else if (ex.kind === 'order_lines') {
          assert(Array.isArray(ex.correctLines) && ex.correctLines.length >= 2, `${ex.id}: need >=2 correctLines`);
          const pool = [...ex.correctLines, ...(ex.distractorLines ?? [])];
          assert(new Set(pool.map((line) => line.id)).size === pool.length, `${ex.id}: duplicate line ID`);
          checkAlternatives(ex, pool.map((line) => line.code));
        } else if (ex.kind === 'fill_sorry') {
          assert(Array.isArray(ex.answers) && ex.answers.length > 0, `${ex.id}: empty answers`);
          for (let i = 0; i < ex.answers.length; i++) {
            assert(ex.codeTemplate.includes(`___${i}___`), `${ex.id}: codeTemplate missing ___${i}___`);
            assert(ex.choices.includes(ex.answers[i]), `${ex.id}: choices missing answer "${ex.answers[i]}"`);
          }
          checkAlternatives(ex, ex.choices, ex.answers.length);
        } else if (ex.kind === 'predict_goal') {
          assert(
            Number.isInteger(ex.correctIndex) && ex.correctIndex >= 0 && ex.correctIndex < ex.options.length,
            `${ex.id}: predict_goal correctIndex out of range`
          );
        } else if (ex.kind === 'match_pairs') {
          assert(Array.isArray(ex.pairs) && ex.pairs.length >= 2, `${ex.id}: need >=2 pairs`);
          for (const field of ['id', 'left', 'right']) {
            const values = ex.pairs.map((pair) => pair[field]);
            assert(values.every((v) => typeof v === 'string' && v.trim()) && new Set(values).size === values.length,
              `${ex.id}: missing or duplicate pair ${field}`);
          }
        }
      }

      const assignedOrder = typeof lesson.order === 'number' ? lesson.order : globalLessonOrder;
      globalLessonOrder = Math.max(globalLessonOrder + 1, assignedOrder + 1);
      return { ...lesson, order: assignedOrder };
    });

    const { $schema: _s, lessonFiles: _lf, ...unitBody } = rawUnit;
    if (unitBody.intro !== undefined) {
      assert(
        typeof unitBody.intro === 'object' && typeof unitBody.intro.overview === 'string' && unitBody.intro.overview.length > 0,
        `Unit ${rawUnit.id} intro must have a non-empty overview`
      );
      if (unitBody.intro.mathToLean !== undefined) {
        assert(Array.isArray(unitBody.intro.mathToLean), `Unit ${rawUnit.id} intro.mathToLean must be an array`);
        for (const row of unitBody.intro.mathToLean) {
          assert(typeof row.math === 'string' && typeof row.lean === 'string', `Unit ${rawUnit.id} mathToLean row missing math/lean`);
        }
      }
      if (unitBody.intro.watchOut !== undefined) {
        assert(Array.isArray(unitBody.intro.watchOut), `Unit ${rawUnit.id} intro.watchOut must be an array`);
      }
    }
    units.push({
      ...unitBody,
      trackId: node.trackId,
      requires: node.requires,
      lessons: cleanLessons,
    });
  }

  // Load and validate tactic lexicon files
  const tacticIds = new Set();
  const tactics = [];
  for (const tf of manifest.tacticFiles || []) {
    const raw = readJson(tf);
    const list = Array.isArray(raw) ? raw : raw.tactics;
    assert(Array.isArray(list), `Tactic file ${tf} must contain a tactics array`);
    for (const t of list) {
      assert(t.id && !tacticIds.has(t.id), `Duplicate or missing tactic id: ${t.id}`);
      tacticIds.add(t.id);
      assert(TACTIC_CATEGORIES.has(t.category), `Tactic ${t.id} invalid category: ${t.category}`);
      tactics.push(t);
    }
  }

  return {
    schemaVersion: manifest.schemaVersion,
    contentVersion: manifest.contentVersion,
    generatedAt: new Date().toISOString(),
    tracks: manifest.tracks,
    graph: {
      nodes: manifest.graph.nodes,
      topologicalOrder: topoOrder,
    },
    units,
    tactics,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const bundle = loadAndValidateContent();
  const lessonCount = bundle.units.reduce((s, u) => s + u.lessons.length, 0);
  const exerciseCount = bundle.units.reduce(
    (s, u) => s + u.lessons.reduce((ls, l) => ls + l.exercises.length, 0),
    0
  );
  console.log(
    `VALID: ${bundle.tracks.length} tracks · ${bundle.units.length} units (DAG acyclic) · ${lessonCount} lessons · ${exerciseCount} exercises · ${bundle.tactics.length} tactics`
  );
}
