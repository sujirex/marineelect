/** Alarm and fault log: filter, acknowledge, resolve, add. */
import { load, active, mutate } from '../../lib/store';
import type { FaultEntry, Severity } from '../../lib/model';
import { uid } from '../../lib/model';
import { esc } from '../../lib/fmt';
import { $, onChange, openDrawer, formVals, toast, opt, download, csv, slug, noVessel } from '../ui';

let show: 'open' | 'all' = 'open';
let sevF = '';
const SEV: Severity[] = ['Critical', 'Major', 'Minor', 'Info'];
const when = (iso: string) => { const d = new Date(iso); return isNaN(+d) ? '—' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const dur = (a: string, b: string) => { const h = (Date.parse(b) - Date.parse(a)) / 36e5; return !isFinite(h) ? '' : h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${Math.round(h / 24)} d`; };

function render() {
  const app = $('#app'), v = active(load());
  if (!v) { app.innerHTML = noVessel(); return; }
  const list = [...v.faults].sort((a, b) => b.at.localeCompare(a.at)).filter((f) => (show === 'all' || !f.resolvedAt || !f.acknowledged) && (!sevF || f.severity === sevF));
  const unack = v.faults.filter((f) => !f.acknowledged).length, open = v.faults.filter((f) => !f.resolvedAt).length;
  const resolved = v.faults.filter((f) => f.resolvedAt);
  const mttr = resolved.length ? resolved.reduce((s, f) => s + (Date.parse(f.resolvedAt) - Date.parse(f.at)) / 36e5, 0) / resolved.length : 0;
  const byEq = new Map<string, number>(); for (const f of v.faults) byEq.set(f.equipment, (byEq.get(f.equipment) ?? 0) + 1);
  const repeat = [...byEq.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);
  app.innerHTML = `<div class="ph"><div><h1>Alarms &amp; faults</h1><p>${esc(v.name)}: ${v.faults.length} entries. Acknowledge an alarm when it is seen, resolve it with what was done.</p></div>
    <div class="acts"><button type="button" class="btn" data-csv>CSV</button><button type="button" class="btn primary" data-add>+ Log entry</button></div></div>
    <div class="grid g4">
      <div class="kpi ${unack ? 'bad' : 'good'}"><span>Not acknowledged</span><strong>${unack}</strong><small>needs attention</small></div>
      <div class="kpi ${open ? 'warn' : 'good'}"><span>Open</span><strong>${open}</strong><small>not yet resolved</small></div>
      <div class="kpi"><span>Mean time to resolve</span><strong>${resolved.length ? (mttr < 48 ? mttr.toFixed(1) + ' h' : (mttr / 24).toFixed(1) + ' d') : '—'}</strong><small>${resolved.length} resolved</small></div>
      <div class="kpi ${repeat.length ? 'warn' : ''}"><span>Repeat equipment</span><strong>${repeat.length}</strong><small>${repeat.length ? esc(repeat.slice(0, 2).map(([e, n]) => `${e} ×${n}`).join(', ')) : 'none'}</small></div></div>
    <div class="card"><div class="filters"><div class="seg" role="group" aria-label="Show"><button type="button" data-show="open" aria-pressed="${show === 'open'}">Open</button><button type="button" data-show="all" aria-pressed="${show === 'all'}">All</button></div>
      <select aria-label="Severity" data-sev>${opt('', 'Any severity', sevF)}${SEV.map((s) => opt(s, s, sevF)).join('')}</select></div>
      <div class="tw"><table class="t"><thead><tr><th>When</th><th>Equipment</th><th>Code</th><th>Description</th><th>Severity</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
      ${list.map((f) => `<tr${!f.acknowledged ? ' class="crit"' : ''}><td class="d">${when(f.at)}</td><td class="nm">${esc(f.equipment)}</td><td><span class="code">${esc(f.code)}</span></td>
        <td>${esc(f.description)}${f.resolution ? `<span class="sub">→ ${esc(f.resolution)}</span>` : ''}</td>
        <td><span class="chip ${f.severity === 'Critical' ? 'bad' : f.severity === 'Major' ? 'warn' : f.severity === 'Info' ? 'info' : ''}">${f.severity}</span></td>
        <td>${!f.acknowledged ? '<span class="chip bad">Not acknowledged</span>' : f.resolvedAt ? `<span class="chip ok">Resolved</span><span class="sub">after ${dur(f.at, f.resolvedAt)}</span>` : '<span class="chip warn">Open</span>'}</td>
        <td style="white-space:nowrap">${!f.acknowledged ? `<button type="button" class="btn sm" data-ack="${esc(f.id)}">Acknowledge</button> ` : ''}<button type="button" class="btn sm" data-edit="${esc(f.id)}">${f.resolvedAt ? 'Edit' : 'Resolve'}</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nothing open.</td></tr>'}</tbody></table></div></div>`;
}

function edit(id: string | null) {
  const v = active(load())!, isNew = !id;
  const f: FaultEntry = id ? structuredClone(v.faults.find((x) => x.id === id)!) : { id: uid('f'), at: new Date().toISOString(), equipment: '', code: '', description: '', severity: 'Minor', acknowledged: false, resolvedAt: '', resolution: '' };
  const local = (iso: string) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const equip = [...new Set([...v.generators.map((g) => g.name), ...v.buses.map((b) => b.name), ...v.loads.map((l) => l.name), ...v.cables.map((c) => `Cable ${c.tag}`)])];
  openDrawer({
    title: isNew ? 'New log entry' : `${f.code || 'Entry'} · ${f.equipment}`, saveLabel: isNew ? 'Add' : 'Save',
    body: `<div class="fgrid"><label class="f">Date and time<input type="datetime-local" name="at" value="${local(f.at)}" /></label>
      <label class="f">Severity<select name="severity">${SEV.map((s) => opt(s, s, f.severity)).join('')}</select></label>
      <label class="f wide">Equipment<input type="text" name="equipment" value="${esc(f.equipment)}" list="eq-list" maxlength="80" /></label>
      <label class="f">Code<input type="text" name="code" value="${esc(f.code)}" maxlength="24" /></label>
      <label class="f wide">Description<textarea name="description" maxlength="500">${esc(f.description)}</textarea></label>
      <label class="f" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="ack" ${f.acknowledged ? 'checked' : ''} /> Acknowledged</label>
      <label class="f">Resolved at<input type="datetime-local" name="resolvedAt" value="${local(f.resolvedAt)}" /></label>
      <label class="f wide">Resolution — what was done<textarea name="resolution" maxlength="500">${esc(f.resolution)}</textarea></label></div>
      <datalist id="eq-list">${equip.map((e) => `<option value="${esc(e)}"></option>`).join('')}</datalist>
      ${!f.resolvedAt ? '<p class="fine">Writing a resolution without a time resolves it now.</p>' : ''}`,
    onSave: (form) => {
      const x = formVals(form);
      const at = x.at ? new Date(x.at).toISOString() : f.at;
      let resolvedAt = x.resolvedAt ? new Date(x.resolvedAt).toISOString() : '';
      if (!resolvedAt && x.resolution && !f.resolvedAt) resolvedAt = new Date().toISOString();
      const n: FaultEntry = { ...f, at, severity: x.severity as Severity, equipment: x.equipment, code: x.code, description: x.description, acknowledged: form.querySelector<HTMLInputElement>('[name=ack]')!.checked || !!resolvedAt, resolvedAt, resolution: x.resolution };
      if (!n.equipment || !n.description) return 'Equipment and description are required.';
      if (n.resolvedAt && n.resolvedAt < n.at) return 'Resolved before it happened?';
      mutate((vv) => { if (isNew) vv.faults.push(n); else vv.faults = vv.faults.map((y) => (y.id === n.id ? n : y)); });
      toast(isNew ? 'Entry added' : 'Saved');
    },
    onDelete: isNew ? undefined : () => { if (!confirm('Delete this log entry?')) return false; mutate((vv) => { vv.faults = vv.faults.filter((y) => y.id !== f.id); }); toast('Deleted'); },
  });
}

export function init() {
  const app = $('#app');
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const a = t.closest<HTMLElement>('[data-ack]'); if (a) { mutate((v) => { const f = v.faults.find((x) => x.id === a.dataset.ack); if (f) f.acknowledged = true; }); toast('Acknowledged'); }
    const ed = t.closest<HTMLElement>('[data-edit]'); if (ed) edit(ed.dataset.edit!);
    if (t.closest('[data-add]')) edit(null);
    const s = t.closest<HTMLElement>('[data-show]'); if (s) { show = s.dataset.show as typeof show; render(); }
    if (t.closest('[data-csv]')) { const v = active(load())!; download(`${slug(v.name)}-alarms.csv`, csv([['Time', 'Equipment', 'Code', 'Description', 'Severity', 'Acknowledged', 'Resolved', 'Resolution'], ...v.faults.map((f) => [f.at, f.equipment, f.code, f.description, f.severity, f.acknowledged ? 'yes' : 'no', f.resolvedAt, f.resolution])]), 'text/csv'); }
  });
  app.addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.matches('[data-sev]')) { sevF = t.value; render(); } });
  onChange(render);
}
