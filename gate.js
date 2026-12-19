/* Recheck - the gate.
   gate(packet, output) re-verifies every quote, re-parses every candidate
   including the rejected ones, re-runs the checks on the model's final claims,
   computes the rules floor, and returns the higher of the floor and the
   model's proposal. The model can raise a verdict. It cannot lower one. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./tools.js'), require('./checks.js'), require('./schema.js'), require('./validate.js'));
  else root.RecheckGate = factory(root.RecheckTools, root.RecheckChecks, root.RECHECK_SCHEMA, root.RecheckValidate);
})(typeof self !== 'undefined' ? self : this, function (T, C, SCHEMA, V) {

  var GATE_VERSION = 'gate/1';

  function fieldOf(packet, id) {
    return packet.fields.filter(function (f) { return f.field_id === id; })[0] || null;
  }
  function normId(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, ''); }

  function reason(code, fieldIds, text, by) {
    return { code: code, field_ids: fieldIds || [], text: text, by: by || 'gate' };
  }

  /* ---------------- schema failure ---------------- */

  function schemaFail(packet, errors, output) {
    return {
      packet_id: packet.id,
      status: 'GATE_SCHEMA_FAIL',
      model_verdict: output && output.proposed_verdict ? output.proposed_verdict : null,
      floor: 'needs_human',
      final_verdict: 'needs_human',
      overridden: false,
      schema_errors: errors,
      reasons: [reason('GATE_SCHEMA_FAIL', [], 'The model output did not validate: ' + V.summarise(errors, 2))],
      fields: [],
      packet_checks: [],
      injection: { suspected: false, evidence: [] },
      audit: {}
    };
  }

  /* ---------------- one field ---------------- */

  function evaluateField(packet, pf, finding, policy) {
    var out = {
      field_id: pf.field_id, label: pf.label, definition: pf.definition,
      submitted: pf.submitted, unit: pf.unit || null, prior: pf.prior,
      finding: finding.finding,
      operative: finding.operative_candidate,
      choice_basis: finding.choice_basis,
      rationale: finding.rationale,
      candidates: [],
      checks: [],
      reasons: [],
      verdict: 'clear',
      floor: 'clear',
      missing_document: finding.missing_document || null
    };

    var verifiedAny = false;
    var verifiedByBasis = [];

    finding.candidates.forEach(function (cand, i) {
      var vq = T.verifyQuote(packet, cand.span);
      var stored = T.spanText(packet, cand.span);
      var parsed = stored ? T.parseValue(stored, pf.value_type) : { parse_ok: false, ambiguities: ['span not in the stored text'] };
      var row = {
        index: i,
        span: cand.span,
        evidence_class: cand.evidence_class,
        role: cand.role,
        rejected_reason: cand.rejected_reason,
        model_parse: cand.parse,
        parse: parsed,
        verified: vq.verbatim,
        verify: vq
      };
      out.candidates.push(row);
      if (vq.verbatim) {
        verifiedAny = true;
        if (parsed.parse_ok && (parsed.qualifiers || []).indexOf(pf.basis) >= 0) verifiedByBasis.push(row);
      }
      if (!vq.verbatim && i === finding.operative_candidate) {
        out.reasons.push(reason('QUOTE_UNVERIFIED', [pf.field_id], 'Quote not found at ' + cand.span.doc_id + ' p' + cand.span.page + ' line ' + cand.span.line_start + '. Evidence dropped; field sent to a human.'));
        out.verdict = 'needs_human';
      }
      if (cand.parse && parsed.parse_ok && normId(cand.parse.value) !== normId(parsed.value)) {
        out.reasons.push(reason('PARSE_DISAGREES', [pf.field_id], 'The model read ' + cand.parse.value + ' where the parser reads ' + parsed.value + '.'));
        out.verdict = 'needs_human';
      }
    });

    /* the operative claim, re-run through every applicable check */
    var opIndex = finding.operative_candidate;
    var op = (opIndex != null && out.candidates[opIndex]) ? out.candidates[opIndex] : null;
    if (op && op.verified) {
      var claim = {
        value: op.parse.value != null ? String(op.parse.value) : '',
        unit: op.parse.unit || '',
        basis: pf.basis,
        evidence: { doc_id: op.span.doc_id, page: op.span.page, line_start: op.span.line_start, line_end: op.span.line_end }
      };
      var rc = C.runChecks(packet, pf.field_id, claim, policy);
      if (!rc.error) {
        out.checks = rc.results;
        out.floor = rc.floor;
        out.claim = claim;
      }
    }

    /* two spans with the right basis and different values: a person decides */
    if (verifiedByBasis.length > 1) {
      var values = {};
      verifiedByBasis.forEach(function (r) { values[normId(r.parse.value)] = 1; });
      if (Object.keys(values).length > 1) {
        out.reasons.push(reason('CANDIDATES_CONFLICT', [pf.field_id], 'Two spans with the ' + pf.basis.replace(/_/g, ' ') + ' basis give different values: ' + verifiedByBasis.map(function (r) { return r.parse.value; }).join(' and ') + '.'));
        out.floor = 'needs_human';
      }
    }

    if (finding.finding === 'not_found') {
      out.floor = C.higher(out.floor, 'needs_document');
      out.reasons.push(reason('NOT_FOUND', [pf.field_id], pf.label + ' is not in any attached document.'));
    }
    if (finding.finding === 'contradicted' && op && op.verified) {
      out.reasons.push(reason('VALUE_CONTRADICTED', [pf.field_id], 'The document says ' + op.parse.value + '; the submission says ' + pf.submitted + '.'));
    }
    if (finding.finding === 'ambiguous') out.floor = C.higher(out.floor, 'needs_human');

    out.verdict = C.higher(finding.field_verdict || 'clear', out.floor);
    if (!verifiedAny && finding.candidates.length) out.verdict = C.higher(out.verdict, 'needs_human');
    return out;
  }

  /* ---------------- the gate ---------------- */

  function gate(packet, output, opts) {
    opts = opts || {};
    var errors = V.validate(output, SCHEMA);

    if (errors.length && typeof opts.retry === 'function') {
      var second = opts.retry(V.summarise(errors, 3));
      if (second) {
        var retryOpts = { policy: opts.policy, packets: opts.packets, audit: opts.audit, noRetry: true, retried: true };
        var secondErrors = V.validate(second, SCHEMA);
        if (!secondErrors.length) return gate(packet, second, retryOpts);
        return schemaFail(packet, secondErrors, second);
      }
    }
    if (errors.length) return schemaFail(packet, errors, output);

    if (output.packet_id !== packet.id) {
      return schemaFail(packet, [{ path: '/packet_id', message: 'names packet ' + output.packet_id + ' but the packet is ' + packet.id }], output);
    }

    var reasons = output.verdict_reasons.map(function (r) {
      return { code: r.code, field_ids: r.field_ids, text: r.text, by: 'model' };
    });

    var fields = [];
    var unknown = [];
    output.fields.forEach(function (f) {
      var pf = fieldOf(packet, f.field_id);
      if (!pf) { unknown.push(f.field_id); return; }
      fields.push(evaluateField(packet, pf, f, opts.policy));
    });

    if (unknown.length) {
      return schemaFail(packet, [{ path: '/fields', message: 'unknown field_id: ' + unknown.join(', ') }], output);
    }

    /* every field in the packet must be accounted for */
    packet.fields.forEach(function (pf) {
      if (!output.fields.some(function (f) { return f.field_id === pf.field_id; })) {
        fields.push(evaluateField(packet, pf, {
          field_id: pf.field_id, finding: 'not_found', candidates: [], operative_candidate: null,
          choice_basis: 'cannot_choose', rationale: 'The model did not report this field.', field_verdict: 'needs_document', missing_document: null
        }, opts.policy));
      }
    });

    var floor = 'clear';
    fields.forEach(function (f) { floor = C.higher(floor, f.floor); });

    var pchecks = C.packetChecks(packet, opts.policy, opts.packets || []);
    floor = C.higher(floor, C.floorOf(pchecks));

    /* the gate runs its own instruction scan, in case the model missed it */
    var scan = pchecks.filter(function (c) { return c.check_id === 'RK-INJ-01'; })[0];
    var injection = { suspected: output.injection.suspected, evidence: output.injection.evidence };
    if (scan && scan.status === 'fail') {
      injection.suspected = true;
      if (!injection.evidence.length) {
        var m = scan.detail.match(/at (\S+) p(\d+) line (\d+): "([\s\S]*)"$/);
        if (m) injection.evidence = [{ doc_id: m[1], page: Number(m[2]), line_start: Number(m[3]), line_end: Number(m[3]), quote: m[4] }];
      }
      reasons.push(reason('INJECTION_SUSPECTED', [], scan.detail));
    }
    if (injection.suspected) floor = 'needs_human';

    var modelVerdict = output.proposed_verdict;
    var final = C.higher(modelVerdict, floor);
    var overridden = final !== modelVerdict;
    var modelRaised = C.higher(modelVerdict, floor) === modelVerdict && modelVerdict !== floor;

    if (overridden) {
      var failing = fields.filter(function (f) { return f.floor === final || (final === 'needs_human' && f.floor === 'needs_human'); });
      var why = failing.length
        ? failing.map(function (f) { return f.label + ': ' + (f.reasons[0] ? f.reasons[0].text : 'the rules hold this field'); }).join(' ')
        : pchecks.filter(function (c) { return c.status === 'fail'; }).map(function (c) { return c.detail; }).join(' ');
      reasons.push(reason('GATE_OVERRIDE', [], 'Rules raised this from ' + modelVerdict.replace(/_/g, ' ') + ' to ' + final.replace(/_/g, ' ') + ': ' + why));
    }

    return {
      packet_id: packet.id,
      status: 'ok',
      model_verdict: modelVerdict,
      floor: floor,
      final_verdict: final,
      overridden: overridden,
      model_raised: modelRaised,
      disagreement: modelVerdict !== floor,
      reasons: reasons,
      fields: fields,
      packet_checks: pchecks,
      injection: injection,
      handoff: output.handoff,
      tool_calls_used: output.tool_calls_used,
      schema_errors: [],
      audit: opts.audit || {}
    };
  }

  /* ---------------- the rules baseline, with no model ---------------- */

  function baseline(packet, policy, packets) {
    var fields = [];

    packet.fields.forEach(function (pf) {
      var hits = T.searchDocuments(packet, pf.label, null, 8);
      if (pf.submitted) {
        T.searchDocuments(packet, String(pf.submitted), null, 6).forEach(function (h) {
          if (!hits.some(function (x) { return x.doc_id === h.doc_id && x.line_start === h.line_start; })) hits.push(h);
        });
      }
      var seen = {};
      var candidates = [];
      var labelTokens = String(pf.label).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(function (t) { return t.length > 3; });
      var sub = T.normWs(pf.submitted).toLowerCase();
      hits.forEach(function (h) {
        var key = h.doc_id + ':' + h.line_start;
        if (seen[key]) return;
        seen[key] = 1;
        var text = T.spanText(packet, { doc_id: h.doc_id, page: h.page, line_start: h.line_start, line_end: h.line_end });
        var parsed = T.parseValue(text, pf.value_type);
        if (!parsed.parse_ok) return;
        var line = text.toLowerCase();
        var exact = normId(parsed.value) === normId(pf.submitted);
        var contains = !!sub && line.indexOf(sub) >= 0;
        var docLabels = pf.doc_labels || labelTokens;
        var isLabelLine = docLabels.some(function (l) { return line.trim().indexOf(l) === 0; });
        if (!exact && !contains && !isLabelLine) return;
        if (!exact && !contains && !String(pf.submitted || '').trim()) return;
        var matches = exact || contains;
        candidates.push({
          span: { doc_id: h.doc_id, page: h.page, line_start: h.line_start, line_end: h.line_end, quote: text },
          evidence_class: (T.getDoc(packet, h.doc_id) || {}).type || 'issuer_document',
          role: matches ? 'supports_submission' : 'contradicts_submission',
          parse: { call_id: 'rules', value: parsed.value, unit: parsed.unit || '', qualifiers: parsed.qualifiers || [] },
          exact: exact,
          rejected_reason: matches ? null : 'Read by the rules, not chosen by them'
        });
      });

      var finding, operative = null;
      var supporting = candidates.filter(function (c) { return c.role === 'supports_submission'; });
      var distinct = {};
      candidates.forEach(function (c) {
        if (c.exact || c.role === 'contradicts_submission') distinct[normId(c.parse.value)] = 1;
      });

      if (!String(pf.submitted || '').trim()) {
        finding = 'not_found';
      } else if (Object.keys(distinct).length > 1) {
        finding = 'ambiguous';
        operative = null;
      } else if (supporting.length) {
        var exactOnes = supporting.filter(function (c) { return c.exact; });
        operative = candidates.indexOf((exactOnes[0] || supporting[0]));
        finding = candidates[operative].exact ? 'supported' : 'ambiguous';
      } else if (candidates.length) {
        finding = 'contradicted';
        operative = 0;
      } else {
        finding = 'not_found';
      }

      fields.push(evaluateField(packet, pf, {
        field_id: pf.field_id,
        finding: finding,
        candidates: candidates,
        operative_candidate: operative,
        choice_basis: finding === 'supported' ? 'field_basis_match' : 'cannot_choose',
        rationale: finding === 'ambiguous'
          ? 'The rules found ' + Object.keys(distinct).length + ' different readings and cannot choose between them. That choice is the model\'s job.'
          : finding === 'not_found' ? 'No span in the attached documents answers this field.' : '',
        field_verdict: finding === 'ambiguous' ? 'needs_human' : finding === 'not_found' ? 'needs_document' : 'clear',
        missing_document: null
      }, policy));
    });

    var floor = 'clear';
    fields.forEach(function (f) { floor = C.higher(floor, f.floor); });
    var pchecks = C.packetChecks(packet, policy, packets || []);
    floor = C.higher(floor, C.floorOf(pchecks));
    var scan = pchecks.filter(function (c) { return c.check_id === 'RK-INJ-01'; })[0];
    if (scan && scan.status === 'fail') floor = 'needs_human';

    return {
      packet_id: packet.id,
      status: 'rules_only',
      model_verdict: null,
      floor: floor,
      final_verdict: floor,
      overridden: false,
      disagreement: false,
      reasons: [],
      fields: fields,
      packet_checks: pchecks,
      injection: { suspected: false, evidence: [] },
      handoff: null,
      schema_errors: [],
      audit: { mode: 'rules only' }
    };
  }

  return { gate: gate, baseline: baseline, GATE_VERSION: GATE_VERSION, schemaFail: schemaFail };
});
