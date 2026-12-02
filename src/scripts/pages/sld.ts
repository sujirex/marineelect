/** Single-line diagram page: condition picker, the drawing, and a details panel for the selected element. */
import { load, active } from '../../lib/store';
import type { CondKey } from '../../lib/model';
import { BUS_KINDS, STARTERS } from '../../lib/model';
import { checkCable, faultLevels, genPlan, busDemand, subtree, genCurrent, genKW, loadCurrent, inputKW, busById } from '../../lib/elec';
import type { CableCheck } from '../../lib/elec';
import { sld } from '../../lib/draw/sld';
import { esc } from '../../lib/fmt';
import { $, onChange, getCond, condSeg, bindCond, n0, n1 } from '../ui';

let cond: CondKey = getCond();
let sel: string | null = null;
let fit = false;

function details(checks: Map<string, CableCheck>) {
  const v = active(load()); if (!v || !sel) return '<p class="muted">Select a switchboard, generator or consumer in the diagram (click, or Tab and Enter) to see its figures here.</p>';
  const [k, id] = [sel.slice(0, 1), sel.slice(2)];
  const row = (a: string, b: string) => `<div class="r"><span>${a}</span><b>${b}</b></div>`;
  if (k === 'b') {
    const b = busById(v, id); if (!b) return '';
    const d = busDemand(v, subtree(v, b.id), cond), fl = faultLevels(v).get(b.id);
    const ia = (d.s * 1000) / ((b.phases === 3 ? Math.sqrt(3) : 1) * b.voltage);
    return `<h3>${esc(b.name)}</h3><div class="calc">${row('Type', BUS_KINDS[b.kind])}${row('Voltage', `${b.voltage} V, ${b.phases}-phase`)}${b.location ? row('Location', esc(b.location)) : ''}
      ${row(`Demand, ${esc(v.conds[cond])}`, `${n0(d.p)} kW · ${n0(d.s)} kVA`)}${row('Current', `${n0(ia)} A${b.ratedA ? ` of ${b.ratedA} A busbar` : ''}`)}
      ${fl ? row('Fault level I″k', `${fl.ikKA.toFixed(1)} kA${b.icuKA ? ` (breakers ${b.icuKA} kA)` : ''}`) : ''}${b.feed === 'tx' ? row('Transformer', `${b.txKVA} kVA, uk ${b.txUk} %`) : ''}</div>
      <p class="fine"><a href="/particulars/">Edit boards</a> · <a href="/fault-level/">Fault level</a></p>`;
  }
  if (k === 'g') {
    const g = v.generators.find((x) => x.id === id); if (!g) return '';
    const p = genPlan(v, cond), on = p.online.some((x) => x.id === g.id);
    return `<h3>${esc(g.name)}</h3><div class="calc">${row('Rating', `${g.ratedKVA} kVA · ${n0(genKW(g))} kW at pf ${g.pf}`)}${row('Rated current', `${n0(genCurrent(g))} A at ${g.voltage} V`)}
      ${row('Engine', esc(`${g.make} ${g.model}${g.rpm ? `, ${g.rpm} rpm` : ''}`))}${row('Reactance x′d / x″d', `${g.xd1} / ${g.xd2} pu`)}${row('Running hours', n0(g.runHours))}
      ${row(esc(v.conds[cond]), on ? `on line — ${p.loadPct.toFixed(0)} % shared load` : 'off line')}</div><p class="fine"><a href="/generators/">Generators</a></p>`;
  }
  const l = v.loads.find((x) => x.id === id); if (!l) return '';
  const cab = v.cables.find((c) => c.to.kind === 'load' && c.to.id === l.id), ck = cab ? checks.get(cab.id) : undefined;
  const u = l.use[cond];
  return `<h3>${esc(l.name)}</h3><div class="calc">${row('Rating', `${l.qty > 1 ? l.qty + ' × ' : ''}${l.kW} kW, η ${l.eff}, pf ${l.pf}`)}${row('Input per unit', `${n1(inputKW(l))} kW · ${n1(loadCurrent(v, l))} A`)}
    ${row('Starter', STARTERS[l.starter])}${row('Duty', l.duty === 'C' ? 'Continuous' : l.duty === 'I' ? 'Intermittent' : 'Standby')}
    ${row(esc(v.conds[cond]), u && u[0] ? `${u[0]} at ${Math.round(u[1] * 100)} % = ${n1(u[0] * u[1] * inputKW(l))} kW` : 'not running')}
    ${cab ? row('Cable', `${esc(cab.tag)}: ${cab.parallel > 1 ? cab.parallel + ' × ' : ''}${cab.cores === 1 ? '3 × 1C' : cab.cores + 'C'} ${cab.sizeMm2} mm², ${cab.lengthM} m`) : ''}
    ${ck ? row('Cable check', `Ib ${n0(ck.ib)} A / Iz ${n0(ck.iz)} A · ΔU ${ck.vdTotal.toFixed(1)} %`) : ''}</div>
    ${ck && ck.issues.length ? `<ul class="alerts" style="margin-top:8px">${ck.issues.map((i) => `<li class="${ck.status}"><a href="/cables/?q=${encodeURIComponent(cab!.tag)}">${esc(i)}</a></li>`).join('')}</ul>` : ''}
    <p class="fine"><a href="/loads/?q=${encodeURIComponent(l.name)}">Load analysis</a>${cab ? ` · <a href="/cables/?q=${encodeURIComponent(cab.tag)}">Cable ${esc(cab.tag)}</a>` : ''}</p>`;
}

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = '<div class="card"><h1>Single-line diagram</h1><p class="muted">No vessel. Add one on <a href="/data/">Data &amp; backup</a>.</p></div>'; return; }
  const fl = faultLevels(v), vd = new Map<string, number>(), checks = new Map(v.cables.map((c) => [c.id, checkCable(v, c, fl, vd)]));
  const d = sld(v, cond, checks, sel);
  const p = genPlan(v, cond);
  app.innerHTML = `<div class="ph"><div><h1>Single-line diagram</h1><p>${esc(v.name)} — drawn from the boards, generators, consumers and cables entered. Green sets are on line and blue consumers running in the condition chosen; red or amber outlines mark a cable check to look at.</p></div>
    <div class="acts">${condSeg(v, cond)}<button type="button" class="btn sm" data-fit aria-pressed="${fit}">Fit width</button><button type="button" class="btn sm" data-print>Print</button></div></div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 300px" data-sldgrid>
      <div class="card" style="padding:10px"><div class="sld-wrap" data-label="Single-line diagram">${fit ? d.svg.replace(/ width="\d+" height="\d+"/, ' width="100%"') : d.svg}</div>
        <div class="sld-legend">
          <span><svg width="26" height="26" aria-hidden="true"><circle cx="13" cy="13" r="10" class="gen on" style="fill:color-mix(in srgb,var(--pass) 22%,var(--card));stroke:var(--pass);stroke-width:2" /></svg>Set on line (${p.online.length})</span>
          <span><svg width="26" height="26" aria-hidden="true"><circle cx="13" cy="13" r="10" style="fill:color-mix(in srgb,var(--action) 20%,var(--card));stroke:var(--action);stroke-width:1.5" /></svg>Running consumer</span>
          <span><svg width="26" height="26" aria-hidden="true"><circle cx="13" cy="13" r="10" style="fill:var(--card);stroke:var(--fail);stroke-width:2.4" /></svg>Cable check failed</span>
          <span><svg width="26" height="26" aria-hidden="true"><rect x="5" y="9" width="16" height="10" rx="2" style="fill:var(--card);stroke:var(--ink-2)" /></svg>Frequency converter (≈) / non-motor load</span>
          <span><svg width="30" height="26" aria-hidden="true"><circle cx="11" cy="13" r="7" style="fill:none;stroke:var(--ink);stroke-width:1.5" /><circle cx="19" cy="13" r="7" style="fill:none;stroke:var(--ink);stroke-width:1.5" /></svg>Transformer</span>
          <span><svg width="26" height="26" aria-hidden="true"><rect x="9" y="9" width="8" height="8" style="fill:var(--ink-2)" /></svg>Breaker closed (open: hollow)</span>
          <span>Numbers: rated kW under each consumer, cable size in mm² beside its breaker.</span></div></div>
      <aside class="card" data-details aria-live="polite">${details(checks)}</aside>
    </div>`;
}

export function init() {
  const app = $('#app');
  bindCond(app, (c) => { cond = c; render(); });
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const el = t.closest<HTMLElement>('[data-sel]'); if (el) { sel = el.dataset.sel!; render(); ($(`[data-sel="${CSS.escape(sel)}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); }
    if (t.closest('[data-fit]')) { fit = !fit; render(); }
    if (t.closest('[data-print]')) print();
  });
  app.addEventListener('keydown', (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('[data-sel]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); } });
  onChange(render);
}
