/** Demand-vs-capacity chart data shared by the fleet, load analysis and generator pages. */
import type { Vessel } from '../lib/model';
import { COND_KEYS } from '../lib/model';
import { allPlans, byCategory } from '../lib/elec';
import { demandChart, CAT_SLOTS, catClass } from '../lib/draw/charts';
import { esc } from '../lib/fmt';

const n0 = (v: number) => Math.round(v).toLocaleString('en-US');
export function demandFigure(v: Vessel) {
  const plans = allPlans(v);
  const t = new Map<string, number>();
  for (const c of COND_KEYS) for (const [k, kw] of byCategory(v, c)) t.set(k, (t.get(k) ?? 0) + kw);
  const ranked = [...t.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const groups = ranked.slice(0, CAT_SLOTS), hasOther = ranked.length > CAT_SLOTS;
  const rows = plans.filter((p) => p.load.p > 0).map((p) => {
    const parts = byCategory(v, p.cond);
    const top = parts.filter(([k]) => groups.includes(k)).sort((a, b) => groups.indexOf(a[0]) - groups.indexOf(b[0]));
    const other = parts.filter(([k]) => !groups.includes(k)).reduce((s, [, x]) => s + x, 0);
    const list = [...top.map(([name, kw]) => ({ name, kw })), ...(other > 0.05 ? [{ name: 'Other', kw: other }] : [])];
    // groups add up to demand before transformer losses; scale so the bar ends at the total
    const sum = list.reduce((s, x) => s + x.kw, 0), k = sum ? p.load.p / sum : 1; list.forEach((x) => (x.kw *= k));
    return {
      key: p.cond, label: v.conds[p.cond], parts: list, total: p.load.p, onlineKW: p.onlineKW, targetKW: p.onlineKW * (p.cond === 'emer' ? 1 : v.genTarget), n1KW: p.cond === 'emer' ? undefined : p.n1KW,
      sets: `${p.online.length} set${p.online.length === 1 ? '' : 's'} · ${isFinite(p.loadPct) ? p.loadPct.toFixed(0) : '—'} %`,
      tip: `${v.conds[p.cond]}\nDemand ${n0(p.load.p)} kW · ${n0(p.load.s)} kVA · pf ${p.load.pf.toFixed(2)}\nOn line: ${p.online.map((g) => g.name).join(', ') || 'none'} = ${n0(p.onlineKW)} kW\nLoading ${isFinite(p.loadPct) ? p.loadPct.toFixed(0) : '—'} % (target ${p.cond === 'emer' ? 100 : (v.genTarget * 100).toFixed(0)} %)`,
    };
  });
  const legend = `<div class="legend">${groups.map((g, i) => `<span class="lg"><i class="box sw-${catClass(i)}"></i>${esc(g)}</span>`).join('')}${hasOther ? '<span class="lg"><i class="box sw-cx"></i>Other</span>' : ''}<span class="lg"><i class="tk"></i>Sets on line</span><span class="lg"><i class="tk tg"></i>Loading target</span><span class="lg"><i class="tk n1"></i>Largest set stopped</span></div>`;
  return legend + demandChart(rows, groups, `Demand by operating condition, ${v.name}`) +
    `<p class="fine">Bars: demand after diversity, split by consumer group. Solid tick: capacity of the sets on line; dashed: the ${(v.genTarget * 100).toFixed(0)} % loading target; dotted: installed capacity with the largest set stopped (SOLAS II-1/41). Emergency row: emergency generator alone.</p>`;
}
