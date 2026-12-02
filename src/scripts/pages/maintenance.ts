/** Maintenance and surveys: overdue / due soon / later, 12-month due timeline, done-today, editor. */
import { load, active, mutate } from '../../lib/store';
import type { MaintItem, MaintCat } from '../../lib/model';
import { uid, todayIso, addDays, daysBetween } from '../../lib/model';
import { esc, date } from '../../lib/fmt';
import { $, onChange, openDrawer, formVals, toast, opt, download, csv, slug, noVessel } from '../ui';

const CATS: MaintCat[] = ['Statutory', 'Class', 'Survey', 'PMS', 'Manufacturer'];
let catF = '';

function timeline(items: MaintItem[], today: string) {
  // next 12 months: one column per month, dots per item, overdue piled at the left
  const W = 760, H = 150, L = 96, R = 10, T = 18, B = 26, months = 12;
  const cw = (W - L - R) / (months + 1);
  const col = (iso: string) => { const d = daysBetween(today, iso); if (d < 0) return 0; const m = (+iso.slice(0, 4) - +today.slice(0, 4)) * 12 + (+iso.slice(5, 7) - +today.slice(5, 7)); return m + 1; };
  const rows = CATS; const rh = (H - T - B) / rows.length;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const heads = Array.from({ length: months + 1 }, (_, i) => { const lbl = i === 0 ? 'Overdue' : MON[(+today.slice(5, 7) - 2 + i + 12) % 12]; return `<text x="${L + i * cw + cw / 2}" y="${H - 8}" class="tick mid">${lbl}</text>${i ? `<line x1="${L + i * cw}" x2="${L + i * cw}" y1="${T}" y2="${H - B}" class="grid" />` : ''}`; }).join('');
  const lanes = rows.map((r, i) => `<text x="${L - 8}" y="${T + i * rh + rh / 2 + 4}" class="tick end">${r}</text>`).join('');
  const dots: string[] = []; const pile = new Map<string, number>();
  for (const m of items) {
    if (!m.nextDue) continue; const c = col(m.nextDue); if (c > months) continue;
    const r = rows.indexOf(m.category); const key = `${c}:${r}`, k = pile.get(key) ?? 0; pile.set(key, k + 1);
    const x = L + c * cw + 10 + (k % 6) * 9, y = T + r * rh + rh / 2 + (k >= 6 ? 5 : 0) - (k >= 6 ? 0 : 0);
    const od = c === 0;
    dots.push(`<circle cx="${x}" cy="${y}" r="4" class="${od ? 'mdot bad' : daysBetween(today, m.nextDue) <= 30 ? 'mdot warn' : 'mdot'}" data-tip="${esc(`${m.equipment}\n${m.task}\nDue ${m.nextDue}`)}" />`);
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="dchart" role="img" aria-label="Maintenance due by month and category">${lanes}${heads}<rect x="${L}" y="${T}" width="${cw}" height="${H - T - B}" class="odzone" />${dots.join('')}</svg>`;
}

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = noVessel(); return; }
  const today = todayIso();
  const items = v.maintenance.filter((m) => !catF || m.category === catF).sort((a, b) => (a.nextDue || '9').localeCompare(b.nextDue || '9'));
  const od = items.filter((m) => m.nextDue && m.nextDue < today), soon = items.filter((m) => m.nextDue >= today && daysBetween(today, m.nextDue) <= 30), later = items.filter((m) => !m.nextDue || daysBetween(today, m.nextDue) > 30);
  const refName = (r?: string) => (r ? v.generators.find((g) => g.id === r)?.name ?? v.loads.find((l) => l.id === r)?.name ?? v.buses.find((b) => b.id === r)?.name ?? '' : '');
  const table = (rows: MaintItem[], title: string, cls: string) => `<div class="card"><h2>${title} <small>${rows.length}</small></h2>${rows.length ? `<div class="tw"><table class="t"><thead><tr><th>Equipment</th><th>Task</th><th>Type</th><th class="n">Every</th><th>Last done</th><th>Next due</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
    ${rows.map((m) => { const d = m.nextDue ? daysBetween(today, m.nextDue) : null; return `<tr><td class="nm">${esc(m.equipment)}${refName(m.ref) && refName(m.ref) !== m.equipment ? `<span class="sub">${esc(refName(m.ref))}</span>` : ''}</td><td>${esc(m.task)}${m.notes ? `<span class="sub">${esc(m.notes)}</span>` : ''}</td>
      <td><span class="chip">${m.category}</span></td><td class="n">${m.intervalDays >= 365 && m.intervalDays % 365 < 2 ? `${Math.round(m.intervalDays / 365)} y` : m.intervalDays >= 28 && m.intervalDays % 30 <= 1 ? `${Math.round(m.intervalDays / 30)} mo` : `${m.intervalDays} d`}</td>
      <td>${date(m.lastDone)}</td><td>${date(m.nextDue)}${d != null ? `<span class="sub"><span class="chip ${cls}">${d < 0 ? `${-d} d overdue` : d === 0 ? 'today' : `in ${d} d`}</span></span>` : ''}</td>
      <td style="white-space:nowrap"><button type="button" class="btn sm" data-done="${esc(m.id)}">Done today</button> <button type="button" class="btn sm" data-edit="${esc(m.id)}">Edit</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">None.</p>'}</div>`;
  app.innerHTML = `<div class="ph"><div><h1>Maintenance &amp; surveys</h1><p>${esc(v.name)}: planned maintenance, class and statutory items. "Done today" records the job and moves the next due date on by the interval.</p></div>
    <div class="acts"><select aria-label="Type" data-cat>${opt('', 'All types', catF)}${CATS.map((c) => opt(c, c, catF)).join('')}</select><button type="button" class="btn" data-csv>CSV</button><button type="button" class="btn primary" data-add>+ Item</button></div></div>
    <div class="grid g4"><div class="kpi ${od.length ? 'bad' : 'good'}"><span>Overdue</span><strong>${od.length}</strong></div><div class="kpi ${soon.length ? 'warn' : ''}"><span>Due in 30 days</span><strong>${soon.length}</strong></div><div class="kpi"><span>Later</span><strong>${later.length}</strong></div><div class="kpi"><span>Total</span><strong>${items.length}</strong><small>${CATS.map((c) => `${c} ${v.maintenance.filter((m) => m.category === c).length}`).join(' · ')}</small></div></div>
    <div class="card"><h2>Due over the next 12 months</h2>${timeline(items, today)}<p class="fine">One dot per item; red overdue, amber within 30 days. Hover for the job.</p></div>
    ${table(od, 'Overdue', 'bad')}${table(soon, 'Due within 30 days', 'warn')}${table(later, 'Later', '')}`;
}

function edit(id: string | null) {
  const v = active(load())!, isNew = !id, today = todayIso();
  const m: MaintItem = id ? structuredClone(v.maintenance.find((x) => x.id === id)!) : { id: uid('m'), equipment: '', task: '', category: 'PMS', intervalDays: 90, lastDone: today, nextDue: addDays(today, 90), notes: '' };
  const refs = [...v.generators.map((g) => [g.id, `Generator · ${g.name}`]), ...v.buses.map((b) => [b.id, `Board · ${b.name}`]), ...v.loads.map((l) => [l.id, `Consumer · ${l.name}`])];
  openDrawer({
    title: isNew ? 'New maintenance item' : `Edit · ${m.equipment}`, saveLabel: isNew ? 'Add' : 'Save',
    body: `<div class="fgrid"><label class="f wide">Equipment<input type="text" name="equipment" value="${esc(m.equipment)}" maxlength="80" /></label>
      <label class="f wide">Task<input type="text" name="task" value="${esc(m.task)}" maxlength="160" /></label>
      <label class="f">Type<select name="category">${CATS.map((c) => opt(c, c, m.category)).join('')}</select></label>
      <label class="f">Interval (days)<input type="number" name="intervalDays" min="1" step="1" value="${m.intervalDays}" /></label>
      <label class="f">Last done<input type="date" name="lastDone" value="${esc(m.lastDone)}" /></label>
      <label class="f">Next due<input type="date" name="nextDue" value="${esc(m.nextDue)}" /></label>
      <label class="f wide">Linked item<select name="ref">${opt('', '—', m.ref ?? '')}${refs.map(([a, b]) => opt(a, b, m.ref ?? '')).join('')}</select></label>
      <label class="f wide">Notes<textarea name="notes" maxlength="400">${esc(m.notes)}</textarea></label></div>
      <p class="fine">Leave "Next due" empty to set it from last done + interval.</p>`,
    onSave: (f) => {
      const x = formVals(f);
      const n: MaintItem = { ...m, equipment: x.equipment, task: x.task, category: x.category as MaintCat, intervalDays: Math.round(+x.intervalDays), lastDone: x.lastDone, nextDue: x.nextDue || (x.lastDone ? addDays(x.lastDone, Math.round(+x.intervalDays)) : ''), notes: x.notes, ref: x.ref || undefined };
      if (!n.equipment || !n.task) return 'Equipment and task are required.';
      if (!(n.intervalDays >= 1)) return 'Interval must be at least one day.';
      if (n.lastDone > today) return 'Last done cannot be in the future.';
      mutate((vv) => { if (isNew) vv.maintenance.push(n); else vv.maintenance = vv.maintenance.map((y) => (y.id === n.id ? n : y)); });
      toast(isNew ? 'Item added' : 'Saved');
    },
    onDelete: isNew ? undefined : () => { if (!confirm(`Delete "${m.task}"?`)) return false; mutate((vv) => { vv.maintenance = vv.maintenance.filter((y) => y.id !== m.id); }); toast('Deleted'); },
  });
}

export function init() {
  const app = $('#app');
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const dn = t.closest<HTMLElement>('[data-done]'); if (dn) { const today = todayIso(); mutate((v) => { const m = v.maintenance.find((x) => x.id === dn.dataset.done); if (m) { m.lastDone = today; m.nextDue = addDays(today, m.intervalDays); } }); toast('Recorded — next due moved on'); }
    const ed = t.closest<HTMLElement>('[data-edit]'); if (ed) edit(ed.dataset.edit!);
    if (t.closest('[data-add]')) edit(null);
    if (t.closest('[data-csv]')) { const v = active(load())!; download(`${slug(v.name)}-maintenance.csv`, csv([['Equipment', 'Task', 'Type', 'Interval days', 'Last done', 'Next due', 'Notes'], ...v.maintenance.map((m) => [m.equipment, m.task, m.category, m.intervalDays, m.lastDone, m.nextDue, m.notes])]), 'text/csv'); }
  });
  app.addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.matches('[data-cat]')) { catF = t.value; render(); } });
  onChange(render);
}
