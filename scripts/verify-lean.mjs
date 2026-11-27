// Run in a Lean 4.24.0 + Mathlib v4.24.0 Lake environment. Each editor file gets
// its own Lean process so an earlier example cannot accidentally provide a name.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildExerciseEntry } from './editor-exercises.mjs';
import { loadAndValidateContent } from './validate.mjs';

const version = spawnSync('lean', ['--version'], { encoding: 'utf8' });
if (!/version 4\.24\.0\b/.test(version.stdout ?? '')) {
  throw new Error('Use Lean 4.24.0 and Mathlib v4.24.0 to verify the curriculum');
}
const directory = mkdtempSync(path.join(tmpdir(), 'leango-lean-'));
let checked = 0;
let failed = 0;
function check(name, source, allowSorry = false) {
  const file = path.join(directory, name.replace(/[^a-zA-Z0-9_-]/g, '_') + '.lean');
  writeFileSync(file, source);
  const result = spawnSync('lean', ['-j1', file], { encoding: 'utf8', timeout: 90_000 });
  const output = (result.stdout ?? '') + (result.stderr ?? '');
  if (result.error || result.status !== 0 || (!allowSorry && /declaration uses 'sorry'/.test(output))) {
    failed++;
    console.error(name, result.error ?? '', output);
  }
  checked++;
}

try {
  const { units, tactics } = loadAndValidateContent();
  for (const unit of units) {
    const prelude = unit.trackId === 'mathlib-essentials' ? 'import Mathlib\n\n' : '';
    for (const [index, guide] of unit.guidebook.entries()) {
      check(unit.id + '-guide-' + index, prelude + guide.example);
    }
    for (const lesson of unit.lessons) for (const ex of lesson.exercises) {
      const entry = buildExerciseEntry(unit, lesson, ex);
      check(ex.id + '-starter', entry.starterCode, true);
      check(ex.id + '-solution', entry.solutionCode, ex.kind === 'predict_goal');
      for (const [i, answer] of (ex.altAnswers ?? []).entries()) {
        check(ex.id + '-alternative-' + i, buildExerciseEntry(unit, lesson, ex, answer).solutionCode);
      }
    }
    console.log(`Checked ${unit.id} (${checked} files so far, ${failed} failures)`);
  }
  for (const tactic of tactics) {
    const importMathlib = tactic.category === 'Mathlib' ? 'import Mathlib\n\n' : '';
    if (!tactic.before) {
      check(tactic.id + '-reference', importMathlib + tactic.code);
      continue;
    }
    const binders = tactic.before.hypotheses.map(({ name, type }) => `(${name} : ${type})`).join(' ');
    const code = tactic.code.split('\n').map((line) => '  ' + line).join('\n');
    const partial = !tactic.after?.solved;
    check(tactic.id + '-reference', `${importMathlib}example ${binders} : ${tactic.before.goal} := by\n${code}\n${partial ? '  all_goals sorry' : ''}`, partial);
  }
  console.log(`Verified ${checked} Lean files, ${failed} failures`);
  if (failed) process.exitCode = 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
