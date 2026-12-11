// Homeschool Hours Log: the saved data and the math on it. No DOM here; app.js draws the screens and
// scripts/test-homeschool-log.js tests this file. The hour rules live in the two engines copied from the money site
// (site/assets/mo-homeschool-engine.js, ny-homeschool-engine.js; the test fails if the copies drift):
//   Missouri RSMo 167.012.2(2): 1,000 hours, 600 core, 400 of the core at home; year July 1 - June 30.
//   New York 8 NYCRR 100.10: 900 hours (grades 1-6) or 990 (7-12) a year, reported by quarter on the IHIP dates.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const M = node ? require('./mo-homeschool-engine.js') : root.MoHomeschool;
  const N = node ? require('./ny-homeschool-engine.js') : root.NyHomeschool;

  const VERSION = 1;
  // Missouri's five core areas (RSMo 167.012.2(2)(a)) plus common "other" subjects; families edit the list.
  const MO_SUBJECTS = [['Reading', true], ['Language arts', true], ['Mathematics', true], ['Social studies', true], ['Science', true],
    ['Art', false], ['Music', false], ['Physical education', false]];
  const r2 = x => Math.round(x * 100) / 100;

  // 'yyyy-mm-dd' -> {y, m, d}, or null if it isn't a real date.
  function parse(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    const t = new Date(Date.UTC(y, mo - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? { y, m: mo, d } : null;
  }
  const iso = x => `${x.y}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
  const yearOf = s => { const p = parse(s); return p ? M.schoolYear(p.y, p.m) : null; };
  const yearLabel = y => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  // The date the numbers are figured "as of": today in the current school year, June 30 for a past year, July 1 for a future one.
  function asOf(year, today) {
    const cur = M.schoolYear(today.y, today.m);
    return year === cur ? today : year < cur ? { y: year + 1, m: 6, d: 30 } : { y: year, m: 7, d: 1 };
  }

  function empty() { return { version: VERSION, parent: '', children: [], entries: [], reports: {}, nextId: 1 }; }
  const newId = s => `i${s.nextId++}`;

  function defaultSubjects(state, grade) {
    return state === 'NY' ? N.subjects(grade).map(name => ({ name, core: false })) : MO_SUBJECTS.map(([name, core]) => ({ name, core }));
  }
  function addChild(s, { name, state, grade }) {
    const g = Math.min(12, Math.max(1, Math.round(+grade) || 1));
    const c = { id: newId(s), name: String(name || '').trim() || 'Student', state: state === 'NY' ? 'NY' : 'MO', grade: g, district: '',
      dates: {}, subjects: defaultSubjects(state === 'NY' ? 'NY' : 'MO', g) };
    s.children.push(c);
    return c;
  }
  // A NY child's 4 report dates for a school year: the ones saved for that year, else NYC's suggested dates.
  function reportDates(c, year) {
    const saved = c.dates && c.dates[year];
    return saved && saved.length === 4 ? saved.slice() : N.nycDates(year).map(iso);
  }

  // Checks an entry before it is saved. Returns a message, or '' if it is fine.
  function entryError(e) {
    if (!parse(e.date)) return 'Pick the date.';
    if (!String(e.subject || '').trim()) return 'Pick or type a subject.';
    const h = +e.hours;
    if (!(isFinite(h) && h > 0)) return 'Enter the hours (for example 1.5 for an hour and a half).';
    if (h > 24) return 'One entry can be at most 24 hours.';
    return '';
  }
  function addEntry(s, e) {
    const err = entryError(e);
    if (err) throw new Error(err);
    const x = { id: newId(s), child: e.child, date: e.date, subject: String(e.subject).trim(), hours: r2(+e.hours),
      core: !!e.core, place: e.place === 'away' ? 'away' : 'home', note: String(e.note || '').trim() };
    s.entries.push(x);
    return x;
  }
  function removeEntry(s, id) {
    const i = s.entries.findIndex(e => e.id === id);
    return i < 0 ? null : s.entries.splice(i, 1)[0];
  }
  function removeChild(s, id) {
    s.children = s.children.filter(c => c.id !== id);
    s.entries = s.entries.filter(e => e.child !== id);
    for (const k of Object.keys(s.reports)) if (k.startsWith(id + '|')) delete s.reports[k];
  }

  // One child's entries in one school year, oldest first.
  function entriesFor(s, childId, year) {
    return s.entries.filter(e => e.child === childId && yearOf(e.date) === year)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }
  // School years that have entries for the child, plus the current one, newest first.
  function years(s, childId, today) {
    const set = new Set([M.schoolYear(today.y, today.m)]);
    for (const e of s.entries) if (e.child === childId) set.add(yearOf(e.date));
    return [...set].sort((a, b) => b - a);
  }

  // Missouri totals from logged hours: every hour counts toward 1,000; core entries toward 600; core entries at home toward 400.
  function moTotals(list) {
    const t = { total: 0, core: 0, home: 0, away: 0 };
    for (const e of list) {
      t.total += e.hours;
      if (e.place === 'away') t.away += e.hours;
      if (e.core) { t.core += e.hours; if (e.place !== 'away') t.home += e.hours; }
    }
    for (const k in t) t[k] = r2(t[k]);
    return t;
  }
  function moStatus(list, on) { return Object.assign(M.compute(Object.assign(moTotals(list), { on })), { days: dayCount(list) }); }

  // Which NY quarter (0-3) a date falls in: quarter k runs to report date k; anything after the 4th report date counts in quarter 4.
  function quarterOf(date, ends) {
    for (let i = 0; i < 3; i++) if (date <= ends[i]) return i;
    return 3;
  }
  function nyStatus(c, list, year, on) {
    const ends = reportDates(c, year);
    const dates = ends.map(parse);
    const base = N.compute({ grade: c.grade, quarters: [0, 0, 0, 0], dates, on });
    if (base.errors.length) return base;
    const q = [0, 0, 0, 0];
    for (const e of list) q[quarterOf(e.date, ends)] += e.hours;
    return Object.assign(N.compute({ grade: c.grade, quarters: q.map(r2), dates, on }), { days: dayCount(list), ends });
  }
  const dayCount = list => new Set(list.map(e => e.date)).size;

  // Hours by subject, in the child's subject order and then any other subjects in the order first logged.
  function bySubject(c, list) {
    const rows = new Map();
    for (const sub of c.subjects) rows.set(sub.name, { name: sub.name, core: sub.core, home: 0, away: 0, total: 0, days: new Set(), notes: [] });
    for (const e of list) {
      if (!rows.has(e.subject)) rows.set(e.subject, { name: e.subject, core: e.core, home: 0, away: 0, total: 0, days: new Set(), notes: [] });
      const r = rows.get(e.subject);
      r[e.place === 'away' ? 'away' : 'home'] += e.hours; r.total += e.hours; r.days.add(e.date);
      if (e.note) r.notes.push(e.note);
    }
    return [...rows.values()].map(r => ({ name: r.name, core: r.core, home: r2(r.home), away: r2(r.away), total: r2(r.total), days: r.days.size, notes: r.notes }));
  }
  // Entries in a NY quarter (k = 1-4).
  function inQuarter(list, ends, k) { return list.filter(e => quarterOf(e.date, ends) === k - 1); }

  // Hours in the 7 days ending on `on` (inclusive).
  function lastWeek(list, on) {
    const end = Date.UTC(on.y, on.m - 1, on.d), start = end - 6 * 86400000;
    return r2(list.reduce((a, e) => { const p = parse(e.date); const t = Date.UTC(p.y, p.m - 1, p.d); return t >= start && t <= end ? a + e.hours : a; }, 0));
  }

  // Saved text on a report (subject material, grades, explanations), keyed by child, year and report.
  const reportKey = (childId, year, which) => `${childId}|${year}|${which}`;

  // CSV of every entry (or one child's), for a spreadsheet. Cells starting with = + - @ get a leading ' so a spreadsheet won't run them.
  function csv(s, childId) {
    const cell = v => {
      let t = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const name = id => (s.children.find(c => c.id === id) || {}).name || '';
    const rows = [['Student', 'Date', 'School year', 'Subject', 'Hours', 'Core', 'Where', 'Notes']];
    for (const e of s.entries.filter(e => !childId || e.child === childId).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
      rows.push([name(e.child), e.date, yearLabel(yearOf(e.date)), e.subject, e.hours, e.core ? 'yes' : 'no', e.place, e.note]);
    return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  // Backup file text, and reading one back. restore() returns a clean copy or throws an Error with a plain message.
  function backup(s) { return JSON.stringify(Object.assign({ app: 'homeschool-hours-log' }, s), null, 1); }
  function restore(text) {
    let o;
    try { o = JSON.parse(text); } catch (e) { throw new Error('That file is not a Homeschool Hours Log backup.'); }
    if (!o || o.app !== 'homeschool-hours-log' || !Array.isArray(o.children) || !Array.isArray(o.entries)) throw new Error('That file is not a Homeschool Hours Log backup.');
    if (o.version > VERSION) throw new Error('That backup is from a newer version of the app. Update the app, then try again.');
    const s = empty();
    s.parent = String(o.parent || '');
    let max = 0;
    const idNum = id => { const n = +String(id).slice(1); if (n > max) max = n; return id; };
    for (const c of o.children) {
      if (!c || typeof c.id !== 'string') continue;
      const g = Math.min(12, Math.max(1, Math.round(+c.grade) || 1));
      const st = c.state === 'NY' ? 'NY' : 'MO';
      const dates = {};
      for (const [y, d] of Object.entries(c.dates || {})) if (Array.isArray(d) && d.length === 4 && d.every(x => typeof x === 'string')) dates[y] = d.slice();
      const subjects = Array.isArray(c.subjects) ? c.subjects.filter(x => x && String(x.name || '').trim()).map(x => ({ name: String(x.name).trim(), core: !!x.core })) : [];
      s.children.push({ id: idNum(c.id), name: String(c.name || 'Student'), state: st, grade: g, district: String(c.district || ''), dates,
        subjects: subjects.length ? subjects : defaultSubjects(st, g) });
    }
    const ids = new Set(s.children.map(c => c.id));
    for (const e of o.entries) {
      if (!e || !ids.has(e.child) || entryError(e)) continue;
      s.entries.push({ id: idNum(e.id), child: e.child, date: e.date, subject: String(e.subject).trim(), hours: r2(+e.hours),
        core: !!e.core, place: e.place === 'away' ? 'away' : 'home', note: String(e.note || '') });
    }
    for (const [k, v] of Object.entries(o.reports || {})) if (ids.has(k.split('|')[0]) && v && typeof v === 'object') s.reports[k] = v;
    s.nextId = Math.max(max + 1, +o.nextId || 1);
    return s;
  }

  const api = { VERSION, MO_SUBJECTS, parse, iso, yearOf, yearLabel, asOf, empty, defaultSubjects, addChild, reportDates, entryError, addEntry,
    removeEntry, removeChild, entriesFor, years, moTotals, moStatus, quarterOf, nyStatus, bySubject, inQuarter, lastWeek, reportKey, csv, backup, restore, M, N };
  if (node) module.exports = api;
  else root.HoursLog = api;
})(typeof window !== 'undefined' ? window : globalThis);
