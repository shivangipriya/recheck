/* Recheck - checks. Each case states the outcome the rule is written to give. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RecheckTests = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  function run(D, R) {
    var ctx = { fields: D.FIELDS, rules: D.RULES, policy: D.POLICY, packets: D.PACKETS };
    var out = [];
    function t(name, expected, got) {
      out.push({ name: name, expected: String(expected), got: String(got), ok: String(expected) === String(got) });
    }
    function packet(id) { return D.PACKETS.filter(function (p) { return p.id === id; })[0]; }
    function ev(id) { return R.evaluate(packet(id), ctx); }

    /* the six packets */
    t('Al Noor clears', 'clear', ev('P-1041').decision);
    t('Northline holds on the bank change', 'hold', ev('P-1042').decision);
    t('Cedar asks for documents', 'request', ev('P-1043').decision);
    t('Vertex holds on the owner change', 'hold', ev('P-1044').decision);
    t('Gulf Bridge holds on the duplicate number', 'hold', ev('P-1045').decision);
    t('Lumen clears', 'clear', ev('P-1046').decision);

    /* clean packets really are clean */
    t('Al Noor has no findings', 0, ev('P-1041').findings.length);
    t('Lumen has no findings', 0, ev('P-1046').findings.length);

    /* the delta */
    t('Al Noor changed three fields', 3, ev('P-1041').changed.length);
    t('Al Noor changed the address', true, ev('P-1041').changed.some(function (c) { return c.key === 'registered_address'; }));
    t('Lumen changed nothing', 0, ev('P-1046').changed.length);

    /* evidence */
    var p1 = ev('P-1041');
    var addr = p1.rows.filter(function (r) { return r.key === 'registered_address'; })[0];
    t('New address is found in the trade licence', 'Trade licence (Dubai Economy)', addr.matches[0].doc);
    t('New address status', 'supported', addr.status);

    var p2 = ev('P-1042');
    var ins = p2.rows.filter(function (r) { return r.key === 'insurance_expiry'; })[0];
    t('Northline insurance is contradicted', 'contradicted', ins.status);
    t('The certificate is the document that contradicts it', 'Public liability certificate (Sukoon)', ins.labelValue.doc);
    t('Northline flags the bank change', true, p2.findings.some(function (f) { return f.ruleId === 'R03'; }));
    t('The bank hold is a hold', 'hold', p2.findings.filter(function (f) { return f.ruleId === 'R03'; })[0].decision);
    t('The bank detail is found only outside a bank letter', true, p2.rows.filter(function (r) { return r.key === 'bank_account'; })[0].matches.every(function (m) { return !/bank letter/i.test(m.doc); }));

    /* unsupported and blank */
    var p3 = ev('P-1043');
    t('Cedar tax number has no document', 'absent', p3.rows.filter(function (r) { return r.key === 'tax_id'; })[0].status);
    t('Cedar flags the missing document', true, p3.findings.some(function (f) { return f.ruleId === 'R01'; }));
    t('Cedar flags the blank subcontractor line', true, p3.findings.some(function (f) { return f.ruleId === 'R09'; }));
    t('A blank subcontractor line is not scope drift', false, p3.findings.some(function (f) { return f.ruleId === 'R08'; }));
    t('Cedar holds nothing', 0, p3.findings.filter(function (f) { return f.decision === 'hold'; }).length);

    /* dates and horizons */
    t('Cover expiring in 19 days is inside the horizon', true, p3.findings.some(function (f) { return f.ruleId === 'R05'; }));
    var p4 = ev('P-1044');
    t('Vertex screening is 580 days old', true, p4.findings.some(function (f) { return f.ruleId === 'R06'; }));
    t('Vertex ISO certificate has expired', true, p4.findings.some(function (f) { return f.ruleId === 'R10'; }));
    t('Vertex owner change holds', true, p4.findings.some(function (f) { return f.ruleId === 'R04'; }));

    /* duplicates */
    var p5 = ev('P-1045');
    t('Gulf Bridge reuses another vendor number', true, p5.findings.some(function (f) { return f.ruleId === 'R07'; }));
    t('The duplicate is a hold', 'hold', p5.findings.filter(function (f) { return f.ruleId === 'R07'; })[0].decision);
    t('A stable number does not trigger the duplicate rule', false, p1.findings.some(function (f) { return f.ruleId === 'R07'; }));
    t('Gulf Bridge scope drift holds', true, p5.findings.some(function (f) { return f.ruleId === 'R08'; }));

    /* precedence */
    t('Hold beats request on Vertex', 'hold', p4.decision);

    /* the draft */
    t('Cedar draft has three numbered asks', 3, (p3.draft.match(/^\d\. /gm) || []).length);
    t('Cedar draft is addressed to the vendor', true, p3.draft.indexOf('Cedar & Co Recruitment') > -1);
    t('A clean packet drafts nothing', '', ev('P-1041').draft);
    t('Northline callback names the phone check', true, p2.callback.indexOf('Call the finance contact') > -1);
    t('A hold packet drafts no vendor request for the bank change', '', p2.draft);

    /* normalising */
    t('Dates in two formats match', true, R.sameValue({ type: 'date' }, '31/03/2027', '2027-03-31'));
    t('A written date parses', '2027-03-14', R.parseDate('14 March 2027'));
    t('An unreadable date returns null', null, R.parseDate('sometime next spring'));
    t('Entity suffixes normalise', R.normEntity('Acme Pvt Ltd'), R.normEntity('ACME Private Limited'));
    t('Identifiers ignore punctuation', R.normId('100-234 5678'), R.normId('1002345678'));
    t('Two different identifiers stay different', false, R.normId('1002345678') === R.normId('1002345679'));
    t('A blank value is not a match', 0, R.findValue(packet('P-1043').documents, D.FIELDS[0], '').length);

    /* the queue */
    var run1 = R.runQueue(D.PACKETS, ctx);
    t('Queue covers every packet', D.PACKETS.length, run1.results.length);
    t('Queue counts two clear packets', 2, run1.by.clear.length);
    t('Queue counts one request packet', 1, run1.by.request.length);
    t('Queue counts three hold packets', 3, run1.by.hold.length);
    t('Queue is ordered by risk', true, run1.results.every(function (r, i, a) { return i === 0 || a[i - 1].risk >= r.risk; }));
    t('Work plan has three lines', 3, R.workPlan(run1, D.RULES).length);
    t('Every finding cites a known rule', true, run1.results.every(function (r) { return r.findings.every(function (f) { return D.RULES.some(function (x) { return x.id === f.ruleId; }); }); }));

    /* decisions and tuning */
    var ledger = [];
    R.recordDecision(ledger, ev('P-1042'), 'clear', 'Confirmed by phone', '2027-01-12T09:00:00Z');
    t('Clearing a hold packet records an override', 'R02 R03', ledger[0].overridden.join(' '));
    var stats = R.ruleStats(ledger, D.RULES);
    var r03 = stats.filter(function (s) { return s.rule.id === 'R03'; })[0];
    t('The rule that was overridden counts it', 1, r03.overridden);
    t('One packet is not enough to propose a change', false, r03.propose);
    R.recordDecision(ledger, ev('P-1042'), 'clear', 'Second time', '2027-01-12T09:10:00Z');
    R.recordDecision(ledger, ev('P-1042'), 'clear', 'Third time', '2027-01-12T09:20:00Z');
    var r03b = R.ruleStats(ledger, D.RULES).filter(function (s) { return s.rule.id === 'R03'; })[0];
    t('Three overrides on three packets proposes a change', true, r03b.propose);
    t('A stricter decision is not an override', 0, (function () {
      var l = [];
      R.recordDecision(l, ev('P-1043'), 'hold', 'I want to look myself', '2027-01-12T10:00:00Z');
      return l[0].overridden.length;
    })());

    /* the gate */
    var docs = packet('P-1042').documents;
    var good = R.gateModelOutput(JSON.stringify([{ field: 'bank_name', value: 'Mashreq', quote: 'Please update our bank details to Mashreq' }]), docs);
    t('A value with a real quote passes the gate', true, good.ok);
    var bad = R.gateModelOutput(JSON.stringify([{ field: 'insurance_expiry', value: '2027-06-30', quote: 'Public liability expires: 2027-06-30' }]), docs);
    t('A value whose quote is not in the documents is rejected', false, bad.ok);
    t('The rejection says why', 'the quote is not in any attached document', bad.items[0].reason);
    var noquote = R.gateModelOutput(JSON.stringify([{ field: 'bank_name', value: 'Mashreq' }]), docs);
    t('A value with no quote is rejected', false, noquote.ok);
    t('Broken JSON is reported, not thrown', false, R.gateModelOutput('{nope', docs).ok);

    return out;
  }

  return { run: run };
});
