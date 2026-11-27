import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {loadAndValidateContent} from './validate.mjs';
import {buildExerciseEntry} from './editor-exercises.mjs';
function* sequences(items, count, repeated, partial=[]){
  if(count === 0){yield partial;return;}
  for(const [idx,elem] of items.entries()){
    yield* sequences(repeated ? items : items.filter((_,i) => i!==idx),count-1,repeated,[...partial,elem]);
  }
}
const {units}=loadAndValidateContent();
for (const math of [false,true]) {
  const sections=[];const cases=[];
  let currentLine=1;
  function add(text){sections.push(text);currentLine+=text.split('\n').length;}
  if(math)add('import Mathlib');
  add('set_option maxErrors 0');
  for(const unit of units.filter(u=>(u.trackId==='mathlib-essentials')===math))for(const lesson of unit.lessons) for(const ex of lesson.exercises){
    function collect(answer,source,kind=ex.kind){
      const body=source.replace(/^import Mathlib\n+/gm,'').replace(/^--.*\n/gm,'').trim();
      const name='Candidate'+cases.length;
      cases.push({start:currentLine, name, id:ex.id,kind, answer});
      add('namespace '+name+'\n'+body+'\nend '+name+'\n');
    }
    const signature=JSON.stringify;const seen=new Set((ex.altAnswers||[]).map(signature));
    if(ex.kind==='fill_sorry'||ex.kind==='order_lines'){
      const fill=ex.kind==='fill_sorry';
      const reference=fill?ex.answers:ex.correctLines.map(l=>l.code);
      const pool=fill?ex.choices:[...reference,...(ex.distractorLines||[]).map(l=>l.code)];
      seen.add(signature(reference));
      for(let n=fill?reference.length:1;n<=(fill?reference.length:pool.length);n++)for(const answer of sequences(pool,n,fill)){
        if(seen.has(signature(answer)))continue;seen.add(signature(answer));
        collect(answer,buildExerciseEntry(unit,lesson,ex,answer).solutionCode);
      }
    } else if(ex.kind==='assemble'&&ex.prefix?.trimEnd().endsWith(':= by')){
      for(const option of ex.distractors) collect([option],buildExerciseEntry(unit,lesson,ex,[option]).solutionCode);
    } else if(ex.kind==='tactic_step'){
      const expected=ex.steps.map(s=>s.options[s.correctIndex].code);
      for(const [s,step] of ex.steps.entries())for(const [index,opt] of step.options.entries())if(index!==step.correctIndex && opt.code!=='sorry'){
        for(const rest of new Set([0,ex.steps.length-s-1])){
          const arr=[...expected.slice(0,s),opt.code,...expected.slice(s+1,s+1+rest)];
          const alt={...ex,steps:arr.map(code=>({options:[{code}],correctIndex:0}))};
          collect(arr,buildExerciseEntry(unit,lesson,alt).solutionCode);
        }
      }
    }
  }
  const file='/tmp/LeanGoCandidates'+(math?'Math':'Core')+'.lean';fs.writeFileSync(file,sections.join('\n')+'\n#eval IO.println "LeanGo_Audit_Finished"\n');
  const result=spawnSync('lean',['-j1','-DmaxErrors=0','--json',file],{encoding:'utf8',maxBuffer:64*1024*1024,timeout:240000});
  const output=(result.stdout??'')+(result.stderr??'');fs.writeFileSync(file+'.log',output);
  if(result.error)throw result.error;
  if (!output.includes('LeanGo_Audit_Finished')) throw new Error('Compiler stopped before final audit marker: '+output.slice(-1200));
  const messages = output.split('\n').filter(line=>line.startsWith('{')).map(JSON.parse);
  if (!messages.length) throw new Error('Missing Lean diagnostics');
  const errors = messages.filter(m => m.severity === 'error' ||
    (m.severity === 'warning' && String(m.data).includes("declaration uses 'sorry'"))).map(m=>m.pos.line);
  if(!errors.length)throw new Error('No errors found in intentionally invalid candidates!');
  const valid=cases.filter((c,i)=>!errors.some(line=>line>=c.start&&line<(cases[i+1]?.start??Infinity)));
  console.log(file,cases.length,'rejected candidates,',valid.length,'compile:');
  for(const candidate of valid)console.log(candidate.id,JSON.stringify(candidate.answer));
  if(valid.length) process.exitCode = 1;
}
