// The tests LabProof knows. Names are matched in English and Italian.
// unit: the unit used internally. units: other units, with the factor that converts them to it.
// ref: adult range, only used when the report prints none. m/f: ranges that depend on sex.
//   Source: NBME Laboratory Reference Values (2024). Entries marked "typical" are not in that table.
// ok: values outside this are almost certainly a unit or typing mistake.
// crit: mean US critical limits, Kost, JAMA 1990;263:704-707.
(function (root) {
  const T = [
    // Blood count
    { id: 'hb', name: 'Hemoglobin', aka: ['hemoglobin', 'haemoglobin', 'hgb', 'hb', 'emoglobina'], unit: 'g/dl', units: { 'g/l': 0.1, 'mmol/l': 1.611 }, m: [13.5, 17.5], f: [12, 16], ok: [2, 25], crit: [6.6, 19.9] },
    { id: 'hct', name: 'Hematocrit', aka: ['hematocrit', 'haematocrit', 'hct', 'ematocrito', 'packed cell volume', 'pcv'], unit: '%', units: { 'l/l': 100 }, m: [41, 53], f: [36, 46], ok: [6, 75] },
    { id: 'rbc', name: 'Red blood cells', aka: ['red blood cell count', 'red blood cells', 'red cell count', 'red cells', 'erythrocytes', 'rbc count', 'rbc', 'globuli rossi', 'eritrociti'], unit: 'm/ul', units: {}, m: [4.3, 5.9], f: [3.5, 5.5], ok: [0.5, 9] },
    { id: 'mcv', name: 'MCV', aka: ['mean corpuscular volume', 'mean cell volume', 'mcv', 'volume globulare medio'], unit: 'fl', units: { 'um3': 1 }, ref: [80, 100], ok: [45, 150] },
    { id: 'mchc', name: 'MCHC', aka: ['mean corpuscular hemoglobin concentration', 'mean corpuscular hemoglobin conc', 'mchc'], unit: 'g/dl', units: { '%': 1, 'g/l': 0.1 }, ref: [31, 36], ok: [20, 45] },
    { id: 'mch', name: 'MCH', aka: ['mean corpuscular hemoglobin', 'mean cell hemoglobin', 'mch'], unit: 'pg', units: {}, ref: [25, 35], ok: [12, 50] },
    { id: 'rdw', name: 'RDW', aka: ['red cell distribution width', 'red blood cell distribution width', 'rdw-cv', 'rdw'], unit: '%', units: {}, ref: [11.5, 14.5], ok: [8, 40] }, // typical
    { id: 'wbc', name: 'White blood cells', aka: ['white blood cell count', 'white blood cells', 'white cell count', 'white cells', 'white count', 'leukocytes', 'leucocytes', 'wbc count', 'wbc', 'globuli bianchi', 'leucociti'], unit: 'k/ul', units: { '/ul': 0.001 }, ref: [4.5, 11], ok: [0.05, 500], crit: [2, 37] },
    { id: 'plt', name: 'Platelets', aka: ['platelet count', 'platelets', 'thrombocytes', 'plt', 'piastrine'], unit: 'k/ul', units: { '/ul': 0.001 }, ref: [150, 400], ok: [1, 3000], crit: [37, 910] },
    { id: 'neut', name: 'Neutrophils', aka: ['neutrophils', 'neutrophil', 'neutrofili', 'neut'], unit: '%', units: {}, ref: [40, 70], ok: [0, 100] }, // typical
    { id: 'lymph', name: 'Lymphocytes', aka: ['lymphocytes', 'lymphocyte', 'linfociti', 'lymphs', 'lymph'], unit: '%', units: {}, ref: [20, 45], ok: [0, 100] }, // typical
    { id: 'mono', name: 'Monocytes', aka: ['monocytes', 'monocyte', 'monociti', 'mono'], unit: '%', units: {}, ref: [2, 10], ok: [0, 100] }, // typical
    { id: 'eos', name: 'Eosinophils', aka: ['eosinophils', 'eosinophil', 'eosinofili', 'eos'], unit: '%', units: {}, ref: [0, 6], ok: [0, 100] }, // typical
    { id: 'baso', name: 'Basophils', aka: ['basophils', 'basophil', 'basofili', 'baso'], unit: '%', units: {}, ref: [0, 2], ok: [0, 100] }, // typical
    // Salts and kidney
    { id: 'na', name: 'Sodium', aka: ['sodium', 'sodio', 'na'], unit: 'mmol/l', units: { 'meq/l': 1 }, ref: [136, 146], ok: [90, 200], crit: [120, 158] },
    { id: 'k', name: 'Potassium', aka: ['potassium', 'potassio', 'k'], unit: 'mmol/l', units: { 'meq/l': 1 }, ref: [3.5, 5], ok: [1, 15], crit: [2.8, 6.2] },
    { id: 'cl', name: 'Chloride', aka: ['chloride', 'cloruro', 'cloro', 'cl'], unit: 'mmol/l', units: { 'meq/l': 1 }, ref: [95, 105], ok: [60, 160] },
    { id: 'hco3', name: 'Bicarbonate', aka: ['bicarbonate', 'carbon dioxide', 'total co2', 'bicarb', 'bicarbonati', 'bicarbonato', 'hco3', 'co2'], unit: 'mmol/l', units: { 'meq/l': 1 }, ref: [22, 28], ok: [2, 60] },
    { id: 'bun', name: 'Urea nitrogen (BUN)', aka: ['blood urea nitrogen', 'urea nitrogen', 'bun', 'azoto ureico'], unit: 'mg/dl', units: { 'mmol/l': 2.8 }, ref: [7, 18], ok: [1, 300] },
    { id: 'urea', name: 'Urea', aka: ['urea', 'azotemia'], unit: 'mg/dl', units: { 'mmol/l': 6.006 }, ref: [15, 39], ok: [2, 640] }, // BUN range x 2.14
    { id: 'creat', name: 'Creatinine', aka: ['creatinine', 'creatinina', 'creat', 'crea', 'cr'], unit: 'mg/dl', units: { 'umol/l': 0.01131 }, ref: [0.6, 1.2], ok: [0.1, 30] },
    { id: 'egfr', name: 'eGFR', aka: ['estimated filtration rate', 'filtration rate', 'estimated filtration rate', 'filtration rate', 'estimated glomerular filtration rate', 'glomerular filtration rate', 'egfr', 'gfr', 'vfg'], unit: 'ml/min', units: {}, ref: [60, Infinity], ok: [0, 200] }, // typical
    { id: 'glu', name: 'Glucose', aka: ['fasting blood sugar', 'fasting glucose', 'blood glucose', 'blood sugar', 'glucose', 'glicemia', 'glucosio', 'gluc', 'glu'], unit: 'mg/dl', units: { 'mmol/l': 18.016 }, ref: [70, 100], ok: [15, 2000], crit: [47, 484] },
    { id: 'ca', name: 'Calcium', aka: ['calcium', 'calcio', 'calcemia', 'ca'], unit: 'mg/dl', units: { 'mmol/l': 4.008, 'meq/l': 2.004 }, ref: [8.4, 10.2], ok: [2, 20] },
    { id: 'mg', name: 'Magnesium', aka: ['magnesium', 'magnesio', 'mg'], unit: 'mg/dl', units: { 'mmol/l': 2.431, 'meq/l': 1.2153 }, ref: [1.5, 2], ok: [0.3, 12] },
    { id: 'phos', name: 'Phosphorus', aka: ['phosphorus', 'phosphate', 'fosforo', 'fosfato', 'phos'], unit: 'mg/dl', units: { 'mmol/l': 3.097 }, ref: [3, 4.5], ok: [0.3, 20] },
    { id: 'uric', name: 'Uric acid', aka: ['uric acid', 'urate', 'acido urico', 'uricemia'], unit: 'mg/dl', units: { 'umol/l': 0.01681, 'mmol/l': 16.81 }, ref: [3, 8.2], ok: [0.2, 30] },
    // Liver and proteins
    { id: 'alt', name: 'ALT', aka: ['alanine aminotransferase', 'alanine transaminase', 'alt', 'sgpt', 'gpt'], unit: 'u/l', units: {}, ref: [10, 40], ok: [0, 20000] },
    { id: 'ast', name: 'AST', aka: ['aspartate aminotransferase', 'aspartate transaminase', 'ast', 'sgot', 'got'], unit: 'u/l', units: {}, ref: [12, 38], ok: [0, 20000] },
    { id: 'alp', name: 'Alkaline phosphatase', aka: ['alkaline phosphatase', 'alk phos', 'fosfatasi alcalina', 'alp'], unit: 'u/l', units: {}, ref: [25, 100], ok: [0, 5000] },
    { id: 'ggt', name: 'GGT', aka: ['gamma-glutamyl transferase', 'gamma glutamyl transferase', 'gamma gt', 'gamma-gt', 'ggt'], unit: 'u/l', units: {}, ref: [0, 60], ok: [0, 10000] }, // typical
    { id: 'dbil', name: 'Direct bilirubin', aka: ['bilirubin, direct', 'direct bilirubin', 'conjugated bilirubin', 'bilirubina diretta'], unit: 'mg/dl', units: { 'umol/l': 0.05848 }, ref: [0, 0.3], ok: [0, 50] },
    { id: 'tbil', name: 'Total bilirubin', aka: ['bilirubin, total', 'total bilirubin', 'bilirubin total', 'bilirubina totale', 't bili', 'tbili', 't. bilirubin', 't. bili', 'bilirubin', 'bilirubina'], unit: 'mg/dl', units: { 'umol/l': 0.05848 }, ref: [0.1, 1], ok: [0, 60] },
    { id: 'tp', name: 'Total protein', aka: ['protein, total', 'total protein', 'proteine totali'], unit: 'g/dl', units: { 'g/l': 0.1 }, ref: [6, 7.8], ok: [2, 15] },
    { id: 'alb', name: 'Albumin', aka: ['albumin', 'albumina', 'alb'], unit: 'g/dl', units: { 'g/l': 0.1 }, ref: [3.5, 5.5], ok: [0.8, 7] },
    { id: 'glob', name: 'Globulin', aka: ['globulin', 'globuline'], unit: 'g/dl', units: { 'g/l': 0.1 }, ref: [2.3, 3.5], ok: [0.5, 12] },
    { id: 'ldh', name: 'LDH', aka: ['lactate dehydrogenase', 'ldh'], unit: 'u/l', units: {}, ref: [45, 200], ok: [10, 30000] },
    { id: 'ck', name: 'Creatine kinase', aka: ['creatine kinase', 'cpk', 'ck', 'creatinchinasi'], unit: 'u/l', units: {}, m: [25, 90], f: [10, 70], ok: [1, 300000] },
    { id: 'crp', name: 'C-reactive protein', aka: ['c-reactive protein', 'c reactive protein', 'crp', 'proteina c reattiva', 'pcr'], unit: 'mg/l', units: { 'mg/dl': 10 }, ref: [0, 5], ok: [0, 800] }, // typical
    // Fats
    { id: 'hdl', name: 'HDL cholesterol', aka: ['hdl cholesterol', 'cholesterol, hdl', 'colesterolo hdl', 'hdl-c', 'hdl'], unit: 'mg/dl', units: { 'mmol/l': 38.67 }, ref: [40, Infinity], ok: [3, 200] },
    { id: 'ldl', name: 'LDL cholesterol', aka: ['ldl cholesterol', 'cholesterol, ldl', 'ldl calculated', 'ldl chol calc', 'colesterolo ldl', 'ldl-c', 'ldl'], unit: 'mg/dl', units: { 'mmol/l': 38.67 }, ref: [0, 160], ok: [3, 900] },
    { id: 'chol', name: 'Total cholesterol', aka: ['cholesterol, total', 'total cholesterol', 'cholesterol total', 'total chol', 'colesterolo totale', 'chol', 'cholesterol', 'colesterolo'], unit: 'mg/dl', units: { 'mmol/l': 38.67 }, ref: [0, 200], ok: [30, 1200] },
    { id: 'tg', name: 'Triglycerides', aka: ['triglycerides', 'triglyceride', 'trigliceridi', 'trig', 'tg'], unit: 'mg/dl', units: { 'mmol/l': 88.57 }, ref: [0, 150], ok: [10, 15000] },
    // Sugar control, thyroid, iron, vitamins
    { id: 'a1c', name: 'Hemoglobin A1c', aka: ['hemoglobin a1c', 'haemoglobin a1c', 'glycated hemoglobin', 'emoglobina glicata', 'hba1c', 'a1c'], unit: '%', units: { 'mmol/mol': null }, ref: [0, 6], ok: [2.5, 20] },
    { id: 'tsh', name: 'TSH', aka: ['thyroid stimulating hormone', 'thyroid-stimulating hormone', 'tireotropina', 'tsh'], unit: 'miu/l', units: {}, ref: [0.4, 4], ok: [0, 500] },
    { id: 'ft4', name: 'Free T4', aka: ['free thyroxine', 'free t4', 't4, free', 't4 free', 't4 libero', 'ft4'], unit: 'ng/dl', units: { 'pmol/l': 0.0777 }, ref: [0.9, 1.7], ok: [0.05, 15] },
    { id: 'ferr', name: 'Ferritin', aka: ['ferritin', 'ferritina'], unit: 'ng/ml', units: { 'ug/l': 1 }, m: [20, 250], f: [10, 120], ok: [0.5, 100000] },
    { id: 'iron', name: 'Iron', aka: ['serum iron', 'iron', 'sideremia', 'ferro'], unit: 'ug/dl', units: { 'umol/l': 5.587 }, m: [65, 175], f: [50, 170], ok: [3, 1000] },
    { id: 'b12', name: 'Vitamin B12', aka: ['vitamin b12', 'vitamin b-12', 'vitamina b12', 'cobalamin', 'b12'], unit: 'pg/ml', units: { 'ng/l': 1, 'pmol/l': 1.355 }, ref: [200, 900], ok: [30, 10000] }, // typical
    { id: 'vitd', name: 'Vitamin D', aka: ['25-hydroxyvitamin d', '25-hydroxy vitamin d', '25-oh vitamin d', 'vitamin d, 25-oh', 'vitamin d 25-hydroxy', 'vitamin d', 'vitamina d'], unit: 'ng/ml', units: { 'nmol/l': 0.4006, 'ug/l': 1 }, ref: [20, 100], ok: [2, 400] }, // typical
    { id: 'inr', name: 'INR', aka: ['pt/inr', 'pt-inr', 'inr'], unit: '', units: {}, ref: [0.8, 1.2], ok: [0.5, 25] }, // typical
    // Recognised so they are not mistaken for the tests above, then left alone
    { id: 'skip', name: '', skip: true, aka: ['bun/creatinine ratio', 'bun/creat ratio', 'albumin/globulin ratio', 'a/g ratio', 'chol/hdl ratio', 'cholesterol/hdl ratio', 'chol/hdlc ratio', 'non-hdl cholesterol', 'non hdl cholesterol', 'non-hdl', 'colesterolo non hdl', 'ionized calcium', 'calcio ionizzato', 'nucleated red blood cells', 'immature granulocytes', 'anion gap', 'iron binding capacity', 'iron saturation', 'potassium channel'] },
  ];
  // White cells may be printed as a percentage or a count. Counts get their own entry.
  for (const [id, ref] of Object.entries({ neut: [1.8, 7.7], lymph: [1, 4.8], mono: [0, 0.8], eos: [0, 0.5], baso: [0, 0.2] })) { // typical
    const t = T.find((x) => x.id === id);
    T.push({ id: id + '_abs', name: t.name + ' (count)', aka: [], unit: 'k/ul', units: { '/ul': 0.001 }, ref, ok: [0, 400] });
  }
  root.LABPROOF_TESTS = T;
  if (typeof module === 'object') module.exports = T;
})(globalThis);
