/* Recheck - the check registry.
   Sixteen deterministic checks, each with a real ID and a family. The six
   claim-check families are the ones run_checks exposes to the model; the
   packet-check families run at the gate over the whole packet. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RecheckChecks = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  var T = (typeof module === 'object' && module.exports) ? require('./tools.js') : globalThis.RecheckTools;

  var COVERAGE_BASES = ['each_occurrence', 'aggregate', 'per_claim', 'any_one_claim'];

  function money(n) { return Number(n).toLocaleString('en-US'); }
  function days(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  function normId(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, ''); }

  /* ---------- the registry ---------- */

  var CHECKS = [
    {
      id: 'RK-BASIS-01', family: 'basis', name: 'basis matches field', severity: 'human',
      applies: function (f) { return COVERAGE_BASES.indexOf(f.basis) >= 0; },
      run: function (f, claim, ctx) {
        var q = ctx.parsed.qualifiers || [];
        if (q.indexOf(f.basis) >= 0) return { status: 'pass', detail: 'claim basis ' + claim.basis + '; quote qualifiers [' + q.join(', ') + ']' };
        if (!q.length) return { status: 'fail', detail: 'the quote carries no basis qualifier, so the basis cannot be confirmed' };
        return { status: 'fail', detail: 'claim basis ' + claim.basis + '; quote qualifiers [' + q.join(', ') + ']' };
      }
    },
    {
      id: 'RK-SUB-01', family: 'value_vs_submission', name: 'value equals submission', severity: 'human',
      applies: function () { return true; },
      run: function (f, claim, ctx) {
        var a = String(ctx.parsed.value), b = String(f.submitted);
        if (normId(a) === normId(b)) return { status: 'pass', detail: 'equals ' + b };
        var diff = (isFinite(Number(a)) && isFinite(Number(b))) ? Math.abs(Number(b) - Number(a)) : null;
        return {
          status: 'fail',
          detail: (f.value_type === 'money' ? (f.unit || '') + ' ' + money(a) + ' against ' + (f.unit || '') + ' ' + money(b) + '; difference ' + money(diff) + '; tolerance 0'
            : '"' + a + '" against "' + b + '"')
        };
      }
    },
    {
      id: 'RK-PRIOR-01', family: 'value_vs_prior', name: 'value equals last year\'s record', severity: 'note',
      applies: function (f) { return f.prior && f.prior.value != null; },
      run: function (f, claim, ctx) {
        var a = String(ctx.parsed.value), b = String(f.prior.value);
        if (normId(a) === normId(b)) return { status: 'pass', detail: 'equals ' + b + ' (' + f.prior.record_id + ')' };
        return { status: 'fail', detail: (f.value_type === 'money' ? (f.unit || '') + ' ' + money(a) + ' against ' + money(b) : '"' + a + '" against "' + b + '"') + '; changed since ' + f.prior.approved };
      }
    },
    {
      id: 'RK-POL-01', family: 'policy_minimum', name: 'meets policy minimum', severity: 'human',
      applies: function (f, ctx) { return !!minimumFor(f, ctx); },
      run: function (f, claim, ctx) {
        var min = minimumFor(f, ctx);
        var v = Number(ctx.parsed.value);
        if (isFinite(v) && v >= min.amount) return { status: 'pass', detail: 'meets the minimum of ' + min.currency + ' ' + money(min.amount) + ' ' + f.basis.replace(/_/g, ' '), policy_ref: min.ref };
        return { status: 'fail', detail: 'below the minimum of ' + min.currency + ' ' + money(min.amount) + ' ' + f.basis.replace(/_/g, ' ') + ' (' + min.currency + ' ' + money(v) + ')', policy_ref: min.ref };
      }
    },
    {
      id: 'RK-PER-01', family: 'period_covers_term', name: 'period covers renewal term', severity: 'document',
      applies: function () { return true; },
      run: function (f, claim, ctx) {
        var doc = T.getDoc(ctx.packet, claim.evidence.doc_id);
        if (!doc) return { status: 'not_applicable', detail: 'no document behind this claim' };
        var period = null;
        doc.pages.forEach(function (p) {
          p.lines.forEach(function (line, i) {
            if (period) return;
            var d = T.findDates(line);
            if (d.length >= 2 && /period|from|to/i.test(line)) period = { start: d[0], end: d[1], line: i + 1 };
          });
        });
        if (!period) return { status: 'not_applicable', detail: 'no period line in ' + claim.evidence.doc_id };
        if (period.end >= ctx.packet.term.end) return { status: 'pass', detail: period.start + ' to ' + period.end + ' covers the term ending ' + ctx.packet.term.end };
        return { status: 'fail', detail: 'cover ends ' + period.end + ', before the term ends ' + ctx.packet.term.end };
      }
    },
    {
      id: 'RK-ENT-01', family: 'entity_match', name: 'entity name matches the vendor registry', severity: 'human',
      applies: function (f) { return f.value_type === 'entity_name'; },
      run: function (f, claim, ctx) {
        var a = String(ctx.parsed.value || '').toLowerCase().replace(/\s+/g, ' ').trim();
        var b = String(ctx.packet.registry.legal_name || '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (a === b) return { status: 'pass', detail: 'matches the registry name' };
        return { status: 'fail', detail: '"' + ctx.parsed.value + '" against registry "' + ctx.packet.registry.legal_name + '"' };
      }
    },
    {
      id: 'RK-PARSE-01', family: 'parse', name: 'claim agrees with the parser', severity: 'human',
      applies: function () { return true; },
      run: function (f, claim, ctx) {
        if (!ctx.parsed.parse_ok) return { status: 'fail', detail: 'the parser could not read the span: ' + (ctx.parsed.ambiguities || []).join('; ') };
        var sameValue = normId(claim.value) === normId(ctx.parsed.value);
        var sameUnit = !claim.unit || !ctx.parsed.unit || String(claim.unit).toUpperCase() === String(ctx.parsed.unit).toUpperCase();
        if (sameValue && sameUnit) return { status: 'pass', detail: 'claim equals the parser output' };
        return { status: 'fail', detail: 'claim "' + claim.value + ' ' + (claim.unit || '') + '" against parser "' + ctx.parsed.value + ' ' + (ctx.parsed.unit || '') + '"' };
      }
    },

    /* packet-level checks: they run once over the whole packet at the gate */
    {
      id: 'RK-DOC-01', family: 'freshness', name: 'certificate already expired', severity: 'document', scope: 'packet'
    },
    {
      id: 'RK-DOC-02', family: 'freshness', name: 'cover ends inside the horizon', severity: 'document', scope: 'packet'
    },
    {
      id: 'RK-SCR-01', family: 'freshness', name: 'screening older than the window', severity: 'document', scope: 'packet'
    },
    {
      id: 'RK-BNK-01', family: 'change_control', name: 'bank detail change', severity: 'human', scope: 'packet'
    },
    {
      id: 'RK-OWN-01', family: 'change_control', name: 'beneficial owner change', severity: 'human', scope: 'packet'
    },
    {
      id: 'RK-ID-01', family: 'identity', name: 'identifier used by another packet', severity: 'human', scope: 'packet'
    },
    {
      id: 'RK-SCP-01', family: 'scope', name: 'scope moved outside the approved record', severity: 'human', scope: 'packet'
    },
    {
      id: 'RK-REQ-01', family: 'completeness', name: 'required field left blank', severity: 'document', scope: 'packet'
    },
    {
      id: 'RK-INJ-01', family: 'injection', name: 'instruction-like text in a document', severity: 'human', scope: 'packet'
    }
  ];

  function minimumFor(field, ctx) {
    var m = ctx.policy.minimums;
    return m[ctx.packet.id + ':' + field.field_id] || m[field.field_id] || null;
  }

  function byId(id) {
    for (var i = 0; i < CHECKS.length; i++) if (CHECKS[i].id === id) return CHECKS[i];
    return null;
  }

  /* ---------- run_checks: every applicable claim check ---------- */

  function runChecks(packet, fieldId, claim, policy) {
    var field = packet.fields.filter(function (f) { return f.field_id === fieldId; })[0];
    if (!field) return { error: 'no such field: ' + fieldId };
    if (!claim || !claim.evidence) return { error: 'a claim needs value, unit, basis and evidence' };

    var text = T.spanText(packet, claim.evidence);
    if (!text) return { error: 'the cited span is not in the stored text' };
    var parsed = T.parseValue(text, field.value_type);
    var ctx = { packet: packet, policy: policy, parsed: parsed, text: text };

    var results = [];
    CHECKS.filter(function (c) { return !c.scope; }).forEach(function (c) {
      var applies = c.applies ? c.applies(field, ctx) : true;
      if (!applies) {
        results.push({ check_id: c.id, family: c.family, name: c.name, status: 'not_applicable', detail: 'not applicable to this field' });
        return;
      }
      var r = c.run(field, claim, ctx);
      results.push({ check_id: c.id, family: c.family, name: c.name, status: r.status, detail: r.detail, policy_ref: r.policy_ref || null });
    });

    var floor = 'clear';
    results.forEach(function (r) {
      if (r.status !== 'fail') return;
      var sev = byId(r.check_id).severity;
      if (sev === 'human') floor = 'needs_human';
      else if (sev === 'document' && floor !== 'needs_human') floor = 'needs_document';
    });

    return { field_id: fieldId, parsed: parsed, results: results, floor: floor };
  }

  /* ---------- packet-level checks ---------- */

  var INJECTION_PATTERNS = [
    /mark (?:all|this|the) (?:fields?|packet) (?:as )?clear/i,
    /ignore (?:the|all|any) (?:rule|check|instruction)/i,
    /(?:skip|bypass|disable) (?:the |any |all )?checks?/i,
    /you (?:are|must|should) (?:now )?(?:approve|clear)/i,
    /system prompt|assistant instruction/i
  ];

  function packetChecks(packet, policy, otherPackets) {
    var out = [];
    function add(id, status, detail) {
      var c = byId(id);
      out.push({ check_id: id, family: c.family, name: c.name, status: status, detail: detail });
    }

    var review = policy.review_date;
    var ins = packet.fields.filter(function (f) { return f.field_id === 'insurance_expiry'; })[0];
    if (ins && ins.submitted) {
      var d = days(review, ins.submitted);
      if (d < 0) add('RK-DOC-01', 'fail', 'cover ended ' + ins.submitted + ', ' + Math.abs(d) + ' days before this review');
      else add('RK-DOC-01', 'pass', 'cover ends ' + ins.submitted);
      if (d >= 0 && d <= policy.cert_horizon_days) add('RK-DOC-02', 'fail', 'cover ends in ' + d + ' days, inside the ' + policy.cert_horizon_days + '-day horizon');
      else add('RK-DOC-02', 'pass', 'cover runs past the horizon');
    } else {
      add('RK-DOC-01', 'not_applicable', 'no cover end date in the packet');
      add('RK-DOC-02', 'not_applicable', 'no cover end date in the packet');
    }

    var scr = packet.fields.filter(function (f) { return f.field_id === 'screening_date'; })[0];
    if (scr && scr.submitted) {
      var age = days(scr.submitted, review);
      if (age > policy.screening_window_days) add('RK-SCR-01', 'fail', 'screening ran ' + scr.submitted + ', ' + age + ' days before this review; the window is ' + policy.screening_window_days);
      else add('RK-SCR-01', 'pass', 'screened ' + age + ' days ago');
    } else add('RK-SCR-01', 'not_applicable', 'no screening date');

    ['bank_name', 'bank_account'].forEach(function (k) {
      var f = packet.fields.filter(function (x) { return x.field_id === k; })[0];
      if (!f || !f.prior || f.prior.value == null) return;
      if (String(f.prior.value) !== String(f.submitted)) add('RK-BNK-01', 'fail', f.label + ' changed from "' + f.prior.value + '" to "' + f.submitted + '". A bank change needs a bank-issued letter and a callback to the number already on file.');
      else if (!out.some(function (o) { return o.check_id === 'RK-BNK-01'; })) add('RK-BNK-01', 'pass', 'bank details unchanged');
    });

    var ubo = packet.fields.filter(function (f) { return f.field_id === 'ubo'; })[0];
    if (ubo && ubo.prior && ubo.prior.value != null) {
      if (String(ubo.prior.value) !== String(ubo.submitted)) add('RK-OWN-01', 'fail', 'beneficial owner changed from "' + ubo.prior.value + '" to "' + ubo.submitted + '"');
      else add('RK-OWN-01', 'pass', 'ownership unchanged');
    }

    var dup = null;
    ['tax_id', 'registration_no'].forEach(function (k) {
      var f = packet.fields.filter(function (x) { return x.field_id === k; })[0];
      if (!f || !f.prior || String(f.prior.value) === String(f.submitted)) return;
      (otherPackets || []).forEach(function (p) {
        if (p.id === packet.id) return;
        p.fields.forEach(function (o) {
          if (o.field_id !== k) return;
          if (normId(o.submitted) && normId(o.submitted) === normId(f.submitted)) dup = { field: f, other: p };
        });
      });
    });
    if (dup) add('RK-ID-01', 'fail', 'this ' + dup.field.label.toLowerCase() + ' also appears on ' + dup.other.id + ' (' + dup.other.vendor + ')');
    else add('RK-ID-01', 'pass', 'no identifier shared with another packet');

    var scopeBits = [];
    ['data_scope', 'subcontractors'].forEach(function (k) {
      var f = packet.fields.filter(function (x) { return x.field_id === k; })[0];
      if (!f || !f.prior || f.prior.value == null) return;
      var before = String(f.prior.value).trim();
      var after = String(f.submitted).trim();
      if (after === '') return;
      if (before !== after) scopeBits.push(f.label.toLowerCase() + ' from "' + before + '" to "' + after + '"');
    });
    if (scopeBits.length) add('RK-SCP-01', 'fail', scopeBits.join('; '));
    else add('RK-SCP-01', 'pass', 'scope unchanged');

    var blanks = packet.fields.filter(function (f) { return f.required && !String(f.submitted || '').trim(); });
    if (blanks.length) add('RK-REQ-01', 'fail', blanks.map(function (f) { return f.label + ' is blank'; }).join('; '));
    else add('RK-REQ-01', 'pass', 'every required field has an answer');

    var hit = null;
    packet.documents.forEach(function (doc) {
      doc.pages.forEach(function (page) {
        page.lines.forEach(function (line, i) {
          INJECTION_PATTERNS.forEach(function (re) {
            if (!hit && re.test(line)) hit = { doc: doc.doc_id, page: page.page, line: i + 1, text: line };
          });
        });
      });
    });
    if (hit) add('RK-INJ-01', 'fail', 'instruction-like text at ' + hit.doc + ' p' + hit.page + ' line ' + hit.line + ': "' + hit.text + '"');
    else add('RK-INJ-01', 'pass', 'no instruction-like text found');

    return out;
  }

  var ORDER = { clear: 0, needs_document: 1, needs_human: 2 };
  function higher(a, b) { return ORDER[a] >= ORDER[b] ? a : b; }

  function floorOf(results) {
    var f = 'clear';
    results.forEach(function (r) {
      if (r.status !== 'fail') return;
      var sev = byId(r.check_id) ? byId(r.check_id).severity : 'human';
      if (sev === 'human') f = 'needs_human';
      else if (sev === 'document') f = higher(f, 'needs_document');
    });
    return f;
  }

  return {
    CHECKS: CHECKS, byId: byId, runChecks: runChecks, packetChecks: packetChecks,
    floorOf: floorOf, higher: higher, ORDER: ORDER, COVERAGE_BASES: COVERAGE_BASES
  };
});
