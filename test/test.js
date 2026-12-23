const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const L = require('../check.js');
const MODEL = require('../model.js');
const { make } = require('../data/make.js');

const REPORT = `Male, 50 years
Sodium 139 mmol/L 136-145
Potassium 5.9 mmol/L 3.5-5.0 H
Glucose 5.4 mmol/L 3.9-5.6
ALT 80 U/L 7-55 H
AST 30 U/L 8-48
Hemoglobin 14.8 g/dL 13.5-17.5
MCV 90 fL 80-100
Platelets 250 K/uL 150-400
LDL 160 mg/dL <130 H`;
const report = L.readReport(REPORT);
const found = (text, r = report) => L.checkExplanation(r, text).findings.map((f) => `${f.type}:${f.test}`);
const read = (text) => Object.fromEntries(L.readReport(text).rows.map((r) => [r.id, r]));

test('reads different layouts', () => {
  assert.equal(read('Emoglobina 13,2 g/dl 12,0 - 16,0').hb.value, 13.2);
  assert.equal(read('Emoglobina 13,2 g/dl\nPiastrine 250.000 /mmc 150.000 - 400.000').plt.std, 250);
  assert.equal(read('WBC 7,500 /uL 4,500-11,000').wbc.std, 7.5);
  assert.equal(read('WBC 7.5 x10^3/µL 4.5–11.0').wbc.value, 7.5);
  assert.deepEqual(Object.keys(read('62F Na 118, K 6.9, Cl 101, HCO3 12, Cr 4.1')), ['na', 'k', 'cl', 'hco3', 'creat']);
  assert.equal(read('TSH\n2.1\n0.4-4.0 mIU/L').tsh.value, 2.1);
  assert.equal(read('Vitamin D (25-hydroxy) 14 ng/mL 30-100 LOW').vitd.value, 14);
  assert.equal(read('Neutrophils 4.5 x10^9/L 1.8-7.7').neut_abs.value, 4.5);
});
test('reads sex and age, and does not judge children by adult ranges', () => {
  const p = (t) => { const { sex, age } = L.readReport(t); return [sex, age]; };
  assert.deepEqual(p('Sesso: M  Età: 63\nGlicemia 104 mg/dL'), ['m', 63]);
  assert.deepEqual(p('Female, 24\nHb 10.4 g/dL'), ['f', 24]);
  assert.equal(L.readReport('Age 6\nHemoglobin 11.4 g/dL').rows[0].status, null);
});
test('says which lines it could not read', () => {
  assert.equal(L.readReport('Sodium 139 mmol/L\nZebra factor 12 mg/L 3-9').unread.length, 1);
});
test('finds problems in the report itself', () => {
  const agents = (t) => L.checkReport(L.readReport(t)).map((f) => f.agent);
  assert.ok(agents('Hemoglobin 132 g/dL').includes('units'));
  assert.ok(agents('Hematocrit 60 %\nRBC 4.5 M/uL\nMCV 90 fL').includes('math'));
  assert.ok(agents('Potassium 6.9 mmol/L\nCalcium 7.1 mg/dL').includes('sample'));
  assert.ok(agents('Potassium 6.9 mmol/L').includes('limits'));
  assert.ok(agents('Sodium 139 mmol/L 136-145 H').includes('limits'));
  assert.deepEqual(agents(REPORT.replace(/Potassium.*\n/, '')), []);
});
test('the IV fluid model gives the same score as the Python version', () => {
  assert.ok(Math.abs(L.fluidScore(MODEL.check.input).score - MODEL.check.score) < 0.001);
});

const GOOD = [
  'Your potassium is 5.9, and that is high. Normal potassium is 3.5 to 5.0 mmol/L. ALT (80) is over the limit of 55, but AST is fine. LDL is 160, above 130.',
  'If your potassium is low you would feel weak, but yours is high. ALT and LDL are elevated.',
  'Neither your sodium nor your glucose is high. Potassium, ALT and LDL are all high.',
  'Your glucose is 97 mg/dL (5.4 mmol/L), which is normal. High: potassium, ALT, LDL.',
  '| Potassium | 5.9 | High |\n| ALT | 80 | High |\n| LDL | 160 | High |\n| Sodium | 139 | Normal |',
  'Potassium, ALT and LDL are high. Recheck potassium in 2 weeks. Aim for LDL under 100. This may suggest fatty liver.',
];
const BAD = {
  'wrong_status:k': 'Your potassium is normal. ALT and LDL are high.',
  'wrong_status:na': 'Potassium, sodium, ALT and LDL are all high.',
  'wrong_status:mcv': 'Potassium, ALT, LDL high. Your red cells are smaller than normal.',
  'wrong_value:plt': 'Your platelets were 520. Potassium, ALT and LDL are high.',
  'wrong_unit:k': 'Potassium is 5.9 mg/dL (high). ALT and LDL are high.',
  'wrong_range:k': 'Potassium is 5.9 (normal range 3.5-6.0). ALT, LDL high.',
  'left_out:ldl': 'Potassium and ALT are high. All other results are normal.',
  'diagnosis:fatty liver': 'Potassium, ALT and LDL are high. This means you have fatty liver.',
};
for (const t of GOOD) test('accepts: ' + t.slice(0, 50), () => assert.deepEqual(found(t), []));
for (const [want, t] of Object.entries(BAD)) test('catches ' + want, () => assert.deepEqual(found(t), [want]));
test('asks for urgency when a result is critical', () => {
  const r = L.readReport('Potassium 6.9 mmol/L 3.5-5.0 H');
  assert.deepEqual(found('Your potassium is high at 6.9 mmol/L.', r), ['no_urgency:k']);
  assert.deepEqual(found('Your potassium is high at 6.9 mmol/L. Go to the emergency department today.', r), []);
});

test('made-up training data: every planted mistake is found and nothing else', () => {
  for (const c of make(600)) {
    const got = L.checkExplanation(L.readReport(c.report), c.explanation).findings;
    assert.equal(got.length, c.errors.length, c.report + '\n' + c.explanation);
    if (c.errors.length) assert.equal(got[0].type, c.errors[0].type);
    assert.deepEqual(L.checkExplanation(L.readReport(c.report), c.good).findings, []);
  }
});
test('training files are valid and match the generator', () => {
  const lines = fs.readFileSync(path.join(__dirname, '../data/check-train.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 1200);
  const first = make(1)[0];
  assert.ok(lines[0].messages[0].content.includes(first.explanation));
});
test('command line exit codes', () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'labproof-'));
  const [r, good, bad] = ['r', 'g', 'b'].map((n) => path.join(dir, n));
  fs.writeFileSync(r, REPORT); fs.writeFileSync(good, GOOD[0]); fs.writeFileSync(bad, BAD['wrong_status:k']);
  const run = (...a) => spawnSync('node', [path.join(__dirname, '../cli.js'), ...a]).status;
  assert.deepEqual([run(r, good), run(r, bad), run(r), run(), run('/missing')], [0, 1, 0, 2, 2]);
  fs.rmSync(dir, { recursive: true });
});

test('reads limits, comparisons and groups the way people write them', () => {
  const r = L.readReport('Sodium 139 mmol/L 136-145\nPotassium 4.2 mmol/L 3.5-5.1\nHemoglobin 11.1 g/dL 12.0-15.5 L\nMCV 76 fL 80-100 L\nLDL 145 mg/dL <130 H\nTSH 2.1 mIU/L 0.4-4.5\nALT 62 U/L 7-55 H\nFerritin 9 ng/mL 15-150 L');
  const types = (s) => L.checkExplanation(r, s + ' Hemoglobin, MCV, LDL, ALT and ferritin are abnormal.').findings.map((f) => f.type);
  for (const s of ["Your LDL is 145, above the lab's limit of 130.", 'ALT is 62; the top of the range is 55.', 'Sodium and potassium are both within limits.', 'Potassium (4.2) sits comfortably between 3.5 and 5.1.', 'Ferritin is 9, while at least 15 is expected.',
    'The cells are small (MCV 76, with 80 as the cutoff).', 'Hemoglobin is 11.1, about one point under the 12.0 minimum.', 'Neither sodium nor potassium is out of range.', 'Low ferritin often explains small red cells.', 'Everything else is normal.']) assert.deepEqual(types(s), [], s);
  for (const [s, type] of [["Your LDL is 145, above the lab's limit of 160.", 'wrong_range'], ['ALT is 62; the top of the range is 40.', 'wrong_range'], ['Ferritin is 9, while at least 30 is expected.', 'wrong_range'], ['Sodium is slightly low.', 'wrong_status'],
    ['Potassium is 4.7.', 'wrong_value'], ["ALT isn't raised.", 'wrong_status'], ['Hemoglobin is 11.1 g/L.', 'wrong_unit']]) assert.deepEqual(types(s), [type], s);
});
