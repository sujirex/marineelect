/** Vessel particulars, electrical system, condition names, and the switchboard / transformer tree editor. */
import { load, active, mutate } from '../../lib/store';
import type { Bus, BusKind, Feed, ShipType, Vessel } from '../../lib/model';
import { SHIP_TYPES, BUS_KINDS, COND_KEYS, uid } from '../../lib/model';
import { imoValid } from '../../lib/seed';
import { subtree, busById, maxBusKVA } from '../../lib/elec';
import { silhouette } from '../../lib/draw/ships';
import { esc } from '../../lib/fmt';
import { $, onChange, openDrawer, formVals, toast, opt, n0, noVessel } from '../ui';

const FEED: Record<Feed, string> = { cable: 'Cable feeder', tie: 'Bus-tie / interconnector', tx: 'Transformer' };

function tree(v: Vessel) {
  const tops = v.buses.filter((b) => !b.parentId || !busById(v, b.parentId));
  const out: string[] = [];
  const walk = (b: Bus, d: number) => {
    const kids = v.buses.filter((x) => x.parentId === b.id);
    out.push(`<tr><td class="nm" style="padding-left:${10 + d * 22}px">${d ? '└ ' : ''}${esc(b.name)}<span class="sub">${BUS_KINDS[b.kind]}${b.location ? ' · ' + esc(b.location) : ''}</span></td>
      <td class="n">${b.voltage} V ${b.phases}~</td><td>${b.parentId ? FEED[b.feed] + (b.feed === 'tx' ? ` ${b.txKVA ?? '?'} kVA, uk ${b.txUk ?? '?'} %` : '') : 'Generators'}</td>
      <td class="n">${v.loads.filter((l) => l.busId === b.id).length}</td><td class="n">${n0(maxBusKVA(v, b.id))} kVA</td><td class="n">${b.ratedA ? b.ratedA + ' A' : '—'}</td><td class="n">${b.icuKA ? b.icuKA + ' kA' : '—'}</td>
      <td><button type="button" class="btn sm" data-bus="${esc(b.id)}">Edit</button></td></tr>`);
    kids.forEach((k) => walk(k, d + 1));
  };
  tops.forEach((t) => walk(t, 0));
  return out.join('');
}

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = noVessel(); return; }
  const imoOk = !v.imo || imoValid(v.imo);
  app.innerHTML = `<div class="ph"><div><h1>${esc(v.name)}</h1><p>${esc(SHIP_TYPES[v.type])}${v.imo ? ` · IMO ${esc(v.imo)}` : ''}${v.classSoc ? ` · class ${esc(v.classSoc)}` : ''}. Particulars, system and switchboards.</p></div></div>
    <div class="grid g21"><form class="card" data-form novalidate><h2>Particulars</h2>
      <div class="fgrid">
        <label class="f">Name<input type="text" name="name" value="${esc(v.name)}" maxlength="60" /></label>
        <label class="f">IMO number<input type="text" name="imo" value="${esc(v.imo)}" inputmode="numeric" maxlength="7" pattern="\\d{7}" aria-describedby="imo-h" /></label>
        <label class="f">Type<select name="type">${Object.entries(SHIP_TYPES).map(([k, t]) => opt(k, t, v.type)).join('')}</select></label>
        <label class="f">Flag<input type="text" name="flag" value="${esc(v.flag)}" maxlength="40" /></label>
        <label class="f">Class society<input type="text" name="classSoc" value="${esc(v.classSoc)}" maxlength="20" /></label>
        <label class="f">Call sign<input type="text" name="callSign" value="${esc(v.callSign)}" maxlength="12" /></label>
        <label class="f">Gross tonnage<input type="number" name="grt" min="0" step="1" value="${v.grt}" /></label>
        <label class="f">Deadweight t<input type="number" name="dwt" min="0" step="1" value="${v.dwt}" /></label>
        <label class="f">Length overall m<input type="number" name="loa" min="0" step="0.1" value="${v.loa}" /></label>
        <label class="f">Built<input type="number" name="built" min="1900" max="2100" step="1" value="${v.built}" /></label>
        <label class="f">Builder / country<input type="text" name="yard" value="${esc(v.yard)}" maxlength="60" /></label>
        <label class="f">Frequency<select name="freq">${opt('60', '60 Hz', v.freq)}${opt('50', '50 Hz', v.freq)}</select></label>
        <label class="f">System earthing<select name="earthing">${opt('IT', 'Insulated (IT)', v.earthing)}${opt('HRG', 'High-resistance earthed', v.earthing)}${opt('TN', 'Solidly earthed (TN)', v.earthing)}</select></label>
        <label class="f wide">Propulsion<input type="text" name="propulsion" value="${esc(v.propulsion)}" maxlength="120" /></label>
        <label class="f wide">Notes<textarea name="notes" maxlength="1000">${esc(v.notes)}</textarea></label>
      </div>
      <p class="fine" id="imo-h">${imoOk ? 'IMO numbers carry a check digit; it is verified here.' : '<span class="err">The IMO number’s check digit does not match — check the number.</span>'} SOLAS II-1/41 (any one set stopped) and the emergency generator checks apply from 500 GT.</p>
      <fieldset class="card" style="box-shadow:none"><legend class="muted">Operating condition names</legend><div class="fgrid">${COND_KEYS.map((c) => `<label class="f">${c === 'emer' ? 'Emergency (fixed meaning)' : 'Condition ' + (COND_KEYS.indexOf(c) + 1)}<input type="text" name="cond_${c}" value="${esc(v.conds[c])}" maxlength="30" /></label>`).join('')}</div></fieldset>
      <div style="margin-top:12px;display:flex;gap:8px"><button type="submit" class="btn primary">Save particulars</button></div></form>
      <div class="card">${silhouette(v.type, esc(SHIP_TYPES[v.type]))}<div class="calc" style="margin-top:8px">
        <div class="r"><span>Boards</span><b>${v.buses.length}</b></div><div class="r"><span>Generators</span><b>${v.generators.length}</b></div><div class="r"><span>Consumers</span><b>${v.loads.length} lines · ${v.loads.reduce((s, l) => s + l.qty, 0)} units</b></div>
        <div class="r"><span>Installed consumer power</span><b>${n0(v.loads.reduce((s, l) => s + l.kW * l.qty, 0))} kW</b></div><div class="r"><span>Cables</span><b>${v.cables.length} · ${n0(v.cables.reduce((s, c) => s + c.lengthM * c.parallel, 0))} m</b></div>
        <div class="r"><span>Data source</span><b>${v.source === 'v1' ? 'Imported from v1' : v.source === 'demo' ? 'Demo' : 'Entered here'}</b></div></div></div></div>
    <div class="card"><div class="ch"><h2>Switchboards and distribution</h2><span class="r"><button type="button" class="btn sm primary" data-bus="">+ Board</button></span></div>
      <div class="tw"><table class="t"><thead><tr><th>Board</th><th class="n">Voltage</th><th>Supplied by</th><th class="n">Consumers</th><th class="n">Max demand</th><th class="n">Busbar</th><th class="n">Icu</th><th><span class="sr-only">Edit</span></th></tr></thead><tbody>${tree(v)}</tbody></table></div>
      <p class="fine">One board has no parent: the main switchboard, where the main sets connect. Every other board hangs from a parent by a cable feeder, a bus-tie (the emergency board, a split main board) or a transformer. The single-line diagram and all calculations follow this tree.</p></div>`;
}

function saveForm(f: HTMLFormElement) {
  const x = formVals(f);
  if (!x.name) { toast('Name is required'); return; }
  if (x.imo && !/^\d{7}$/.test(x.imo)) { toast('IMO number is seven digits'); return; }
  const db = load();
  if (x.imo && db.fleet.some((o) => o.id !== db.activeId && o.imo === x.imo)) { toast('Another vessel has that IMO number'); return; }
  mutate((v) => {
    Object.assign(v, { name: x.name, imo: x.imo, type: x.type as ShipType, flag: x.flag, classSoc: x.classSoc, callSign: x.callSign, grt: +x.grt || 0, dwt: +x.dwt || 0, loa: +x.loa || 0, built: +x.built || v.built, yard: x.yard, freq: (+x.freq as 50 | 60), earthing: x.earthing as Vessel['earthing'], propulsion: x.propulsion, notes: x.notes });
    for (const c of COND_KEYS) v.conds[c] = x['cond_' + c] || v.conds[c];
  });
  toast('Particulars saved');
}

function editBus(id: string) {
  const v = active(load())!, isNew = !id;
  const b: Bus = id ? structuredClone(busById(v, id)!) : { id: uid('b'), name: '', kind: 'DB', voltage: 440, phases: 3, parentId: v.buses.find((x) => !x.parentId)?.id ?? null, feed: 'cable' };
  const below = id ? new Set(subtree(v, id)) : new Set<string>();
  const parents = v.buses.filter((x) => !below.has(x.id));
  openDrawer({
    title: isNew ? 'New board' : `Edit · ${b.name}`, saveLabel: isNew ? 'Add' : 'Save',
    body: `<div class="fgrid"><label class="f wide">Name<input type="text" name="name" value="${esc(b.name)}" maxlength="60" /></label>
      <label class="f">Type<select name="kind">${Object.entries(BUS_KINDS).map(([k, t]) => opt(k, t, b.kind)).join('')}</select></label>
      <label class="f">Voltage V<input type="number" name="voltage" min="12" step="1" value="${b.voltage}" /></label>
      <label class="f">Phases<select name="phases">${opt('3', 'Three-phase', b.phases)}${opt('1', 'Single-phase', b.phases)}</select></label>
      <label class="f">Supplied from<select name="parentId">${opt('', '— none (main board, sets connect here)', b.parentId ?? '')}${parents.map((p) => opt(p.id, p.name, b.parentId ?? '')).join('')}</select></label>
      <label class="f">Feed<select name="feed">${Object.entries(FEED).map(([k, t]) => opt(k, t, b.feed)).join('')}</select></label>
      <label class="f">Transformer kVA<input type="number" name="txKVA" min="0" step="1" value="${b.txKVA ?? ''}" /></label>
      <label class="f">Transformer uk %<input type="number" name="txUk" min="0" max="20" step="0.1" value="${b.txUk ?? ''}" /></label>
      <label class="f">Busbar rating A<input type="number" name="ratedA" min="0" step="1" value="${b.ratedA ?? ''}" /></label>
      <label class="f">Breaker Icu kA<input type="number" name="icuKA" min="0" step="1" value="${b.icuKA ?? ''}" /></label>
      <label class="f wide">Location<input type="text" name="location" value="${esc(b.location ?? '')}" maxlength="60" /></label></div>`,
    onSave: (f) => {
      const x = formVals(f);
      const n: Bus = { ...b, name: x.name, kind: x.kind as BusKind, voltage: +x.voltage, phases: (+x.phases as 1 | 3), parentId: x.parentId || null, feed: x.feed as Feed, txKVA: x.txKVA ? +x.txKVA : undefined, txUk: x.txUk ? +x.txUk : undefined, ratedA: x.ratedA ? +x.ratedA : undefined, icuKA: x.icuKA ? +x.icuKA : undefined, location: x.location || undefined };
      if (!n.name || !(n.voltage > 0)) return 'Name and voltage are required.';
      if (!n.parentId && v.buses.some((o) => o.id !== n.id && !o.parentId)) return 'There is already a main board without a parent; choose where this one is supplied from.';
      if (n.parentId && n.feed === 'tx' && !(n.txKVA && n.txUk)) return 'Enter the transformer kVA and uk.';
      const p = n.parentId ? busById(v, n.parentId) : null;
      if (p && n.feed !== 'tx' && Math.abs(p.voltage - n.voltage) > 1) return `A ${FEED[n.feed].toLowerCase()} cannot change voltage (${p.voltage} → ${n.voltage} V); use a transformer.`;
      mutate((vv) => { if (isNew) vv.buses.push(n); else vv.buses = vv.buses.map((y) => (y.id === n.id ? n : y)); });
      toast(isNew ? 'Board added' : 'Saved');
    },
    onDelete: isNew ? undefined : () => {
      const n = v.loads.filter((l) => l.busId === b.id).length, k = v.buses.filter((x) => x.parentId === b.id).length, g = v.generators.filter((x) => x.busId === b.id).length;
      if (n || k || g) { alert(`${b.name} still has ${[n && `${n} consumers`, k && `${k} boards`, g && `${g} generators`].filter(Boolean).join(', ')}. Move or delete them first.`); return false; }
      if (!confirm(`Delete ${b.name} and its feeder cable?`)) return false;
      mutate((vv) => { vv.buses = vv.buses.filter((y) => y.id !== b.id); vv.cables = vv.cables.filter((c) => c.fromBusId !== b.id && !(c.to.kind === 'bus' && c.to.id === b.id)); });
      toast('Board deleted');
    },
  });
}

export function init() {
  const app = $('#app');
  app.addEventListener('submit', (e) => { e.preventDefault(); saveForm(e.target as HTMLFormElement); });
  app.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-bus]'); if (b) editBus(b.dataset.bus!); });
  onChange(render);
}
