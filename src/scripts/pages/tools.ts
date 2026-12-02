/** Stand-alone calculators. Every input recalculates on change; nothing is saved. */
import type { Cable, Insulation } from '../../lib/model';
import { INSULATION, START_MULT, STARTERS } from '../../lib/model';
import type { Starter } from '../../lib/model';
import { ratedCurrent, cableIz, cableVD, autoSize, SIZES, SQ3, K_SC, VD_LIMIT } from '../../lib/elec';
import { $, $$, opt, n1, n0 } from '../ui';

const f = (label: string, name: string, val: number | string, attrs = 'step="any"') => `<label class="f">${label}<input type="number" name="${name}" value="${val}" ${attrs} /></label>`;
const out = (rows: [string, string][]) => `<div class="calc">${rows.map(([a, b]) => `<div class="r"><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;

const TOOLS: { id: string; title: string; intro: string; form: string; calc: (g: (k: string) => number, s: (k: string) => string) => string }[] = [
  {
    id: 'motor', title: 'Motor or consumer current', intro: 'Rated current, kVA and starting current from the nameplate.',
    form: `<div class="fgrid">${f('Rated output kW', 'kw', 75)}${f('Voltage V', 'u', 440)}${f('Power factor', 'pf', 0.86)}${f('Efficiency', 'eff', 0.94)}
      <label class="f">Phases<select name="ph">${opt('3', 'Three-phase', 3)}${opt('1', 'Single-phase', 3)}</select></label>
      <label class="f">Starter<select name="st">${Object.entries(STARTERS).filter(([k]) => k !== 'none').map(([k, t]) => opt(k, t, 'DOL')).join('')}</select></label></div>`,
    calc: (g, s) => { const pin = g('kw') / g('eff'), i = ratedCurrent(pin, g('u'), g('pf'), g('ph') === 1 ? 1 : 3), kva = pin / g('pf'); const m = START_MULT[s('st') as Starter]; return out([['Input power', `${n1(pin)} kW`], ['Apparent power', `${n1(kva)} kVA`], ['Rated current In', `${n1(i)} A`], [`Starting current (${m} × In)`, `${n0(i * m)} A`], ['Starting kVA', `${n0((g('ph') === 1 ? 1 : SQ3) * g('u') * i * m / 1000)} kVA`]]); },
  },
  {
    id: 'cable', title: 'Cable rating and voltage drop', intro: 'IEC 60092-352 rating with derating, voltage drop √3·I·L·(R cos φ + X sin φ), and the smallest size that works.',
    form: `<div class="fgrid">${f('Design current A', 'ib', 120)}${f('Voltage V', 'u', 440)}${f('Length m', 'len', 60)}${f('Power factor', 'pf', 0.85)}
      <label class="f">Size mm²<select name="size">${SIZES.map((x) => opt(String(x), String(x), 50)).join('')}</select></label>
      <label class="f">Cores<select name="cores">${opt('1', 'Single-core (3 per run)', 3)}${opt('2', '2-core', 3)}${opt('3', '3-core', 3)}${opt('4', '4-core', 3)}</select></label>
      ${f('Parallel runs', 'par', 1, 'min="1" step="1"')}
      <label class="f">Insulation<select name="ins">${Object.entries(INSULATION).map(([k, x]) => opt(k, x.label, 'HEPR')).join('')}</select></label>
      ${f('Ambient °C', 'amb', 45)}<label class="f">Bunched &gt; 6<select name="bun">${opt('1', 'Yes (× 0.85)', 1)}${opt('0', 'No', 1)}</select></label>
      <label class="f">Frequency<select name="hz">${opt('60', '60 Hz', 60)}${opt('50', '50 Hz', 60)}</select></label>
      <label class="f">Phases<select name="ph">${opt('3', 'Three-phase', 3)}${opt('1', 'Single-phase', 3)}</select></label>${f('Breaker clearing time s', 't', 0.1)}</div>`,
    calc: (g, s) => {
      const c = { sizeMm2: g('size'), cores: g('cores') as Cable['cores'], parallel: Math.max(1, Math.round(g('par'))), insulation: s('ins') as Insulation, ambientC: g('amb'), bunched: g('bun') === 1, lengthM: g('len') } as Cable;
      const ph = g('ph') === 1 ? 1 : 3, iz = cableIz(c, Math.min(g('u'), 1000)).iz, vd = cableVD(c, g('ib'), g('u'), g('pf'), ph, g('hz'));
      const sug = autoSize(c, g('ib'), g('u'), g('pf'), ph, g('hz'), VD_LIMIT);
      const ws = (K_SC * c.sizeMm2 * c.parallel) / Math.sqrt(g('t') || 0.1) / 1000;
      return out([['Rating Iz', `${n0(iz)} A — ${g('ib') <= iz ? '<span class="chip ok">carries Ib</span>' : '<span class="chip bad">too small</span>'}`], ['Utilisation', `${n0((g('ib') / iz) * 100)} %`], ['Voltage drop', `${n1(vd)} % — ${vd <= VD_LIMIT ? 'within' : '<b style="color:var(--fail)">over</b>'} ${VD_LIMIT} %`], ['Short-circuit withstand', `${n1(ws)} kA for ${g('t')} s (k = ${K_SC})`], ['Smallest size meeting both', `${sug.parallel > 1 ? sug.parallel + ' × ' : ''}${sug.sizeMm2} mm²`]]);
    },
  },
  {
    id: 'dip', title: 'Motor-start voltage dip', intro: 'Transient dip when a motor starts on the sets on line.',
    form: `<div class="fgrid">${f('Sets on line, total kVA', 'sg', 1800)}${f('x′d of the sets (pu)', 'xd', 0.25)}${f('Motor rated kW', 'kw', 110)}${f('Motor η', 'eff', 0.95)}${f('Motor pf', 'pf', 0.88)}${f('Voltage V', 'u', 440)}
      <label class="f">Starter<select name="st">${Object.entries(STARTERS).filter(([k]) => k !== 'none').map(([k, t]) => opt(k, t, 'DOL')).join('')}</select></label></div>`,
    calc: (g, s) => { const i = ratedCurrent(g('kw') / g('eff'), g('u'), g('pf'), 3), sst = SQ3 * g('u') * i * START_MULT[s('st') as Starter] / 1000, dip = (g('xd') * sst) / (g('sg') + g('xd') * sst) * 100; return out([['Starting kVA', `${n0(sst)} kVA`], ['Voltage dip', `${n1(dip)} % ${dip <= 15 ? '<span class="chip ok">≤ 15 %</span>' : '<span class="chip bad">over 15 %</span>'}`], ['Sets needed for 15 %', `≥ ${n0(g('xd') * sst * (85 / 15))} kVA on line`]]); },
  },
  {
    id: 'tx', title: 'Transformer currents and fault level', intro: 'Rated currents and secondary fault current behind the transformer impedance (infinite primary source — an upper bound).',
    form: `<div class="fgrid">${f('Rating kVA', 'kva', 250)}${f('Primary V', 'u1', 440)}${f('Secondary V', 'u2', 230)}${f('uk %', 'uk', 4)}</div>`,
    calc: (g) => { const i1 = g('kva') * 1000 / (SQ3 * g('u1')), i2 = g('kva') * 1000 / (SQ3 * g('u2')); return out([['Primary current', `${n1(i1)} A`], ['Secondary current', `${n1(i2)} A`], ['Secondary fault current ≤', `${n1(i2 / (g('uk') / 100) / 1000)} kA`]]); },
  },
  {
    id: 'gen', title: 'Generator figures', intro: 'Active and reactive power, current, and the sub-transient fault contribution.',
    form: `<div class="fgrid">${f('Rating kVA', 'kva', 1250)}${f('Rated pf', 'pf', 0.8)}${f('Voltage V', 'u', 440)}${f('x″d (pu)', 'xd2', 0.15)}</div>`,
    calc: (g) => { const p = g('kva') * g('pf'), q = g('kva') * Math.sqrt(1 - g('pf') ** 2), i = g('kva') * 1000 / (SQ3 * g('u')); return out([['Active power', `${n0(p)} kW`], ['Reactive power', `${n0(q)} kVAr`], ['Rated current', `${n0(i)} A`], ['Sub-transient fault current', `${n1(i / g('xd2') / 1000)} kA`]]); },
  },
  {
    id: 'ir', title: 'Insulation resistance to 40 °C', intro: 'Correct a winding IR reading to the 40 °C reference (IEEE 43: halves every 10 °C) and compare with the minimum.',
    form: `<div class="fgrid">${f('Measured MΩ', 'r', 25)}${f('Winding temperature °C', 't', 30)}${f('Rated voltage kV', 'kv', 0.44)}</div>`,
    calc: (g) => { const r40 = g('r') * Math.pow(0.5, (40 - g('t')) / 10), min = g('kv') >= 1 ? 100 : 5; return out([['Corrected to 40 °C', `${n1(r40)} MΩ`], [g('kv') >= 1 ? 'IEEE 43 minimum, form-wound ≥ 1 kV' : 'IEEE 43 minimum, below 1 kV', `${n1(min)} MΩ`], ['Assessment', r40 >= min ? '<span class="chip ok">acceptable</span>' : '<span class="chip bad">dry out and retest</span>']]); },
  },
];

export function init() {
  const app = $('#app');
  app.innerHTML = `<div class="ph"><div><h1>Calculators</h1><p>Quick checks for marine electrical work, using the same formulas as the rest of the app. Nothing here is saved.</p></div></div>
    <div class="grid g2">${TOOLS.map((t) => `<form class="card" data-tool="${t.id}" novalidate><h2>${t.title}</h2><p class="fine" style="margin-top:0">${t.intro}</p>${t.form}<div class="tool-out" aria-live="polite" data-out></div></form>`).join('')}</div>`;
  const run = (form: HTMLFormElement) => {
    const t = TOOLS.find((x) => x.id === form.dataset.tool)!;
    const g = (k: string) => +((form.elements.namedItem(k) as HTMLInputElement | null)?.value ?? 0);
    const s = (k: string) => (form.elements.namedItem(k) as HTMLInputElement | null)?.value ?? '';
    let html = ''; try { html = t.calc(g, s); } catch { html = '<p class="err">Check the inputs.</p>'; }
    if (/NaN|Infinity/.test(html)) html = '<p class="err">Enter positive numbers in every field.</p>';
    ($('[data-out]', form) as HTMLElement).innerHTML = html;
  };
  $$<HTMLFormElement>('form[data-tool]').forEach(run);
  app.addEventListener('input', (e) => { const f = (e.target as HTMLElement).closest<HTMLFormElement>('form[data-tool]'); if (f) run(f); });
  app.addEventListener('submit', (e) => e.preventDefault());
}
