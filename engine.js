/* Rules and solving for the timetable planner. No page code in here, so it can be tested with node. */
(function (root) {
const TT = root.TT, DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const byId = new Map(TT.courses.map(c => [c.id, c]));
const KIND = { L: 'Lecture', T: 'Tutorial', P: 'Practical' };
const DEG = {
  A1: 'B.E. Chemical', A2: 'B.E. Civil', A3: 'B.E. Electrical and Electronics', A4: 'B.E. Mechanical', A5: 'B.Pharm.', A7: 'B.E. Computer Science', A8: 'B.E. Electronics and Instrumentation',
  AA: 'B.E. Electronics and Communication', AB: 'B.E. Manufacturing', AD: 'B.E. Mathematics and Computing', AJ: 'B.E. Environmental and Sustainability', AL: 'B.E. Pharmaceutical',
  B1: 'M.Sc. Biological Sciences', B2: 'M.Sc. Chemistry', B3: 'M.Sc. Economics', B4: 'M.Sc. Mathematics', B5: 'M.Sc. Physics', B7: 'M.Sc. Semiconductor and Nanoscience',
  D2C: 'M.Sc. General Studies, Communication and Media', D2D: 'M.Sc. General Studies, Development Studies' };
const CODE = d => d.slice(0, 2);                             // D2's two streams have different CDCs but share one branch code
const PREFIX = { A1: ['CHE'], A2: ['CE'], A3: ['EEE'], A4: ['ME'], A5: ['PHA'], A7: ['CS'], A8: ['INSTR'], AA: ['ECE', 'EEE'], AB: ['MF'], AD: ['MAC'], AJ: ['ENVS'], AL: ['PHA'], B1: ['BIO'], B2: ['CHEM'], B3: ['ECON', 'FIN'], B4: ['MATH'], B5: ['PHY'], B7: ['SNS'], D2C: ['GS'], D2D: ['GS'] };
const STARTED = { AL: 2026, AJ: 2025, B7: 2025, AD: 2023 };           // first admission year: no seniors before that

/* First-years (2026 batch). BITS published the semester I packages; semester II is the other half of the same set
   plus the one course each branch adds. No official semester II list was public when this was made. */
const COMMON = { phy: ['MATH U102', 'MATH U113', 'PHY U101', 'PHY U110', 'CHEM U101', 'CHEM U110', 'BIO U101'], eng: ['MATH U102', 'MATH U113', 'BITS U103', 'BITS U104', 'EEE U111', 'MGTS U102'] };
const FIRST = { A3: ['phy', 'EEE U141'], A8: ['phy', 'EEE U141'], AA: ['phy', 'EEE U141'], A4: ['phy', 'ME U141'], A7: ['phy', 'CS U141'], AD: ['phy', 'MATH U141'], AJ: ['phy', 'CHE U140'], AL: ['phy', 'BITS U219'], A5: ['phy', 'PHA U214', 'PHA U216'],
  A1: ['eng', 'CHE U141'], A2: ['eng', 'CE U141'], AB: ['eng', 'ME U141'], B1: ['eng', 'BIO U141'], B2: ['eng', 'CHEM U141'], B3: ['eng', 'EF U211'], B4: ['eng', 'MATH U140'], B5: ['eng', 'PHY U141'], B7: ['eng', 'PHY U140'] };
/* branches whose own first-year course is still a guess: shown as a note on the Classes page */
const UNSURE = {};
/* B.E. 2+2 programmes at Pilani campus: years 1 and 2 here, 3 and 4 at the partner. Everything branch-like comes from `base`.
   two  = second-year semester II CDCs in BITS's published 2+2 plans (admissions.bits-pilani.ac.in, equivalency mappings; bitsrmit.in for RMIT)
   done = semester II CDCs of the base branch that this plan already did in semester I
   also = what else the plan has this semester
   first = what is left of the 2026 first-year set after the official 2+2 semester I package of 31 July 2026.
   Buffalo's two Computer Science options (B.S. Computer Engineering, B.S. Computer Science) share both lists, so they are one entry. */
const DID_BIO = ['CS U111', 'EEE U111', 'MATH U102', 'MATH U113', 'BITS U104', 'MGTS U102'], DID_EEE = ['CS U111', 'BIO U101', 'MATH U102', 'MATH U113', 'BITS U104', 'MGTS U102'], POEM = 'ECON/MGTS F211/F211';
const ABROAD = {
  A2RMIT: { base: 'A2', at: 'RMIT', two: ['CE F241', 'CE F242', 'CE F243', 'CE F244', POEM], first: [...DID_BIO, 'CE U141'], also: 'a HUEL, plus RMIT’s Systems Engineering Principles, which isn’t in this timetable' },
  A3UB: { base: 'A3', at: 'Buffalo', two: ['EEE F241', 'EEE F242', 'EEE F243', 'EEE F244', POEM], first: [...DID_EEE, 'EEE U141'], also: 'a Thematic Pathway course from Buffalo, which isn’t in this timetable' },
  A3RPI: { base: 'A3', at: 'RPI', two: ['EEE F241', 'EEE F242', 'EEE F341', POEM], first: [...DID_EEE, 'EEE U141'], done: ['EEE F244'], also: 'an OPEL' },
  A4RMIT: { base: 'A4', at: 'RMIT', two: ['ME F218', 'ME F219', 'ME F220', 'ME F221', POEM], first: [...DID_BIO, 'ME U141'], also: 'an OPEL, plus RMIT’s Systems Engineering Principles, which isn’t in this timetable' },
  A4RPI: { base: 'A4', at: 'RPI', two: ['ME F218', 'ME F219', 'ME F220', 'ME F221', 'ME F318', 'ECON F211'], first: [...DID_BIO, 'ME U141'] },
  A7UB: { base: 'A7', at: 'Buffalo', two: ['CS F211', 'CS F212', 'CS F351', POEM], first: [...DID_BIO, 'CS U141'], also: 'a Thematic Pathway course from Buffalo, which isn’t in this timetable' },
  A7CSP: { base: 'A7', at: 'CentraleSupélec', two: ['CS F211', 'CS F212', 'CS F241', POEM], first: [...DID_BIO, 'CS U141'], also: 'a French course, which isn’t in this timetable' },
  AAISU: { base: 'AA', at: 'Iowa State', two: ['ECE F241', 'ECE F242', 'ECE F243', 'ECE F244', POEM], first: [...DID_EEE, 'EEE U141'], also: 'a HUEL' } };
const EVS = 'BITS F225', EVS_NOTE = 'BITS’s chart doesn’t list this for your branch this semester. Remove it if you have already cleared it.';
for (const k in ABROAD) {
  const a = ABROAD[k], b = TT.degrees[a.base];
  DEG[k] = `${DEG[a.base]}, 2+2 with ${a.at}`; PREFIX[k] = PREFIX[a.base]; STARTED[k] = 2025; TT.del[k] = TT.del[a.base];
  TT.degrees[k] = { cdc: { 2: [...a.two, EVS] }, core: [...new Set([...b.core, ...a.two.filter(x => x !== POEM)])], missing: [] };
  COMMON[k] = a.first; FIRST[k] = [k];
  UNSURE[k] = `BITS hasn’t published the 2+2 list for this semester. This is what’s left after your official semester I package, so match it with yours.${a.at === 'RMIT' ? ' BITS U103 is left out because you took BITS F234.' : ''}`;
}
const charted = (d, y) => (TT.degrees[d]?.cdc[y] || []).includes(EVS);
const INSTITUTE = ['ECON F211', 'MGTS F211', 'BITS F225'], EARLY = ['BITS F111', 'BITS F114', 'MATH F113', 'ME F112', 'CS F111', 'BITS F103'];
const PROJECT = /^[A-Z]+ F(266|366|367|376|377|491)$|^BITS F382$/, THESIS = /^BITS F42[1-4]T$/;   // on the list, but without class hours
const HUEL_NOTE = 'Not in the 2022 humanities list this site uses, so confirm it counts as a HUEL.';
const DEL_NOTE = 'Not in the 2022 DEL list this site uses, so confirm it counts as a DEL.';

/* ---------- time ---------- */
const SLOTS = 12;                                            // two days per 24-bit word
const maskOf = t => { const m = [0, 0, 0]; for (const [d, h] of t) m[d >> 1] |= 1 << ((d & 1) * SLOTS + h - 1); return m; };
const hit = (a, b) => (a[0] & b[0]) | (a[1] & b[1]) | (a[2] & b[2]);
const or = (a, b) => [a[0] | b[0], a[1] | b[1], a[2] | b[2]];
const dayBits = (m, d) => (m[d >> 1] >> ((d & 1) * SLOTS)) & 4095;
for (const c of TT.courses) {
  c.kinds = {};
  for (const s of c.sec) { s.m = maskOf(s.t); (c.kinds[s.n[0]] ||= []).push(s); }
  const { L, T } = c.kinds, key = s => s.t.join(' ');
  // MGTS U102 lists tutorials in the lecture's own hour: they are rooms for one shared slot, not a second class.
  c.shared = !!(L && T && T.every(t => t.t.length && L.some(l => key(l) === key(t))));
}
const sec = (id, n) => byId.get(id).sec.find(s => s.n === n);
const hourText = h => { const f = x => `${(x + 6) % 12 + 1}`; return `${f(h)}:00`; };
const DAY3 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], clk = h => (h + 6) % 12 + 1, ap = h => h < 5 ? 'am' : 'pm';
const span = (a, b) => b === a ? `${clk(a)} ${ap(a)}` : `${clk(a)}${ap(a) === ap(b + 1) ? '' : ' ' + ap(a)}–${clk(b + 1)} ${ap(b + 1)}`;   // one class: "9 am"; a two-hour lab: "1–3 pm"
const at = t => {                                             // [[0,4],[2,4],[4,10]] -> "Mon, Wed 11 am and Fri 5 pm"
  if (!t.length) return 'Time not announced';
  const per = {}; for (const [d, h] of t) (per[d] ||= []).push(h);
  const g = {}; for (const d in per) { const hs = per[d], k = []; for (let i = 0; i < hs.length;) { let j = i; while (hs[j + 1] === hs[j] + 1) j++; k.push(span(hs[i], hs[j])); i = j + 1; } (g[k.join(', ')] ||= []).push(DAY3[d]); }
  return Object.entries(g).map(([k, d]) => `${d.join(', ')} ${k}`).join(' and ');
};
const MON = { '03': 'Mar', '04': 'Apr', '05': 'May' };
const MIDT = { FN1: '9:30–11:00 am', FN2: '11:30 am–1:00 pm', AN1: '2:00–3:30 pm', AN2: '4:00–5:30 pm' }, CMPT = { FN: '8:00–11:00 am', AN: '3:00–6:00 pm' };
const exam = (v, kind) => { if (!v) return null; const [d, s] = v.split(' '), [m, day] = d.split('-'), date = new Date(2027, +m - 1, +day); return { date, day: `${DAYS[(date.getDay() + 6) % 7] || 'Sun'} ${+day} ${MON[m]}`, time: (kind === 'mid' ? MIDT : CMPT)[s], s, key: v }; };

/* ---------- who may take what ---------- */
const same = (a, b) => a === b || (TT.same[a] || []).includes(b);
function cdcs(st) {                                          // [{id}|{any:[ids]}] for this semester
  if (st.year === 1) { const f = FIRST[st.deg]; return f ? [...COMMON[f[0]], ...f.slice(1)].map(id => ({ id })) : []; }
  const y = String(st.year), one = TT.degrees[st.deg]?.cdc || {}, two = st.deg2 && TT.degrees[st.deg2]?.cdc;
  let list;
  if (!two) list = one[y] || [];
  else list = TT.degrees[st.deg + st.deg2]?.cdc[y] || (st.year === 2 ? one[2] : st.year === 3 ? [...(one[3] || []), ...(two[2] || []).filter(x => !INSTITUTE.includes(x) && !x.includes('/') && !EARLY.includes(x))] : st.year === 4 ? two[3] : []) || [];
  if (st.year === 2 && st.deg[0] === 'A' && !list.includes(EVS)) list = [...list, EVS];   // every second-year B.E./B.Pharm. gets EVS
  if (st.year === 2 && !list.some(x => x.includes('/') || x === 'MGTS F211' || x === 'ECON F211')) list = [...list, 'ECON/MGTS F211/F211'];   // POE or POM; M.Sc. Economics and Development Studies have a fixed one
  return list.map(x => x.includes('/') ? { any: ['ECON F211', 'MGTS F211'] } : { id: x }).filter(x => x.any || byId.has(x.id));
}
const missing = st => st.year === 1 ? [] : st.deg[0] === 'D' ? TT.degrees[st.deg].missing.filter(x => +x.split(' ')[1][1] === st.year) : [st.deg, st.deg2].filter(Boolean).flatMap(d => (TT.degrees[d]?.missing || []).filter(() => (st.year === 2) === (d === st.deg)));
/* -> {cat, note} or {no: reason}. Cats: CDC, HUEL, ELEC (OPELs and DELs together), REPEAT */
function classify(c, st) {
  const [pre, num] = c.id.split(' '), newer = c.cod >= 5000, list = cdcs(st), ids = list.flatMap(x => x.any || [x.id]);
  if (st.year === 1) {
    if (!newer) return { no: 'This is for the 2025 batch and earlier.' };
    if (num[0] !== 'U') return { no: 'This is a higher degree course.' };
    if (ids.includes(c.id)) return { cat: 'CDC', note: c.id === 'MATH U113' && FIRST[st.deg]?.[0] === 'eng' ? 'Some first-year lists leave this out for your group. Check yours, and remove it here if you don’t have it.' : undefined };
    if (+num[1] > 2) return { no: 'This is an elective. First-years take the fixed set for their branch.' };
    return { no: 'This isn’t in your branch’s first-year set.' };
  }
  if (newer) return { no: num[0] === 'U' ? 'This is only for the 2026 batch.' : 'Higher degree courses with codes of 5000 and above are only for the 2026 batch.' };
  if (THESIS.test(c.id)) return st.year > 3 ? { cat: 'ELEC', last: true, own: true, heavy: true, note: 'No class hours. It counts towards your creds.' } : { no: 'Thesis is for the final year.' };
  if (/^BITS (F41[23]|G56\dT|G629T|G639)$/.test(c.id)) return { no: pre === 'BITS' && num[0] === 'F' ? 'PS-II is full time, so there’s no timetable to plan.' : 'This is for higher degree students.' };
  if (PROJECT.test(c.id)) return { cat: 'ELEC', last: true, own: [st.deg, st.deg2].some(d => d && PREFIX[d].includes(pre)), heavy: true, note: 'No class hours. You need a professor to guide you, so settle that before you register.' };
  if (ids.includes(c.id)) return { cat: 'CDC', note: c.id === EVS && !charted(st.deg, st.year) ? EVS_NOTE : undefined };
  const twin = ids.find(x => same(x, c.id)); if (twin) return { no: `This is the same course as your CDC, ${twin}.` };
  const degs = [st.deg, st.deg2].filter(Boolean), core = degs.flatMap(d => TT.degrees[d]?.core || []);
  if (EARLY.includes(c.id)) return { cat: 'REPEAT', note: 'A first-year course. Take it only as a repeat.' };
  if (INSTITUTE.includes(c.id)) return { cat: 'REPEAT', note: 'Compulsory once. Skip it if you have already cleared it.' };
  const own = core.find(x => same(x, c.id));
  const away = ABROAD[st.deg];
  if (own && away && !(away.done || []).includes(own) && Object.values(TT.degrees[away.base].cdc).flat().includes(own)) return { no: `In your 2+2 plan this comes later, in the summer term or at ${away.at}.` };
  if (own) {
    const later = [2, 3, 4].some(y => y > st.year && cdcs({ ...st, year: y }).some(x => same(x.id, c.id)));
    return later ? { no: 'This is your own CDC in a later year.' } : { cat: 'REPEAT', note: own === c.id ? 'Your own CDC from another semester. Take it only as a repeat.' : `Same course as your CDC ${own}.` };
  }
  const mine = degs.some(d => PREFIX[d].includes(pre)), listed = degs.some(d => (TT.del[d] || []).includes(c.id));
  if (listed && st.deg[0] === 'D') return { cat: 'ELEC', own: true, note: TT.huel.includes(c.id) ? 'One of your DELs. It’s in the HUEL list too, but it can count only once.' : undefined };
  if (TT.huel.includes(c.id) && !mine) return { cat: 'HUEL' };
  if ((pre === 'HSS' || pre === 'GS') && num[0] === 'F' && !mine) return { cat: 'HUEL', note: HUEL_NOTE };
  const anyCore = Object.entries(TT.degrees).find(([k, v]) => k.length === 2 && k !== away?.base && v.core.includes(c.id) && !INSTITUTE.includes(c.id));
  if (listed) return { cat: 'ELEC', own: true };
  if (mine && (+num[1] >= 3 || num[0] === 'G')) return { cat: 'ELEC', own: true, note: DEL_NOTE };
  if (anyCore) return { cat: 'ELEC', note: `A CDC of ${DEG[anyCore[0]]}. You must have cleared the courses it builds on.`, heavy: true };
  return { cat: 'ELEC' };
}
const cache = new Map();
function catalogue(st) {
  const k = [st.year, st.deg, st.deg2].join(); if (cache.has(k)) return cache.get(k);
  const out = {}; for (const c of TT.courses) out[c.id] = classify(c, st);
  cache.set(k, out); return out;
}

/* ---------- solving ---------- */
function parts(ids, locks = {}) {                            // one entry per choice to make; same-time sections are merged
  const out = [];
  for (const id of ids) {
    const c = byId.get(id), lk = locks[id] || {}, ok = s => !lk[s.n[0]] || lk[s.n[0]] === s.n, add = (opts) => {
      const seen = new Map(); for (const o of opts) { const k = o.m.join(); if (!seen.has(k)) seen.set(k, o); } out.push({ id, opts: [...seen.values()] }); };
    if (c.shared) {
      const o = []; for (const l of c.kinds.L) for (const t of c.kinds.T) if (ok(l) && ok(t) && l.t.join() === t.t.join()) o.push({ m: l.m, pick: { L: l.n, T: t.n } });
      add(o.length ? o : c.kinds.L.filter(ok).flatMap(l => c.kinds.T.filter(ok).map(t => ({ m: or(l.m, t.m), pick: { L: l.n, T: t.n } }))));
    } else for (const k in c.kinds) add(c.kinds[k].filter(ok).map(s => ({ m: s.m, pick: { [k]: s.n } })));
  }
  return out.sort((a, b) => a.opts.length - b.opts.length);
}
const first = (ids, locks, base, cap) => firstOf(parts(ids, locks), base, cap);
function firstOf(ps, base = [0, 0, 0], cap = 60000) {         // any clash-free choice of sections, or null
  const got = []; let n = 0;
  const go = (left, occ) => {
    if (!left.length) return true; if (++n > cap) return false;
    let bi = -1, bo = null;                                   // most constrained choice first
    for (let i = 0; i < left.length; i++) { const o = left[i].opts.filter(x => !hit(x.m, occ)); if (!o.length) return false; if (!bo || o.length < bo.length) { bo = o; bi = i; if (o.length === 1) break; } }
    const p = left[bi], rest = left.filter((_, i) => i !== bi);
    for (const o of bo) { got.push([p.id, o.pick]); if (go(rest, or(occ, o.m))) return true; got.pop(); }
    return false;
  };
  return go(ps, base) ? merge(got) : null;
}
const merge = got => { const r = {}; for (const [id, p] of got) r[id] = { ...r[id], ...p }; return r; };
function cost(m, want) {
  let s = 0;
  for (let d = 0; d < 6; d++) {
    const b = dayBits(m, d); if (!b) continue;
    if (b & 1) s += want.late ? 6 : .5;
    if (d === 5) s += want.sat ? 14 : 2;
    if (want.lunch && (b & 56) === 56) s += 12;              // hours 4, 5 and 6 all taken
    if (want.early && b >> 8) s += 5;                        // anything from hour 9
    let lo = 0, hi = 11, gap = 0; while (!(b >> lo & 1)) lo++; while (!(b >> hi & 1)) hi--;
    for (let h = lo; h < hi; h++) if (!(b >> h & 1)) gap++;
    s += gap * (want.tight ? 2 : .25);
  }
  return s;
}
function arrange(ids, locks = {}, want = {}, keep = 24) {     // good clash-free timetables, best first
  const ps = parts(ids, locks), found = new Map(); let total = 0, seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let pass = 0; pass < 10; pass++) {
    let n = 0; const got = [];
    const order = ps.map(p => ({ ...p, opts: p.opts.map(o => ({ o, r: pass ? rnd() * 8 + cost(o.m, want) : cost(o.m, want) })).sort((a, b) => a.r - b.r).map(x => x.o) }));
    const go = (i, occ) => {
      if (n > 9000) return; n++;
      if (i === order.length) { const k = occ.join(); if (!found.has(k)) { total++; found.set(k, { s: cost(occ, want), p: merge(got) }); if (found.size > 4000) { const e = [...found].sort((a, b) => a[1].s - b[1].s).slice(0, 500); found.clear(); e.forEach(x => found.set(...x)); } } return; }
      for (const o of order[i].opts) if (!hit(o.m, occ)) { got.push([order[i].id, o.pick]); go(i + 1, or(occ, o.m)); got.pop(); if (n > 9000) return; }
    };
    go(0, [0, 0, 0]); if (n <= 9000) break;                  // saw everything
  }
  return [...found.values()].sort((a, b) => a.s - b.s).slice(0, keep).map(x => x.p);
}

/* ---------- clashes ---------- */
const chosen = picks => Object.entries(picks).flatMap(([id, p]) => Object.values(p).filter(Boolean).map(n => ({ id, s: sec(id, n) })));
function clashes(picks) {
  const all = chosen(picks), out = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (!hit(a.s.m, b.s.m)) continue;
    if (a.id === b.id && byId.get(a.id).shared) continue;
    out.push({ a, b, at: a.s.t.filter(x => b.s.t.some(y => x[0] === y[0] && x[1] === y[1])) });
  }
  return out;
}
function examClashes(ids) {
  const out = [];
  for (const k of ['mid', 'cmp']) { const g = {}; for (const id of ids) { const v = byId.get(id)[k]; if (v) (g[v] ||= []).push(id); } for (const v in g) if (g[v].length > 1) out.push({ kind: k, at: v, ids: g[v] }); }
  return out;
}
const busy = picks => chosen(picks).reduce((m, x) => or(m, x.s.m), [0, 0, 0]);
/* What happens if this course joins the list. picks may be partial: only what the student has chosen so far. */
function probe(id, courses, picks) {
  const c = byId.get(id), have = courses.filter(x => x !== id), twin = have.find(x => same(x, id));
  if (twin) return { is: 'same', with: [twin] };
  const exam = have.filter(x => ['mid', 'cmp'].some(k => c[k] && c[k] === byId.get(x)[k])), all = [...have, id];
  if (!exam.length) {
    if (first(all, picks, undefined, 6000)) return { is: 'fits' };
    if (first(all, {}, undefined, 6000)) return { is: 'move', with: have.filter(x => picks[x] && !first([x, id], { [x]: picks[x] })) };
    if (!first(have, {}, undefined, 6000) && have.every(x => first([x, id], { [x]: picks[x] })) && first([id], {}, busy(picks))) return { is: 'fits' };   // the list was already impossible without it
  }
  const time = have.filter(x => !first([x, id]));
  return { is: 'clash', exam, time, with: [...new Set([...exam, ...time])] };
}
function suggest(cat, st, courses, picks, n = 5, skip = []) { // courses of a group that fit as things stand
  const cg = catalogue(st), out = [];
  for (const c of TT.courses) {
    const k = cg[c.id]; if (k.cat !== cat || courses.includes(c.id) || skip.includes(c.id) || k.heavy || probe(c.id, courses, picks).is !== 'fits') continue;
    const h = c.sec[0].t.map(x => x[1]);
    out.push({ c, s: (k.note ? 4 : 0) - (k.own ? 2 : 0) + (h.includes(1) ? 1 : 0) + (h.some(x => x > 8) ? 1 : 0) });
  }
  out.sort((a, b) => a.s - b.s);                             // lead with different time slots, so the choice is a real one
  const seen = new Set(), lead = out.filter(x => { const k = x.c.sec[0].t.join(); return !seen.has(k) && seen.add(k); });
  return [...lead, ...out.filter(x => !lead.includes(x))].slice(0, n).map(x => x.c);
}
/* New timetables that clear every clash, changing as few of the student's choices as possible.
   must = choices that may not move. Parts not chosen yet stay unchosen, but each answer leaves room for them. */
function fixes(courses, picks, must = {}, n = 6, want = {}) {
  const now = {}; for (const id of courses) if (picks[id] || must[id]) now[id] = { ...picks[id], ...must[id] };
  const team = s => new Set(s.i.filter(x => x !== 'To be announced')), ps = [], free = [];
  for (const p of parts(courses, must)) {
    const ks = Object.keys(p.opts[0]?.pick || {}), cur = now[p.id];
    if (!p.opts.length) return [];
    if (!cur || !ks.some(k => cur[k])) { free.push(p); continue; }
    const c = byId.get(p.id), k = ks.includes('T') && c.shared ? 'T' : ks[0], mine = sec(p.id, cur[k] || cur.L), t = team(mine), g = new Map();
    for (const s of c.kinds[k]) {                             // for each time, the best section: the current one, else the same teacher
      if (must[p.id]?.[k] && must[p.id][k] !== s.n) continue;
      const v = s.n === mine.n ? 0 : s.i.some(x => t.has(x)) ? 1 : 1.3, key = s.m.join();
      if (!g.has(key) || g.get(key).v > v) { const pick = { [k]: s.n }; if (c.shared) pick[k === 'T' ? 'L' : 'T'] = c.kinds[k === 'T' ? 'L' : 'T'].find(l => l.t.join() === s.t.join())?.n; g.set(key, { m: s.m, pick, v }); }
    }
    ps.push({ id: p.id, opts: [...g.values()].map(o => ({ ...o, r: o.v + cost(o.m, want) / 100 })).sort((a, b) => a.r - b.r) });
  }
  ps.sort((a, b) => a.opts.length - b.opts.length);
  const roomy = !!first(courses, must), out = [];
  if (!roomy && first(courses)) return [];                   // the choice itself can never fit with this list             // if the courses can never all fit, don't insist on room for the rest
  for (let max = 0; max <= ps.length && out.length < n; max++) {
    const got = []; let steps = 0;
    const go = (i, occ, moved) => {
      if (++steps > 40000 || out.length >= n * 4) return;
      if (i === ps.length) { if (moved === max && (!roomy || firstOf(free, occ, 4000))) out.push({ max, s: got.reduce((a, x) => a + x[2], 0) + cost(occ, want) / 100, picks: merge(got) }); return; }
      for (const o of ps[i].opts) { const m = moved + (o.v ? 1 : 0); if (m > max || hit(o.m, occ)) continue; got.push([ps[i].id, o.pick, o.r]); go(i + 1, or(occ, o.m), m); got.pop(); }
    };
    go(0, [0, 0, 0], 0);
  }
  return out.sort((a, b) => a.max - b.max || a.s - b.s).slice(0, n).map(x => ({ picks: x.picks, moves: Object.keys(x.picks).flatMap(id => Object.keys(x.picks[id]).filter(k => picks[id]?.[k] && picks[id][k] !== x.picks[id][k] && !(byId.get(id).shared && k === 'L')).map(k => ({ id, k, from: picks[id][k], to: x.picks[id][k] }))) }));
}
const noLunch = picks => { const m = chosen(picks).reduce((m, x) => or(m, x.s.m), [0, 0, 0]); return LONG.filter((_, d) => (dayBits(m, d) & 56) === 56); };

root.Engine = { TT, byId, DEG, CODE, ABROAD, FIRST, UNSURE, COMMON, STARTED, KIND, DAYS, LONG, INSTITUTE, sec, at, span, exam, hourText, same, cdcs, missing, classify, catalogue, first, arrange, cost, chosen, clashes, examClashes, probe, suggest, fixes, noLunch, dayBits };
})(typeof window === 'undefined' ? globalThis : window);
