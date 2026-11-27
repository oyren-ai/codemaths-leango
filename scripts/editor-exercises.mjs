// Build runnable files once, alongside the curriculum that defines the exercises.
const comment = (source) => source.split('\n').map((line) => `-- ${line}`).join('\n');
const fillHoles = (template, answers) => template.replace(/___(\d+)___/g, (_, index) => answers[index]);

function stubDeclarations(source) {
  return source.split(/\n(?=(?:theorem|lemma|example|def)\b)/).map((decl) => {
    const assign = decl.indexOf(':=');
    if (assign < 0 || /___\d+___/.test(decl.slice(0, assign))) {
      return '-- Write the completed declaration here.';
    }
    return decl.slice(0, assign).trimEnd() + ' := by\n  sorry';
  }).join('\n\n');
}

function assembled(ex, tokens) {
  // Keep newlines in prefixes and suffixes (especially the cases of induction).
  const prefix = ex.prefix?.trimEnd();
  const answer = tokens.join(' ');
  let fragment = prefix ? prefix + ' ' + answer : answer;
  if (ex.suffix) {
    if (!/^\s/.test(ex.suffix)) fragment += ' ';
    fragment += ex.suffix;
  }
  if (ex.editorTemplate) return ex.editorTemplate.replace('{{answer}}', () => fragment);
  return fragment;
}

function proof(header, lines) {
  let signature = header.trim();
  if (!signature.includes(':= by')) {
    signature += signature.endsWith(':=') ? ' by' : ' := by';
  }
  const indent = signature.endsWith('=>') ? '    ' : '  ';
  return signature + '\n' + lines.map((line) => indent + line).join('\n');
}

function predictGoal(ex) {
  const hypotheses = ex.stateBefore.hypotheses.map(({ name, type }) => `(${name} : ${type})`).join(' ');
  const header = ex.contextCode ?? `example ${hypotheses} : ${ex.stateBefore.goal} := by`;
  const tactic = ex.appliedTactic;
  if (tactic.endsWith(' with')) return proof(header, [tactic, '| zero => sorry', '| succ n ih => sorry']);
  const lines = [tactic];
  if (!ex.options[ex.correctIndex].solved) lines.push('all_goals sorry');
  return proof(header, lines);
}

function renderExercise(ex, answer) {
  switch (ex.kind) {
    case 'tactic_step':
      return {
        starter: proof(ex.theoremSignature, ['sorry']),
        solution: proof(ex.theoremSignature, ex.steps.map((step) => step.options[step.correctIndex].code)),
      };
    case 'order_lines': {
      const bank = [...ex.correctLines, ...(ex.distractorLines ?? [])];
      const lines = answer ? answer.map((text) => bank.find((line) => line.code === text)) : ex.correctLines;
      const tactics = lines.map((line) => '  '.repeat(Math.max(0, (line.indent ?? 1) - 1)) + line.code);
      return { starter: proof(ex.theoremSignature, ['sorry']), solution: proof(ex.theoremSignature, tactics) };
    }
    case 'fill_sorry': {
      const solution = fillHoles(ex.codeTemplate, answer ?? ex.answers);
      return { starter: comment(ex.codeTemplate) + '\n\n' + stubDeclarations(ex.codeTemplate), solution };
    }
    case 'assemble': {
      const solution = assembled(ex, answer ?? ex.answerTokens);
      let starter;
      if (ex.prefix?.trimEnd().endsWith(':')) {
        starter = ex.prefix.trimEnd() + ' (sorry : Prop) := by\n  sorry';
      } else if (ex.editorTemplate && !ex.prefix) {
        starter = comment(ex.editorTemplate.replace('{{answer}}', '___'));
      } else if (ex.prefix) {
        starter = stubDeclarations(solution);
      } else {
        starter = '-- Write your Lean declaration or command here.';
      }
      return { starter, solution };
    }
    case 'predict_goal': {
      const starter = predictGoal(ex);
      return { starter, solution: starter + '\n\n' + comment('Expected goal: ' + ex.options[ex.correctIndex].goal) };
    }
    case 'match_pairs':
      return {
        starter: comment(ex.pairs.map(({ left }) => left + '  →  ?').join('\n') + '\n\n' +
          ex.pairs.map(({ right }) => right).sort().join('\n')),
        solution: comment(ex.pairs.map(({ left, right }) => left + '  →  ' + right).join('\n')),
      };
    default:
      throw new Error(`Unknown exercise kind ${ex.kind} in ${ex.id}`);
  }
}

export function buildExerciseEntry(unit, lesson, ex, answer) {
  const { starter, solution } = renderExercise(ex, answer);
  const needsMathlib = unit.trackId === 'mathlib-essentials';
  const opens = /\b(?:Tendsto|atTop)\b|𝓝/.test(starter + solution) ? 'open Filter Topology\n\n' : '';
  const prelude = (needsMathlib ? 'import Mathlib\n\n' : '') + opens;
  const header = comment(`LeanGo Exercise: ${ex.id}\nUnit ${unit.number}: ${unit.title} — ${lesson.title}\nPrompt: ${ex.prompt}\nHint: ${ex.hint}`);
  return {
    id: ex.id, unitId: unit.id, unitNumber: unit.number, unitTitle: unit.title,
    lessonId: lesson.id, lessonOrder: lesson.order, lessonTitle: lesson.title,
    kind: ex.kind, prompt: ex.prompt, subtitle: ex.subtitle, hint: ex.hint, explanation: ex.explanation,
    filename: ex.id.replace(/[^a-zA-Z0-9_]/g, '_') + '.lean',
    starterCode: prelude + header + '\n\n' + starter + '\n',
    solutionCode: prelude + header + '\n\n' + solution + '\n',
    needsMathlib,
  };
}
