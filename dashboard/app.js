// Token Launch Radar — the page's behaviour. Everything renders from window.RADAR, the dataset
// main.ts wrote beside this page: no fetch, no network, no framework. Three views (board, live
// tokens, the model) plus a per-protocol detail the board's rows open.

(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) return;

  // ------------------------------------------------------------ small helpers

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function commas(n) {
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function usd(n) { return '$' + commas(n); }
  function compact(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return usd(n);
  }
  function pct(v) {
    if (v === null || v === undefined) return '<span class="flat">—</span>';
    var cls = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }
  function ageText(days) {
    if (days === null || days === undefined) return 'unreported';
    if (days < 365) return days + ' d';
    return (days / 365.25).toFixed(1) + ' yrs';
  }
  function el(id) { return document.getElementById(id); }

  // ------------------------------------------------------------ header stats

  var watchCovered = R.rows.filter(function (r) { return r.on_watchlist; }).length;
  el('stats').innerHTML =
    '<div><dt>Protocols ranked</dt><dd>' + R.board_size + '</dd></div>' +
    '<div><dt>Watchlist covered</dt><dd>' + watchCovered + ' / ' + R.watchlist_size + '</dd></div>' +
    '<div><dt>Live tokens set aside</dt><dd>' + R.live_size + '</dd></div>' +
    '<div><dt>Snapshot</dt><dd>' + esc(R.as_of) + '</dd></div>';
  el('source-line').textContent = 'Data: ' + R.source + '. Every figure on this page is derived from that one snapshot by the model stated under “The model”.';

  // ------------------------------------------------------------ the board

  var sortKey = 'rank';
  var sortDir = 1;
  var detailSlug = null;

  var categories = [];
  var chainsSeen = {};
  R.rows.forEach(function (r) {
    if (r.category && categories.indexOf(r.category) === -1) categories.push(r.category);
    r.chains.forEach(function (c) { chainsSeen[c] = true; });
  });
  categories.sort();
  var chainNames = Object.keys(chainsSeen).sort();
  el('f-category').innerHTML += categories.map(function (c) {
    return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
  }).join('');
  el('f-chain').innerHTML += chainNames.map(function (c) {
    return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
  }).join('');

  function filtered() {
    var q = el('f-search').value.trim().toLowerCase();
    var cat = el('f-category').value;
    var chain = el('f-chain').value;
    var minTvl = Number(el('f-tvl').value);
    var watchOnly = el('f-watch').checked;
    var out = R.rows.filter(function (r) {
      if (watchOnly && !r.on_watchlist) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) === -1) return false;
      if (r.tvl_usd < minTvl) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.indexOf(q) === -1) return false;
      return true;
    });
    out.sort(function (a, b) {
      var av = a[sortKey], bv = b[sortKey];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') return sortDir * (av < bv ? -1 : av > bv ? 1 : 0);
      return sortDir * (av - bv);
    });
    return out;
  }

  function renderBoard() {
    var rows = filtered();
    el('row-count').textContent = rows.length + ' of ' + R.board_size + ' protocols';
    el('board-body').innerHTML = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span>' +
        (r.on_watchlist ? '<span class="badge">WATCHLIST</span>' : '') +
        '<br><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td class="wrap">' + esc(r.category || '—') + '</td>' +
        '<td class="chains">' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="num">' + compact(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + ageText(r.age_days) + '</td>' +
        '<td class="num implied">' + compact(r.implied_value_usd) + '</td>' +
        '</tr>';
    }).join('');
    var heads = document.querySelectorAll('#board th[data-key]');
    heads.forEach(function (th) {
      var k = th.getAttribute('data-key');
      var label = th.textContent.replace(/ [▲▼]$/, '');
      th.innerHTML = esc(label) + (k === sortKey ? ' <span class="arrow">' + (sortDir === 1 ? '▲' : '▼') + '</span>' : '');
    });
  }

  document.querySelectorAll('#board th[data-key]').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-key');
      if (k === sortKey) sortDir = -sortDir;
      else { sortKey = k; sortDir = k === 'name' || k === 'category' ? 1 : -1; if (k === 'rank') sortDir = 1; }
      renderBoard();
    });
  });
  ['f-search', 'f-category', 'f-chain', 'f-tvl', 'f-watch'].forEach(function (id) {
    el(id).addEventListener('input', renderBoard);
    el(id).addEventListener('change', renderBoard);
  });
  // The filters live in a form for their labels; Enter in the search box must filter, not reload.
  el('filters').addEventListener('submit', function (ev) { ev.preventDefault(); });
  el('board-body').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-slug]');
    if (tr) showDetail(tr.getAttribute('data-slug'));
  });

  // ------------------------------------------------------------ the detail view

  function showDetail(slug) {
    var r = null;
    R.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return;
    detailSlug = slug;
    var m = r.model;
    var peers = R.rows
      .filter(function (x) { return x.category === r.category && x.slug !== r.slug; })
      .slice(0, 5);
    var cal = null;
    R.calibration.table.forEach(function (c) { if (c.category === (r.category || '')) cal = c; });
    var calNote = cal
      ? 'the ' + esc(r.category || 'uncategorised') + ' multiple comes from ' + cal.samples + ' live-token protocol' + (cal.samples === 1 ? '' : 's') + ' in the snapshot (median mcap/TVL ' + cal.median_ratio.toFixed(3) + ', shrunk toward the global median)'
      : 'no live-token protocol in the snapshot shares this category, so the global multiple from ' + R.calibration.global_samples + ' live protocols applies';
    // A reference price for the same row at the global multiple, so the category's own evidence
    // shows as a band rather than a point: identical arithmetic, only the multiple swapped.
    var globalRef = null;
    if (Math.abs(m.category_multiple - R.calibration.global_multiple) / R.calibration.global_multiple > 0.005) {
      globalRef = Math.max(1, Math.round(m.base_usd * (R.calibration.global_multiple / m.category_multiple) * m.growth_multiplier * m.maturity_multiplier * m.reach_multiplier));
    }
    var refNote = globalRef === null
      ? ''
      : ' Reference point: at the global multiple (' + R.calibration.global_multiple.toFixed(3) + ') instead of this category\'s, the same row reads ' + usd(globalRef) + ' — the category\'s own live evidence accounts for the difference.';
    // The comparables: the actual live-token protocols behind this category's multiple, named
    // with their own figures, so the calibration can be inspected rather than taken on faith.
    var samples = (R.calibration.samples && R.calibration.samples[r.category || '']) || [];
    var shown = Math.min(8, samples.length);
    var compBlock = '';
    if (cal && samples.length) {
      compBlock =
        '<h3>The live evidence behind the ' + esc(r.category || 'uncategorised') + ' multiple</h3>' +
        '<div class="tablewrap"><table class="peers"><thead><tr><th>Live protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap / TVL</th></tr></thead><tbody>' +
        samples.slice(0, shown).map(function (s) {
          return '<tr><td><span class="name">' + esc(s.name) + '</span> <span class="slug">' + esc(s.slug) + '</span></td>' +
            '<td class="num">' + compact(s.tvl_usd) + '</td><td class="num">' + compact(s.mcap_usd) + '</td><td class="num">' + s.ratio.toFixed(2) + 'x</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="hint">Ratios are the raw market prints; the model winsorises them to [' + R.constants.ratio_winsor_low + ', ' + R.constants.ratio_winsor_high + '] and shrinks the median toward the global multiple before pricing with it.' +
        (cal.samples > shown ? ' Showing the ' + shown + ' largest of the ' + cal.samples + ' samples by TVL.' : '') + '</p>';
    }
    el('detail').innerHTML =
      '<div class="detail-head"><h2>' + esc(r.name) + '</h2>' +
      '<span class="cat">' + esc(r.category || 'Uncategorised') + '</span>' +
      (r.on_watchlist ? '<span class="badge">WATCHLIST</span>' : '<span class="slug">early radar — ' + (r.tvl_usd >= R.floor_usd ? 'above the ' + compact(R.floor_usd) + ' floor, not on the house watchlist' : 'below the watchlist floor') + '</span>') +
      '<span class="slug">' + esc(r.slug) + ' · listed by DefiLlama ' + esc(r.listed_at || 'on an unreported date') + '</span></div>' +
      '<div class="kpis">' +
      '<div class="kpi"><div class="k">Implied value</div><div class="v big">' + usd(r.implied_value_usd) + '</div></div>' +
      '<div class="kpi"><div class="k">Board rank</div><div class="v">#' + r.rank + ' of ' + R.board_size + '</div></div>' +
      '<div class="kpi"><div class="k">TVL</div><div class="v">' + usd(r.tvl_usd) + '</div></div>' +
      '<div class="kpi"><div class="k">7-day change</div><div class="v">' + pct(r.change_7d) + '</div></div>' +
      '<div class="kpi"><div class="k">Age with no token recorded</div><div class="v">' + ageText(r.age_days) + '</div></div>' +
      '<div class="kpi"><div class="k">Chains</div><div class="v">' + r.chains.length + '</div></div>' +
      '</div>' +
      '<h3>How the implied value is derived</h3>' +
      '<div class="derive">' +
      '<div class="row"><span>TVL x category multiple (' + m.category_multiple.toFixed(3) + ')</span><span>' + usd(m.base_usd) + '</span></div>' +
      '<div class="row"><span>x growth, 7-day change under a signed square root</span><span>x ' + m.growth_multiplier.toFixed(3) + '</span></div>' +
      '<div class="row"><span>x maturity, the Lindy curve on ' + ageText(r.age_days) + ' with no token</span><span>x ' + m.maturity_multiplier.toFixed(3) + '</span></div>' +
      '<div class="row"><span>x reach, ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ' live</span><span>x ' + m.reach_multiplier.toFixed(3) + '</span></div>' +
      '<div class="row total"><span>Implied value</span><span>' + usd(r.implied_value_usd) + '</span></div>' +
      '</div>' +
      '<p class="hint">Calibration: ' + calNote + '. Chains: ' + esc(r.chains.join(', ') || 'none recorded') + '.' + refNote + '</p>' +
      compBlock +
      '<h3>The farm plan</h3>' +
      '<ol class="plan">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      (peers.length
        ? '<h3>The top of the board in ' + esc(r.category || 'this category') + '</h3><div class="tablewrap"><table class="boardpeers"><tbody>' +
          peers.map(function (p) {
            return '<tr data-slug="' + esc(p.slug) + '"><td class="num">' + p.rank + '</td><td><span class="name">' + esc(p.name) + '</span></td>' +
              '<td class="num">' + compact(p.tvl_usd) + '</td><td class="num implied">' + compact(p.implied_value_usd) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '');
    switchView('detail');
    var peerTable = el('detail').querySelector('table.boardpeers');
    if (peerTable) peerTable.addEventListener('click', function (ev) {
      var tr = ev.target.closest('tr[data-slug]');
      if (tr) showDetail(tr.getAttribute('data-slug'));
    });
    window.scrollTo(0, 0);
  }
  el('back').addEventListener('click', function () { switchView('board'); });

  // ------------------------------------------------------------ the live view

  var liveKey = 'mcap_usd';
  var liveDir = -1;

  function renderLive() {
    var rows = R.live.slice();
    rows.sort(function (a, b) {
      var av = a[liveKey], bv = b[liveKey];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') return liveDir * (av < bv ? -1 : av > bv ? 1 : 0);
      return liveDir * (av - bv);
    });
    el('live-body').innerHTML = rows.map(function (p) {
      return '<tr><td><span class="name">' + esc(p.name) + '</span><br><span class="slug">' + esc(p.slug) + '</span></td>' +
        '<td>' + esc(p.category || '—') + '</td>' +
        '<td class="num">' + compact(p.mcap_usd) + '</td>' +
        '<td class="num">' + compact(p.tvl_usd) + '</td>' +
        '<td class="num">' + p.mcap_tvl.toFixed(2) + 'x</td>' +
        '<td class="num">' + pct(p.change_7d) + '</td></tr>';
    }).join('');
    document.querySelectorAll('#live-table th[data-key]').forEach(function (th) {
      var k = th.getAttribute('data-key');
      var label = th.textContent.replace(/ [▲▼]$/, '');
      th.innerHTML = esc(label) + (k === liveKey ? ' <span class="arrow">' + (liveDir === 1 ? '▲' : '▼') + '</span>' : '');
    });
  }
  document.querySelectorAll('#live-table th[data-key]').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-key');
      if (k === liveKey) liveDir = -liveDir;
      else { liveKey = k; liveDir = k === 'name' || k === 'category' ? 1 : -1; }
      renderLive();
    });
  });
  renderLive();

  // ------------------------------------------------------------ the model view

  var C = R.constants;
  el('model-body').innerHTML =
    '<div class="model-text">' +
    '<h3>What the board claims</h3>' +
    '<p>Each row prices a protocol that <strong>records no token</strong> as if its token were valued the way the market already values comparable protocols whose tokens trade. It is a conditional price tag, not a forecast: the radar does not say a token will be issued, only what the protocol\'s own figures would make one worth.</p>' +
    '<h3>The formula</h3>' +
    '<div class="formula">implied = TVL x category multiple x growth x maturity x reach\n' +
    '  category multiple = median mcap/TVL of the category\'s live-token protocols (each ratio\n' +
    '                      winsorised to [' + C.ratio_winsor_low + ', ' + C.ratio_winsor_high + ']), shrunk toward the global median\n' +
    '                      (' + R.calibration.global_multiple.toFixed(3) + ' from ' + R.calibration.global_samples + ' protocols) by sample size (k = ' + C.shrink_k + ')\n' +
    '                      in log space, then clamped to [' + C.multiple_floor + ', ' + C.multiple_cap + ']\n' +
    '  growth   = 1 + ' + C.growth_k + ' x sign(change_7d) x sqrt(|change_7d|), change clamped to [' + C.growth_clamp_low + ', +' + C.growth_clamp_high + ']\n' +
    '  maturity = ' + C.maturity_floor + ' + ' + C.maturity_range + ' x (1 - exp(-age_days / ' + C.maturity_tau_days + ')), unreported age scored at ' + C.unknown_age_days + ' days\n' +
    '  reach    = 1 + ' + C.reach_k + ' x ln(chains live)</div>' +
    '<p><strong>Why these shapes.</strong> The multiples are the market\'s, read out of the snapshot itself — nothing is priced from a list of names, and the same function scores every row. The signed square root lets a strong week matter without letting a four-thousand per cent print on a small protocol buy the board. The maturity curve is Lindy: a protocol that has run for years at size with no token recorded looks more like the ones that eventually launched, and the curve saturates so age alone never tops the board. Reach is a small premium for a wider launch surface.</p>' +
    '<p><strong>What is left out, on purpose.</strong> Protocols whose token already trades are never ranked — they sit in the Live view as the calibration\'s source. Neither is a wrapped, staked or bridged product of a token that already trades: WBTC is Bitcoin on Ethereum, not a launch of its own, so the Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX categories, products whose name opens with an exchange name, names carrying a whole word wrapped, staked or staking, and versioned pools of another protocol are all set aside — the same distinctions the watchlist itself draws, applied to the whole board. A protocol below the $50M watchlist floor is ranked on exactly the same terms as one above it: the floor is where the house started reading, not where the radar stops.</p>' +
    '<h3>The calibration, in full</h3>' +
    '<div class="tablewrap"><table><thead><tr><th>Category</th><th class="num">Live samples</th><th class="num">Median mcap/TVL</th><th class="num">Multiple used</th></tr></thead><tbody>' +
    R.calibration.table.map(function (c) {
      return '<tr><td>' + esc(c.category || 'Uncategorised') + '</td><td class="num">' + c.samples + '</td>' +
        '<td class="num">' + c.median_ratio.toFixed(3) + 'x</td><td class="num">' + c.multiple.toFixed(3) + 'x</td></tr>';
    }).join('') +
    '</tbody></table></div>' +
    '<p>Model version ' + esc(R.model_version) + '. The program recomputes this table from whatever snapshot it is handed; hand it a different snapshot and the multiples move with the market it shows.</p>' +
    '<h3>Limits, stated plainly</h3>' +
    '<p>TVL is a stock, not a flow: the snapshot carries no revenue, fees or user counts, so the model cannot tell a protocol earning real fees from one renting mercenary liquidity — the category multiple absorbs some of that, none of it entirely. The growth factor reads a single 7-day window, so a protocol mid-pump or mid-crash on the snapshot date is priced partly on that accident. The live multiples embed that date\'s market sentiment, froth included; winsorisation and shrinkage bound the weather, they do not remove it. Categories are DefiLlama\'s coarse taxonomy and a few rest on very few live samples — the counts are printed above and in every detail view, but a multiple from one sample is still a multiple from one sample. Age is the DefiLlama listing date, not the true launch. And an implied value is not a launch probability: a high row says what a token would be worth if priced like its live peers, never that one is planned or imminent.</p>' +
    '<h3>Robustness, measured</h3>' +
    '<p>The constants above were swept, not just asserted: 85 boards in all were recomputed on this snapshot across a plausible box around them (shrinkage k from 6 to 24, the winsor band from [0.002, 10] to [0.01, 40], the multiple cap from 2.0 to 3.0, plus growth and maturity variants). The board\'s overall order barely moves — the rank correlation with this board stays between 0.987 and 1.000 across the box, the average watchlist row moves about 2 ranks in a typical variant, and under the growth and maturity variants the top row never changes and at least nine of the top ten survive. The one large mover anywhere in the box is reti-pooling (rank 76 here), which falls to 108 only at the least-shrunk corner — shrinkage k = 6 with the winsor floor at 0.002 — a thin-evidence row in a dense part of the board. It is disclosed rather than tuned away. The shrinkage itself was doubled in radar-3 (k = 6 to 12) after review showed a single live sample could still pull its category\'s multiple 43% above the global median; at k = 12 that premium is 21%, and the worst watchlist swing across the box halved against the previous sweep, from 60 ranks to 32.</p>' +
    '</div>';

  // ------------------------------------------------------------ view switching

  function switchView(name) {
    ['board', 'detail', 'live', 'model'].forEach(function (v) {
      el('view-' + v).hidden = v !== name;
    });
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-view') === name || (name === 'detail' && b.getAttribute('data-view') === 'board'));
    });
  }
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { switchView(b.getAttribute('data-view')); });
  });

  renderBoard();
})();
