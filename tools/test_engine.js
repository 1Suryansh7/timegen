// node test_engine.js : checks the data and rules without a browser
globalThis.window = globalThis; const path = require('path'); require(path.join(__dirname, '../data.js')); require(path.join(__dirname, '../engine.js'));
const E = globalThis.Engine, { TT, byId } = E, known = {}; let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 25) console.log('FAIL', m); } };
// an overlap check written differently from the engine's, to catch mistakes in either
const naive = picks => { const seen = {}, out = []; for (const id in picks) { const own = new Set(); for (const s of Object.values(picks[id])) for (const [d, h] of byId.get(id).sec.find(x => x.n === s).t) { const k = d + ':' + h; if (seen[k] && !(byId.get(id).shared && own.has(k))) out.push(k); seen[k] = id; own.add(k); } } return out; };
const whole = (picks, ids) => ids.every(id => Object.keys(byId.get(id).kinds).every(k => picks[id]?.[k]));
let seed = 11; const rnd = n => (seed = seed * 16807 % 2147483647) % n;
const random = ids => Object.fromEntries(ids.map(id => { const c = byId.get(id), p = {}; for (const k in c.kinds) p[k] = c.kinds[k][rnd(c.kinds[k].length)].n; if (c.shared) p.L = c.kinds.L.find(l => l.t.join() === E.sec(id, p.T).t.join()).n; return [id, p]; }));
ok(TT.courses.length === 529, 'course count'); ok(TT.courses.filter(c => c.shared).map(c => c.id).join() === 'MGTS U102', 'only MGTS U102 shares its hour');
let fixed = 0, none = 0, slow = 0;
for (const y of [1, 2, 3, 4, 5]) for (const d in E.DEG) for (const d2 of ['', ...(d[0] === 'B' && y > 1 ? Object.keys(E.DEG).filter(x => x[0] === 'A') : [])]) {
  if (y === 1 && !E.FIRST[d]) continue;
  if (E.STARTED[d] > 2027 - y || (d2 && E.STARTED[d2] > 2027 - y)) continue;
  if (E.ABROAD[d2] || (E.ABROAD[d] && y > 2)) continue;       // 2+2 students are abroad from third year
  const st = { year: y, deg: d, deg2: d2 }, tag = `${y} ${d}${d2}`, ids = E.cdcs(st).filter(x => x.any?.[0] !== 'BITS F225').map(x => x.id || x.any[0]), cg = E.catalogue(st), cats = new Set(Object.values(cg).map(v => v.cat).filter(Boolean));
  for (const c of TT.courses) { const k = cg[c.id]; ok(k.no || (y === 1 ? c.cod >= 5000 && k.cat === 'CDC' : c.cod < 5000), tag + ' shows ' + c.id); }
  if (y === 1) ok(![...cats].some(k => ['HUEL', 'ELEC', 'REPEAT'].includes(k)), tag + ' electives visible'); else ok(cats.has('HUEL') && cats.has('ELEC'), tag + ' has no electives');
  if (!ids.length) { ok(y >= 4, tag + ' has no CDCs'); continue; }
  const p = E.first(ids), ex = E.examClashes(ids); if (p) ok(whole(p, ids) && !naive(p).length && !E.clashes(p).length, tag + ' overlap');
  else { const pair = ids.flatMap((a, i) => ids.slice(i + 1).map(b => [a, b])) .find(q => !E.first(q)) || ids.flatMap((a, i) => ids.slice(i + 1).flatMap((b, j) => ids.slice(i + j + 2).map(c => [a, b, c]))).find(q => !E.first(q)); ok(pair, tag + ' called impossible without a clashing pair or three'); (known[pair] ||= []).push(tag); }
  if (ex.length) (known['exam ' + ex[0].ids] ||= []).push(tag);
  if (d2 || !p) continue;
  for (const a of E.arrange(ids, {}, { sat: 1, late: 1 }).slice(0, 5)) ok(!naive(a).length && whole(a, ids), tag + ' arrange');
  for (const k of y === 1 ? [] : ['HUEL', 'ELEC']) for (const c of E.suggest(k, st, ids, p, 3)) { const q = E.first([...ids, c.id], p); ok(q && !naive(q).length && E.examClashes([...ids, c.id]).length <= ex.length, tag + ' bad suggestion ' + c.id); }
  for (let i = 0; i < 6; i++) {                               // a random timetable, one section the student insists on, then repair it
    const r = random(ids), id = ids[rnd(ids.length)], k = Object.keys(r[id])[0], must = { [id]: byId.get(id).shared ? r[id] : { [k]: r[id][k] } }, t = Date.now(), f = E.fixes(ids, r, must); slow = Math.max(slow, Date.now() - t);
    if (!f.length) { none++; ok(!E.first(ids, must), `${tag} gave up on a solvable clash`); continue; }
    fixed++; for (const x of f) ok(!naive(x.picks).length && whole(x.picks, ids) && x.picks[id][k] === r[id][k], tag + ' bad fix'); ok(f.every((x, i) => !i || x.moves.length >= f[i - 1].moves.length), tag + ' fixes out of order');
    if (!naive(r).length) ok(f[0].moves.length === 0, tag + ' changed a clean timetable');
    const parts = ids.flatMap(q => Object.keys(byId.get(q).kinds).filter(z => !(byId.get(q).shared && z === 'L')).map(z => [q, z]));   // is one change really not enough?
    if (f[0].moves.length > 1) ok(!parts.some(([q, z]) => !(q === id && z === k) && byId.get(q).kinds[z].some(s => { const v = { ...r, [q]: { ...r[q], [z]: s.n } }; if (byId.get(q).shared) v[q].L = byId.get(q).kinds.L.find(l => l.t.join() === s.t.join()).n; return !naive(v).length; })), `${tag} changed ${f[0].moves.length} when 1 would do`);
  }
}
for (const d in E.DEG) if (E.STARTED[d] !== 2026) { const l = E.cdcs({ year: 2, deg: d, deg2: '' }), i = l.map(x => x.id || x.any[0]); ok(l.filter(x => x.any?.[0] === 'BITS F225').length === 1 && !l.some(x => x.id === 'BITS F225'), d + ' second year chooses EVS'); if (E.first(i.filter(x => x !== 'BITS F225')) && !E.first(i)) console.log('EVS does not fit with', d); }
for (const d in E.DEG) for (const d2 of ['', ...(d[0] === 'B' ? ['A3', 'A7'] : [])]) if (E.STARTED[d] !== 2026) { const n = E.cdcs({ year: 2, deg: d, deg2: d2 }).filter(x => x.any?.length === 2).length; ok(n === (['B3', 'D2D', 'A4RPI'].includes(d) ? 0 : 1), d + d2 + ' POE or POM choice'); }
for (const y of [1, 3, 4, 5]) for (const d in E.DEG) ok(!E.cdcs({ year: y, deg: d, deg2: '' }).some(x => x.any), `${y} ${d} should not get POE or POM`);
for (const [d, y, want] of [['D2C', 2, 'GS F241,GS F243,GS F244,GS F245,'], ['D2C', 3, 'GS F342,GS F343'], ['D2D', 2, 'MGTS F211,GS F231,GS F233'], ['D2D', 3, 'GS F331,GS F333,GS F334']]) ok(E.cdcs({ year: y, deg: d, deg2: '' }).filter(x => x.any?.[0] !== 'BITS F225').map(x => x.id).join() === want, `${y} ${d} CDCs`);
ok(E.missing({ year: 2, deg: 'D2D', deg2: '' }).join() === 'GS F232,GS F234' && E.missing({ year: 3, deg: 'D2D', deg2: '' }).join() === 'GS F332', 'D2D courses not offered');
// 2+2: the official semester I packages of 31 July 2026 plus our semester II set must make up the whole first-year set, with nothing twice
const PKG = { A3: 'BITS U103,EEE U111,CHEM U101,CHEM U110,MATH U101,PHY U101,PHY U110', A7: 'BITS U103,BIO U101,CHEM U101,CHEM U110,MATH U101,PHY U101,PHY U110' }; PKG.AA = PKG.A3; PKG.A4 = PKG.A7; const RMIT = PKG.A7.replace('BITS U103', 'BITS F234');
const REG = ['CS U111', 'MATH U101', 'BITS U103', 'MGTS U102', 'BITS U104', 'EEE U111'];   // what regular A-branches took in semester I
for (const d in E.ABROAD) {
  const a = E.ABROAD[d], got = (a.at === 'RMIT' ? RMIT : PKG[a.base]).split(','), now = E.cdcs({ year: 1, deg: d, deg2: '' }).map(x => x.id), reg = E.cdcs({ year: 1, deg: a.base, deg2: '' }).map(x => x.id);
  const full = [...new Set([...REG, ...reg, 'PHY U101', 'PHY U110', 'CHEM U101', 'CHEM U110', 'BIO U101', 'BITS U103', 'CS U111', 'BITS U104', 'MGTS U102', 'EEE U111', 'MATH U101'])].sort().join();
  ok(now.every(i => byId.has(i)) && !now.some(i => got.includes(i)) && [...got, ...now].map(i => i === 'BITS F234' ? 'BITS U103' : i).sort().join() === full, d + ' first-year set');
  const two = E.cdcs({ year: 2, deg: d, deg2: '' }).flatMap(x => x.any || [x.id]), cr = two.reduce((n, i) => n + byId.get(i).u, 0) - (two.includes('MGTS F211') ? 3 : 0);
  ok(a.two.every(i => i.includes('/') || two.includes(i)) && two.includes('BITS F225') && cr <= 25, d + ' second-year set');
}
const far = (d, id) => E.catalogue({ year: 2, deg: d, deg2: '' })[id]; ok(far('A7UB', 'CS F241').no && far('A3RPI', 'EEE F243').no && far('AAISU', 'ECE F341').no && far('A3RPI', 'EEE F244').cat === 'REPEAT' && far('A3RPI', 'EEE F341').cat === 'CDC', '2+2 courses done elsewhere');
const al = E.cdcs({ year: 1, deg: 'AL', deg2: '' }).map(x => x.id); ok(al.length === 8 && al.every(i => byId.has(i)) && al.includes('BITS U219'), 'AL first-year set');
ok(E.cdcs({ year: 2, deg: 'B2', deg2: '' }).map(x => x.id || x.any.join('/')).sort().join() === 'BITS F225,CHEM F211,CHEM F241,CHEM F243,CHEM F244,ECON F211/MGTS F211', 'M.Sc. Chemistry second year, from the BITS registration page');
ok(byId.get('CS U111').kinds.P.length === 5 && byId.get('ECE F241').kinds.T.length === 10, 'rows at the foot of a full page');
for (const y of [1, 2, 3, 4, 5]) for (const d of y === 1 ? ['A7', 'AA', 'A7UB'] : y === 5 ? ['B3A7'] : y === 2 ? ['A7', 'AA', 'B3', 'A7UB', 'A2RMIT'] : ['A7', 'AA', 'B3']) { const x = E.catalogue({ year: y, deg: d.slice(0, 2) === 'B3' ? 'B3' : d, deg2: d.slice(2, 4) === 'A7' ? 'A7' : '' }), cp = x['CS F111']; ok(byId.size === TT.courses.length, 'a course is listed twice'); ok(y === 1 ? cp.no : cp.cat === 'REPEAT' && x['CS U111'].no && x['BITS F412'].no && x['BITS G561T'].no && !!x['BITS F421T'].no === y < 4 && x['CS F266'].last && !!x['CS F266'].own === ['A7', 'A7UB', 'B3A7'].includes(d), `Computer Programming, year ${y} ${d}`); }
ok(Object.keys(E.UNSURE).every(d => E.DEG[d] && E.FIRST[d]), 'note for an unknown branch');
console.log('repairs:', fixed, 'solved,', none, 'proven impossible, slowest', slow, 'ms');
const st = { year: 2, deg: 'AA', deg2: '' }, ids = E.cdcs(st).map(x => x.id || x.any[0]); let t0 = Date.now(); const tally = {}, half = Object.fromEntries(ids.slice(0, 3).map(i => [i, { L: 'L1' }]));
for (const c of TT.courses) if (E.catalogue(st)[c.id].cat && !ids.includes(c.id)) { const r = E.probe(c.id, ids, half); tally[r.is] = (tally[r.is] || 0) + 1; ok(r.is === 'fits' || r.with, 'probe without a reason ' + c.id); } console.log('probing every course:', tally, Date.now() - t0, 'ms');
ok(E.at([[0, 4], [2, 4], [4, 10]]) === 'Mon, Wed 11 am and Fri 5 pm' && E.at([[1, 3], [1, 4], [1, 5]]) === 'Tue 10 am–1 pm' && E.at([[4, 6], [4, 7]]) === 'Fri 1–3 pm', 'times: ' + [E.at([[0, 4], [2, 4], [4, 10]]), E.at([[1, 3], [1, 4], [1, 5]]), E.at([[4, 6], [4, 7]])]);
console.log('Clashes between compulsory courses, present in the BITS PDF itself:', Object.keys(known).length); if (process.argv[2] === '-v') for (const k in known) console.log('  ', k, '<-', known[k].join(' ')); console.log(n, 'checks,', bad, 'failed'); process.exit(bad ? 1 : 0);
