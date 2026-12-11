// Homeschool Hours Log screens. Data and math: log-core.js (HoursLog). Everything is saved in this browser's localStorage.
(function () {
  const L = window.HoursLog;
  const KEY = 'homeschool-hours-log', UIKEY = 'homeschool-hours-log.ui', UNDOKEY = 'homeschool-hours-log.before-restore';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = x => (Math.round(x * 100) / 100).toLocaleString('en-US');
  const perWeekText = x => (x == null ? '-' : `${(Math.ceil(x * 10) / 10).toLocaleString('en-US')} hrs`);
  const show = s => { const p = typeof s === 'number' ? null : L.parse(s); const t = p ? Date.UTC(p.y, p.m - 1, p.d) : s;
    return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); };
  function today() {
    if (window.HHL_TODAY) return L.parse(window.HHL_TODAY);
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  }

  let S, ui;
  function load() {
    try { S = L.restore(localStorage.getItem(KEY) || ''); } catch (e) { S = L.empty(); }
    try { ui = JSON.parse(localStorage.getItem(UIKEY)) || {}; } catch (e) { ui = {}; }
    ui.tab = ui.tab || 'log';
  }
  function save() {
    localStorage.setItem(KEY, L.backup(S));
    localStorage.setItem(UIKEY, JSON.stringify(ui));
  }
  const child = () => S.children.find(c => c.id === ui.child) || S.children[0];
  const curYear = () => { const t = today(); return L.M.schoolYear(t.y, t.m); };

  // ---------- frame ----------
  function render() {
    const has = S.children.length > 0;
    $('welcome').hidden = has;
    $('pick').hidden = $('tabs').hidden = !has;
    for (const t of document.querySelectorAll('.tab')) t.hidden = !has || t.id !== ui.tab;
    if (!has) return;
    const c = child();
    ui.child = c.id;
    const ys = L.years(S, c.id, today());
    if (!ys.includes(ui.year)) ui.year = curYear();
    if (!ys.includes(ui.year)) ui.year = ys[0];
    $('child').innerHTML = S.children.map(x => `<option value="${esc(x.id)}"${x.id === c.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    $('year').innerHTML = ys.map(y => `<option value="${y}"${y === ui.year ? ' selected' : ''}>${L.yearLabel(y)} (July 1 to June 30)</option>`).join('');
    document.body.classList.toggle('st-ny', c.state === 'NY');
    document.body.classList.toggle('st-mo', c.state !== 'NY');
    for (const b of document.querySelectorAll('#tabs [data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === ui.tab ? 'true' : 'false');
    renderLog(c); renderProgress(c); renderReports(c); renderSetup(c);
  }

  // ---------- log ----------
  function subjectOptions(c, keep) {
    const names = c.subjects.map(s => s.name);
    $('eSubject').innerHTML = names.map(n => `<option${n === keep ? ' selected' : ''}>${esc(n)}</option>`).join('') + '<option value="__other">Other subject...</option>';
    if (keep && !names.includes(keep)) $('eSubject').value = names[0] || '__other';
    syncSubject(c);
  }
  function syncSubject(c) {
    const v = $('eSubject').value;
    $('eOtherBox').hidden = v !== '__other';
    const sub = c.subjects.find(s => s.name === v);
    $('eCore').checked = sub ? sub.core : false;
  }
  function renderLog(c) {
    if (!$('eDate').value) $('eDate').value = L.iso(today());
    subjectOptions(c, $('eSubject').value);
    const list = L.entriesFor(S, c.id, ui.year);
    const mo = c.state !== 'NY';
    $('listHead').textContent = `${c.name}'s hours, ${L.yearLabel(ui.year)}`;
    $('listCols').innerHTML = `<tr><th>Date</th><th>Subject</th><th class="n">Hours</th>${mo ? '<th>Core</th><th>Where</th>' : ''}<th>What you did</th><th><span class="visually-hidden">Remove</span></th></tr>`;
    $('list').innerHTML = list.slice().reverse().map(e => `<tr><td>${show(e.date)}</td><td>${esc(e.subject)}</td><td class="n">${fmt(e.hours)}</td>`
      + (mo ? `<td>${e.core ? 'Core' : 'Other'}</td><td>${e.place === 'away' ? 'Away' : 'Home'}</td>` : '')
      + `<td>${esc(e.note)}</td><td><button type="button" class="link" data-remove="${esc(e.id)}" aria-label="Remove ${esc(e.subject)} on ${show(e.date)}">Remove</button></td></tr>`).join('');
    $('listEmpty').hidden = list.length > 0;
    const t = today();
    $('weekLine').textContent = ui.year === curYear()
      ? `Last 7 days: ${fmt(L.lastWeek(L.entriesFor(S, c.id, ui.year), t))} hours. This school year: ${fmt(list.reduce((a, e) => a + e.hours, 0))} hours on ${new Set(list.map(e => e.date)).size} days.`
      : `${L.yearLabel(ui.year)}: ${fmt(list.reduce((a, e) => a + e.hours, 0))} hours on ${new Set(list.map(e => e.date)).size} days.`;
  }
  let removed = null;
  function addEntry(ev) {
    ev.preventDefault();
    const c = child();
    let subject = $('eSubject').value;
    if (subject === '__other') subject = $('eOther').value.trim();
    try {
      const e = L.addEntry(S, { child: c.id, date: $('eDate').value, subject, hours: $('eHours').value,
        core: c.state !== 'NY' && $('eCore').checked, place: c.state !== 'NY' ? $('ePlace').value : 'home', note: $('eNote').value });
      if (!c.subjects.some(s => s.name === e.subject)) c.subjects.push({ name: e.subject, core: e.core });
      ui.year = L.yearOf(e.date);
      save();
      $('eMsg').className = 'msg ok';
      $('eMsg').textContent = `Added ${fmt(e.hours)} ${e.hours === 1 ? 'hour' : 'hours'} of ${e.subject} on ${show(e.date)}.`;
      $('eHours').value = ''; $('eNote').value = ''; $('eOther').value = '';
      removed = null; $('undoBox').hidden = true;
      render();
      $('eSubject').value = e.subject; syncSubject(c);
    } catch (err) {
      $('eMsg').className = 'msg warn';
      $('eMsg').textContent = err.message;
    }
  }

  // ---------- progress ----------
  const bar = (label, pct, have, of) => `<div class="bar-row"><div class="bar-label">${label}: <strong>${fmt(have)}</strong> of ${fmt(of)}</div>`
    + `<div class="meter" role="img" aria-label="${label} ${Math.round(pct * 100)} percent"><span style="width:${Math.round(pct * 100)}%"></span></div></div>`;
  function renderProgress(c) {
    const list = L.entriesFor(S, c.id, ui.year), on = L.asOf(ui.year, today());
    const head = `<h2>${esc(c.name)}, ${L.yearLabel(ui.year)}</h2><p class="small">As of ${show(L.iso(on))}.</p>`;
    let body;
    if (c.state !== 'NY') {
      const r = L.moStatus(list, on), t = L.M.TARGETS;
      const short = [];
      if (r.total < t.total) short.push(`${fmt(t.total - r.total)} total`);
      if (r.core < t.core) short.push(`${fmt(t.core - r.core)} core`);
      if (r.home < t.home) short.push(`${fmt(t.home - r.home)} core at home`);
      body = `<p class="status">${r.status}</p>`
        + bar('Total hours', r.totalPct, r.total, t.total) + bar('Core hours', r.corePct, r.core, t.core) + bar('Core hours at home', r.homePct, r.home, t.home)
        + `<p>${r.need === 0 ? 'All three Missouri hour requirements are met for this school year. Keep the log going: it is the record the law asks for.'
          : `Still short: ${short.join(', ')}. A core hour at home counts toward all three, so the fewest extra hours that finish everything is <strong>${fmt(r.need)}</strong>`
            + (r.perWeek == null ? '.' : `, about <strong>${perWeekText(r.perWeek)} a week</strong> through June 30.`)}</p>`
        + `<p class="small">Days with hours logged: ${r.days}. An even pace for 1,000 hours by June 30 would be ${fmt(Math.round(r.pace))} hours by now (${r.vsPace >= 0 ? `${fmt(Math.round(r.vsPace))} ahead` : `${fmt(Math.round(-r.vsPace))} behind`}).</p>`;
    } else {
      const r = L.nyStatus(c, list, ui.year, on);
      if (r.errors.length) {
        body = '<p class="msg warn">Fix the quarterly report dates under Students and data: four dates in order, all between July 1 and June 30.</p>';
      } else {
        const cq = r.current;
        body = `<p class="status">${r.status}</p>` + bar(`Hours (grade ${c.grade})`, r.pct, r.total, r.target)
          + `<p>${r.need === 0 ? `The ${fmt(r.target)}-hour total is met for this school year. Each quarterly report still gives that quarter's hours.`
            : `<strong>${fmt(r.need)}</strong> hours to go` + (r.perWeek == null ? '.' : `, about <strong>${perWeekText(r.perWeek)} a week</strong> through June 30.`)}</p>`
          + (cq && r.need > 0 ? `<p>Quarter ${cq.quarter} (report ${show(cq.report)}): ${fmt(cq.hours)} logged of an even share of ${fmt(r.share)}. `
            + (cq.left === 0 ? 'This quarter has its even share.' : cq.perWeek == null ? 'The 4th report date has passed; hours through June 30 still count.' : `${fmt(cq.left)} more is about ${perWeekText(cq.perWeek)} a week.`) + '</p>' : '')
          + `<div class="scroll"><table class="list"><thead><tr><th>Quarter</th><th>Dates</th><th>Report</th><th class="n">Hours</th><th class="n">Even share</th></tr></thead><tbody>`
          + r.periods.map((p, i) => `<tr${cq && cq.quarter === i + 1 ? ' class="now"' : ''}><td>${i + 1}${cq && cq.quarter === i + 1 ? ' (now)' : ''}</td><td>${show(p.from)} to ${show(p.to)}</td><td>${show(p.report)}</td><td class="n">${fmt(r.hours[i])}</td><td class="n">${fmt(r.share)}</td></tr>`).join('')
          + `<tr class="sum"><td>Year</td><td></td><td></td><td class="n">${fmt(r.total)}</td><td class="n">${fmt(r.target)}</td></tr></tbody></table></div>`
          + `<p class="small">Days with hours logged: ${r.days}. 8 NYCRR 100.10(f)(2): ${fmt(r.target)} hours a year for grade ${c.grade}, about ${fmt(r.perDay180)} a day over 180 days.</p>`;
      }
    }
    const rows = L.bySubject(c, list).filter(x => x.total > 0);
    const subs = rows.length ? `<h3>By subject</h3><div class="scroll"><table class="list"><thead><tr><th>Subject</th><th class="n">Hours</th><th class="n">Days</th></tr></thead><tbody>`
      + rows.map(x => `<tr><td>${esc(x.name)}${c.state !== 'NY' && x.core ? ' (core)' : ''}</td><td class="n">${fmt(x.total)}</td><td class="n">${x.days}</td></tr>`).join('') + '</tbody></table></div>' : '';
    $('progressBody').innerHTML = head + body + subs;
  }

  // ---------- printable records ----------
  function reportChoices(c) {
    return c.state === 'NY'
      ? [1, 2, 3, 4].map(k => [`q${k}`, `Quarterly report ${k}`]).concat([['log', 'Daily log of hours']])
      : [['record', 'Record of subjects, activities and hours'], ['log', 'Daily log of hours']];
  }
  function renderReports(c) {
    const ch = reportChoices(c);
    if (!ch.some(x => x[0] === ui.report)) {
      ui.report = ch[0][0];
      if (c.state === 'NY') { const r = L.nyStatus(c, [], ui.year, L.asOf(ui.year, today())); if (!r.errors.length && r.current) ui.report = `q${Math.min(4, r.current.quarter)}`; }
    }
    $('rWhich').innerHTML = ch.map(([v, t]) => `<option value="${v}"${v === ui.report ? ' selected' : ''}>${t}</option>`).join('');
    $('parent').value = S.parent;
    $('district').value = c.district;
    const list = L.entriesFor(S, c.id, ui.year);
    if (ui.report === 'log') { $('rFields').innerHTML = ''; $('doc').innerHTML = logDoc(c, list); return; }
    if (c.state === 'NY') nyReport(c, list, +ui.report.slice(1));
    else moRecord(c, list);
  }
  const docHead = (title, pairs) => `<h2>${title}</h2><div class="doc-head">${pairs.map(([k, v]) => `<div><span>${k}</span> <strong class="${v ? '' : 'blank'}">${esc(v)}</strong></div>`).join('')}</div>`;
  const saved = (which) => { const k = L.reportKey(child().id, ui.year, which); return S.reports[k] || (S.reports[k] = {}); };
  const multi = s => esc(s).replace(/\n/g, '<br>');

  function logDoc(c, list) {
    const mo = c.state !== 'NY';
    const total = list.reduce((a, e) => a + e.hours, 0);
    return docHead('Daily log of instruction', [['Student', c.name], ['School year', `${L.yearLabel(ui.year)} (July 1 to June 30)`], ['Grade', String(c.grade)], ['Parent or instructor', S.parent]])
      + `<table class="rep"><thead><tr><th>Date</th><th>Subject</th><th class="n">Hours</th>${mo ? '<th>Core</th><th>Where</th>' : ''}<th>What was done</th></tr></thead><tbody>`
      + (list.length ? list.map(e => `<tr><td>${show(e.date)}</td><td>${esc(e.subject)}</td><td class="n">${fmt(e.hours)}</td>${mo ? `<td>${e.core ? 'Core' : 'Other'}</td><td>${e.place === 'away' ? 'Away' : 'Home'}</td>` : ''}<td>${esc(e.note)}</td></tr>`).join('')
        : `<tr><td colspan="${mo ? 6 : 4}" class="blank">No hours logged for this school year.</td></tr>`)
      + `</tbody><tfoot><tr><td>Total</td><td>${new Set(list.map(e => e.date)).size} days</td><td class="n">${fmt(total)}</td>${mo ? '<td></td><td></td>' : ''}<td></td></tr></tfoot></table>`
      + (mo ? `<p class="small">Kept under RSMo 167.012.2(1)(a) and .4 (a daily log showing subjects taught and activities).</p>` : `<p class="small">Supports the hours given in each quarterly report (8 NYCRR 100.10(g)(1)).</p>`);
  }

  function moRecord(c, list) {
    const rec = saved('record');
    const rows = L.bySubject(c, list).filter(x => x.total > 0 || c.subjects.some(s => s.name === x.name));
    const auto = x => [...new Set(x.notes)].join('; ').slice(0, 400);
    $('rFields').innerHTML = '<h3>Activities by subject</h3><p class="small">Starts with the notes from your log. Edit to describe what was taught and done; your text is kept on this device.</p>'
      + rows.map((x, i) => `<div class="field-row"><label for="act${i}">${esc(x.name)}</label><textarea id="act${i}" rows="2" maxlength="600" data-subject="${esc(x.name)}">${esc(rec[x.name] != null ? rec[x.name] : auto(x))}</textarea></div>`).join('');
    const draw = () => {
      const t = L.moTotals(list), T = L.M.TARGETS;
      $('doc').innerHTML = docHead('Record of subjects taught, activities and hours', [['Student', c.name], ['School year', `${L.yearLabel(ui.year)} (July 1 to June 30)`],
        ['Hours through', show(L.iso(L.asOf(ui.year, today())))], ['Parent or instructor', S.parent]])
        + `<table class="rep"><thead><tr><th>Subject</th><th>Counts as</th><th class="n">At home</th><th class="n">Away</th><th class="n">Total</th><th>Activities</th></tr></thead><tbody>`
        + rows.map(x => { const a = rec[x.name] != null ? rec[x.name] : auto(x);
          return `<tr><td>${esc(x.name)}</td><td>${x.core ? 'Core' : 'Other'}</td><td class="n">${fmt(x.home)}</td><td class="n">${fmt(x.away)}</td><td class="n">${fmt(x.total)}</td><td>${multi(a)}</td></tr>`; }).join('')
        + `</tbody><tfoot><tr><td>Total</td><td></td><td class="n">${fmt(t.total - t.away)}</td><td class="n">${fmt(t.away)}</td><td class="n">${fmt(t.total)}</td><td></td></tr></tfoot></table>`
        + `<p><strong>Hours against RSMo 167.012.2(2):</strong> ${fmt(t.total)} of 1,000 total, ${fmt(t.core)} of 600 core, ${fmt(t.home)} of 400 core at home`
        + `${t.total >= T.total && t.core >= T.core && t.home >= T.home ? ' (met)' : ''}. Days with hours logged: ${new Set(list.map(e => e.date)).size}.</p>`
        + '<p class="small">Core areas: reading, language arts, mathematics, social studies and science. The full daily log prints separately.</p>';
    };
    $('rFields').oninput = e => { if (e.target.dataset.subject != null) { rec[e.target.dataset.subject] = e.target.value; save(); draw(); } };
    draw();
  }

  function nyReport(c, list, k) {
    const r = L.nyStatus(c, list, ui.year, L.asOf(ui.year, today()));
    if (r.errors.length) { $('rFields').innerHTML = ''; $('doc').innerHTML = '<p class="msg warn">Fix the quarterly report dates under Students and data first.</p>'; return; }
    const q = L.N.report(r, k);
    const inQ = L.inQuarter(list, r.ends, k);
    const rows = L.bySubject(c, inQ).filter(x => x.total > 0 || c.subjects.some(s => s.name === x.name));
    const rec = saved(`q${k}`);
    const get = n => rec[n] || (rec[n] = { material: '', grade: '', under: false, why: '' });
    $('rFields').innerHTML = '<h3>Per subject (8 NYCRR 100.10(g))</h3><p class="small">Material covered and a grade or narrative for each subject. Tick the box if less than 80% of the material planned for this quarter was covered, and explain. Kept on this device.</p>'
      + rows.map((x, i) => { const v = get(x.name);
        return `<fieldset class="field-row" data-subject="${esc(x.name)}"><legend>${esc(x.name)} <span class="small">(${fmt(x.total)} hrs this quarter)</span></legend>`
          + `<label for="mat${i}">Material covered</label><textarea id="mat${i}" rows="2" maxlength="600" data-f="material" placeholder="${esc([...new Set(x.notes)].join('; ').slice(0, 120))}">${esc(v.material)}</textarea>`
          + `<label for="gr${i}">Grade or narrative</label><input id="gr${i}" maxlength="200" data-f="grade" value="${esc(v.grade)}">`
          + `<label class="check"><input type="checkbox" data-f="under"${v.under ? ' checked' : ''}> Less than 80% of the planned material was covered</label>`
          + `<div${v.under ? '' : ' hidden'} class="why"><label for="why${i}">Explanation</label><textarea id="why${i}" rows="2" maxlength="600" data-f="why">${esc(v.why)}</textarea></div></fieldset>`; }).join('');
    const draw = () => {
      const under = rows.filter(x => get(x.name).under);
      $('doc').innerHTML = docHead('Home instruction quarterly report', [['Student', c.name], ['Grade', String(c.grade)], ['School year', L.yearLabel(ui.year)],
        ['School district', c.district], ['Parent or instructor', S.parent], ['Report', `Quarter ${k} of 4, due ${show(q.report)}`]])
        + `<p><strong>Hours of instruction this quarter</strong> (${show(q.from)} to ${show(q.to)}): <strong>${fmt(q.hours)}</strong>. `
        + `Hours this school year through this quarter: ${fmt(q.toDate)} of ${fmt(q.target)}.</p>`
        + `<table class="rep"><thead><tr><th>Subject</th><th class="n">Hours</th><th>Material covered</th><th>Grade or narrative</th></tr></thead><tbody>`
        + rows.map(x => { const v = get(x.name); return `<tr><td>${esc(x.name)}</td><td class="n">${fmt(x.total)}</td><td class="${v.material ? '' : 'blank'}">${multi(v.material)}</td><td class="${v.grade ? '' : 'blank'}">${esc(v.grade)}</td></tr>`; }).join('')
        + '</tbody></table>'
        + (under.length ? '<p><strong>Less than 80% of the planned material covered:</strong></p><ul>' + under.map(x => `<li>${esc(x.name)}: ${multi(get(x.name).why) || '<span class="blank">explanation</span>'}</li>`).join('') + '</ul>' : '')
        + (k === 4 ? '<p>The annual assessment is filed with this report (100.10(h)).</p>' : '')
        + '<p class="small">Signed: ______________________________ Date: ____________</p>';
    };
    $('rFields').oninput = $('rFields').onchange = e => {
      const box = e.target.closest('[data-subject]'), f = e.target.dataset.f;
      if (!box || !f) return;
      const v = get(box.dataset.subject);
      v[f] = f === 'under' ? e.target.checked : e.target.value;
      if (f === 'under') box.querySelector('.why').hidden = !e.target.checked;
      save(); draw();
    };
    draw();
  }

  // ---------- students and data ----------
  function renderSetup(c) {
    $('sName').value = c.name; $('sState').value = c.state; $('sGrade').value = String(c.grade);
    $('dYear').textContent = L.yearLabel(ui.year);
    const d = L.reportDates(c, ui.year);
    ['d1', 'd2', 'd3', 'd4'].forEach((id, i) => { $(id).value = d[i]; });
    dateCheck(c);
    $('subjects').innerHTML = c.subjects.map((s, i) => `<li data-i="${i}"><span>${esc(s.name)}</span>`
      + (c.state !== 'NY' ? `<label class="check"><input type="checkbox" data-core${s.core ? ' checked' : ''}> Core</label>` : '')
      + `<button type="button" class="link" data-del aria-label="Remove ${esc(s.name)} from the list">Remove</button></li>`).join('');
    $('removeChild').textContent = `Remove ${c.name}`;
  }
  function dateCheck(c) {
    const r = L.nyStatus(c, [], ui.year, L.asOf(ui.year, today()));
    const msg = { dates: 'Enter all four report dates.', 'dates-outside': `Each date must fall between July 1, ${ui.year} and June 30, ${ui.year + 1}.`, 'dates-order': 'The dates must be in order, each later than the one before.' };
    $('dMsg').textContent = c.state === 'NY' && r.errors.length ? msg[r.errors[0]] || '' : '';
  }
  const sameList = (a, b) => a.length === b.length && a.every((x, i) => x.name === b[i].name && x.core === b[i].core);
  function changeStudent() {
    const c = child();
    const before = L.defaultSubjects(c.state, c.grade);
    c.name = $('sName').value.trim() || c.name;
    c.state = $('sState').value === 'NY' ? 'NY' : 'MO';
    c.grade = +$('sGrade').value;
    // A subject list nobody has edited follows the state and grade.
    if (sameList(c.subjects, before)) c.subjects = L.defaultSubjects(c.state, c.grade);
    save(); render();
  }
  function changeDates() {
    const c = child();
    // Kept as typed, even if wrong, so the warning and the fields agree; the progress and report screens say what to fix.
    c.dates[ui.year] = ['d1', 'd2', 'd3', 'd4'].map(id => $(id).value);
    save();
    renderProgress(c); renderReports(c); dateCheck(c);
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function note(id, text, cls) { $(id).className = 'msg ' + (cls || 'ok'); $(id).innerHTML = text; }

  // ---------- events ----------
  function wire() {
    const grades = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    for (const s of document.querySelectorAll('select.grades')) { s.innerHTML = grades; s.value = '3'; }
    $('firstForm').addEventListener('submit', e => { e.preventDefault(); const c = L.addChild(S, { name: $('fName').value, state: $('fState').value, grade: $('fGrade').value }); ui.child = c.id; ui.tab = 'log'; save(); render(); });
    $('addForm').addEventListener('submit', e => { e.preventDefault(); const c = L.addChild(S, { name: $('aName').value, state: $('aState').value, grade: $('aGrade').value });
      ui.child = c.id; ui.report = null; $('aName').value = ''; save(); render(); });
    $('child').addEventListener('change', e => { ui.child = e.target.value; ui.report = null; $('eMsg').textContent = ''; save(); render(); });
    $('year').addEventListener('change', e => { ui.year = +e.target.value; ui.report = null; save(); render(); });
    $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { ui.tab = b.dataset.tab; save(); render(); } });
    $('entryForm').addEventListener('submit', addEntry);
    $('eSubject').addEventListener('change', () => syncSubject(child()));
    $('list').addEventListener('click', e => {
      const b = e.target.closest('[data-remove]');
      if (!b) return;
      removed = L.removeEntry(S, b.dataset.remove);
      save(); render(); $('undoBox').hidden = !removed;
    });
    $('undo').addEventListener('click', () => { if (removed) { S.entries.push(removed); removed = null; save(); } $('undoBox').hidden = true; render(); });
    $('rWhich').addEventListener('change', e => { ui.report = e.target.value; save(); renderReports(child()); });
    $('parent').addEventListener('input', e => { S.parent = e.target.value; save(); renderReports(child()); });
    $('district').addEventListener('input', e => { child().district = e.target.value; save(); renderReports(child()); });
    $('print').addEventListener('click', () => window.print());
    ['sName', 'sState', 'sGrade'].forEach(id => $(id).addEventListener('change', changeStudent));
    ['d1', 'd2', 'd3', 'd4'].forEach(id => $(id).addEventListener('change', changeDates));
    $('subjects').addEventListener('click', e => {
      const li = e.target.closest('li[data-i]');
      if (!li || !e.target.closest('[data-del]')) return;
      child().subjects.splice(+li.dataset.i, 1); save(); render();
    });
    $('subjects').addEventListener('change', e => {
      const li = e.target.closest('li[data-i]');
      if (li && e.target.matches('[data-core]')) { child().subjects[+li.dataset.i].core = e.target.checked; save(); render(); }
    });
    $('subForm').addEventListener('submit', e => {
      e.preventDefault();
      const n = $('newSub').value.trim(), c = child();
      if (n && !c.subjects.some(s => s.name.toLowerCase() === n.toLowerCase())) c.subjects.push({ name: n, core: false });
      $('newSub').value = ''; save(); render();
    });
    let armed = null;
    $('removeChild').addEventListener('click', () => {
      const c = child();
      if (armed !== c.id) { armed = c.id; $('removeMsg').textContent = `This deletes ${c.name}'s hours too. Click again to remove.`; return; }
      L.removeChild(S, c.id); armed = null; $('removeMsg').textContent = ''; ui.child = null; ui.report = null; save(); render();
    });
    $('csv').addEventListener('click', () => download(`homeschool-hours-${L.iso(today())}.csv`, L.csv(S), 'text/csv'));
    $('backup').addEventListener('click', () => { download(`homeschool-hours-backup-${L.iso(today())}.json`, L.backup(S), 'application/json'); note('dataMsg', 'Backup downloaded. Keep it somewhere safe.'); });
    $('restore').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const next = L.restore(rd.result);
          localStorage.setItem(UNDOKEY, L.backup(S));
          S = next; ui.child = null; ui.report = null; save(); render();
          note('dataMsg', `Restored ${S.children.length} ${S.children.length === 1 ? 'student' : 'students'} and ${S.entries.length} entries. <button type="button" class="link" id="undoRestore">Put back what was here before</button>`);
        } catch (err) { note('dataMsg', esc(err.message), 'warn'); }
        e.target.value = '';
      };
      rd.readAsText(f);
    });
    $('dataMsg').addEventListener('click', e => {
      if (e.target.id !== 'undoRestore') return;
      try { S = L.restore(localStorage.getItem(UNDOKEY)); localStorage.removeItem(UNDOKEY); ui.child = null; save(); render(); note('dataMsg', 'Your earlier data is back.'); } catch (err) { note('dataMsg', 'Nothing to put back.', 'warn'); }
    });
  }

  load(); wire(); render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
