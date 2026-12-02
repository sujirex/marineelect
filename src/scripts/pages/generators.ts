/** Generators: sets, running plan per condition, N−1, emergency generator, motor-start dip, and the running policy. */
import { load, active, mutate } from '../../lib/store';
import type { Generator, GenKind } from '../../lib/model';
import { COND_KEYS, uid, todayIso, daysBetween } from '../../lib/model';
import { allPlans, genKW, genCurrent, mainSets, motorStartDip, busById, mainBus } from '../../lib/elec';
import { esc, date } from '../../lib/fmt';
import { demandFigure } from '../demand';
import { $, onChange, openDrawer, formVals, toast, opt, n0, noVessel } from '../ui';

const KIND: Record<GenKind, string> = { main: 'Main', emergency: 'Emergency', shaft: 'Shaft (PTO)', harbour: 'Harbour' };

/** equivalent circuit used for the voltage-dip estimate */
const dipFigure = `<svg viewBox="0 0 520 150" class="flow" role="img" aria-label="Equivalent circuit for the motor-start voltage dip: generator EMF behind transient reactance x'd feeding the motor's locked-rotor impedance">
  <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ah" /></marker></defs>
  <circle cx="60" cy="75" r="24" class="bx" /><text x="60" y="80" text-anchor="middle">E′</text>
  <path d="M84,75 H140" class="ar" style="marker-end:none" /><rect x="140" y="62" width="90" height="26" rx="4" class="bx k" /><text x="185" y="80" text-anchor="middle">x′d (sets)</text>
  <path d="M230,75 H300" class="ar" style="marker-end:none" /><circle cx="300" cy="75" r="4" class="ah" /><text x="300" y="58" text-anchor="middle">busbar U</text>
  <path d="M300,75 H360" class="ar" style="marker-end:none" /><rect x="360" y="62" width="110" height="26" rx="4" class="bx" /><text x="415" y="80" text-anchor="middle">Z start (motor)</text>
  <path d="M470,75 H500 V125 H40 V99" class="ar" style="marker-end:none" />
  <text x="260" y="142" text-anchor="middle" class="sm">ΔU ≈ x′d·Sstart ÷ (Ssets + x′d·Sstart) — on the combined kVA base of the sets on line</text></svg>`;

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = noVessel(); return; }
  const plans = allPlans(v), today = todayIso();
  const inst = mainSets(v).filter((g) => g.available).reduce((s, g) => s + genKW(g), 0);
  const eg = v.generators.filter((g) => g.kind === 'emergency');
  const egKW = eg.reduce((s, g) => s + genKW(g), 0);
  const peak = plans.filter((p) => p.cond !== 'emer').reduce((a, b) => (b.load.p > a.load.p ? b : a), plans[0]);
  const n1bad = plans.filter((p) => p.cond !== 'emer' && p.load.p && !p.n1ok);
  const em = plans.find((p) => p.cond === 'emer')!;
  const planRows = plans.map((p) => {
    const d = motorStartDip(v, p);
    if (!p.load.p) return `<tr><td class="nm">${esc(v.conds[p.cond])}</td><td colspan="8" class="muted">No load in this condition</td></tr>`;
    return `<tr><td class="nm">${esc(v.conds[p.cond])}<span class="sub">min ${v.minSets[p.cond] ?? 1} set${(v.minSets[p.cond] ?? 1) > 1 ? 's' : ''}</span></td>
      <td class="n">${n0(p.load.p)} kW<span class="sub">${n0(p.load.s)} kVA · pf ${p.load.pf.toFixed(2)}</span></td>
      <td style="white-space:nowrap">${p.online.map((g) => esc(g.name)).join('<br>') || '<span class="chip bad">none</span>'}</td>
      <td class="n">${n0(p.onlineKW)} kW</td>
      <td class="n"><span class="chip ${!p.ok ? 'bad' : p.loadPct > v.genTarget * 100 - 5 ? 'warn' : 'ok'}">${isFinite(p.loadPct) ? p.loadPct.toFixed(0) : '—'} %</span><span class="sub">kVA ${isFinite(p.kvaPct) ? p.kvaPct.toFixed(0) : '—'} %</span></td>
      <td class="n">${n0(p.reserveKW)} kW</td>
      <td class="n">${p.cond === 'emer' ? '—' : `<span class="chip ${p.n1ok ? 'ok' : v.grt >= 500 ? 'bad' : 'warn'}">${n0(p.n1KW)} kW</span>`}</td>
      <td class="n">${d.load ? `<span class="chip ${d.ok ? 'ok' : 'warn'}">${d.dipPct.toFixed(1)} %</span><span class="sub">${esc(d.load.name)} · ${n0(d.startKVA)} kVA</span>` : '—'}</td></tr>`;
  }).join('');
  const sets = v.generators.map((g) => {
    const svc = g.lastService ? daysBetween(g.lastService, today) : null;
    return `<tr${g.available ? '' : ' class="muted"'}><td class="nm">${esc(g.name)}<span class="sub">${KIND[g.kind]} · ${esc(busById(v, g.busId)?.name ?? '—')}</span></td>
      <td class="n">${g.ratedKVA} kVA<span class="sub">${n0(genKW(g))} kW · pf ${g.pf}</span></td><td class="n">${n0(genCurrent(g))} A<span class="sub">${g.voltage} V</span></td>
      <td>${esc(`${g.make} ${g.model}`.trim() || '—')}<span class="sub">${g.rpm ? g.rpm + ' rpm · ' : ''}${esc(g.primeMover)}</span></td>
      <td class="n">${g.xd1} / ${g.xd2}</td><td class="n">${n0(g.runHours)}</td><td>${g.lastService ? date(g.lastService) : '—'}${svc != null ? `<span class="sub">${svc} d ago</span>` : ''}</td>
      <td>${g.available ? '<span class="chip ok">Available</span>' : '<span class="chip bad">Out of service</span>'}</td>
      <td><button type="button" class="btn sm" data-edit="${esc(g.id)}">Edit</button></td></tr>`;
  }).join('');
  app.innerHTML = `<div class="ph"><div><h1>Generators</h1><p>${esc(v.name)}: which sets run in each condition, how loaded they are, and whether the ship keeps its services with the largest set stopped.</p></div>
    <div class="acts"><button type="button" class="btn" data-policy>Running policy</button><button type="button" class="btn primary" data-add>+ Generator</button></div></div>
    <div class="grid g4">
      <div class="kpi"><span>Main sets</span><strong>${n0(inst)} kW</strong><small>${mainSets(v).filter((g) => g.available).length} available · target ${(v.genTarget * 100).toFixed(0)} %</small></div>
      <div class="kpi"><span>Peak demand</span><strong>${n0(peak?.load.p ?? 0)} kW</strong><small>${esc(peak ? v.conds[peak.cond] : '—')}</small></div>
      <div class="kpi ${n1bad.length ? (v.grt >= 500 ? 'bad' : 'warn') : 'good'}"><span>Largest set stopped</span><strong>${n1bad.length ? 'Short' : 'OK'}</strong><small>${n1bad.length ? esc(n1bad.map((p) => v.conds[p.cond]).join(', ')) : 'All conditions covered'}${v.grt < 500 ? ' · not required under 500 GT' : ''}</small></div>
      <div class="kpi ${!eg.length ? (v.grt >= 500 ? 'bad' : '') : em.load.p > egKW ? 'bad' : 'good'}"><span>Emergency generator</span><strong>${eg.length ? `${n0(egKW)} kW` : 'None'}</strong><small>${eg.length ? `emergency load ${n0(em.load.p)} kW (${egKW ? ((em.load.p / egKW) * 100).toFixed(0) : '—'} %)` : 'battery or not entered'}</small></div>
    </div>
    <div class="card"><h2>Running plan by condition</h2>
      <div class="tw"><table class="t"><thead><tr><th>Condition</th><th class="n">Demand</th><th>Sets on line</th><th class="n">Capacity</th><th class="n">Loading</th><th class="n">Reserve</th><th class="n" title="Installed available main capacity minus the largest set">Largest set out</th><th class="n">Start dip</th></tr></thead><tbody>${planRows}</tbody></table></div>
      <p class="fine">Sets are brought on largest first until demand is at or under the ${(v.genTarget * 100).toFixed(0)} % target in both kW and kVA, with at least the minimum number set in the running policy. "Largest set out" is SOLAS II-1/41: with any one set stopped the rest must carry the normal operational load. Start dip: the largest motor that runs in the condition, started with the sets of the plan on line.</p></div>
    <div class="card"><h2>Demand and capacity</h2>${demandFigure(v)}</div>
    <div class="card"><h2>Sets</h2><div class="tw"><table class="t"><thead><tr><th>Set</th><th class="n">Rating</th><th class="n">Current</th><th>Engine</th><th class="n">x′d / x″d</th><th class="n">Hours</th><th>Last service</th><th>Status</th><th><span class="sr-only">Edit</span></th></tr></thead><tbody>${sets || '<tr><td colspan="9" class="empty">No generators yet.</td></tr>'}</tbody></table></div></div>
    <div class="grid g2">
      <div class="card"><h2>How the start dip is estimated</h2>${dipFigure}
        <p class="fine">Starting current is taken as a multiple of rated current: direct on line 6.5, star-delta 2.2, soft starter 3, frequency converter 1.1. Class practice (IEC 60092-301) limits the transient dip to 15 %, recovering within 1.5 s. A larger dip calls for another set on line before starting, or a softer starter.</p></div>
      <div class="card"><h2>Emergency source</h2><div class="calc">
        <div class="r"><span>Emergency generator(s)</span><b>${eg.length ? eg.map((g) => `${esc(g.name)} ${g.ratedKVA} kVA`).join(', ') : '—'}</b></div>
        <div class="r"><span>Emergency condition load</span><b>${n0(em.load.p)} kW · ${n0(em.load.s)} kVA</b></div>
        <div class="r"><span>Loading</span><b>${eg.length && egKW ? ((em.load.p / egKW) * 100).toFixed(0) + ' %' : '—'}</b></div>
        <div class="r"><span>Largest start</span><b>${(() => { const d = motorStartDip(v, em); return d.load ? `${esc(d.load.name)} — ${d.dipPct.toFixed(1)} %` : '—'; })()}</b></div></div>
        <p class="fine">SOLAS II-1/42–43: the emergency generator starts automatically and takes the load within 45 s, and carries the listed services for 18 h (cargo ships) or 36 h (passenger ships). Test weekly; see Maintenance.</p></div>
    </div>`;
}

function editGen(id: string | null) {
  const v = active(load())!; const isNew = !id;
  const g: Generator = id ? structuredClone(v.generators.find((x) => x.id === id)!) : { id: uid('g'), name: `Generator No.${v.generators.length + 1}`, busId: mainBus(v)?.id ?? v.buses[0]?.id ?? '', kind: 'main', ratedKVA: 1000, pf: 0.8, voltage: mainBus(v)?.voltage ?? 440, xd1: 0.25, xd2: 0.15, make: '', model: '', rpm: 900, primeMover: 'Diesel', runHours: 0, lastService: '', available: true };
  openDrawer({
    title: isNew ? 'New generator' : `Edit · ${g.name}`, saveLabel: isNew ? 'Add' : 'Save',
    body: `<div class="fgrid">
      <label class="f wide">Name<input type="text" name="name" value="${esc(g.name)}" maxlength="60" /></label>
      <label class="f">Type<select name="kind">${Object.entries(KIND).map(([k, t]) => opt(k, t, g.kind)).join('')}</select></label>
      <label class="f">Connected to<select name="busId">${v.buses.map((b) => opt(b.id, b.name, g.busId)).join('')}</select></label>
      <label class="f">Rating kVA<input type="number" name="ratedKVA" min="1" step="1" value="${g.ratedKVA}" /></label>
      <label class="f">Rated pf<input type="number" name="pf" min="0.5" max="1" step="0.01" value="${g.pf}" /></label>
      <label class="f">Voltage V<input type="number" name="voltage" min="100" step="1" value="${g.voltage}" /></label>
      <label class="f">x′d transient (pu)<input type="number" name="xd1" min="0.05" max="0.6" step="0.01" value="${g.xd1}" /></label>
      <label class="f">x″d sub-transient (pu)<input type="number" name="xd2" min="0.05" max="0.4" step="0.01" value="${g.xd2}" /></label>
      <label class="f">Engine make<input type="text" name="make" value="${esc(g.make)}" maxlength="40" /></label>
      <label class="f">Model<input type="text" name="model" value="${esc(g.model)}" maxlength="40" /></label>
      <label class="f">Speed rpm<input type="number" name="rpm" min="0" step="1" value="${g.rpm}" /></label>
      <label class="f">Prime mover<input type="text" name="primeMover" value="${esc(g.primeMover)}" maxlength="30" /></label>
      <label class="f">Running hours<input type="number" name="runHours" min="0" step="1" value="${g.runHours}" /></label>
      <label class="f">Last service<input type="date" name="lastService" value="${esc(g.lastService)}" /></label>
      <label class="f" style="align-self:end;display:flex;gap:8px;align-items:center"><input type="checkbox" name="available" ${g.available ? 'checked' : ''} /> Available for service</label></div>
      <p class="fine">x′d and x″d are on the generator's data sheet; typical values 0.20–0.30 and 0.12–0.18. They set the start dip and the fault level.</p>`,
    onSave: (f) => {
      const x = formVals(f);
      const n: Generator = { ...g, name: x.name, kind: x.kind as GenKind, busId: x.busId, ratedKVA: +x.ratedKVA, pf: +x.pf, voltage: +x.voltage, xd1: +x.xd1, xd2: +x.xd2, make: x.make, model: x.model, rpm: +x.rpm, primeMover: x.primeMover, runHours: +x.runHours, lastService: x.lastService, available: f.querySelector<HTMLInputElement>('[name=available]')!.checked };
      if (!n.name) return 'Name is required.';
      if (!(n.ratedKVA > 0) || !(n.pf > 0 && n.pf <= 1)) return 'Rating and power factor must be valid.';
      const b = busById(v, n.busId); if (b && Math.abs(b.voltage - n.voltage) > b.voltage * 0.1) return `The set is ${n.voltage} V but ${b.name} is ${b.voltage} V.`;
      mutate((vv) => { if (isNew) vv.generators.push(n); else vv.generators = vv.generators.map((y) => (y.id === n.id ? n : y)); });
      toast(isNew ? 'Generator added' : 'Saved');
    },
    onDelete: isNew ? undefined : () => {
      if (!confirm(`Delete ${g.name} and its cable?`)) return false;
      mutate((vv) => { vv.generators = vv.generators.filter((y) => y.id !== g.id); vv.cables = vv.cables.filter((c) => !(c.to.kind === 'gen' && c.to.id === g.id)); });
      toast('Generator deleted');
    },
  });
}

function policy() {
  const v = active(load())!;
  openDrawer({
    title: 'Running policy',
    body: `<label class="f">Loading target for sets on line (%)<input type="number" name="target" min="50" max="100" step="1" value="${Math.round(v.genTarget * 100)}" /></label>
      <fieldset class="card" style="box-shadow:none"><legend class="muted">Minimum sets on line and diversity on intermittent loads</legend>
      <div class="use-grid"><span class="h">Condition</span><span class="h">Min sets</span><span class="h">Diversity</span>
      ${COND_KEYS.map((c) => `<span>${esc(v.conds[c])}</span><input type="number" name="min_${c}" min="0" max="12" step="1" value="${v.minSets[c] ?? 1}" aria-label="${esc(v.conds[c])}: minimum sets" /><input type="number" name="div_${c}" min="0" max="1" step="0.05" value="${v.diversity[c]}" aria-label="${esc(v.conds[c])}: diversity" />`).join('')}</div></fieldset>
      <p class="fine">Typical: 80–85 % target; two sets for manoeuvring; diversity 0.5 for intermittent loads at sea, up to 0.7–0.8 where intermittent loads run together (cranes, cargo pumps, towing).</p>`,
    onSave: (f) => {
      const x = formVals(f), t = +x.target;
      if (!(t >= 50 && t <= 100)) return 'Target between 50 and 100 %.';
      mutate((vv) => { vv.genTarget = t / 100; for (const c of COND_KEYS) { vv.minSets[c] = Math.max(0, Math.round(+x['min_' + c] || 0)); vv.diversity[c] = Math.min(1, Math.max(0, +x['div_' + c] || 0)); } });
      toast('Running policy saved');
    },
  });
}

export function init() {
  const app = $('#app');
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const ed = t.closest<HTMLElement>('[data-edit]'); if (ed) editGen(ed.dataset.edit!);
    if (t.closest('[data-add]')) editGen(null);
    if (t.closest('[data-policy]')) policy();
  });
  onChange(render);
}
