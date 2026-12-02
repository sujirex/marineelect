/** Electrical load analysis: consumer table with use per condition, totals, demand chart and the consumer editor. */
import { load, active, mutate } from '../../lib/store';
import type { Load, Vessel, CondKey, Category, Duty, Starter } from '../../lib/model';
import { COND_KEYS, CATEGORIES, STARTERS, uid } from '../../lib/model';
import { busDemand, shipDemand, genPlan, inputKW, loadCurrent, useKW, busById, mainBus, emergencyBus, subtree } from '../../lib/elec';
import { esc } from '../../lib/fmt';
import { demandFigure } from '../demand';
import { $, onChange, openDrawer, formVals, toast, opt, n0, n1, download, csv, slug, noVessel } from '../ui';

let q = new URLSearchParams(location.search).get('q') ?? '';
let groupBy: 'category' | 'bus' = 'category';
let catF = '', busF = '';

function inScope(v: Vessel, l: Load, c: CondKey) {
  const top = c === 'emer' ? emergencyBus(v) ?? mainBus(v) : mainBus(v);
  return !!top && subtree(v, top.id).includes(l.busId);
}
function useCell(v: Vessel, l: Load, c: CondKey) {
  const u = l.use[c];
  if (!inScope(v, l, c) || l.duty === 'S' || !u || !u[0]) return `<td class="c off">—</td>`;
  const kwv = useKW(l, c);
  return `<td class="c">${u[0]} × ${Math.round(u[1] * 100)}%<small>${n1(kwv)} kW${l.duty === 'I' ? ' · I' : ''}</small></td>`;
}

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = noVessel(); return; }
  const ql = q.toLowerCase();
  const list = v.loads.filter((l) => (!ql || l.name.toLowerCase().includes(ql)) && (!catF || l.category === catF) && (!busF || l.busId === busF));
  const keyOf = (l: Load) => (groupBy === 'category' ? l.category : busById(v, l.busId)?.name ?? '—');
  const groups = [...new Set(list.map(keyOf))].sort((a, b) => (groupBy === 'category' ? CATEGORIES.indexOf(a as Category) - CATEGORIES.indexOf(b as Category) : a.localeCompare(b)));
  const conds = COND_KEYS;
  const head = `<tr><th>Consumer</th><th>Board</th><th class="n">Rating</th><th class="n">In</th><th>Starter</th>${conds.map((c) => `<th class="c">${esc(v.conds[c])}</th>`).join('')}<th><span class="sr-only">Edit</span></th></tr>`;
  const body = groups.map((g) => {
    const rows = list.filter((l) => keyOf(l) === g);
    return `<tr class="grp"><td colspan="${6 + conds.length}">${esc(g)} <span class="muted">· ${rows.length}</span></td></tr>` + rows.map((l) => `<tr>
      <td class="nm">${esc(l.name)}${l.essential ? ' <span class="chip info" title="Essential service">E</span>' : ''}${l.duty === 'S' ? ' <span class="chip">standby</span>' : ''}<span class="sub">${esc(l.category)}${l.notes ? ' · ' + esc(l.notes.slice(0, 80)) : ''}</span></td>
      <td>${esc(busById(v, l.busId)?.name ?? '—')}</td>
      <td class="n">${l.qty > 1 ? `${l.qty} × ` : ''}${l.kW} kW<span class="sub">η ${l.eff} · pf ${l.pf}</span></td>
      <td class="n">${n1(loadCurrent(v, l))} A</td><td>${l.starter === 'none' ? '—' : esc(l.starter)}</td>
      ${conds.map((c) => useCell(v, l, c)).join('')}
      <td><button type="button" class="btn sm" data-edit="${esc(l.id)}">Edit</button></td></tr>`).join('');
  }).join('');
  const D = Object.fromEntries(conds.map((c) => [c, shipDemand(v, c)])) as Record<CondKey, ReturnType<typeof shipDemand>>;
  const P = Object.fromEntries(conds.map((c) => [c, genPlan(v, c)])) as Record<CondKey, ReturnType<typeof genPlan>>;
  const sum = (label: string, f: (c: CondKey) => string) => `<tr class="sum"><td class="lbl" colspan="5">${label}</td>${conds.map((c) => `<td class="c">${f(c)}</td>`).join('')}<td></td></tr>`;
  const foot = !q && !catF && !busF ? [
    sum('Continuous load, kW', (c) => n0(D[c].pC)),
    sum('Intermittent load, kW', (c) => n0(D[c].pI)),
    sum('Diversity on intermittent', (c) => v.diversity[c].toFixed(2)),
    sum('Total demand, kW', (c) => n0(D[c].p)),
    sum('Reactive, kVAr', (c) => n0(D[c].q)),
    sum('Apparent, kVA', (c) => n0(D[c].s)),
    sum('Power factor', (c) => (D[c].s ? D[c].pf.toFixed(2) : '—')),
    sum('Sets on line · loading', (c) => (D[c].p ? `${P[c].online.length} · ${isFinite(P[c].loadPct) ? P[c].loadPct.toFixed(0) : '—'} %` : '—')),
  ].join('') : '';
  const cats = [...new Set(v.loads.map((l) => l.category))];
  app.innerHTML = `<div class="ph"><div><h1>Electrical load analysis</h1><p>${esc(v.name)}: ${v.loads.length} consumer lines. Each cell is units running × load factor, and the kW drawn (input = rated kW ÷ efficiency). Intermittent (I) loads are multiplied by the diversity factor of the condition before they add to the total.</p></div>
    <div class="acts"><button type="button" class="btn" data-csv>CSV</button><button type="button" class="btn primary" data-add>+ Consumer</button></div></div>
    <div class="card"><div class="ch"><h2>Demand by condition</h2><span class="r"><a class="btn sm" href="/generators/">Generators</a></span></div>${demandFigure(v)}</div>
    <div class="card"><div class="filters">
      <input type="search" placeholder="Search consumers" aria-label="Search consumers" value="${esc(q)}" data-q />
      <select aria-label="Category" data-cat>${opt('', 'All groups', catF)}${cats.map((c) => opt(c, c, catF)).join('')}</select>
      <select aria-label="Board" data-bus>${opt('', 'All boards', busF)}${v.buses.map((b) => opt(b.id, b.name, busF)).join('')}</select>
      <div class="seg" role="group" aria-label="Group by"><button type="button" data-gb="category" aria-pressed="${groupBy === 'category'}">By group</button><button type="button" data-gb="bus" aria-pressed="${groupBy === 'bus'}">By board</button></div>
      ${q || catF || busF ? '<span class="fine">Filtered — totals hidden</span>' : ''}</div>
      <div class="tw"><table class="t ela"><thead>${head}</thead><tbody>${body || `<tr><td colspan="${6 + conds.length}" class="empty">No consumers match.</td></tr>`}${foot}</tbody></table></div>
      <p class="fine">Board demand includes everything fed from it; transformer losses are taken as 1.5 % of the power through each transformer. Emergency: only the emergency switchboard and boards below it, on the emergency generator.</p></div>
    <div class="card"><h2>Demand per board <small>after diversity</small></h2><div class="tw"><table class="t"><thead><tr><th>Board</th><th class="n">Voltage</th>${conds.map((c) => `<th class="n">${esc(v.conds[c])}</th>`).join('')}</tr></thead><tbody>
      ${v.buses.map((b) => `<tr><td class="nm">${esc(b.name)}</td><td class="n">${b.voltage} V</td>${conds.map((c) => { const d = busDemand(v, subtree(v, b.id), c); return `<td class="n">${d.p ? `${n0(d.p)} kW<span class="sub">${n0(d.s)} kVA</span>` : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}

function edit(id: string | null) {
  const v = active(load())!; if (!v) return;
  const isNew = !id;
  const l: Load = id ? structuredClone(v.loads.find((x) => x.id === id)!) : { id: uid('l'), name: '', busId: mainBus(v)?.id ?? v.buses[0]?.id ?? '', category: 'Machinery', kW: 10, eff: 0.9, pf: 0.84, qty: 1, phases: 3, duty: 'C', starter: 'DOL', essential: false, use: Object.fromEntries(COND_KEYS.map((c) => [c, [0, 0.85]])) };
  const useRows = COND_KEYS.map((c) => { const u = l.use[c] ?? [0, 0.85]; return `<span>${esc(v.conds[c])}</span><input type="number" name="n_${c}" min="0" step="1" value="${u[0]}" aria-label="${esc(v.conds[c])}: units running" /><input type="number" name="lf_${c}" min="0" max="1.2" step="0.05" value="${u[1]}" aria-label="${esc(v.conds[c])}: load factor" />`; }).join('');
  openDrawer({
    title: isNew ? 'New consumer' : `Edit · ${l.name}`, saveLabel: isNew ? 'Add' : 'Save',
    body: `<div class="fgrid">
      <label class="f wide">Name<input type="text" name="name" value="${esc(l.name)}" maxlength="80" required /></label>
      <label class="f">Board<select name="busId">${v.buses.map((b) => opt(b.id, b.name, l.busId)).join('')}</select></label>
      <label class="f">Group<select name="category">${CATEGORIES.map((c) => opt(c, c, l.category)).join('')}</select></label>
      <label class="f">Rated kW per unit<input type="number" name="kW" min="0" step="0.1" value="${l.kW}" /></label>
      <label class="f">Units installed<input type="number" name="qty" min="1" step="1" value="${l.qty}" /></label>
      <label class="f">Efficiency η<input type="number" name="eff" min="0.3" max="1" step="0.01" value="${l.eff}" /></label>
      <label class="f">Power factor<input type="number" name="pf" min="0.3" max="1" step="0.01" value="${l.pf}" /></label>
      <label class="f">Phases<select name="phases">${opt('3', 'Three-phase', l.phases)}${opt('1', 'Single-phase', l.phases)}</select></label>
      <label class="f">Duty<select name="duty">${opt('C', 'Continuous', l.duty)}${opt('I', 'Intermittent', l.duty)}${opt('S', 'Standby (not counted)', l.duty)}</select></label>
      <label class="f">Starter<select name="starter">${Object.entries(STARTERS).map(([k, t]) => opt(k, t, l.starter)).join('')}</select></label>
      <label class="f" style="align-self:end;display:flex;gap:8px;align-items:center"><input type="checkbox" name="essential" ${l.essential ? 'checked' : ''} /> Essential service</label>
    </div>
    <fieldset class="card" style="box-shadow:none"><legend class="muted">Use per condition — units running and load factor (0–1)</legend>
      <div class="use-grid"><span class="h">Condition</span><span class="h">Running</span><span class="h">Load factor</span>${useRows}</div></fieldset>
    <label class="f">Notes<textarea name="notes" maxlength="500">${esc(l.notes ?? '')}</textarea></label>
    <p class="fine">Rated kW is the shaft output for motors (input = kW ÷ η) and the input for heaters and lighting (set η = 1). Load factor is the fraction of rating actually drawn when running.</p>`,
    onSave: (f) => {
      const g = formVals(f);
      const n: Load = { ...l, name: g.name, busId: g.busId, category: g.category as Category, kW: +g.kW, qty: Math.round(+g.qty), eff: +g.eff, pf: +g.pf, phases: (+g.phases as 1 | 3), duty: g.duty as Duty, starter: g.starter as Starter, essential: f.querySelector<HTMLInputElement>('[name=essential]')!.checked, notes: g.notes,
        use: Object.fromEntries(COND_KEYS.map((c) => [c, [Math.round(+g['n_' + c] || 0), +g['lf_' + c] || 0]])) };
      if (!n.name) return 'Name is required.';
      if (!(n.kW > 0) || !(n.qty >= 1)) return 'Rated kW must be above zero and at least one unit installed.';
      if (!(n.eff > 0 && n.eff <= 1) || !(n.pf > 0 && n.pf <= 1)) return 'Efficiency and power factor are between 0 and 1.';
      for (const c of COND_KEYS) { const u = n.use[c]!; if (u[0] > n.qty) return `${v.conds[c]}: more units running (${u[0]}) than installed (${n.qty}).`; if (u[1] < 0 || u[1] > 1.2) return `${v.conds[c]}: load factor 0–1.2.`; }
      mutate((x) => { if (isNew) x.loads.push(n); else x.loads = x.loads.map((y) => (y.id === n.id ? n : y)); });
      toast(isNew ? 'Consumer added' : 'Saved');
    },
    onDelete: isNew ? undefined : () => {
      const cab = v.cables.filter((c) => c.to.kind === 'load' && c.to.id === l.id);
      if (!confirm(`Delete ${l.name}?${cab.length ? ` Its cable${cab.length > 1 ? 's' : ''} (${cab.map((c) => c.tag).join(', ')}) will be deleted too.` : ''}`)) return false;
      mutate((x) => { x.loads = x.loads.filter((y) => y.id !== l.id); x.cables = x.cables.filter((c) => !(c.to.kind === 'load' && c.to.id === l.id)); x.maintenance.forEach((m) => { if (m.ref === l.id) m.ref = undefined; }); });
      toast('Consumer deleted');
    },
  });
}

export function init() {
  const app = $('#app');
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const ed = t.closest<HTMLElement>('[data-edit]'); if (ed) edit(ed.dataset.edit!);
    if (t.closest('[data-add]')) edit(null);
    const gb = t.closest<HTMLElement>('[data-gb]'); if (gb) { groupBy = gb.dataset.gb as typeof groupBy; render(); }
    if (t.closest('[data-csv]')) {
      const v = active(load())!;
      const rows: unknown[][] = [['Consumer', 'Group', 'Board', 'kW per unit', 'Units', 'Efficiency', 'PF', 'Phases', 'Duty', 'Starter', 'Essential', 'Input kW per unit', 'Rated A', ...COND_KEYS.flatMap((c) => [`${v.conds[c]} running`, `${v.conds[c]} load factor`, `${v.conds[c]} kW`])]];
      for (const l of v.loads) rows.push([l.name, l.category, busById(v, l.busId)?.name ?? '', l.kW, l.qty, l.eff, l.pf, l.phases, l.duty, l.starter, l.essential ? 'yes' : '', inputKW(l).toFixed(2), loadCurrent(v, l).toFixed(1), ...COND_KEYS.flatMap((c) => [l.use[c]?.[0] ?? 0, l.use[c]?.[1] ?? 0, useKW(l, c).toFixed(1)])]);
      download(`${slug(v.name)}-load-analysis.csv`, csv(rows), 'text/csv');
    }
  });
  app.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.matches('[data-q]')) { q = t.value; const pos = t.selectionStart; render(); const n = $<HTMLInputElement>('[data-q]'); n.focus(); n.setSelectionRange(pos, pos); } });
  app.addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.matches('[data-cat]')) { catF = t.value; render(); } if (t.matches('[data-bus]')) { busF = t.value; render(); } });
  onChange(render);
}
