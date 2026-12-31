"""Read a BITS Pilani timetable PDF and write ../data.js for the website.
Usage: python build_data.py "Timetable.pdf" "31 December 2026"   (the date the site shows for it)
Needs: pip install pymupdf"""
import json, os, re, sys
from collections import Counter
import fitz

here = os.path.dirname(os.path.abspath(__file__))
doc = fitz.open(sys.argv[1])
cur = json.load(open(os.path.join(here, 'curriculum.json'), encoding='utf-8'))
COLS = [(41, 72, 'cod'), (72, 133, 'no'), (133, 296, 'title'), (296, 324, 'L'), (324, 346, 'P'), (346, 360, 'T'), (360, 374, 'S'),
        (374, 396, 'U'), (396, 432, 'sec'), (432, 567, 'ins'), (567, 621, 'room'), (621, 693, 'dh'), (693, 752, 'mid'), (752, 801, 'cmp')]
DAY = {'M': 0, 'T': 1, 'W': 2, 'Th': 3, 'F': 4, 'S': 5}
problems = []

def rows():
    """Rows follow the drawn cell borders, because a wrapped cell spills above and below its neighbours."""
    for pn, p in enumerate(doc):
        if 'COURSEWISE TIMETABLE' not in p.get_text() or 'INSTRUCTOR-IN-CHARGE' not in p.get_text(): continue
        spans = sorted({(round(r.y0, 1), round(r.y1, 1)) for r in (x['rect'] for x in p.get_drawings())
                        if r.width < 1 and 5 < r.height < 100 and abs(r.x0 - 396) < 2 and r.y0 > 139})
        every = [w for w in p.get_text('words') if (w[1] + w[3]) / 2 >= 139]
        foot = [w[1] for w in every if w[4].startswith('Note:')]     # full pages run lower than others, so find the footer note instead of cutting at a fixed height
        words = [w for w in every if not any(abs(w[1] - y) < 3 for y in foot)]
        used = 0
        for y0, y1 in spans:
            r = sorted((w for w in words if y0 - .2 <= (w[1] + w[3]) / 2 < y1 + .05), key=lambda w: (round(w[1] / 5), w[0]))
            used += len(r)
            c = {}
            for w in r:
                name = next((n for a, b, n in COLS if a - 1 <= w[0] + .5 < b), None)
                if name: c.setdefault(name, []).append(w[4])
                else: problems.append(f'p{pn+1}: stray word {w[4]}')
            if c: yield pn + 1, {k: ' '.join(v) for k, v in c.items()}
        if used != len(words): problems.append(f'p{pn+1}: {len(words)-used} words outside the table')

def slots(text):
    """'M W 4 F 10' -> [[0,4],[2,4],[4,10]]"""
    out, days, seen = [], [], False
    for tok in text.split():
        if tok in DAY:
            if seen: days, seen = [], False
            days.append(DAY[tok])
        elif tok.isdigit() and 1 <= int(tok) <= 12 and days:
            seen = True; out += [[d, int(tok)] for d in days]
        else: problems.append(f'odd hours: {text}')
    return sorted(out)

SMALL = {'and', 'of', 'to', 'for', 'in', 'on', 'the', 'an', 'a', 'with', 'from'}
KEEP = {'AI', 'CAD', 'IC', 'DSP', 'FPGA', 'FEM', 'VLSI', 'MEMS', 'IPR', 'FB', 'II', 'III', 'IV', 'I', 'CDC', 'SC', 'CHE'}
FIX = {'CHE F266': 'Study Project', 'HSS F381': 'Environmental Sustainability Ventures', 'MPBA G523': 'IT Project Management', 'PHA G540': 'Modern Pharmaceutical Analytical Techniques', 'EEE G523': 'Processor Architecture and Design', 'BITS F364': 'Human Computer Interaction', 'ECE F344': 'Information Theory and Coding', 'GS F331': 'Techniques in Social Research', 'HSS F329': 'Musicology: An Introduction', 'GS F343': 'Short Film and Video Production',
       'PHA F215': 'Introduction to Molecular Biology and Immunology', 'CHE F243': 'Material Science and Engineering', 'CHE F421': 'Biochemical Engineering', 'CE F415': 'Design of Prestressed Concrete Structures', 'PHY G514': 'Quantum Theory and Applications', 'PHY G515': 'Condensed Matter Physics I',
       'MAC F242': 'Data Structures and Algorithms', 'MATH F422': 'Numerical Methods for Partial Differential Equations', 'BITS U104': 'Foundations of Measurement and Experimentation', 'CHEM U101': 'Atomic Structure, Bonding and Spectroscopy', 'BITS U103': 'Engineering Design and Prototyping',
       'MATH U102': 'Ordinary Differential Equations and Linear Algebra', 'MATH U112': 'Essential Multivariable Calculus and Differential Equations', 'MATH U114': 'Essential Probability and Statistics',
       'CS U141': 'Discrete Structures for Computer Science', 'CS U111': 'Computational Thinking and Programming', 'BIO U141': 'Ecology, Evolution and Environmental Sustainability',
       'CE U141': 'Geomatics and Digital Mapping Technology', 'CHEM U102': 'Structure and Reactivity of Molecules', 'CHEM U141': 'Fundamentals of Inorganic Chemistry', 'CHE U140': 'Process Calculations and Thermodynamics',
       'BIO U101': 'Introduction to Biological Sciences', 'PHY U141': 'Mathematical and Computational Methods in Physics', 'MGTS U123': 'Foundations of Business Analytics', 'HSS U140': 'AI and Society',
       'MGTS U102': 'Innovation and Design Thinking', 'PHA U214': 'Anatomy, Physiology and Hygiene', 'PHY F244': 'Modern Physics Laboratory',
       'ENVS F221': 'Water and Waste Water Treatment', 'ENVS F222': 'Transport Phenomena for Environmental Systems', 'ENVS F223': 'Materials Science and Engineering for Sustainability', 'ENVS F224': 'Sampling and Analysis Techniques for Pollutants',
       'SNS F243': 'Materials and Nanoscale Characterization', 'SNS F244': 'Nanomaterials Synthesis and Characterization Lab', 'MAC F243': 'Numerical Optimization', 'MAC F244': 'Stochastic Calculus and Applications to Finance',
       'MAC F342': 'Computational Partial Differential Equations', 'MAC F411': 'Computation of Option Pricing Models', 'BITS F471': 'Introduction to Large Language Models', 'CS F441': 'Selected Topics from Computer Science',
       'EEE F314': 'FPGA Based System Design', 'EEE F439': 'Communication and Computing for Drones', 'CE F331': 'In-situ Test Methods in Geotechnical Engineering', 'BITS F241': 'Systems Engineering Principles',
       'CS F435': 'Cyber Security Analysis and Forensics', 'BITS F429': 'Nanotechnology for Renewable Energy and Environment', 'CS F425': 'Deep Learning', 'BITS F418': 'Introduction to Biomedical Engineering',
       'CS F241': 'Microprocessors and Interfacing', 'CS F364': 'Design and Analysis of Algorithms', 'BIO F315': 'Applied Nutrition and Nutraceuticals', 'BITS F314': 'Game Theory and its Applications',
       'ME F434': 'Digital Twins in Mechanical Engineering', 'MF F220': 'Metrology and Quality Assurance', 'MF F317': 'Computer Aided Design and Manufacturing', 'MF F318': 'Non Traditional Manufacturing Processes',
       'EEE F477': 'Modeling of Field-Effect Nano Devices', 'EEE F419': 'Flexible and Stretchable Electronics', 'EEE F424': 'Smart Grid for Sustainable Energy', 'INSTR F424': 'Smart Grid for Sustainable Energy',
       'EEE F216': 'Electronic Device Simulation Laboratory', 'INSTR F216': 'Electronic Device Simulation Laboratory', 'MATH F315': 'Introduction to Statistical Inference', 'MGTS F314': 'Essentials of Financial Management',
       'BITS F225': 'Environmental Studies', 'MATH F424': 'Applied Stochastic Processes', 'PHA F418': 'Biopharmaceutics and Pharmacokinetics', 'ECON F211': 'Principles of Economics', 'CHE F315': 'Machine Learning for Chemical Engineers', 'MAC F341': 'Design and Analysis of Algorithms', 'PHA F316': 'Pharmaceutical Regulatory Sciences',
       'ECON F212': 'Fundamentals of Finance and Accounting', 'FIN F212': 'Fundamentals of Finance and Accounting', 'FIN F311': 'Derivatives and Risk Management', 'FIN F313': 'Security Analysis and Portfolio Management', 'ECON F355': 'Business Analysis and Valuation', 'ECON F414': 'Creating and Leading Entrepreneurial Organizations', 'GS F342': 'Computer Mediated Communication', 'GS F334': 'Global Business Technology and Knowledge Sharing'}

def nice(s):
    out = []
    for i, w in enumerate(s.replace('−', '-').split()):
        w = {'&': 'and', 'INTRO': 'Introduction', 'ENGG': 'Engineering', 'SOCEITY': 'Society'}.get(w, w)
        if w.upper() in KEEP: out.append(w.upper())
        elif i and w.lower() in SMALL: out.append(w.lower())
        else: out.append('-'.join(p[:1].upper() + p[1:].lower() for p in w.split('-')))
    return ' '.join(out)

def person(s):
    s = re.sub(r'\(RS\)', '', s).strip()
    s = re.sub(r'\s*\.\.$|\.\.\s*\(?$|\.\.', '…', s).strip()
    if s.lower().startswith(('to be announced', 'tba')): return 'To be announced'
    return ' '.join(p if len(p) == 1 else p[:1].upper() + p[1:].lower() if p.isupper() else p for p in s.split())

courses, c, sec = [], None, None
for pg, r in rows():
    if 'cod' in r:
        c = {'id': r['no'], 'cod': int(r['cod']), 'raw': r.get('title', ''), 'u': float(r['U']) if r.get('U', '-') != '-' else 0, 'ltp': [r.get(k, '-') for k in 'LPT'], 'mid': None, 'cmp': None, 'sec': []}
        courses.append(c); sec = None
    if 'sec' in r:
        sec = {'n': r['sec'], 'i': [], 'r': '', 't': []}; c['sec'].append(sec)
    if sec is None: problems.append(f'p{pg}: row without a section {r}'); continue
    if 'ins' in r:
        p = person(r['ins'])
        if p and p not in sec['i']: sec['i'].append(p)
    if 'room' in r: sec['r'] = r['room']
    if 'dh' in r: sec['t'] = slots(r['dh'])
    for k in ('mid', 'cmp'):
        if k in r:
            d, s = r[k].split()
            v = f"{d[3:]}-{d[:2]} {s}"
            if c[k] and c[k] != v: problems.append(f"{c['id']}: two {k} dates")
            c[k] = v
# A higher degree course can be listed twice: once for the 2025 batch and earlier, once (com code 5000 and up) in the new credit hours for the 2026 batch.
# This site is for first degree students, so keep the earlier one, under whichever title is spelled out better.
for c in [c for c in courses if c['cod'] >= 5000]:
    old = next((x for x in courses if x['id'] == c['id'] and x['cod'] < 5000), None)
    if old: old['raw'] = max(old['raw'], c['raw'], key=len); courses.remove(c)
for c in courses:
    c['u'] = int(c['u']) if c['u'] == int(c['u']) else c['u']
    c['t'] = FIX.get(c['id']) or (nice(cur['titles'][c['id']]) if c['id'] in cur['titles'] else nice(c['raw']))
    del c['raw']

ids = {c['id'] for c in courses}
# Same course under two names: the PDF's own equivalents list, plus identical titles in this timetable.
same = {}
def join(group):
    g = sorted({x for x in group if x in ids})
    for a in g:
        for b in g:
            if a != b: same.setdefault(a, set()).add(b)
for p in doc:
    if 'EQUIVALENT' in p.get_text() and 'COURSEWISE TIMETABLE' not in p.get_text():
        for tab in p.find_tables().tables:
            for row in tab.extract():
                join(re.findall(r'\b[A-Z]{2,5} [FGU]\d{3}\b', ' | '.join(' '.join((x or '').split()) for x in row)))
by = {}
for c in courses:
    if c['id'].split()[1][0] == 'F' and any(s['t'] for s in c['sec']): by.setdefault(c['t'].lower(), []).append(c['id'])
for g in by.values(): join(g)

deg = {}
for k, v in cur['cdc'].items():
    deg[k] = {'cdc': {y: [x for x in v.get(s, []) if x in ids or '/' in x] for y, s in (('2', '2-2'), ('3', '3-2'), ('4', '4-2')) if v.get(s)},
              'missing': [x for s in ('2-2', '3-2', '4-2') for x in v.get(s, []) if '/' not in x and x not in ids],
              'core': sorted({x for s in v for x in v[s] if x in ids})}
# Which sections moved since the timetable before this one, so the site can tell students who already chose them.
out = os.path.join(here, '..', 'data.js')
prev = json.loads(open(out, encoding='utf-8').read().strip()[len('window.TT='):].rstrip(';')) if os.path.exists(out) else {'courses': []}
moved = prev.get('moved', {})
if prev.get('source') != os.path.basename(sys.argv[1]):
    now, moved = {c['id']: {s['n']: s['t'] for s in c['sec']} for c in courses}, {}
    for c in prev['courses']:
        l = [s['n'] for s in c['sec'] if now.get(c['id'], {}).get(s['n']) != s['t']]
        if l: moved[c['id']] = l
data = {'source': os.path.basename(sys.argv[1]), 'date': sys.argv[2], 'moved': moved, 'courses': courses, 'degrees': deg,
        'del': {k: [x for x in v if x in ids] for k, v in cur['del'].items()}, 'huel': [x for x in cur['huel'] if x in ids],
        'same': {k: sorted(v) for k, v in same.items()}}
open(out, 'w', encoding='utf-8').write('window.TT=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(courses), 'courses', sum(len(c['sec']) for c in courses), 'sections; problems:', problems or 'none')
print('no time given:', [(c['id'], s['n']) for c in courses for s in c['sec'] if not s['t']])
if '-v' in sys.argv:
    print('same', data['same']); print(*[c['id'] + ' ' + c['t'] for c in courses], sep=' | ')
    for k in deg:
        if len(k) == 2: print(k, deg[k])
