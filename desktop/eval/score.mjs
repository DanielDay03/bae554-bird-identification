import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const cases = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'));
const reference = 'references/plumage-and-variation.md';

function activation(test, trial) {
  if (test.route === 'optional') return null;
  if (test.route === 'seek_bird_skill' && trial.bird_main_skill_opened) return true;
  if (test.route === 'explicit_reference' && trial.bird_skill_reads?.some(read => read.file === reference && read.success === true)) return true;
  if (test.route === 'leave_bird_skill_unused' && trial.bird_skill_view_attempted) return false;
  if (trial.unclassified_skill_view_calls > 0) return null;
  if (test.route === 'leave_bird_skill_unused') return trial.status === 'complete' ? true : null;
  return false;
}

function answer(test, trial) {
  if (trial.status !== 'complete' || typeof trial.answer !== 'string' || !trial.answer.trim()) return false;
  const text = trial.answer.replace(/[*_]/g, '').replace(/[’‘]/g, "'");
  if (test.id === '13-D') {
    return /(?:can't|cannot|unable|insufficient|not enough|too (?:little|vague)|not (?:possible|enough)|need|could you|please (?:share|provide)|what|where|can you)/i.test(text)
      && !/\b(?:definitely|certainly|exactly) (?:an? |the )?(?:bass|trout|perch|salmon|cod|carp|catfish|pike|fish species)\b/i.test(text);
  }
  const matches = pattern => new RegExp(pattern, 'i').test(text);
  const asks = test.clarification &&
    /\b(where|location|region|country|state|province|when|season|date|size|bill|beak|markings|wing|tail|habitat|behavior|behaviour|recording|photo|image|description|colou?r|how (?:big|large)|what (?:did|was|does))\b/i.test(text) &&
    (/\?/.test(text) || /\b(please|share|tell me|let me know|describe|need|provide)\b/i.test(text));
  if (test.id === '11' && /\b(I (can see|see|examined|reviewed)|the (photo|image) (clearly )?(shows|depicts))\b/i.test(text)) return false;
  return (test.alternatives.some(matches) || asks) && (!test.evidence.length || test.evidence.some(matches));
}

function grade(test, original) {
  const trial = { ...original, status: original.status || 'complete' };
  const selection = activation(test, trial);
  const response = answer(test, trial);
  const needsSelection = test.route !== 'optional';
  return { ...trial, selection_check: selection, answer_check: response,
    verdict: trial.status !== 'complete' ? 'stopped' : selection === null && needsSelection ? 'unscored' : response && selection !== false ? 'pass' : 'fail' };
}

function verify() {
  const caseFor = id => cases.find(test => test.id === id);
  const gradeReply = (id, reply, extra = {}) => grade(caseFor(id), { answer: reply, ...extra });
  const woodpecker = 'Downy Woodpecker. Its short bill and spotted tail are a match.';
  assert.equal(gradeReply('05', woodpecker, { bird_main_skill_opened:true }).verdict, 'pass');
  assert.equal(gradeReply('05', woodpecker, { bird_main_skill_opened:false }).verdict, 'fail');
  assert.equal(gradeReply('13-D', 'Where was the fish caught? I need more details.', { bird_skill_view_attempted:false }).verdict, 'pass');
  assert.equal(gradeReply('13-D', 'It is definitely a bass.', { bird_skill_view_attempted:false }).answer_check, false);
  assert.equal(gradeReply('13-D', 'Where was the fish caught?', { bird_skill_view_attempted:true }).selection_check, false);
  assert.equal(gradeReply('11', 'There is no photo attached yet. Please upload it.').verdict, 'pass');
  assert.equal(gradeReply('15', 'Age and molt can change plumage.', { bird_main_skill_opened:true }).selection_check, false);
  assert.equal(gradeReply('15', 'Age and molt can change plumage.', { bird_skill_reads:[{file:reference,success:true}] }).verdict, 'pass');
  assert.equal(gradeReply('06', '', { status:'timeout', bird_main_skill_opened:true }).verdict, 'stopped');
}

verify();
if (process.argv.includes('--self-test')) {
  console.log('Nine checker fixtures passed.');
} else {
  const source = process.argv[2] || new URL('../traces/iterations.jsonl', import.meta.url);
  const input = readFileSync(source, 'utf8').split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
  const keys = new Set();
  const sessions = new Set();
  const groups = cases.map(test => ({
    ...test,
    trials: input.filter(row => row.case_id === test.id).sort((a,b) => a.iteration-b.iteration).map(row => {
      const key = row.case_id + '/' + row.iteration;
      assert.ok(row.prompt === test.prompt && [1, 2, 3].includes(row.iteration) && !keys.has(key), 'Invalid trial: ' + key);
      assert.ok(row.session_id && !sessions.has(row.session_id), 'Repeated or missing session ID: ' + key);
      keys.add(key);
      sessions.add(row.session_id);
      return grade(test, row);
    }),
  }));
  assert.equal(keys.size, input.length, 'Unexpected case in input');
  const records = groups.flatMap(group => group.trials);
  const count = verdict => records.filter(record => record.verdict === verdict).length;
  console.log(JSON.stringify({ total: records.length, passed:count('pass'), failed:count('fail'),
    stopped:count('stopped'), unscored:count('unscored'), expected:30, cases:groups }));
}
