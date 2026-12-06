# SNU Course Timetable Builder

Static GitHub Pages timetable builder for SNU course schedule data. It includes 2027 first semester, 2026 winter session and 2026 second semester data, with winter selected by default.

The site uses the same verified data as the term-specific Excel files and provides browser-side course/professor search, filters, a weekly timetable grid, selected-course summary, credit totals, conflict detection, local timetable files, and share links with stable course hashes.

`professors/` is a separate 2027-1 professor-assignment browser using the same canonical course/section records. Assignment totals count sections, not distinct course titles. Blank professors remain pending, and departments with no publicly listed courses are distinct from unassigned courses. Course, professor, level and assignment filters intersect, and CSV export contains only the filtered rows. The data refresh pipeline rebuilds all three term workbooks and both data bundles.

## Data and license

The code in this repository (HTML, CSS and JavaScript) is released under the MIT License; see `LICENSE`. Lucide icons are bundled under their own license in `assets/lucide.LICENSE`.

Course and section data in `data/` and the Excel workbooks comes from Seoul National University's public course catalog (수강편람, sugang.snu.ac.kr). It is included so the site works offline and is not covered by the MIT License. Always check the official catalog before registering.
