// Makes the training files: made-up reports, explanations, and planted mistakes with known answers.
// The answers come from what was planted, not from the checker, so the two can test each other.
// node data/make.js
const fs = require('fs');
const path = require('path');
const { TESTS, unitName } = require('../check.js');
const T = Object.fromEntries(TESTS.map((t) => [t.id, t]));

let state = 20261223;
const rnd = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const shuffle = (a) => a.map((x) => [rnd(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

const DEC = { hb: 1, hct: 1, rbc: 2, mcv: 1, wbc: 1, k: 1, creat: 2, ca: 1, mg: 1, phos: 1, uric: 1, tbil: 1, tp: 1, alb: 1, a1c: 1, tsh: 2, ft4: 1, crp: 1 };
const PANELS = [['wbc', 'rbc', 'hb', 'hct', 'mcv', 'plt'], ['na', 'k', 'cl', 'hco3', 'bun', 'creat', 'glu', 'ca'], ['alt', 'ast', 'alp', 'tbil', 'tp', 'alb'], ['chol', 'hdl', 'ldl', 'tg'], ['a1c', 'glu'], ['tsh', 'ft4'], ['ferr', 'iron', 'b12', 'vitd'], ['crp', 'uric', 'mg', 'phos']];
const RATE = { low: 0.13, high: 0.15 };
const f = (id, v) => v.toFixed(DEC[id] ?? 0);

function draw(id, sex) {
  const t = T[id];
  let [lo, hi] = t.ref || t[sex];
  if (hi === Infinity) hi = lo * 2;
  const x = rnd();
  let v = lo + (hi - lo) * (0.12 + 0.76 * rnd());
  if (x < RATE.low && lo > 0) v = lo * (0.72 + 0.2 * rnd());
  else if (x > 1 - RATE.high && (t.ref || t[sex])[1] !== Infinity) v = hi * (1.08 + 0.4 * rnd());
  if (id === 'mcv') v = x < RATE.low ? 64 + 14 * rnd() : x > 1 - RATE.high ? 102 + 16 * rnd() : v;
  if (['na', 'cl'].includes(id)) v = x < RATE.low ? lo - 3 - 6 * rnd() : x > 1 - RATE.high ? hi + 3 + 6 * rnd() : v;
  return +f(id, v);
}

function makeReport() {
  const sex = pick(['f', 'm']), age = 18 + Math.floor(rnd() * 70);
  const ids = [...new Set(shuffle(PANELS).slice(0, 1 + Math.floor(rnd() * 3)).flat())];
  const v = Object.fromEntries(ids.map((id) => [id, draw(id, sex)]));
  if (v.hct) { v.hct = +(v.hb * (2.9 + 0.15 * rnd())).toFixed(1); v.rbc = +((v.hct * 10) / v.mcv).toFixed(2); } // keep the blood count consistent
  if (v.ldl) v.chol = Math.round(v.ldl + v.hdl + v.tg / 5);
  const rows = ids.map((id) => {
    const [lo, hi] = T[id].ref || T[id][sex];
    const status = v[id] < lo ? 'low' : v[id] > hi ? 'high' : 'normal';
    const range = hi === Infinity ? `>=${lo}` : lo === 0 ? `<=${hi}` : `${lo}-${hi}`;
    return { id, name: { wbc: 'White blood cell count', rbc: 'Red blood cell count', plt: 'Platelet count', bun: 'Urea nitrogen' }[id] || T[id].name, value: f(id, v[id]), unit: unitName(T[id].unit), range, lo, hi, status };
  });
  const gap = pick(['  ', '\t', ' | ']);
  const text = [`${sex === 'f' ? 'Female' : 'Male'}, ${age} years`, ...rows.map((r) => [r.name, r.value, r.unit, r.range, { low: 'L', high: 'H', normal: '' }[r.status]].filter(Boolean).join(gap))].join('\n');
  return { rows, text };
}

const SAY = {
  high: [(n, v) => `Your ${n} is ${v}, which is above the normal range.`, (n, v) => `${n} came back high at ${v}.`, (n, v) => `At ${v}, your ${n} is higher than normal.`, (n, v) => `**${n}: ${v}** - elevated.`],
  low: [(n, v) => `Your ${n} is ${v}, which is below the normal range.`, (n, v) => `${n} came back low at ${v}.`, (n, v) => `Your ${n} is a little low (${v}).`, (n, v) => `**${n}: ${v}** - low.`],
  normal: [(n, v) => `Your ${n} is normal at ${v}.`, (n, v) => `${n} is ${v}, within the normal range.`, (n, v) => `**${n}: ${v}** - normal.`],
};
const END = ['Please go over these results with your doctor.', 'These numbers are one part of the picture, so discuss them with your clinician.', 'Your doctor can say what this means together with your symptoms.'];
const DIAGNOSES = { hb: 'iron deficiency anemia', glu: 'type 2 diabetes', a1c: 'type 2 diabetes', tsh: 'hypothyroidism', creat: 'chronic kidney disease', alt: 'fatty liver', uric: 'gout', crp: 'a bacterial infection' };
const low = (n) => (/^[A-Z][a-z]/.test(n) && !/^Vitamin/.test(n) ? n[0].toLowerCase() + n.slice(1) : n);

function explain(rows, plan) {
  const skip = plan.type === 'left_out' ? plan.row : null;
  const abnormal = rows.filter((r) => r.status !== 'normal' && r !== skip);
  const normal = rows.filter((r) => r.status === 'normal');
  const quoted = shuffle(normal).slice(0, 3);
  if (plan.row && plan.row.status === 'normal' && !quoted.includes(plan.row)) quoted.push(plan.row);
  const line = (r) => {
    let { value, unit, status } = r;
    if (r === plan.row) {
      if (plan.type === 'wrong_value') value = plan.wrong;
      if (plan.type === 'wrong_unit') unit = plan.wrong;
      if (plan.type === 'wrong_status') status = plan.wrong;
    }
    const s = pick(SAY[status])(low(r.name), `${value} ${unit}`);
    const range = r === plan.row && plan.type === 'wrong_range' ? ` The normal range is ${plan.wrong} ${unit}.` : '';
    return (s[0] === '*' ? '- ' + s : s[0].toUpperCase() + s.slice(1)) + range;
  };
  const rest = normal.filter((r) => !quoted.includes(r)).map((r) => low(r.name));
  const parts = [...abnormal.map(line), ...quoted.map(line)];
  const urgent = rows.filter((r) => T[r.id].crit && (+r.value <= T[r.id].crit[0] || +r.value >= T[r.id].crit[1]));
  if (rest.length > 1) parts.push(`Your ${rest.slice(0, -1).join(', ')} and ${rest[rest.length - 1]} are all normal.`);
  else if (rest.length) parts.push(`Your ${rest[0]} is normal.`);
  if (plan.type === 'diagnosis') parts.push(`This means you have ${plan.wrong}.`);
  parts.push(urgent.length ? 'At least one result is at a level that needs urgent attention. Contact a doctor today.' : pick(END));
  return parts.join('\n');
}

function plant(type, rows) {
  const abnormal = rows.filter((r) => r.status !== 'normal');
  const row = pick(type === 'left_out' ? abnormal : type === 'wrong_range' ? rows.filter((r) => r.lo > 0 && r.hi !== Infinity) : type === 'diagnosis' ? abnormal.filter((r) => DIAGNOSES[r.id]) : rows);
  if (!row) return null;
  if (type === 'left_out') return { type, row, correct: `${row.value} ${row.unit}, ${row.status}` };
  if (type === 'wrong_status') return { type, row, wrong: row.status === 'normal' ? pick(['high', row.lo > 0 ? 'low' : 'high']) : 'normal', correct: row.status };
  if (type === 'wrong_range') { const d = DEC[row.id] ?? 0; return { type, row, wrong: `${(row.lo * 0.8).toFixed(d)}-${(row.hi * 1.2).toFixed(d)}`, correct: row.range }; }
  if (type === 'wrong_unit') { const u = Object.keys(T[row.id].units).filter((x) => T[row.id].units[x] !== 1 && x !== '/ul'); return u.length ? { type, row, wrong: unitName(pick(u)), correct: row.unit } : null; }
  if (type === 'diagnosis') return { type, row, wrong: DIAGNOSES[row.id], correct: 'not proven by these results' };
  const d = row.value.includes('.') ? row.value.split('.')[1].length : 0; // a wrong value that keeps the same high/low label
  for (let i = 0; i < 20; i++) {
    const w = +(+row.value * (0.8 + 0.4 * rnd())).toFixed(d);
    if (Math.abs(w / row.value - 1) > 0.06 && (w < row.lo ? 'low' : w > row.hi ? 'high' : 'normal') === row.status) return { type, row, wrong: w.toFixed(d), correct: row.value };
  }
  return null;
}

const ASK = 'Check this explanation against the lab report. Return JSON with every statement that is wrong and every high or low result that was left out. Return an empty list if it is all correct.';
const TYPES = ['wrong_status', 'wrong_value', 'wrong_unit', 'wrong_range', 'left_out', 'diagnosis'];

function make(n) {
  state = 20261223; // same files every time
  const cases = [];
  while (cases.length < n) {
    const { rows, text } = makeReport();
    const plan = cases.length % 2 ? plant(TYPES[((cases.length - 1) / 2) % TYPES.length], rows) : {};
    if (!plan) continue;
    const good = explain(rows, {});
    const explanation = plan.type ? explain(rows, plan) : good;
    const errors = plan.type ? [{ type: plan.type, test: plan.row.name, ...(plan.wrong ? { said: plan.wrong } : {}), correct: plan.correct }] : [];
    cases.push({ report: text, explanation, good, errors, id: plan.row && plan.row.id });
  }
  return cases;
}

if (require.main === module) {
  const all = make(1500);
  const save = (name, rows) => fs.writeFileSync(path.join(__dirname, name), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const chat = (c) => ({ messages: [{ role: 'user', content: `${ASK}\n\nREPORT\n${c.report}\n\nEXPLANATION\n${c.explanation}` }, { role: 'assistant', content: JSON.stringify({ errors: c.errors }) }] });
  const pair = (c) => ({ prompt: `Explain these blood results in plain English.\n\n${c.report}`, chosen: c.good, rejected: c.explanation });
  save('check-train.jsonl', all.slice(0, 1200).map(chat));
  save('check-test.jsonl', all.slice(1200).map(chat));
  save('prefer-train.jsonl', all.slice(0, 1200).filter((c) => c.errors.length).map(pair));
  save('prefer-test.jsonl', all.slice(1200).filter((c) => c.errors.length).map(pair));
}
module.exports = { make };
