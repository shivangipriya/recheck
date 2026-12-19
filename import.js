/* Recheck - bulk import.
   Forty packets arrive as a spreadsheet, not one at a time. This reads a CSV or
   a JSON array and turns each row into a packet the same gate can evaluate.
   Nothing here invents data: a row without a document line is reported back as
   a row that could not be imported, not quietly dropped. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RecheckImport = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  var COLUMNS = ['id', 'vendor', 'tier', 'service', 'due', 'term_start', 'term_end',
    'field_label', 'field_basis', 'field_type', 'submitted', 'doc_name', 'doc_lines'];

  var TEMPLATE = 'id,vendor,tier,service,due,term_start,term_end,field_label,field_basis,field_type,submitted,doc_name,doc_lines\n' +
    'RN-0101,Orbit Fire Systems LLC,1,Fire systems maintenance,2027-02-18,2027-02-01,2028-01-31,Public liability each occurrence,each_occurrence,money,2500000,Certificate of insurance,"Public Liability Each occurrence AED 2,500,000 | Certificate number OFS-2027-118 | Limit of indemnity applies per occurrence"\n';

  function splitCsv(text) {
    var rows = [], row = [], cur = '', q = false;
    var s = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) {
        if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return String(v).trim() !== ''; }); });
  }

  function slug(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'field';
  }

  function parseCsv(text) {
    var rows = splitCsv(text);
    if (!rows.length) return { rows: [], errors: ['The file is empty.'] };
    var head = rows[0].map(function (h) { return String(h).trim().toLowerCase().replace(/\s+/g, '_'); });
    var missing = ['vendor', 'submitted', 'doc_lines'].filter(function (c) { return head.indexOf(c) < 0; });
    if (missing.length) return { rows: [], errors: ['Missing column' + (missing.length > 1 ? 's' : '') + ': ' + missing.join(', ') + '. Expected header: ' + COLUMNS.join(', ') + '.'] };
    var out = [];
    for (var i = 1; i < rows.length; i++) {
      var o = {};
      head.forEach(function (h, j) { o[h] = String(rows[i][j] == null ? '' : rows[i][j]).trim(); });
      out.push(o);
    }
    return { rows: out, errors: [] };
  }

  function parseJson(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { rows: [], packets: [], errors: ['That is not valid JSON: ' + e.message] }; }
    if (!Array.isArray(data)) return { rows: [], packets: [], errors: ['The JSON must be an array.'] };
    var packets = [], rows = [];
    data.forEach(function (d) {
      if (d && d.documents && d.fields) packets.push(d);
      else rows.push(d || {});
    });
    return { rows: rows, packets: packets, errors: [] };
  }

  function linesOf(row) {
    var raw = String(row.doc_lines || '');
    var parts = raw.indexOf('|') >= 0 ? raw.split('|') : raw.split('\n');
    return parts.map(function (l) { return String(l).trim(); }).filter(function (l) { return l !== ''; });
  }

  function labelWords(label) {
    var words = String(label).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 3; });
    if (!words.length) return [];
    return [words.slice(0, 2).join(' ')];
  }

  function toPacket(row, index) {
    var lines = linesOf(row);
    var vendor = String(row.vendor || '').trim();
    if (!vendor) return { error: 'row ' + (index + 1) + ': no vendor name' };
    if (!lines.length) return { error: 'row ' + (index + 1) + ' (' + vendor + '): no document lines, so there is nothing to verify against' };
    if (!String(row.submitted || '').trim()) return { error: 'row ' + (index + 1) + ' (' + vendor + '): no submitted value' };
    var label = String(row.field_label || 'Submitted value').trim();
    var basis = String(row.field_basis || 'each_occurrence').trim();
    var type = String(row.field_type || 'money').trim();
    var id = String(row.id || ('IMP-' + (1000 + index))).trim().toUpperCase();
    return {
      packet: {
        id: id,
        vendor: vendor,
        short: vendor,
        tier: Number(row.tier || 1) || 1,
        spend: null,
        currency: '',
        due: String(row.due || row.term_end || '').trim(),
        service: String(row.service || 'Imported renewal').trim(),
        term: { start: String(row.term_start || '').trim(), end: String(row.term_end || row.due || '').trim() },
        registry: {},
        model: null,
        imported: true,
        documents: [{
          doc_id: 'D1',
          name: String(row.doc_name || 'Submitted document').trim(),
          type: 'issuer_document',
          quality: 'imported text',
          pages: [{ page: 1, lines: lines }]
        }],
        fields: [{
          field_id: slug(label),
          label: label,
          definition: label + ', as submitted for this renewal.',
          basis: basis,
          value_type: type,
          unit: String(row.unit || '').trim(),
          submitted: String(row.submitted).trim(),
          doc_labels: labelWords(label).concat(String(row.doc_name || '').toLowerCase() ? [String(row.doc_name).toLowerCase()] : []),
          required: true
        }]
      }
    };
  }

  /* Turn pasted text into packets plus a per-row account of what happened. */
  function read(text) {
    var raw = String(text || '').trim();
    if (!raw) return { packets: [], errors: ['Nothing pasted.'], skipped: [], count: 0 };
    var parsed = raw[0] === '[' || raw[0] === '{' ? parseJson(raw) : parseCsv(raw);
    if (parsed.errors.length) return { packets: [], errors: parsed.errors, skipped: [], count: 0 };
    var packets = (parsed.packets || []).slice();
    var skipped = [];
    (parsed.rows || []).forEach(function (row, i) {
      var r = toPacket(row, i);
      if (r.error) skipped.push(r.error);
      else packets.push(r.packet);
    });
    return { packets: packets, errors: [], skipped: skipped, count: packets.length };
  }

  return { read: read, parseCsv: parseCsv, parseJson: parseJson, toPacket: toPacket, splitCsv: splitCsv, TEMPLATE: TEMPLATE, COLUMNS: COLUMNS };
});
