/* Recheck - interface. */
(function () {
  var D = window.RECHECK_DATA, R = window.Recheck;
  var CTX = { fields: D.FIELDS, rules: D.RULES, policy: D.POLICY, packets: D.PACKETS };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var state = { run: null, current: D.PACKETS[0].id, ledger: [], decided: {}, phase: 'idle', revealed: {}, sorted: false };
  var toastTimer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function fmtDate(iso) {
    if (!iso) return 'Not set';
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return Number(p[2]) + ' ' + MON[Number(p[1]) - 1] + ' ' + p[0];
  }
  function money(n, c) { return c + ' ' + Number(n).toLocaleString('en-US'); }
  function word(d) { return d === 'clear' ? 'Clear' : d === 'request' ? 'Waiting on the vendor' : 'Needs your decision'; }
  function short(d) { return d === 'clear' ? 'Clear' : d === 'request' ? 'Waiting' : 'Needs you'; }
  function resultFor(id) {
    if (!state.run) return null;
    for (var i = 0; i < state.run.results.length; i++) if (state.run.results[i].packet.id === id) return state.run.results[i];
    return null;
  }
  function packetFor(id) { return D.PACKETS.filter(function (p) { return p.id === id; })[0]; }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 3200);
  }

  /* ---------------- queue ---------------- */

  function counts() {
    var c = { clear: 0, request: 0, hold: 0 };
    if (state.run) state.run.results.forEach(function (r) { c[r.decision]++; });
    return c;
  }

  function cardHtml(p) {
    var r = resultFor(p.id);
    var revealed = r && (state.phase === 'done' || state.revealed[p.id]);
    var cls = revealed ? r.decision : '';
    var status = revealed ? '<span class="status ' + r.decision + '">' + short(r.decision) + '</span>'
      : (state.phase === 'running' ? '<span class="status none">reading</span>' : '<span class="status none">Not run</span>');
    var why = revealed
      ? (r.decisive ? r.decisive.title : 'Every required value is backed by a document, nothing is contradicted, nothing expired.')
      : (state.phase === 'running' ? 'Reading ' + p.documents.length + ' documents and checking each submitted value.' : 'Run the queue to assess this packet.');
    var foot = revealed
      ? '<span><b>' + r.documentsRead + '</b> documents</span><span><b>' + r.valuesChecked + '</b> values</span><span><b>' + r.findings.length + '</b> findings</span>'
      : '<span><b>' + p.documents.length + '</b> documents</span><span>Tier ' + p.tier + '</span><span>Due ' + fmtDate(p.due) + '</span>';
    return '<article class="card ' + cls + (state.phase === 'running' && !revealed ? ' scanning' : '') + (revealed ? ' landed' : '') + '" data-id="' + p.id + '" tabindex="0" role="button">' +
      '<div class="top"><div><h2>' + esc(p.vendor) + '</h2>' +
      '<div class="meta">' + p.id + ' · Tier ' + p.tier + '<br>' + money(p.spend, p.currency) + ' · due ' + fmtDate(p.due) + '</div></div>' + status + '</div>' +
      '<p class="why">' + esc(why) + '</p>' +
      '<div class="foot">' + foot + '</div></article>';
  }

  function queueOrder() {
    if (!state.sorted || !state.run) return D.PACKETS;
    var rank = { hold: 0, request: 1, clear: 2 };
    return state.run.results.slice().sort(function (a, b) {
      var d = rank[a.decision] - rank[b.decision];
      return d !== 0 ? d : b.risk - a.risk;
    }).map(function (r) { return r.packet; });
  }

  function renderQueue() {
    var docs = D.PACKETS.reduce(function (n, p) { return n + p.documents.length; }, 0);
    var vals = state.run ? state.run.totals.values : 68;
    var c = counts();
    var html = '';

    html += '<div class="pagehead"><div>';
    html += '<p class="kicker">Q1 2027 renewal cycle</p>';
    html += '<h1>' + (state.run ? 'The queue, worked.' : D.PACKETS.length + ' packets, ' + docs + ' documents, one reviewer.') + '</h1>';
    html += '<p class="lede">Recheck compares each vendor\'s new submission with the record you approved last time, looks for every submitted value inside the attached documents, and sorts the queue into what can clear, what needs a document, and what only you can decide.</p>';
    html += '</div><button class="primary" id="run"' + (state.phase === 'running' ? ' disabled' : '') + '>' + (state.run ? 'Run again' : 'Run the queue') + '</button></div>';

    html += '<div class="stats">';
    if (state.run && state.phase !== 'running') {
      html += '<div class="stat clear"><span class="n">' + c.clear + '</span><span class="l">Can clear today</span><span class="s">Backed by documents, nothing contradicted.</span></div>';
      html += '<div class="stat request"><span class="n">' + c.request + '</span><span class="l">Waiting on the vendor</span><span class="s">The ask is written for you below.</span></div>';
      html += '<div class="stat hold"><span class="n">' + c.hold + '</span><span class="l">Need your decision</span><span class="s">Paperwork cannot settle these.</span></div>';
    } else {
      html += '<div class="stat"><span class="n">' + D.PACKETS.length + '</span><span class="l">Packets due</span><span class="s">Tier 1 and 2 suppliers, renewals inside 90 days.</span></div>';
      html += '<div class="stat"><span class="n">' + docs + '</span><span class="l">Documents attached</span><span class="s">Licences, certificates, bank letters, declarations.</span></div>';
      html += '<div class="stat"><span class="n">' + vals + '</span><span class="l">Values to check</span><span class="s">Each one searched for, verbatim, in the documents.</span></div>';
    }
    html += '</div>';

    if (state.run && state.phase !== 'running') {
      html += '<div class="plan">';
      R.workPlan(state.run, D.RULES).forEach(function (p) {
        html += '<div class="planline ' + p.kind + '"><span class="tag">' + (p.kind === 'clear' ? 'No action' : p.kind === 'request' ? 'Waiting' : 'You') + '</span><p><b>' + esc(p.head) + '</b> ' + esc(p.body) + '</p></div>';
      });
      html += '</div>';
    }

    html += '<div class="cards" id="cards">' + queueOrder().map(cardHtml).join('') + '</div>';
    $('#view-queue').innerHTML = html;

    var btn = $('#run');
    if (btn) btn.addEventListener('click', runAll);
    $$('#cards .card').forEach(function (c) {
      c.addEventListener('click', function () { openPacket(c.getAttribute('data-id')); });
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPacket(c.getAttribute('data-id')); } });
    });
    $('#n-queue').textContent = String(D.PACKETS.length);
    $('#n-ledger').textContent = String(state.ledger.length);
  }

  function runAll() {
    state.run = R.runQueue(D.PACKETS, CTX);
    state.phase = 'running';
    state.sorted = false;
    state.revealed = {};
    renderQueue();
    var ids = D.PACKETS.map(function (p) { return p.id; });
    ids.forEach(function (id, i) {
      setTimeout(function () {
        state.revealed[id] = true;
        var el = $('#cards .card[data-id="' + id + '"]');
        if (el) {
          var r = resultFor(id);
          var wrap = document.createElement('div');
          wrap.innerHTML = cardHtml(packetFor(id));
          el.replaceWith(wrap.firstChild);
          wireCards();
        }
      }, 110 * i + 90);
    });
    setTimeout(function () {
      state.phase = 'done';
      state.sorted = true;
      state.revealed = {};
      flipCards();
    }, 110 * ids.length + 520);
  }

  function wireCards() {
    $$('#cards .card').forEach(function (c) {
      c.onclick = function () { openPacket(c.getAttribute('data-id')); };
      c.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPacket(c.getAttribute('data-id')); } };
    });
  }

  function flipCards() {
    var box = $('#cards');
    if (!box) { renderQueue(); return; }
    var first = {};
    $$('.card', box).forEach(function (c) { first[c.getAttribute('data-id')] = c.getBoundingClientRect(); });
    var order = queueOrder();
    box.innerHTML = order.map(cardHtml).join('');
    $$('.card', box).forEach(function (c) {
      var a = first[c.getAttribute('data-id')];
      if (!a) return;
      var b = c.getBoundingClientRect();
      var dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      if (c.animate) c.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.7,.2,1)' });
    });
    wireCards();
    // refresh the header blocks that depend on the run
    var head = $('.pagehead h1');
    if (head) head.textContent = 'The queue, worked.';
    var runBtn = $('#run');
    if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Run again'; }
    renderQueueStatsOnly();
  }

  function renderQueueStatsOnly() {
    var c = counts();
    var stats = $('.stats');
    if (!stats) return;
    stats.innerHTML =
      '<div class="stat clear"><span class="n">' + c.clear + '</span><span class="l">Can clear today</span><span class="s">Backed by documents, nothing contradicted.</span></div>' +
      '<div class="stat request"><span class="n">' + c.request + '</span><span class="l">Waiting on the vendor</span><span class="s">The ask is written for you.</span></div>' +
      '<div class="stat hold"><span class="n">' + c.hold + '</span><span class="l">Need your decision</span><span class="s">Paperwork cannot settle these.</span></div>';
    var plan = $('.plan');
    if (!plan) {
      var p = document.createElement('div');
      p.className = 'plan';
      var html = '';
      R.workPlan(state.run, D.RULES).forEach(function (l) {
        html += '<div class="planline ' + l.kind + '"><span class="tag">' + (l.kind === 'clear' ? 'No action' : l.kind === 'request' ? 'Waiting' : 'You') + '</span><p><b>' + esc(l.head) + '</b> ' + esc(l.body) + '</p></div>';
      });
      p.innerHTML = html;
      var cards = $('#cards');
      cards.parentNode.insertBefore(p, cards);
    }
  }

  /* ---------------- one packet ---------------- */

  function openPacket(id) {
    state.current = id;
    if (location.hash !== '#packet/' + id) history.replaceState(null, '', '#packet/' + id);
    show('packet');
  }

  function nextStep(r) {
    if (r.decision === 'clear') {
      return { verb: 'No action needed', head: 'Clear it. Nothing is outstanding.',
        body: 'Every required value is backed by a document, nothing contradicts the packet, and no certificate sits inside the expiry horizon.' };
    }
    if (r.decision === 'request') {
      var asks = r.findings.filter(function (f) { return f.decision === 'request'; });
      return { verb: 'Waiting on the vendor', head: 'Send the request, then run this packet again.',
        body: asks.length + (asks.length === 1 ? ' item is' : ' items are') + ' missing: ' + asks.map(function (f) { return f.title.toLowerCase(); }).join('; ') + '. The draft is in the panel on the right.' };
    }
    var first = r.findings.filter(function (f) { return f.decision === 'hold'; })[0];
    var extra = r.findings.filter(function (f) { return f.decision === 'hold'; }).length - 1;
    return { verb: 'Only you can decide', head: R.holdAction(first),
      body: 'Because ' + first.title.charAt(0).toLowerCase() + first.title.slice(1) + (extra > 0 ? ', plus ' + extra + ' other hold' + (extra > 1 ? 's' : '') + ' on this packet' : '') + '. The agent will not clear this on paperwork.' };
  }

  function renderPacket() {
    var p = packetFor(state.current);
    var r = resultFor(p.id);
    var html = '';

    html += '<div class="chips">';
    D.PACKETS.forEach(function (x) {
      var rr = resultFor(x.id);
      html += '<button class="chip' + (x.id === p.id ? ' on' : '') + '" data-pick="' + x.id + '">' + esc(x.short || x.vendor) + '<span class="dot ' + (rr ? rr.decision : 'none') + '"></span></button>';
    });
    html += '</div>';

    html += '<div class="pkt-head"><div><h1>' + esc(p.vendor) + '</h1>';
    html += '<p class="pkt-meta">' + p.id + ' · Tier ' + p.tier + ' · ' + money(p.spend, p.currency) + ' a year · ' + esc(p.service) + '<br>Approved ' + fmtDate(p.lastApproved) + ' · renewal due ' + fmtDate(p.due) + ' · ' + p.documents.length + ' documents attached</p></div>';
    html += '</div>';

    if (!r) {
      html += '<div class="todo"><p class="act">Not assessed yet</p><h2>Run the queue to see what this packet needs.</h2><p>The agent reads the approved record, the submission and every attached document, then decides.</p></div>';
      html += '<button class="primary" id="runhere">Run the queue</button>';
      $('#view-packet').innerHTML = html;
      wireChips();
      $('#runhere').addEventListener('click', function () { state.run = R.runQueue(D.PACKETS, CTX); state.phase = 'done'; state.sorted = true; renderPacket(); });
      return;
    }

    var step = nextStep(r);

    html += '<div class="pkt-grid"><div>';
    html += '<div class="todo ' + r.decision + '"><p class="act">' + esc(step.verb) + '</p><h2>' + esc(step.head) + '</h2><p>' + esc(step.body) + '</p></div>';

    /* decision */
    var decided = state.decided[p.id];
    html += '<div class="panel" id="decide"><div class="ph"><h3>Your decision</h3></div><div class="pb">';
    if (decided) {
      html += '<p class="recorded">Recorded: <b>' + word(decided.reviewerDecision) + '</b>. ' + (decided.reason ? '“' + esc(decided.reason) + '”' : 'No reason given.') + ' <button class="link" data-redecide="1">Change</button></p>';
      html += '<p class="note" style="margin:8px 0 0">The ledger is updated and the rule rates have moved.</p>';
    } else {
      html += '<div class="dbtns"><button data-d="clear">Clear it <span class="k">no action</span></button><button data-d="request">Ask for documents <span class="k">vendor</span></button><button data-d="hold">Hold it <span class="k">stops here</span></button></div>';
      html += '<label class="field" style="margin-top:12px"><span>Reason, in your words</span><textarea rows="2" placeholder="e.g. Bank change confirmed by phone with the number on file."></textarea></label>';
      html += '<button class="primary" id="rec" style="width:100%">Record the decision</button>';
    }
    html += '</div></div>';

    /* findings */
    html += '<h3>What it found</h3>';
    if (!r.findings.length) {
      html += '<p class="empty">Nothing to hold and nothing to ask for. Every required value is backed by a document, nothing contradicts the packet, and no certificate is inside the expiry horizon.</p>';
    } else {
      r.findings.forEach(function (f) {
        html += '<article class="finding ' + f.decision + '"><p class="fmeta"><span class="rule">' + f.ruleId + '</span><span class="fd">' + (f.decision === 'hold' ? 'Hold' : 'Request') + '</span></p>';
        html += '<h4>' + esc(f.title) + '</h4><p>' + esc(f.detail) + '</p>';
        if (f.evidence) html += '<p class="quote" style="margin-top:8px">' + esc(f.evidence.span) + '<span class="src" style="display:block;font:400 10.5px/1.6 var(--mono);color:var(--ink3)">' + esc(f.evidence.doc) + ', line ' + f.evidence.line + '</span></p>';
        html += '</article>';
      });
    }

    /* evidence */
    html += '<h3>Every value against its document</h3><div class="ev">';
    r.rows.forEach(function (row) {
      var pill = row.status === 'supported' ? 'supported' : row.status === 'contradicted' ? 'contradicted' : row.status === 'blank' ? 'blank' : 'absent';
      var label = row.status === 'supported' ? 'Backed' : row.status === 'contradicted' ? 'Contradicted' : row.status === 'blank' ? 'Blank' : 'No document';
      var ev = '';
      if (row.status === 'supported') ev = '<span class="quote">' + esc(row.matches[0].span) + '</span><span class="src">' + esc(row.matches[0].doc) + ', line ' + row.matches[0].line + '</span>';
      else if (row.status === 'contradicted') ev = '<span class="quote">' + esc(row.labelValue.span) + '</span><span class="src">' + esc(row.labelValue.doc) + ', line ' + row.labelValue.line + '</span>';
      else if (row.status === 'blank') ev = '<span class="src">Left empty in the submission.</span>';
      else ev = '<span class="src">Searched all ' + p.documents.length + ' documents.</span>';
      html += '<div class="evrow"><div class="f">' + esc(row.label) + (row.changed ? '<span class="chg">changed</span>' : '') + '</div>' +
        '<div class="v">' + esc(row.value || 'None') + '</div>' +
        '<div class="e"><span class="pill ' + pill + '">' + label + '</span>' + ev + '</div></div>';
    });
    html += '</div>';
    html += '</div>'; /* main col */

    /* aside */
    html += '<aside class="col">';
    html += '<div class="panel"><div class="ph"><h3>The packet</h3></div><div class="pb"><div class="facts">' +
      '<div><span>Tier</span><strong>' + p.tier + '</strong></div>' +
      '<div><span>Spend</span><strong>' + money(p.spend, p.currency) + '</strong></div>' +
      '<div><span>Documents</span><strong>' + p.documents.length + '</strong></div>' +
      '<div><span>Values checked</span><strong>' + r.valuesChecked + '</strong></div>' +
      '<div><span>Changed</span><strong>' + r.changed.length + '</strong></div>' +
      '<div><span>Findings</span><strong>' + r.findings.length + '</strong></div>' +
      '</div></div></div>';

    if (r.decision === 'request' && r.draft) {
      html += '<div class="panel"><div class="ph"><h3>The ask, written for you</h3></div><div class="pb"><pre class="draft" id="draft">' + esc(r.draft) + '</pre><button class="ghost" id="copy" style="width:100%">Copy the draft</button><p class="note" style="margin:9px 0 0">Nothing has been sent.</p></div></div>';
    }
    if (r.callback) {
      html += '<div class="panel"><div class="ph"><h3>Before anything moves</h3></div><div class="pb"><pre class="draft">' + esc(r.callback) + '</pre></div></div>';
    }
    html += '</aside></div>';

    $('#view-packet').innerHTML = html;
    wireChips();
    var copy = $('#copy');
    if (copy) copy.addEventListener('click', function () {
      var t = $('#draft').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(t);
      copy.textContent = 'Copied';
    });
    var re = $('[data-redecide]');
    if (re) re.addEventListener('click', function () {
      delete state.decided[p.id];
      state.ledger = state.ledger.filter(function (x) { return x.packetId !== p.id; });
      $('#n-ledger').textContent = String(state.ledger.length);
      renderPacket();
    });
    var decide = $('#decide');
    if (decide && !decided) {
      var picked = null;
      $$('.dbtns button', decide).forEach(function (b) {
        b.addEventListener('click', function () {
          picked = b.getAttribute('data-d');
          $$('.dbtns button', decide).forEach(function (x) { x.classList.toggle('on', x === b); });
        });
      });
      $('#rec').addEventListener('click', function () {
        if (!picked) { toast('Pick one of the three first.'); return; }
        var reason = $('textarea', decide).value;
        state.ledger = state.ledger.filter(function (x) { return x.packetId !== p.id; });
        var entry = R.recordDecision(state.ledger, r, picked, reason, new Date().toISOString());
        state.decided[p.id] = entry;
        var moved = entry.overridden.length
          ? ' Override recorded for ' + entry.overridden.join(', ') + '.'
          : ' No rule overridden.';
        toast('Decision recorded.' + moved + ' Ledger updated.');
        renderPacket();
        $('#n-ledger').textContent = String(state.ledger.length);
      });
    }
  }

  function wireChips() {
    $$('[data-pick]').forEach(function (b) {
      b.addEventListener('click', function () { state.current = b.getAttribute('data-pick'); renderPacket(); if (location.hash !== '#packet/' + state.current) history.replaceState(null, '', '#packet/' + state.current); });
    });
  }

  /* ---------------- ledger ---------------- */

  function renderLedger() {
    var html = '<div class="pagehead"><div><p class="kicker">Audit record</p><h1>The ledger.</h1><p class="lede">Every decision, what the agent proposed, what you chose, and which rules you overruled. A rule that gets overridden on most packets is a rule with a problem, and the app says so.</p></div></div>';
    if (!state.ledger.length) {
      html += '<p class="empty">Nothing recorded yet. Open a packet, run the queue, and record a decision. Two overrides on the same rule is enough to see the tuning proposal appear.</p>';
    } else {
      html += '<table><thead><tr><th>Packet</th><th>Vendor</th><th>Agent</th><th>You</th><th>Rules</th><th>Overridden</th><th>Reason</th></tr></thead><tbody>';
      state.ledger.forEach(function (e) {
        html += '<tr><td class="mono">' + e.packetId + '</td><td>' + esc(e.vendor) + '</td><td><span class="status ' + e.agentDecision + '">' + short(e.agentDecision) + '</span></td><td><span class="status ' + e.reviewerDecision + '">' + short(e.reviewerDecision) + '</span></td><td class="mono">' + e.rules.join(' ') + '</td><td class="mono">' + (e.overridden.length ? e.overridden.join(' ') : 'none') + '</td><td>' + esc(e.reason || 'No reason given') + '</td></tr>';
      });
      html += '</tbody></table>';
    }

    var stats = R.ruleStats(state.ledger, D.RULES);
    html += '<h3>Rule by rule</h3><table><thead><tr><th>Rule</th><th>Packets</th><th>Overridden</th><th>Rate</th><th></th></tr></thead><tbody>';
    stats.forEach(function (s) {
      html += '<tr><td><span class="mono">' + s.rule.id + '</span> ' + esc(s.rule.name) + '</td><td class="num">' + s.appears + '</td><td class="num">' + s.overridden + '</td><td class="num">' + (s.appears ? Math.round(s.rate * 100) + '%' : 'none') + '</td><td>' + (s.propose ? '<span class="prop">Overridden on ' + s.overridden + ' of ' + s.appears + ' packets. Either the rule is too strict or the policy behind it needs to change. Recheck does not decide that: it puts the packets in front of you.</span>' : '') + '</td></tr>';
    });
    html += '</tbody></table>';
    $('#view-ledger').innerHTML = html;
  }

  /* ---------------- method ---------------- */

  function renderMethod() {
    var html = '<div class="pagehead"><div><p class="kicker">How it works</p><h1>How it decides.</h1><p class="lede">An agent, in the sense that matters here: it takes a queue, works each packet in a fixed order, uses the documents as tools, acts on what it finds, and reports what it could not settle. It does not score vendors, guess, or approve anything on its own.</p></div></div>';

    html += '<div class="pkt-grid"><div>';
    html += '<h3 style="margin-top:0">The loop</h3><ol class="trace">';
    html += '<li><strong>Plan.</strong> Order the queue by tier, spend and time to renewal. Read the approved record first, because the comparison is the point.</li>';
    html += '<li><strong>Read.</strong> Parse the submission and every attached document into labelled lines.</li>';
    html += '<li><strong>Search.</strong> For each submitted value, look for it verbatim in the documents. A value is backed only if the text is there.</li>';
    html += '<li><strong>Decide.</strong> Apply ten rules, then take the highest severity found: hold beats request beats clear.</li>';
    html += '<li><strong>Act.</strong> Write the vendor request from the reason codes, or the callback note for whoever has to pick up the phone.</li>';
    html += '<li><strong>Report.</strong> Record your decision, measure how often you override each rule, and say so when a rule keeps crying wolf.</li>';
    html += '</ol>';
    html += '<h3>Why this has to be an agent and not a form</h3>';
    html += '<p class="lede" style="font-size:14px">A form collects answers. This work is a loop over many documents with a decision at the end of it: something has to read the trade licence, the certificate and the bank letter, notice that the insurance figure in the submission is not the one on the certificate, and then decide that the packet stops there. A dashboard can show you the queue; it cannot work it. And a person doing this by hand at forty packets a month reads the first page and signs.</p>';
    html += '</div><div>';
    html += '<h3 style="margin-top:0">What it will not do</h3><ul class="never">';
    html += '<li>Approve a packet with a hold in it, whatever the paperwork says.</li>';
    html += '<li>Clear a bank change from a vendor email. A bank-issued letter and a callback are the only route.</li>';
    html += '<li>Treat a missing document as a pass. Missing is a result, and it is written down.</li>';
    html += '<li>Send anything. It drafts the request; a person sends it.</li>';
    html += '<li>Guess a date, an entity name or an identifier. Unparseable text is reported as unreadable.</li>';
    html += '<li>Learn from its own output. Only your recorded decisions move a rule.</li>';
    html += '</ul>';
    html += '<h3>Model output, gated</h3>';
    html += '<p class="note">Extraction can be done by a language model, but nothing a model says is accepted unless it carries a quote that appears verbatim in the attached documents. The gate checks against the packet open in the Packet tab. The first value has a real quote and passes; the second invents one and is thrown away.</p>';
    html += '<label class="field"><span>Model output, JSON with a quote per value</span><textarea id="gatein" rows="7">' + esc(gateExample(packetFor(state.current))) + '</textarea></label>';
    html += '<button class="ghost" id="gate">Run the gate</button><div id="gateout"></div>';
    html += '</div></div>';

    html += '<h3>The ten rules</h3><table><thead><tr><th>Rule</th><th>What it looks for</th><th>What it does</th><th>Decision</th></tr></thead><tbody>';
    D.RULES.forEach(function (r) {
      html += '<tr><td><span class="mono">' + r.id + '</span> ' + esc(r.name) + '</td><td>' + esc(r.looks) + '</td><td>' + esc(r.does) + '</td><td><span class="status ' + r.decision + '">' + short(r.decision) + '</span></td></tr>';
    });
    html += '</tbody></table>';

    html += '<h3>Limits, in plain words</h3><ul class="never">';
    html += '<li>Documents are read as labelled text. A scanned certificate needs OCR before this can read it, and this build does not do OCR.</li>';
    html += '<li>Labels are matched against an English list. A document written in another language needs its labels added first.</li>';
    html += '<li>The rules are a starting policy, not a regulatory opinion. They are meant to be edited by the team that owns the risk.</li>';
    html += '<li>Everything runs in the page: no account, no server, no model call. That is why these packets can be opened by anyone without a data-protection question, and also why there is no shared state between two people yet.</li>';
    html += '</ul>';

    $('#view-method').innerHTML = html;
    $('#gate').addEventListener('click', function () {
      var out = R.gateModelOutput($('#gatein').value, packetFor(state.current).documents);
      var h = '';
      if (out.error) h = '<p class="bad">' + esc(out.error) + '</p>';
      else {
        h = '<table><thead><tr><th>Value</th><th>Quote</th><th>Gate</th></tr></thead><tbody>';
        out.items.forEach(function (it) {
          h += '<tr><td class="mono">' + esc(it.field) + ': ' + esc(it.value) + '</td><td class="mono">' + esc(it.quote) + '</td><td>' + (it.ok ? '<span class="pill supported">accepted</span><span class="src" style="font:400 10.5px/1.6 var(--mono);color:var(--ink3)">' + esc(it.where.doc) + ', line ' + it.where.line + '</span>' : '<span class="pill absent">rejected</span><span class="src" style="font:400 10.5px/1.6 var(--mono);color:var(--ink3)">' + esc(it.reason) + '</span>') + '</td></tr>';
        });
        h += '</tbody></table><p class="note" style="margin-top:10px">' + (out.ok ? 'Every value carried a quote that exists in the packet.' : 'A value without a quote that exists in the documents is thrown away, so a model cannot put a number into the record by asserting it.') + '</p>';
      }
      $('#gateout').innerHTML = h;
    });
  }

  function gateExample(packet) {
    var field = D.FIELDS.filter(function (f) { return f.key === 'bank_name'; })[0];
    var value = packet.submission.bank_name;
    var hit = R.findValue(packet.documents, field, value)[0];
    return JSON.stringify([
      { field: 'bank_name', value: value, quote: hit ? hit.span : value },
      { field: 'insurance_expiry', value: '2029-04-30', quote: 'Public liability expires: 2029-04-30' }
    ], null, 2);
  }

  /* ---------------- checks ---------------- */

  function renderChecks() {
    var html = '<div class="pagehead"><div><p class="kicker">Test run</p><h1>Checks.</h1><p class="lede">The engine runs against fixed cases in the page. Each one states the outcome the rule is written to give, so a change that breaks one shows up here by name.</p></div><button class="primary" id="runchecks">Run the checks</button></div><div id="checkout"></div>';
    $('#view-checks').innerHTML = html;
    $('#runchecks').addEventListener('click', function () {
      var res = window.RecheckTests.run(D, R);
      var pass = res.filter(function (x) { return x.ok; }).length;
      var out = '<p class="checkline"><strong>' + pass + ' of ' + res.length + ' pass</strong>' + (pass === res.length ? '. Every case gives the outcome it was written to give.' : '. The failures are listed below.') + '</p>';
      out += '<table><thead><tr><th>Case</th><th>Expected</th><th>Got</th></tr></thead><tbody>';
      res.forEach(function (x) {
        out += '<tr class="' + (x.ok ? '' : 'badrow') + '"><td>' + esc(x.name) + '</td><td class="mono">' + esc(x.expected) + '</td><td class="mono">' + esc(x.got) + '</td></tr>';
      });
      out += '</tbody></table>';
      $('#checkout').innerHTML = out;
    });
  }

  /* ---------------- shell ---------------- */

  function show(name) {
    ['queue', 'packet', 'ledger', 'method', 'checks'].forEach(function (v) {
      var sec = document.getElementById('view-' + v);
      if (sec) sec.hidden = (v !== name);
    });
    $$('nav.nav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === name); });
    if (name === 'queue') renderQueue();
    if (name === 'packet') renderPacket();
    if (name === 'ledger') renderLedger();
    if (name === 'method') renderMethod();
    if (name === 'checks') renderChecks();
    window.scrollTo(0, 0);
  }

  function go(name) {
    var hash = name === 'packet' ? '#packet/' + state.current : '#' + name;
    if (location.hash !== hash) history.replaceState(null, '', hash);
    show(name);
  }

  $$('nav.nav button').forEach(function (b) {
    b.addEventListener('click', function () { go(b.getAttribute('data-view')); });
  });

  function boot() {
    var h = (location.hash || '').replace(/^#/, '').split('/');
    var view = h[0] || 'queue';
    if (view === 'packet') {
      if (h[1] && D.PACKETS.some(function (p) { return p.id === h[1]; })) state.current = h[1];
      if (!state.run) { state.run = R.runQueue(D.PACKETS, CTX); state.phase = 'done'; state.sorted = true; }
    }
    if (!D.PACKETS.some(function (p) { return p.id === state.current; })) state.current = D.PACKETS[0].id;
    show(view);
  }
  window.addEventListener('hashchange', boot);
  boot();
})();
