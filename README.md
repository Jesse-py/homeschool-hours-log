# Homeschool Hours Log

An offline web app (PWA) for logging homeschool hours by subject, for one or more children, with the hour rules of two states:

- **Missouri** (RSMo 167.012.2(2)): 1,000 hours a year, 600 of them in the core areas, 400 of the core at home; year July 1 to June 30 (RSMo 167.031).
  Prints the daily log and a record of subjects taught, activities and hours.
- **New York** (8 NYCRR 100.10): 900 hours a year for grades 1-6, 990 for grades 7-12, reported by quarter on the IHIP dates.
  Prints each quarterly report (hours that quarter, material covered, grade or narrative, the under-80% explanation) and the daily log.

Everything is saved on the device (localStorage); nothing is sent anywhere. Backups and CSV export are plain downloads.

Files: `index.html`, `app.js` (screens), `log-core.js` (data and math), `mo-homeschool-engine.js` and `ny-homeschool-engine.js`
(copies of the tested engines from simpletoolshop.com), `sw.js` (offline cache: bump `VERSION` on every change), `manifest.webmanifest`, `icons/`.
Tests: `node scripts/test-homeschool-log.js` and `node scripts/hhl-shots.js` in the AI_Money workspace.
