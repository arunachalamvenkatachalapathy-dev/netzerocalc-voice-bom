// Voice BOM parser: turns a spoken or typed summary sentence into BOM rows
// ({name, qty, unit}) and matches each row to an emission factor by keywords.
// Keyless and local - no AI API calls. Numbers work in English, Hindi
// (Devanagari and Hinglish), Tanglish and Tamil script. Material words in
// Hindi/Tamil are translated to English so the BOM row always comes out in
// English; the original words are kept on row.heard so the user can check
// what the parser heard. Anything ambiguous or untranslated is flagged
// HIGH risk for review instead of being guessed.

var TAMIL_DIGITS = { '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4', '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9' };
var DEVANAGARI_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
var DIGITS = Object.assign({}, TAMIL_DIGITS, DEVANAGARI_DIGITS);

var NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  // Tanglish
  onnu: 1, rendu: 2, moonu: 3, naalu: 4, anju: 5, aaru: 6, ezhu: 7, ettu: 8, onbadhu: 9, pathu: 10,
  irupathu: 20, muppathu: 30, naapathu: 40, narpathu: 40, aimbathu: 50, aimpathu: 50,
  arubathu: 60, ezhupathu: 70, elupathu: 70, enbathu: 80, thonnooru: 90,
  nooru: 100, aayiram: 1000, ayiram: 1000,
  // Tamil script
  'ஒன்று': 1, 'இரண்டு': 2, 'மூன்று': 3, 'நாலு': 4, 'ஐந்து': 5, 'பத்து': 10,
  'இருபது': 20, 'முப்பது': 30,
  'நாற்பது': 40, 'ஐம்பது': 50, 'அறுபது': 60, 'எழுபது': 70, 'எண்பது': 80, 'தொண்ணூறு': 90,
  'நூறு': 100, 'ஆயிரம்': 1000,
  // Hinglish (romanised Hindi)
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, paach: 5, chheh: 6, chhah: 6, chhe: 6,
  saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14,
  pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, pachis: 25,
  tees: 30, chalis: 40, pachas: 50, pachaas: 50, saath: 60, sattar: 70, assi: 80,
  nabbe: 90, sau: 100, hazaar: 1000, hazar: 1000, lakh: 100000,
  // Hindi (Devanagari)
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छः': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12, 'तेरह': 13,
  'चौदह': 14, 'पंद्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19,
  'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60,
  'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90, 'सौ': 100, 'हज़ार': 1000, 'हजार': 1000,
  'लाख': 100000, thousand: 1000
};

// Canonical unit -> spoken/typed synonyms.
var UNIT_WORDS = {
  kg: ['kg', 'kilo', 'kilos', 'kilogram', 'kilograms', 'किलो', 'किलोग्राम', 'கிலோ'],
  g: ['g', 'gram', 'grams', 'ग्राम'],
  litres: ['litre', 'litres', 'liter', 'liters', 'ltr', 'लीटर', 'லிட்டர்'],
  kWh: ['kwh', 'unit', 'units', 'यूनिट', 'यूनिट्स', 'யூனிட்'],
  pcs: ['pcs', 'piece', 'pieces', 'numbers', 'nos', 'पीस', 'नग'],
  'ton-mile': ['ton-mile', 'ton-miles', 'tonne-km', 'tkm'],
  m3: ['m3', 'cubic-meter', 'cubic-metre']
};

// Material words in Hindi (Devanagari), Hinglish and Tamil -> English, so the
// BOM row always comes out in English. Words not in this map are kept as-is in
// the row name and the row is flagged HIGH risk for review (never guessed).
var MATERIAL_WORDS = {
  // Hindi / Hinglish
  'डीज़ल': 'diesel', 'डीजल': 'diesel', 'बिजली': 'grid electricity', bijli: 'grid electricity',
  'पेट्रोल': 'petrol', 'स्टील': 'steel', 'सरिया': 'steel', saria: 'steel',
  'एल्युमिनियम': 'aluminium', 'अल्युमीनियम': 'aluminium', 'सीमेंट': 'cement',
  'कोयला': 'coal', 'कोयले': 'coal', koyla: 'coal', koyle: 'coal',
  'प्लास्टिक': 'plastic', 'कागज़': 'paper', 'कागज': 'paper', kaagaz: 'paper',
  'लकड़ी': 'wood', lakdi: 'wood', 'रेत': 'sand', ret: 'sand',
  'ईंट': 'brick', 'ईट': 'brick', eent: 'brick', 'पानी': 'water', paani: 'water',
  'लोहा': 'iron', 'लोहे': 'iron', loha: 'iron', lohe: 'iron',
  'गैस': 'gas', 'तेल': 'oil', tel: 'oil', 'कांच': 'glass', 'काँच': 'glass', kaanch: 'glass',
  'पत्थर': 'stone', pathar: 'stone',
  // Tamil
  'டீசல்': 'diesel', 'மின்சாரம்': 'grid electricity', 'அலுமினியம்': 'aluminium',
  'இரும்பு': 'iron', 'சிமெண்ட்': 'cement', 'மணல்': 'sand', 'செங்கல்': 'brick',
  'தண்ணீர்': 'water', 'மரம்': 'wood', 'நிலக்கரி': 'coal'
};

function normalise(text) {
  var out = '';
  for (var i = 0; i < text.length; i++) {
    var ch = text.charAt(i);
    out += DIGITS[ch] !== undefined ? DIGITS[ch] : ch;
  }
  return out.toLowerCase().replace(/[,.!?;:'"()\u0964\u0965\u201C\u201D\u2018\u2019]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function wordsToDigitsText(text) {
  var tokens = text.split(' ');
  var out = [];
  var i = 0;
  while (i < tokens.length) {
    if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, tokens[i])) {
      var cur = 0;
      while (i < tokens.length && (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, tokens[i]) ||
        (tokens[i] === 'and' && i + 1 < tokens.length && Object.prototype.hasOwnProperty.call(NUMBER_WORDS, tokens[i + 1])))) {
        if (tokens[i] === 'and') { i++; continue; }
        var n = NUMBER_WORDS[tokens[i]];
        if (n >= 100) cur = (cur === 0 ? 1 : cur) * n;
        else cur += n;
        i++;
      }
      out.push(String(cur));
    } else {
      out.push(tokens[i]);
      i++;
    }
  }
  return out.join(' ');
}

function unitOf(token) {
  for (var canon in UNIT_WORDS) {
    if (UNIT_WORDS[canon].indexOf(token) !== -1) return canon;
  }
  return null;
}

var FILLER = ['of', 'the', 'a', 'an', 'used', 'use', 'add', 'for', 'and', 'please', 'entry',
  'so', 'like', 'um', 'uh', 'hmm', 'okay', 'ok', 'actually', 'basically', 'just', 'now', 'then', 'next',
  'ka', 'ki', 'ke', 'का', 'की', 'के', 'जोड़ो', 'डालो', 'डालिए', 'चाहिए', 'daalo', 'jodo', 'chahiye', 'hai'];

// Read one clause as a token stream. A number starts a new row when the current
// row already has a quantity; a unit word attaches to the current row, or is held
// for the next one. Numbers and unit words never end up inside a material name.
// Material words are translated to English via MATERIAL_WORDS. heard keeps the
// original clause text so the UI can show what was heard next to the English row.
function parseClauseTokens(tokens, heard) {
  var rows = [];
  var cur = { name: [], qty: null, unit: null };
  var pendingUnit = null;
  function flush() {
    if (cur.name.length) {
      rows.push({ name: cur.name.join(' '), qty: cur.qty === null ? 1 : cur.qty, unit: cur.unit, heard: heard || null });
    }
    cur = { name: [], qty: null, unit: null };
  }
  tokens.forEach(function (t) {
    if (/^\d+(\.\d+)?$/.test(t)) {
      if (cur.qty === null) {
        cur.qty = parseFloat(t);
        if (pendingUnit) { cur.unit = pendingUnit; pendingUnit = null; }
      } else {
        flush();
        cur.qty = parseFloat(t);
      }
      return;
    }
    var u = unitOf(t);
    if (u) {
      if (cur.unit === null && cur.qty !== null) { cur.unit = u; return; }
      if (cur.unit === null) { flush(); pendingUnit = u; return; }
      flush();
      pendingUnit = u;
      return;
    }
    if (FILLER.indexOf(t) !== -1) return;
    var translated = MATERIAL_WORDS[t] !== undefined ? MATERIAL_WORDS[t] : t;
    translated.split(' ').forEach(function (w) { cur.name.push(w); });
  });
  flush();
  return rows;
}

// Split a summary on commas, semicolons, newlines, "and"/"aur"/"और" and "&",
// then parse each clause with the token machine (speech often has no commas).
// "and" between two number words ("one hundred and fifty") is protected, so a
// compound number is never torn into two clauses.
function escapeRe(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
var NW_ALT = Object.keys(NUMBER_WORDS).map(escapeRe).join('|');
var AND_BETWEEN_NUMBERS = new RegExp('((?:^|\\s)(?:\\d[\\d.]*|' + NW_ALT + '))\\s+and\\s+(?=(?:\\d[\\d.]*|' + NW_ALT + ')(?:\\s|$))', 'gi');

export function parseBomText(raw) {
  if (!raw || !String(raw).trim()) return [];
  var clauses = String(raw).replace(AND_BETWEEN_NUMBERS, '$1 ANDKEEP ').split(/[,;\n]|\band\b|\baur\b|\s+और\s+|&/);
  var rows = [];
  clauses.forEach(function (clause) {
    clause = clause.replace(/ANDKEEP/g, 'and');
    var text = wordsToDigitsText(normalise(clause));
    if (!text) return;
    rows = rows.concat(parseClauseTokens(text.split(' '), clause.trim()));
  });
  return rows;
}

function canonUnit(u) {
  if (!u) return null;
  var s = String(u).toLowerCase();
  for (var canon in UNIT_WORDS) {
    if (canon.toLowerCase() === s || UNIT_WORDS[canon].indexOf(s) !== -1) return canon;
  }
  if (s === 'liters' || s === 'liter' || s === 'l') return 'litres';
  return s;
}

// Keyword match against the factor library. Score: +2 per material token found in
// the factor's name/activity/category, +3 when the unit matches the factor's
// denominator unit, +2 for the national-average grid factor (the right default
// when no region is named). Needs at least one content token to count.
function scoreFactor(f, tokens, want) {
  var hayWords = [f.name, f.activityType, f.category].join(' ').toLowerCase().split(/[^a-z0-9\u0900-\u097F\u0B80-\u0BFF]+/);
  var score = 0, hits = 0;
  tokens.forEach(function (t) {
    if (hayWords.indexOf(t) !== -1) { score += 2; hits++; }
  });
  if (!hits) return 0;
  if (want && canonUnit(f.denominatorUnit) === want) score += 3;
  if (f.geography === 'IN') score += 1;
  if (String(f.name).toLowerCase().indexOf('national average') !== -1) score += 2;
  return score;
}

// Detailed match: returns the top factor and whether another factor tied with
// it. A tie means the match is ambiguous (e.g. "steel" -> BOF vs EAF route) and
// must be reviewed by a human instead of guessed.
export function matchFactorDetailed(row, factors) {
  var tokens = row.name.split(' ').filter(function (t) { return t.length > 1; });
  if (!tokens.length || !factors || !factors.length) return { factor: null, ambiguous: false };
  var want = canonUnit(row.unit);
  var best = null, bestScore = 0, tied = 0;
  factors.forEach(function (f) {
    var score = scoreFactor(f, tokens, want);
    if (!score) return;
    if (score > bestScore) { bestScore = score; best = f; tied = 1; }
    else if (score === bestScore) { tied++; }
  });
  if (!best) return { factor: null, ambiguous: false };
  return { factor: best, ambiguous: tied > 1 };
}

export function matchFactor(row, factors) {
  var r = matchFactorDetailed(row, factors);
  return r.ambiguous ? null : r.factor;
}

function hasUntranslated(name) {
  return /[^\x00-\x7F]/.test(name);
}

export function toBomItems(rows, factors, now) {
  var stamp = now || Date.now();
  return rows.map(function (r, i) {
    var m = matchFactorDetailed(r, factors);
    var f = m.ambiguous ? null : m.factor;
    var unit = r.unit || (f ? f.denominatorUnit : 'units');
    var untranslated = hasUntranslated(r.name);
    var base = {
      id: stamp + '-' + i,
      name: r.name.replace(/\b\w/g, function (c) { return c.toUpperCase(); }),
      qty: r.qty,
      unit: unit,
      sourceText: r.heard || null,
      addedAt: stamp,
      gwpBasis: (f && f.gwpBasis) || 'IPCC AR6',
      ter: 1, ger: 1, tir: 1,
      approved: false
    };
    if (f && !untranslated) {
      return Object.assign(base, {
        process: f.name,
        ef: f.factorValue,
        scope: f.scope || 'Scope 3',
        scope3Category: f.scope === 'Scope 1' ? 'N/A (Scope 1 Direct)' : f.scope === 'Scope 2' ? 'N/A (Scope 2 Location-Based)' : (f.category || 'Cat 1: Purchased Goods & Services'),
        risk: 'LOW',
        status: 'Voice entry - factor: ' + (f.source || 'library') + (f.publicationYear ? ' ' + f.publicationYear : ''),
        factorId: f.id,
        source: f.source,
        factorYear: f.publicationYear,
        result_tco2e: r.qty * f.factorValue / 1000
      });
    }
    var why = m.ambiguous ? 'ambiguous factor match, needs review'
      : untranslated && f ? 'matched a factor but has untranslated words, needs review'
      : 'no factor matched, needs review';
    return Object.assign(base, {
      process: '',
      ef: 0,
      scope: 'Scope 3',
      scope3Category: 'Cat 1: Purchased Goods & Services',
      risk: 'HIGH',
      status: 'Voice entry - ' + why,
      result_tco2e: 0
    });
  });
}
