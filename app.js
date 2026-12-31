/* The page. All timetable logic lives in engine.js. */
{
const E = Engine, { TT, byId, DEG } = E, $ = id => document.getElementById(id), root = document.documentElement;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const YEARS = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
const WANT = { late: 'No 8 am classes', sat: 'Saturday free', lunch: 'Time for lunch', tight: 'Fewer gaps', early: 'Done by 4 pm' };
const GROUP = { HUEL: ['HUELs', 'Humanities electives. You need 8 creds over your degree.'], ELEC: ['OPELs/DELs', 'Your branch’s own electives come first, then everything open to you.'], REPEAT: ['Repeats', 'Compulsory courses you may still have to clear.'] };
const VIEWS = { build: 'Classes', week: 'My week', exams: 'Exams' };
const HUE = [248, 58, 168, 300, 105, 215, 335, 140, 80, 275], KEY = 'timetable-v1';
let focus = '', prefs = false, S = { year: 0, deg: '', deg2: '', plans: {}, want: { lunch: true } }, undo = null, spin = null, q = '', dq = '', group = 'HUEL', onlyFit = true;

/* ---------- state: courses on the list, sections chosen, and which of those the student chose personally ---------- */
const who = () => ({ year: S.year, deg: S.deg, deg2: S.deg2 }), key = () => [S.year, S.deg, S.deg2].join('-'), plan = () => S.plans[key()];
const cat = id => E.catalogue(who())[id], kinds = id => ['L', 'T', 'P'].filter(k => byId.get(id).kinds[k]), asks = id => kinds(id).filter(k => !(byId.get(id).shared && k === 'L'));
/* BITS codes first-year maths tutorials as P ("Practical"). They are problem-solving classes, so call them tutorials but keep the P code. */
const MATHS = ['MATH U102', 'MATH U112', 'MATH U113', 'MATH U114'], look = (id, k) => k === 'P' && MATHS.includes(id) ? 'T' : k;
const NAME = { L: 'Lecture', T: 'Tutorial', P: 'Lab' }, part = (id, k) => byId.get(id).shared ? 'Class' : cat(id)?.last ? 'Section' : NAME[look(id, k)];
const without = (o, ids) => Object.fromEntries(Object.entries(o).filter(([k]) => !ids.includes(k)));
const own = p => { const o = {}; for (const id in p.mine) for (const k in p.mine[id]) if (p.picks[id]?.[k]) (o[id] ||= {})[k] = p.picks[id][k]; return o; };
const start = () => ({ courses: E.cdcs(who()).filter(x => x.id).map(x => x.id), picks: {}, mine: {}, v: 4, d: TT.date });
/* Lists saved before 31 December 2026 had a wrong or missing course for M.Sc. Biology and Chemistry. Put them right once. */
const mend = p => {
  const v = p.v || 0, to = (l, a, b) => l.includes(b) ? l : l.map(x => x === a ? b : x), bio = S.deg === 'B1', two = S.year === 2; let l = p.courses || [];
  if (v < 1 && bio) l = two ? to(l, 'BIO F242', 'BIO F215') : S.year === 3 ? to(l, 'BIO F215', 'BIO F242') : l;
  if (v < 3 && v !== 1 && S.deg === 'B2' && two && l.length) l = [...l, v ? 'CHEM F244' : 'CHEM F211'];
  if (v < 4 && bio && two) l = l.filter(x => x !== 'BITS F225');
  return l;
};
function tidy(p) {                                            // drop anything this timetable no longer has
  const courses = [...new Set(mend(p))].filter(id => byId.has(id) && cat(id)?.cat), picks = {}, mine = {};
  for (const id of courses) for (const k in p.picks?.[id] || {}) if (byId.get(id).kinds[k]?.some(s => s.n === p.picks[id][k])) { (picks[id] ||= {})[k] = p.picks[id][k]; if (p.mine?.[id]?.[k]) (mine[id] ||= {})[k] = 1; }
  return { courses, picks, mine, off: p.off, noevs: p.noevs, v: 4, d: TT.date };
}
/* A new timetable came out since this student last chose: say which of their classes moved. */
const stale = {}, freshen = () => { const k = key(), p = S.plans[k]; if (p.d !== TT.date && Object.keys(p.picks || {}).length) stale[k] = p; S.plans[k] = tidy(p); };
function news() {
  const p = stale[key()]; if (!p) return; delete stale[key()];
  const l = []; for (const id in p.picks) for (const k in p.picks[id]) { const n = p.picks[id][k]; if (byId.has(id) && TT.moved[id]?.includes(n)) { const s = byId.get(id).sec.find(x => x.n === n); l.push(`<li><b>${esc(byId.get(id).t)}</b><span>${esc(id)} ${n}: ${s ? `now ${E.at(s.t)}` : 'no longer offered, so choose another'}</span></li>`); } }
  ask(`<h2>BITS changed the timetable</h2><p>This site now uses the one from ${TT.date}. ${l.length ? 'These classes of yours moved:' : 'None of your class times moved.'}</p>${l.length ? `<ul class="moves">${l.join('')}</ul>` : ''}<p>Most midsem slots and rooms are different too, so take a new screenshot of your week and exams.</p>`, [['Got it', null, 'main']]);
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
function set(next, msg) { undo = { k: key(), old: plan() }; S.plans[key()] = { ...plan(), ...next }; spin = null; draw(); if (msg) toast(msg, true); }
const units = n => S.year === 1 ? `${n} credit hours` : `${n} cred${n === 1 ? '' : 's'}`;
const LIMIT = 25, total = l => l.reduce((n, id) => n + byId.get(id).u, 0), left = () => S.year === 1 ? Infinity : LIMIT - total(plan().courses);   // creds; first-years are on the new credit-hour system
const fit = id => byId.get(id).u > left() ? { is: 'full' } : E.probe(id, plan().courses, plan().picks);
const tone = id => { const h = HUE[Math.max(0, plan().courses.indexOf(id)) % HUE.length]; return root.dataset.theme === 'dark' ? `--c:oklch(.31 .062 ${h});--d:oklch(.44 .1 ${h});--f:oklch(.95 .03 ${h});--k:oklch(.79 .13 ${h});--o:#121315` : `--c:oklch(.94 .042 ${h});--d:oklch(.84 .095 ${h});--f:oklch(.31 .085 ${h});--k:oklch(.54 .155 ${h});--o:#fff`; };
/* photos from Wikimedia Commons, cropped; their licences ask for credit, which is behind the "Photo credits" link */
const SHOTS = { day: ['JRDkg', 'CC BY-SA 4.0', 'Bits_Clock_tower.jpg', 'The BITS Pilani clock tower above the garden'], night: ['Gorlapraveen123', 'CC BY-SA 4.0', 'BITS_Pilani.jpg', 'Sunrise behind the BITS Pilani clock tower'], flowers: ['Sankhyac', 'CC BY-SA 4.0', 'Clock_Tower,_BITS_Pilani.jpg', 'Red flowers in front of the clock tower'], storm: ['Sanyam.wikime', 'CC BY-SA 4.0', 'Sandstorm,_BITS_Pilani,_Pilani_(Rajasthan).jpg', 'A sandstorm rising behind the clock tower'], dusk: ['Vinwe', 'CC BY-SA 3.0', 'BITS_Clocktower.jpg', 'The clock tower at dusk'] };
const shot = (n, cls) => `<figure class="${cls} ${n}"><img src="img/${n}.jpg" alt="${SHOTS[n][3]}"></figure>`;
for (const c of TT.courses) for (const s of c.sec) { s.i = s.i.map(x => x.replace(/\s*\(…?$/, '…')); if (s.i.length > 1) s.i = s.i.filter(x => x !== 'To be announced'); }
const team = s => s.i.length ? s.i.slice(0, 3).join(', ') + (s.i.length > 3 ? ` +${s.i.length - 3}` : '') : 'Teacher not listed';
const progress = () => { const p = plan(), all = p.courses.flatMap(id => asks(id).map(k => [id, k])); return { all: all.length, got: all.filter(([id, k]) => p.picks[id]?.[k]).length }; };

/* ---------- first page: one question at a time ---------- */
let G = { year: 0, deg: '', deg2: null };
const starts = (d, y) => !(E.STARTED[d] > 2027 - y) && !(E.ABROAD[d] && y > 2) && (y > 1 || !!E.FIRST[d]), short = d => DEG[d].replace('B.E. ', '').replace('Environmental and Sustainability', 'Environmental').replace('Semiconductor and Nanoscience', 'Semiconductor');
function gate() {
  const by = `<p class="maker">Made by ${$('by').innerHTML}</p>`;
  const y = G.year, dual = y > 1 && G.deg[0] === 'B', step = !y ? 1 : !G.deg && !G.far ? 2 : 3, open = t => Object.keys(DEG).filter(d => (t === '2+2') === !!E.ABROAD[d] && (E.ABROAD[d] || t.includes(d[0])) && starts(d, y)).sort((a, b) => (a === 'A5') - (b === 'A5')),   // B.Pharm. goes last
    pill = (l, at) => l.map(d => `<button data-${at}="${d}"><i>${E.CODE(d)}</i><span>${DEG[d].replace(/^(B\.E\.|M\.Sc\.) /, '').replace(' 2+2 with', '')}</span></button>`).join('');
  $('gate').className = `gate s${step}`;
  $('gate').innerHTML = `${shot(step > 1 ? 'flowers' : root.dataset.theme === 'dark' ? 'night' : 'day', 'shot')}<div class="core">${step === 1 ? `<img class="crest" src="img/bits-logo.png" alt="BITS Pilani" width="92" height="92"><h1>Which year are you in?</h1><p class="lead">BITS Pilani, second semester 2026–27</p>${by}<div class="years">${YEARS.map((n, i) => `<button data-year="${i + 1}" aria-label="${n} year">${n}</button>`).join('')}</div>`
    : step === 2 ? `<button class="back" data-back="1">${YEARS[y - 1]} year</button><h1>${y === 5 ? 'Your M.Sc.?' : 'Your branch?'}</h1>${by}${y === 5 ? `<div class="brs">${pill(open('B'), 'deg')}</div>` : `<div class="cols"><section><h2>B.E.</h2>${pill(open('A'), 'deg')}</section><section><h2>M.Sc.</h2>${pill(open('BD'), 'deg')}${y === 1 ? '<p class="soon"><i>D2</i>General Studies is coming once we have its first-year list</p>' : ''}${y < 3 ? '<h2 class="far">2+2</h2><button data-far="1"><span>With a university abroad</span></button>' : ''}</section></div>`}`
    : G.far ? `<button class="back" data-back="2">${YEARS[y - 1]} year</button><h1>Your 2+2?</h1>${by}<div class="brs">${pill(open('2+2'), 'deg')}</div>`
    : `<button class="back" data-back="2">${G.deg} ${short(G.deg)}</button><h1>${y === 5 ? 'Your B.E.?' : 'Doing a dual degree?'}</h1>${by}<div class="brs">${y < 5 ? '<button class="wide" data-deg2="">No, just this one</button>' : ''}${pill(open('A'), 'deg2')}</div>`}
<p class="fine">Not run by or endorsed by BITS Pilani. <button data-credits="1">Photo credits</button></p></div>`;
  pose(); if (step === 3 && !dual && !G.far) enter();
}
const credits = () => ask(`<h2>Photo credits</h2><p>From Wikimedia Commons, cropped to fit.</p><ul class="moves">${Object.values(SHOTS).map(([by, lic, file, what]) => `<li>${what}<span>by <a href="https://commons.wikimedia.org/wiki/File:${file}" target="_blank" rel="noopener">${by}</a>, <a href="https://creativecommons.org/licenses/by-sa/${lic.slice(-3)}/" target="_blank" rel="noopener">${lic}</a></span></li>`).join('')}</ul>`, [['Close', null, 'quiet']]);
function enter() { Object.assign(S, { year: G.year, deg: G.deg, deg2: G.deg2 || '' }); if (plan()) freshen(); else S.plans[key()] = start(); focus = ''; undo = spin = null; q = ''; save(); location.hash = 'build'; }
$('gate').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.credits) return credits(); Lines.nudge();
  if (d.year) G = { year: +d.year, deg: '', deg2: null }; else if (d.far) G.far = true; else if (d.deg) { G.deg = d.deg; if (G.year < 2 || d.deg[0] !== 'B') return enter(); } else if ('deg2' in d) { G.deg2 = d.deg2; return enter(); } else if (d.back === '1') G.year = 0; else G.deg = '', G.far = false;
  gate(); scrollTo(0, 0);
});

/* ---------- background and the progress line under the header ---------- */
function pose() {
  const v = view() && plan(), n = v ? progress() : { got: 0, all: 0 }; Lines.go(.84, v || G.year || innerWidth < 761 ? 0 : 1);
  document.body.classList.toggle('in', !!v); $('done').className = `done${v ? '' : ' off'}`; $('done').firstChild.style.width = n.all ? n.got / n.all * 100 + '%' : 0; $('theme').textContent = root.dataset.theme === 'dark' ? 'Light' : 'Dark'; $('theme').setAttribute('aria-label', `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'} mode`);
}

/* ---------- moving between pages ---------- */
const view = () => location.hash.slice(1) in VIEWS ? location.hash.slice(1) : '';
function route(e) {
  const go = () => { const v = view() && plan(); $('gate').hidden = !!v; $('main').hidden = !v; document.body.classList.remove('peeking'); if (v) { draw(); news(); } else { $('nav').innerHTML = $('me').innerHTML = ''; $('main').innerHTML = ''; G = { year: 0, deg: '', deg2: null }; gate(); } scrollTo(0, 0); };
  if (e && document.startViewTransition && !calm() && !document.hidden) { const t = document.startViewTransition(go); t.ready.catch(() => {}); t.finished.catch(() => {}); } else go();
}

/* ---------- the open course ---------- */
const hits = (id, k, n) => { const p = plan(), c = byId.get(id), mine = { ...p.picks[id], [k]: n }; if (c.shared) mine.L = twin(id, n); const seen = new Set(); for (const x of E.clashes({ ...p.picks, [id]: mine })) for (const [a, b] of [[x.a, x.b], [x.b, x.a]]) if (a.id === id && a.s.n === n) seen.add(`${b.id === id ? 'your ' + part(id, b.s.n[0]).toLowerCase() : b.id} ${b.s.n}`); return [...seen]; };
const twin = (id, n) => byId.get(id).kinds.L.find(l => l.t.join() === E.sec(id, n).t.join())?.n;
/* courses that would be left with no section at all if this one were chosen */
const squeezed = (id, k, n) => {
  const p = plan(), c = byId.get(id), picks = { ...p.picks, [id]: { ...p.picks[id], ...(c.shared ? { T: n, L: twin(id, n) } : { [k]: n }) } }; if (!E.first(p.courses, p.picks) || E.first(p.courses, picks)) return [];
  const l = p.courses.filter(x => x !== id && !complete(x) && !E.first([x, ...p.courses.filter(y => y !== x && complete(y)), ...(complete(id) ? [] : [id])].filter((y, i, a) => a.indexOf(y) === i), picks)); return l.length ? l : ['the rest of your list'];
};
const complete = id => asks(id).every(k => plan().picks[id]?.[k]);
/* sections that meet at the same time share a row: pick the time, then the teacher */
function slots(id, k, list) {
  const p = plan(), by = new Map(); for (const s of list) { const t = cat(id).last ? 'No class hours' : E.at(s.t); by.has(t) ? by.get(t).push(s) : by.set(t, [s]); }
  return [...by].map(([t, l]) => { const bad = hits(id, k, l[0].n), tight = bad.length || p.picks[id]?.[k] === l[0].n ? [] : squeezed(id, k, l[0].n); return `<div class="slot${bad.length ? ' no' : ''}"><div class="when">${t.split(' and ').map(x => `<b>${x}</b>`).join('')}${bad.length ? `<span>Clashes with ${esc(bad.join(', '))}</span>` : tight.length ? `<span>Leaves no room for ${esc(tight.join(', '))}</span>` : ''}</div><div class="who">${l.map(s => `<button class="tile" data-pick="${s.n}" data-id="${esc(id)}" data-k="${k}"${bad.length ? ' data-no="1"' : ''} aria-pressed="${p.picks[id]?.[k] === s.n}"><i>${s.n}</i><span>${esc(team(s))}${s.r ? `<small>Room ${esc(s.r)}</small>` : ''}</span></button>`).join('')}</div></div>`; }).join('');
}
const parts = (id, f) => asks(id).map(k => { let l = byId.get(id).kinds[k]; if (f) l = l.filter(s => s.i.some(t => t.toLowerCase().includes(f))); return l.length ? `<h2>${part(id, k)}${byId.get(id).shared ? '<small>The lecture and tutorial share one hour</small>' : l.length > 1 ? `<small>${l.length} sections${look(id, k) !== k ? ', coded P in the BITS timetable' : ''}</small>` : ''}</h2>${slots(id, k, l)}` : ''; }).join('');
/* choices the student makes: POE or POM, and whether to take EVS now. `off` is where a skip is kept. */
const CHOICE = { '@pair': { name: 'POE or POM', hint: 'Choose one', off: 'off' }, '@evs': { name: 'EVS', hint: 'Take it or skip it', off: 'noevs' } };
const choices = () => E.cdcs(who()).filter(x => x.any && !x.any.some(i => plan().courses.includes(i))).map(x => x.any[0] === 'BITS F225' ? '@evs' : '@pair');
const todo = () => choices().filter(k => !plan()[CHOICE[k].off]), pairOf = () => todo().includes('@pair');
function desk() {
  const p = plan(), f = q.trim().toLowerCase();
  if (f) { const l = p.courses.map(id => [id, parts(id, `${id} ${byId.get(id).t}`.toLowerCase().includes(f) ? '' : f)]).filter(x => x[1]); return `<h1>${l.length ? 'Found on your list' : 'Nothing found'}</h1>${l.length ? '' : `<p class="note">No teacher or course on your list matches that.${S.year === 1 ? '' : ' For other courses, use the add buttons.'}</p>`}${l.map(([id, h]) => `<div style="${tone(id)};margin-top:26px"><p class="code">${esc(id)}, ${esc(byId.get(id).t)}</p>${h}</div>`).join('')}`; }
  if (focus === '@pair') return `<h1>POE or POM?</h1><p class="note">You need to clear one of these two. Skip it if you already have.</p><div class="end">${['ECON F211', 'MGTS F211'].map(i => `<button class="btn main" data-add="${i}">${i === 'ECON F211' ? 'POE' : 'POM'}: ${esc(byId.get(i).t)}</button>`).join('')}<button class="btn quiet" data-skip="@pair">Already cleared</button></div>`;
  if (focus === '@evs') return `<h1>EVS this semester?</h1><p class="note">Environmental Studies (BITS F225, ${units(byId.get('BITS F225').u)}) is compulsory once. Add it if it’s on your list for this semester.</p><div class="end"><button class="btn main" data-add="BITS F225">Add EVS</button><button class="btn quiet" data-skip="@evs">Skip it</button></div>`;
  if (!focus) return S.year === 1 ? '<h1>Your list is empty</h1><p class="note">Add your courses back from the list on the left.</p>' : `<div class="start"><h1>${E.cdcs(who()).length ? 'Your list is empty' : 'Start with an elective'}</h1><p class="note" style="margin:0">${E.cdcs(who()).length ? 'Add a course to begin.' : 'BITS’s chart has no compulsory courses left for you this semester, because it’s kept for PS-II or thesis. If you’re on either full time, you don’t need a timetable.'}</p><button class="btn main" data-side="HUEL">Add a HUEL</button><button class="btn main" data-side="ELEC">Add an OPEL/DEL</button></div>`;
  const id = focus, c = byId.get(id), note = cat(id).note, all = p.courses, next = [...all.slice(all.indexOf(id) + 1), ...all.slice(0, all.indexOf(id))].find(x => !complete(x)) || todo()[0] || '';
  const far = E.ABROAD[S.deg], also = far?.also, tell = S.year === 1 ? E.UNSURE[S.deg] : also && `This semester your 2+2 plan also has ${also}.`;
  return `${tell ? `<p class="unsure">${esc(tell)}</p>` : ''}<div style="${tone(id)}"><div class="head">${far ? `<button class="btn rid" data-drop="${esc(id)}" aria-label="Remove ${esc(c.t)}">Remove</button>` : ''}<p class="code">${esc(id)}${c.u ? `, ${units(c.u)}` : ''}</p><h1>${esc(c.t)}</h1>${note ? `<p class="note">${esc(note)}</p>` : ''}</div>${parts(id)}</div><div class="foot" style="${next && !CHOICE[next] ? tone(next) : ''}">${far ? '<span></span>' : `<button class="btn quiet" data-drop="${esc(id)}">Remove this course</button>`}${next ? `<button class="btn next" data-focus="${esc(next)}">Next: ${CHOICE[next] ? CHOICE[next].name : esc(byId.get(next).t)}</button>` : ''}</div>`;
}
function creds() {                                             // one coloured piece per course, out of 25
  const l = plan().courses, n = total(l), over = n > LIMIT;
  return `<div class="creds${over ? ' over' : ''}"><p><b>${n}</b> of ${LIMIT} creds<span>${over ? `${n - LIMIT} over` : n === LIMIT ? 'Full' : `${LIMIT - n} left`}</span></p><div class="meter" role="meter" aria-label="Creds used" aria-valuemin="0" aria-valuemax="${LIMIT}" aria-valuenow="${n}">${l.map(id => `<i style="${tone(id)};width:${byId.get(id).u / Math.max(LIMIT, n) * 100}%" title="${esc(byId.get(id).t)}, ${units(byId.get(id).u)}"></i>`).join('')}</div>${pairOf() ? LIMIT - n >= 3 ? '<small>Keep 3 for POE or POM</small>' : '<small class="short">Not enough left for POE or POM, which needs 3</small>' : ''}</div>`;
}
function rail() {
  const p = plan(), bad = new Set(E.clashes(p.picks).flatMap(x => [x.a.id, x.b.id])), gone = E.cdcs(who()).filter(x => x.id && !p.courses.includes(x.id)).map(x => x.id), miss = E.missing(who());
  return `<input class="find" id="find" type="search" placeholder="Find a teacher" aria-label="Find a teacher or course on your list" autocomplete="off" value="${esc(q)}"><ul>${p.courses.map(id => { const a = asks(id), n = a.filter(k => p.picks[id]?.[k]).length; return `<li class="${bad.has(id) ? 'hit ' : ''}${n === a.length ? 'full' : ''}" style="${tone(id)}"><button data-focus="${esc(id)}"${focus === id && !q ? ' aria-current="true"' : ''}><b>${esc(byId.get(id).t)}</b><small>${bad.has(id) ? 'Clashing' : n === a.length ? 'Done' : n ? `${n} of ${a.length} chosen` : a.map(k => part(id, k)).join(', ')}</small></button></li>`; }).join('')}${todo().map(k => `<li style="--t:var(--soft)"><button data-focus="${k}"${focus === k ? ' aria-current="true"' : ''}><b>${CHOICE[k].name}</b><small>${CHOICE[k].hint}</small></button></li>`).join('')}</ul>
  <div class="adds">${S.year === 1 ? '' : `${creds()}<button class="plus" data-side="HUEL">Add a HUEL</button><button class="plus" data-side="ELEC">Add an OPEL/DEL</button><button class="plus line" data-side="REPEAT">Repeat a course</button>`}${gone.map(i => `<button class="mini" data-add="${esc(i)}">Add ${esc(i)}</button>`).join('')}${choices().filter(k => plan()[CHOICE[k].off]).map(k => `<button class="mini" data-unskip="${k}">Add ${CHOICE[k].name}</button>`).join('')}${miss.length ? `<p>Your chart also lists ${esc(miss.join(', '))}, which isn’t in this timetable.</p>` : ''}
  <p>${S.year === 1 ? 'The usual set for your branch, worked out from semester I. Match it with your own list.' : `CDCs come from BITS’s ${E.ABROAD[S.deg] ? '2+2 plan' : 'semester charts'}.`} Times, rooms and exams are from BITS’s timetable of ${TT.date}.</p></div>`;
}

/* ---------- builder: timetable ---------- */
function blocks(picks) {
  const bad = new Set(E.clashes(picks).flatMap(x => x.at.flatMap(([d, h]) => [`${x.a.id}${x.a.s.n}${d}-${h}`, `${x.b.id}${x.b.s.n}${d}-${h}`]))), days = [[], [], [], [], [], []];
  for (const { id, s } of E.chosen(picks)) for (let d = 0; d < 6; d++) {
    const hs = s.t.filter(x => x[0] === d).map(x => x[1]).sort((a, b) => a - b);
    for (let i = 0; i < hs.length;) { let j = i; while (hs[j + 1] === hs[j] + 1) j++;
      const same = byId.get(id).shared && days[d].find(b => b.id === id && b.s === hs[i]);
      if (same) { same.ns.push(s.n); same.k = 'L'; } else days[d].push({ id, ns: [s.n], k: s.n[0], sec: s, s: hs[i], n: j - i + 1, bad: hs.slice(i, j + 1).some(h => bad.has(`${id}${s.n}${d}-${h}`)) }); i = j + 1; }
  }
  for (const l of days) {                                      // side by side only where things really overlap
    l.sort((a, b) => a.s - b.s || b.n - a.n); let run = [], end = 0; const close = () => { const w = Math.max(...run.map(b => b.l)) + 1; run.forEach(b => b.w = w); };
    for (const b of l) { if (run.length && b.s >= end) { close(); run = []; end = 0; } let i = 0; while (run.some(x => x.l === i && x.s + x.n > b.s)) i++; b.l = i; run.push(b); end = Math.max(end, b.s + b.n); } if (run.length) close();
  }
  return days;
}
function table(picks, mini, lit) {
  const days = blocks(picks), H = Math.max(10, ...days.flat().map(b => b.s + b.n - 1));
  return `<div class="tt" style="--h:${H}"><div><h3></h3>${Array.from({ length: H }, (_, i) => `<time>${(i + 7) % 12 + 1}${mini ? '' : i < 4 ? ' am' : ' pm'}</time>`).join('')}</div>${days.map((l, d) => `<div><h3>${E.DAYS[d]}</h3><div class="lane" data-day="${d}">${l.map(b => `<${mini ? 'div' : 'button'} class="blk ${look(b.id, b.k)}${b.bad ? ' bad' : ''}${lit && !b.ns.some(n => lit.has(b.id + n)) ? ' dim' : ''}" data-key="${esc(b.id)}${b.k}${d}" data-focus="${esc(b.id)}" style="${tone(b.id)};--s:${b.s};--n:${b.n};--l:${b.l};--w:${b.w}" title="${esc(byId.get(b.id).t)}, ${esc(team(b.sec))}"><b>${esc(b.id)}</b><span>${b.ns.join(' + ')}${b.sec.r ? `, ${esc(b.sec.r)}` : ''}</span></${mini ? 'div' : 'button'}>`).join('')}</div></div>`).join('')}</div>`;
}
function trouble() {
  const { picks, courses } = plan(), pairs = {}, built = new Set(), li = [];
  for (const x of E.clashes(picks)) (pairs[[x.a.id + x.a.s.n, x.b.id + x.b.s.n].sort().join()] ||= x);
  for (const x of Object.values(pairs)) { li.push(`${x.a.id} ${x.a.s.n} and ${x.b.id} ${x.b.s.n} overlap on ${E.at(x.at)}.`); }
  const ex = E.examClashes(courses), list = E.cdcs(who()).map(x => x.id); for (const x of ex) { const e = E.exam(x.at, x.kind); li.push(`${x.ids.join(' and ')} have the same ${x.kind === 'mid' ? 'midsem' : 'compre'} slot, ${e.day}, ${e.time}.`); if (x.ids.every(i => list.includes(i))) x.ids.forEach(i => built.add(i)); }
  for (let i = 0; i < courses.length; i++) for (let j = i + 1; j < courses.length; j++) if (list.includes(courses[i]) && list.includes(courses[j]) && !E.first([courses[i], courses[j]])) { built.add(courses[i]); built.add(courses[j]); }
  return { li, built: [...built], time: Object.keys(pairs).length, exam: ex.length };
}
function side() {
  const p = plan(), n = progress(), t = trouble(), u = p.courses.reduce((s, i) => s + byId.get(i).u, 0), full = n.all && n.got === n.all, soft = [], lunch = E.noLunch(p.picks);
  if (t.built.length) soft.push(`${t.built.join(', ')} clash in BITS’s own timetable, whichever sections you choose. Raise it with AUGSD.`);
  if (left() < 0) soft.push(`${u} creds is over the limit of ${LIMIT}. Remove a course.`); if (lunch.length) soft.push(`No lunch break on ${lunch.join(' or ')}.`);
  if (full) { const on = f => [...new Set(E.chosen(p.picks).flatMap(x => x.s.t.filter(f).map(y => y[0])))].sort().map(d => E.LONG[d]).join(', '), m = [S.want.late && on(y => y[1] === 1) && `8 am classes on ${on(y => y[1] === 1)}`, S.want.sat && on(y => y[0] === 5) && 'Saturday classes', S.want.early && on(y => y[1] > 8) && `classes after 4 pm on ${on(y => y[1] > 8)}`].filter(Boolean); if (m.length) soft.push(`Still has ${m.join(' and ')}. Try another timetable, or change a pick.`); }
  return `${table(p.picks)}<div class="say${t.li.length ? ' bad' : ''}"><b>${t.li.length ? `${t.li.length} clash${t.li.length > 1 ? 'es' : ''} to sort out` : full ? 'All set. Nothing clashes.' : n.got ? 'No clashes so far' : 'Pick a class to begin'}</b>${n.all ? `<span>${n.got} of ${n.all} classes</span>` : ''}</div>
  ${t.li.length || soft.length ? `<div class="why${t.li.length ? '' : ' soft'}">${[...t.li, ...soft].map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}
  ${prefs ? `<div class="wants" aria-label="Preferences">${Object.entries(WANT).map(([k, v]) => `<button data-want="${k}" aria-pressed="${!!S.want[k]}">${v}</button>`).join('')}</div>` : ''}
  <div class="acts">${t.time ? '<button class="btn main" data-repair="1">Fix the clash for me</button>' : full ? '<a class="btn main" href="#week">See my week</a>' : ''}${n.all && !t.time ? `<button class="btn${full ? '' : ' main'}" data-make="1">${full ? 'Show another' : n.got ? 'Fill in the rest' : 'Fill it for me'}</button><button class="btn" data-prefs="1" aria-expanded="${prefs}">Preferences</button>` : ''}${n.got ? '<button class="btn quiet" data-clear="1">Clear</button>' : ''}</div>`;
}

/* ---------- choosing a class ---------- */
function choose(id, k, n) {
  const p = plan(), c = byId.get(id), cur = p.picks[id]?.[k], pair = c.shared ? { T: n, L: twin(id, n) } : { [k]: n }, flag = c.shared ? { T: 1, L: 1 } : { [k]: 1 };
  if (cur === n) { const a = { ...p.picks[id] }, m = { ...p.mine[id] }; for (const j in pair) { delete a[j]; delete m[j]; } return set({ picks: { ...p.picks, [id]: a }, mine: { ...p.mine, [id]: m } }, `${id} ${n} removed`); }
  const picks = { ...p.picks, [id]: { ...p.picks[id], ...pair } }, mine = { ...p.mine, [id]: { ...p.mine[id], ...flag } }, bad = hits(id, k, n);
  const stuck = bad.length ? [] : squeezed(id, k, n);
  if (!bad.length && !stuck.length) {
    const was = complete(id); set({ picks, mine }, `${id} ${n} added`); Lines.nudge();
    if (!was && complete(id) && !q) setTimeout(() => { if (focus !== id || $('dlg').open) return; const l = plan().courses, x = [...l.slice(l.indexOf(id) + 1), ...l].find(y => !complete(y)); if (x) { focus = x; draw(); $('desk').scrollTop = 0; } }, 750);   // finished this course: bring up the next one
    return;
  }
  const title = bad.length ? `${id} ${n} clashes with ${bad.join(' and ')}` : `${id} ${n} leaves no room for ${stuck.join(' and ')}`;
  repair({ title, courses: p.courses, picks, mine, must: { [id]: pair }, keep: `Keep ${id} ${n} anyway`, none: () => {
    const free = c.kinds[k].filter(s => !hits(id, k, s.n).length && !squeezed(id, k, s.n).length);
    return `<p>${stuck.length ? 'No other choice of sections makes space for it.' : 'Nothing else can move out of the way, because those classes have no other slot that works.'}</p>${free.length ? `<h3>${c.shared ? 'Classe' : part(id, k)}s that do fit</h3><div style="${tone(id)}">${slots(id, k, free)}</div>` : ''}`; } });
}
/* Shows a new timetable that clears the clash, with exactly what changes. */
function repair({ title, courses, picks, mine, must = {}, keep, none, msg }) {
  const all = E.fixes(courses, picks, must, 6, S.want); let i = 0;
  const show = () => {
    if (!all.length) return ask(`<h2>${esc(title)}</h2>${none ? none() : '<p>No other set of sections clears this. One of these courses has to go.</p>'}`, [...(keep ? [[keep, () => set({ courses, picks, mine }, 'Added with a clash')]] : []), ['Close', null, 'quiet']]);
    const f = all[i], lit = new Set(f.moves.map(m => m.id + m.to)); for (const id in must) for (const k in must[id]) lit.add(id + must[id][k]);
    ask(`<h2>${esc(title)}</h2><p>${f.moves.length ? `Here’s a timetable that works. It changes ${f.moves.length === 1 ? 'one class' : `${f.moves.length} classes`} and keeps everything else.` : 'This arrangement already works.'}</p><ul class="moves">${f.moves.map(m => { const a = E.sec(m.id, m.from), b = E.sec(m.id, m.to); return `<li style="${tone(m.id)}"><b>${esc(byId.get(m.id).t)}, ${part(m.id, m.k).toLowerCase()}</b><span><s>${m.from}, ${esc(a.i[0] || 'no teacher listed')}, ${E.at(a.t)}</s></span><span>${m.to}, ${esc(b.i[0] || 'no teacher listed')}, ${E.at(b.t)}</span></li>`; }).join('')}</ul>${table(f.picks, true, lit)}`,
      [['Use this timetable', () => { const added = courses.find(x => !plan().courses.includes(x)); if (added) focus = added; set({ courses, picks: f.picks, mine }, msg || 'Clash fixed'); Lines.nudge(); }, 'main'], ...(all.length > 1 ? [[`Show another (${i + 1} of ${all.length})`, () => { i = (i + 1) % all.length; show(); }]] : []), ...(keep ? [[keep, () => set({ courses, picks, mine }, 'Added with a clash'), 'quiet']] : []), ['Cancel', null, 'quiet']]);
  };
  show();
}
function make() {
  const p = plan(), lock = own(p);
  if (!spin) { const l = E.arrange(p.courses, lock, S.want); spin = { l, i: -1 }; }
  if (!spin.l.length) {
    spin = null; const f = E.fixes(p.courses, lock, {}, 6, S.want), never = trouble().built;
    if (never.length || !f.length) return ask(`<h2>These courses can’t all fit</h2><p>${never.length ? `${esc(never.join(', '))} clash in BITS’s own timetable, whichever sections you choose.` : 'No set of sections works for every course on your list.'} Remove one and try again, or pick the classes yourself.</p>`, [['Close', null, 'quiet']]);
    return repair({ title: 'Your picks don’t leave room for the rest', courses: p.courses, picks: lock, mine: p.mine, msg: 'Changed. Now fill in the rest' });
  }
  const now = JSON.stringify(E.chosen(p.picks).map(x => x.id + x.s.t).sort()), s = spin; let t = 0;
  do s.i = (s.i + 1) % s.l.length; while (JSON.stringify(E.chosen(s.l[s.i]).map(x => x.id + x.s.t).sort()) === now && ++t < s.l.length);
  if (t >= s.l.length) return toast(Object.keys(lock).length ? 'That’s the only one that keeps your picks' : 'That’s the only timetable that works');
  set({ picks: s.l[s.i] }, s.l.length > 1 ? `Timetable ${s.i + 1} of ${s.l.length}` : 'Filled in'); spin = s;
}

/* ---------- adding and dropping courses ---------- */
/* over 25 creds: say so, and offer straight swaps that bring it back under and still fit */
function tooMany(id) {
  const p = plan(), c = byId.get(id), n = total(p.courses), swaps = p.courses.filter(x => cat(x).cat !== 'CDC' && n - byId.get(x).u + c.u <= LIMIT && E.probe(id, p.courses.filter(y => y !== x), without(p.picks, [x])).is === 'fits').slice(0, 4);
  $('side').close();
  ask(`<h2>That would be ${n + c.u} creds</h2><p>${esc(c.t)} is ${units(c.u)}, and you have ${left() > 0 ? `only ${left()} left` : 'none left'} out of ${LIMIT}. ${swaps.length ? 'You can swap it for something on your list.' : 'Remove a course first, then add this one.'}</p>`,
    [...swaps.map(x => [`Swap with ${byId.get(x).t} (${units(byId.get(x).u)})`, () => { focus = id; set({ courses: [...p.courses.filter(y => y !== x), id], picks: without(p.picks, [x]), mine: without(p.mine, [x]) }, `${id} added, ${x} dropped`); }]), ['Close', null, 'quiet']]);
}
function add(id, force) {
  if (byId.get(id).u > left()) return tooMany(id);
  const p = plan(), courses = [...p.courses, id], r = force ? { is: 'fits' } : E.probe(id, p.courses, p.picks), c = byId.get(id);
  const done = () => { $('side').close(); focus = id; q = ''; set({ courses }, `${id} added. Now choose your class`); $('desk').scrollTop = 0; };
  if (r.is === 'fits') return done();
  if (r.is === 'move') { $('side').close(); return repair({ title: `${id} fits if something moves`, courses, picks: p.picks, mine: p.mine, msg: `${id} added. Now choose your class` }); }
  const k = cat(id).cat, alt = GROUP[k] && k !== 'REPEAT' ? E.suggest(k, who(), p.courses, p.picks, 5, [id, ...TT.courses.filter(x => x.u > left()).map(x => x.id)]) : [], b = r.with, soft = b.length && b.every(x => cat(x).cat !== 'CDC');
  const why = r.is === 'same' ? [`${b[0]} is the same course under another code. Only one counts.`] : [...r.exam.map(x => { const o = byId.get(x); return `${x} has ${['mid', 'cmp'].filter(j => c[j] && c[j] === o[j]).map(j => { const e = E.exam(c[j], j); return `its ${j === 'mid' ? 'midsem' : 'compre'} at the same time, ${e.day}, ${e.time}`; }).join(', and ')}.`; }), ...r.time.map(x => `${x} is taught at the same time in every section.`)];
  if (!why.length) why.push('Each course fits alone, but no set of sections works for all of them together.');
  $('side').close();
  ask(`<h2>${esc(id)} clashes with ${esc(b.join(' and ') || 'your courses')}</h2><p>${esc(c.t)}</p><div class="why">${why.map(x => `<p>${esc(x)}</p>`).join('')}</div>${alt.length ? `<h3>These ${GROUP[k][0]} fit instead</h3><div class="list" style="overflow:visible">${alt.map(x => item(x.id, { is: 'fits' })).join('')}</div>` : ''}`,
    [...(soft ? [[`Take this and drop ${b.join(' and ')}`, () => { const keep = p.courses.filter(x => !b.includes(x)); focus = id; set({ courses: [...keep, id], picks: without(p.picks, b), mine: without(p.mine, b) }, `${id} added, ${b.join(' and ')} dropped`); }]] : []), ...(r.is === 'same' ? [] : [['Add it anyway', () => add(id, true), 'quiet']]), ['Leave it out', null, 'quiet']]);
}
function drop(id) { const p = plan(); if (focus === id) focus = ''; set({ courses: p.courses.filter(x => x !== id), picks: without(p.picks, [id]), mine: without(p.mine, [id]) }, `${id} taken off your list`); }
function item(id, r) {
  const c = byId.get(id), k = cat(id), l = c.kinds.L || c.sec, t = [...new Set(l.flatMap(s => s.i))].slice(0, 2).join(', ');
  const say = r.is === 'full' ? `Needs ${units(c.u)}, you have ${Math.max(0, left())} left` : r.is === 'fits' ? 'Fits' : r.is === 'move' ? 'Fits if a class moves' : r.is === 'same' ? `Same as ${r.with[0]}` : r.exam?.length && !r.time.length ? `Exam clash with ${r.exam[0]}` : r.with.length ? `Clashes with ${r.with.slice(0, 2).join(' and ')}` : 'Doesn’t fit';
  return `<button data-add="${esc(id)}"><b>${esc(c.t)}</b><span>${c.u ? units(c.u) : ''}</span><span class="w">${esc(id)}, ${l.length > 1 ? `${l.length} lecture slots` : k.last ? 'no class hours' : E.at(l[0].t)}${t ? `, ${esc(t)}` : ''}</span><span class="w st ${r.is}">${esc(say)}</span>${k.note ? `<span class="w">${esc(k.note)}</span>` : ''}</button>`;
}
function drawer() {
  const p = plan(), cg = E.catalogue(who()), w = dq.toLowerCase().split(/\s+/).filter(Boolean), rank = { fits: 0, move: 1, full: 2, clash: 3, same: 4 };
  const match = c => { const h = `${c.id} ${c.id.replace(' ', '')} ${c.t} ${c.sec.flatMap(s => s.i).join(' ')}`.toLowerCase(); return w.every(x => h.includes(x)); };
  const l = TT.courses.filter(c => (w.length ? cg[c.id].cat && cg[c.id].cat !== 'CDC' : cg[c.id].cat === group && (!cg[c.id].last || cg[c.id].own)) && !p.courses.includes(c.id) && match(c)).map(c => ({ c, r: fit(c.id) }));
  const show = l.filter(x => w.length || !onlyFit || x.r.is === 'fits' || x.r.is === 'move').sort((a, b) => (cg[a.c.id].last ? 1 : 0) - (cg[b.c.id].last ? 1 : 0) || rank[a.r.is] - rank[b.r.is] || (cg[b.c.id].own ? 1 : 0) - (cg[a.c.id].own ? 1 : 0) || (cg[a.c.id].heavy ? 1 : 0) - (cg[b.c.id].heavy ? 1 : 0));
  const no = w.length ? TT.courses.filter(c => cg[c.id].no && match(c)).slice(0, 12) : [];
  $('list').innerHTML = show.map(x => item(x.c.id, x.r)).join('') + no.map(c => `<button aria-disabled="true"><b>${esc(c.t)}</b><span></span><span class="w">${esc(c.id)}. ${esc(cg[c.id].no)}</span></button>`).join('') || `<p class="void">${w.length ? 'Nothing matches that this semester.' : left() < 2 ? 'You’ve used your 25 creds. Remove a course to add another.' : 'Nothing here fits right now. Untick the box above to see everything.'}</p>`;
}
function openSide(g) {
  group = g; dq = ''; const d = $('side'), tabs = ['HUEL', 'ELEC', 'REPEAT'];
  d.innerHTML = `<div class="box"><button class="x" data-close="1" aria-label="Close">×</button><h2>Add a course</h2>${`<div class="seg" role="tablist">${tabs.map(t => `<button role="tab" data-group="${t}" aria-selected="${t === g}">${GROUP[t][0]}</button>`).join('')}</div>`}<p class="note" id="about" style="margin-bottom:10px">${GROUP[g][1]}</p><div class="hunt"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4.5 4.5"/></svg><input class="find" id="dq" type="search" placeholder="Search course or teacher" aria-label="Search courses" autocomplete="off"></div><div class="ticks"><label class="tick"><input type="checkbox" id="fit"${onlyFit ? ' checked' : ''}> Only show what fits</label>${S.year > 1 ? `<p class="togo">${left() > 0 ? `${units(left())} left` : 'No creds left'}</p>` : ''}</div><div class="list" id="list"></div></div>`;
  drawer(); if (!d.open) d.showModal();
}
$('side').addEventListener('click', e => { const b = e.target.closest('button'); if (e.target === $('side') || b?.dataset.close) return $('side').close(); if (!b) return; if (b.dataset.group) { group = b.dataset.group; for (const x of $('side').querySelectorAll('[data-group]')) x.setAttribute('aria-selected', x === b); $('about').textContent = GROUP[group][1]; $('dq').value = dq = ''; drawer(); $('list').scrollTop = 0; } else if (b.dataset.add) add(b.dataset.add); });
$('side').addEventListener('input', e => { if (e.target.id === 'dq') { dq = e.target.value.trim(); drawer(); } else if (e.target.id === 'fit') { onlyFit = e.target.checked; drawer(); } });

function ask(html, acts) {
  const d = $('dlg'); d.innerHTML = `<div class="box">${html}<div class="end">${acts.map((a, i) => `<button class="btn ${a[2] || ''}" data-act="${i}">${esc(a[0])}</button>`).join('')}</div></div>`; d.scrollTop = 0;
  d.onclick = e => { const b = e.target.closest('button'); if (e.target === d) return d.close(); if (!b) return; const x = b.dataset; if (x.act) { const f = acts[x.act][1]; if (!/^Show another/.test(acts[x.act][0])) d.close(); f?.(); } else if (x.add) { d.close(); add(x.add); } else if (x.pick) { d.close(); choose(x.id, x.k, x.pick); } };
  if (!d.open) d.showModal();
}

/* ---------- other views ---------- */
const empty = t => `<div class="void"><p>${t}</p><a class="btn main" href="#build">Pick classes</a></div>`;
/* the whole week on one screen, made to be screenshotted: the grid, then every course with its sections */
function sheet(days) {
  const all = days.flat(), from = Math.min(...all.map(b => b.s)), to = Math.max(...all.map(b => b.s + b.n)), use = days[5].length ? 6 : 5, at = (c, r, n) => `grid-area:${r}/${c}/span ${n}`;
  return `<div class="sheet" style="--d:${use};--r:${to - from}">${days.slice(0, use).map((_, d) => `<h2 style="${at(d + 2, 1, 1)}"><span>${E.LONG[d]}</span><span>${E.DAYS[d]}</span></h2>`).join('')}${Array.from({ length: to - from }, (_, i) => `<time style="${at(1, i + 2, 1)}">${(i + from + 6) % 12 + 1}<span>${i + from < 5 ? ' am' : ' pm'}</span></time><hr style="grid-area:${i + 2}/2/auto/-1">`).join('')}${days.slice(0, use).flatMap((l, d) => l.map(b => `<div class="cell ${look(b.id, b.k)}${b.bad ? ' bad' : ''}" style="${tone(b.id)};${at(d + 2, b.s - from + 2, b.n)};width:calc(${100 / b.w}% - 4px);margin-left:calc(${100 / b.w * b.l}% + 2px)"><div><b>${esc(byId.get(b.id).t)}</b><i>${esc(b.id)}</i><span>${b.ns.join(' + ')}${b.sec.r ? `, ${esc(b.sec.r)}` : ''}</span><small>${esc(team(b.sec))}</small></div></div>`)).join('')}</div>`;
}
const chosen = id => kinds(id).map(k => plan().picks[id]?.[k]).filter(Boolean).join(' ');
const lead = id => { const k = kinds(id).find(k => plan().picks[id]?.[k]); return k ? team(E.sec(id, plan().picks[id][k])) : ''; };
function week() {
  const p = plan(), days = blocks(p.picks), n = progress(); if (!n.got) return `<div class="page">${shot('storm', 'banner')}<h1>My week</h1><div class="big">${empty('You haven’t picked any classes yet.')}</div></div>`;
  return `<div class="page wk"><header>${shot('storm', 'sky')}<div><h1>My week</h1><p>${E.clashes(p.picks).length ? 'Classes outlined in red clash' : n.got < n.all ? `${n.all - n.got} classes still to choose` : `${YEARS[S.year - 1]} year ${E.CODE(S.deg)}${E.ABROAD[S.deg] ? ' 2+2' : ''}${S.deg2 ? ` + ${S.deg2}` : ''}, semester II 2026–27`}</p></div><button class="btn noprint" data-print="1">Print</button></header>
  ${sheet(days)}<ul class="secs${p.courses.length > 6 ? ' many' : ''}">${p.courses.map(id => `<li style="${tone(id)}"><b>${esc(byId.get(id).t)}</b><span>${esc(id)}</span><i>${chosen(id) || 'Not chosen'}</i>${lead(id) ? `<small>${esc(lead(id))}</small>` : ''}</li>`).join('')}</ul></div>
  <div class="page daily noprint"><h2>Day by day</h2><div class="days">${days.map((l, d) => l.length ? `<section><h2>${E.LONG[d]}</h2><ul>${l.map(b => `<li style="${tone(b.id)}"><time>${E.span(b.s, b.s + b.n - 1)}</time><div><b>${esc(byId.get(b.id).t)}</b><span>${b.bad ? 'Clash. ' : ''}${esc(b.id)} ${b.ns.join(' + ')}, ${part(b.id, b.k).toLowerCase()}${b.sec.r ? `, room ${esc(b.sec.r)}` : ''}</span><span>${esc(team(b.sec))}</span></div></li>`).join('')}</ul></section>` : '').join('')}</div></div>`;
}
/* from BITS's academic calendar 2026-27 */
const DATES = [['Wed 6 Jan', 'Registration'], ['Thu 7 Jan', 'Classes begin'], ['Sat 23 Jan', 'Last date to substitute courses'], ['Thu 25 Feb', 'Last date to withdraw from courses (tentative)'], ['8–15 Mar', 'Midsems'], ['Thu 29 Apr', 'Last day of classes'], ['3–18 May', 'Compres']];
function exams() {
  const ids = plan().courses; if (!ids.length) return `<div class="page">${shot('dusk', 'banner')}<h1>Exams</h1><div class="big">${empty('Add courses to see their exams.')}</div></div>`;
  const at = v => { const [d, s] = v.split(' '); return d + (s[0] === 'F' ? 0 : 1) + (s[2] || 0); }, odd = ids.filter(i => { const { mid, cmp } = byId.get(i); return mid && (mid < '03-08' || mid > '03-16') || cmp > '05-19'; });
  const one = k => { const v = i => byId.get(i)[k], l = ids.filter(v).sort((a, b) => at(v(a)) < at(v(b)) ? -1 : 1), none = ids.filter(i => !v(i)); return `<section><h2>${k === 'mid' ? 'Midsems' : 'Compres'}</h2><ul>${l.map(i => { const e = E.exam(v(i), k), bad = l.filter(j => j !== i && v(j) === v(i)), two = l.some(j => j !== i && v(j).slice(0, 5) === v(i).slice(0, 5)); return `<li class="${bad.length ? 'bad' : ''}" style="${tone(i)}"><b>${e.day}</b><div>${esc(byId.get(i).t)}<span>${esc(i)}, ${e.time}</span>${bad.length ? `<span class="hit">Same slot as ${esc(bad.join(', '))}</span>` : two ? '<span>Two exams this day</span>' : ''}</div></li>`; }).join('')}</ul>${none.length ? `<p class="note" style="margin-top:8px">No date listed for ${esc(none.join(', '))}. Lab exam dates come from the instructor.</p>` : ''}</section>`; };
  return `<div class="page">${shot('dusk', 'banner')}<h1>Exams</h1><p>Slots belong to the course, so changing sections won’t move them.</p><div class="big"><div class="exams">${one('mid')}${one('cmp')}<section><h2>Dates to know</h2><ul>${DATES.map(([d, t]) => `<li><b>${d}</b><div>${t}</div></li>`).join('')}</ul></section></div>${odd.length ? `<p class="note" style="margin-top:22px">${esc(odd.join(' and '))} ${odd.length > 1 ? 'have exams' : 'has an exam'} outside BITS’s own exam dates (midsems 8 to 15 March, compres up to 18 May). That’s what the timetable says, so watch for a correction.</p>` : ''}</div></div>`;
}
/* ---------- drawing ---------- */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function draw() {
  const v = view() || 'build', p = plan(), was = {}; for (const b of document.querySelectorAll('.plan .blk')) was[b.dataset.key] = b.getBoundingClientRect();
  if (CHOICE[focus] ? !todo().includes(focus) : !p.courses.includes(focus)) focus = p.courses.find(x => !complete(x)) || todo()[0] || p.courses[0] || '';
  $('me').textContent = `${YEARS[S.year - 1]} year, ${E.CODE(S.deg)} ${short(S.deg)}${S.deg2 ? ` and ${S.deg2} ${short(S.deg2)}` : ''}`; $('me').title = 'Change year or branch';
  $('nav').innerHTML = Object.entries(VIEWS).map(([k, t]) => `<a href="#${k}"${k === v ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  if (v === 'build') {
    if (!$('desk')) $('main').innerHTML = '<div class="build"><aside class="rail" id="rail" aria-label="Your courses"></aside><section class="desk" id="desk"></section><aside class="plan" id="plan" aria-label="Your timetable"></aside></div><button class="btn main peek" id="peek"></button>';
    list(); $('plan').innerHTML = side(); peek(); let i = 0;
    for (const b of document.querySelectorAll('.plan .blk')) { const o = was[b.dataset.key], r = b.getBoundingClientRect(); if (!o || !o.width) { b.style.animationDelay = Math.min(i++ * 26, 420) + 'ms'; continue; } b.style.animation = 'none'; const x = o.left - r.left, y = o.top - r.top; if ((x || y) && !calm() && Math.abs(y) < 800) b.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.75,.2,1)' }); }
  } else $('main').innerHTML = { week, exams }[v]();
  Lines.redraw(); pose(); save();
}
function list() {                                              // left two panes, keeping the cursor and scroll where they were
  const typing = document.activeElement?.id === 'find', at = typing && $('find').selectionStart, old = $('rail').querySelector('ul'), y = old?.scrollTop || 0, x = old?.scrollLeft || 0;
  $('rail').innerHTML = rail(); $('desk').innerHTML = desk(); const ul = $('rail').querySelector('ul'), on = ul.querySelector('[aria-current]')?.parentElement; ul.scrollTop = y; ul.scrollLeft = x;
  if (on) { const a = ul.getBoundingClientRect(), c = on.getBoundingClientRect(); if (c.top < a.top) ul.scrollTop += c.top - a.top; else if (c.bottom > a.bottom) ul.scrollTop += c.bottom - a.bottom; if (c.left < a.left) ul.scrollLeft += c.left - a.left - 18; else if (c.right > a.right) ul.scrollLeft += c.right - a.right + 18; } if (typing) { $('find').focus(); $('find').setSelectionRange(at, at); }
}
const peek = () => { const n = progress(); if ($('peek')) $('peek').textContent = document.body.classList.contains('peeking') ? 'Back to courses' : `Timetable, ${n.got} of ${n.all}`; };
let timer; function toast(msg, can) { const t = $('toast'); t.innerHTML = `<span>${esc(msg)}</span>${can && undo ? '<button id="undo">Undo</button>' : ''}`; t.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 4000); }
/* point at a class and see where it would land before choosing it */
function ghost(b) {
  document.querySelectorAll('.ghost').forEach(x => x.remove()); if (!b || b.getAttribute('aria-pressed') === 'true') return; const { id, k, pick } = b.dataset, s = E.sec(id, pick), no = !!b.dataset.no;
  for (const [d, l] of blocks({ [id]: { [k]: pick } }).entries()) for (const x of l) document.querySelector(`.plan [data-day="${d}"]`)?.insertAdjacentHTML('beforeend', `<div class="blk ghost${no ? ' no' : ''}" style="${tone(id)};--s:${x.s};--n:${x.n};--l:0;--w:1"><b>${esc(id)}</b><span>${s.n}</span></div>`);
}

/* ---------- events ---------- */
$('main').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (b.id === 'peek') { document.body.classList.toggle('peeking'); peek(); pose(); }
  else if (d.pick) choose(d.id, d.k, d.pick);
  else if (d.focus) { focus = d.focus; q = ''; document.body.classList.remove('peeking'); list(); peek(); pose(); $('desk').scrollTop = 0; if (innerWidth < 1181) $('desk').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); }
  else if (d.skip) set({ [CHOICE[d.skip].off]: 1 }, `${CHOICE[d.skip].name} skipped`); else if (d.unskip) { focus = d.unskip; set({ [CHOICE[d.unskip].off]: 0 }); }
  else if (d.prefs) { prefs = !prefs; $('plan').innerHTML = side(); document.querySelectorAll('.plan .blk').forEach(x => x.style.animation = 'none'); }
  else if (d.want) { S.want[d.want] = !S.want[d.want]; spin = null; b.setAttribute('aria-pressed', S.want[d.want]); save(); }
  else if (d.make) make(); else if (d.add) add(d.add); else if (d.drop) drop(d.drop); else if (d.side) openSide(d.side); else if (d.print) print();
  else if (d.clear) set({ picks: {}, mine: {} }, 'All classes cleared');
  else if (d.repair) { const p = plan(); repair({ title: 'Here’s how to fix it', courses: p.courses, picks: p.picks, mine: p.mine }); }
});
$('main').addEventListener('input', e => { if (e.target.id === 'find') { q = e.target.value; list(); } });
for (const ev of ['mouseover', 'focusin']) $('main').addEventListener(ev, e => { const t = e.target.closest('.tile'); if (t) ghost(t); });
for (const ev of ['mouseout', 'focusout']) $('main').addEventListener(ev, e => { if (e.target.closest('.tile') && !e.relatedTarget?.closest?.('.tile')) ghost(); });
$('toast').addEventListener('click', e => { if (e.target.id === 'undo' && undo) { S.plans[undo.k] = undo.old; undo = spin = null; $('toast').classList.remove('on'); draw(); } });
$('theme').onclick = () => { const t = root.dataset.theme === 'dark' ? 'light' : 'dark'; root.dataset.theme = t; try { localStorage.setItem('timetable-theme', t); } catch {} Lines.redraw(); if (plan() && view()) draw(); else gate(); };
addEventListener('hashchange', route);
document.querySelector('.logo').addEventListener('click', () => { if (!$('gate').hidden) { G = { year: 0, deg: '', deg2: null }; gate(); } });

try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && DEG[o.deg]) { S = { ...S, ...o }; if (plan()) freshen(); } } catch {}
route();
}
