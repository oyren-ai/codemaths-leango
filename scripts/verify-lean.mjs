// Run in a Lean 4.24.0 + Mathlib v4.24.0 Lake environment (or pass --core-only for pure Lean 4 units).
// Each editor file gets its own Lean process so an earlier example cannot accidentally provide a name.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildExerciseEntry } from './editor-exercises.mjs';
import { loadAndValidateContent } from './validate.mjs';

const args = process.argv.slice(2);
const coreOnly = args.includes('--core-only');
const includeTactics = args.includes('--include-tactics');
const unitFilters = new Set(
  args.filter((a) => a.startsWith('--unit=')).map((a) => a.slice('--unit='.length))
);
const jobsArg = args.find((a) => a.startsWith('--jobs='));
const concurrency = Math.max(1, Number(jobsArg ? jobsArg.slice('--jobs='.length) : 1) || 1);
const lockFile = process.env.LEANGO_LEAN_LOCK?.trim() || '';
const useFlock = Boolean(lockFile) && concurrency === 1 && existsSync('/usr/bin/flock');

const version = spawnSync('lean', ['--version'], { encoding: 'utf8' });
if (!/version 4\.24\.0\b/.test(version.stdout ?? '')) {
  throw new Error('Use Lean 4.24.0 and Mathlib v4.24.0 to verify the curriculum');
}
const directory = mkdtempSync(path.join(tmpdir(), 'leango-lean-'));
const tasks = [];

function enqueue(group, name, source, allowSorry = false) {
  tasks.push({ group, name, source, allowSorry });
}

function runLeanCheck({ name, source, allowSorry }) {
  return new Promise((resolve) => {
    const file = path.join(directory, name.replace(/[^a-zA-Z0-9_-]/g, '_') + '.lean');
    writeFileSync(file, source);
    const child = useFlock
      ? spawn('/usr/bin/flock', ['--no-fork', lockFile, 'lean', '-j1', file], { stdio: ['ignore', 'pipe', 'pipe'] })
      : spawn('lean', ['-j1', file], { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve({ ok: false, name, error: 'Timeout (90s)', output });
    }, 90_000);
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, name, error: String(err), output });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const ok = code === 0 && (allowSorry || !/declaration uses 'sorry'/.test(output));
      resolve({ ok, name, error: code !== 0 ? `exit ${code}` : '', output });
    });
  });
}

async function main() {
  try {
    const { units, tactics } = loadAndValidateContent();
    if (unitFilters.size > 0) {
      const knownUnitIds = new Set(units.map((u) => u.id));
      for (const id of unitFilters) {
        if (!knownUnitIds.has(id)) {
          throw new Error(`Unknown --unit id: ${id}`);
        }
      }
    }
    const selectedUnits = units.filter((u) => {
      if (coreOnly && u.trackId === 'mathlib-essentials') return false;
      if (unitFilters.size > 0 && !unitFilters.has(u.id)) return false;
      return true;
    });

    for (const unit of selectedUnits) {
      const prelude = unit.trackId === 'mathlib-essentials' ? 'import Mathlib\n\n' : '';
      for (const [index, guide] of unit.guidebook.entries()) {
        enqueue(unit.id, unit.id + '-guide-' + index, prelude + guide.example);
      }
      for (const lesson of unit.lessons) for (const ex of lesson.exercises) {
        const entry = buildExerciseEntry(unit, lesson, ex);
        enqueue(unit.id, ex.id + '-starter', entry.starterCode, true);
        enqueue(unit.id, ex.id + '-solution', entry.solutionCode, ex.kind === 'predict_goal');
        for (const [i, answer] of (ex.altAnswers ?? []).entries()) {
          enqueue(unit.id, ex.id + '-alternative-' + i, buildExerciseEntry(unit, lesson, ex, answer).solutionCode);
        }
      }
    }

    if (unitFilters.size === 0 || includeTactics) {
      for (const tactic of tactics) {
        if (coreOnly && tactic.category === 'Mathlib') continue;
        const importMathlib = tactic.category === 'Mathlib' ? 'import Mathlib\n\n' : '';
        if (!tactic.before) {
          enqueue('tactics', tactic.id + '-reference', importMathlib + tactic.code);
          continue;
        }
        const binders = tactic.before.hypotheses.map(({ name, type }) => `(${name} : ${type})`).join(' ');
        const code = tactic.code.split('\n').map((line) => '  ' + line).join('\n');
        const partial = !tactic.after?.solved;
        enqueue(
          'tactics',
          tactic.id + '-reference',
          `${importMathlib}example ${binders} : ${tactic.before.goal} := by\n${code}\n${partial ? '  all_goals sorry' : ''}`,
          partial
        );
      }
    }

    let checked = 0;
    let failed = 0;
    let cursor = 0;
    const groupTotals = new Map();
    const groupDone = new Map();
    for (const t of tasks) groupTotals.set(t.group, (groupTotals.get(t.group) ?? 0) + 1);

    async function worker() {
      while (cursor < tasks.length) {
        const task = tasks[cursor++];
        const res = await runLeanCheck(task);
        checked++;
        if (!res.ok) {
          failed++;
          console.error(res.name, res.error, res.output);
        }
        const done = (groupDone.get(task.group) ?? 0) + 1;
        groupDone.set(task.group, done);
        if (done === groupTotals.get(task.group)) {
          console.log(`Checked ${task.group} (${checked}/${tasks.length} files so far, ${failed} failures)`);
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, tasks.length)) }, () => worker()));
    console.log(`Verified ${checked} Lean files, ${failed} failures`);
    if (failed) process.exitCode = 1;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

await main();
