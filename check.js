// LabProof engine. No dependencies, no network. Works in a browser and in Node.
(function (root) {
  const node = typeof module === 'object';
  const TESTS = node ? require('./tests.js') : root.LABPROOF_TESTS;
  const MODEL = node ? require('./model.js') : root.LABPROOF_MODEL;
  const byId = Object.fromEntries(TESTS.map((t) => [t.id, t]));

  // ---------- reading text ----------

  const PER = '\\s*(?:/|per)\\s*';
  const UL = '(?:ul|mcl|microlit(?:er|re)|mm3|mmc|cubic millimet(?:er|re))';
  const DL = '(?:dl|decilit(?:er|re)|100 ?ml)';
  const L = '(?:l|lit(?:er|re))(?![a-z])';
  const ML = '(?:ml|millilit(?:er|re))';
  const UNITS = [
    ['k/ul', `(?:x ?)?10 ?(?:\\^|\\*{1,2}|e)? ?0?3 ?/ ?${UL}|(?:x ?)?10 ?(?:\\^|\\*{1,2}|e)? ?0?9 ?/ ?l|k ?/ ?${UL}|(?:thous?(?:and)?|mila|migl) ?(?:cells)?${PER}${UL}`],
    ['m/ul', `(?:x ?)?10 ?(?:\\^|\\*{1,2}|e)? ?0?6 ?/ ?${UL}|(?:x ?)?10 ?(?:\\^|\\*{1,2}|e)? ?12 ?/ ?l|(?:m|mil|mill|million|milioni) ?(?:cells)?${PER}${UL}|t/l`],
    ['ml/min', `${ML}${PER}min(?:ute)?(?:${PER}1[.,]73 ?m?(?:2|\\^2)?)?`],
    ['mmol/mol', 'mmol/mol'],
    ['miu/l', `(?:miu|mu|mui|milli-?(?:international )?units)${PER}${L}|(?:uiu|uu|uui|mciu|mcu|micro-?(?:international )?units)${PER}${ML}`],
    ['u/l', `(?:iu|ui|u|(?:international )?units)${PER}${L}`],
    ['mmol/l', `(?:mmol|mmols|millimoles?)${PER}${L}`],
    ['umol/l', `(?:umol|mcmol|micromoles?)${PER}${L}`],
    ['nmol/l', `(?:nmol|nanomoles?)${PER}${L}`],
    ['pmol/l', `(?:pmol|picomoles?)${PER}${L}`],
    ['meq/l', `(?:meq|mval|milliequivalents?)${PER}${L}`],
    ['mg/dl', `(?:mg|milligrams?)${PER}${DL}`],
    ['ug/dl', `(?:ug|mcg|micrograms?)${PER}${DL}`],
    ['ng/dl', `(?:ng|nanograms?)${PER}${DL}`],
    ['g/dl', `(?:g|gm|gr|grams?)${PER}${DL}`],
    ['ng/ml', `(?:ng|nanograms?)${PER}${ML}`],
    ['pg/ml', `(?:pg|picograms?)${PER}${ML}`],
    ['mg/l', `(?:mg|milligrams?)${PER}${L}`],
    ['ug/l', `(?:ug|mcg|micrograms?)${PER}${L}`],
    ['ng/l', `(?:ng|nanograms?)${PER}${L}`],
    ['g/l', `(?:g|gm|gr|grams?)${PER}${L}`],
    ['l/l', 'l/l'],
    ['/ul', `(?:cells|cellule)?${PER}${UL}`],
    ['pg', 'pg(?:/cell)?|picograms?'],
    ['fl', 'fl|femtolit(?:er|re)s?'],
    ['um3', 'um3'],
    ['%', '%|percent'],
  ];
  const unitRe = new RegExp(UNITS.map(([, r]) => `(?<![a-z])(${r})(?![a-z0-9])`).join('|'), 'g');
  const MARK = 0xe000; // each unit becomes one private character, so "x10^3" is never read as a number
  const isUnit = (c) => c >= '\ue000' && c <= '\ue0ff';
  const unitOf = (c) => UNITS[c.charCodeAt(0) - MARK][0];

  function plain(s) {
    return s.normalize('NFKC').replace(/[µμ]/g, 'u').replace(/×/g, 'x').replace(/(?<=\d)·(?=\d)/g, '.').replace(/[‐‑‒–—−]/g, (c) => (c === '—' ? ' — ' : '-')).replace(/[’‘]/g, "'");
  }
  function markUnits(s) {
    return s.toLowerCase().replace(unitRe, (...m) => String.fromCharCode(MARK + m.slice(1, UNITS.length + 1).findIndex((x) => x !== undefined)));
  }

  // "2,5" is a decimal in Italian and "250,000" is a thousand in English. Decide once per text.
  // "0,005" is always a decimal, because no thousand starts with 0.
  const commaDecimal = (s) => /(?<![\d.,])0,\d/.test(s) || /\d,\d{1,2}(?!\d)/.test(s.replace(/\d{1,3}(,\d{3})+/g, '')) && !/\d,\d{3}\.\d/.test(s);
  function number(s, comma) {
    s = s.replace(/[.,]+$/, '');
    if (comma) return parseFloat(/^\d{1,3}(\.\d{3})+(,|$)/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(',', '.'));
    return parseFloat(/^\d{1,3}(,\d{3})+(\.|$)/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.'));
  }
  const decimals = (s) => ((s.replace(/[.,]+$/, '').match(/[.,](\d{1,2})$/) || [])[1] || '').length;
  const NUM = '\\d+(?:[.,]\\d+)*';

  const NAMES = TESTS.flatMap((t) => t.aka.map((a) => [a, t.id])).sort((a, b) => b[0].length - a[0].length);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nameRe = new RegExp(`(?<![\\p{L}\\d])(${NAMES.map(([a]) => esc(a).replace(/[ -]/g, '[\\s-]+')).join('|')})(?![\\p{L}\\d])`, 'giu');
  const nameId = Object.fromEntries(NAMES.map(([a, id]) => [a.replace(/[ -]+/g, ' '), id]));
  const findNames = (s) => [...s.matchAll(nameRe)].map((m) => ({ id: nameId[m[0].toLowerCase().replace(/[\s-]+/g, ' ')], text: m[0], at: m.index, end: m.index + m[0].length })).filter((n) => n.text !== 'mg'); // "mg" is milligrams, "Mg" is magnesium

  // ---------- agent 1: the reader ----------

  const DIFF = ['neut', 'lymph', 'mono', 'eos', 'baso'];
  const FLAG = /(?<![a-z])(hh|ll|h|l|high|low|alto|basso)(?![a-z])(?! risk)|[↑↓]/;

  function readRow(name, text, comma, raw) {
    let id = name.id;
    const absolute = /\babs(?:olute)?\b|#/i.test(raw);
    let s = markUnits(text).replace(/(?<![\d.,])(\d{1,3}) 000(?![\d.,])/g, '$1000').replace(/\b25[\s-]*(?:oh|hydroxy)\w*/g, ' ').replace(/\d{4}-\d\d-\d\d|\d{1,2}[/.]\d{1,2}[/.]\d{2,4}|\b\d{1,2}:\d\d\b/g, ' ');
    const unitChar = [...s].find(isUnit);
    let unit = unitChar ? unitOf(unitChar) : null;
    let lo = -Infinity, hi = Infinity, printed = false;
    const range = s.match(new RegExp(`(${NUM})[\\s\ue000-\ue0ff]*(?:-|\\bto\\b|\\ba\\b)\\s*(${NUM})`));
    if (range) {
      lo = number(range[1], comma); hi = number(range[2], comma); printed = lo < hi;
      s = s.slice(0, range.index) + ' \n ' + s.slice(range.index + range[0].length);
    }
    const v = s.match(new RegExp(`(<=|>=|[<>≤≥])?\\s*(${NUM})`));
    if (!v) return null;
    const rest = s.slice(v.index + v[0].length);
    if (!printed) {
      const limit = rest.match(new RegExp(`(<=|>=|[<>≤≥]|up to|fino a)\\s*(${NUM})`));
      if (limit) { printed = true; if (/[>≥]/.test(limit[1])) lo = number(limit[2], comma); else { lo = 0; hi = number(limit[2], comma); } }
    }
    const flag = (rest.match(FLAG) || [])[0];
    // Bare numbers left over may be another date's result, and nothing says which one is current.
    // A number after a word ("Plt 330, Fe 28") belongs to something that was not read.
    const others = [];
    let extra = null;
    for (const m of rest.matchAll(new RegExp(`(?<![\\d.,/])${NUM}`, 'g'))) {
      const before = rest.slice(0, m.index);
      if (/(?:[<>≤≥]=?|up to|fino a|[-/])\s*$/.test(before) || /^\s*(?:-|h\b|hours?|days?|weeks?|months?|years?)/.test(rest.slice(m.index + m[0].length))) continue;
      const words = before.replace(/up to|fino a/g, ' ').match(/\p{L}{2,}/gu);
      if (!words && !/^0\d$/.test(m[0])) others.push(number(m[0], comma)); // "01" at the end is a lab code
      else if (words && !extra && !/\b(?:ref\w*|normal\w*|range|limits?|target|goal|optimal|desirable|risk|prev\w*|prior|last|age|low|high)\b/.test(before)) extra = raw.trim().slice(Math.max(0, raw.trim().toLowerCase().indexOf(words[0])));
    }
    const value = number(v[2], comma);
    if (DIFF.includes(id)) {
      const a = byId[id + '_abs'];
      if (unit === 'k/ul' || unit === '/ul' || (!unit && (absolute || (printed && hi < Math.sqrt(a.ref[1] * byId[id].ref[1]))))) id += '_abs';
    }
    const test = byId[id];
    if (unit === 'g/l' && test.unit === 'k/ul') unit = 'k/ul'; // "G/L" is giga per litre for cell counts
    return { id, name: test.name, value, text: v[2].replace(/[.,]+$/, ''), decimals: decimals(v[2]), comp: v[1] ? (/[<≤]/.test(v[1]) ? '<' : '>') : '', unit,
      ref: printed ? [lo, hi] : null, flag: flag ? (/^h|alto|↑/.test(flag) ? 'high' : 'low') : null, others, extra, raw: raw.trim() };
  }

  const convert = (test, value, unit) => {
    if (!unit || unit === test.unit) return value;
    if (test.id === 'a1c' && unit === 'mmol/mol') return value * 0.09148 + 2.152; // IFCC to NGSP
    return test.units[unit] ? value * test.units[unit] : NaN;
  };
  const inside = (v, [lo, hi]) => v >= lo && v <= hi;

  // Sex and age, from lines without results or from the start of a line like "62F Na 138, K 4.2"
  function readPerson(text) {
    const SEX = '(female|male|woman|man|femmina|maschio|donna|uomo|f|m)';
    const A = '(\\d{1,3})', B = '(?![\\p{L}\\d.,])(?!,\\d)';
    const re = (r) => new RegExp(r, 'iu');
    let sex = null, age = null;
    for (const line of text.split(/\r?\n/)) {
      const names = findNames(line);
      const s = names.length ? line.slice(0, names[0].at) : line;
      const w = s.match(re(`(?<!\\p{L})(?:sex|gender|sesso)(?!\\p{L})\\W*${SEX}(?!\\p{L})`)) || s.match(re(`(?<![\\p{L}\\d])${SEX}(?!\\p{L})`)) || s.match(re(`(?<![\\p{L}\\d])\\d{1,3} ?(?:y\\/?o?)?[ /]*${SEX}(?!\\p{L})`));
      const y = s.match(re(`(?<!\\p{L})(?:age|aged|et[a\u00e0])(?!\\p{L})\\W*${A}`)) || s.match(re(`(?<![\\d.,])${A}[ -]*(?:y\\/?o?|yrs?|years?|anni)(?!\\p{L})`))
        || s.match(re(`(?<![\\p{L}\\d])${SEX}[ ,/-]{0,3}${A}(?!\\d)`)) || s.match(re(`^\\W*${A}[ /]*${SEX}(?!\\p{L})`));
      if (!sex && w) sex = /^(f|w|d)/i.test(w[1]) ? 'f' : 'm';
      if (age === null && y) { const n = +y.slice(1).find((x) => /^\d+$/.test(x)); if (n <= 120) age = n; }
    }
    return { sex, age };
  }

  // A line with a word and then a number that is not only about the patient, the date or the paperwork
  function looksLikeResult(s) {
    if (/^\s*(?:dr|report|room|ward|bed)\b|\b(?:date|dob|born|collected|received|reported|printed|page|phone|tel|fax|id|mrn|order|accession|data|nato|nata|pagina|telefono)\b/i.test(s) && !/\d.*(?:%|[a-z]\/[a-z])/i.test(s)) return false;
    const SEX = '(?:female|male|woman|man|femmina|maschio|donna|uomo|f|m)', AGE = '(?:age|aged|et[a\u00e0]|anni|years?|yrs?|y\\/?o?)';
    const rest = markUnits(s).replace(/\d{4}-\d\d-\d\d|\d{1,2}[/.]\d{1,2}[/.]\d{2,4}|\b\d{1,2}:\d\d\b/g, ' ')
      .replace(new RegExp(`(?<!\\p{L})(?:${SEX}|${AGE})[^\\p{L}\\d]*(?:${AGE}[^\\p{L}\\d]*)?\\d{1,3}(?![\\d.,]*\\d|\\s*[\ue000-\ue0ff])`, 'gu'), ' ')
      .replace(new RegExp(`(?<![\\d.,])\\d{1,3}[^\\p{L}\\d]*(?:${AGE}|${SEX}|hours?|h|days?|weeks?|months?)(?!\\p{L})`, 'gu'), ' ');
    const word = /\p{L}{2,}.*\p{Nd}/u.test(rest);
    // After "Female, 74" a number is often a dose or a date, so ask for a unit such as mg/dL too.
    return word && (rest.match(/\p{Nd}+/gu).length === s.match(/\p{Nd}+/gu).length || /\d\s*[\ue000-\ue0ff]/.test(rest));
  }

  function readReport(text) {
    const clean = plain(text);
    const comma = commaDecimal(clean);
    const { sex, age } = readPerson(clean);

    // One piece of text per result: a line, part of a line, or a name with its numbers on the lines below.
    const pieces = [];
    let open = null;
    const unread = [];
    const named = []; // lines that name a known test, to check later that each one gave a result
    for (const line of clean.split(/\r?\n/)) {
      const s = line.replace(/[|\t;]/g, '  ').replace(/\*\*/g, '');
      if (!s.trim()) continue;
      const names = findNames(s);
      const digits = /\p{Nd}/u.test(s);
      const real = names.filter((n) => !(['k', 'mg'].includes(n.id) && /^ ?\/ ?(?:u|mc|mm|d?l)/i.test(s.slice(n.end)))); // the K in "K/uL" is not potassium
      if (real.length && (digits || !/stud|panel|profil|screen/i.test(s))) named.push({ line: line.trim(), names: real, digits });
      const starts = names.length && /^[^\p{L}\d]*(?:(?:\d{1,2}[.)]|\d{1,5}-\d)\s+)?(?:(?:s|p|b|fs|fp|serum|plasma|blood|sangue|siero|absolute|abs|total|fasting|random|corrected|adjusted)\W*)?$/iu.test(s.slice(0, names[0].at));
      const inLine = names.filter((n, i) => i === 0 || (/\d/.test(s.slice(names[i - 1].end, n.at)) && /^\s*(?:count|level)?\s*[:=]?\s*[<>]?\s*\d/i.test(s.slice(n.end))));
      if (starts || inLine.length > 1) {
        if (open) pieces.push(open);
        open = null;
        inLine.forEach((n, i) => {
          // "Hemoglobin (Hgb) 10.2": skip further names that come before the number
          let from = n.end;
          for (const other of names) if (other.at >= from && !/\d/.test(s.slice(from, other.at)) && !(inLine[i + 1] && other.at >= inLine[i + 1].at)) from = other.end;
          const piece = { name: n, text: s.slice(from, inLine[i + 1] ? inLine[i + 1].at : undefined), raw: s.slice(n.at, inLine[i + 1] ? inLine[i + 1].at : undefined) };
          if (/\d/.test(piece.text)) pieces.push(piece); else open = piece;
        });
      } else if (open && !/\p{L}{4,}/u.test(markUnits(s).replace(/high|normal|range|cells/gi, ''))) {
        open.text += '  ' + s; open.raw += ' ' + s.trim();
      } else {
        if (open && /\d/.test(open.text)) pieces.push(open);
        open = null;
        if (looksLikeResult(s)) unread.push(line.trim());
      }
    }
    if (open && /\d/.test(open.text)) pieces.push(open);

    const rows = [];
    for (const p of pieces) {
      if (byId[p.name.id].skip) continue;
      const row = readRow(p.name, p.text, comma, p.raw);
      if (row && !rows.some((r) => r.id === row.id && r.value === row.value)) rows.push(row);
      if (row && row.extra) unread.push(row.extra);
    }
    // A test that is named but gave no result must not disappear without a word.
    const got = (id) => rows.some((r) => r.id === id || r.id === id + '_abs');
    for (const { line, names, digits } of named) {
      if (!unread.includes(line) && names.some((n) => (byId[n.id].skip ? digits : !got(n.id)))) unread.push(line);
    }
    const report = { rows, sex, age, unread, comma };
    for (const r of rows) judge(r, report);
    return report;
  }

  // Works out the value in the internal unit, and whether it is high, low or normal.
  function judge(r, { sex, age }) {
    const t = byId[r.id];
    r.std = convert(t, r.value, r.unit);
    if (!r.unit && !inside(r.value, t.ok)) {
      const guess = Object.keys(t.units).filter((u) => inside(convert(t, r.value, u), t.ok));
      if (guess.length) { r.std = convert(t, r.value, guess[0]); r.unitGuess = guess[0]; }
    }
    const v = r.value + (r.comp === '<' ? -1e-9 : r.comp === '>' ? 1e-9 : 0);
    const place = (x, [lo, hi]) => (x < lo ? 'low' : x > hi ? 'high' : 'normal');
    r.status = null;
    if (r.ref) { r.status = place(v, r.ref); r.from = 'report'; }
    // Two results on one line: if the choice matters, say so instead of picking one.
    const fits = (x) => inside(convert(t, x, r.unit), t.ok);
    if (fits(r.value)) r.others = r.others.filter(fits);
    if (r.others.length) {
      const label = (x) => (r.ref ? place(x, r.ref) : place(convert(t, x, r.unit), t.ref || t[sex] || t.m));
      const danger = (x) => Boolean(t.crit) && (convert(t, x, r.unit) <= t.crit[0] || convert(t, x, r.unit) >= t.crit[1]);
      r.unclear = r.others.some((x) => label(x) !== label(v) || danger(x) !== danger(r.value));
      if (r.others.some((x) => label(x) !== label(v))) { r.status = null; return; }
    }
    if (r.ref) return;
    if (r.flag) { r.status = r.flag; r.from = 'flag'; return; } // no range printed, but the lab marked it
    if (age !== null && age < 18) return; // the built-in ranges are for adults
    const refs = t.m ? (sex ? [t[sex]] : [t.m, t.f]) : [t.ref];
    const all = new Set(refs.map((ref) => place(r.std, ref)));
    if (Number.isNaN(r.std) || all.size > 1) return;
    r.status = [...all][0]; r.from = 'typical';
    r.typical = refs.length === 1 ? refs[0] : null;
    // Labs differ, so a value within 5% of a typical limit is not used to call anyone wrong.
    r.near = refs.some((ref) => ref.some((x) => Number.isFinite(x) && Math.abs(r.std - x) <= Math.max(0.05 * x, 1e-9)));
  }

  // ---------- agents 2 to 5: units, limits, arithmetic, sample ----------

  const show = (r) => `${r.comp}${r.text}${r.unit ? ' ' + unitName(r.unit) : ''}`;
  const NICE = { 'k/ul': '×10³/µL', 'm/ul': '×10⁶/µL', '/ul': '/µL', 'umol/l': 'µmol/L', 'ug/dl': 'µg/dL', 'ug/l': 'µg/L', 'ml/min': 'mL/min', 'miu/l': 'mIU/L', 'meq/l': 'mEq/L', 'u/l': 'U/L', fl: 'fL', um3: 'µm³' };
  const unitName = (u) => NICE[u] || u.replace(/\/(d?)l$/, '/$1L').replace('/ml', '/mL');
  const rangeText = ([lo, hi]) => (hi === Infinity ? `≥${lo}` : lo <= 0 ? `≤${hi}` : `${lo}–${hi}`);

  function readerAgent({ rows }) {
    const out = [];
    for (const r of rows.filter((x) => x.unclear)) {
      const c = byId[r.id].crit, all = [r.value, ...r.others];
      const danger = c && all.map((x) => convert(byId[r.id], x, r.unit)).some((x) => inside(x, byId[r.id].ok) && (x <= c[0] || x >= c[1]));
      out.push({ agent: 'reader', level: danger ? 'urgent' : 'warn', tests: [r.id], text: `${r.name} has more than one number on its line (${all.join(', ')}), and LabProof cannot tell which is the current result. Keep only the newest one, write its range like 3.5-5.0, and check again.${danger ? ' One of them is at a level many labs phone through at once. If it is the newest, contact a clinician or urgent care now.' : ''}` });
    }
    for (const id of new Set(rows.map((r) => r.id))) {
      const same = rows.filter((r) => r.id === id);
      if (new Set(same.map((r) => r.status)).size > 1) out.push({ agent: 'reader', level: 'warn', tests: [id], text: `${same[0].name} appears more than once with different labels (${same.map(show).join(', ')}). An explanation that matches either one is accepted, so keep only the newest result and check again.` });
    }
    return out;
  }

  function unitAgent({ rows }) {
    const out = [];
    for (const r of rows) {
      const t = byId[r.id];
      if (Number.isNaN(r.std)) {
        out.push({ agent: 'units', level: 'warn', tests: [r.id], text: `${r.name} is printed in ${unitName(r.unit)}, which is not a usual unit for it.` });
      } else if (!inside(r.std, t.ok)) {
        const fix = [t.unit, ...Object.keys(t.units)].filter((u) => u !== r.unit && inside(convert(t, r.value, u), t.ok));
        out.push({ agent: 'units', level: 'warn', tests: [r.id], text: `${r.name} ${show(r)} is outside what is physically likely. Check for a typing or unit mistake${fix.length ? `; the number would fit ${unitName(fix[0])}` : ''}.` });
      }
    }
    return out;
  }

  function limitAgent({ rows }) {
    const out = [];
    for (const r of rows) {
      const c = byId[r.id].crit;
      if (c && !r.unclear && inside(r.std, byId[r.id].ok) && (r.std <= c[0] || r.std >= c[1])) {
        r.critical = true;
        out.push({ agent: 'limits', level: 'urgent', tests: [r.id], text: `${r.name} ${show(r)} is at a level many labs phone through at once (average US limits: ${c[0]} and ${c[1]} ${unitName(byId[r.id].unit)}). Contact a clinician or urgent care now.` });
      }
      if (r.flag && r.ref && !r.unclear && r.flag !== r.status) {
        out.push({ agent: 'limits', level: 'warn', tests: [r.id], text: `${r.name} is flagged ${r.flag}, but ${show(r)} is ${r.status} by the printed range ${rangeText(r.ref)}.` });
      }
    }
    return out;
  }

  function mathAgent({ rows }) {
    const g = (id) => { const r = rows.find((x) => x.id === id); return r && !r.comp && inside(r.std, byId[id].ok) ? r.std : undefined; };
    const out = [];
    const test = (ids, expected, got, tolerance, formula) => {
      if (ids.some((id) => g(id) === undefined)) return;
      const e = expected(...ids.map(g)), v = got(...ids.map(g));
      if (Math.abs(e - v) > tolerance(e)) out.push({ agent: 'math', level: 'warn', tests: ids, text: `${formula} should give about ${e.toFixed(1)}, but the report says ${v.toFixed(1)}. One of these numbers may be wrong.` });
    };
    const pct = (p) => (e) => Math.abs(e) * p;
    test(['rbc', 'mcv', 'hct'], (r, m) => (r * m) / 10, (r, m, h) => h, pct(0.07), 'Hematocrit = red cells × MCV ÷ 10');
    test(['hb', 'rbc', 'mch'], (h, r) => (h * 10) / r, (h, r, m) => m, pct(0.07), 'MCH = hemoglobin × 10 ÷ red cells');
    test(['hb', 'hct', 'mchc'], (h, c) => (h * 100) / c, (h, c, m) => m, pct(0.07), 'MCHC = hemoglobin × 100 ÷ hematocrit');
    test(DIFF, () => 100, (...a) => a.reduce((x, y) => x + y), () => 6, 'White cell percentages');
    test(['wbc', ...DIFF.map((d) => d + '_abs')], (w) => w, (w, ...a) => a.reduce((x, y) => x + y), (e) => Math.max(0.5, e * 0.1), 'White cell types added together');
    test(['tp', 'alb', 'glob'], (t, a) => t - a, (t, a, x) => x, () => 0.25, 'Globulin = total protein − albumin');
    if (g('tg') < 400) test(['chol', 'hdl', 'tg', 'ldl'], (c, h, t) => c - h - t / 5, (c, h, t, l) => l, (e) => Math.max(20, e * 0.2), 'LDL = total − HDL − triglycerides ÷ 5');
    if (g('dbil') > g('tbil') + 0.05) out.push({ agent: 'math', level: 'warn', tests: ['dbil', 'tbil'], text: 'Direct bilirubin is higher than total bilirubin, which cannot be true.' });
    const gap = g('na') - g('cl') - g('hco3');
    if (gap < 1 || gap > 30) out.push({ agent: 'math', level: 'warn', tests: ['na', 'cl', 'hco3'], text: `The anion gap (sodium − chloride − bicarbonate) is ${gap.toFixed(0)}. That is very unusual, so check the numbers and, if they are right, the patient.` });
    return out;
  }

  function fluidScore(x) {
    const z = x.map((v, i) => ((MODEL.log[i] ? Math.log(Math.max(v, 0.05)) : v) - MODEL.mean[i]) / MODEL.std[i]);
    const [w1, b1, w2, b2] = MODEL.w;
    const h = b1.map((b, j) => Math.tanh(z.reduce((s, v, i) => s + v * w1[i][j], b)));
    const o = b2.map((b, k) => h.reduce((s, v, j) => s + v * w2[j][k], b));
    const top = Math.max(...o), e = o.map((v) => Math.exp(v - top)), sum = e.reduce((a, b) => a + b);
    return { score: 1 - e[0] / sum, fluid: MODEL.classes[1 + e.slice(1).indexOf(Math.max(...e.slice(1)))] };
  }

  function sampleAgent({ rows }) {
    const g = (id) => { const r = rows.find((x) => x.id === id); return r && inside(r.std, byId[id].ok) ? r.std : undefined; };
    const out = [];
    const edta = g('k') > 5.5 && g('ca') < 8;
    if (edta) out.push({ agent: 'sample', level: 'warn', tests: ['k', 'ca', ...(g('alp') < 25 ? ['alp'] : [])], text: 'High potassium with low calcium can mean the blood touched the additive (EDTA) of a purple-top tube. It can also be real, for example in kidney failure. Ask the lab whether the sample should be repeated.' });
    else if (g('k') > 5.5) out.push({ agent: 'sample', level: 'info', tests: ['k'], text: 'Potassium can read falsely high if red cells broke during the blood draw (hemolysis). The lab can tell you whether the sample was hemolyzed.' });
    if (g('mchc') > 37) out.push({ agent: 'sample', level: 'warn', tests: ['mchc'], text: 'An MCHC above 37 is often a measuring problem (cold agglutinins, fatty or hemolyzed sample). Ask the lab.' });
    const bun = g('bun') ?? (g('urea') === undefined ? undefined : g('urea') / 2.14);
    const x = MODEL.order.map((id) => (id === 'bun' ? bun : g(id)));
    if (x.every((v) => v !== undefined)) {
      const { score, fluid } = fluidScore(x);
      if (score > MODEL.threshold) out.push({ agent: 'sample', level: 'warn', tests: MODEL.order, score, text: `The pattern of salts, sugar and calcium looks like blood mixed with IV fluid (closest match: ${fluid.replace('_', ' + ').replace('ringer', "Ringer's lactate")}). Real illness can look the same. If blood was drawn near a drip, ask about repeating it.` });
    }
    return out;
  }

  function checkReport(report) {
    return [readerAgent, unitAgent, limitAgent, mathAgent, sampleAgent].flatMap((agent) => agent(report));
  }

  // ---------- agent 6: the explanation checker ----------

  const COVER = [ // plain-language phrases that count as mentioning a test
    [/(?:high|raised|elevated|increased|abnormal) liver (?:enzymes?|tests?|markers?|numbers)|liver (?:enzymes?|tests?|markers?|numbers)\b[^.\n]{0,40}\b(?:high|raised|elevated|above|up|abnormal|increased)\b/i, ['alt', 'ast', 'alp', 'ggt', 'tbil']],
    [/kidney (?:function|tests?|markers?|numbers|filter\w*)\b[^.\n]{0,40}\b(?:high|low|lower|raised|elevated|reduced|decreased|below|abnormal|down)\b|(?:reduced|decreased|lower|abnormal|low) kidney (?:function|tests?|filter\w*)|filtration/i, ['creat', 'egfr', 'bun', 'urea']],
    [/thyroid/i, ['tsh', 'ft4']], [/inflammation|inflammatory/i, ['crp']],
    [/red (?:blood )?cells? (?:size|look|that are|(?:are|were) (?:a (?:bit|little) |slightly |somewhat )?(?:small|large|big|pale))|(?:smaller|larger|bigger) (?:than (?:normal|usual|average) )?red|(?:small|large) red/i, ['mcv', 'mch', 'mchc', 'rdw']],
    [/average blood (?:sugar|glucose)|(?:three|3|two to three|2-3)[ -]months?/i, ['a1c']], [/blood sugar/i, ['glu', 'a1c']],
    [/bad cholesterol|"bad"/i, ['ldl']], [/good cholesterol|"good"/i, ['hdl']], [/blood fats?|lipids?/i, ['tg', 'chol', 'ldl']],
    [/red (?:blood )?cell (?:indices|measurements|numbers)/i, ['hb', 'hct', 'rbc', 'mcv', 'mch', 'mchc', 'rdw']],
    [/infection-fighting/i, ['wbc', 'neut']], [/clotting (?:cells|time)|blood thinner/i, ['plt', 'inr']],
  ];
  const DISEASE = /(?:iron[- ]deficiency|pernicious|b12[- ]deficiency)?\s*an(?:a)?emia|(?:pre-?|type [12] )?diabet(?:es|ic)|hyp(?:o|er)thyroidism|(?:chronic )?kidney (?:disease|failure|injury)|liver (?:disease|failure|damage)|hepatitis|cirrhosis|fatty liver|gout|leuk(?:a)?emia|lymphoma|(?:multiple )?myeloma|cancer|(?:bacterial |viral )?infection|(?:iron|vitamin [bd]\d*|folate) deficiency|thalass(?:a)?emia|heart disease|h(?:a)?emochromatosis|pancreatitis|hyperlipid(?:a)?emia|hypercholesterol(?:a)?emia|metabolic syndrome|gallstones|gilbert'?s syndrome|hashimoto|graves'?(?: disease)?|celiac|rhabdomyolysis|autoimmune disease|hyperparathyroidism/i;
  const DISEASE_END = '(?![\\w-])';
  const HEDGE = /\b(?:may|might|could|can|possibl[ey]|suggests?|if|whether|likely|consistent with|sometimes|often|ask|rule out|check for|risk|not|no|n't|doesn't|isn't|don't|before|unless|would|signs? of|concern|family history|point(?:s|ing)? to|seen (?:in|with)|common in|people with|screen|threshold|range for|criteria|known|already|history|usually|commonly|typically|called|such as|cause of|enough for)\b|n't\b|\?/i;
  const URGENT = /urgent|emergency|right away|immediately|as soon as possible|same[- ]day|without delay|call (?:your|a|the) (?:doctor|clinic)|\b(?:call|dial|phone|ring)\s+(?:911|112|999)\b|promptly|\bER\b|A&E|\b(?:call|see|contact|phone|ring|visit|go|get|seek|speak|talk|doctor|clinic|hospital|care|help|attention|checked|seen|repeated)\b[^.;:]{0,60}\btoday\b|\btoday\b[^.;:]{0,30}\b(?:call|see|contact|go to|seek)\b/gi;
  // "This is not an emergency" is the opposite of urgent advice, but "do not wait, call today" is urgent.
  function saysUrgent(text) {
    return sentences(text).some(({ text: s }) => [...s.matchAll(URGENT)].some((m) => {
      const clause = s.slice(0, m.index).split(/[.;:,—]|\b(?:but|and)\b/).pop();
      return !/\bnon-?\s*$/i.test(clause) && (!/\b(?:not|no|never|nothing|without|isn't|rather than|instead of|far from|hardly)\b|n't\b/i.test(clause) || /(?:not|never|n't)\s+(?:wait|delay|hesitate|ignore|postpone|put|leave|skip|sit)\b/i.test(clause));
    }));
  }

  // "Within the normal range" and friends become one word, so "normal" inside them is not read twice.
  function markStatus(s) {
    const lim = "(?:the |your |its |this |that |our |their |a |lab'?s? |laboratory'?s? |report'?s? |printed |listed |usual |typical |standard |expected |healthy |normal |reference |adult |upper |lower |end |edge |limit |cutoff |top |bottom |of |women'?s? |men'?s? |female |male )*(?:range|limits?|normal|cutoff|interval|end|edge|average)";
    const own = "(?:the |your |its |their |this |that |lab'?s? |laboratory'?s? |report'?s? |printed |listed |usual |typical |normal |reference |respective )*";
    return s
      // "Your potassium is fine" says normal. Not after "high" or a limit, as in "HDL is high, which is good" or "under 5 is fine".
      .replace(/^(?!(?:this|that|it|these|those|they)\b)((?:(?!\b(?:high|higher|low|lower|above|below|over|under|elevated|raised|increased|decreased|reduced|less|more|up to)\b).)*?\b(?:(?:is|are|was|were|looks?|seems?)\s+|(?<=\p{L}):\s*)(?:(?:all|both|also|just|perfectly|completely|totally|absolutely|entirely) )*)(?:fine|good|great|ok|okay|healthy|excellent)(?=\s*(?:$|[.,;:!)—]))/u, '$1‹fine›')
      .replace(new RegExp(`\\b(?:under|below|beneath|less than|lower than|within) ${own}(?:upper )?(?:limits?|cut-?offs?|maximum|ceiling)\\b`, 'g'), (m) => '‹not high›'.padEnd(m.length, ' '))
      .replace(new RegExp(`\\b(?:above|over) ${own}(?:lower limits?|minimum|floor)\\b`, 'g'), (m) => '‹not low›'.padEnd(m.length, ' '))
      .replace(/\b(?:above|over|below|under|beyond|past|short of)\s+(?:the |your |a )?(?:\w+ )?(?:ideal|optimal|optimum|target|desirable|goal|recommended)\b/g, (m) => '‹skip›'.padEnd(m.length, ' '))
      .replace(new RegExp(`\\b(?:at|near|close to|towards?|on|in|around|just at)\\s+(?:the )?(?:very )?(?:high|higher|upper|top|low|lower|bottom)(?:er|most)?[ -](?:end|side|limit|edge|part|half|third) (?:of )?${lim}`, 'g'), (m) => (/limit|edge/.test(m) ? '‹skip›' : '‹normal›').padEnd(m.length, ' '))
      .replace(/\b(?:at|on|toward|towards|near) the (?:very )?(?:high|low|higher|lower|upper) (?:end|side)\b/g, (m) => '‹skip›'.padEnd(m.length, ' '))
      .replace(/\b(?:high|low|upper|lower)[ -]normal\b/g, (m) => '‹normal›'.padEnd(m.length, ' '))
      .replace(new RegExp(`\\b(?:above|over|exceeds?|exceeding|higher than|greater than|beyond|past) ${lim}`, 'g'), (m) => '‹high›'.padEnd(m.length, ' '))
      .replace(new RegExp(`\\b(?:below|under|lower than|less than|beneath|short of) ${lim}`, 'g'), (m) => '‹low›'.padEnd(m.length, ' '))
      .replace(new RegExp(`\\b(?:outside|out of) (?:of )?${lim}`, 'g'), (m) => '‹abnormal›'.padEnd(m.length, ' '))
      .replace(new RegExp(`\\b(?:within|in|inside|well within) ${lim}`, 'g'), (m) => '‹normal›'.padEnd(m.length, ' '))
      .replace(/\b(?:normal|reference|usual|typical|expected|standard|healthy)\s*(?:adult )?(?:range|limits?|interval|values?|levels?)?\s*(?:for \w+ )?(?:is|are|:|=|of|being|runs?|\(|-)?\s*(?=(?:about |around |roughly |between |under |over |below |above |less than |up to |at least |[<>≤≥(~])?\s*\d)/g, (m) => '‹range›'.padEnd(m.length, ' '))
      .replace(/\b(?:the|a|your|its) (?:normal|reference|usual) (?:range|limits?|interval)\b/g, (m) => '‹range›'.padEnd(m.length, ' '));
  }
  const STATUS = /‹(high|low|normal|fine|abnormal|not high|not low)›|\b(high|higher|elevated|raised|increased|low|lower|decreased|reduced|normal|abnormal|unremarkable|in range|on target)\b/g;
  const KIND = { higher: 'high', elevated: 'high', raised: 'high', increased: 'high', lower: 'low', decreased: 'low', reduced: 'low', unremarkable: 'normal', 'in range': 'normal', 'on target': 'normal' };
  const GENERAL = /\b(?:if|when|whenever|whether|unless|can|may|might|could|would|should|sometimes|often|usually|typically|tends?|people|someone|to (?:be|become|get|keep|bring|make)|used to|than|rather|instead|wants?)\b/;

  function statusClaims(s, names) {
    const claims = [];
    const groups = [];
    for (const n of names) {
      const last = groups[groups.length - 1];
      const between = last && s.slice(last.end, n.at).replace(/\([^)]*\)/g, ' ').replace(new RegExp(`[<>~]?\\s*${NUM}[\\s\ue000-\ue0ff]*`, 'g'), ' ');
      if (last && /^(?:[\s,/&:]|\b(?:and|or|nor|as well as|plus|both|your|the|levels?|counts?|results?|total|at|of|is|was|were)\b)*$/.test(between) && !/\b(?:is|was|were)\b.*\S/.test(between)) { last.ids.push(n.id); last.end = n.end; } else groups.push({ ids: [n.id], at: n.at, end: n.end });
    }
    for (const m of s.matchAll(STATUS)) {
      const kind = m[1] === 'fine' ? 'normal' : m[1] || KIND[m[2]] || m[2];
      const at = m.index, end = at + m[0].length;
      const after = s.slice(end), before = s.slice(0, at);
      if (/\b(?:if|when|whenever|unless|whether)\b[^,.;]*$/.test(before)) continue; // "if your potassium is low..."
      if (/\bthan (?:is |the |what is )?$/.test(before)) continue; // "larger than normal"
      if (/\bwants? [^,.;]*$/.test(before)) continue; // "your doctor may want it lower"
      if (/\b(?:everything|anything|nothing|all the|the rest|the others?)\b[^,.;]*$/.test(before) && !groups.some((g) => g.at >= before.search(/\b(?:everything|anything|nothing|all the|the rest|the others?)\b[^,.;]*$/) && g.end <= at)) continue; // "everything else is normal"
      if (/^\s*on\b/.test(after) && kind === 'low') continue; // "low on fluids"
      if (/\b(?:function|filter\w*|reserve|clearance)\b[^,.;:]*$/.test(before) && !groups.some((g) => g.end <= at && g.end >= at - 40)) continue; // "kidney function is reduced: creatinine 104"
      if (!m[1]) {
        if (kind === 'normal' && !/^\s*(?:$|[.,;:)!—\-|]|(?:and|or|but|for|with|at|so|too|as|here|today|which|results?|levels?|values?|readings?|overall|right|in|on|this|while|although|though|except|size|sized)\b|(?:your |the )?$)/.test(after) && !groups.some((g) => g.at >= end && /^\s*(?:\w+\s+){0,1}$/.test(s.slice(end, g.at)))) continue;
        if (kind === 'normal' && /^[ -]*(?:in )?sized?\b/.test(after)) continue; // cell size, handled by sizeClaims
        if (/^[\s-]*(?:in |blood pressure|fib(?:er|re)|risk|quality|intensity|fat|salt|sodium diet|protein|dose|sugar diet|carb|impact|grade|back|energy|mood|fever|water|iron stores|thirst|urination|intake|need|production|absorption|enough|blood flow)/.test(after)) continue;
        if (/^(?:higher|lower)$/.test(m[2]) && !/^\s*(?:$|[.,;)]|than (?:normal|usual|expected|average|typical|it should|the))/.test(after)) continue;
        if (/\b(?:to|help|and|or)\s*$/.test(before) && /^(?:lower|reduced)$/.test(m[2])) continue;
      }
      // An adjective right before a test ("low hemoglobin"), or a heading ("High: LDL, ALT")
      const next = groups.find((g) => g.at >= end);
      const gap = next && s.slice(end, next.at);
      const prev = [...groups].reverse().find((g) => g.end <= at);
      const link = prev && s.slice(prev.end, at);
      const attributive = next && /^\s*(?:(?:levels? of|your|the|total|blood|serum|liver|enzymes?|fasting|readings? for|amounts? of|result for|\()\s*)*$/.test(gap);
      if (attributive && kind === 'normal' && /^\s*(?:levels?|values?)?\s*(?:is|are|runs?|falls?|:)\s*(?:about |between |under |over |below |above |less than |up to |at least |usually )?[<>≤≥]?\s*\d/.test(s.slice(next.end))) continue; // "normal potassium is 3.5 to 5"
      if (attributive && /\b(?:people|patients|worry|anyone|most|many|everyone)\b[^,.;]*$/.test(before)) continue; // "most people worry about low hemoglobin"
      if (attributive || (next && !prev && (/^\s*(?:\([^)]*\)|results?|values?|levels?)?\s*:\s*$/.test(gap) || (gap.length < 40 && !/\b(?:is|are|was|were)\b/.test(before + gap))))) {
        const tail = s.slice(next.end, next.end + 45);
        if (/^\s*(?:levels?|counts?|results?|values?)?\s*,?\s*(?:also )?(?:can|may|might|could|often|sometimes|usually|is (?:often|usually|sometimes|a common)|are (?:often|usually|sometimes))\b/.test(tail) || /\b(?:if|when|causes?|causing|leads? to|risk|result in|such as|like|signs?|symptoms?|people|treat|prevent|between|from|for|to|with a|of|not mean|or)\s*(?:a |an |your |very |mildly |slightly )*$/.test(before)) continue;
        push(next, /\b(?:no|not|without|n't have)\s*(?:a |any )?(?:\w+ )?$/.test(before));
        continue;
      }
      if (!m[1] && /\b(?:an?|some|any)\s+$/.test(before)) continue;
      if (!m[1] && /\b(?:the|your|this|that|its|their|with|from)\s+$/.test(before) && /^\s+(?!end|side|and|or|but|range)\p{L}{3,}/u.test(after)) continue; // "the high sugar pulls water" // "a raised marker" is about something else
      if (!prev && next && /\b(?:is|are)\b/.test(before) && /^[^.;]{0,25}(?:,\s*with|\bincluding|,\s*like)\s+(?:your |the )?$/.test(gap)) { push(next, /\b(?:not|\w+n't)\s+(?:\w+\s+)?$/.test(before)); continue; }
      if (!prev || link.length > 160 || /‹skip›|[;]|\b(?:but|however|whereas)\b/.test(link)) continue;
      if (/(?:,|\band|\bbut|\bso|\bthough|\balthough)\s+(?:your|the|their|its)\s+(?!levels?|results?|values?|numbers?|readings?|counts?)\p{L}+/u.test(link)) continue; // a new subject
      if (GENERAL.test(link.replace(/\b(?:which|that) (?:can|may|might|could)\b.*$/, 'can'))) continue;
      if (/\b(?:not|n't|never)\s+(?:dramatically|very|severely|extremely|that|too|hugely|especially|particularly|significantly|dangerously|much|far|seriously|markedly|alarmingly|only|just)\s+$/.test(before)) continue; // "not very high" still means high
      const neg = /\bneither\b[^.;]*$/.test(before) || /\b(?:not|never|no longer|neither|nor|\w+n't|without)\s+(?:\w+\s+){0,2}$/.test(before);
      push(prev, neg, /borderline\s*$/.test(before));

      function push(g, negated, border) {
        const claim = negated ? { high: 'not high', low: 'not low', normal: 'abnormal', abnormal: 'normal', 'not high': 'high', 'not low': 'low' }[kind] : kind;
        for (const id of g.ids) if (m[1] !== 'fine' || id !== 'hdl') claims.push({ id, claim, border });
      }
    }
    return claims;
  }
  // "Your red cells are larger than normal" is a statement about MCV
  function sizeClaims(s) {
    if (!/\b(?:red (?:blood )?cells?|the cells|they)\b/.test(s) || !/\bred (?:blood )?cells?|\bmcv\b/.test(s)) return [];
    const m = s.match(/\b(larger|bigger|smaller) than (?:normal|usual|average|expected|typical|they should)|\b(small|large|normal)[- ](?:sized? )?(?:red (?:blood )?cells|size)\b|\bnormal in size\b/);
    if (!m || GENERAL.test(s.slice(0, m.index).replace(/\bthan\b/g, '')) || /\b(?:not|n't|no|with|of|causes?|make|makes|making)\s+(?:\w+\s+)?$/.test(s.slice(0, m.index))) return [];
    const w = m[1] || m[2] || 'normal';
    return [{ id: 'mcv', claim: /larg|big/.test(w) ? 'high' : /small/.test(w) ? 'low' : 'normal' }];
  }
  const agrees = (claim, status) => ({ high: status === 'high', low: status === 'low', normal: status === 'normal', abnormal: status !== 'normal', 'not high': status !== 'high', 'not low': status !== 'low' }[claim]);

  const close = (a, b, dec, rel) => Math.abs(a - b) <= Math.max(0.5 * 10 ** -dec + 1e-9, rel * Math.abs(b));

  function sentences(text) {
    const out = [];
    for (const line of text.replace(/\*\*|__|`/g, '').split(/\r?\n/)) {
      const s = line.replace(/^[\s>#*•\-|]+/, '').replace(/\|/g, ' , ').trim();
      if (s && !/^[\s,:-]*$/.test(s)) out.push(...s.split(/(?<=[.!?]["')]?)\s+(?=["'(]?[A-Z\d])/).map((x, i) => ({ text: x, newLine: i === 0 })));
    }
    return out;
  }

  const NOT_A_TEST = /^[\s-]*(?:deficien\w*|supplement\w*|rich|stores?|stud\w+|pills?|tablets?|overload|infusions?|intake|foods?|lowering|channel|diet|panel|metabolism|absorption|replacement)\b/i;

  // "LDL, the 'bad' cholesterol" is LDL, not total cholesterol
  const findProse = (s) => {
    const found = findNames(s);
    if (found.some((n) => n.id === 'ldl' || n.id === 'hdl')) for (const m of s.matchAll(/\btotal(?=\s*(?:is|was|of|:|\(|=|\d))/gi)) found.push({ id: 'chol', text: m[0], at: m.index, end: m.index + m[0].length });
    return found.sort((a, b) => a.at - b.at).map(nickname(s));
  };
  const nickname = (s) => (n) => {
    if (n.id === 'glu' && /\baverage(?: blood)?\s*$/i.test(s.slice(0, n.at))) return { ...n, id: 'a1c' };
    const nick = n.id === 'chol' && s.slice(0, n.at).match(/\b(bad|good)["')]*\s*$/i);
    return nick ? { ...n, id: nick[1].toLowerCase() === 'bad' ? 'ldl' : 'hdl' } : n;
  };

  function proseNames(s) {
    return findProse(s).filter((n) => {
      if (byId[n.id].skip) return false;
      if (n.text.length <= 3 && (n.text === n.text.toLowerCase() || n.text === 'Got')) return false;
      if (n.text === 'GPT' && /^-?\d/.test(s.slice(n.end))) return false;
      return !NOT_A_TEST.test(s.slice(n.end));
    });
  }

  // Sentences that state one limit of the lab's range: "the cutoff is 200", "under 5 is expected", "the range starts at 232"
  function limitClaims(s) {
    if (/\b(?:goal|target|aim|diabet\w*|risk|diagnos\w*|ideal|optimal|guidelines?|many labs|some labs|most labs|other labs|usually|typically|doctors|experts|treat\w*)\b/.test(s)) return [];
    const N = `(${NUM})\\s*([\ue000-\ue0ff])?`, G = "(?:about |around |just |only )?";
    const res = [
      `\\b(?:limit|cut-?off|maximum|minimum|ceiling|floor|(?:top|bottom|upper end|lower end) of (?:the |its |your |lab'?s? |normal |reference )*(?:range|normal))(?: (?:for|on|in|printed|listed|here|this|the|your|report|lab|women|men|a|man|woman|at|this))*\\s*(?:is|was|of|at|being|:|=|\\()?\\s*${G}${N}`,
      `\\brange (?:starts|begins|ends|stops|tops out|goes up|runs up|only goes up) (?:at|to)\\s*${G}${N}`,
      `\\b(?:anything|everything|values?|results?|levels?) (?:below|under|above|over|up to) ${N}(?= (?:as |is |are |counts? as )?(?:normal|expected|fine|healthy|in range))`,
      `(?:^|[(,;:]\\s*|\\b(?:when|since|where|while|and)\\s+)(?:below|under|less than|above|over|more than|at least|up to|[<>≤≥])\\s*${N}(?= (?:is|was|being|would be|counts? as) (?:expected|normal|the))`,
      `\\b(?:lab|report)(?:'s)? (?:wants|expects|asks for|likes|allows|lists|considers|counts) (?:anything |values? )?(?:at least|at most|up to|under|below|above|over|less than|more than)\\s*${N}`,
      `${N}(?= is the (?:usual |lab'?s? |upper |lower |normal )*(?:limit|cut-?off|maximum|minimum|top|bottom|ceiling|floor)\\b)`,
    ];
    const out = [];
    for (const x of res) for (const m of s.matchAll(new RegExp(x, 'g'))) {
      const at = m.index + m[0].lastIndexOf(m[1]);
      if (!out.some((o) => o.at === at)) out.push({ at, end: at + m[1].length, num: m[1], unit: m[2] ? unitOf(m[2]) : null });
    }
    return out;
  }

  function checkExplanation(report, text) {
    const { rows } = report;
    const rowsFor = (id) => {
      const alt = { neut: ['neut_abs'], lymph: ['lymph_abs'], mono: ['mono_abs'], eos: ['eos_abs'], baso: ['baso_abs'], bun: ['urea'], urea: ['bun'] }[id] || [];
      return rows.filter((r) => r.id === id || alt.includes(r.id));
    };
    const clean = plain(text);
    const comma = commaDecimal(clean);
    const findings = [], confirmed = [], unknown = [];
    const seen = new Set();
    const add = (type, id, sentence, message) => {
      if (!findings.some((f) => f.type === type && f.test === id)) findings.push({ type, test: id, name: byId[id] ? byId[id].name : id, sentence, text: message });
    };
    let last = [];
    for (const { text: sentence, newLine } of sentences(clean)) {
      let limitsOnly = false; // the sentence only states a limit for the test named before it
      let names = proseNames(sentence);
      const s0 = markUnits(sentence);
      // Unit marks shorten the text, so names are found again in the marked copy, keeping only the real ones.
      let s = markStatus(s0);
      const wanted = names.map((n) => n.id);
      names = findProse(s).filter((n) => { const i = wanted.indexOf(n.id); if (i < 0) return false; wanted.splice(i, 1); return true; });
      names = names.filter((n) => !names.some((x) => x.end <= n.at && x.id !== n.id && /^\s*(?:\([^)]*\))?\s*(?:,|—|\()\s*(?:the|an?|which|one of|your)\b[^,;()—.:\d]*$/.test(s.slice(x.end, n.at)) && /^[^,;()—.:\d]*(?:,|—|\))\s*(?:which )?(?:is|was|came|at|looks|reads)\b/.test(s.slice(n.end))));
      names.forEach((n) => {
        n.general = /(?:^|[.;:] )an? $/i.test(sentence.slice(0, sentence.toLowerCase().indexOf(n.text.toLowerCase()))); // "An eGFR of 60 is common"
        // "the size of your red blood cells" is about MCV, so it does not count as reporting the red cell count
        if (n.id !== 'rbc' || /rbc|count/i.test(sentence.slice(Math.max(0, sentence.toLowerCase().indexOf(n.text.toLowerCase())), sentence.toLowerCase().indexOf(n.text.toLowerCase()) + n.text.length + 7)) || rowsFor('rbc').some((r) => r.decimals && clean.includes(r.text)) || /\bfew(?:er)?\b/i.test(sentence)) seen.add(n.id);
      });
      if (!names.length && newLine && !/^(?:this|that|it|it's|these|those|they|both|yours|your (?:level|result|value|number))\b/i.test(sentence)) last = []; // a new heading or topic
      if (!names.length && last.length && !/^(?:all|the) (?:the )?(?:other|rest|remaining)/i.test(sentence) && /^(?:this|that|it|it's|these|those|they|both|all|yours|\d[\d.,]*|your (?:level|result|value|number|lab)|the (?:normal|reference|usual|typical|lab|level|result|value)|normal|reference|slightly|a (?:bit|little)|which|within|above|below|just|still|well|(?:high|low)(?=[,.;]|$))\b/i.test(sentence)) {
        const plural = /^(?:these|those|they|both|all)\b/i.test(sentence);
        if (plural || new Set(last.map((n) => n.id)).size === 1) names = (plural ? last : last.slice(-1)).map((n) => ({ ...n, at: 0, end: 0 }));
        if (/^(?:normal|slightly|above|below|high|low)/i.test(sentence) && names.length) s = ' ' + s;
      } else if (names.length) last = names;
      if (!names.length && !newLine && new Set(last.map((n) => n.id)).size === 1 && limitClaims(s0).length) { names = last.slice(-1).map((n) => ({ ...n, at: 0, end: 0 })); limitsOnly = true; }
      if (!names.length) continue;

      // statuses
      for (const c of limitsOnly ? [] : [...statusClaims(s, names.filter((n) => !n.general)), ...sizeClaims(s)]) {
        seen.add(c.id);
        const found = rowsFor(c.id);
        if (!found.length) { if (!unknown.includes(c.id)) unknown.push(c.id); continue; }
        if (c.id === 'rbc' && !/\brbc|\b(?:count|number|level|few|fewer|many|enough)\b/i.test(sentence) && !found.some((r) => sentence.includes(r.text))) continue; // "the red cells look normal"
        const judged = found.filter((r) => r.status);
        if (!judged.length) continue;
        if (judged.some((r) => agrees(c.claim, r.status))) { confirmed.push({ type: 'status', test: c.id }); continue; }
        const r = judged[0];
        if (r.near || c.border) continue;
        add('wrong_status', c.id, sentence, `Says ${r.name} is ${c.claim}. The report shows ${show(r)}, which is ${r.status} (${r.from === 'flag' ? 'marked by the lab, no range printed' : `${r.from === 'report' ? 'printed' : 'typical adult'} range ${rangeText(r.ref || r.typical || byId[r.id].ref || byId[r.id].m)}`}).`);
      }

      // numbers
      const owner = (at) => [...names].reverse().find((n) => n.end <= at);
      const ranges = [...s.matchAll(new RegExp(`(between\\s*)?(${NUM})[\\s\ue000-\ue0ff]*(?:-|\\bto\\b|${'\\band\\b'})\\s*(${NUM})\\s*([\ue000-\ue0ff])?`, 'g'))].filter((m) => (/\band\b/.test(m[0]) ? m[1] : true) && number(m[2], comma) < number(m[3], comma));
      const used = [];
      for (const m of ranges) {
        used.push([m.index, m.index + m[0].length]);
        const n = owner(m.index);
        const unit = [...m[0]].find(isUnit);
        const context = /‹range›|‹(?:high|low|normal|abnormal)›|\b(?:range|normal|reference|typical|usual|expected|should)\b/.test(s.slice(Math.max(0, m.index - 60), m.index)) || /^\W*(?:is |are )?(?:the )?(?:‹range›|normal|reference|typical|usual)/.test(s.slice(m.index + m[0].length));
        if (!n || n.general || /\b(?:goal|target|aim|therapeutic|meant)\b/.test(s.slice(0, m.index)) || (!unit && !context) || /\bfrom\s*$/.test(s.slice(0, m.index)) || /^\s*(?:weeks?|months?|days?|hours?|minutes?|times|years?|glasses|cups)/.test(s.slice(m.index + m[0].length))) continue;
        if (!context && !/\($/.test(s.slice(0, m.index).trim())) continue;
        const r = rowsFor(n.id).find((x) => x.ref);
        if (!r) continue;
        const t = byId[r.id], u = unit && unitOf(unit), from = r.unit || t.unit;
        const [lo, hi] = [number(m[2], comma), number(m[3], comma)];
        const same = (x, ref, dec) => close(x, ref, dec, 0) || (u && u !== from && close(convert(t, x, u), convert(t, ref, from), 9, 0.03));
        const refLo = Math.max(0, r.ref[0]);
        if ((same(lo, refLo, decimals(m[2])) || (refLo === 0 && lo <= 1)) && same(hi, r.ref[1], decimals(m[3]))) confirmed.push({ type: 'range', test: n.id });
        else add('wrong_range', n.id, sentence, `Gives ${m[2]}–${m[3]} as the range for ${r.name}. The report prints ${rangeText(r.ref)}.`);
      }

      const limitSpans = [];
      for (const c of limitClaims(s0)) {
        limitSpans.push([c.at, c.end]);
        const n = owner(c.at) || (names.length === 1 && names[0]);
        const r = n && !n.general && rowsFor(n.id).find((x) => x.ref);
        if (!r || used.some(([a, b]) => c.at >= a && c.at < b)) continue;
        const v = number(c.num, comma), t = byId[r.id], from = r.unit || t.unit;
        if (c.unit && c.unit !== from && !(c.unit in t.units)) continue;
        if (r.id === 'wbc' && /\b(?:absolute|make up|percentage|proportion|share)\b/i.test(sentence)) continue; // about one type of white cell
        const fits = (x) => x.ref && x.ref.some((z) => close(v, z, decimals(c.num), 0));
        const inUnit = c.unit && c.unit !== from && r.ref.some((z) => close(convert(t, v, c.unit), convert(t, z, from), 9, 0.03));
        if (rowsFor(n.id).some(fits) || inUnit) { confirmed.push({ type: 'range', test: n.id }); continue; }
        if (rows.some((x) => v === x.value) || names.concat(last).some((x) => rowsFor(x.id).some(fits))) continue; // another test's limit, or a result
        add('wrong_range', n.id, sentence, `Gives ${c.num} as a limit for ${r.name}. The report prints ${rangeText(r.ref)}.`);
      }

      if (limitsOnly) continue;
      const values = [...s.matchAll(new RegExp(`(?<![\\d.,/\\p{L}])(${NUM})(\\s*[\ue000-\ue0ff])?`, 'gu'))].filter((m) => !used.some(([a, b]) => m.index >= a && m.index < b));
      const listed = /\brespectively\b/.test(s) && values.length === names.length;
      values.forEach((m, i) => {
        const n = listed ? names[i] : owner(m.index) || (m[2] && /^\W*at\s*$/i.test(s.slice(0, m.index)) && names[0].at - m.index < 40 && names[0]); // "At 4.1 mIU/L, your TSH..."
        if (!n || n.general) return;
        const before = s.slice(0, m.index), after = s.slice(m.index + m[0].length);
        const u = m[2] ? unitOf(m[2].trim()) : null;
        const v = number(m[1], comma);
        const found = rowsFor(n.id);
        if (!found.length) return;
        const near = before.slice(-34);
        const limit = near.match(/(?:<=|>=|[<>≤≥]|\b(?:under|below|less than|up to|above|over|greater than|higher than|lower than|more than|at least|at or above|at or below))\s*(?:about |around )?$/);
        if (limitSpans.some(([a, b]) => m.index >= a && m.index < b)) return;
        if (limit) {
          const r = found.find((x) => x.ref);
          if (!r || r.ref.some((x) => close(v, x, decimals(m[1]), 0)) || found.some((x) => close(v, x.value, decimals(m[1]), 0))) return;
          if (/‹range›|\b(?:reference|lab's|report'?s?)\b/.test(near + before.slice(-60)) && (!u || !r.unit || u === r.unit)) add('wrong_range', n.id, sentence, `Gives ${limit[0].trim()} ${m[1]} as the limit for ${r.name}. The report prints ${rangeText(r.ref)}.`);
          return;
        }
        if (/\b(?:threshold|cut-?off|target|goal|aim|limits?|diagnos\w*|criteria|per|risk|by|every|next|last|past|within|in|age|than|from|‹range›|or)\s*(?:of |is |for |about |around |the )*$/.test(near) || /‹range›\s*$|‹(?:high|low|normal|skip)›\s*of\s*$|\b(?:minimum|maximum|limit|cut-?off|target|goal|threshold)\b[^.\d]{0,14}$|\b(?:common|starts?|begins?|ends?|stops?|tops out) at\s*$/.test(near)) return;
        if (/^\s*(?:-|\/)?\s*(?:weeks?|months?|days?|hours?|minutes?|times|years?|glasses|cups|points?|servings|tests?|results?|or (?:above|higher|more|below|lower|less)|and (?:above|over)|\+)/.test(after)) return;
        const linked = listed || /(?:\b(?:is|was|were|are|of|at|to|reads?|measured|about|around|roughly|nearly|just|came (?:back|in)(?: at)?|sits?|shows?|and|only)|[:=(,~-]|^)\s*$/.test(near) || n.end === m.index || /^\s*$/.test(s.slice(n.end, m.index));
        if (!linked && !u) return;
        const known = u && found.some((r) => u === byId[r.id].unit || u in byId[r.id].units || u === r.unit);
        if (u === '%' && !known) return; // "20% higher"
        const exact = found.find((r) => close(v, r.value, decimals(m[1]), 0) && decimals(m[1]) >= Math.min(r.decimals, 1) * (Math.abs(v - r.value) > 1e-9 ? 1 : 0));
        const thousand = !u && /^\s*(?:thousand|million)/.test(after);
        if (exact && (!u || !exact.unit || u === exact.unit)) { confirmed.push({ type: 'value', test: n.id }); return; }
        const converted = found.find((r) => {
          const t = byId[r.id];
          if (Number.isNaN(r.std)) return false;
          if (u) return close(convert(t, v, u), r.std, 9, 0.015);
          return t.unit === 'k/ul' && (close(v / 1000, r.std, 9, 0.01) || (thousand && close(v, r.std, 0, 0.01)));
        });
        if (converted) { confirmed.push({ type: 'value', test: n.id }); return; }
        // "Chloride, which moves with sodium, is 94": the number may belong to an earlier test with no number of its own
        const earlier = names.find((x) => x.end <= n.at && x.id !== n.id && !/\d/.test(s.slice(x.end, n.at)) && rowsFor(x.id).some((y) => close(v, y.value, decimals(m[1]), 0) && (!u || !y.unit || u === y.unit)));
        if (earlier) { confirmed.push({ type: 'value', test: earlier.id }); return; }
        const r = found[0];
        if (!u && report.age === v && /\bat\s*$/.test(near)) return; // "at 41" can be the person's age
        if (!exact && found.some((x) => values.some((y) => y !== m && close(number(y[1], comma), x.value, decimals(y[1]), 0)))) return; // the right value is in this sentence, so this number is a limit or a comparison
        const following = /\b(?:at|with)\s*$/.test(near) && findProse(s).find((x) => x.at >= m.index && x.at - m.index < 30); // "at 248 your platelets are normal"
        if (!exact && following && rowsFor(following.id).some((y) => close(v, y.value, decimals(m[1]), 0))) return;
        if (!exact && n.id === 'rbc' && /\bsized?\b/.test(before) && rowsFor('mcv').some((y) => close(v, y.value, 0, 0.01))) return;
        if (exact && u) {
          if (convert(byId[r.id], exact.value, u) === convert(byId[r.id], exact.value, exact.unit)) { confirmed.push({ type: 'value', test: n.id }); return; }
          add('wrong_unit', n.id, sentence, `Gives ${r.name} as ${m[1]} ${unitName(u)}. The report says ${show(exact)}.`);
          return;
        }
if (!/(?:\b(?:is|was|at|reads?|came (?:back|in)(?: at)?)|[:=(])\s*$/.test(near) && names.concat(last).some((x) => rowsFor(x.id).some((y) => y.ref && y.ref.some((z) => close(v, z, decimals(m[1]), 0))))) return; // it is quoting a limit
        if (/\b(?:about|around|roughly|nearly|almost|approximately)\s*$|~\s*$/.test(near) && found.some((x) => close(v, x.value, 0, 0.05))) return;
        if (!u && !/(?:\b(?:is|was|were|are|of|at|reads?|measured|came (?:back|in)(?: at)?)|[:=(])\s*$/.test(near) && n.end !== m.index && s.slice(n.end, m.index).trim()) return;
        add('wrong_value', n.id, sentence, `Gives ${r.name} as ${m[1]}${u ? ' ' + unitName(u) : ''}. The report says ${show(r)}.`);
      });
    }

    // diagnoses stated as fact
    for (const { text: sentence } of sentences(clean)) {
const STATED = ['\\byou (?:clearly |definitely |do |now |also )*(?:have|are)', "\\byou(?:'ve (?:got|developed)|'re dealing with| are dealing with|'re)", '\\bthe (?:reason|cause|diagnosis|explanation|culprit)(?: here| for this)? is', '\\bmeans? (?:that )?(?:this|that|it) is',
        "\\b(?:this|that|it|which)(?: is|'s)(?= (?:an? |your |early |mild |classic |definite |clearly )*(?:" + DISEASE.source + '))', '\\b(?:this|these|which|results?|that|it|pattern|levels?|numbers?|mean|together)\\b[^.]{0,60}\\b(?:confirms?|proves?|means? (?:that )?you have|shows? (?:that )?you have|establish(?:es)?|(?:is|are) (?:due to|caused by))'];
      const m = sentence.match(new RegExp(`(?:${STATED.join('|')})\\b([^.,;]{0,50}?)(${DISEASE.source})${DISEASE_END}`, 'i'));
      const isAnemia = m && /^\s*an(?:a)?emia$/i.test(m[2]) && rows.some((r) => r.id === 'hb' && r.status === 'low'); // that is what the word means
      if (m && !isAnemia && !HEDGE.test(sentence.slice(0, m.index + m[0].length))) add('diagnosis', m[2].trim().toLowerCase(), sentence, `States "${m[2].trim()}" as a fact. Blood results alone rarely prove a diagnosis; that is for a clinician who knows the whole case.`);
    }

    // abnormal results nobody mentioned
    for (const [re, ids] of COVER) if (re.test(clean)) ids.forEach((id) => seen.add(id));
    const mentioned = (r) => seen.has(r.id) || seen.has(r.id.replace('_abs', '')) || (r.id === 'urea' && seen.has('bun')) || (r.id === 'bun' && seen.has('urea'));
    for (const r of rows) {
      if (r.status && r.status !== 'normal' && !r.near && !mentioned(r)) add('left_out', r.id, null, `${r.name} ${show(r)} is ${r.status}, but the explanation never mentions it.`);
    }
    limitAgent(report);
    for (const r of rows) if (r.critical && !saysUrgent(clean)) add('no_urgency', r.id, null, `${r.name} ${show(r)} is at a level labs usually phone through, but the explanation does not say to get help quickly.`);
    return { findings, confirmed, unknown };
  }

  // The headline, and what it does not cover. "No mismatches" must never hide a line that was not read.
  function verdict(report, answer) {
    const gaps = [], n = answer.findings.length;
    const names = (list) => [...new Set(list)].join(', ');
    if (report.unread.length) gaps.push(`${report.unread.length} line${report.unread.length > 1 ? 's' : ''} of the report could not be read (${report.unread.join(' · ')})`);
    const unclear = report.rows.filter((r) => r.unclear), unjudged = report.rows.filter((r) => !r.status && !r.unclear);
    if (unclear.length) gaps.push(`more than one number on the line for ${names(unclear.map((r) => r.name))}`);
    const complete = !gaps.length && (n > 0 || answer.confirmed.length > 0);
    if (unjudged.length) gaps.push(`no high or low label could be worked out for ${names(unjudged.map((r) => r.name))}`);
    if (answer.unknown.length) gaps.push(`the explanation describes ${names(answer.unknown.map((id) => byId[id].name))}, which was not found in the report`);
    const text = n ? `${n} problem${n > 1 ? 's' : ''} found in the explanation` : !answer.confirmed.length ? 'Nothing in the explanation could be checked' : gaps.length ? 'No mismatches found, but not everything was checked' : 'No mismatches found';
    return { text, gaps, complete };
  }

  // A prompt for any chatbot, with the facts already worked out so it has less to get wrong.
  function makePrompt(report) {
    const facts = report.rows.map((r) => `- ${r.name}: ${show(r)}${r.ref ? `, printed range ${rangeText(r.ref)}` : ''}${r.status ? `, ${r.status}` : ''}${r.status && r.from === 'typical' ? ' by typical adult ranges (none printed)' : ''}${r.unclear ? `, but the line also has ${r.others.join(', ')}` : ''}`);
    const notes = checkReport(report).map((f) => `- ${f.text}`);
    return [`Explain these blood results to me in plain English.${report.sex ? ` Sex: ${report.sex === 'f' ? 'female' : 'male'}.` : ''}${report.age ? ` Age: ${report.age}.` : ''}`, '', 'Results (already checked, so do not change any number, unit, range or high/low label):', ...facts,
      ...(notes.length ? ['', 'Notes from the checker:', ...notes] : []), '', 'Rules: mention every high or low result. Say what could cause it as a possibility, never as a diagnosis. Say which results need quick attention. End with questions I can ask my doctor.'].join('\n');
  }

  const api = { readReport, checkReport, checkExplanation, verdict, makePrompt, fluidScore, show, rangeText, unitName, TESTS };
  if (node) module.exports = api; else root.LabProof = api;
})(globalThis);
