/** Fleet overview: one card per vessel, then the active vessel's status, demand chart, due items and alarms. */
import { load, active, setActive } from '../../lib/store';
import { SHIP_TYPES, todayIso, daysBetween } from '../../lib/model';
import type { Vessel } from '../../lib/model';
import { allPlans, findings, genKW, mainSets } from '../../lib/elec';
import { demandFigure } from '../demand';
import { silhouette } from '../../lib/draw/ships';
import { esc, date } from '../../lib/fmt';
import { $, onChange, n0 } from '../ui';

function card(v: Vessel, on: boolean) {
  const plans = allPlans(v), f = findings(v, todayIso());
  const inst = mainSets(v).reduce((s, g) => s + genKW(g), 0);
  const peak = plans.filter((p) => p.cond !== 'emer').reduce((a, b) => (b.load.p > a.load.p ? b : a), plans[0]);
  const bad = f.filter((x) => x.level === 'bad').length, warn = f.filter((x) => x.level === 'warn').length;
  const sys = [...new Set(v.buses.filter((b) => b.kind === 'MSB' || b.kind === 'SB').map((b) => b.voltage))].sort((a, b) => b - a).map((u) => (u >= 1000 ? `${u / 1000} kV` : `${u} V`)).join(' / ');
  return `<article class="vcard${on ? ' on' : ''}">
    ${silhouette(v.type, esc(`${SHIP_TYPES[v.type]} profile`))}
    <div><h2 class="vh">${esc(v.name)}</h2><div class="meta">${esc(SHIP_TYPES[v.type])}${v.imo ? ` · IMO ${esc(v.imo)}` : ''}${v.flag ? ` · ${esc(v.flag)}` : ''}</div>
    <div class="meta">${esc(sys)} · ${v.freq} Hz · ${esc(v.earthing)}${v.source === 'v1' ? ' · <span class="chip info">v1 data</span>' : v.id.startsWith('demo-v1') ? ' · <span class="chip info">v1 demo</span>' : v.source === 'demo' ? ' · demo' : ''}</div></div>
    <div class="stats"><div>Main sets<b>${n0(inst)} kW</b>${mainSets(v).length} sets</div><div>Peak demand<b>${n0(peak?.load.p ?? 0)} kW</b>${esc(peak ? v.conds[peak.cond] : '—')}</div><div>Consumers<b>${v.loads.length}</b>${v.cables.length} cables</div></div>
    <div class="row">${bad ? `<span class="chip bad">${bad} to fix</span>` : ''}${warn ? `<span class="chip warn">${warn} to watch</span>` : ''}${!bad && !warn ? '<span class="chip ok">No findings</span>' : ''}<span class="sp"></span>
      ${on ? '<span class="chip info">Active</span>' : `<button type="button" class="btn sm" data-open="${esc(v.id)}">Make active</button>`}</div>
  </article>`;
}

function render() {
  const app = $('#app'), db = load(), v = active(db), today = todayIso();
  if (!db.fleet.length) { app.innerHTML = `<div class="ph"><div><h1>Fleet</h1><p>No vessels yet.</p></div></div><div class="card"><p>Add a vessel or load the demo fleet on <a href="/data/">Data &amp; backup</a>.</p></div>`; return; }
  let html = `<div class="ph"><div><h1>Fleet</h1><p>${db.fleet.length} vessels. Choose one to work on; every page shows the active vessel. Data stays in this browser.</p></div>
    <div class="acts"><a class="btn" href="/data/#add">+ Add vessel</a><a class="btn primary" href="/sld/">Single-line diagram</a></div></div>
    <section class="fleet" aria-label="Vessels">${db.fleet.map((x) => card(x, x.id === v?.id)).join('')}</section>`;
  if (v) {
    const f = findings(v, today);
    const due = v.maintenance.filter((m) => m.nextDue).sort((a, b) => a.nextDue.localeCompare(b.nextDue)).slice(0, 6);
    const alarms = [...v.faults].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
    html += `<h2 class="sec">${esc(v.name)} <small>${esc(SHIP_TYPES[v.type])}</small></h2>
    <div class="grid g21">
      <div class="card"><div class="ch"><h2>Demand and generating capacity</h2><span class="r"><a class="btn sm" href="/loads/">Load analysis</a></span></div>${demandFigure(v)}</div>
      <div class="card"><h2>Findings</h2>${f.length ? `<ul class="alerts">${f.map((x) => `<li class="${x.level}"><a href="${x.href}">${esc(x.text)}</a></li>`).join('')}</ul>` : '<p class="empty">Nothing to report: every check passes.</p>'}</div>
    </div>
    <div class="grid g2">
      <div class="card"><div class="ch"><h2>Next maintenance and surveys</h2><span class="r"><a class="btn sm" href="/maintenance/">All</a></span></div>
        ${due.length ? `<ul class="list">${due.map((m) => { const d = daysBetween(today, m.nextDue); return `<li><span class="when">${date(m.nextDue)}</span><span>${esc(m.equipment)} — ${esc(m.task)}</span><span class="chip ${d < 0 ? 'bad' : d <= 14 ? 'warn' : ''}" style="margin-left:auto">${d < 0 ? `${-d} d overdue` : d === 0 ? 'today' : `in ${d} d`}</span></li>`; }).join('')}</ul>` : '<p class="empty">No items.</p>'}</div>
      <div class="card"><div class="ch"><h2>Latest alarms</h2><span class="r"><a class="btn sm" href="/faults/">Log</a></span></div>
        ${alarms.length ? `<ul class="list">${alarms.map((a) => `<li><span class="when">${date(a.at.slice(0, 10), false)}</span><span>${esc(a.equipment)}: ${esc(a.description)}</span><span class="chip ${!a.acknowledged ? 'bad' : a.resolvedAt ? 'ok' : 'warn'}" style="margin-left:auto">${!a.acknowledged ? 'Not acknowledged' : a.resolvedAt ? 'Resolved' : 'Open'}</span></li>`).join('')}</ul>` : '<p class="empty">No alarms logged.</p>'}</div>
    </div>`;
  }
  app.innerHTML = html;
}

export function init() {
  $('#app').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-open]'); if (b) setActive(b.dataset.open!); });
  onChange(render);
}
