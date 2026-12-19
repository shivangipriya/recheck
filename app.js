/* Recheck - interface. */
(function () {
  var D = window.RECHECK_DATA, T = window.RecheckTools, C = window.RecheckChecks,
    G = window.RecheckGate, M = window.RecheckModel, S = window.RECHECK_SCHEMA, V = window.RecheckValidate;

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var state = {
    view: 'queue',
    filter: 'all',
    current: D.PACKETS[0].id,
    results: {},
    live: {},
    key: '',
    model: 'claude-sonnet-4-5',
    running: false
  };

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
  function packet(id) { return D.PACKETS.filter(function (p) { return p.id === id; })[0]; }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('on'); }, 3400);
  }

  /* ---------------- run the gate on every packet ---------------- */

  function evaluateAll() {
    D.PACKETS.forEach(function (p) {
      if (state.live[p.id]) { state.results[p.id] = state.live[p.id]; return; }
      var rec = p.model && M.RECORDED[p.id];
      if (rec) {
        var out = JSON.parse(JSON.stringify(rec.output));
        state.results[p.id] = G.gate(p, out, {
          policy: D.POLICY, packets: D.PACKETS,
          audit: { mode: 'recorded example', model: 'recorded', prompt_hash: M.promptHash(M.SYSTEM_PROMPT), tool_calls: rec.tool_calls_used, gate: G.GATE_VERSION }
        });
      } else {
        state.results[p.id] = G.baseline(p, D.POLICY, D.PACKETS);
      }
    });
  }

  /* ---------------- queue ---------------- */

  function rows() {
    var list = D.PACKETS.map(function (p) { return { packet: p, g: state.results[p.id] }; });
    var rank = { needs_human: 0, needs_document: 1, clear: 2 };
    list.sort(function (a, b) {
      var d = rank[a.g.final_verdict] - rank[b.g.final_verdict];
      return d !== 0 ? d : a.packet.due < b.packet.due ? -1 : 1;
    });
    if (state.filter === 'disagreements') list = list.filter(function (x) { return x.g.disagreement; });
    if (state.filter === 'clear') list = list.filter(function (x) { return x.g.final_verdict === 'clear'; });
    if (state.filter === 'document') list = list.filter(function (x) { return x.g.final_verdict === 'needs_document'; });
    if (state.filter === 'human') list = list.filter(function (x) { return x.g.final_verdict === 'needs_human'; });
    return list;
  }

  function renderQueue() {
    var all = D.PACKETS.map(function (p) { return state.results[p.id]; });
    var c = { clear: 0, document: 0, human: 0, dis: 0 };
    all.forEach(function (g) {
      if (g.final_verdict === 'clear') c.clear++;
      if (g.final_verdict === 'needs_document') c.document++;
      if (g.final_verdict === 'needs_human') c.human++;
      if (g.disagreement) c.dis++;
    });

    var html = '<div class="qhead"><div><p class="kicker">Q1 2027 renewals · review date 12 Jan 2027</p>';
    html += '<h1>Five packets, and where each one ends.</h1>';
    html += '<p class="lede">The model reads each packet and proposes a verdict. A gate then re-verifies every quote, re-parses every candidate and re-runs every check on the model\'s final claims. The verdict you see is the higher of the model\'s proposal and the rules floor.</p></div></div>';

    html += '<div class="counts">';
    html += '<div class="count clear"><b>' + c.clear + '</b><span>clear</span></div>';
    html += '<div class="count document"><b>' + c.document + '</b><span>needs a document</span></div>';
    html += '<div class="count human"><b>' + c.human + '</b><span>needs a human</span></div>';
    html += '<div class="count"><b>' + c.dis + '</b><span>disagreements</span></div>';
    html += '</div>';

    html += '<div class="filters">';
    [['all', 'All'], ['disagreements', 'Disagreements'], ['human', 'Needs a human'], ['document', 'Needs a document'], ['clear', 'Clear']].forEach(function (f) {
      html += '<button class="tab' + (state.filter === f[0] ? ' on' : '') + '" data-filter="' + f[0] + '">' + f[1] + '</button>';
    });
    html += '</div>';

    html += '<table class="queue"><thead><tr><th>Vendor</th><th>Renewal</th><th>Model proposed</th><th>Rules floor</th><th>Final</th><th>Why</th></tr></thead><tbody>';
    var list = rows();
    if (!list.length) html += '<tr><td colspan="6" style="padding:22px 0;color:#6b7480">Nothing in this filter.</td></tr>';
    list.forEach(function (x) {
      var p = x.packet, g = x.g;
      var why = g.status === 'rules_only'
        ? (g.fields.filter(function (f) { return f.finding !== 'supported'; }).map(function (f) { return f.label + ': ' + f.finding.replace(/_/g, ' '); })[0]
          || g.packet_checks.filter(function (c2) { return c2.status === 'fail'; }).map(function (c2) { return c2.name; })[0]
          || 'every value backed')
        : (g.reasons.filter(function (r) { return r.code !== 'GATE_OVERRIDE'; })[0] || {}).text || 'every value backed';
      html += '<tr class="row" data-open="' + p.id + '">' +
        '<td><span class="vendor">' + esc(p.vendor) + '</span><span class="sub">' + p.id + ' · Tier ' + p.tier + ' · ' + esc(p.service) + '</span></td>' +
        '<td class="sub term"><span>' + fmtDate(p.term.start) + '</span><span>to ' + fmtDate(p.term.end) + '</span></td>' +
        '<td>' + (g.status === 'rules_only' ? '<span class="vtab quiet">not run</span>' : '<span class="vtab ' + cls(g.model_verdict) + '">' + short(g.model_verdict) + '</span>') + '</td>' +
        '<td><span class="vtab ' + cls(g.floor) + '">' + short(g.floor) + '</span></td>' +
        '<td><span class="vtab ' + cls(g.final_verdict) + '">' + short(g.final_verdict) + '</span>' + (g.disagreement ? '<span class="flag">raised by model</span>' : '') + '</td>' +
        '<td class="sub why">' + esc(clip(why, 104)) + '</td></tr>';
    });
    html += '</tbody></table>';
    html += '<p class="sub" style="margin-top:14px">Rules floor means the verdict the deterministic checks reach on their own. On the two packets with no model run, the floor is the final verdict and the row says so.</p>';

    $('#view-queue').innerHTML = html;
    $$('[data-filter]').forEach(function (b) { b.addEventListener('click', function () { state.filter = b.getAttribute('data-filter'); renderQueue(); }); });
    $$('[data-open]').forEach(function (r) { r.addEventListener('click', function () { openPacket(r.getAttribute('data-open')); }); });
    $('#n-queue').textContent = String(D.PACKETS.length);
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
    var html = '';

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

    /* model bar */
    html += '<div class="modelbar">';
    if (g.status === 'rules_only') {
      html += '<span><b>No model run.</b> This packet shows the rules floor only: search, quote verification and every applicable check, with no reading to choose between conflicting spans.</span>';
    } else {
      html += '<span><b>' + (g.audit.mode || 'model run') + '</b> · ' + (g.audit.tool_calls || g.tool_calls_used || 0) + ' tool calls · prompt ' + esc(g.audit.prompt_hash || M.promptHash(M.SYSTEM_PROMPT)) + ' · ' + G.GATE_VERSION + '</span>';
      if (rec) html += '<span>Hand-written transcript, not a model run.</span>';
    }
    html += '<span class="sp"></span>';
    html += '<button class="ghost" id="keybtn">Run the model with a key</button>';
    html += '</div>';
    html += '<div id="keybox" hidden style="padding:14px 0;border-bottom:1px solid var(--gutter)">' +
      '<p class="sub" style="margin-bottom:8px">The key stays in this tab and is never stored. Without one, the packet keeps its example transcript.</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<input id="apikey" type="password" placeholder="Anthropic API key" style="flex:1;min-width:240px;padding:9px 11px;border:1px solid var(--gutter);border-radius:6px;font:400 13px var(--sans);background:#fff">' +
      '<input id="modelid" value="' + esc(state.model) + '" style="width:210px;padding:9px 11px;border:1px solid var(--gutter);border-radius:6px;font:400 13px var(--sans);background:#fff">' +
      '<button class="primary" id="runmodel">Run</button></div>' +
      '<p class="sub" id="runmsg" style="margin-top:8px"></p></div>';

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
    replay($('#view-packet'));
  }

  function wireModelBar(p) {
    var btn = $('#keybtn');
    if (!btn) return;
    btn.addEventListener('click', function () { var box = $('#keybox'); box.hidden = !box.hidden; });
    $('#runmodel').addEventListener('click', async function () {
      var key = $('#apikey').value.trim();
      var model = $('#modelid').value.trim();
      var msg = $('#runmsg');
      if (!key) { msg.textContent = 'Paste a key first. Without one, the packet keeps its example transcript.'; return; }
      state.key = key; state.model = model;
      msg.textContent = 'Running the model on this packet…';
      $('#runmodel').disabled = true;
      try {
        var first = await M.runLive({ packet: p, policy: D.POLICY, apiKey: key, model: model });
        var errs = V.validate(first.output, S);
        var output = first.output;
        var retried = false;
        if (errs.length) {
          retried = true;
          msg.textContent = 'Schema failed once. Retrying with the error…';
          var second = await M.runLive({ packet: p, policy: D.POLICY, apiKey: key, model: model, schemaError: V.summarise(errs, 3) });
          output = second.output;
        }
        var g = G.gate(p, output, {
          policy: D.POLICY, packets: D.PACKETS,
          audit: { mode: 'live run', model: first.model || model, prompt_hash: M.promptHash(M.SYSTEM_PROMPT), tool_calls: first.tool_calls_used + (retried ? 1 : 0), gate: G.GATE_VERSION }
        });
        state.live[p.id] = g;
        state.results[p.id] = g;
        msg.textContent = 'Done. ' + (g.overridden ? 'The gate raised the model.' : g.model_raised ? 'The model raised the checks.' : 'Model and rules agree.');
        renderPacket();
        toast('Live run recorded for ' + p.id + '.');
      } catch (e) {
        msg.textContent = 'The run failed: ' + e.message;
      } finally {
        $('#runmodel').disabled = false;
      }
    });
  }

  function replay(container) {
    if (!container) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var quotes = $$('.quote', container);
    var rows = $$('.rules tr.applicable', container);
    if (!quotes.length && !rows.length) return;
    quotes.forEach(function (q) { q.classList.remove('verified'); });
    rows.forEach(function (r) { r.classList.add('pending'); });
    quotes.forEach(function (q, i) { setTimeout(function () { q.classList.add('verified'); }, 220 + i * 260); });
    rows.forEach(function (r, i) { setTimeout(function () { r.classList.remove('pending'); }, 380 + i * 70); });
  }

  /* ---------------- checks ---------------- */

  function renderChecks() {
    var res = window.RecheckTests.run(D, T, C, G, M, S, V);
    var pass = res.filter(function (x) { return x.ok; }).length;
    var byCheck = {};
    res.forEach(function (r) { (byCheck[r.check] = byCheck[r.check] || []).push(r); });

    var html = '<div class="qhead"><div><p class="kicker">Verification</p><h1>' + pass + ' of ' + res.length + ' cases pass.</h1>';
    html += '<p class="lede">Every check in the registry, every gate rule and every schema rule has at least one case here that states the outcome it is written to give. A case that stops holding shows up by name.</p></div><button class="ghost" id="rerun">Run again</button></div>';

    html += '<h3>The registry</h3><table class="reg"><thead><tr><th>Check</th><th>Family</th><th>What it does</th><th>Cases</th></tr></thead><tbody>';
    C.CHECKS.forEach(function (c) {
      var cases = byCheck[c.id] || [];
      var bad = cases.filter(function (x) { return !x.ok; }).length;
      html += '<tr' + (bad ? ' class="bad"' : '') + '><td class="id">' + c.id + '</td><td>' + esc(c.family) + '</td><td>' + esc(c.name) + '</td><td>' + cases.length + (bad ? ' · ' + bad + ' failing' : '') + '</td></tr>';
    });
    ['gate', 'schema', 'coverage'].forEach(function (k) {
      var cases = byCheck[k] || [];
      var bad = cases.filter(function (x) { return !x.ok; }).length;
      html += '<tr' + (bad ? ' class="bad"' : '') + '><td class="id">' + k.toUpperCase() + '</td><td>' + k + '</td><td>' + (k === 'gate' ? 'the gate, the floor and the ratchet' : k === 'schema' ? 'the model output schema' : 'every check is covered by a case') + '</td><td>' + cases.length + '</td></tr>';
    });
    html += '</tbody></table>';

    html += '<h3>Every case</h3><table class="reg"><thead><tr><th>Case</th><th>Check</th><th>Expected</th><th>Got</th></tr></thead><tbody>';
    res.forEach(function (r) {
      html += '<tr' + (r.ok ? '' : ' class="bad"') + '><td>' + esc(r.name) + '</td><td class="id">' + esc(r.check) + '</td><td>' + esc(r.expected) + '</td><td>' + (r.ok ? '<span class="casepass">' + esc(r.got) + '</span>' : '<span class="casefail">' + esc(r.got) + '</span>') + '</td></tr>';
    });
    html += '</tbody></table>';

    $('#view-checks').innerHTML = html;
    $('#n-checks').textContent = String(res.length);
    $('#footnote').textContent = res.length + ' verification cases run in the Checks tab.';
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
    ['queue', 'packet', 'checks', 'method'].forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.hidden = (v !== name);
    });
    $$('nav.nav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === name); });
    if (name === 'queue') renderQueue();
    if (name === 'packet') renderPacket();
    if (name === 'checks') renderChecks();
    if (name === 'method') renderMethod();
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
    evaluateAll();
    var h = (location.hash || '').replace(/^#/, '').split('/');
    if (h[0] === 'packet') {
      if (h[1] && D.PACKETS.some(function (p) { return p.id === h[1]; })) state.current = h[1];
      show('packet');
    } else if (h[0] && ['queue', 'checks', 'method'].indexOf(h[0]) >= 0) {
      show(h[0]);
    } else {
      show('queue');
    }
  }
  window.addEventListener('hashchange', boot);
  boot();
})();
