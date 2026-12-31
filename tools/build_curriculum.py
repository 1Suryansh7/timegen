"""One-off: turn the official programme document + ChronoFactorem's CDC list into curriculum.json.
Usage: python build_curriculum.py DETAILS_OF_PROGRAMMES.pdf CDCs.json
Output is a plain file meant to be read and corrected by hand."""
import json, re, sys, os
import fitz
doc = fitz.open(sys.argv[1]); chrono = json.load(open(sys.argv[2], encoding='utf-8'))
pages = [' '.join(re.sub(r'\n\s*\d+\s*$', '\n', doc[n].get_text().strip()).split()) for n in range(67, 85)]
t = re.sub(r'Course No\.? Course Title L P U', ' ', ' '.join(pages))
end = t.index('A student may avail a maximum of 3 Project')
hstart, hend = t.index('Pool of Humanities courses'), t.index('It may be noted that a student cannot count')
codes = lambda s: sorted({f'{a} {b}' for a, b in re.findall(r'\b([A-Z]{2,5}) ([FG]\d{3})\b', s)})
order = ['A9', 'A1', 'A2', 'A7', 'A3', 'AA', 'A8', 'AB', 'A4', 'A5', 'B1', 'B2', 'B3', 'B4', 'B5']
marks = sorted([(m.start(), 'C') for m in re.finditer(r'(?<!ELECTIVE )CORE COURSES', t[:end])] +
               [(m.start(), 'E') for m in re.finditer('DISCIPLINE ELECTIVE COURSES', t[:end])]) + [(end, 'Z')]
core, dels, i = {}, {}, -1
for j, (pos, k) in enumerate(marks[:-1]):
    if k == 'C': i += 1
    if i < len(order): (core if k == 'C' else dels)[order[i]] = codes(t[pos:marks[j + 1][0]])
titles = {}
for a, b, name in re.findall(r'\b([A-Z]{2,5}) ([FG]\d{3}) (.+?)\s+(?=\d)', t):
    if len(name) < 75 and not re.search(r'[A-Z]{2,5} [FG]\d|COURSES|Course', name): titles.setdefault(f'{a} {b}', name)

def cdc(k):
    return {s: v for s, v in chrono[k].items() if s != '1-1' and s != '1-2'}
deg = {k: cdc(k) for k in chrono}
# Not in ChronoFactorem's list: Manufacturing (programme document p.15); AJ and B7 started in 2025, so only 2-2 exists yet,
# read from the timetable's own ENVS and SNS courses.
deg['AB'] = {'2-1': ['MATH F211', 'MF F211', 'MF F216', 'MF F217', 'MF F218'], '2-2': ['MF F219', 'MF F220', 'MF F221', 'MF F222', 'BITS F225', 'ECON/MGTS F211/F211'],
             '3-1': ['MF F314', 'MF F315', 'MF F316'], '3-2': ['MF F317', 'MF F318', 'MF F319', 'MF F320']}
deg['AJ'] = {'2-2': ['ENVS F221', 'ENVS F222', 'ENVS F223', 'ENVS F224']}
deg['B7'] = {'2-2': ['SNS F212', 'SNS F213', 'SNS F243', 'SNS F244']}
# Pharmacy: programme document p.17, plus PHA F217 which this timetable runs alongside them.
deg['A5']['2-2'] = ['PHA F241', 'PHA F215', 'PHA F244', 'PHA F217', 'MATH F113']
# M.Sc. Biology and Chemistry, corrected by Pilani students in December 2026. The timetable agrees: Biophysics and Physical Chemistry I clash with nearly
# every dual degree's third-year CDCs, so they run for second-years, while Bioinformatics clashes with none. Chemical Experimentation I isn't offered in semester II.
# Chemistry matches the list BITS's registration page shows second-years: BITS F225, CHEM F211, F241, F243, F244.
for k in deg:
    for sem, old, new in {'B1': [('2-2', 'BIO F242', 'BIO F215'), ('3-2', 'BIO F215', 'BIO F242')], 'B2': [('2-1', 'CHEM F211', 'CHEM F242'), ('2-2', 'CHEM F242', 'CHEM F211')]}.get(k[:2], []):
        deg[k][sem] = [new if x == old else x for x in deg[k][sem]]
    if k[:2] == 'B1': deg[k]['2-2'].remove('BITS F225'); deg[k]['2-1'].append('BITS F225')   # no EVS in semester II, and it would clash with the Biophysics tutorial
# General Studies (D2): programme document p.23-24 for the pattern, p.80-81 for the electives. D2C is Communication and Media, D2D is Development Studies.
deg['D2C'] = {'2-1': ['MATH F211', 'GS F221', 'GS F222', 'GS F223', 'GS F224', 'BITS F225'], '2-2': ['GS F241', 'GS F243', 'GS F244', 'GS F245', 'ECON/MGTS F211/F211'],
              '3-1': ['GS F321', 'GS F322'], '3-2': ['GS F342', 'GS F343']}
deg['D2D'] = {'2-1': ['MATH F211', 'GS F211', 'GS F212', 'GS F213', 'ECON F211', 'BITS F225'], '2-2': ['MGTS F211', 'GS F231', 'GS F232', 'GS F233', 'GS F234'],
              '3-1': ['GS F311', 'GS F312'], '3-2': ['GS F331', 'GS F332', 'GS F333', 'GS F334']}
dels['D2C'] = ['BITS F385', 'GS F211', 'GS F212', 'GS F231', 'GS F232', 'GS F242', 'GS F311', 'GS F325', 'GS F326', 'GS F327', 'GS F333', 'GS F334', 'GS F344', 'HSS F227', 'HSS F232',
               'HSS F315', 'HSS F317', 'HSS F319', 'HSS F323', 'HSS F328', 'HSS F341', 'HSS F343', 'HSS F346']
dels['D2D'] = ['BITS F214', 'BITS F385', 'BITS F399', 'GS F212', 'GS F213', 'HSS F233', 'HSS F234', 'HSS F235', 'HSS F236', 'HSS F312', 'HSS F315', 'HSS F343', 'HSS F344', 'HSS F345', 'HSS F346']
json.dump({'cdc': deg, 'del': dels, 'huel': codes(t[hstart:hend]), 'titles': titles},
          open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'curriculum.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print(len(deg), 'degrees', {k: len(v) for k, v in dels.items()}, 'huel', len(codes(t[hstart:hend])), 'titles', len(titles))
