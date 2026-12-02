/** Daily log: readings table, add/edit, trend charts and logged-vs-calculated demand per condition. */
import { load, active, mutate } from '../../lib/store';
import type { Reading, CondKey } from '../../lib/model';
import { COND_KEYS, todayIso, addDays } from '../../lib/model';
import { shipDemand, genPlan } from '../../lib/elec';
import { lineChart } from '../../lib/draw/charts';
import { esc, date } from '../../lib/fmt';
import { $, onChange, openDrawer, formVals, toast, opt, n0, download, csv, slug, noVessel } from '../ui';

let span = 90;

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = noVessel(); return; }
  const today = todayIso(), from = addDays(today, -span);
  const log = [...v.log].sort((a, b) => a.date.localeCompare(b.date));
  const rows = log.filter((r) => r.date >= from);
  const chartLoad = lineChart({ label: 'Daily load', yFmt: (x) => n0(x), series: [{ key: 'load', label: 'Load kW', cls: 's-load', pts: rows.map((r) => ({ date: r.date, y: r.loadKW })), tip: (p) => { const r = rows.find((x) => x.date === p.date)!; return `${date(r.date)} · ${v.conds[r.cond]}\n${n0(r.loadKW)} kW on ${r.gensOnline} set${r.gensOnline === 1 ? '' : 's'}`; } }] });
  const chartPct = lineChart({ label: 'Generator loading and power factor', yFmt: (x) => x.toFixed(0) + '%', yMin: 0, yMax: 100, hlines: [{ y: v.genTarget * 100, label: `target ${(v.genTarget * 100).toFixed(0)} %`, cls: 'fc' }],
    series: [{ key: 'pct', label: 'Generator loading %', cls: 's-pct', pts: rows.map((r) => ({ date: r.date, y: r.genLoadPct })) }, { key: 'pf', label: 'Power factor × 100', cls: 's-pf', pts: rows.map((r) => ({ date: r.date, y: r.pf * 100 })), dash: true }] });
  const cmp = COND_KEYS.map((c) => {
    const rs = log.filter((r) => r.cond === c); if (!rs.length) return null;
    const avg = rs.reduce((s, r) => s + r.loadKW, 0) / rs.length, max = Math.max(...rs.map((r) => r.loadKW)), calc = shipDemand(v, c).p, p = genPlan(v, c);
    const ratio = calc ? avg / calc : 0;
    return `<tr><td class="nm">${esc(v.conds[c])}</td><td class="n">${rs.length}</td><td class="n">${n0(avg)} kW</td><td class="n">${n0(max)} kW</td><td class="n">${n0(calc)} kW</td>
      <td class="n"><span class="chip ${!calc ? '' : ratio > 1.1 ? 'bad' : ratio < 0.6 ? 'warn' : 'ok'}">${calc ? (ratio * 100).toFixed(0) + ' %' : '—'}</span></td><td class="n">${(rs.reduce((s, r) => s + r.gensOnline, 0) / rs.length).toFixed(1)} / ${p.online.length}</td></tr>`;
  }).filter(Boolean).join('');
  const recent = [...rows].reverse().slice(0, 40);
  app.innerHTML = `<div class="ph"><div><h1>Daily log &amp; trends</h1><p>${esc(v.name)}: ${v.log.length} daily readings. Logged load is compared with the load analysis, so a load factor that is far off shows up.</p></div>
    <div class="acts"><div class="seg" role="group" aria-label="Period">${[30, 90, 365].map((d) => `<button type="button" data-span="${d}" aria-pressed="${span === d}">${d === 365 ? '1 year' : d + ' days'}</button>`).join('')}</div><button type="button" class="btn" data-csv>CSV</button><button type="button" class="btn primary" data-add>+ Reading</button></div></div>
    <div class="grid g2"><div class="card"><h2>Load</h2>${chartLoad}</div><div class="card"><h2>Generator loading and power factor</h2>${chartPct}</div></div>
    <div class="card"><h2>Logged against calculated demand</h2>${cmp ? `<div class="tw"><table class="t"><thead><tr><th>Condition</th><th class="n">Days</th><th class="n">Average logged</th><th class="n">Highest</th><th class="n">Load analysis</th><th class="n">Logged ÷ calculated</th><th class="n">Sets: logged / plan</th></tr></thead><tbody>${cmp}</tbody></table></div>
      <p class="fine">Above 110 %: the load analysis under-states the demand — check load factors and consumers missing from the list. Below 60 %: factors are conservative, which is normal for an early-design load balance.</p>` : '<p class="empty">No readings yet.</p>'}</div>
    <div class="card"><h2>Readings <small>latest ${recent.length}</small></h2><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Condition</th><th class="n">Load</th><th class="n">Sets</th><th class="n">Loading</th><th class="n">pf</th><th class="n">Hz</th><th class="n">V</th><th class="n">Faults</th><th>Note</th><th><span class="sr-only">Edit</span></th></tr></thead><tbody>
      ${recent.map((r) => `<tr><td class="d">${date(r.date)}</td><td>${esc(v.conds[r.cond])}</td><td class="n">${n0(r.loadKW)} kW</td><td class="n">${r.gensOnline}</td><td class="n">${r.genLoadPct.toFixed(0)} %</td><td class="n">${r.pf.toFixed(2)}</td><td class="n">${r.freqHz ?? '—'}</td><td class="n">${r.voltV ?? '—'}</td><td class="n">${r.faults || ''}</td><td>${esc(r.note ?? '')}</td><td><button type="button" class="btn sm" data-edit="${esc(r.date)}">Edit</button></td></tr>`).join('') || '<tr><td colspan="11" class="empty">No readings in this period.</td></tr>'}</tbody></table></div></div>`;
}

function edit(d: string | null) {
  const v = active(load())!, isNew = !d;
  const r: Reading = d ? structuredClone(v.log.find((x) => x.date === d)!) : { date: todayIso(), cond: 'sea', loadKW: Math.round(shipDemand(v, 'sea').p), gensOnline: genPlan(v, 'sea').online.length, genLoadPct: 0, pf: 0.85, faults: 0, freqHz: v.freq, voltV: v.buses[0]?.voltage };
  openDrawer({
    title: isNew ? 'New daily reading' : `Reading ${date(r.date)}`, saveLabel: isNew ? 'Add' : 'Save',
    body: `<div class="fgrid"><label class="f">Date<input type="date" name="date" value="${r.date}" max="${todayIso()}" /></label>
      <label class="f">Condition<select name="cond">${COND_KEYS.map((c) => opt(c, v.conds[c], r.cond)).join('')}</select></label>
      <label class="f">Load kW<input type="number" name="loadKW" min="0" step="1" value="${r.loadKW}" /></label>
      <label class="f">Sets on line<input type="number" name="gensOnline" min="0" step="1" value="${r.gensOnline}" /></label>
      <label class="f">Generator loading % (blank = from sets)<input type="number" name="genLoadPct" min="0" max="150" step="0.1" value="${isNew ? '' : r.genLoadPct}" /></label>
      <label class="f">Power factor<input type="number" name="pf" min="0.3" max="1" step="0.01" value="${r.pf}" /></label>
      <label class="f">Frequency Hz<input type="number" name="freqHz" min="40" max="70" step="0.1" value="${r.freqHz ?? ''}" /></label>
      <label class="f">Voltage V<input type="number" name="voltV" min="0" step="1" value="${r.voltV ?? ''}" /></label>
      <label class="f">Fault alarms<input type="number" name="faults" min="0" step="1" value="${r.faults}" /></label>
      <label class="f wide">Note<input type="text" name="note" value="${esc(r.note ?? '')}" maxlength="120" /></label></div>`,
    onSave: (f) => {
      const x = formVals(f);
      const sets = Math.round(+x.gensOnline);
      const cap = genPlan(v, x.cond as CondKey).online.slice(0, sets).reduce((s, g) => s + g.ratedKVA * g.pf, 0);
      const n: Reading = { date: x.date, cond: x.cond as CondKey, loadKW: +x.loadKW, gensOnline: sets, genLoadPct: x.genLoadPct ? +x.genLoadPct : cap ? Math.round((+x.loadKW / cap) * 1000) / 10 : 0, pf: +x.pf, faults: Math.round(+x.faults || 0), freqHz: x.freqHz ? +x.freqHz : undefined, voltV: x.voltV ? +x.voltV : undefined, note: x.note || undefined };
      if (!n.date || n.date > todayIso()) return 'Date must be today or earlier.';
      if (isNew && v.log.some((y) => y.date === n.date)) return 'There is already a reading for that date — edit it instead.';
      mutate((vv) => { if (isNew) vv.log.push(n); else vv.log = vv.log.map((y) => (y.date === r.date ? n : y)); });
      toast(isNew ? 'Reading added' : 'Saved');
    },
    onDelete: isNew ? undefined : () => { if (!confirm('Delete this reading?')) return false; mutate((vv) => { vv.log = vv.log.filter((y) => y.date !== r.date); }); toast('Deleted'); },
  });
}

export function init() {
  const app = $('#app');
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const s = t.closest<HTMLElement>('[data-span]'); if (s) { span = +s.dataset.span!; render(); }
    const ed = t.closest<HTMLElement>('[data-edit]'); if (ed) edit(ed.dataset.edit!);
    if (t.closest('[data-add]')) edit(null);
    if (t.closest('[data-csv]')) { const v = active(load())!; download(`${slug(v.name)}-daily-log.csv`, csv([['Date', 'Condition', 'Load kW', 'Sets', 'Loading %', 'PF', 'Hz', 'V', 'Faults', 'Note'], ...[...v.log].sort((a, b) => a.date.localeCompare(b.date)).map((r) => [r.date, v.conds[r.cond], r.loadKW, r.gensOnline, r.genLoadPct, r.pf, r.freqHz ?? '', r.voltV ?? '', r.faults, r.note ?? ''])]), 'text/csv'); }
  });
  onChange(render);
}
