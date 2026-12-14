(function () {
  'use strict';
  const E = window.DD;
  const { sci, sup, pct, label } = E;
  // Readable numbers: exact with commas up to 21 digits, scientific beyond that.
  const fmt = n => (n.toString().length > 21 ? sci(n) : E.fmt(n));
  const $ = s => document.querySelector(s);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Calm motion: the story still plays, but reels change slowly instead of flickering.
  const SPIN = reduceMotion ? 20 : 3;

  // ================= 7-segment display =================
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
  const disp = $('#display');
  let digs = [];

  function buildDisplay(W) {
    disp.innerHTML = ''; digs = [];
    const rows = Math.ceil(W / 20);
    const perRow = W <= 20 ? W : Math.ceil(W / rows);
    const seps = W <= 12 ? Math.floor((W - 1) / 3) : 0;
    const avail = (disp.clientWidth || 600) - 8;
    const w = Math.max(7, Math.min(54, Math.floor(avail / (perRow * 1.2 + seps * 0.2))));
    disp.style.setProperty('--w', w + 'px');
    for (let i = 0; i < W; i++) {
      if (i > 0 && W > 20 && i % perRow === 0) disp.appendChild(Object.assign(document.createElement('div'), { className: 'br' }));
      if (W <= 12 && i > 0 && (W - i) % 3 === 0) disp.appendChild(Object.assign(document.createElement('span'), { className: 'sep' }));
      const el = document.createElement('div'); el.className = 'dig';
      const segs = [];
      for (const s of 'abcdefg') { const e = document.createElement('i'); e.className = 'seg s' + s; el.appendChild(e); segs.push(e); }
      disp.appendChild(el);
      digs.push({ el, segs, ch: null, cls: null });
    }
  }
  function setDigit(i, ch, cls = '') {
    const d = digs[i]; if (!d) return;
    if (d.ch !== ch) {
      const on = SEG[ch] || '';
      d.segs.forEach((s, j) => s.classList.toggle('on', on.includes('abcdefg'[j])));
      d.ch = ch;
    }
    if (d.cls !== cls) { d.el.className = 'dig ' + cls; d.cls = cls; }
  }
  function show(str, clsFn) { for (let i = 0; i < digs.length; i++) setDigit(i, str[i] ?? ' ', clsFn ? clsFn(i) : ''); }
  const rd = (not) => { let c; do c = (Math.random() * 10) | 0; while (c === not); return String(c); };

  // ================= sound =================
  let AC = null, soundOn = false, lastBlip = 0;
  function blip(freq = 900, dur = 0.03, type = 'square', vol = 0.035) {
    if (!soundOn || fast) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* audio is optional */ }
  }
  const tick = (f) => { const now = performance.now(); if (now - lastBlip > 55) { lastBlip = now; blip(f, 0.018, 'square', 0.02); } };
  const chunk = () => { blip(180, 0.09, 'triangle', 0.12); blip(90, 0.12, 'sine', 0.1); };
  $('#sound').onclick = e => {
    soundOn = !soundOn;
    e.currentTarget.textContent = soundOn ? '♪ SOUND ON' : '♪ SOUND OFF';
    e.currentTarget.setAttribute('aria-pressed', soundOn);
    if (soundOn) blip(1200, 0.05);
  };

  // ================= timing =================
  let token = 0, fast = false;
  class Cancel {}
  const chk = my => { if (my !== token) throw new Cancel(); };
  function wait(ms, my) {
    return new Promise(res => {
      const t0 = performance.now();
      (function f() { if (my !== token || fast || performance.now() - t0 >= ms) return res(); requestAnimationFrame(f); })();
    }).then(() => chk(my));
  }
  function anim(ms, my, fn) {
    return new Promise(res => {
      const t0 = performance.now();
      (function f() {
        if (my !== token) return res();
        const t = fast ? 1 : Math.min(1, (performance.now() - t0) / ms);
        fn(t);
        if (t < 1) requestAnimationFrame(f); else res();
      })();
    }).then(() => chk(my));
  }
  // ---------- the speech bubble ----------
  // caption(): the machine is talking while something happens (no button).
  // step():    the machine explains one idea and waits for Next. The display keeps moving meanwhile.
  let capTimer = null, capFull = null, advance = null;
  const bubble = $('#bubble'), nextBtn = $('#next');
  function caption(html, onDone) {
    const el = $('#caption');
    clearInterval(capTimer); capTimer = null;
    nextBtn.hidden = true;
    bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
    const done = () => { clearInterval(capTimer); capTimer = null; capFull = null; el.innerHTML = html; if (onDone) onDone(); };
    if (fast || reduceMotion) return done();
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const text = tmp.textContent; let n = 0;
    capFull = done;
    capTimer = setInterval(() => {
      n += 2;
      if (n >= text.length) done();
      else el.textContent = text.slice(0, n) + '▌';
    }, 18);
  }
  function step(html, my, ambient) {
    return new Promise(res => {
      if (fast) { caption(html); return res(); }
      advance = res;
      caption(html, () => { if (advance === res) { nextBtn.hidden = false; } });
      const t0 = performance.now();
      (function f() {
        if (my !== token || fast || advance !== res) { if (advance === res) advance = null; return res(); }
        if (ambient) ambient(performance.now() - t0);
        requestAnimationFrame(f);
      })();
    }).then(() => { nextBtn.hidden = true; chk(my); });
  }
  function doNext() {
    if (capFull) return capFull();          // first tap finishes the sentence
    if (!advance) return;
    const a = advance; advance = null; blip(1300, 0.03); a();
  }
  nextBtn.onclick = e => { e.stopPropagation(); doNext(); };
  bubble.onclick = () => { if (advance) doNext(); };
  addEventListener('keydown', e => {
    if (!advance || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); doNext(); }
  });
  const tally = html => { $('#tally').innerHTML = html || '&nbsp;'; };

  // Reels for the display: every slot spins, except the ones pinned.
  // pin = start slot of the pattern (or null), upto = only slots < upto are lit, pick = how a free slot chooses its digit.
  function reels(A, { pin = null, upto = null, pick = null } = {}) {
    const { W, q } = A, k = E.qLen(q);
    let frame = 0, spins = [];
    return ms => {
      if (frame++ % SPIN === 0 || !spins.length) {
        spins = [];
        for (let j = 0; j < W; j++) spins.push(pick ? pick(j, spins) : rd());
      }
      const pd = String(Math.floor(ms / 140) % 10);
      const pinned = i => pin !== null && i >= pin && i < pin + k;
      show(spins.map((c, i) => (pinned(i) ? (q.type === 'dbl' ? pd : q.p[i - pin]) : upto !== null && i >= upto ? ' ' : c)).join(''),
        i => (pinned(i) ? 'hot' : upto !== null && i >= upto ? 'ghost' : 'spin'));
    };
  }

  // ================= the question (inputs) =================
  // The state behind the sentence. The glowing words in the question edit it.
  const S = { N: 10n ** 7n, q: { type: 'pat', p: '22' }, m: 'occ' };
  let editing = null;
  const GOOGOL = E.pow10(100);

  function readQuery() {
    const N = S.N;
    if (N === null) return { err: 'Tap the range and type a whole number, like 10,000,000 or 1e7.' };
    if (N < 10n) return { err: 'Pick a range of at least 10.' };
    if (N > GOOGOL) return { err: 'Let’s stop at a googol (1e100). Even that has 100 digits!' };
    if (S.q.type === 'pat' && !S.q.p) return { err: 'Tap the digits and type something to look for, like 22.' };
    return { N, q: S.q, m: S.m };
  }

  function wordsFor(N) {
    const s = N.toString();
    if (N === GOOGOL) return 'a googol';
    const names = { 3: 'a thousand', 6: 'a million', 9: 'a billion', 12: 'a trillion', 15: 'a quadrillion' };
    if (/^10+$/.test(s)) return names[s.length - 1] || ('10' + sup(s.length - 1));
    return null;
  }
  const nLabel = N => (N === null ? '?' : N === GOOGOL ? 'a googol' : fmt(N));
  const zeroStr = W => fmt(E.pow10(W)).slice(1).replace(/^,/, '');
  function rangeText(N) {
    const M = N - 1n, W = M.toString().length;
    if (W > 16) return `Every number written with ${W} digits.`;
    return `That’s ${zeroStr(W)} to ${fmt(M)}, written odometer-style.`;
  }

  function renderQuestion() {
    const pTxt = S.q.type === 'dbl' ? 'a double' : (S.q.p || '?');
    const tp = `<button class="tok tok-p${editing === 'p' ? ' open' : ''}" data-edit="p" aria-label="Change what to look for: ${pTxt}">${pTxt}</button>`;
    const tn = `<button class="tok tok-n${editing === 'n' ? ' open' : ''}" data-edit="n" aria-label="Change the range: below ${nLabel(S.N)}">${nLabel(S.N)}</button>`;
    $('#question').innerHTML = S.m === 'occ'
      ? `How many times does ${tp} appear in all the numbers below ${tn}?`
      : `How many of the numbers below ${tn} contain ${tp}?`;
    document.querySelectorAll('#question .tok').forEach(b => { b.onclick = () => openEditor(b.dataset.edit); });
    renderModeEx();
  }
  // A number that holds the pattern several times, to show how each mode counts it.
  // A number that holds the pattern at least twice, using exactly the digits the range has.
  // Returns null if no number that short can hold it twice.
  function exampleFor(q, W) {
    W = Math.min(W, 10);
    const count = s => (q.type === 'dbl'
      ? [...s].filter((c, i) => c === s[i + 1]).length
      : (() => { let c = 0; for (let i = s.indexOf(q.p); i !== -1; i = s.indexOf(q.p, i + 1)) c++; return c; })());
    const cands = [];
    if (q.type === 'dbl') {
      cands.push('1122334567890'.slice(0, W));
      if (W >= 3) cands.push('2345678'.slice(0, W - 3) + '111');
    } else {
      const p = q.p, bad = new Set([p[0], p[p.length - 1]]);
      const f = '0123456789'.split('').find(c => !bad.has(c));
      let r = p;
      while (r.length + 1 + p.length <= W) r += f + p;
      if (r.length <= W) cands.push(r + f.repeat(W - r.length));
      const m = E.exampleDouble(p, W);
      if (m) cands.push(m);
    }
    let best = null;
    for (const c of cands) { const n = count(c); if (c.length === W && n >= 2 && (!best || n > best.n)) best = { raw: c, n }; }
    if (!best) return null;
    best.s = best.raw.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return best;
  }
  function renderModeEx() {
    const ex = S.N && S.N >= 10n ? exampleFor(S.q, (S.N - 1n).toString().length) : null;
    const what = S.q.type === 'dbl' ? 'a double' : '“' + (S.q.p || '?') + '”';
    $('#modeEx').innerHTML = !ex ? (S.m === 'occ' ? `This question counts every time ${what} shows up.` : `This question counts each number once, if ${what} is in it anywhere.`)
      : S.m === 'occ'
        ? `This question counts every sighting: <b>${ex.s}</b> has ${what} ${ex.n} times, so it counts <b class="hot">${ex.n}</b>.`
        : `This question counts numbers, not sightings: <b>${ex.s}</b> counts <b class="hot">1</b>, however many times ${what} is in it.`;
  }
  function syncModes() {
    document.querySelectorAll('.modes button').forEach(b => {
      const on = b.dataset.m === S.m;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on);
    });
  }
  document.querySelectorAll('.modes button').forEach(b => {
    b.onclick = () => { S.m = b.dataset.m; syncModes(); renderQuestion(); idle(); };
  });

  const P_CHIPS = ['7', '22', '007', '123', '2026'];
  const N_CHIPS = [['100', '100'], ['10,000', '10000'], ['a million', '1e6'], ['10 million', '1e7'], ['a billion', '1e9'], ['a googol', 'googol']];
  function openEditor(k) {
    const ed = $('#editor');
    if (editing === k) return closeEditor();
    editing = k; ed.hidden = false;
    $('#err').textContent = '';
    let inp;
    if (k === 'p') {
      ed.innerHTML = `<label class="ed-title" for="pat">Look for these digits</label>
        <div class="ed-row"><input id="pat" class="big-input hot-input" inputmode="numeric" maxlength="12" autocomplete="off" spellcheck="false" placeholder="e.g. 22" value="${S.q.type === 'pat' ? S.q.p : ''}"><button class="done">Done</button></div>
        <div class="chips">${P_CHIPS.map(c => `<button class="chip" data-p="${c}">${c}</button>`).join('')}<button class="chip" data-p="dd">any double <small>00 · 11 … 99</small></button></div>`;
      inp = $('#pat');
      inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, ''); S.q = { type: 'pat', p: inp.value }; renderQuestion(); });
      ed.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { S.q = E.parseQ(b.dataset.p); closeEditor(); }; });
    } else {
      ed.innerHTML = `<label class="ed-title" for="n">Count every number below</label>
        <div class="ed-row"><input id="n" class="big-input" inputmode="numeric" autocomplete="off" spellcheck="false" value="${S.N === GOOGOL ? 'googol' : S.N === null ? '' : fmt(S.N)}"><button class="done">Done</button></div>
        <div class="chips">${N_CHIPS.map(([t, v]) => `<button class="chip" data-n="${v}">${t}</button>`).join('')}</div>
        <div class="hint" id="rangeHint"></div>`;
      inp = $('#n');
      const hint = () => { $('#rangeHint').textContent = S.N && S.N >= 10n && S.N <= GOOGOL ? rangeText(S.N) : 'Try 10,000,000, 1e7 or googol.'; };
      inp.addEventListener('input', () => { S.N = E.parseN(inp.value); renderQuestion(); hint(); });
      ed.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => { S.N = E.parseN(b.dataset.n); closeEditor(); }; });
      hint();
    }
    ed.querySelector('.done').onclick = () => closeEditor();
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') closeEditor(); if (e.key === 'Escape') closeEditor(); });
    renderQuestion();
    inp.focus(); inp.select();
  }
  function closeEditor(quiet) {
    if (!editing) return;
    editing = null;
    const ed = $('#editor'); ed.hidden = true; ed.innerHTML = '';
    renderQuestion();
    if (!quiet) idle();
  }

  const PRESETS = [
    { t: '“22” below 10 million', n: '1e7', q: '22', m: 'occ' },
    { t: 'Numbers with a 7', n: '1e7', q: '7', m: 'has' },
    { t: 'Numbers with a double', n: '1e7', q: 'dd', m: 'has' },
    { t: '“007” below a billion', n: '1e9', q: '007', m: 'occ' },
    { t: 'A 7 in a googol', n: '1e100', q: '7', m: 'has' },
    { t: 'Every “0” below a million', n: '1e6', q: '0', m: 'occ' },
    { t: '“12” below 3,000', n: '3000', q: '12', m: 'has' },
  ];
  function applyState(n, qs, m) {
    const N = E.parseN(n), q = E.parseQ(qs);
    if (!N || !q) return false;
    S.N = N; S.q = q; S.m = m === 'has' ? 'has' : 'occ';
    closeEditor(true);
    syncModes(); renderQuestion();
    return true;
  }
  for (const p of PRESETS) {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = p.t;
    b.onclick = () => { applyState(p.n, p.q, p.m); go(); };
    $('#presets').appendChild(b);
  }

  // ================= share: link + QR =================
  function stateHash(st) {
    const p = new URLSearchParams({ n: E.encodeN(st.N), q: E.qKey(st.q), m: st.m });
    return '#' + p.toString();
  }
  function drawQR(text) {
    const cv = $('#qr'), ctx = cv.getContext('2d');
    let code;
    try { code = QR.encode(text); } catch (e) { ctx.clearRect(0, 0, cv.width, cv.height); return; }
    const quiet = 3, n = code.size + quiet * 2, px = cv.width / n;
    ctx.fillStyle = '#dffcf4'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#04221c';
    for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) {
      if (!code.get(x, y)) continue;
      const X = (x + quiet) * px, Y = (y + quiet) * px;
      if (code.isFinder(x, y)) ctx.fillRect(X - 0.2, Y - 0.2, px + 0.4, px + 0.4);
      else { ctx.beginPath(); ctx.arc(X + px / 2, Y + px / 2, px * 0.47, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  function updateShare(st) {
    const hash = stateHash(st);
    history.replaceState(null, '', hash);
    const url = location.href;
    $('#link').value = url;
    drawQR(url);
  }
  $('#copy').onclick = async () => {
    const v = $('#link').value;
    try { await navigator.clipboard.writeText(v); } catch (e) { $('#link').select(); document.execCommand('copy'); }
    $('#copy').textContent = 'COPIED'; setTimeout(() => { $('#copy').textContent = 'COPY'; }, 1400);
  };

  // ================= the show =================
  $('#skip').onclick = () => { fast = true; if (advance) { const a = advance; advance = null; a(); } };
  $('#go').onclick = e => { e.currentTarget.blur(); go(); };

  async function go(opts = {}) {
    closeEditor(true);
    const st = readQuery();
    $('#err').textContent = st.err || '';
    if (st.err) return;
    token++; const my = token;
    fast = false;
    const A = E.analyse(st.N, st.q);
    A.m = st.m;
    A.ans = st.m === 'occ' ? A.r.occ : A.r.has;
    A.why = [];
    $('#result').hidden = true;
    $('#skip').hidden = false;
    updateShare(st);
    renderMap(st);
    if (!opts.noScroll) document.querySelector('.device').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    buildDisplay(A.W);
    try {
      await stageBrute(A, my);
      if (st.m === 'occ') await stageOcc(A, my);
      else await stageHas(A, my);
      if (!A.round) await stageTrim(A, my);
      await stageReveal(A, my);
      showResult(A);
    } catch (e) {
      if (!(e instanceof Cancel)) throw e;
    } finally {
      if (my === token) $('#skip').hidden = true;
    }
  }

  // Stage 1: try counting one by one, honestly, and watch it crawl.
  async function stageBrute(A, my) {
    const { N, M, W, q } = A;
    const small = N <= 20000n;
    const target = small ? M : BigInt(Math.round(Math.min(Number(M), 2.5e5)));
    const Ex = Math.log10(Number(target) + 1);
    caption(small ? 'Let’s just count them, one by one…' : 'First, the honest way: check every single number, one by one…');
    const what = A.m === 'occ' ? 'found' : 'contain it';
    let lastV = -1n;
    await anim(small ? 3000 : 3400, my, t => {
      let v = t >= 1 ? target : BigInt(Math.max(0, Math.floor(10 ** (Ex * t)) - 1));
      if (v > target) v = target;
      if (v === lastV) return;
      lastV = v;
      const s = v.toString().padStart(W, '0');
      const hl = E.matchMask(s, q);
      show(s, i => (hl[i] ? 'hot' : ''));
      const c = E.countUpTo(s, A.auto);
      const val = A.m === 'occ' ? c.occ : c.has;
      tally(`checked <b>${fmt(v + 1n)}</b> <span class="dimt">·</span> ${what} <b>${fmt(val)}</b>`);
      tick(600 + 900 * t);
    });
    if (small) await step(`Done! All <b>${fmt(N)}</b> numbers checked, one at a time. But <b>why</b> does it come out to that? Let’s find a shortcut.`, my);
    else await step(`This is far too slow. Reading one number a second, you’d need <b>${E.humanDuration(N)}</b>!<br>Let’s find a shortcut.`, my);
  }

  const zeros = W => '0'.repeat(W);
  const slotWord = n => (n === 1 ? 'slot' : 'slots');

  // Stage 2a: slide the pattern through every position; each stop is worth 10^(free slots).
  async function stageOcc(A, my, inHas = false) {
    const { W, k, q, positions, perPos } = A;
    tally('');
    if (positions === 0) {
      show(zeros(W), () => 'ghost'); tally('0');
      await step(`${label(q)} has more digits than the numbers themselves, so it can never fit. The answer is <b>0</b>.`, my);
      A.why.push(`${label(q)} is longer than the ${W}-digit numbers, so it never appears.`);
      return;
    }
    const free = q.type === 'dbl' ? W - 2 : W - k;
    await step(`Think of the display as <b>${W} slots</b>. Each slot is a little reel that can land on any digit, 0 to 9.`, my, reels(A));

    chunk();
    tally(`1 spot × ${fmt(perPos)} = <b>${fmt(perPos)}</b>`);
    let pinLine;
    if (q.type === 'dbl') pinLine = `Now pin a <b>matching pair</b> into the first two slots. The pair can be 00, 11 … 99 (10 ways), and the other ${free} ${slotWord(free)} can be anything: 10 × ${E.tenProduct(free)} = <b>${fmt(perPos)}</b> numbers.`;
    else if (free === 0) pinLine = `Pin ${label(q)} into the slots. It fills all of them, so there’s exactly <b>1</b> way.`;
    else pinLine = `Now pin ${label(q)} into the first ${k === 1 ? 'slot' : k + ' slots'}. The other ${free} ${slotWord(free)} keep spinning, and they can land on anything:<br>${E.tenProduct(free)} = <b>${fmt(perPos)}</b> different numbers, all with ${label(q)} right there.`;
    await step(pinLine, my, reels(A, { pin: 0 }));

    if (positions > 1) {
      caption(`Now slide it along, one slot at a time. Each new spot gives another <b>${fmt(perPos)}</b>…`);
      await wait(1400, my);
      const slowN = Math.min(positions - 1, 6);
      for (let pos = 1; pos < positions; pos++) {
        const slow = pos <= slowN || pos === positions - 1;
        const dur = slow ? 750 : Math.max(40, 1800 / positions);
        const r = reels(A, { pin: pos });
        chunk();
        await anim(dur, my, t => r(t * dur));
        tally(`${pos + 1} spots × ${fmt(perPos)} = <b>${fmt(BigInt(pos + 1) * perPos)}</b>`);
      }
      await step(`It fits in <b>${positions} places</b>, and each place is worth ${fmt(perPos)}:<br>${positions} × ${fmt(perPos)} = <b>${fmt(A.occFull)}</b>${inHas ? ' sightings' : ''}. No counting, just multiplying!`, my, reels(A, { pin: positions - 1 }));
    }
    if (!inHas) {
      const ex = exampleFor(q, W);
      if (ex && ex.raw.length === W) { const hl = E.matchMask(ex.raw, q); show(ex.raw, i => (hl[i] ? 'hot' : '')); }
      tally(`${fmt(A.occFull)} sightings <span class="dimt">·</span> in <b>${fmt(A.full.has)}</b> different numbers`);
      await step(`Isn’t that double counting? ${ex ? `<b>${ex.s}</b> was counted <b>${ex.n} times</b>, once for each ${label(q)} in it. ` : ''}That’s on purpose: this question counts every ${label(q)} you’d see.<br>If you count each number only once instead, <b>${fmt(A.full.has)}</b> of the ${fmt(A.blockN)} numbers contain ${label(q)} (<b>${pct(A.full.has, A.blockN)}</b>).`, my);
      A.why.push(`This counts every sighting, so a number with ${label(q)} in it more than once counts once for each${ex ? ` (${ex.s} counts ${ex.n})` : ''}. Counting each number only once gives ${fmt(A.full.has)} different numbers instead.`);
    }
    A.why.push(q.type === 'dbl'
      ? `A double can sit in ${positions} places (slots 1–2, 2–3, …). At each one there are 10 possible pairs and ${free} free ${slotWord(free)}: 10 × ${E.tenProduct(free)} = ${fmt(perPos)}.`
      : `${label(q)} can start in ${positions} different ${positions === 1 ? 'place' : 'places'} in a ${W}-digit number. Wherever you pin it, the other ${free} ${slotWord(free)} can be anything: ${E.tenProduct(free)} = ${fmt(perPos)} numbers.`);
    A.why.push(`${positions} × ${fmt(perPos)} = ${fmt(A.occFull)}. No counting needed, just multiplying.`);
  }

  // Stage 2b: "contains" — count the numbers that AVOID it, then flip.
  async function stageHas(A, my) {
    const { W, k, q, blockN, full } = A;
    if (q.type === 'pat' && k > 1) {
      await stageOcc(A, my, true);
      if (A.positions === 0) return;
      const extra = full.occ - full.has;
      if (extra === 0n) {
        await step(`No ${W}-digit number has room for ${label(q)} twice, so that’s also how many <b>numbers</b> contain it.`, my);
        A.why.push(`No number is long enough to hold ${label(q)} twice, so every sighting is a different number.`);
        return;
      }
      const ex = E.exampleDouble(q.p, W);
      if (ex) { const hl = E.matchMask(ex, q); show(ex, i => (hl[i] ? 'hot' : '')); }
      await step(`But wait: some numbers hold ${label(q)} more than once${ex ? `, like <b>${ex}</b>` : ''}. We counted those every time it showed up.`, my);
      tally(`${fmt(full.occ)} − ${fmt(extra)} repeats = <b>${fmt(full.has)}</b>`);
      chunk();
      await step(`Take out the repeats, and <b>${fmt(full.has)}</b> different numbers contain ${label(q)}.`, my);
      A.why.push(`Some numbers${ex ? ` (like ${ex})` : ''} contain it more than once, so the ${fmt(full.occ)} sightings land in only ${fmt(full.has)} different numbers.`);
      return;
    }
    const isD = q.type === 'dbl';
    const d = isD ? null : +q.p;
    const pick = isD ? (j, sp) => rd(j ? +sp[j - 1] : -1) : () => rd(d);
    tally('');
    await step(isD ? `Here’s a trick: flip the question. How many numbers have <b>no</b> two neighbours the same?`
      : `Here’s a trick: flip the question. How many numbers have <b>no ${d}</b> at all?`, my, reels(A, { pick }));
    await step(isD ? `The first slot can be anything: <b>10</b> choices. Every slot after it has <b>9</b> (anything except the digit just before it).`
      : `Each slot can be any digit except ${d}. That’s <b>9</b> choices per slot.`, my, reels(A, { pick, upto: 1 }));
    caption(`Fill the slots one by one, multiplying as we go…`);
    let prod = 1n;
    const slowN = W <= 8 ? W : 5;
    for (let i = 0; i < W; i++) {
      prod *= isD && i === 0 ? 10n : 9n;
      const dur = i < slowN || i === W - 1 ? 650 : Math.max(40, 1500 / W);
      const r = reels(A, { pick, upto: i + 1 });
      chunk();
      await anim(dur, my, t => r(t * dur));
      const expr = isD ? (i === 0 ? '10' : i < 6 ? '10' + ' × 9'.repeat(i) : `10 × 9${sup(i)}`) : (i < 6 ? Array(i + 1).fill('9').join(' × ') : '9' + sup(i + 1));
      tally(`${expr} = <b>${fmt(prod)}</b>`);
    }
    const avoid = A.avoidFull;
    const hasFull = blockN - avoid;
    await step(`So <b>${fmt(avoid)}</b> numbers have ${isD ? 'no double' : `no ${d}`} at all.`, my, reels(A, { pick }));
    tally(`${fmt(blockN)} − ${fmt(avoid)} = <b>${fmt(hasFull)}</b>`);
    chunk();
    // While explaining, flash real examples that DO contain it.
    let last = -1e9;
    const samples = ms => {
      if (ms - last < (reduceMotion ? 1600 : 700)) return;
      last = ms;
      for (let t = 0; t < 300; t++) {
        const s = Array.from({ length: W }, () => rd()).join('');
        const hl = E.matchMask(s, q);
        if (hl.some(Boolean)) { show(s, i => (hl[i] ? 'hot' : '')); return; }
      }
    };
    await step(`Every <b>other</b> number must have ${isD ? 'a double' : `at least one ${d}`}:<br>${fmt(blockN)} − ${fmt(avoid)} = <b>${fmt(hasFull)}</b>.<br>That’s <b>${pct(hasFull, blockN)}</b> of them!`, my, samples);
    A.why.push(isD
      ? `Count the numbers with no double instead: 10 choices for the first slot, then 9 for each next one (anything but its neighbour). That’s 10 × 9${sup(W - 1)} = ${fmt(avoid)}.`
      : `Count the numbers with no ${d} instead: each of the ${W} slots has 9 choices, so 9${sup(W)} = ${fmt(avoid)}.`);
    A.why.push(`Everything else has ${isD ? 'a double' : `a ${d}`}: ${fmt(blockN)} − ${fmt(avoid)} = ${fmt(hasFull)}. Each extra slot is another chance to hit it, so the share keeps growing with longer numbers.`);
  }

  // Stage 3: the range isn't a full block of 10^W, so trim to where it stops.
  async function stageTrim(A, my) {
    const { M, W, q, blockN } = A;
    const fullAns = A.m === 'occ' ? A.full.occ : A.full.has;
    const ms = M.toString();
    const hl = E.matchMask(ms, q);
    caption(`One catch…`);
    await anim(1100, my, t => {
      const v = blockN - 1n - BigInt(Math.floor(Number(blockN - 1n - M) * t));
      show(v.toString().padStart(W, '0'), () => 'spin'); tick(1400 - 800 * t);
    });
    show(ms, i => (hl[i] ? 'hot' : ''));
    tally(`all ${W}-digit numbers: ${fmt(fullAns)} <span class="dimt">→</span> yours: <b>${fmt(A.ans)}</b>`);
    await step(`One catch: you stopped at <b>${fmt(M)}</b>, not ${fmt(blockN - 1n)}. Counting the same way, slot by slot up to that point, trims it to exactly <b>${fmt(A.ans)}</b>.`, my);
    A.why.push(`Your range stops at ${fmt(M)}, which is ${pct(A.N, blockN)} of the way to ${fmt(blockN)}. Counting slot by slot up to that point gives exactly ${fmt(A.ans)}.`);
  }

  // Stage 4: the answer clatters onto the display, digit by digit.
  async function stageReveal(A, my) {
    const s = A.ans.toString();
    const L = s.length;
    buildDisplay(L);
    const per = Math.max(25, Math.min(170, 2000 / L)), lead = 350;
    let landed = -1;
    tally(A.m === 'occ' ? 'times it appears' : 'numbers contain it');
    caption('And the answer is…');
    await anim(lead + per * L + 200, my, t => {
      const el = t * (lead + per * L + 200);
      for (let i = 0; i < L; i++) {
        if (el > lead + i * per) {
          if (i > landed) { landed = i; setDigit(i, s[i], 'land'); blip(300 + i * 25, 0.05, 'square', 0.05); }
        } else setDigit(i, rd(), 'spin');
      }
    });
    for (let i = 0; i < L; i++) setDigit(i, s[i], 'win');
    chunk();
    const share = pct(A.r.has, A.N);
    tally(A.m === 'occ' ? `times it appears <span class="dimt">·</span> in <b>${share}</b> of all numbers` : `numbers contain it <span class="dimt">=</span> <b>${share}</b> of them`);
    caption(A.m === 'occ'
      ? `${label(A.q)} appears <b>${fmt(A.ans)}</b> times, spread across <b>${share}</b> of all the numbers.`
      : `<b>${share}</b> of all the numbers contain ${label(A.q)}. That’s ${fmt(A.ans)} of them.`);
  }

  // Average sightings per number, to one decimal place (trimmed when whole).
  function perNumber(occ, N) {
    const t = (occ * 20n + N) / (2n * N);              // tenths, rounded
    const whole = t / 10n, frac = t % 10n;
    return fmt(whole) + (frac ? '.' + frac : '');
  }
  // "Why is this bigger than the number itself?" — plain-language explanation (ASD-STE100 style:
  // one idea per sentence, simple words, active voice, the same word for the same thing).
  function biggerHtml(A) {
    const { q, N, W } = A, k = E.qLen(q), occ = A.r.occ;
    const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
    const NAMES = ['zeros', 'ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines'];
    const word = n => (n <= 10 ? WORDS[n] : String(n));
    const P = BigInt(Math.max(0, W - k + 1));
    const single = q.type === 'pat' && k === 1;
    const thing = q.type === 'dbl' ? 'double' : single ? WORDS[+q.p] : `“${q.p}”`;
    const things = q.type === 'dbl' ? 'doubles' : single ? NAMES[+q.p] : `copies of “${q.p}”`;
    const aThing = q.type === 'dbl' ? 'a double' : single ? `a ${q.p}` : `“${q.p}”`;
    let ex = null;
    for (let w = k + 1; w <= 10 && !ex; w++) ex = exampleFor(q, w);
    const avg = perNumber(occ, N);
    const lines = [];
    lines.push(`This answer counts the <b>${things}</b>. It does not count the numbers.`);
    if (ex) lines.push(`One number can have more than one ${thing}. For example, <b>${ex.s}</b> has ${word(ex.n)} ${things}. The answer counts ${ex.n === 2 ? 'both' : 'all ' + word(ex.n)}.`);
    lines.push(`Each number has ${W} digits. There are ${fmt(N)} numbers.`);
    if (single) {
      const total = N * BigInt(W);
      lines.push(`Together, the numbers have ${fmt(N)} × ${W} = <b>${fmt(total)}</b> digits.`);
      lines.push(A.round
        ? `One digit in ten is ${aThing}. So ${fmt(total)} ÷ 10 = <b>${fmt(occ)}</b> digits are ${things}.`
        : `Of these digits, <b>${fmt(occ)}</b> are ${things}.`);
    } else {
      const total = N * P;
      lines.push(`In each number, ${aThing} can start at ${word(Number(P))} places. Together, the numbers have ${fmt(N)} × ${P} = <b>${fmt(total)}</b> places.`);
      lines.push(A.round
        ? `${q.type === 'dbl' ? 'A double' : thing} fills one place in ${q.type === 'dbl' ? 'ten' : fmt(E.pow10(k))}. So <b>${fmt(occ)}</b> places have ${aThing}.`
        : `Of these places, <b>${fmt(occ)}</b> have ${aThing}.`);
    }
    lines.push(`That is more ${things} than numbers. On average, each number has <b>${/^\d$|^10$/.test(avg) ? word(+avg) : avg}</b> ${things}.`);
    lines.push(`Now count the numbers that have ${aThing}. Count each number one time only. That count is <b>${fmt(A.r.has)}</b>. This is smaller than ${fmt(N)}. It is <b class="led">${pct(A.r.has, N)}</b> of the numbers.`);
    return lines.map(l => `<p>${l}</p>`).join('');
  }
  function showResult(A) {
    const rangeTxt = A.W <= 16 ? `from ${zeroStr(A.W)} to ${fmt(A.M)}` : (A.round ? `with ${A.W} digits` : `with ${A.W} digits, up to ${sci(A.M)}`);
    const bigNum = fmt(A.ans);
    let h;
    const share = pct(A.r.has, A.N);
    if (A.m === 'occ') h = `${label(A.q)} appears <span class="num">${bigNum}</span> times <span class="sub">in the ${fmt(A.N)} numbers ${rangeTxt}</span>`
      + `<span class="pct-line">It’s in <b class="led">${share}</b> of those numbers (${fmt(A.r.has)} of them). Some have it more than once, and every time counts.</span>`;
    else h = `<span class="num">${share}</span> of the numbers contain ${label(A.q)} <span class="sub">That’s ${bigNum} of the ${fmt(A.N)} numbers ${rangeTxt}.</span>`
      + `<span class="pct-line">Counting every sighting instead, ${label(A.q)} appears <b class="hot">${fmt(A.r.occ)}</b> times.</span>`;
    $('#headline').innerHTML = h;
    $('#why').innerHTML = A.why.map(w => `<li>${w}</li>`).join('');
    const big = A.r.occ > A.N;
    $('#biggerFold').hidden = !big;
    $('#biggerFold').open = false;
    $('#bigger').innerHTML = big ? biggerHtml(A) : '';
    if (A.ans.toString().length > 21) $('#why').insertAdjacentHTML('beforeend', `<li><details><summary>Show all ${A.ans.toString().length} digits</summary><code class="exact">${E.fmt(A.ans)}</code></details></li>`);
    $('#result').hidden = false;
  }

  // ================= pixel map =================
  // One dot per number in the user's own range (or the 6-digit version when the range is too big to draw).
  let mapToken = 0;
  const mapCache = new Map();
  function mapData(D, q) {
    const key = D + '|' + E.qKey(q);
    if (mapCache.has(key)) return mapCache.get(key);
    const auto = E.makeAuto(q), n = 10 ** D, out = new Uint8Array(n), dg = new Array(D);
    for (let x = 0; x < n; x++) {
      let v = x;
      for (let i = D - 1; i >= 0; i--) { dg[i] = v % 10; v = (v - dg[i]) / 10; }
      let s = auto.start, c = 0;
      for (let i = 0; i < D; i++) { const r = auto.step(s, dg[i]); s = r[0]; c += r[1]; }
      out[x] = c;
    }
    mapCache.set(key, out);
    return out;
  }
  // Layout: every 100 numbers that share their leading digits form one 10×10 square
  // (exactly like the 2-digit grid). Bigger ranges are squares of squares, in reading order.
  function mapLayout(D) {
    const inR = D === 1 ? 1 : 10, inC = 10;
    const nBlocks = D <= 2 ? 1 : 10 ** (D - 2);
    const bpr = { 1: 1, 2: 1, 3: 5, 4: 10, 5: 40, 6: 100 }[D];
    const bRows = Math.ceil(nBlocks / bpr);
    const cell = { 1: 64, 2: 64, 3: 16, 4: 7, 5: 3, 6: 1 }[D];
    const gap = { 1: 0, 2: 0, 3: 18, 4: 5, 5: 2, 6: 1 }[D];
    const labelH = D === 3 ? 30 : 0;                      // block labels above each square
    const left = D === 4 ? 30 : 0, top = D === 4 ? 26 : 0; // axis labels for 4 digits
    const bw = inC * cell, bh = inR * cell + labelH;
    const L = { D, inR, inC, bpr, bRows, cell, gap, labelH, left, top, bw, bh,
      width: left + bpr * bw + (bpr - 1) * gap, height: top + bRows * bh + (bRows - 1) * gap };
    L.pos = x => {
      const block = D <= 2 ? 0 : Math.floor(x / 100), inner = D <= 2 ? x : x % 100;
      const br = Math.floor(block / bpr), bc = block % bpr;
      return [left + bc * (bw + gap) + (inner % 10) * cell, top + br * (bh + gap) + labelH + Math.floor(inner / 10) * cell];
    };
    L.hit = (px, py) => {
      px -= left; py -= top;
      if (px < 0 || py < 0) return -1;
      const bc = Math.floor(px / (bw + gap)), br = Math.floor(py / (bh + gap));
      const ix = px - bc * (bw + gap), iy = py - br * (bh + gap) - labelH;
      if (bc >= bpr || ix >= bw || iy < 0 || iy >= inR * cell) return -1;
      const inner = Math.floor(iy / cell) * 10 + Math.floor(ix / cell);
      return D <= 2 ? inner : (br * bpr + bc) * 100 + inner;
    };
    return L;
  }
  let mapState = null;
  function renderMap(st) {
    const { N, q, m } = st;
    const my = ++mapToken;
    const W = (N - 1n).toString().length;
    const D = Math.min(W, 6);
    const n = W <= 6 ? Number(N) : 10 ** D;
    const out = mapData(D, q);
    let once = 0, multi = 0, occ = 0;
    for (let x = 0; x < n; x++) { const c = out[x]; occ += c; if (c === 1) once++; else if (c > 1) multi++; }
    const has = once + multi;

    const L = mapLayout(D);
    mapState = { L, n, out, D, q };
    $('#mapTip').hidden = true;
    const cv = $('#map');
    cv.width = L.width; cv.height = L.height;
    cv.style.aspectRatio = `${L.width} / ${L.height}`;
    cv.style.maxWidth = D <= 2 ? '520px' : '100%';
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#020504'; ctx.fillRect(0, 0, L.width, L.height);
    const font = px => `700 ${px}px ui-monospace, Consolas, monospace`;
    // labels
    ctx.fillStyle = '#7d958f'; ctx.textBaseline = 'middle';
    if (D === 3) {
      ctx.font = font(17); ctx.textAlign = 'left';
      for (let b = 0; b * 100 < n; b++) {
        const [x0, y0] = L.pos(b * 100);
        ctx.fillText(`${b}00–${b}99`, x0, y0 - L.labelH / 2);
      }
    }
    if (D === 4) {
      ctx.font = font(16); ctx.textAlign = 'center';
      for (let i = 0; i < 10; i++) {
        ctx.fillText(String(i), L.left + i * (L.bw + L.gap) + L.bw / 2, L.top / 2);          // 2nd digit
        ctx.fillText(String(i), L.left / 2, L.top + i * (L.bh + L.gap) + L.bh / 2);          // 1st digit
      }
    }
    const color = c => (!c ? '#14251f' : c === 1 ? '#46f7d4' : '#ffb547');
    const drawDot = x => {
      const c = out[x], [px, py] = L.pos(x), cell = L.cell;
      ctx.fillStyle = color(c);
      if (cell >= 4) {
        ctx.beginPath(); ctx.arc(px + cell / 2, py + cell / 2, cell * 0.4, 0, Math.PI * 2); ctx.fill();
        if (cell >= 40) {
          ctx.fillStyle = c ? '#03110e' : '#5d7a73';
          ctx.font = font(cell * 0.34); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(x).padStart(D, '0'), px + cell / 2, py + cell / 2 + 1);
        }
      } else ctx.fillRect(px, py, cell, cell);
    };
    let shown = 0;
    const dur = reduceMotion ? 0 : 900, t0 = performance.now();
    (function sweep() {
      if (my !== mapToken) return;
      const t = dur ? Math.min(1, (performance.now() - t0) / dur) : 1;
      const upto = Math.ceil(n * t);
      while (shown < upto) drawDot(shown++);
      if (t < 1) requestAnimationFrame(sweep);
    })();

    const nB = BigInt(n), what = label(q);
    const first = '0'.repeat(D), last = String(n - 1).padStart(D, '0');
    const notes = {
      1: `Your ${fmt(nB)} numbers, one dot each.`,
      2: `Your ${fmt(nB)} numbers, one dot each: <b>${first}</b> at the top left, <b>${last}</b> at the bottom right.`,
      3: `Your ${fmt(nB)} numbers, in squares of 100. Each square holds the numbers that share a first digit (labelled above it), laid out just like the 2-digit grid.`,
      4: `Your ${fmt(nB)} numbers, in squares of 100. Each square holds the numbers that share their first two digits: the row label is the first digit, the column label the second.`,
      5: `Your ${fmt(nB)} numbers, in squares of 100 that share their first three digits, in reading order.`,
      6: `${fmt(nB)} numbers, in squares of 100 that share their first four digits, in reading order.`,
    };
    $('#mapNote').innerHTML = (W > 6 ? `Your numbers have ${W} digits. ${fmt(N)} dots won’t fit on a screen, so here’s the same question for the ${fmt(nB)} numbers with 6 digits. ` : notes[D]) +
      ` <span class="tip-hint">Hover over or tap a dot to see its number.</span>`;
    const engine = E.countUpTo(last, E.makeAuto(q));
    const engineVal = m === 'occ' ? engine.occ : engine.has;
    const bruteVal = BigInt(m === 'occ' ? occ : has);
    const ok = engineVal === bruteVal;
    const plural = (v, a, b) => (v === 1n ? a : b);
    $('#mapInfo').innerHTML =
      `<div class="legend">
        <span><i class="sw sw1"></i>${what} once <b>${fmt(BigInt(once))}</b></span>
        <span><i class="sw sw2"></i>${what} twice or more <b>${fmt(BigInt(multi))}</b></span>
        <span><i class="sw sw0"></i>no ${what.replace(/^a /, '')} <b>${fmt(BigInt(n - has))}</b></span>
      </div>
      <p class="lit-line">Lit dots (green + amber): <b>${fmt(BigInt(has))}</b> of ${fmt(nB)}, so <b class="led">${pct(BigInt(has), nB)}</b> of the numbers contain ${what}.` +
      (m === 'occ' ? ` Counting every sighting gives <b>${fmt(BigInt(occ))}</b>, because amber dots count more than once.` : '') + `</p>` +
      `<small class="${ok ? 'ok' : ''}">${ok ? '✓' : '✗'} Counted dot by dot: ${fmt(bruteVal)} ${m === 'occ' ? plural(bruteVal, 'sighting', 'sightings') : plural(bruteVal, 'number', 'numbers')}. The shortcut gives ${fmt(engineVal)}.</small>`;
  }
  // Hover / tap a dot to see which number it is.
  (function () {
    const cv = $('#map'), tip = $('#mapTip');
    const at = e => {
      if (!mapState) return;
      const r = cv.getBoundingClientRect(), sc = cv.width / r.width;
      const x = mapState.L.hit((e.clientX - r.left) * sc, (e.clientY - r.top) * sc);
      if (x < 0 || x >= mapState.n) { tip.hidden = true; return; }
      const c = mapState.out[x], what = label(mapState.q);
      tip.innerHTML = `<b>${String(x).padStart(mapState.D, '0')}</b> ${c === 0 ? `has no ${what.replace(/^a /, '')}` : c === 1 ? `has ${what} once` : `has ${what} <b class="hot">${c} times</b>`}`;
      const fr = cv.parentElement.getBoundingClientRect();
      tip.hidden = false;
      tip.style.left = Math.min(fr.width - tip.offsetWidth - 4, Math.max(4, e.clientX - fr.left + 12)) + 'px';
      tip.style.top = Math.max(4, e.clientY - fr.top - 34) + 'px';
    };
    cv.addEventListener('pointermove', at);
    cv.addEventListener('pointerdown', at);
    cv.addEventListener('pointerleave', () => { tip.hidden = true; });
  })();

  // ================= boot =================
  // The question changed: stop any show, hide the old answer, preview the new range.
  function idle() {
    token++;
    $('#skip').hidden = true;
    $('#result').hidden = true;
    clearInterval(capTimer); capFull = null; nextBtn.hidden = true;
    $('#caption').innerHTML = 'Press <b>GO</b> to find out.';
    const st = readQuery();
    if (st.err) return;
    const W = (st.N - 1n).toString().length;
    buildDisplay(W);
    show((st.N - 1n).toString(), () => 'ghost');
    tally('<span class="dimt">ready</span>');
    renderMap(st);
    updateShare(st);
  }
  function fromHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.get('n') || !p.get('q')) return false;
    if (!applyState(p.get('n'), p.get('q'), p.get('m'))) return false;
    return true;
  }
  const h = fromHash();
  if (h) {
    idle();
    setTimeout(() => go({ noScroll: true }), 600);
  } else {
    applyState('1e7', '22', 'occ');
    idle();
  }
  addEventListener('hashchange', () => { const r = fromHash(); if (r) go(); });
  let rT; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { if (digs.length) { const snap = digs.map(d => [d.ch, d.cls]); buildDisplay(snap.length); snap.forEach(([c, k], i) => setDigit(i, c || ' ', k || '')); } }, 150); });
})();
