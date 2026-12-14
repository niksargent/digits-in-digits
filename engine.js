// Digits in Digits — exact counting engine (BigInt, works up to a googol and beyond).
// Numbers are read "odometer style": every number below N is written with the same
// number of digits, so 42 below 10,000,000 is 0,000,042.
(function (G) {
  'use strict';

  const pow10 = k => 10n ** BigInt(k);
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const sup = n => String(n).split('').map(d => SUP[+d]).join('');
  const fmt = b => b.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  // Big numbers in scientific form. Exact values stay exact (10¹⁰¹, 7 × 10⁹⁹);
  // rounded ones get "≈" and enough digits that rounding never makes them look like a different number
  // (9.9997… × 10⁹⁹ is "≈ 9.9997 × 10⁹⁹", never "10.0 × 10⁹⁹" or a chopped-off "9.99").
  function sci(b) {
    const s = b.toString();
    if (s.length <= 15) return fmt(b);
    const e = s.length - 1, pow = ' × 10' + sup(e);
    for (let sf = 1; sf <= 12; sf++) {
      if (/^0*$/.test(s.slice(sf))) {               // exact with sf digits
        const m = s.slice(0, sf);
        if (m === '1') return '10' + sup(e);
        return (sf === 1 ? m : m[0] + '.' + m.slice(1)) + pow;
      }
      if (sf < 3) continue;
      let head = BigInt(s.slice(0, sf));
      if (+s[sf] >= 5) head += 1n;
      const hs = head.toString();
      if (hs.length > sf) continue;                   // rounding carried (9.9997 → 10.00): show more digits
      return '≈ ' + hs[0] + '.' + hs.slice(1) + pow;
    }
    return '≈ ' + s[0] + '.' + s.slice(1, 12) + pow;
  }

  function parseN(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/[,_\s]/g, '');
    if (!s) return null;
    if (s === 'googol') return pow10(100);
    let m;
    if ((m = s.match(/^(\d+)\^(\d+)$/))) { if (+m[2] > 400) return null; return BigInt(m[1]) ** BigInt(m[2]); }
    if ((m = s.match(/^(\d+)e(\d+)$/))) { if (+m[2] > 400) return null; return BigInt(m[1]) * pow10(+m[2]); }
    if (/^\d+$/.test(s)) return BigInt(s);
    return null;
  }

  function encodeN(N) {
    const s = N.toString();
    return /^10+$/.test(s) ? '1e' + (s.length - 1) : s;
  }

  // q = {type:'pat', p:'22'} | {type:'dbl'}
  function parseQ(s) {
    if (s === 'dd') return { type: 'dbl' };
    if (/^\d{1,12}$/.test(s || '')) return { type: 'pat', p: s };
    return null;
  }
  const qKey = q => (q.type === 'dbl' ? 'dd' : q.p);
  const qLen = q => (q.type === 'dbl' ? 2 : q.p.length);
  const label = q => (q.type === 'dbl' ? 'a double' : '“' + q.p + '”');

  // A tiny automaton that reads digits left to right and reports each match.
  function makeAuto(q) {
    if (q.type === 'dbl') {
      // state = previous digit (10 = none yet)
      return { start: 10, nStates: 11, step: (s, c) => [c, s === c ? 1 : 0] };
    }
    const p = q.p.split('').map(Number), k = p.length;
    const pi = new Array(k).fill(0);
    for (let i = 1, j = 0; i < k; i++) {
      while (j > 0 && p[i] !== p[j]) j = pi[j - 1];
      if (p[i] === p[j]) j++;
      pi[i] = j;
    }
    const delta = [];
    for (let s = 0; s <= k; s++) {
      delta[s] = [];
      for (let c = 0; c < 10; c++) {
        let t = s === k ? pi[k - 1] : s;
        while (t > 0 && p[t] !== c) t = pi[t - 1];
        if (p[t] === c) t++;
        delta[s][c] = t;
      }
    }
    return { start: 0, nStates: k + 1, step: (s, c) => { const t = delta[s][c]; return [t, t === k ? 1 : 0]; } };
  }

  // Count over every digit string of the same length that is <= Mstr.
  // Returns total strings, total occurrences, and how many strings contain at least one.
  function countUpTo(Mstr, auto) {
    let free = new Map();
    let ts = auto.start, tf = 0, to = 0n;
    for (const ch of Mstr) {
      const m = +ch;
      const nf = new Map();
      const add = (s, f, cnt, occ) => {
        const key = s * 2 + f;
        const e = nf.get(key);
        if (e) { e.cnt += cnt; e.occ += occ; } else nf.set(key, { s, f, cnt, occ });
      };
      for (const e of free.values()) {
        for (let c = 0; c < 10; c++) {
          const [s, h] = auto.step(e.s, c);
          add(s, e.f | h, e.cnt, h ? e.occ + e.cnt : e.occ);
        }
      }
      for (let c = 0; c < m; c++) {
        const [s, h] = auto.step(ts, c);
        add(s, tf | h, 1n, to + BigInt(h));
      }
      const [s, h] = auto.step(ts, m);
      ts = s; tf |= h; to += BigInt(h);
      free = nf;
    }
    let total = 1n, occ = to, has = BigInt(tf);
    for (const e of free.values()) { total += e.cnt; occ += e.occ; if (e.f) has += e.cnt; }
    return { total, occ, has };
  }

  function analyse(N, q) {
    const M = N - 1n, Ms = M.toString(), W = Ms.length;
    const auto = makeAuto(q);
    const k = qLen(q);
    const r = countUpTo(Ms, auto);
    const blockN = pow10(W);
    const round = N === blockN;
    const full = round ? r : countUpTo('9'.repeat(W), auto);
    const positions = Math.max(0, W - k + 1);
    const perPos = W < k ? 0n : (q.type === 'dbl' ? pow10(W - 1) : pow10(W - k));
    let avoidFull = null;
    if (q.type === 'dbl') avoidFull = 10n * 9n ** BigInt(W - 1);
    else if (k === 1) avoidFull = 9n ** BigInt(W);
    return { N, M, W, k, q, auto, r, full, round, blockN, positions, perPos, occFull: BigInt(positions) * perPos, avoidFull };
  }

  function matchMask(s, q) {
    const m = new Array(s.length).fill(false);
    if (q.type === 'dbl') {
      for (let i = 0; i + 1 < s.length; i++) if (s[i] === s[i + 1]) m[i] = m[i + 1] = true;
    } else {
      const p = q.p;
      for (let i = s.indexOf(p); i !== -1; i = s.indexOf(p, i + 1)) for (let j = 0; j < p.length; j++) m[i + j] = true;
    }
    return m;
  }

  // A number that holds the pattern twice, if one fits in W digits.
  function exampleDouble(p, W) {
    const k = p.length;
    for (let s = 1; s <= k; s++) {
      if (p.slice(s) === p.slice(0, k - s)) {
        const c = p + p.slice(k - s);
        if (c.length <= W) return c.padStart(W, '0');
      }
    }
    return null;
  }

  function pct(a, b) {
    if (b === 0n || a === 0n) return '0%';
    if (a === b) return '100%';
    if ((a * 100n) % b === 0n) return (a * 100n / b).toString() + '%';
    for (let d = 1; d <= 40; d++) {
      const sc = (a * pow10(d + 2) * 2n + b) / (2n * b);
      const s = sc.toString().padStart(d + 1, '0');
      const str = s.slice(0, s.length - d) + '.' + s.slice(s.length - d);
      if (!/^100\.0*$/.test(str) && !/^0\.0*$/.test(str)) return str + '%';
    }
    return '≈0%';
  }

  function humanDuration(sec) {
    const Y = 31557600n;
    if (sec < 120n) return fmt(sec) + ' seconds';
    if (sec < 7200n) return fmt(sec / 60n) + ' minutes';
    if (sec < 172800n) return fmt(sec / 3600n) + ' hours';
    if (sec < Y * 2n) return fmt(sec / 86400n) + ' days';
    return sci(sec / Y) + ' years';
  }

  function tenProduct(n, base = 10) {
    if (n <= 0) return '1';
    if (n <= 6) return Array(n).fill(base).join(' × ');
    return base + sup(n);
  }

  const api = { pow10, sup, fmt, sci, parseN, encodeN, parseQ, qKey, qLen, label, makeAuto, countUpTo, analyse, matchMask, exampleDouble, pct, humanDuration, tenProduct };
  G.DD = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
