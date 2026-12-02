/** Cable schedule with IEC 60092-352 checks, insulation records and the cable editor with size suggestion. */
import { load, active, mutate } from '../../lib/store';
import type { Cable, CableTo, Insulation, Vessel, IRReading } from '../../lib/model';
import { INSULATION, uid, todayIso } from '../../lib/model';
import { checkCable, faultLevels, autoSize, busById, busVD, cableIz, coreFactor, ambientFactor, tempClassFactor, I0_90, SIZES, VD_LIMIT, IR_MIN_MOHM, rAt, xAt } from '../../lib/elec';
import type { CableCheck } from '../../lib/elec';
import { esc, date } from '../../lib/fmt';
import { $, $$, onChange, openDrawer, formVals, toast, opt, n0, n1, download, csv, slug, noVessel } from '../ui';

const params = new URLSearchParams(location.search);
let q = params.get('q') ?? '';
let statusF = params.get('status') ?? '';
let busF = '';

export const toName = (v: Vessel, t: CableTo) =>
  t.kind === 'text' ? t.name : t.kind === 'load' ? v.loads.find((l) => l.id === t.id)?.name ?? '(deleted consumer)' : t.kind === 'bus' ? busById(v, t.id)?.name ?? '(deleted board)' : v.generators.find((g) => g.id === t.id)?.name ?? '(deleted set)';
const cableSpec = (c: Cable) => `${c.parallel > 1 ? c.parallel + ' × ' : ''}${c.cores === 1 ? '3 × 1C' : c.cores + 'C'} × ${c.sizeMm2} mm²`;
const lastIR = (c: Cable) => (c.ir.length ? [...c.ir].sort((a, b) => a.date.localeCompare(b.date)).at(-1)! : null);

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = noVessel(); return; }
  const fl = faultLevels(v), vd = new Map<string, number>();
  const all = v.cables.map((c) => ({ c, k: checkCable(v, c, fl, vd) }));
  const ql = q.toLowerCase();
  const rows = all.filter(({ c, k }) => (!ql || c.tag.toLowerCase().includes(ql) || toName(v, c.to).toLowerCase().includes(ql) || c.route.toLowerCase().includes(ql)) && (!statusF || k.status === statusF) && (!busF || c.fromBusId === busF))
    .sort((a, b) => (a.k.status === b.k.status ? a.c.tag.localeCompare(b.c.tag, undefined, { numeric: true }) : ['bad', 'warn', 'ok'].indexOf(a.k.status) - ['bad', 'warn', 'ok'].indexOf(b.k.status)));
  const cnt = (s: string) => all.filter((x) => x.k.status === s).length;
  const lowIR = all.filter(({ c }) => { const r = lastIR(c); return r && r.mohm < 2; }).length;
  const tr = rows.map(({ c, k }) => {
    const ir = lastIR(c);
    return `<tr class="${k.status === 'bad' ? 'crit' : ''}"><td class="nm"><span class="code">${esc(c.tag)}</span><span class="sub">${esc(c.route)}</span></td>
      <td>${esc(busById(v, c.fromBusId)?.name ?? '—')} → ${esc(toName(v, c.to))}</td>
      <td class="n">${cableSpec(c)}<span class="sub">${esc(INSULATION[c.insulation].label)}${c.bunched ? ' · bunched' : ''}${c.ambientC !== 45 ? ` · ${c.ambientC} °C` : ''}</span></td>
      <td class="n">${c.lengthM} m</td><td class="n">${n1(k.ib)} A${c.measuredA ? `<span class="sub">meas. ${c.measuredA} A</span>` : ''}</td>
      <td class="n">${k.iz ? n0(k.iz) + ' A' : '—'}<span class="sub">${k.izSource === 'maker' ? 'maker' : k.izSource === 'table' ? 'IEC table' : 'enter rating'}</span></td>
      <td class="n"><span class="mini"><span class="tr"><span class="fi" style="width:${Math.min(100, k.util * 100).toFixed(0)}%;${k.util > 1 ? 'background:var(--fail)' : k.util > 0.9 ? 'background:var(--warn)' : ''}"></span></span><b>${k.iz ? (k.util * 100).toFixed(0) + '%' : '—'}</b></span></td>
      <td class="n">${k.vdPct.toFixed(2)} %<span class="sub">Σ ${k.vdTotal.toFixed(2)} %</span></td>
      <td class="n">${ir ? `${ir.mohm < 1 ? ir.mohm.toFixed(2) : n1(ir.mohm)} MΩ<span class="sub">${date(ir.date)}</span>` : '—'}</td>
      <td class="chk">${k.status === 'ok' ? '<span class="chip ok">OK</span>' : `<span class="chip ${k.status}" data-tip="${esc(k.issues.join('\n'))}" tabindex="0">${k.status === 'bad' ? 'Fix' : 'Watch'}</span>`}${k.issues.length && k.status !== 'ok' ? `<span class="sub">${esc(k.issues[0])}</span>` : ''}</td>
      <td><button type="button" class="btn sm" data-edit="${esc(c.id)}">Edit</button></td></tr>`;
  }).join('');
  app.innerHTML = `<div class="ph"><div><h1>Cables</h1><p>${esc(v.name)}: ${v.cables.length} cables checked against the design current of the circuit each one feeds, the IEC 60092-352 rating after derating, voltage drop from the main switchboard (limit ${VD_LIMIT} %), short-circuit withstand and insulation records.</p></div>
    <div class="acts"><button type="button" class="btn" data-csv>CSV</button><button type="button" class="btn primary" data-add>+ Cable</button></div></div>
    <div class="grid g4">
      <div class="kpi ${cnt('bad') ? 'bad' : 'good'}"><span>Failed a check</span><strong>${cnt('bad')}</strong><small>over-current, voltage drop, insulation, fault</small></div>
      <div class="kpi ${cnt('warn') ? 'warn' : ''}"><span>To watch</span><strong>${cnt('warn')}</strong><small>above 90 % rating, falling IR, notes</small></div>
      <div class="kpi"><span>Passing</span><strong>${cnt('ok')}</strong><small>of ${v.cables.length}</small></div>
      <div class="kpi ${lowIR ? 'warn' : ''}"><span>Insulation &lt; 2 MΩ</span><strong>${lowIR}</strong><small>minimum ${IR_MIN_MOHM} MΩ in service</small></div>
    </div>
    <div class="card"><div class="filters">
      <input type="search" placeholder="Tag, consumer or route" aria-label="Search cables" value="${esc(q)}" data-q />
      <select aria-label="Status" data-st>${opt('', 'Any status', statusF)}${opt('bad', 'Failed a check', statusF)}${opt('warn', 'To watch', statusF)}${opt('ok', 'Passing', statusF)}</select>
      <select aria-label="From board" data-bus>${opt('', 'All boards', busF)}${v.buses.map((b) => opt(b.id, b.name, busF)).join('')}</select>
      <span class="fine">${rows.length} shown</span></div>
      <div class="tw"><table class="t"><thead><tr><th>Tag</th><th>From → to</th><th class="n">Cable</th><th class="n">Length</th><th class="n">Ib</th><th class="n">Iz</th><th class="n">Use</th><th class="n">ΔU</th><th class="n">Last IR</th><th>Check</th><th><span class="sr-only">Edit</span></th></tr></thead><tbody>${tr || '<tr><td colspan="11" class="empty">No cables match.</td></tr>'}</tbody></table></div>
      <p class="fine">Ib: rated current of the consumer, generator or transformer fed, or the maximum demand of a sub-board. Iz: IEC 60092-352 single-core rating (90 °C, 45 °C ambient) × core factor (2-core 0.85, 3/4-core 0.70) × conductor-temperature class × ambient × 0.85 if bunched × parallel runs — or the maker's rating when entered (required above 1 kV). ΔU: this cable; Σ: from the main switchboard.</p></div>`;
}

function derating(c: Cable, volts: number) {
  if (c.ratingA) return `<p class="fine">Maker's rating used: ${c.ratingA} A per run × ${c.parallel} = ${c.ratingA * c.parallel} A.</p>`;
  if (volts > 1000) return '<p class="fine">HV cable: enter the maker\'s current rating for the installation (IEC 60092-354 cable).</p>';
  const i = SIZES.indexOf(c.sizeMm2); if (i < 0) return '';
  const tmax = INSULATION[c.insulation].tmax;
  const f = [['Single-core, 90 °C, 45 °C', `${I0_90[i]} A`], [`Conductor class ${tmax} °C`, `× ${tempClassFactor(tmax).toFixed(3)}`], [c.cores === 1 ? 'Single-core (trefoil)' : `${c.cores}-core`, `× ${coreFactor(c.cores).toFixed(2)}`], [`Ambient ${c.ambientC} °C`, `× ${ambientFactor(tmax, c.ambientC).toFixed(3)}`], [c.bunched ? 'Bunched, more than six' : 'Not bunched', `× ${c.bunched ? '0.85' : '1.00'}`], ['Parallel runs', `× ${c.parallel}`], ['Rating Iz', `${n0(cableIz(c, volts).iz)} A`]];
  return `<div class="calc">${f.map(([a, b]) => `<div class="r"><span>${a}</span><b>${b}</b></div>`).join('')}<div class="r"><span>R at ${tmax} °C / X at ${'{f}'} Hz</span><b>${rAt(c.sizeMm2, tmax).toFixed(4)} / ${'{x}'} Ω/km</b></div></div>`;
}

function edit(id: string | null) {
  const v = active(load())!; const isNew = !id;
  const c: Cable = id ? structuredClone(v.cables.find((x) => x.id === id)!) : { id: uid('c'), tag: `C-${String(v.cables.length + 1).padStart(3, '0')}`, fromBusId: v.buses[0]?.id ?? '', to: { kind: 'text', name: '' }, lengthM: 20, sizeMm2: 2.5, cores: 3, parallel: 1, insulation: 'HEPR', ambientC: 45, bunched: true, route: '', ir: [], condition: 'Normal' };
  const fl = faultLevels(v);
  const k: CableCheck | null = isNew ? null : checkCable(v, c, fl);
  const toVal = c.to.kind === 'text' ? 'text:' : `${c.to.kind}:${c.to.id}`;
  const targets = [
    ...v.loads.map((l) => [`load:${l.id}`, `Consumer · ${l.name}`]),
    ...v.buses.filter((b) => b.parentId).map((b) => [`bus:${b.id}`, `Board · ${b.name}`]),
    ...v.generators.map((g) => [`gen:${g.id}`, `Generator · ${g.name}`]),
  ];
  const from = busById(v, c.fromBusId), volts = from?.voltage ?? 440;
  const sug = k ? (() => { const up = c.to.kind === 'gen' ? 0 : busVD(v, c.fromBusId); const s = autoSize(c, k.ib, Math.min(k.volts, 1000), k.pf || 0.85, 3, v.freq, Math.max(1, VD_LIMIT - up - 0.2)); return s; })() : null;
  const irRow = (r: IRReading, i: number) => `<div class="ir-row" data-ir="${i}"><input type="date" value="${esc(r.date)}" aria-label="IR reading ${i + 1} date" data-ird /><input type="number" min="0" step="0.01" value="${r.mohm}" aria-label="IR reading ${i + 1} MΩ" data-irv /><input type="number" step="1" value="${r.tempC ?? ''}" aria-label="IR reading ${i + 1} temperature °C" data-irt placeholder="°C" /><button type="button" class="icon-btn" data-ir-del aria-label="Remove reading ${i + 1}">×</button></div>`;
  openDrawer({
    title: isNew ? 'New cable' : `Cable ${c.tag}`, saveLabel: isNew ? 'Add' : 'Save',
    body: `${k && k.issues.length ? `<ul class="alerts">${k.issues.map((i) => `<li class="${k.status}"><span>${esc(i)}</span></li>`).join('')}</ul>` : ''}
    <div class="fgrid">
      <label class="f">Tag<input type="text" name="tag" value="${esc(c.tag)}" maxlength="24" /></label>
      <label class="f">From board<select name="fromBusId">${v.buses.map((b) => opt(b.id, b.name, c.fromBusId)).join('')}</select></label>
      <label class="f wide">To<select name="to">${opt('text:', 'Other (type below)', toVal)}${targets.map(([a, b]) => opt(a, b, toVal)).join('')}</select></label>
      <label class="f wide" data-totext ${c.to.kind === 'text' ? '' : 'hidden'}>Destination<input type="text" name="toName" value="${esc(c.to.kind === 'text' ? c.to.name : '')}" maxlength="80" /></label>
      <label class="f">Length m<input type="number" name="lengthM" min="1" step="1" value="${c.lengthM}" /></label>
      <label class="f">Size mm²<select name="sizeMm2">${SIZES.map((s) => opt(String(s), String(s), c.sizeMm2)).join('')}</select></label>
      <label class="f">Cores<select name="cores">${opt('1', 'Single-core (3 per run)', c.cores)}${opt('2', '2-core', c.cores)}${opt('3', '3-core', c.cores)}${opt('4', '4-core', c.cores)}</select></label>
      <label class="f">Parallel runs<input type="number" name="parallel" min="1" max="12" step="1" value="${c.parallel}" /></label>
      <label class="f">Insulation<select name="insulation">${Object.entries(INSULATION).map(([a, b]) => opt(a, b.label, c.insulation)).join('')}</select></label>
      <label class="f">Ambient °C<input type="number" name="ambientC" min="20" max="80" step="1" value="${c.ambientC}" /></label>
      <label class="f" style="align-self:end;display:flex;gap:8px;align-items:center"><input type="checkbox" name="bunched" ${c.bunched ? 'checked' : ''} /> Bunched with more than six</label>
      <label class="f">Maker's rating A (optional)<input type="number" name="ratingA" min="0" step="1" value="${c.ratingA ?? ''}" placeholder="from table" /></label>
      <label class="f">Measured current A<input type="number" name="measuredA" min="0" step="1" value="${c.measuredA ?? ''}" /></label>
      <label class="f">Condition<select name="condition">${['Normal', 'Monitor', 'Insulation low', 'Earth fault', 'Damaged', 'Replaced'].map((s) => opt(s, s, c.condition)).join('')}</select></label>
      <label class="f wide">Route<input type="text" name="route" value="${esc(c.route)}" maxlength="80" /></label>
      <label class="f wide">Notes<textarea name="notes" maxlength="500">${esc(c.notes ?? '')}</textarea></label></div>
    ${k ? `<fieldset class="card" style="box-shadow:none"><legend class="muted">Rating and voltage drop</legend>${derating(c, volts).replace('{f}', String(v.freq)).replace('{x}', xAt(c.sizeMm2, v.freq).toFixed(3))}
      <div class="calc" style="margin-top:6px"><div class="r"><span>Design current Ib</span><b>${n1(k.ib)} A</b></div><div class="r"><span>Voltage drop, this cable / from MSB</span><b>${k.vdPct.toFixed(2)} % / ${k.vdTotal.toFixed(2)} %</b></div>
      <div class="r"><span>Short-circuit withstand (${k.tClear} s)</span><b>${k.withstandKA.toFixed(1)} kA${k.faultKA ? ` · fault level ${k.faultKA.toFixed(1)} kA` : ''}</b></div></div>
      ${sug && (sug.sizeMm2 !== c.sizeMm2 || sug.parallel !== c.parallel) ? `<p class="fine">Smallest size meeting Ib and the remaining voltage-drop budget: <b>${sug.parallel > 1 ? sug.parallel + ' × ' : ''}${sug.sizeMm2} mm²</b> <button type="button" class="btn sm" data-apply="${sug.sizeMm2}|${sug.parallel}">Use it</button></p>` : '<p class="fine">Size is the smallest that meets the design current and voltage-drop budget, or larger.</p>'}</fieldset>` : ''}
    <fieldset class="card" style="box-shadow:none"><legend class="muted">Insulation resistance records (MΩ at 500 V DC)</legend>
      <div class="ir-list" data-irs>${[...c.ir].sort((a, b) => a.date.localeCompare(b.date)).map(irRow).join('')}</div>
      <div style="margin-top:8px"><button type="button" class="btn sm" data-ir-add>+ Reading</button> <span class="fine">Minimum ${IR_MIN_MOHM} MΩ in service; a steady fall matters more than one low value — compare at similar temperature.</span></div></fieldset>`,
    onOpen: (dr) => {
      dr.addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.name === 'to') ($('[data-totext]', dr) as HTMLElement).hidden = t.value !== 'text:'; });
      dr.addEventListener('click', (e) => {
        const t = e.target as HTMLElement;
        if (t.closest('[data-ir-add]')) { const list = $('[data-irs]', dr); list.insertAdjacentHTML('beforeend', irRow({ date: todayIso(), mohm: 100 }, $$('.ir-row', dr).length)); }
        const del = t.closest('[data-ir-del]'); if (del) del.closest('.ir-row')!.remove();
        const ap = t.closest<HTMLElement>('[data-apply]'); if (ap) { const [s, p] = ap.dataset.apply!.split('|'); ($('[name=sizeMm2]', dr) as HTMLSelectElement).value = s; ($('[name=parallel]', dr) as HTMLInputElement).value = p; if (+s >= 150) ($('[name=cores]', dr) as HTMLSelectElement).value = '1'; toast('Size set — Save to keep it'); }
      });
    },
    onSave: (f, dr) => {
      const x = formVals(f);
      const [kind, tid] = x.to.split(':');
      const to: CableTo = kind === 'text' ? { kind: 'text', name: x.toName } : { kind: kind as 'load' | 'bus' | 'gen', id: tid };
      const ir: IRReading[] = $$('.ir-row', dr).map((r) => ({ date: ($('[data-ird]', r) as HTMLInputElement).value, mohm: +($('[data-irv]', r) as HTMLInputElement).value, tempC: ($('[data-irt]', r) as HTMLInputElement).value ? +($('[data-irt]', r) as HTMLInputElement).value : undefined })).filter((r) => r.date);
      const n: Cable = { ...c, tag: x.tag, fromBusId: x.fromBusId, to, lengthM: +x.lengthM, sizeMm2: +x.sizeMm2, cores: +x.cores as Cable['cores'], parallel: Math.max(1, Math.round(+x.parallel)), insulation: x.insulation as Insulation, ambientC: +x.ambientC, bunched: f.querySelector<HTMLInputElement>('[name=bunched]')!.checked, ratingA: x.ratingA ? +x.ratingA : undefined, measuredA: x.measuredA ? +x.measuredA : undefined, condition: x.condition as Cable['condition'], route: x.route, notes: x.notes, ir };
      if (!n.tag) return 'Tag is required.';
      if (v.cables.some((y) => y.id !== n.id && y.tag.toLowerCase() === n.tag.toLowerCase())) return `Tag ${n.tag} is already used.`;
      if (to.kind === 'text' && !to.name) return 'Enter where the cable goes.';
      if (to.kind === 'bus' && to.id === n.fromBusId) return 'A cable cannot run from a board to itself.';
      if (!(n.lengthM > 0)) return 'Length must be above zero.';
      if (ir.some((r) => !(r.mohm >= 0))) return 'Insulation readings must be numbers.';
      mutate((vv) => { if (isNew) vv.cables.push(n); else vv.cables = vv.cables.map((y) => (y.id === n.id ? n : y)); });
      toast(isNew ? 'Cable added' : 'Saved');
    },
    onDelete: isNew ? undefined : () => { if (!confirm(`Delete cable ${c.tag}?`)) return false; mutate((vv) => { vv.cables = vv.cables.filter((y) => y.id !== c.id); }); toast('Cable deleted'); },
  });
}

export function init() {
  const app = $('#app');
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const ed = t.closest<HTMLElement>('[data-edit]'); if (ed) edit(ed.dataset.edit!);
    if (t.closest('[data-add]')) edit(null);
    if (t.closest('[data-csv]')) {
      const v = active(load())!, fl = faultLevels(v), vd = new Map<string, number>();
      const rows: unknown[][] = [['Tag', 'From', 'To', 'Route', 'Length m', 'Runs', 'Cores', 'Size mm2', 'Insulation', 'Ambient C', 'Bunched', 'Ib A', 'Iz A', 'Rating source', 'Use %', 'dU %', 'dU from MSB %', 'Last IR MOhm', 'IR date', 'Condition', 'Check', 'Issues']];
      for (const c of v.cables) { const k = checkCable(v, c, fl, vd), r = lastIR(c); rows.push([c.tag, busById(v, c.fromBusId)?.name ?? '', toName(v, c.to), c.route, c.lengthM, c.parallel, c.cores, c.sizeMm2, c.insulation, c.ambientC, c.bunched ? 'yes' : '', k.ib.toFixed(1), k.iz.toFixed(0), k.izSource, (k.util * 100).toFixed(0), k.vdPct.toFixed(2), k.vdTotal.toFixed(2), r?.mohm ?? '', r?.date ?? '', c.condition, k.status, k.issues.join('; ')]); }
      download(`${slug(v.name)}-cables.csv`, csv(rows), 'text/csv');
    }
  });
  app.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.matches('[data-q]')) { q = t.value; const pos = t.selectionStart; render(); const n = $<HTMLInputElement>('[data-q]'); n.focus(); n.setSelectionRange(pos, pos); } });
  app.addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.matches('[data-st]')) { statusF = t.value; render(); } if (t.matches('[data-bus]')) { busF = t.value; render(); } });
  onChange(render);
}
