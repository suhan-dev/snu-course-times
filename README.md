# SNU Course Timetable Builder

Static GitHub Pages timetable builder for SNU course schedule data. It includes every term from 2024 first semester through 2027 first semester (regular, summer and winter sessions), with 2026 winter selected by default. Only 2027 first semester is refreshed from the official catalog (00:00 and 12:00 KST); every other term is a fixed snapshot, and terms before 2026 second semester have no Excel download. When a refresh brings new 2027-1 information (new or removed sections, professor, time, room, credit or title changes), `data/updates.js` records it and both pages show a one-time "새로 바뀐 내용" popup, which can be reopened from the "변경 내역" link.

`data/courses-data.js` is a small manifest; each term's rows are in `data/terms/<term>.js`, and the page loads only the term being viewed.

The site uses the same verified data as the term-specific Excel files and provides browser-side course/professor search, filters, a weekly timetable grid, selected-course summary, credit totals, conflict detection, local timetable files, and share links with stable course hashes.

`professors/` is a separate 2027-1 professor-assignment browser using the same canonical course/section records. Assignment totals count sections, not distinct course titles. Blank professors remain pending, and departments with no publicly listed courses are distinct from unassigned courses. Course, professor, level and assignment filters intersect, and CSV export contains only the filtered rows. The data refresh pipeline rebuilds all three term workbooks and both data bundles.

## Data and license

The code in this repository (HTML, CSS and JavaScript) is released under the MIT License; see `LICENSE`. Lucide icons are bundled under their own license in `assets/lucide.LICENSE`.

Course and section data in `data/` and the Excel workbooks comes from Seoul National University's public course catalog (수강편람, sugang.snu.ac.kr). It is included so the site works offline and is not covered by the MIT License. Always check the official catalog before registering.
