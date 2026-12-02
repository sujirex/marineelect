/** Fault level: prospective short-circuit current at every board against breaker breaking and making capacity. */
import { load, active, mutate } from '../../lib/store';
import { faultLevels, allPlans, makingFactor, genCurrent } from '../../lib/elec';
import { limitBars } from '../../lib/draw/charts';
import { esc } from '../../lib/fmt';
import { $, onChange, openDrawer, formVals, toast, noVessel } from '../ui';

const figure = `<svg viewBox="0 0 560 170" class="flow" role="img" aria-label="Fault current sources: generators through sub-transient reactance and running motors feed a fault at the busbar; downstream boards see it through cable or transformer impedance">
  <circle cx="60" cy="40" r="20" class="bx k" /><text x="60" y="45" text-anchor="middle">G</text><text x="92" y="30" class="sm">E″ ÷ x″d per set</text>
  <circle cx="60" cy="120" r="20" class="bx" /><text x="60" y="125" text-anchor="middle">M</text><text x="92" y="146" class="sm">4 × rated current of running motors</text>
  <path d="M80,40 H200 V80 M80,120 H200 V80" class="ar" style="marker-end:none" />
  <line x1="200" x2="320" y1="80" y2="80" stroke="var(--ink)" stroke-width="6" /><text x="210" y="70" class="sm">busbar fault I″k</text>
  <path d="M300,80 V100 H380" class="ar" style="marker-end:none" /><rect x="380" y="88" width="90" height="24" rx="4" class="bx" /><text x="425" y="104" text-anchor="middle" class="sm">cable R + jX / uk</text>
  <path d="M470,100 H530" class="ar" style="marker-end:none" /><line x1="530" x2="530" y1="80" y2="120" stroke="var(--ink)" stroke-width="4" /><text x="520" y="140" text-anchor="end" class="sm">sub-board</text></svg>`;

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = noVessel(); return; }
  const fl = faultLevels(v), plans = allPlans(v).filter((p) => p.cond !== 'emer');
  const worst = plans.reduce((a, b) => (b.online.length > a.online.length || (b.online.length === a.online.length && b.onlineKVA > a.onlineKVA) ? b : a), plans[0]);
  const rows = v.buses.map((b) => ({ b, f: fl.get(b.id) })).filter((x) => x.f);
  const chart = limitBars(rows.map(({ b, f }) => ({ label: b.name, v: f!.ikKA, limit: b.icuKA, bad: !f!.ok, tip: `${b.name}\nI″k ${f!.ikKA.toFixed(1)} kA · peak ${f!.ipKA.toFixed(1)} kA${b.icuKA ? `\nBreakers Icu ${b.icuKA} kA · Icm ${(b.icuKA * makingFactor(b.icuKA)).toFixed(0)} kA` : '\nNo breaker rating entered'}` })), 'Fault level per board against breaker rating', 'kA');
  app.innerHTML = `<div class="ph"><div><h1>Fault level</h1><p>${esc(v.name)}: initial symmetrical short-circuit current I″k and peak ip at every board, with the most sets that run in any condition (${esc(worst ? v.conds[worst.cond] : '—')}: ${worst?.online.length ?? 0} sets) and the motors running then. Compare with the breakers' breaking capacity Icu and making capacity Icm.</p></div>
    <div class="acts"><button type="button" class="btn" data-edit>Breaker ratings</button></div></div>
    <div class="card"><h2>I″k by board <small>dashed line: breaking capacity Icu</small></h2>${chart}</div>
    <div class="card"><div class="tw"><table class="t"><thead><tr><th>Board</th><th class="n">Voltage</th><th class="n">From sets</th><th class="n">From motors</th><th class="n">I″k</th><th class="n">X/R</th><th class="n">Peak ip</th><th class="n">Icu</th><th class="n">Icm</th><th>Check</th></tr></thead><tbody>
      ${rows.map(({ b, f }) => `<tr${f!.ok ? '' : ' class="crit"'}><td class="nm">${esc(b.name)}</td><td class="n">${b.voltage} V</td><td class="n">${!b.parentId && f!.genKA ? f!.genKA.toFixed(1) + ' kA' : '—'}</td><td class="n">${!b.parentId && f!.motorKA ? f!.motorKA.toFixed(1) + ' kA' : '—'}</td>
        <td class="n"><b>${f!.ikKA.toFixed(1)} kA</b></td><td class="n">${f!.xr.toFixed(1)}</td><td class="n">${f!.ipKA.toFixed(1)} kA</td><td class="n">${b.icuKA ? b.icuKA + ' kA' : '—'}</td><td class="n">${f!.icmKA ? f!.icmKA.toFixed(0) + ' kA' : '—'}</td>
        <td>${!b.icuKA ? '<span class="chip">enter rating</span>' : f!.ok ? `<span class="chip ok">${((f!.ikKA / b.icuKA) * 100).toFixed(0)} % of Icu</span>` : '<span class="chip bad">Exceeds</span>'}</td></tr>`).join('')}</tbody></table></div>
      <p class="fine">"From sets" and "From motors" are the source contributions at the main switchboard; boards below see the total through their feeder impedance (cable R + jX, or transformer uk with X/R 6). Motors behind a transformer feed the fault on its secondary side directly.</p></div>
    <div class="grid g2"><div class="card"><h2>Method</h2>${figure}
      <div class="formula">I″k(set) = In ÷ x″d (E″ = 1.0 pu, X/R = 15)<br>I″k(motors) ≈ 4 × Σ In of running motors (X/R = 6; drives on frequency converters excluded)<br>ip = κ·√2·I″k, κ = 1.02 + 0.98·e^(−3R/X)<br>Icm required ≥ ip; Icm = n·Icu with n = 2.2 (&gt; 50 kA), 2.1 (20–50), 2.0 (10–20), 1.7 (6–10) — IEC 60947-2</div>
      <p class="fine">A simplified IEC 61363-1 estimate for screening. Use the switchboard maker's short-circuit study for class approval; it includes decay of the AC and DC components with time and the exact impedances.</p></div>
      <div class="card"><h2>Sets on line for this study</h2><ul class="list">${(worst?.online ?? []).map((g) => `<li><span>${esc(g.name)}</span><span class="mono" style="margin-left:auto">${g.ratedKVA} kVA · In ${Math.round(genCurrent(g))} A · x″d ${g.xd2}</span></li>`).join('') || '<li>None</li>'}</ul></div></div>`;
}

function editRatings() {
  const v = active(load())!;
  openDrawer({
    title: 'Breaker breaking capacity (Icu)',
    body: `<div class="fgrid">${v.buses.map((b) => `<label class="f">${esc(b.name)} (kA)<input type="number" name="icu_${esc(b.id)}" min="0" step="1" value="${b.icuKA ?? ''}" placeholder="not entered" /></label>`).join('')}</div><p class="fine">The rated ultimate short-circuit breaking capacity of the weakest breaker on each board, from the switchboard drawings.</p>`,
    onSave: (f) => { const x = formVals(f); mutate((vv) => { for (const b of vv.buses) { const val = x['icu_' + b.id]; b.icuKA = val ? +val : undefined; } }); toast('Ratings saved'); },
  });
}

export function init() {
  $('#app').addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('[data-edit]')) editRatings(); });
  onChange(render);
}
