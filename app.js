/* Recheck - interface. */
(function () {
  var D = window.RECHECK_DATA, T = window.RecheckTools, C = window.RecheckChecks,
    G = window.RecheckGate, M = window.RecheckModel, S = window.RECHECK_SCHEMA, V = window.RecheckValidate,
    IMP = window.RecheckImport;

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var state = {
    view: 'queue',
    filter: 'all',
    current: D.PACKETS[0].id,
    results: {},
    live: {},
    fallback: {},
    decisions: {},
    imported: [],
    selected: {},
    importOpen: false,
    keyboxOpen: false,
    runmsg: '',
    runbad: false,
    impmsg: '',
    impbad: false,
    key: '',
    provider: 'auto',
    model: '',
    running: false
  };
  var LS = 'recheck.v3.session';
  function saveSession() {
    try { localStorage.setItem(LS, JSON.stringify({ decisions: state.decisions, imported: state.imported })); } catch (e) {}
  }
  function loadSession() {
    try {
      var raw = localStorage.getItem(LS);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s && s.decisions) state.decisions = s.decisions;
      if (s && s.imported) state.imported = s.imported;
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function fmtDate(iso) {
    if (!iso) return '—';
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return Number(p[2]) + ' ' + MON[Number(p[1]) - 1] + ' ' + p[0];
  }
  function termLine(t) {
    var a = fmtDate(t.start), b = fmtDate(t.end);
    var ya = String(t.start).slice(0, 4), yb = String(t.end).slice(0, 4);
    if (ya === yb) return a.replace(' ' + ya, '') + ' – ' + b;
    return a + ' – ' + b;
  }
  function money(n) { return Number(n).toLocaleString('en-US'); }
  function fmtWhen(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return d.getDate() + ' ' + MON[d.getMonth()] + ', ' + hm;
  }
  function word(v) { return v === 'clear' ? 'clear' : v === 'needs_document' ? 'needs a document' : v === 'needs_human' ? 'needs a human' : 'not run'; }
  function cls(v) { return v === 'clear' ? 'clear' : v === 'needs_document' ? 'document' : 'human'; }
  function short(v) { return v === 'clear' ? 'clear' : v === 'needs_document' ? 'document' : v === 'needs_human' ? 'human' : 'not run'; }
  function clip(s, n) {
    s = String(s);
    if (s.length <= n) return s;
    var cut = s.slice(0, n);
    var sp = cut.lastIndexOf(' ');
    return (sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:.]$/, '') + '…';
  }
  function allPackets() { return D.PACKETS.concat(state.imported || []); }
  function packet(id) { return allPackets().filter(function (p) { return p.id === id; })[0]; }
  function daysLeft(p) {
    if (!p.due) return null;
    return Math.round((Date.parse(p.due + 'T00:00:00Z') - Date.parse(D.POLICY.review_date + 'T00:00:00Z')) / 86400000);
  }
  function daysText(p) {
    var d = daysLeft(p);
    if (d == null) return { n: '—', cls: '' };
    if (d < 0) return { n: Math.abs(d) + ' overdue', cls: 'urgent' };
    return { n: d + (d === 1 ? ' day' : ' days'), cls: d <= 21 ? 'urgent' : d <= 45 ? 'soon' : '' };
  }
  function money(n, unit) {
    var raw = String(n == null ? '' : n);
    var num = Number(raw.replace(/,/g, ''));
    var shown = (raw !== '' && /^[0-9][0-9,.]*$/.test(raw) && isFinite(num)) ? num.toLocaleString('en-US') : raw;
    return (unit ? unit + ' ' : '') + shown;
  }
  function isDecided(id) { return !!state.decisions[id]; }
  function openPackets() { return allPackets().filter(function (p) { return !isDecided(p.id); }); }

  /* The one sentence a reviewer needs, and the email that follows from it.
     Both are built only from this packet's own facts. */
  function vendorAsk(p, g) {
    if (!g || g.final_verdict === 'clear') return null;
    var f = (g.fields || []).filter(function (x) { return x.verdict !== 'clear'; })[0] || (g.fields || [])[0];
    if (!f) return null;
    var pf = (p.fields || []).filter(function (x) { return x.field_id === f.field_id; })[0] || {};
    var op = f.candidates ? f.candidates.filter(function (c) { return c.index === f.operative; })[0] : null;
    var readable = (f.candidates || []).filter(function (c) { return c.parse && c.parse.value; });
    var min = (D.POLICY.minimums || {})[f.field_id] || (D.POLICY.minimums || {})[p.id + ':' + f.field_id] || null;
    var unit = pf.unit || (op && op.parse && op.parse.unit) || '';
    var label = f.label || pf.label || 'the submitted value';
    var submitted = pf.submitted ? money(pf.submitted, unit) : '';
    var found = op && op.parse && op.parse.value ? money(op.parse.value, unit) : '';
    var twoReadings = !op && readable.length > 1;
    var target = min ? money(min.amount, min.currency) : submitted;
    var basisWords = pf.basis === 'each_occurrence' ? ' each occurrence' : pf.basis === 'aggregate' ? ' in aggregate' : '';
    var term = p.term && p.term.start ? fmtDate(p.term.start) + ' to ' + fmtDate(p.term.end) : '';
    var subject = 'Renewal ' + p.id + ': ' + label, ask;
    var isMoney = (pf.value_type || 'money') === 'money';
    if (g.final_verdict === 'needs_document') {
      subject = 'Renewal ' + p.id + ': document needed for ' + label;
      ask = 'Please send the document that shows ' + label + ' for the term ' + term + '. The submission states ' + submitted + ', and no attached document shows it.';
    } else if (twoReadings) {
      ask = 'The documents show two readings for ' + label + ': ' + readable.slice(0, 2).map(function (c) { return money(c.parse.value, c.parse.unit || unit) + ' at ' + c.span.doc_id + ' line ' + c.span.line_start; }).join(' and ') + '. The submission states ' + submitted + '. Please confirm in writing which applies to this term and send the document that says so.';
    } else if (!isMoney) {
      ask = 'Our review of the attached documents shows ' + (found || 'a different value') + ' for ' + label + (op ? ' (' + op.span.doc_id + ' line ' + op.span.line_start + ')' : '') + ', while the submission states ' + submitted + '. Please confirm in writing which is correct, and send the document that supports it.';
    } else {
      ask = 'Our review of the attached documents shows ' + (found || 'no value') + ' for ' + label + (op ? ' (' + op.span.doc_id + ' line ' + op.span.line_start + ')' : '') + ', while the submission states ' + submitted + '. Please send an endorsement or an updated document showing ' + target + basisWords + ', or confirm in writing which limit applies to this term.';
    }
    var body = 'Hello ' + p.vendor + ' team,\n\n' + ask + '\n\nRenewal ' + p.id + ' · term ' + term + ' · due ' + fmtDate(p.due) + '.\n\nThank you,\nVendor risk review';
    return { subject: subject, body: body, ask: ask };
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('on'); }, 3400);
  }

  /* ---------------- run the gate on every packet ---------------- */

  function evalPacket(p) {
    if (state.live[p.id]) { state.results[p.id] = state.live[p.id]; return; }
    if (state.fallback[p.id]) {
      var g0 = G.baseline(p, D.POLICY, allPackets());
      g0.audit = { mode: 'rules only', failure: state.fallback[p.id] };
      state.results[p.id] = g0;
      return;
    }
    var rec = p.model && M.RECORDED[p.id];
    if (rec) {
      var out = JSON.parse(JSON.stringify(rec.output));
      state.results[p.id] = G.gate(p, out, {
        policy: D.POLICY, packets: allPackets(),
        audit: { mode: 'recorded example', model: 'recorded', prompt_hash: M.promptHash(M.effectivePrompt()), tool_calls: rec.tool_calls_used, gate: G.GATE_VERSION }
      });
    } else {
      state.results[p.id] = G.baseline(p, D.POLICY, allPackets());
    }
  }

  function evaluateAll() { allPackets().forEach(evalPacket); }

  /* ---------------- queue ---------------- */

  function rows() {
    var list = openPackets().map(function (p) { return { packet: p, g: state.results[p.id] }; });
    var rank = { needs_human: 0, needs_document: 1, clear: 2 };
    list.sort(function (a, b) {
      var d = rank[a.g.final_verdict] - rank[b.g.final_verdict];
      if (d !== 0) return d;
      var da = daysLeft(a.packet), db = daysLeft(b.packet);
      if (da != null && db != null && da !== db) return da - db;
      return a.packet.due < b.packet.due ? -1 : 1;
    });
    if (state.filter === 'disagreements') list = list.filter(function (x) { return x.g.disagreement; });
    if (state.filter === 'clear') list = list.filter(function (x) { return x.g.final_verdict === 'clear'; });
    if (state.filter === 'document') list = list.filter(function (x) { return x.g.final_verdict === 'needs_document'; });
    if (state.filter === 'human') list = list.filter(function (x) { return x.g.final_verdict === 'needs_human'; });
    return list;
  }

  function renderQueue() {
    var list = rows();
    var c = { clear: 0, document: 0, human: 0, dis: 0 };
    list.forEach(function (x) {
      if (x.g.final_verdict === 'clear') c.clear++;
      if (x.g.final_verdict === 'needs_document') c.document++;
      if (x.g.final_verdict === 'needs_human') c.human++;
      if (x.g.disagreement) c.dis++;
    });
    var mine = list.filter(function (x) { return x.g.final_verdict === 'needs_human'; });
    var selCount = Object.keys(state.selected).filter(function (k) { return state.selected[k] && !isDecided(k); }).length;

    var html = '<div class="qhead"><div><p class="kicker">Q1 2027 renewals · review date 12 Jan 2027</p>';
    html += '<h1>' + (list.length
      ? (mine.length ? mine.length + (mine.length === 1 ? ' packet needs you' : ' packets need you') + '.' : 'Nothing needs you.') + ' ' + list.length + ' open in all.'
      : 'Queue is clear.') + '</h1>';
    html += '<p class="lede">Sorted by what only you can decide, then by days left before the renewal. The model proposes a verdict; the gate re-verifies every quote, re-parses every candidate and re-runs every check; the verdict you see is the higher of the two.</p></div></div>';

    html += '<div class="counts">';
    html += '<div class="count human"><b>' + c.human + '</b><span>need you</span></div>';
    html += '<div class="count document"><b>' + c.document + '</b><span>waiting on a document</span></div>';
    html += '<div class="count clear"><b>' + c.clear + '</b><span>can clear</span></div>';
    html += '<div class="count"><b>' + c.dis + '</b><span>raised by the model</span></div>';
    html += '</div>';

    if (mine.length) {
      html += '<div class="band"><p class="bandhead">Yours to decide, soonest first</p>';
      mine.slice(0, 4).forEach(function (x) {
        var d = daysText(x.packet);
        var why = (x.g.reasons || []).filter(function (r) { return r.code !== 'GATE_OVERRIDE'; })[0];
        html += '<div class="bandrow" data-open="' + x.packet.id + '">' +
          '<span class="bname">' + esc(x.packet.vendor) + '</span>' +
          '<span class="bwhy">' + esc(clip(why ? why.text : x.packet.service, 96)) + '</span>' +
          '<span class="bdays ' + d.cls + '">' + esc(d.n) + '</span>' +
          '<span class="bopen">Open →</span></div>';
      });
      html += '</div>';
    }

    html += '<div class="filters"><div class="tabs">';
    [['all', 'All'], ['human', 'Needs a human'], ['document', 'Needs a document'], ['clear', 'Can clear'], ['disagreements', 'Raised by the model']].forEach(function (f) {
      html += '<button class="tab' + (state.filter === f[0] ? ' on' : '') + '" data-filter="' + f[0] + '">' + f[1] + '</button>';
    });
    html += '</div><span class="sp"></span>';
    html += '<button class="ghost" id="impbtn">Bulk import</button></div>';

    html += '<div class="importbox" id="importbox"' + (state.importOpen ? '' : ' hidden') + '>' +
      '<p class="sub">Paste a CSV or a JSON array, one row per packet. Columns: <code>id, vendor, tier, service, due, term_start, term_end, field_label, field_basis, field_type, submitted, doc_name, doc_lines</code>. Separate document lines with | and put the field in quotes when it contains commas. Every imported packet goes through the same checks as the rest of the queue, with no model reading.</p>' +
      '<div class="importrow"><button class="ghost" id="tmpl">Use an example row</button>' +
      '<input type="file" id="impfile" accept=".csv,.json,.txt">' +
      '<button class="primary" id="impgo">Import</button></div>' +
      '<textarea id="imptext" spellcheck="false" placeholder="id,vendor,tier,service,due,term_start,term_end,field_label,field_basis,field_type,submitted,doc_name,doc_lines"></textarea>' +
      '<p class="sub' + (state.impbad ? ' bad' : '') + '" id="impmsg">' + esc(state.impmsg) + '</p></div>';

    html += '<div class="bulkbar" id="bulkbar"' + (selCount ? '' : ' hidden') + '><b id="bulkcount">' + selCount + '</b> selected';
    html += '<button data-bulk="clear">Record clear</button><button data-bulk="needs_document">Record needs a document</button><button data-bulk="needs_human">Record needs a human</button>';
    html += '<button class="ghost" id="bulkclear">Clear selection</button></div>';

    html += '<table class="queue"><thead><tr><th class="sel"><span class="cb" id="selall" title="Select all"></span></th><th>Vendor</th><th>Days left</th><th>Model</th><th>Rules floor</th><th>Final</th><th>Why</th></tr></thead><tbody>';
    if (!list.length) html += '<tr><td colspan="7" style="padding:22px 0;color:#6b7480">' + (Object.keys(state.decisions).length ? 'Every packet in this cycle has a recorded decision.' : 'Nothing in this filter.') + '</td></tr>';
    list.forEach(function (x) {
      var p = x.packet, g = x.g;
      var d = daysText(p);
      var why = g.status === 'rules_only'
        ? (g.fields.filter(function (f) { return f.finding !== 'supported'; }).map(function (f) { return f.label + ': ' + f.finding.replace(/_/g, ' '); })[0]
          || g.packet_checks.filter(function (c2) { return c2.status === 'fail'; }).map(function (c2) { return c2.name; })[0]
          || 'every value backed')
        : (g.reasons.filter(function (r) { return r.code !== 'GATE_OVERRIDE'; })[0] || {}).text || 'every value backed';
      var on = !!state.selected[p.id];
      html += '<tr class="row' + (on ? ' on' : '') + '" data-open="' + p.id + '">' +
        '<td class="sel"><span class="cb' + (on ? ' on' : '') + '" data-select="' + p.id + '"></span></td>' +
        '<td><span class="vendor">' + esc(p.vendor) + '</span><span class="sub">' + p.id + ' · Tier ' + p.tier + ' · ' + esc(p.service) + (p.imported ? ' · imported' : '') + '</span></td>' +
        '<td class="days ' + d.cls + '"><b>' + esc(d.n) + '</b><span class="sub">' + fmtDate(p.due) + '</span></td>' +
        '<td class="vm"><span class="vlab">Model</span>' + (g.status === 'rules_only' ? '<span class="vtab quiet">not run</span>' : '<span class="vtab ' + cls(g.model_verdict) + '">' + short(g.model_verdict) + '</span>') + '</td>' +
        '<td class="vm"><span class="vlab">Floor</span><span class="vtab ' + cls(g.floor) + '">' + short(g.floor) + '</span></td>' +
        '<td class="vm"><span class="vlab">Final</span><span class="vtab ' + cls(g.final_verdict) + '">' + short(g.final_verdict) + '</span>' + (g.disagreement ? '<span class="flag">raised by model</span>' : '') + '</td>' +
        '<td class="sub why">' + esc(clip(why, 104)) + '</td></tr>';
    });
    html += '</tbody></table>';
    html += '<p class="sub" style="margin-top:14px">Rules floor means the verdict the deterministic checks reach on their own. Where a packet has no model reading, the floor is the final verdict and the row says so. Days left is counted from the review date to the renewal due date.</p>';

    $('#view-queue').innerHTML = html;
    $('#n-queue').textContent = String(list.length);
    $('#n-decisions').textContent = String(Object.keys(state.decisions).length);

    $$('[data-filter]').forEach(function (b) { b.addEventListener('click', function () { state.filter = b.getAttribute('data-filter'); renderQueue(); }); });
    $$('[data-open]').forEach(function (r) { r.addEventListener('click', function (e) { if (e.target.getAttribute('data-select')) return; openPacket(r.getAttribute('data-open')); }); });
    $$('[data-select]').forEach(function (c2) {
      c2.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = c2.getAttribute('data-select');
        state.selected[id] = !state.selected[id];
        renderQueue();
      });
    });
    var sa = $('#selall');
    if (sa) sa.addEventListener('click', function () {
      var allOn = list.every(function (x) { return state.selected[x.packet.id]; });
      list.forEach(function (x) { state.selected[x.packet.id] = !allOn; });
      renderQueue();
    });
    $('#impbtn').addEventListener('click', function () { state.importOpen = !state.importOpen; renderQueue(); });
    $('#tmpl').addEventListener('click', function () { $('#imptext').value = IMP.TEMPLATE; state.impmsg = 'Example row filled in. Press Import.'; $('#impmsg').textContent = state.impmsg; });
    $('#impfile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () { $('#imptext').value = String(r.result); $('#impmsg').textContent = f.name + ' loaded. Press Import.'; };
      r.readAsText(f);
    });
    $('#impgo').addEventListener('click', function () {
      var res = IMP.read($('#imptext').value);
      var msg = $('#impmsg');
      if (res.errors.length) { state.impbad = true; state.impmsg = res.errors.join(' '); msg.className = 'sub bad'; msg.textContent = state.impmsg; return; }
      var added = 0, dup = 0;
      res.packets.forEach(function (np) {
        if (allPackets().some(function (x) { return x.id === np.id; })) { dup++; return; }
        state.imported.push(np); evalPacket(np); added++;
      });
      saveSession();
      state.impbad = false;
      state.impmsg = added + ' packet' + (added === 1 ? '' : 's') + ' imported and checked' + (dup ? ', ' + dup + ' skipped as duplicates' : '') + (res.skipped.length ? '. ' + res.skipped.length + ' row' + (res.skipped.length === 1 ? '' : 's') + ' skipped: ' + res.skipped.slice(0, 3).join('; ') : '.');
      renderQueue();
      if (added) toast(added + ' packet' + (added === 1 ? '' : 's') + ' imported and checked.');
    });
    $$('[data-bulk]').forEach(function (b) {
      b.addEventListener('click', function () {
        var ids = Object.keys(state.selected).filter(function (k) { return state.selected[k] && !isDecided(k); });
        if (!ids.length) return;
        var verdict = b.getAttribute('data-bulk');
        ids.forEach(function (id) { state.decisions[id] = decisionFor(id, verdict); delete state.selected[id]; });
        saveSession();
        toast(ids.length + ' decision' + (ids.length === 1 ? '' : 's') + ' recorded.');
        renderQueue();
      });
    });
    var bc = $('#bulkclear');
    if (bc) bc.addEventListener('click', function () { state.selected = {}; renderQueue(); });
  }

  function decisionFor(id, verdict) {
    var g = state.results[id] || {};
    return { verdict: verdict, at: new Date().toISOString(), floor: g.floor || null, final: g.final_verdict || null, status: g.status || null, overridden: verdict !== g.final_verdict };
  }

  function recordDecision(id, verdict) {
    var p = packet(id);
    state.decisions[id] = decisionFor(id, verdict);
    delete state.selected[id];
    saveSession();
    var next = rows()[0];
    toast('Recorded: ' + word(verdict) + ' for ' + p.vendor + (next ? '. Next: ' + next.packet.vendor : '. Nothing left in the queue.'));
    if (next) { openPacket(next.packet.id); }
    else { show('queue'); }
    renderQueue();
  }

  /* ---------------- packet ---------------- */

  function openPacket(id) {
    state.current = id;
    if (location.hash !== '#packet/' + id) history.replaceState(null, '', '#packet/' + id);
    show('packet');
  }

  function quoteBlock(cand) {
    return '<p class="quote' + (cand.verified ? ' verified' : '') + '">' + esc(cand.span.quote) + '</p>' +
      '<span class="qsrc">' + cand.span.doc_id + ' page ' + cand.span.page + ', line ' + cand.span.line_start + (cand.span.line_end > cand.span.line_start ? '–' + cand.span.line_end : '') +
      ' · ' + esc(String(cand.evidence_class).replace(/_/g, ' ')) + (cand.verified ? ' · verified verbatim' : ' · not verified') + '</span>';
  }

  function ruleRows(checks) {
    var applicable = checks.filter(function (c) { return c.status !== 'not_applicable'; });
    var skipped = checks.length - applicable.length;
    var html = '<table class="rules"><caption>Rules checked</caption><tbody>';
    applicable.forEach(function (c) {
      var glyph = c.status === 'pass' ? '<span class="tick">✓</span>' : c.status === 'fail' ? '<span class="cross">✗</span>' : '<span class="na">–</span>';
      html += '<tr class="applicable ' + (c.status === 'fail' ? 'fail' : '') + '"><td class="name">' + esc(c.name) + '<br><span class="sub">' + esc(c.detail) + '</span></td><td class="res">' + glyph + c.status + '</td></tr>';
    });
    if (skipped) html += '<tr><td class="name sub" colspan="2">' + skipped + ' check' + (skipped > 1 ? 's' : '') + ' not applicable to this field</td></tr>';
    html += '</tbody></table>';
    return html;
  }

  function renderPacket() {
    var p = packet(state.current), g = state.results[p.id];
    var rec = p.model && M.RECORDED[p.id];
    var d = state.decisions[p.id];
    var ask = vendorAsk(p, g);
    var html = '';

    /* what to do, and the decision, in one place */
    html += '<div class="actbar">';
    if (d) {
      html += '<p class="actline"><b>Recorded ' + esc(fmtWhen(d.at)) + ':</b> ' + esc(word(d.verdict)) + (d.overridden ? ' · overrides the final verdict of ' + esc(word(d.final)) : '') + '</p>';
      html += '<div class="acts"><button class="ghost" data-undo="' + p.id + '">Change decision</button><button class="primary" data-next="1">Next packet →</button></div>';
    } else {
      html += '<p class="actline"><b>What to do:</b> ' + esc(ask ? ask.ask : 'Nothing. Every value in this packet is backed by a quote, and every check passes. Record it and move on.') + '</p>';
      html += '<div class="acts">';
      html += '<button class="primary" data-decide="' + g.final_verdict + '">Record ' + esc(word(g.final_verdict)) + '</button>';
      ['needs_human', 'needs_document', 'clear'].filter(function (v) { return v !== g.final_verdict; }).forEach(function (v) {
        html += '<button class="ghost" data-decide="' + v + '">' + esc(word(v)) + '</button>';
      });
      html += '</div>';
    }
    html += '</div>';

    /* header */
    html += '<div class="phead"><div class="left">';
    html += '<p class="kicker">' + p.id + ' · Tier ' + p.tier + ' · ' + esc(p.service) + '</p>';
    html += '<h1>' + esc(p.vendor) + '</h1>';
    html += '<p class="term">Renewal term ' + fmtDate(p.term.start) + ' to ' + fmtDate(p.term.end) + ' · reviewed ' + fmtDate(D.POLICY.review_date) + '</p>';
    html += '<p class="bigverdict ' + cls(g.final_verdict) + '">' + word(g.final_verdict) + '</p>';
    html += '<p class="verdictnote">' + (g.overridden ? 'The gate raised this above what the model proposed.' : g.model_raised ? 'The model raised this above what the checks pass.' : 'The model and the rules agree.') + '</p>';
    html += '</div><div class="seam"></div><div class="right">';
    html += '<table class="floor"><tbody>';
    html += '<tr><td class="k">Model proposed</td><td class="v">' + (g.status === 'rules_only' ? 'not run' : word(g.model_verdict)) + '</td></tr>';
    html += '<tr><td class="k">Rules floor</td><td class="v">' + word(g.floor) + '</td></tr>';
    html += '<tr class="final"><td class="k">Final, the higher of the two</td><td class="v">' + word(g.final_verdict) + '</td></tr>';
    html += '</tbody></table>';
    if (g.handoff) {
      html += '<div class="handoff"><p>' + esc(g.handoff.question) + '</p><ul>';
      g.handoff.options.forEach(function (o) {
        html += '<li' + (o.id === g.handoff.recommended_option_id ? ' class="rec"' : '') + '>' + esc(o.label) + (o.id === g.handoff.recommended_option_id ? ' · recommended' : '') + '</li>';
      });
      html += '</ul></div>';
    }
    html += '</div></div>';

    /* the email, ready to send */
    if (ask && !d) {
      html += '<div class="mail" id="mail"><div class="mailhead"><h3 style="margin:0">What to send ' + esc(p.vendor) + '</h3><button class="ghost" id="copymail">Copy email</button></div>';
      html += '<p class="mailsub">Subject: ' + esc(ask.subject) + '</p>';
      html += '<pre class="mailbody" id="mailbody">' + esc(ask.body) + '</pre>';
      html += '<p class="sub">Drafted from this packet\'s own facts. Nothing is sent from here.</p></div>';
    }

    /* model bar */
    html += '<div class="modelbar">';
    if (g.status === 'rules_only' && g.audit && g.audit.failure) {
      html += '<span><b>No model run.</b> The model call failed: ' + esc(g.audit.failure) + ' This packet shows the rules floor only, not a recorded reading.</span>';
    } else if (g.status === 'rules_only') {
      html += '<span><b>No model run.</b> This packet shows the rules floor only: search, quote verification and every applicable check, with no reading to choose between conflicting spans.</span>';
    } else if (g.audit.mode === 'live run') {
      html += '<span><b>Live model run</b> · ' + esc(g.audit.model || '') + ' · ' + (g.audit.tool_calls || 0) + ' tool calls · prompt ' + esc(g.audit.prompt_hash || M.promptHash(M.effectivePrompt())) + ' · ' + G.GATE_VERSION + '</span>';
    } else {
      html += '<span><b>Recorded example</b> · ' + (g.audit.tool_calls || g.tool_calls_used || 0) + ' tool calls · prompt ' + esc(g.audit.prompt_hash || M.promptHash(M.effectivePrompt())) + ' · ' + G.GATE_VERSION + '</span>';
      html += '<span>Hand-written transcript, not a model run.</span>';
    }
    html += '<span class="sp"></span>';
    html += '<button class="ghost" id="keybtn">Run the model with a key</button>';
    html += '</div>';
    html += '<div id="keybox"' + (state.keyboxOpen ? '' : ' hidden') + ' style="padding:14px 0;border-bottom:1px solid var(--gutter)">' +
      '<p class="sub" style="margin-bottom:8px">Paste a Google AI Studio key (starts AIza) or an Anthropic key (starts sk-ant). Your key stays in this tab: it is not saved, not put in the page source and not sent to any server of ours. It goes only to the provider you chose.</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<input id="apikey" type="password" autocomplete="off" placeholder="Paste your key" style="flex:1;min-width:240px;padding:9px 11px;border:1px solid var(--gutter);border-radius:6px;font:400 13px var(--sans);background:#fff">' +
      '<select id="provider" style="padding:9px 11px;border:1px solid var(--gutter);border-radius:6px;font:400 13px var(--sans);background:#fff">' +
      '<option value="auto">Detect provider</option><option value="gemini">Google Gemini</option><option value="anthropic">Anthropic</option></select>' +
      '<input id="modelid" value="' + esc(state.model) + '" placeholder="model id" style="width:210px;padding:9px 11px;border:1px solid var(--gutter);border-radius:6px;font:400 13px var(--sans);background:#fff">' +
      '<button class="primary" id="runmodel">Run</button></div>' +
      '<p class="sub" id="runmsg" style="margin-top:8px">' + esc(state.runmsg) + '</p></div>';

    /* fields */
    g.fields.forEach(function (f) {
      html += '<div class="fieldrow"><div class="left">';
      html += '<p class="flabel">' + esc(f.label) + '</p><p class="fdef">' + esc(f.definition) + '</p>';
      var op = f.operative != null ? f.candidates.filter(function (c) { return c.index === f.operative; })[0] : null;
      if (!op && f.candidates.length) op = f.candidates[0];
      if (op) {
        html += quoteBlock(op);
        var parsed = op.parse || {};
        html += '<p class="reading">' + (parsed.value ? esc(String(parsed.value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')) + (parsed.unit ? ' ' + esc(parsed.unit) : '') : 'no reading') +
          (parsed.qualifiers && parsed.qualifiers.length ? ' · ' + esc(parsed.qualifiers.join(', ').replace(/_/g, ' ')) : '') + '</p>';
      } else {
        html += '<p class="quote">No span in the attached documents answers this field.</p>';
      }
      html += '<p class="rationale">' + esc(f.rationale || 'No reading was given for this field.') + '</p>';
      var others = f.candidates.filter(function (c) { return c !== op; });
      if (others.length) {
        html += '<ul class="also">';
        others.forEach(function (c) {
          html += '<li><b>' + esc(String(c.role).replace(/_/g, ' ')) + '</b> · ' + c.span.doc_id + ' line ' + c.span.line_start + ': “' + esc(c.span.quote) + '”' + (c.rejected_reason ? ' — ' + esc(c.rejected_reason) : '') + '</li>';
        });
        html += '</ul>';
      }
      html += '</div><div class="seam"></div><div class="right">';
      html += ruleRows(f.checks);
      if (f.reasons.length) {
        html += '<ul class="also" style="margin-top:10px">';
        f.reasons.forEach(function (r) { html += '<li><b>' + esc(r.code.replace(/_/g, ' ')) + '</b> ' + esc(r.text) + '</li>'; });
        html += '</ul>';
      }
      html += '</div><span class="vtab ' + cls(f.verdict) + '"><i class="vl">Verdict</i>' + word(f.verdict) + '</span></div>';
    });

    /* packet-level checks */
    var fails = g.packet_checks.filter(function (c) { return c.status === 'fail'; });
    html += '<h3>Packet checks</h3>';
    html += '<table class="reg pchecks"><thead><tr><th>Check</th><th>Family</th><th>Status</th><th>Detail</th></tr></thead><tbody>';
    g.packet_checks.forEach(function (c) {
      html += '<tr' + (c.status === 'fail' ? ' class="bad"' : '') + '><td class="id">' + esc(c.check_id) + '</td><td>' + esc(c.family) + '</td><td>' + esc(c.status) + '</td><td>' + esc(c.detail) + '</td></tr>';
    });
    html += '</tbody></table>';

    /* the rejected reading */
    var withTwo = g.fields.filter(function (f) { return f.candidates.length > 1 && f.candidates.filter(function (c) { return c.verified; }).length > 1; })[0];
    if (withTwo) {
      var pf = p.fields.filter(function (x) { return x.field_id === withTwo.field_id; })[0];
      var runs = withTwo.candidates.filter(function (c) { return c.verified; }).slice(0, 2).map(function (c) {
        var rc = C.runChecks(p, pf.field_id, {
          value: String(c.parse.value), unit: c.parse.unit || '', basis: pf.basis,
          evidence: { doc_id: c.span.doc_id, page: c.span.page, line_start: c.span.line_start, line_end: c.span.line_end }
        }, D.POLICY);
        return { cand: c, rc: rc };
      });
      if (runs.length === 2) {
        html += '<div class="c9"><h4>The reading it rejected, put through the same checks</h4>';
        html += '<p class="note">Both readings go through the identical checks. The reading the model took fails the value, prior-year and policy checks. The reading it rejected passes four of five and fails only the basis. That is the whole argument for keeping the parser, not the model, in charge of what a quote means.</p>';
        html += '<div class="c9grid">';
        runs.forEach(function (r, i) {
          var applicable = r.rc.results.filter(function (x) { return x.status !== 'not_applicable'; });
          var pass = applicable.filter(function (x) { return x.status === 'pass'; }).length;
          var fail = applicable.filter(function (x) { return x.status === 'fail'; }).length;
          html += '<div class="c9col"><h5>' + (i === 0 ? 'The reading the model took' : 'The reading it rejected') + '</h5>';
          html += '<p class="q">' + esc(r.cand.span.quote) + '<br><span class="sub">' + r.cand.span.doc_id + ' line ' + r.cand.span.line_start + '</span></p>';
          html += '<p class="tally ' + (fail > 1 ? 'bad' : 'ok') + '">' + pass + ' pass · ' + fail + ' fail</p>';
          html += '<table class="rules"><tbody>';
          applicable.forEach(function (x) {
            var glyph = x.status === 'pass' ? '<span class="tick">✓</span>' : '<span class="cross">✗</span>';
            html += '<tr class="' + (x.status === 'fail' ? 'fail' : '') + '"><td class="name">' + esc(x.name) + '</td><td class="res">' + glyph + x.status + '</td></tr>';
          });
          html += '</tbody></table></div>';
        });
        html += '</div></div>';
      }
    }

    /* audit */
    html += '<h3>Audit record</h3><table class="reg"><tbody>';
    html += '<tr><td class="id">Gate</td><td>' + G.GATE_VERSION + ' · ' + esc(g.status) + '</td></tr>';
    html += '<tr><td class="id">Prompt hash</td><td>' + esc(g.audit.prompt_hash || M.promptHash(M.SYSTEM_PROMPT)) + '</td></tr>';
    html += '<tr><td class="id">Model</td><td>' + esc(g.audit.model || (g.status === 'rules_only' ? 'none (rules only)' : 'recorded example')) + '</td></tr>';
    html += '<tr><td class="id">Tool calls</td><td>' + (g.audit.tool_calls || g.tool_calls_used || 0) + '</td></tr>';
    html += '<tr><td class="id">Schema</td><td>' + (g.schema_errors && g.schema_errors.length ? 'failed: ' + esc(V.summarise(g.schema_errors, 2)) : 'valid') + '</td></tr>';
    html += '<tr><td class="id">Sends</td><td>nothing. No tool in this build writes, sends or changes a threshold.</td></tr>';
    html += '</tbody></table>';

    $('#view-packet').innerHTML = html;
    $('#n-packet').textContent = p.id;
    wireModelBar(p);
    wireDecisions(p);
  }

  function wireModelBar(p) {
    var btn = $('#keybtn');
    if (!btn) return;
    var keyEl = $('#apikey'), provEl = $('#provider'), modEl = $('#modelid');
    function setMsg(t, bad) { state.runmsg = t; state.runbad = !!bad; var m = $('#runmsg'); if (m) { m.textContent = t; m.className = 'sub' + (bad ? ' bad' : ''); } }
    if (state.key) keyEl.value = state.key;
    function providerNow() {
      var chosen = provEl.value;
      if (chosen !== 'auto') return chosen;
      var det = M.detectProvider(keyEl.value);
      return det === 'none' ? 'unknown' : det;
    }
    function refresh() {
      var prov = providerNow();
      var label = prov === 'gemini' ? 'Google Gemini' : prov === 'anthropic' ? 'Anthropic' : 'not recognised yet';
      var def = prov === 'gemini' ? M.DEFAULT_MODELS.gemini : prov === 'anthropic' ? M.DEFAULT_MODELS.anthropic : '';
      if (def && (!modEl.value || modEl.dataset.auto === '1')) { modEl.value = def; modEl.dataset.auto = '1'; }
      if (state.runbad && state.runmsg) { var cur = $('#runmsg'); if (cur) { cur.textContent = state.runmsg; cur.className = 'sub bad'; } return; }
      setMsg(prov === 'unknown' && !keyEl.value.trim() ? 'Paste a key. It is used in this tab only.' : 'Provider: ' + label + (modEl.value ? ' · model ' + modEl.value : ''));
    }
    btn.addEventListener('click', function () { state.keyboxOpen = !state.keyboxOpen; renderPacket(); if (state.keyboxOpen) { var k = $('#apikey'); if (k) k.focus(); } });
    keyEl.addEventListener('input', refresh);
    provEl.addEventListener('change', function () { modEl.dataset.auto = '1'; refresh(); });
    modEl.addEventListener('input', function () { modEl.dataset.auto = '0'; });
    refresh();

    $('#runmodel').addEventListener('click', async function () {
      var key = keyEl.value.trim(), chosen = provEl.value, model = modEl.value.trim();
      if (!key) { setMsg('Paste a key first. Without one, the packet keeps its recorded example.', true); return; }
      var provider = chosen === 'auto' ? M.detectProvider(key) : chosen;
      if (provider === 'unknown' || provider === 'none') {
        setMsg('That does not look like a Google AI Studio key (AIza…) or an Anthropic key (sk-ant…). Pick the provider by hand if you know which it is.', true);
        return;
      }
      state.key = key; state.provider = provider; state.model = model;
      setMsg('Running ' + (provider === 'gemini' ? 'Gemini' : 'Claude') + ' on ' + p.id + '…');
      $('#runmodel').disabled = true;
      try {
        var first = await M.runLive({ packet: p, policy: D.POLICY, apiKey: key, provider: provider, model: model });
        var errs = V.validate(first.output, S);
        var output = first.output, retried = false, used = first.tool_calls_used, modelUsed = first.model;
        if (errs.length) {
          retried = true;
          setMsg('The answer did not match the schema. Retrying once with the error attached…');
          var second = await M.runLive({ packet: p, policy: D.POLICY, apiKey: key, provider: provider, model: model, schemaError: V.summarise(errs, 3) });
          output = second.output; used += second.tool_calls_used; modelUsed = second.model;
        }
        var g = G.gate(p, output, {
          policy: D.POLICY, packets: allPackets(),
          audit: { mode: 'live run', model: modelUsed || model, prompt_hash: M.promptHash(M.effectivePrompt()), tool_calls: used + (retried ? 1 : 0), gate: G.GATE_VERSION }
        });
        delete state.fallback[p.id];
        state.live[p.id] = g;
        state.results[p.id] = g;
        setMsg('Done. ' + (g.overridden ? 'The gate raised the model.' : g.model_raised ? 'The model raised the checks.' : 'Model and rules agree.') + ' This reading is live, not the recorded example.', false);
        renderPacket();
        toast('Live run recorded for ' + p.id + '.');
      } catch (e) {
        state.fallback[p.id] = e.message;
        delete state.live[p.id];
        evalPacket(p);
        setMsg('The call failed, so this packet falls back to the rules floor only. ' + e.message, true);
        renderPacket();
        toast('Model call failed. ' + p.id + ' is rules-only.');
      } finally {
        var b = $('#runmodel');
        if (b) b.disabled = false;
      }
    });
  }

  function wireDecisions(p) {
    $$('[data-decide]').forEach(function (b) {
      b.addEventListener('click', function () { recordDecision(p.id, b.getAttribute('data-decide')); });
    });
    var undo = $('[data-undo]');
    if (undo) undo.addEventListener('click', function () {
      delete state.decisions[p.id]; saveSession(); renderPacket(); toast('Decision cleared for ' + p.id + '.');
    });
    var nx = $('[data-next]');
    if (nx) nx.addEventListener('click', function () { var n = rows()[0]; if (n) openPacket(n.packet.id); else show('queue'); });
    var cm = $('#copymail');
    if (cm) cm.addEventListener('click', function () {
      var subj = ($('.mailsub') || {}).textContent || '';
      var body = ($('#mailbody') || {}).textContent || '';
      var text = subj.replace(/^Subject:\s*/, '') + '\n\n' + body;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('Email copied.'); }, function () { toast('Copy failed. Select the text and copy it.'); });
      } else { toast('Copy is blocked here. Select the text and copy it.'); }
    });
  }

  /* ---------------- decisions ---------------- */

  function renderDecisions() {
    var ids = Object.keys(state.decisions);
    var html = '<div class="qhead"><div><p class="kicker">Recorded decisions</p>';
    html += '<h1>' + (ids.length ? ids.length + (ids.length === 1 ? ' decision recorded.' : ' decisions recorded.') : 'Nothing recorded yet.') + '</h1>';
    html += '<p class="lede">Each decision carries the verdict the gate reached at the time, so an override is visible later. Decisions stay in this browser; nothing is sent anywhere.</p></div></div>';
    if (ids.length) {
      html += '<table class="reg dec"><thead><tr><th>Packet</th><th>Vendor</th><th>Recorded</th><th>Gate verdict then</th><th>When</th><th></th></tr></thead><tbody>';
      ids.sort(function (a, b) { return state.decisions[a].at < state.decisions[b].at ? 1 : -1; });
      ids.forEach(function (id) {
        var d = state.decisions[id], p = packet(id);
        html += '<tr><td class="id">' + esc(id) + '</td><td>' + esc(p ? p.vendor : '(not in this session)') + '</td>' +
          '<td><span class="vtab ' + cls(d.verdict) + '">' + short(d.verdict) + '</span>' + (d.overridden ? '<span class="flag">overridden</span>' : '') + '</td>' +
          '<td>' + esc(d.final ? word(d.final) : '—') + '</td><td>' + esc(fmtWhen(d.at)) + '</td>' +
          '<td><button class="ghost" data-reopen="' + esc(id) + '">Reopen</button></td></tr>';
      });
      html += '</tbody></table>';
      html += '<p class="sub" style="margin-top:16px"><button class="ghost" id="clearsession">Clear this session</button> clears recorded decisions and imported packets from this browser.</p>';
    }
    $('#view-decisions').innerHTML = html;
    $$('[data-reopen]').forEach(function (b) {
      b.addEventListener('click', function () { var id = b.getAttribute('data-reopen'); delete state.decisions[id]; saveSession(); openPacket(id); });
    });
    var cs = $('#clearsession');
    if (cs) cs.addEventListener('click', function () {
      state.decisions = {}; state.imported = []; state.selected = {}; state.live = {}; state.fallback = {};
      saveSession(); evaluateAll(); renderDecisions(); toast('Session cleared.');
    });
    $('#n-decisions').textContent = String(ids.length);
  }



  /* ---------------- checks ---------------- */

  function renderChecks() {
    var res = window.RecheckTests.run(D, T, C, G, M, S, V);
    drawChecks(res, null);
    var pending = window.RecheckTests.runAsync ? window.RecheckTests.runAsync(D, T, C, G, M, S, V) : null;
    if (pending && pending.then) {
      pending.then(function (extra) { drawChecks(res, extra); }, function () {});
    }
  }

  function drawChecks(res, extra) {
    var all = extra ? res.concat(extra) : res;
    var pass = all.filter(function (x) { return x.ok; }).length;
    var byCheck = {};
    all.forEach(function (r) { (byCheck[r.check] = byCheck[r.check] || []).push(r); });

    var html = '<div class="qhead"><div><p class="kicker">Verification</p><h1>' + pass + ' of ' + all.length + ' cases pass.</h1>';
    html += '<p class="lede">Every check in the registry, every gate rule, every schema rule, the provider loop and the importer has at least one case here that states the outcome it is written to give. A case that stops holding shows up by name.</p></div><button class="ghost" id="rerun">Run again</button></div>';

    html += '<h3>The registry</h3><table class="reg"><thead><tr><th>Check</th><th>Family</th><th>What it does</th><th>Cases</th></tr></thead><tbody>';
    C.CHECKS.forEach(function (c) {
      var cases = byCheck[c.id] || [];
      var bad = cases.filter(function (x) { return !x.ok; }).length;
      html += '<tr' + (bad ? ' class="bad"' : '') + '><td class="id">' + c.id + '</td><td>' + esc(c.family) + '</td><td>' + esc(c.name) + '</td><td>' + cases.length + (bad ? ' · ' + bad + ' failing' : '') + '</td></tr>';
    });
    ['gate', 'schema', 'provider', 'import', 'coverage'].forEach(function (k) {
      var cases = byCheck[k] || [];
      var bad = cases.filter(function (x) { return !x.ok; }).length;
      html += '<tr' + (bad ? ' class="bad"' : '') + '><td class="id">' + k.toUpperCase() + '</td><td>' + k + '</td><td>' + (k === 'gate' ? 'the gate, the floor and the ratchet' : k === 'schema' ? 'the model output schema' : k === 'provider' ? 'key detection, the Gemini loop, the budget and the failure path' : k === 'import' ? 'bulk import and the checks it runs' : 'every check is covered by a case') + '</td><td>' + cases.length + '</td></tr>';
    });
    html += '</tbody></table>';

    html += '<h3>Every case</h3><table class="reg"><thead><tr><th>Case</th><th>Check</th><th>Expected</th><th>Got</th></tr></thead><tbody>';
    all.forEach(function (r) {
      html += '<tr' + (r.ok ? '' : ' class="bad"') + '><td>' + esc(r.name) + '</td><td class="id">' + esc(r.check) + '</td><td>' + esc(r.expected) + '</td><td>' + (r.ok ? '<span class="casepass">' + esc(r.got) + '</span>' : '<span class="casefail">' + esc(r.got) + '</span>') + '</td></tr>';
    });
    html += '</tbody></table>';

    $('#view-checks').innerHTML = html;
    $('#n-checks').textContent = String(all.length);
    $('#footnote').textContent = all.length + ' verification cases run in the Checks tab.';
    $('#rerun').addEventListener('click', renderChecks);
  }

  /* ---------------- method ---------------- */

  function renderMethod() {
    var html = '<div class="qhead"><div><p class="kicker">How it works</p><h1>The model reads. The rules check.</h1>';
    html += '<p class="lede">The model reads the documents, chooses between conflicting spans and explains itself. The rules measure, verify and route. The model\'s output is a proposal that the gate can raise and never lower.</p></div></div>';

    html += '<div class="grid2"><div>';
    html += '<h3>What the model does on every packet</h3><ul class="plain">';
    html += '<li><b>Plan.</b> Read the packet inventory and field definitions, and decide which documents bear on which field.</li>';
    html += '<li><b>Locate.</b> Find candidate spans, including spans that disagree with the submission.</li>';
    html += '<li><b>Read.</b> Pick the span that answers the field as defined, by its basis, period and entity.</li>';
    html += '<li><b>Choose.</b> When spans conflict, name the operative one and give the basis from a closed list.</li>';
    html += '<li><b>Propose.</b> Give a verdict per field and per packet, with reason codes.</li>';
    html += '<li><b>Hand off.</b> For a human, write the one question the reviewer must answer, and the options.</li>';
    html += '</ul>';
    html += '<h3>What stays deterministic</h3><ul class="plain">';
    html += '<li>Text extraction and line numbering. A document, page and line are coordinates.</li>';
    html += '<li>Quote verification: a character-level match against stored text.</li>';
    html += '<li>Value parsing, including qualifiers such as each occurrence or aggregate.</li>';
    html += '<li>Comparison, tolerance and the policy table, with its reference returned.</li>';
    html += '<li>Certificate period against the renewal term.</li>';
    html += '<li>The floor verdict, the final verdict, the audit log and every side effect.</li>';
    html += '</ul>';
    html += '</div><div>';
    html += '<h3>Where the handoff is</h3><p class="lede">There are two seams and one function behind both. Inside the loop the rules are an oracle: the model calls tools and gets results it cannot argue with. After the loop the model returns JSON, and <b>gate(packet, output)</b> re-verifies every quote, re-parses every candidate including the rejected ones, re-runs the checks on the final claims, computes the floor and returns the higher of floor and proposal.</p>';
    html += '<h3>The floor</h3><table class="reg"><thead><tr><th>Floor</th><th>Condition</th></tr></thead><tbody>';
    html += '<tr><td class="id">clear</td><td>Every field has a verified quote, every applicable check passes, no conflicting candidates.</td></tr>';
    html += '<tr><td class="id">needs a document</td><td>A value is absent from every document, or the document is missing, expired or unreadable.</td></tr>';
    html += '<tr><td class="id">needs a human</td><td>Evidence contradicts the submission, a policy minimum fails, two spans with the right basis disagree, a cited quote does not verify, or the parser and the model disagree.</td></tr>';
    html += '</tbody></table>';
    html += '<h3>Three ways this goes wrong</h3><ul class="plain">';
    html += '<li><b>The model picks the line that agrees with the submission.</b> The claim must carry the field\'s basis, and the parser derives each quote\'s qualifiers from its words. On the walkthrough packet that single check is the difference between four passes and a wrong clear.</li>';
    html += '<li><b>The model cites evidence that is not in the document.</b> Quotable text exists only in read_lines output, and the gate re-verifies every quote. A quote that fails is dropped and the field goes to a human.</li>';
    html += '<li><b>A document gives the model orders.</b> Documents arrive as untrusted tool results, no tool has a side effect, and the gate runs its own instruction scan. A suspected injection forces needs a human.</li>';
    html += '</ul>';
    html += '<h3>What this does not protect against</h3><p class="lede">A defect no check covers and the model fails to notice, such as an exclusion in fine print. The ratchet stops the model lowering a verdict; it cannot make it raise one. The controls are a shadow run against the old pipeline, and a fixed sample of cleared packets reviewed by a person each month.</p>';
    html += '</div></div>';

    html += '<h3>The seven tools, all read-only</h3><table class="reg"><thead><tr><th>Tool</th><th>What it gives the model</th></tr></thead><tbody>';
    T.TOOL_DEFS.forEach(function (t) {
      html += '<tr><td class="id">' + t.name + '</td><td>' + esc(t.description.split('. ')[0]) + '.</td></tr>';
    });
    html += '</tbody></table>';

    html += '<h3>The system prompt</h3><pre>' + esc(M.SYSTEM_PROMPT) + '</pre>';
    html += '<h3>The output schema</h3><p class="sub" style="margin-bottom:8px">Draft 2020-12. The gate validates against it, retries once with the error, and on a second failure routes the packet to a human with GATE_SCHEMA_FAIL.</p>';
    html += '<pre>' + esc(JSON.stringify(S, null, 1)) + '</pre>';

    $('#view-method').innerHTML = html;
  }

  /* ---------------- shell ---------------- */

  function show(name) {
    state.view = name;
    ['queue', 'packet', 'checks', 'method', 'decisions'].forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.hidden = (v !== name);
    });
    $$('nav.nav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === name); });
    if (name === 'queue') renderQueue();
    if (name === 'packet') renderPacket();
    if (name === 'checks') renderChecks();
    if (name === 'method') renderMethod();
    if (name === 'decisions') renderDecisions();
    window.scrollTo(0, 0);
  }

  $$('nav.nav button').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-view');
      if (v === 'packet' && location.hash !== '#packet/' + state.current) history.replaceState(null, '', '#packet/' + state.current);
      else if (v !== 'packet' && location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
      show(v);
    });
  });

  function boot() {
    loadSession();
    evaluateAll();
    renderChecks();
    var h = (location.hash || '').replace(/^#/, '').split('/');
    if (h[0] === 'packet') {
      if (h[1] && D.PACKETS.some(function (p) { return p.id === h[1]; })) state.current = h[1];
      show('packet');
    } else if (h[0] && ['queue', 'checks', 'method', 'decisions'].indexOf(h[0]) >= 0) {
      show(h[0]);
    } else {
      show('queue');
    }
  }
  window.addEventListener('hashchange', boot);
  boot();
})();
