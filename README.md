# BITS timetable planner

A timetable planner for BITS Pilani, Pilani campus, second semester 2026-27. Plain HTML, CSS and JavaScript, no build step.

Students choose a year and branch, then pick their own teachers, tutorials and labs on an empty timetable. If something clashes, the app offers a new timetable that keeps their pick and changes as little as possible. Preferences can fill in whatever they haven't chosen.

Run it: `python -m http.server 8152 --directory TimeGen`, then open http://localhost:8152. Opening `index.html` directly works too.

| File | What it does |
|---|---|
| `index.html`, `style.css`, `app.js` | The page |
| `lines.js` | The slow background lines |
| `engine.js` | Who can take what, clash checks, clash fixes, filling in from preferences, suggestions |
| `data.js` | Every course and section. Made by the tool below, don't edit by hand |
| `NEWCP` in `engine.js` | Computer Programming (CS F111) for repeaters. BITS's PDF doesn't list it, so it borrows the classes of CS U111. It switches itself off if a later PDF lists CS F111 |
| `ABROAD` in `engine.js` | The 2+2 programmes at Pilani campus: second-year CDCs and first-year sets |
| `tools/curriculum.json` | CDC, DEL and HUEL lists. Correct mistakes here, then rebuild |
| `tools/build_data.py` | Reads the timetable PDF and writes `data.js` |
| `tools/test_engine.js` | Checks every degree and year |

When BITS publishes a new timetable PDF (needs `pip install pymupdf`):

    python tools/build_data.py "path/to/Timetable.pdf"
    node tools/test_engine.js

Also change the date in the note under the course list (`app.js`, search for "tentative timetable of"). First-year sets are at the top of `engine.js` (`COMMON` and `FIRST`). If a branch's own course is still a guess, put a line for it in `UNSURE` and the Classes page shows it as a note. D2 (General Studies) has no first-year set yet: add it to `FIRST` as `D2C`/`D2D`.

## Where the lists come from
- Courses, sections, times, rooms, exams: tentative timetable PDF, 23 December 2026.
- CDCs: BITS semester charts and ChronoFactorem's public list (MIT licence, crux-bphc/chronofactorem-rewrite).
- DELs and HUELs: BITS "Details of Programmes" PDF, 2022. Newer courses are placed by department and marked in the app.
- First-year sets: worked out from the semester I 2026-27 registration package. BITS had not published a semester II one.
- 2+2 programmes: second-year courses from BITS's equivalency mapping PDFs (Buffalo, RPI, Iowa State, CentraleSupelec) and bitsrmit.in (RMIT). First-year sets are what is left after the official 2+2 semester I packages of 31 July 2026; replace them when BITS publishes the semester II ones.
- Photos: Wikimedia Commons, cropped and resized. `day.jpg` by JRDkg, `night.jpg` by Gorlapraveen123, `flowers.jpg` by Sankhyac, `storm.jpg` by Sanyam.wikime (all CC BY-SA 4.0), `dusk.jpg` by Vinwe (CC BY-SA 3.0). Keep the "Photo credits" link on the first page; the licences require it.
- Logo: from the cover of the timetable PDF. It is a BITS Pilani trademark, so keep the "Not run by or endorsed by BITS Pilani" line next to it.
