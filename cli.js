#!/usr/bin/env node
// node cli.js report.txt [explanation.txt] [--json | --prompt]
const fs = require('fs');
const lab = require('./check.js');
const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--'));
if (!files.length || files.length > 2) {
  console.error('Usage: node cli.js report.txt [explanation.txt] [--json | --prompt]');
  process.exit(2);
}
let texts;
try { texts = files.map((f) => fs.readFileSync(f, 'utf8')); } catch (e) { console.error(e.message); process.exit(2); }
const report = lab.readReport(texts[0]);
if (!report.rows.length) { console.error('No lab results found in ' + files[0]); process.exit(2); }
const notes = lab.checkReport(report);
const answer = files[1] ? lab.checkExplanation(report, texts[1]) : null;
const verdict = answer && lab.verdict(report, answer);
if (args.includes('--prompt')) console.log(lab.makePrompt(report));
else if (args.includes('--json')) console.log(JSON.stringify({ report, notes, answer, verdict }, (k, v) => (v === Infinity || v === -Infinity ? null : v), 2));
else {
  for (const r of report.rows) console.log(`${(r.status || 'unknown').toUpperCase().padEnd(9)} ${r.name.padEnd(24)} ${lab.show(r)}${r.ref ? `  (${lab.rangeText(r.ref)})` : ''}`);
  for (const u of report.unread) console.log('NOT READ  ' + u);
  if (notes.length) console.log('\nAbout the report');
  for (const n of notes) console.log(`- ${n.text}`);
  if (answer) {
    console.log(`\nAbout the explanation: ${answer.findings.length} problem(s), ${answer.confirmed.length} statement(s) match the report\n${verdict.text}`);
    for (const g of verdict.gaps) console.log(`- Not checked: ${g}`);
    for (const f of answer.findings) console.log(`- ${f.text}${f.sentence ? `\n    "${f.sentence}"` : ''}`);
  }
}
// 0 means everything was read and nothing is wrong, so a gap in the reading must not end as 0.
const complete = verdict ? verdict.complete : !report.unread.length && !report.rows.some((r) => r.unclear);
process.exitCode = answer && answer.findings.length ? 1 : complete ? 0 : 2;
