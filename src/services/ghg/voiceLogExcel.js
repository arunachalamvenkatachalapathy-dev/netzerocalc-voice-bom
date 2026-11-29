// Voice BOM Excel log: a cumulative log of spoken/added BOM rows. Each "Add to
// Excel" click appends the current rows (deduplicated), one sheet per date in
// the downloaded file. The log itself lives in the browser only (localStorage);
// a previously downloaded file can be loaded back in to keep appending.
// Keyless and local - uses the SheetJS (xlsx) library already bundled with the
// app, no network, no login.
import * as XLSX from 'xlsx';

export var VOICE_LOG_HEADERS = ['Date', 'Time', 'Item', 'Quantity', 'Unit', 'Matched Factor', 'Source', 'kgCO2e', 'Scope', 'Heard Words'];

function pad(n) { return n < 10 ? '0' + n : '' + n; }

export function dayKey(ts) {
  var d = new Date(ts);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function timeStr(ts) {
  var d = new Date(ts);
  return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
}

// Identity for dedupe: the BOM row id when present (same row never appends
// twice), otherwise the row content (rows loaded back from a file).
function compositeKey(parts) {
  return ['row', parts.date, parts.time, parts.item, parts.qty, parts.unit, parts.heard].join('|');
}

// One log record per BOM row. addedAt (set when the row was spoken/added)
// supplies the date and time; heard keeps the original words.
export function voiceLogRecord(item) {
  var ts = item.addedAt || null;
  var qty = Number(item.qty) || 0;
  var ef = Number(item.ef) || 0;
  var rec = {
    date: ts ? dayKey(ts) : '',
    time: ts ? timeStr(ts) : '',
    item: item.name || '',
    qty: qty,
    unit: item.unit || '',
    factor: item.process || 'No factor matched',
    source: item.source ? (item.source + (item.factorYear ? ' ' + item.factorYear : '')) : '',
    kgco2e: Number((qty * ef).toFixed(3)),
    scope: item.scope || '',
    heard: item.sourceText || ''
  };
  rec.ckey = compositeKey(rec);
  rec.key = item.id !== undefined && item.id !== null ? 'id:' + item.id : rec.ckey;
  return rec;
}

// Append items to the stored records, skipping rows already logged.
export function appendItemsToRecords(records, items) {
  var out = (records || []).slice();
  var seen = {};
  out.forEach(function (r) { seen[r.key] = true; if (r.ckey) seen[r.ckey] = true; });
  var added = 0;
  (items || []).forEach(function (item) {
    var rec = voiceLogRecord(item);
    if (seen[rec.key] || seen[rec.ckey]) return;
    seen[rec.key] = true;
    seen[rec.ckey] = true;
    out.push(rec);
    added++;
  });
  return { records: out, added: added };
}

// Read a previously downloaded workbook back into log records (deduped by
// content, so loading the same file twice never doubles rows).
export function recordsFromWorkbook(wb) {
  var out = [];
  wb.SheetNames.forEach(function (name) {
    var rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1 });
    if (!rows.length) return;
    var head = rows[0].map(function (h) { return String(h || '').toLowerCase(); });
    rows.slice(1).forEach(function (cols) {
      if (!cols || !cols.length) return;
      var get = function (label) {
        var i = head.indexOf(label);
        var v = i === -1 ? '' : cols[i];
        return v === undefined || v === null ? '' : v;
      };
      var rec = {
        date: String(get('date')),
        time: String(get('time')),
        item: String(get('item')),
        qty: Number(get('quantity')) || 0,
        unit: String(get('unit')),
        factor: String(get('matched factor')),
        source: String(get('source')),
        kgco2e: Number(get('kgco2e')) || 0,
        scope: String(get('scope')),
        heard: String(get('heard words'))
      };
      if (!rec.item && !rec.heard) return;
      rec.ckey = compositeKey(rec);
      rec.key = rec.ckey;
      out.push(rec);
    });
  });
  return out;
}

// One sheet per date ("Undated" last), columns in the agreed order.
export function buildWorkbookFromRecords(records) {
  var groups = new Map();
  (records || []).forEach(function (rec) {
    var key = rec.date || 'Undated';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(rec);
  });
  var wb = XLSX.utils.book_new();
  Array.from(groups.keys()).sort(function (a, b) {
    if (a === 'Undated') return 1;
    if (b === 'Undated') return -1;
    return a < b ? -1 : 1;
  }).forEach(function (key) {
    var rows = groups.get(key).map(function (r) {
      return [r.date, r.time, r.item, r.qty, r.unit, r.factor, r.source, r.kgco2e, r.scope, r.heard];
    });
    var ws = XLSX.utils.aoa_to_sheet([VOICE_LOG_HEADERS].concat(rows));
    XLSX.utils.book_append_sheet(wb, ws, key.slice(0, 31));
  });
  return wb;
}

// Convenience for callers that go straight from items to a workbook.
export function buildVoiceLogWorkbook(items) {
  return buildWorkbookFromRecords((items || []).map(voiceLogRecord));
}
