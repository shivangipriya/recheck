/* Recheck - interface. */
(function () {
  var D = window.RECHECK_DATA, R = window.Recheck;
  var CTX = { fields: D.FIELDS, rules: D.RULES, policy: D.POLICY, packets: D.PACKETS };
  var state = { run: null, current: D.PACKETS[0].id, ledger: [], decided: {} };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return Number(p[2]) + ' ' + MON[Number(p[1]) - 1] + ' ' + p[0];
  }
  function money(n, c) { return c + ' ' + Number(n).toLocaleString('en-US'); }
  function word(d) { return d === 'clear' ? 'Clear' : d === 'request' ? 'Waiting on the vendor' : 'Needs your decision'; }
  function short(d) { return d === 'clear' ? 'Clear' : d === 'request' ? 'Request' : 'Hold'; }
  function resultFor(id) {
    if (!state.run) return null;
    for (var i = 0; i < state.run.results.length; i++) if (state.run.results[i].packet.id === id) return state.run.results[i];
    return null;
  }

  function stackify(root) {
    $$('table.stack', root).forEach(function (t) {
      var heads = $$('thead th', t).map(function (th) { return th.textContent.trim(); });
      $$('tbody tr', t).forEach(function (tr) {
        $$('td', tr).forEach(function (td, i) { if (heads[i]) td.setAttribute('data-label', heads[i]); });
      });
    });
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------------- queue ---------------- */

  function renderQueue() {
    var docs = D.PACKETS.reduce(function (n, p) { return n + p.documents.length; }, 0);
    var html = '';
    html += '<div class="goal">';
    html += '<p class="kicker">Q1 2027 renewal cycle · review date ' + fmtDate(D.POLICY.reviewDate) + '</p>';
    html += '<h1>' + D.PACKETS.length + ' packets, ' + docs + ' documents, one person.</h1>';
    html += '<p class="lede">Recheck works the renewal queue. For each vendor it compares the new submission with the record you approved last time, looks for every submitted value inside the attached documents, and sorts the result into what can clear, what needs a document, and what only you can decide.</p>';
    html += '<div class="runbar"><button class="primary" id="run">' + (state.run ? 'Run again' : 'Run the queue') + '</button>';
    html += '<span class="hint">' + (state.run ? 'Last run read ' + state.run.totals.documents + ' documents and checked ' + state.run.totals.values + ' values.' : 'Nothing is sent anywhere. The packets are synthetic and open in the page.') + '</span></div>';
    html += '</div>';

    if (state.run) {
      html += '<div class="plan">';
      R.workPlan(state.run, D.RULES).forEach(function (p) {
        html += '<div class="planline ' + p.kind + '"><span class="tag">' + (p.kind === 'clear' ? 'No action' : p.kind === 'request' ? 'Waiting' : 'You') + '</span><div><p class="planhead">' + esc(p.head) + '</p><p class="planbody">' + esc(p.body) + '</p></div></div>';
      });
      html += '</div>';
    }

    html += '<table class="queue stack"><thead><tr><th>Vendor</th><th>Tier</th><th>Spend a year</th><th>Due</th><th>Agent</th><th>Why</th></tr></thead><tbody>';
    (state.run ? state.run.results.map(function (r) { return r.packet; }) : D.PACKETS).forEach(function (p) {
      var r = resultFor(p.id);
      var why = r ? (r.decisive ? r.decisive.title : 'Every value backed, nothing contradicted, nothing expired.') : '';
      html += '<tr class="row" data-id="' + p.id + '">' +
        '<td class="v"><a href="#packet/' + p.id + '" data-open="' + p.id + '">' + esc(p.vendor) + '</a><span class="pid">' + p.id + '</span></td>' +
        '<td data-label="Tier">' + p.tier + '</td>' +
        '<td data-label="Spend">' + money(p.spend, p.currency) + '</td>' +
        '<td data-label="Due">' + fmtDate(p.due) + '</td>' +
        '<td data-label="Agent">' + (r ? '<span class="dec ' + r.decision + '">' + short(r.decision) + '</span>' : '<span class="muted">not run</span>') + '</td>' +
        '<td data-label="Why" class="why">' + esc(why) + '</td></tr>';
    });
    html += '</tbody></table>';
    $('#view-queue').innerHTML = html;
    var btn = $('#run');
    if (btn) btn.addEventListener('click', function () {
      state.run = R.runQueue(D.PACKETS, CTX);
      renderQueue();
    });
    stackify(document);
    $$('[data-open]').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); openPacket(a.getAttribute('data-open')); });
    });
  }

  /* ---------------- one packet ---------------- */

  function openPacket(id) {
    state.current = id;
    if (location.hash !== '#packet/' + id) history.replaceState(null, '', '#packet/' + id);
    show('packet');
    renderPacket();
  }

  function renderPacket() {
    var packet = D.PACKETS.filter(function (p) { return p.id === state.current; })[0];
    var r = resultFor(packet.id);
    var html = '';

    html += '<div class="chips">';
    D.PACKETS.forEach(function (p) {
      var rr = resultFor(p.id);
      html += '<button class="chip' + (p.id === packet.id ? ' on' : '') + '" data-pick="' + p.id + '">' + esc(p.short || p.vendor) + (rr ? ' <span class="dot ' + rr.decision + '"></span>' : '') + '</button>';
    });
    html += '</div>';

    html += '<div class="pkthead"><div><h1>' + esc(packet.vendor) + '</h1>';
    html += '<p class="sub">' + packet.id + ' · Tier ' + packet.tier + ' · ' + money(packet.spend, packet.currency) + ' a year · ' + esc(packet.service) + '</p>';
    html += '<p class="sub">Approved ' + fmtDate(packet.lastApproved) + ' · renewal due ' + fmtDate(packet.due) + ' · ' + packet.documents.length + ' documents attached</p></div>';
    if (r) html += '<div class="verdict ' + r.decision + '"><span class="vlabel">Agent</span><strong>' + word(r.decision) + '</strong><span class="vwhy">' + (r.decisive ? esc(r.decisive.title) : 'nothing outstanding') + '</span></div>';
    else html += '<div class="verdict none"><span class="vlabel">Agent</span><strong>Not run</strong><span class="vwhy"><a href="#queue" data-runhere="1">Run the queue</a> to assess this packet.</span></div>';
    html += '</div>';

    if (!r) { $('#view-packet').innerHTML = html; stackify($('#view-packet')); wireChips(); wireRunHere(); return; }

    /* trace */
    var supported = r.rows.filter(function (x) { return x.status === 'supported'; }).length;
    var absent = r.rows.filter(function (x) { return x.status === 'absent'; }).length;
    var contra = r.rows.filter(function (x) { return x.status === 'contradicted'; }).length;
    var holds = r.findings.filter(function (f) { return f.decision === 'hold'; }).length;
    var reqs = r.findings.filter(function (f) { return f.decision === 'request'; }).length;

    html += '<div class="cols"><div>';
    html += '<h3>What changed since the last approval</h3>';
    if (!r.changed.length) html += '<p class="empty">Nothing. All twelve fields are as you approved them.</p>';
    else {
      html += '<ul class="diffs">';
      r.changed.forEach(function (c) {
        var long = (String(c.before || '').length + String(c.after || '').length) > 34;
        if (long) {
          html += '<li class="long"><span class="fl">' + esc(c.label) + '</span><span class="from">was ' + esc(c.before || 'left empty') + '</span><span class="to">now ' + esc(c.after || 'left empty') + '</span></li>';
        } else {
          html += '<li><span class="fl">' + esc(c.label) + '</span><span class="from">' + esc(c.before || 'empty') + '</span><span class="arrow">→</span><span class="to">' + esc(c.after || 'left empty') + '</span></li>';
        }
      });
      html += '</ul>';
    }
    html += '<h3>What the agent did</h3><ol class="trace">';
    html += '<li>Read the approved record. <span class="n">' + D.FIELDS.length + ' fields</span></li>';
    html += '<li>Read the submission. <span class="n">' + D.FIELDS.length + ' fields</span></li>';
    html += '<li>Compared them. <span class="n">' + r.changed.length + ' changed</span></li>';
    html += '<li>Searched ' + packet.documents.length + ' documents for each submitted value, verbatim. <span class="n">' + supported + ' found · ' + absent + ' not found · ' + contra + ' contradicted</span></li>';
    html += '<li>Applied ' + D.RULES.length + ' rules to what it read. <span class="n">' + holds + ' hold · ' + reqs + ' request</span></li>';
    html += '<li>Set the decision at the highest severity it found. <span class="n">' + word(r.decision) + '</span></li>';
    html += '</ol></div>';

    html += '<div><h3>The decision</h3>';
    if (!r.findings.length) {
      html += '<p class="empty">Nothing to hold and nothing to ask for. Every required value is backed by a document, nothing contradicts the packet, and no certificate is inside the expiry horizon.</p>';
    } else {
      html += '<div class="findings">';
      r.findings.forEach(function (f) {
        html += '<article class="finding ' + f.decision + '"><p class="fmeta"><span class="rule">' + f.ruleId + '</span><span class="fd">' + (f.decision === 'hold' ? 'Hold' : 'Request') + '</span></p>';
        html += '<h4>' + esc(f.title) + '</h4><p>' + esc(f.detail) + '</p>';
        if (f.evidence) html += '<p class="quote"><span class="q">' + esc(f.evidence.span) + '</span><span class="src">' + esc(f.evidence.doc) + ', line ' + f.evidence.line + '</span></p>';
        html += '</article>';
      });
      html += '</div>';
    }
    html += '</div></div>';

    /* field table */
    html += '<h3>Every value against its document</h3>';
    html += '<table class="fields stack"><thead><tr><th>Field</th><th>In the submission</th><th>Verdict</th><th>Where it was found</th></tr></thead><tbody>';
    r.rows.forEach(function (row) {
      var verdict = row.status === 'supported' ? 'Backed' : row.status === 'contradicted' ? 'Contradicted' : row.status === 'blank' ? 'Blank' : 'No document';
      var where = '';
      if (row.status === 'supported') where = '<span class="quote">' + esc(row.matches[0].span) + '</span><span class="src">' + esc(row.matches[0].doc) + ', line ' + row.matches[0].line + '</span>';
      else if (row.status === 'contradicted') where = '<span class="quote">' + esc(row.labelValue.span) + '</span><span class="src">' + esc(row.labelValue.doc) + ', line ' + row.labelValue.line + '</span>';
      else if (row.status === 'blank') where = '<span class="src">The submission leaves this empty.</span>';
      else where = '<span class="src">Searched all ' + packet.documents.length + ' documents.</span>';
      html += '<tr class="st-' + row.status + '"><td class="fl">' + esc(row.label) + (row.changed ? ' <span class="chg">changed</span>' : '') + '</td><td class="val">' + esc(row.value || '—') + '</td><td><span class="verdict-pill ' + row.status + '">' + verdict + '</span></td><td>' + where + '</td></tr>';
    });
    html += '</tbody></table>';

    /* the two kinds of next step */
    if (r.decision === 'request' && r.draft) {
      html += '<h3>The ask, written for you</h3><p class="note">Built from the reason codes above. Nothing has been sent.</p>';
      html += '<pre class="draft" id="draft">' + esc(r.draft) + '</pre><button class="ghost" id="copy">Copy the draft</button>';
    }
    if (r.callback) {
      html += '<h3>What has to happen before anything moves</h3><pre class="draft">' + esc(r.callback) + '</pre>';
    }

    /* reviewer */
    html += '<h3>Your decision</h3>';
    var decided = state.decided[packet.id];
    if (decided) {
      html += '<p class="recorded">Recorded: you chose <strong>' + word(decided.reviewerDecision) + '</strong> on ' + esc(decided.vendor) + '. ' + (decided.reason ? 'Reason: “' + esc(decided.reason) + '”' : 'No reason given.') + ' <button class="link" data-redecide="1">Change it</button></p>';
    } else {
      html += '<p class="note">The agent proposes; you decide. Whatever you record here is what the rule-tuning section reads.</p>';
      html += '<div class="decide" data-pid="' + packet.id + '">';
      html += '<div class="dbtns"><button data-d="clear">Clear it</button><button data-d="request">Ask for documents</button><button data-d="hold">Hold it</button></div>';
      html += '<label class="reason"><span>Reason, in your words</span><textarea rows="2" placeholder="e.g. Bank change confirmed by phone with the number on file."></textarea></label>';
      html += '<button class="primary small" id="rec">Record the decision</button></div>';
    }

    $('#view-packet').innerHTML = html;
    stackify($('#view-packet'));
    wireChips();
    wireRunHere();
    var copy = $('#copy');
    if (copy) copy.addEventListener('click', function () {
      var t = $('#draft').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(t);
      copy.textContent = 'Copied';
    });
    var redecide = $('[data-redecide]');
    if (redecide) redecide.addEventListener('click', function (e) { e.preventDefault(); delete state.decided[packet.id]; state.ledger = state.ledger.filter(function (x) { return x.packetId !== packet.id; }); renderPacket(); });
    var decide = $('.decide');
    if (decide) {
      var picked = null;
      $$('.dbtns button', decide).forEach(function (b) {
        b.addEventListener('click', function () {
          picked = b.getAttribute('data-d');
          $$('.dbtns button', decide).forEach(function (x) { x.classList.toggle('on', x === b); });
        });
      });
      $('#rec').addEventListener('click', function () {
        if (!picked) { $('#rec').textContent = 'Pick one of the three first'; return; }
        var reason = $('.reason textarea', decide).value;
        state.ledger = state.ledger.filter(function (x) { return x.packetId !== packet.id; });
        var entry = R.recordDecision(state.ledger, r, picked, reason, new Date().toISOString());
        state.decided[packet.id] = entry;
        renderPacket();
      });
    }
  }

  function wireChips() {
    $$('[data-pick]').forEach(function (b) {
      b.addEventListener('click', function () { state.current = b.getAttribute('data-pick'); renderPacket(); });
    });
  }
  function wireRunHere() {
    $$('[data-runhere]').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); state.run = R.runQueue(D.PACKETS, CTX); renderPacket(); });
    });
  }

  /* ---------------- ledger ---------------- */

  function renderLedger() {
    var html = '<h1>The ledger</h1><p class="lede">Every packet decision, what the agent proposed, what you chose, and the rules that were overridden. This is the part that keeps the rules honest: a rule that gets overridden on most packets is a rule with a problem.</p>';
    if (!state.ledger.length) {
      html += '<p class="empty">No decisions recorded yet. Open a packet, run the queue, and record a decision. Two overrides on the same rule is enough to see the tuning proposal appear.</p>';
    } else {
      html += '<table class="queue stack"><thead><tr><th>Packet</th><th>Vendor</th><th>Agent</th><th>You</th><th>Rules</th><th>Overridden</th><th>Reason</th></tr></thead><tbody>';
      state.ledger.forEach(function (e) {
        html += '<tr><td>' + e.packetId + '</td><td>' + esc(e.vendor) + '</td><td><span class="dec ' + e.agentDecision + '">' + short(e.agentDecision) + '</span></td><td><span class="dec ' + e.reviewerDecision + '">' + short(e.reviewerDecision) + '</span></td><td class="mono">' + e.rules.join(' ') + '</td><td class="mono">' + (e.overridden.length ? e.overridden.join(' ') : '—') + '</td><td class="why">' + esc(e.reason || '—') + '</td></tr>';
      });
      html += '</tbody></table>';
    }

    var stats = R.ruleStats(state.ledger, D.RULES);
    html += '<h3>Rule by rule</h3>';
    html += '<table class="rules stack"><thead><tr><th>Rule</th><th>Packets</th><th>Overridden</th><th>Rate</th><th></th></tr></thead><tbody>';
    stats.forEach(function (s) {
      html += '<tr><td><span class="rule">' + s.rule.id + '</span> ' + esc(s.rule.name) + '</td><td class="num">' + s.appears + '</td><td class="num">' + s.overridden + '</td><td class="num">' + (s.appears ? Math.round(s.rate * 100) + '%' : '—') + '</td>';
      html += '<td>' + (s.propose ? '<span class="prop">' + esc(tuningText(s)) + '</span>' : '') + '</td></tr>';
    });
    html += '</tbody></table>';
    $('#view-ledger').innerHTML = html;
    stackify($('#view-ledger'));
  }

  function tuningText(s) {
    return 'Overridden on ' + s.overridden + ' of ' + s.appears + ' packets. Either the rule is too strict or the policy behind it needs to change. Recheck does not decide that: it puts the packets in front of you.';
  }

  /* ---------------- method ---------------- */

  function renderMethod() {
    var html = '<h1>How it decides</h1>';
    html += '<p class="lede">An agent, in the sense that matters here: it takes a queue, works each packet in a fixed order, uses the documents as tools, acts on what it finds, and reports what it could not settle. It does not score vendors, guess, or approve anything on its own.</p>';

    html += '<div class="cols"><div>';
    html += '<h3>The loop</h3><ol class="trace big">';
    html += '<li><strong>Plan.</strong> Order the queue by tier, spend and time to renewal. Read the approved record first, because the comparison is the point.</li>';
    html += '<li><strong>Read.</strong> Parse the submission and every attached document into labelled lines.</li>';
    html += '<li><strong>Search.</strong> For each submitted value, look for it verbatim in the documents. A value is backed only if the text is there.</li>';
    html += '<li><strong>Decide.</strong> Apply ten rules, then take the highest severity found: hold beats request beats clear.</li>';
    html += '<li><strong>Act.</strong> Write the vendor request from the reason codes, or the callback note for the person who has to pick up the phone.</li>';
    html += '<li><strong>Report.</strong> Record your decision, measure how often you override each rule, and say so when a rule keeps crying wolf.</li>';
    html += '</ol>';
    html += '<h3>Why this has to be an agent and not a form</h3>';
    html += '<p class="body">A form collects answers. This work is a loop over many documents with a decision at the end of it: something has to read the trade licence, the certificate and the bank letter, notice that the insurance figure in the submission is not the one on the certificate, and then decide that the packet stops there. A dashboard can show you the queue; it cannot work it. And a person doing this by hand at 40 packets a month reads the first page and signs.</p>';
    html += '</div><div>';
    html += '<h3>What it will not do</h3>';
    html += '<ul class="never">';
    html += '<li>Approve a packet with a hold in it, whatever the paperwork says.</li>';
    html += '<li>Clear a bank change from a vendor email. A bank-issued letter and a callback are the only route.</li>';
    html += '<li>Treat a missing document as a pass. Missing is a result, and it is written down.</li>';
    html += '<li>Send anything. It drafts the request; a person sends it.</li>';
    html += '<li>Guess a date, an entity name or an identifier. Unparseable text is reported as unreadable.</li>';
    html += '<li>Learn from its own output. Only your recorded decisions move a rule.</li>';
    html += '</ul>';
    var gp = D.PACKETS.filter(function (p) { return p.id === state.current; })[0];
    html += '<h3>Model output, gated</h3>';
    html += '<p class="body">Extraction can be done by a language model, but nothing a model says is accepted unless it carries a quote that appears verbatim in the attached documents. The gate below checks against the documents in <strong>' + esc(gp.vendor) + '</strong>, the packet open in the Packet tab. The first value has a real quote and passes; the second one invents a quote and is thrown away.</p>';
    html += '<label class="reason"><span>Model output, as JSON with a quote per value</span><textarea id="gatein" rows="7">' + esc(gateExample(gp)) + '</textarea></label>';
    html += '<button class="ghost" id="gate">Run the gate</button><div id="gateout"></div>';
    html += '</div></div>';

    html += '<h3>The ten rules</h3>';
    html += '<table class="rules stack"><thead><tr><th>Rule</th><th>What it looks for</th><th>What it does</th><th>Decision</th></tr></thead><tbody>';
    D.RULES.forEach(function (r) {
      html += '<tr><td><span class="rule">' + r.id + '</span> ' + esc(r.name) + '</td><td>' + esc(r.looks) + '</td><td>' + esc(r.does) + '</td><td><span class="dec ' + r.decision + '">' + short(r.decision) + '</span></td></tr>';
    });
    html += '</tbody></table>';

    html += '<h3>Limits, in plain words</h3><ul class="never">';
    html += '<li>Documents are read as labelled text. A scanned certificate needs OCR before this can read it, and this build does not do OCR.</li>';
    html += '<li>Labels are matched against an English list. A document in another language needs its labels added first.</li>';
    html += '<li>The rules are a starting policy, not a regulatory opinion. They are meant to be edited by the team that owns the risk.</li>';
    html += '<li>Everything runs in the page. There is no account, no server and no model call, which is why the packets here can be opened by anyone without a data-protection question.</li>';
    html += '</ul>';

    $('#view-method').innerHTML = html;
    stackify($('#view-method'));
    $('#gate').addEventListener('click', function () {
      var packet = D.PACKETS.filter(function (p) { return p.id === state.current; })[0];
      var out = R.gateModelOutput($('#gatein').value, packet.documents);
      var html2 = '';
      if (out.error) html2 = '<p class="bad">' + esc(out.error) + '</p>';
      else {
        html2 = '<table class="rules stack"><thead><tr><th>Value</th><th>Quote</th><th>Gate</th></tr></thead><tbody>';
        out.items.forEach(function (it) {
          html2 += '<tr><td class="mono">' + esc(it.field) + ': ' + esc(it.value) + '</td><td class="mono">' + esc(it.quote) + '</td><td>' + (it.ok ? '<span class="verdict-pill supported">accepted</span><span class="src">' + esc(it.where.doc) + ', line ' + it.where.line + '</span>' : '<span class="verdict-pill absent">rejected</span><span class="src">' + esc(it.reason) + '</span>') + '</td></tr>';
        });
        html2 += '</tbody></table>';
        html2 += '<p class="note">' + (out.ok ? 'Every value carried a quote that exists in the packet.' : 'A value without a quote that exists in the documents is thrown away, so a model cannot put a number into the record by asserting it.') + '</p>';
      }
      $('#gateout').innerHTML = html2;
      stackify($('#gateout'));
    });
  }

  function gateExample(packet) {
    var field = D.FIELDS.filter(function (f) { return f.key === 'bank_name'; })[0];
    var value = packet.submission.bank_name;
    var hit = R.findValue(packet.documents, field, value)[0];
    var quote = hit ? hit.span : value;
    return JSON.stringify([
      { field: 'bank_name', value: value, quote: quote },
      { field: 'insurance_expiry', value: '2029-04-30', quote: 'Public liability expires: 2029-04-30' }
    ], null, 2);
  }

  /* ---------------- checks ---------------- */

  function renderChecks() {
    var html = '<h1>Checks</h1><p class="lede">The engine runs against fixed cases in the page. Each one states the outcome the rule is written to give, so a change that breaks one shows up here by name.</p>';
    html += '<button class="primary" id="runchecks">Run the checks</button><div id="checkout"></div>';
    $('#view-checks').innerHTML = html;
    $('#runchecks').addEventListener('click', function () {
      var res = window.RecheckTests.run(D, R);
      var pass = res.filter(function (x) { return x.ok; }).length;
      var out = '<p class="checkline"><strong>' + pass + ' of ' + res.length + ' pass</strong>' + (pass === res.length ? '. Every case gives the outcome it was written to give.' : '. The failures are listed below with what came back.') + '</p>';
      out += '<table class="rules stack"><thead><tr><th>Case</th><th>Expected</th><th>Got</th></tr></thead><tbody>';
      res.forEach(function (x) {
        out += '<tr class="' + (x.ok ? 'okrow' : 'badrow') + '"><td>' + esc(x.name) + '</td><td class="mono">' + esc(x.expected) + '</td><td class="mono">' + esc(x.got) + '</td></tr>';
      });
      out += '</tbody></table>';
      $('#checkout').innerHTML = out;
      stackify($('#checkout'));
    });
  }

  /* ---------------- shell ---------------- */

  function show(name) {
    ['queue', 'packet', 'ledger', 'method', 'checks'].forEach(function (v) {
      var sec = document.getElementById('view-' + v);
      if (sec) sec.hidden = (v !== name);
    });
    $$('nav.tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === name); });
    if (name === 'queue') renderQueue();
    if (name === 'packet') renderPacket();
    if (name === 'ledger') renderLedger();
    if (name === 'method') renderMethod();
    if (name === 'checks') renderChecks();
  }

  function go(name, arg) {
    var hash = '#' + name + (arg ? '/' + arg : '');
    if (location.hash !== hash) history.replaceState(null, '', hash);
    show(name);
  }
  $$('nav.tabs button').forEach(function (b) {
    b.addEventListener('click', function () { go(b.getAttribute('data-view'), b.getAttribute('data-view') === 'packet' ? state.current : null); });
  });

  function boot() {
    var h = (location.hash || '').replace(/^#/, '').split('/');
    var view = h[0] || 'queue';
    if (view === 'packet') {
      if (h[1] && D.PACKETS.some(function (p) { return p.id === h[1]; })) state.current = h[1];
      if (!state.run) state.run = R.runQueue(D.PACKETS, CTX);
    }
    show(view);
  }
  window.addEventListener('hashchange', boot);
  boot();
})();
