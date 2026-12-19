/* Recheck - engine.
   Pure functions: no DOM, no network, no model call. Everything a decision
   rests on is computed from the packet in front of it. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Recheck = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  var DAY = 86400000;

  /* ---------- normalising ---------- */

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u2010-\u2015]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function normEntity(s) {
    return norm(s)
      .replace(/&/g, 'and')
      .replace(/\bpvt\.?\s*ltd\.?\b/g, 'private limited')
      .replace(/\bprivate\s+ltd\.?\b/g, 'private limited')
      .replace(/\bfz-?llc\b/g, 'fz llc')
      .replace(/[.,]+$/, '');
  }

  function normId(s) {
    return norm(s).replace(/[^a-z0-9]/g, '');
  }

  var MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

  function parseDate(s) {
    var v = norm(s);
    if (!v) return null;
    var m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + '-' + pad(m[2]) + '-' + pad(m[1]);
    m = v.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
    if (m && MONTHS.indexOf(m[2]) >= 0) return m[3] + '-' + pad(MONTHS.indexOf(m[2]) + 1) + '-' + pad(m[1]);
    m = v.match(/^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
    if (m && MONTHS.indexOf(m[1]) >= 0) return m[3] + '-' + pad(MONTHS.indexOf(m[1]) + 1) + '-' + pad(m[2]);
    return null;
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function toTime(iso) { return Date.parse(iso + 'T00:00:00Z'); }

  function daysBetween(a, b) { return Math.round((toTime(b) - toTime(a)) / DAY); }

  function normFor(field, value) {
    if (field.type === 'date') return parseDate(value) || norm(value);
    if (field.type === 'entity') return normEntity(value);
    if (field.type === 'id') return normId(value);
    return norm(value);
  }

  function sameValue(field, a, b) {
    if (field.type === 'date') {
      var da = parseDate(a), db = parseDate(b);
      if (da && db) return da === db;
    }
    return normFor(field, a) === normFor(field, b);
  }

  /* ---------- reading documents ---------- */

  function lines(doc) {
    return String(doc.text || '').split('\n');
  }

  // Every line of every document that contains the submitted value, verbatim
  // after whitespace and case are flattened. Lines that also carry a label for
  // the field are returned first, because those are the ones a reader would cite.
  function findValue(docs, field, value) {
    var target = norm(value);
    if (!target || target.length < 3) return [];
    var hits = [];
    docs.forEach(function (doc) {
      lines(doc).forEach(function (line, i) {
        if (!line.trim()) return;
        if (norm(line).indexOf(target) === -1) return;
        var labelled = hasLabel(line, field.labels);
        hits.push({ doc: doc.name, line: i + 1, span: line.trim(), labelled: labelled });
      });
    });
    hits.sort(function (a, b) { return (b.labelled ? 1 : 0) - (a.labelled ? 1 : 0); });
    return hits;
  }

  function hasLabel(line, labels) {
    var l = norm(line);
    return labels.some(function (lab) {
      return l.indexOf(lab + ':') === 0 || l.indexOf(lab + ' -') === 0;
    });
  }

  // What a document says the field is, when the document labels it.
  function labelValue(docs, field) {
    for (var d = 0; d < docs.length; d++) {
      var ls = lines(docs[d]);
      for (var i = 0; i < ls.length; i++) {
        var line = ls[i];
        var l = norm(line);
        for (var k = 0; k < field.labels.length; k++) {
          var lab = field.labels[k];
          var at = l.indexOf(lab + ':');
          if (at === 0) {
            return { doc: docs[d].name, line: i + 1, span: line.trim(), value: line.slice(line.indexOf(':') + 1).trim() };
          }
        }
      }
    }
    return null;
  }

  function bankIssued(docs) {
    return docs.some(function (d) { return /bank letter/i.test(d.name); });
  }

  /* ---------- the packet ---------- */

  function diff(packet, fields) {
    var out = [];
    fields.forEach(function (f) {
      var before = packet.previous[f.key] || '';
      var after = packet.submission[f.key] || '';
      if (!sameValue(f, before, after)) out.push({ key: f.key, label: f.label, before: before, after: after });
    });
    return out;
  }

  function evaluate(packet, ctx) {
    var fields = ctx.fields, policy = ctx.policy, rules = ctx.rules;
    var changed = diff(packet, fields);
    var changedKeys = changed.map(function (c) { return c.key; });

    var rows = fields.map(function (f) {
      var value = packet.submission[f.key];
      var matches = value ? findValue(packet.documents, f, value) : [];
      var lv = labelValue(packet.documents, f);
      var status;
      if (!String(value || '').trim()) status = 'blank';
      else if (matches.length) status = 'supported';
      else if (lv && !sameValue(f, lv.value, value)) status = 'contradicted';
      else status = 'absent';
      return {
        key: f.key, label: f.label, value: value, status: status,
        matches: matches, labelValue: status === 'contradicted' ? lv : null,
        changed: changedKeys.indexOf(f.key) >= 0,
        before: packet.previous[f.key] || ''
      };
    });

    function row(key) { return rows.filter(function (r) { return r.key === key; })[0]; }

    var findings = [];

    function add(ruleId, decision, title, detail, evidence) {
      var rule = rules.filter(function (r) { return r.id === ruleId; })[0];
      findings.push({ ruleId: ruleId, ruleName: rule ? rule.name : '', decision: decision, title: title, detail: detail, evidence: evidence || null });
    }

    /* R01 - a value with no document behind it */
    rows.forEach(function (r) {
      if (r.status !== 'absent') return;
      if (r.key === 'subcontractors') return; // blank is R09, an unsupported answer is R01
      add('R01', 'request',
        r.label + ' has no document behind it',
        'The submission says "' + r.value + '". No attached document contains that value, so nothing in this packet supports it.',
        null);
    });

    /* R02 - the submission contradicts a document */
    rows.forEach(function (r) {
      if (r.status !== 'contradicted') return;
      add('R02', 'hold',
        'The submission contradicts ' + r.labelValue.doc,
        'On ' + r.label.toLowerCase() + ', the submission says "' + r.value + '" and the document says "' + r.labelValue.value + '". One of them is wrong and the packet cannot settle which.',
        { doc: r.labelValue.doc, line: r.labelValue.line, span: r.labelValue.span });
    });

    /* R03 - bank detail change */
    var bankChanged = ['bank_name', 'bank_account'].filter(function (k) { return changedKeys.indexOf(k) >= 0; });
    if (bankChanged.length) {
      var bankRows = bankChanged.map(row);
      var cited = [];
      bankRows.forEach(function (r) {
        (r.matches || []).forEach(function (m) { if (cited.indexOf(m.doc) === -1) cited.push(m.doc); });
      });
      var nonBank = cited.filter(function (n) { return !/bank letter/i.test(n); });
      add('R03', 'hold',
        'Bank details changed',
        'The submission changes ' + bankChanged.map(function (k) { return row(k).label.toLowerCase(); }).join(' and ') + '. ' +
        (cited.length
          ? 'The new details appear only in ' + cited.join(', ') + ', which the vendor wrote. ' + (bankIssued(packet.documents) ? 'The bank letter on file still shows the old account.' : 'No bank-issued letter is attached.')
          : 'No bank-issued letter is attached.') +
        ' A change of account is the single most common payment-diversion route, so it is never cleared from paperwork alone.',
        cited.length ? { doc: cited[0], line: (bankRows[0].matches[0] || {}).line, span: (bankRows[0].matches[0] || {}).span } : null);
    }

    /* R04 - ownership change */
    if (changedKeys.indexOf('ubo') >= 0) {
      var u = row('ubo');
      add('R04', 'hold',
        'Beneficial owner changed',
        'The approved record says "' + u.before + '". The submission says "' + u.value + '". A new owner means new screening and a fresh risk decision, whatever the declaration form says.',
        u.matches && u.matches[0] ? { doc: u.matches[0].doc, line: u.matches[0].line, span: u.matches[0].span } : null);
    }

    /* R05 - cover expiring inside the horizon */
    var ins = row('insurance_expiry');
    if (ins && ins.value && parseDate(ins.value)) {
      var dToExpiry = daysBetween(policy.reviewDate, parseDate(ins.value));
      if (dToExpiry < 0) {
        add('R10', 'request', 'Public liability cover has expired',
          'Cover ended on ' + parseDate(ins.value) + ', ' + Math.abs(dToExpiry) + ' days before this review. An expired certificate is not cover.',
          ins.matches[0] ? { doc: ins.matches[0].doc, line: ins.matches[0].line, span: ins.matches[0].span } : null);
      } else if (dToExpiry <= policy.certHorizonDays) {
        add('R05', 'request', 'Cover expires in ' + dToExpiry + ' days',
          'Public liability cover ends on ' + parseDate(ins.value) + ', inside the ' + policy.certHorizonDays + '-day horizon. The renewal certificate is needed before this packet clears.',
          ins.matches[0] ? { doc: ins.matches[0].doc, line: ins.matches[0].line, span: ins.matches[0].span } : null);
      }
    }

    /* R10 - any other certificate already expired */
    var iso = row('iso_expiry');
    if (iso && iso.value && parseDate(iso.value) && daysBetween(policy.reviewDate, parseDate(iso.value)) < 0) {
      add('R10', 'request', 'ISO 27001 certificate has expired',
        'The certificate in the packet expired on ' + parseDate(iso.value) + '. It cannot be counted as current cover.',
        iso.matches[0] ? { doc: iso.matches[0].doc, line: iso.matches[0].line, span: iso.matches[0].span } : null);
    }

    /* R06 - screening older than the window */
    var sc = row('screening_date');
    if (sc && sc.value && parseDate(sc.value)) {
      var age = daysBetween(parseDate(sc.value), policy.reviewDate);
      if (age > policy.screeningWindowDays) {
        add('R06', 'request', 'Last screening is ' + age + ' days old',
          'Screening ran on ' + parseDate(sc.value) + '. The window is ' + policy.screeningWindowDays + ' days, so it needs re-running at the current ownership.',
          sc.matches[0] ? { doc: sc.matches[0].doc, line: sc.matches[0].line, span: sc.matches[0].span } : null);
      }
    }

    /* R07 - identifier new in this submission and already used elsewhere */
    ['registration_no', 'tax_id'].forEach(function (k) {
      if (changedKeys.indexOf(k) === -1) return;
      var r = row(k);
      var mine = normFor({ type: 'id' }, r.value);
      if (!mine) return;
      var others = (ctx.packets || []).filter(function (p) {
        if (p.id === packet.id) return false;
        return [p.submission[k], p.previous[k]].some(function (v) { return v && normFor({ type: 'id' }, v) === mine; });
      });
      if (others.length) {
        add('R07', 'hold', 'This ' + r.label.toLowerCase() + ' already belongs to another vendor',
          'The number in this submission also appears on ' + others.map(function (p) { return p.id + ' (' + p.vendor + ')'; }).join(', ') + '. Either a number was mistyped or two records describe the same legal entity. Both need a human.',
          null);
      }
    });

    /* R08 - scope drift. A blank subcontractor line is a gap (R09), not drift. */
    var ds = row('data_scope');
    var sub = row('subcontractors');
    var subsMoved = changedKeys.indexOf('subcontractors') >= 0 && String(sub.value || '').trim() !== '';
    if (changedKeys.indexOf('data_scope') >= 0 || subsMoved) {
      var bits = [];
      if (changedKeys.indexOf('data_scope') >= 0) bits.push('personal data processed goes from "' + ds.before + '" to "' + ds.value + '"');
      if (subsMoved) bits.push('subcontractors go from "' + (sub.before || 'none') + '" to "' + sub.value + '"');
      add('R08', 'hold', 'Scope moved outside what was approved',
        'The ' + bits.join(', and the ') + '. A new category of personal data or a new processor changes the risk the organisation accepted, so it is a decision, not a document request.',
        ds.matches[0] ? { doc: ds.matches[0].doc, line: ds.matches[0].line, span: ds.matches[0].span } : null);
    }

    /* R09 - required field left blank */
    var required = policy.requiredByTier[packet.tier] || [];
    required.forEach(function (k) {
      var r = row(k);
      if (r && r.status === 'blank') {
        add('R09', 'request', r.label + ' is blank',
          'Tier ' + packet.tier + ' requires this field. The submission leaves it empty, so the record cannot be completed.',
          null);
      }
    });

    var decision = findings.some(function (f) { return f.decision === 'hold'; }) ? 'hold'
      : findings.some(function (f) { return f.decision === 'request'; }) ? 'request'
        : 'clear';

    var decisive = findings.filter(function (f) { return f.decision === 'hold'; })[0]
      || findings.filter(function (f) { return f.decision === 'request'; })[0] || null;

    var result = {
      packet: packet,
      decisive: decisive,
      changed: changed,
      rows: rows,
      findings: findings,
      decision: decision,
      documentsRead: packet.documents.length,
      valuesChecked: rows.filter(function (r) { return r.status !== 'blank'; }).length,
      risk: riskScore(packet, policy),
      draft: decision === 'request' ? requestDraft(packet, findings) : '',
      callback: decision === 'hold' ? callbackNote(packet, findings) : ''
    };
    return result;
  }

  /* ---------- what the person still has to do ---------- */

  function requestDraft(packet, findings) {
    var asks = findings.filter(function (f) { return f.decision === 'request'; });
    if (!asks.length) return '';
    var seen = {};
    var list = [];
    asks.forEach(function (f) {
      var line = askFor(f);
      if (line && !seen[line]) { seen[line] = 1; list.push(line); }
    });
    var name = (packet.submission.legal_name || packet.vendor);
    return 'Subject: Renewal ' + packet.id + ' - ' + name + ' - documents needed\n\n' +
      'Hello,\n\n' +
      'We are completing the annual reassessment of ' + name + ' (' + packet.id + '). ' +
      'To finish it we need the following:\n\n' +
      list.map(function (l, i) { return (i + 1) + '. ' + l; }).join('\n') + '\n\n' +
      'Please send these as PDFs issued by the party named in each item. A note from your own team is not enough for the insurance and screening items.\n\n' +
      'Thank you,\nVendor Risk - Renewals';
  }

  function askFor(f) {
    if (f.ruleId === 'R01') {
      var m = f.title.match(/^(.*) has no document behind it$/);
      return m ? 'A document that shows your ' + m[1].toLowerCase() + ' as stated in the submission.' : null;
    }
    if (f.ruleId === 'R05') return 'The renewed public liability certificate, effective from the current expiry date.';
    if (f.ruleId === 'R06') return 'A screening report run within the last 180 days, covering the current owners.';
    if (f.ruleId === 'R09') {
      var m2 = f.title.match(/^(.*) is blank$/);
      return m2 ? 'An answer for "' + m2[1] + '".' : null;
    }
    if (f.ruleId === 'R10') return 'A current certificate. The one attached has expired.';
    return null;
  }

  function callbackNote(packet, findings) {
    var holds = findings.filter(function (f) { return f.decision === 'hold'; });
    if (!holds.length) return '';
    var lines = holds.map(function (f) { return '- ' + f.title + '. ' + holdAction(f); });
    return 'Before anything moves:\n' + lines.join('\n');
  }

  function holdAction(f) {
    if (f.ruleId === 'R03') return 'Call the finance contact on the number already in the record, not a number from this email, and confirm the account change in writing from the bank.';
    if (f.ruleId === 'R04') return 'Screen the new owner, then decide whether the relationship continues on the same terms.';
    if (f.ruleId === 'R07') return 'Check whether these are two records of one legal entity, and correct the identifier before either packet is approved.';
    if (f.ruleId === 'R08') return 'Send the new scope for a privacy review and decide whether the contract covers it.';
    if (f.ruleId === 'R02') return 'Ask the vendor which value is correct, and get the issuing party to confirm it.';
    return 'Decide, and record the reason.';
  }

  /* ---------- the queue ---------- */

  function riskScore(packet, policy) {
    var tierWeight = packet.tier === 1 ? 3 : packet.tier === 2 ? 2 : 1;
    var spend = Math.min(3, Math.log10(Math.max(1000, packet.spend) / 10000) / 1);
    var dueIn = daysBetween(policy.reviewDate, packet.due);
    var urgency = dueIn <= 30 ? 3 : dueIn <= 60 ? 2 : 1;
    return Math.round((tierWeight * 2 + spend + urgency) * 10) / 10;
  }

  function runQueue(packets, ctx) {
    var results = packets.map(function (p) { return evaluate(p, ctx); });
    results.sort(function (a, b) { return b.risk - a.risk; });
    var by = { clear: [], request: [], hold: [] };
    results.forEach(function (r) { by[r.decision].push(r); });
    return {
      results: results,
      by: by,
      totals: {
        packets: results.length,
        documents: results.reduce(function (n, r) { return n + r.documentsRead; }, 0),
        values: results.reduce(function (n, r) { return n + r.valuesChecked; }, 0),
        findings: results.reduce(function (n, r) { return n + r.findings.length; }, 0)
      }
    };
  }

  function workPlan(run, rules) {
    var RULES_BY_ID = {};
    (rules || []).forEach(function (r) { RULES_BY_ID[r.id] = r; });
    var lines = [];
    if (run.by.clear.length) {
      lines.push({
        kind: 'clear',
        head: run.by.clear.length + (run.by.clear.length === 1 ? ' packet can clear today' : ' packets can clear today'),
        body: run.by.clear.map(function (r) { return r.packet.vendor; }).join('; ') + '. Every required value is backed by a document, nothing is contradicted, nothing has expired and nothing moved outside what was approved.'
      });
    }
    if (run.by.request.length) {
      lines.push({
        kind: 'request',
        head: run.by.request.length + (run.by.request.length === 1 ? ' packet is waiting on the vendor' : ' packets are waiting on the vendor'),
        body: run.by.request.map(function (r) { return r.packet.vendor + ': ' + asks(r).join(' '); }).join(' ')
      });
    }
    if (run.by.hold.length) {
      lines.push({
        kind: 'hold',
        head: run.by.hold.length + (run.by.hold.length === 1 ? ' packet needs your decision' : ' packets need your decision'),
        body: run.by.hold.map(function (r) {
          var list = r.findings.filter(function (f) { return f.decision === 'hold'; }).map(function (f) {
            var rule = RULES_BY_ID[f.ruleId];
            return rule && rule.short ? rule.short : f.title;
          });
          return r.packet.vendor + ' (' + list.join('; ') + ').';
        }).join(' ')
      });
    }
    return lines;
  }

  function asks(result) {
    return result.findings.filter(function (f) { return f.decision === 'request'; }).map(function (f) {
      var a = askFor(f);
      return a ? a.charAt(0).toUpperCase() + a.slice(1) : null;
    }).filter(Boolean);
  }

  /* ---------- reviewer decisions and rule tuning ---------- */

  var SEVERITY = { clear: 0, request: 1, hold: 2 };

  function recordDecision(ledger, result, reviewerDecision, reason, at) {
    var entry = {
      at: at || new Date().toISOString(),
      packetId: result.packet.id,
      vendor: result.packet.vendor,
      agentDecision: result.decision,
      reviewerDecision: reviewerDecision,
      reason: reason || '',
      rules: result.findings.map(function (f) { return f.ruleId; }),
      overridden: []
    };
    result.findings.forEach(function (f) {
      if (SEVERITY[reviewerDecision] < SEVERITY[f.decision]) entry.overridden.push(f.ruleId);
    });
    ledger.push(entry);
    return entry;
  }

  function ruleStats(ledger, rules) {
    return rules.map(function (rule) {
      var appears = 0, over = 0;
      ledger.forEach(function (e) {
        if (e.rules.indexOf(rule.id) === -1) return;
        appears++;
        if (e.overridden.indexOf(rule.id) >= 0) over++;
      });
      var rate = appears ? over / appears : 0;
      return {
        rule: rule, appears: appears, overridden: over, rate: rate,
        propose: appears >= 3 && rate >= 0.5
      };
    });
  }

  /* ---------- gate for model output ---------- */

  function gateModelOutput(text, documents) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) {
      return { ok: false, error: 'That is not valid JSON: ' + e.message, items: [] };
    }
    if (!Array.isArray(parsed)) parsed = [parsed];
    var items = parsed.map(function (item, i) {
      var value = String(item.value == null ? '' : item.value);
      var quote = String(item.quote == null ? '' : item.quote);
      var where = null;
      documents.forEach(function (d) {
        if (where) return;
        var ls = lines(d);
        for (var j = 0; j < ls.length; j++) {
          if (quote && norm(ls[j]).indexOf(norm(quote)) >= 0) { where = { doc: d.name, line: j + 1, span: ls[j].trim() }; return; }
        }
      });
      var ok = !!(value && quote && where);
      return {
        i: i, field: item.field || '(unnamed)', value: value, quote: quote, ok: ok, where: where,
        reason: !value ? 'no value' : !quote ? 'no quote supplied' : !where ? 'the quote is not in any attached document' : 'quote found'
      };
    });
    return { ok: items.every(function (x) { return x.ok; }), items: items };
  }

  return {
    norm: norm, normEntity: normEntity, normId: normId, parseDate: parseDate,
    daysBetween: daysBetween, sameValue: sameValue, findValue: findValue,
    labelValue: labelValue, diff: diff, evaluate: evaluate, runQueue: runQueue,
    workPlan: workPlan, requestDraft: requestDraft, callbackNote: callbackNote,
    recordDecision: recordDecision, ruleStats: ruleStats, riskScore: riskScore, holdAction: holdAction, askFor: askFor,
    gateModelOutput: gateModelOutput, SEVERITY: SEVERITY
  };
});
