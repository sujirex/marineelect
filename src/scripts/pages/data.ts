/** Data & backup: add vessels, JSON import/export (v2 and v1), reset the demo, remove data; workflow diagram. */
import { load, save, active, mergeVessels, resetDemo, clearAll, replaceDb, V1_KEY } from '../../lib/store';
import type { Db, Vessel, ShipType } from '../../lib/model';
import { blankVessel, SHIP_TYPES, todayIso } from '../../lib/model';
import { convertV1, isV1Fleet } from '../../lib/importV1';
import { demoFleet } from '../../lib/seed';
import { esc } from '../../lib/fmt';
import { $, onChange, toast, opt, download, slug } from '../ui';
import { workflow } from '../../lib/draw/workflow';



function render() {
  const app = $('#app'), db = load(), v = active(db);
  const size = (() => { try { return (localStorage.getItem('marineelect-v2')?.length ?? 0) / 1024; } catch { return 0; } })();
  let hasV1 = false; try { hasV1 = !!localStorage.getItem(V1_KEY); } catch { /* */ }
  app.innerHTML = `<div class="ph"><div><h1>Data &amp; backup</h1><p>Everything is kept in this browser (${size.toFixed(0)} kB). Export a backup before clearing browser data or changing device.</p></div></div>
    <div class="card"><h2>How MarineElect works</h2>${workflow}</div>
    <div class="grid g2">
      <div class="card" id="add"><h2>Add a vessel</h2><form class="fgrid" data-new novalidate>
        <label class="f">Name<input type="text" name="name" maxlength="60" placeholder="MV …" /></label>
        <label class="f">Type<select name="type">${Object.entries(SHIP_TYPES).map(([k, t]) => opt(k, t, 'general')).join('')}</select></label>
        <label class="f">Main voltage<select name="volts">${[400, 440, 690, 3300, 6600, 11000].map((u) => opt(String(u), u >= 1000 ? `${u / 1000} kV` : `${u} V`, 440)).join('')}</select></label>
        <label class="f">Frequency<select name="freq">${opt('60', '60 Hz', 60)}${opt('50', '50 Hz', 60)}</select></label>
        <label class="f">Start from<select name="from">${opt('blank', 'Empty — main switchboard only', 'blank')}${demoFleet(todayIso()).slice(0, 6).map((d) => opt(d.id, `Copy of demo: ${d.name} (${SHIP_TYPES[d.type]})`, '')).join('')}</select></label>
        <div style="align-self:end"><button type="submit" class="btn primary">Add vessel</button></div></form>
        <p class="fine">A copy of a demo vessel gives a complete system to adapt: rename, change ratings and delete what does not apply.</p></div>
      <div class="card"><h2>Backup and restore</h2>
        <p><button type="button" class="btn" data-exp-all>Export whole fleet (JSON)</button> <button type="button" class="btn" data-exp-one ${v ? '' : 'disabled'}>Export ${esc(v?.name ?? 'vessel')}</button></p>
        <p><label class="btn" style="cursor:pointer">Import JSON…<input type="file" accept=".json,application/json" data-imp hidden /></label></p>
        <p class="fine">Import accepts a fleet backup (replaces the fleet after you confirm), a single-vessel export (added, or replacing the vessel with the same IMO number), or a MarineElect v1 export (converted and added).</p></div>
    </div>
    <div class="grid g2">
      <div class="card"><h2>MarineElect v1 data</h2><p class="muted">${hasV1 ? `Data from the earlier version was found in this browser${db.importedV1 ? ` and imported on ${esc(db.importedV1)}` : ''}.` : 'No data from the earlier version in this browser.'}</p>
        <p class="fine">v1 kept switchboards, loads (running yes/no), generators, cables, faults, maintenance and trends per IMO number. All of it is carried over; loads get the same use in every condition (units × 0.85 if running), so review load factors after import. The v1 data itself is left untouched.</p>
        ${hasV1 ? '<button type="button" class="btn" data-v1>Import v1 data again</button>' : ''}</div>
      <div class="card"><h2>Reset and remove</h2>
        <p><button type="button" class="btn" data-reset>Restore demo fleet</button> <span class="fine">Demo vessels back to new; your own and imported vessels stay.</span></p>
        <p><button type="button" class="btn danger" data-del ${v ? '' : 'disabled'}>Delete ${esc(v?.name ?? 'vessel')}</button></p>
        <p><button type="button" class="btn danger" data-clear>Remove all vessels</button></p></div>
    </div>`;
}

function readFile(file: File) {
  const r = new FileReader();
  r.onload = () => {
    let d: unknown; try { d = JSON.parse(String(r.result)); } catch { toast('Not a JSON file'); return; }
    const db = load();
    const o = d as Record<string, unknown>;
    if (o && o.version === 2 && Array.isArray(o.fleet)) {
      if (!confirm(`Replace the fleet in this browser (${db.fleet.length} vessels) with the backup (${(o.fleet as unknown[]).length} vessels)?`)) return;
      const nd = d as Db; nd.demo = nd.demo ?? { seeded: todayIso(), touched: true }; nd.importedV1 = nd.importedV1 ?? todayIso(); replaceDb(nd); toast('Fleet restored'); return;
    }
    if (o && o.kind === 'marineelect-vessel' && o.vessel) { const vs = o.vessel as Vessel; vs.source = 'user'; mergeVessels(db, [vs]); db.activeId = vs.id; save(db); toast(`${vs.name} imported`); return; }
    if (isV1Fleet(d)) { const vs = convertV1(d); mergeVessels(db, vs); db.activeId = vs[0]?.id ?? db.activeId; save(db); toast(`${vs.length} v1 vessel${vs.length > 1 ? 's' : ''} imported`); return; }
    toast('File not recognised as MarineElect data');
  };
  r.readAsText(file);
}

export function init() {
  const app = $('#app');
  app.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement; if (!f.matches('[data-new]')) return;
    const fd = new FormData(f), name = String(fd.get('name') ?? '').trim() || 'New vessel', from = String(fd.get('from'));
    let nv: Vessel;
    if (from === 'blank') { nv = blankVessel(name); nv.type = fd.get('type') as ShipType; nv.freq = +String(fd.get('freq')) as 50 | 60; nv.buses[0].voltage = +String(fd.get('volts')); nv.buses[0].icuKA = +String(fd.get('volts')) > 1000 ? 25 : 50; }
    else { nv = structuredClone(demoFleet(todayIso()).find((x) => x.id === from)!); nv.id = `v${Date.now().toString(36)}`; nv.name = name; nv.imo = ''; nv.source = 'user'; nv.faults = []; nv.log = []; }
    const db = load(); db.fleet.push(nv); db.activeId = nv.id; save(db); toast(`${nv.name} added`); location.href = '/particulars/';
  });
  app.addEventListener('change', (e) => { const t = e.target as HTMLInputElement; if (t.matches('[data-imp]') && t.files?.[0]) { readFile(t.files[0]); t.value = ''; } });
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement, db = load(), v = active(db);
    if (t.closest('[data-exp-all]')) download(`marineelect-fleet-${todayIso()}.json`, JSON.stringify(db, null, 1));
    if (t.closest('[data-exp-one]') && v) download(`${slug(v.name)}-${todayIso()}.json`, JSON.stringify({ kind: 'marineelect-vessel', version: 2, exported: new Date().toISOString(), vessel: v }, null, 1));
    if (t.closest('[data-v1]')) { try { const d = JSON.parse(localStorage.getItem(V1_KEY) ?? 'null'); if (isV1Fleet(d)) { mergeVessels(db, convertV1(d)); save(db); toast('v1 data imported'); } else toast('v1 data not readable'); } catch { toast('v1 data not readable'); } }
    if (t.closest('[data-reset]') && confirm('Restore the demo vessels to new? Changes to demo vessels are lost; your own vessels stay.')) { resetDemo(); toast('Demo fleet restored'); }
    if (t.closest('[data-del]') && v && confirm(`Delete ${v.name} with all its data? This cannot be undone — export it first if unsure.`)) { db.fleet = db.fleet.filter((x) => x.id !== v.id); db.activeId = db.fleet[0]?.id ?? null; save(db); toast('Vessel deleted'); }
    if (t.closest('[data-clear]') && confirm('Remove every vessel from this browser? Export a backup first if unsure.')) { clearAll(); toast('All vessels removed'); }
  });
  onChange(render);
}
