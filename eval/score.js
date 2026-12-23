// Scores LabProof on hand-written cases with planted mistakes.
// node eval/score.js            all sets
// node eval/score.js d          one set, listing every miss and false flag
const fs = require('fs');
const path = require('path');
const L = require('../check.js');

const names = L.TESTS.filter((t) => !t.skip).flatMap((t) => [t.name.toLowerCase(), ...t.aka].map((a) => [a, t.id])).sort((a, b) => b[0].length - a[0].length);
const testId = (s) => (names.find(([a]) => s.toLowerCase() === a) || names.find(([a]) => a.length > 3 && s.toLowerCase().includes(a)) || [0, s.toLowerCase()])[1];
const base = (id) => (id === 'urea' ? 'bun' : id.replace('_abs', '')); // urea and BUN, or % and count, are the same test here

function score(set, verbose) {
  const cases = JSON.parse(fs.readFileSync(path.join(__dirname, `cases-${set}.json`)));
  let caught = 0, planted = 0, clean = 0, flagged = 0;
  for (const c of cases) {
    const found = L.checkExplanation(L.readReport(c.report), c.explanation).findings;
    for (const e of c.errors) {
      planted++;
      // A planted mistake counts as caught when LabProof flags the same test, even if it names another kind of mistake.
      const i = found.findIndex((f) => (e.type === 'diagnosis' ? f.type === 'diagnosis' : base(f.test) === base(testId(e.test))));
      if (i >= 0) { caught++; found.splice(i, 1); } else if (verbose) console.log(`missed      ${c.id}  ${e.type}  ${e.test}`);
    }
    if (!c.errors.length) { clean++; if (found.length) flagged++; }
    if (verbose) for (const f of found) console.log(`false flag  ${c.id}  ${f.text}`);
  }
  console.log(`set ${set.toUpperCase()}: caught ${caught} of ${planted} planted mistakes, wrongly flagged ${flagged} of ${clean} correct explanations`);
}

const only = process.argv[2];
for (const set of only ? [only.toLowerCase()] : ['a', 'b', 'c', 'd']) score(set, Boolean(only));
