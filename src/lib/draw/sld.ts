/**
 * Single-line diagram generated from the vessel data. Each bus is a busbar row; generators stand on it,
 * consumers drop from it (breaker → cable → starter/drive → consumer), and sub-boards hang below with the
 * feeder drawn down a left-hand riser (breaker for cable feeders and ties, two circles for transformers).
 * Rows are laid out depth-first and indented, so no riser crosses another board.
 */
import type { Bus, CondKey, Generator, Load, Vessel } from '../model';
import { BUS_KINDS, STARTERS } from '../model';
import { childBuses, genKW, genPlan, mainBus, emergencyBus, loadCurrent, inputKW } from '../elec';
import type { CableCheck } from '../elec';
import { esc } from '../fmt';

const DROP = 56, GEN = 96, GEN_H = 112, TOP_H = 40, DROP_H = 236;
const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const volts = (u: number) => (u >= 1000 ? `${u / 1000} kV` : `${u} V`);

interface Row { bus: Bus; x0: number; y: number; width: number; indent: number; kids: Bus[]; loads: Load[]; gens: Generator[] }

export function sld(v: Vessel, cond: CondKey, checks: Map<string, CableCheck>, sel: string | null) {
  const top = mainBus(v); if (!top) return { svg: '<p class="empty">Add a main switchboard first.</p>', w: 0 };
  const rows: Row[] = [];
  let y = 0;
  const place = (b: Bus, x0: number) => {
    const kids = childBuses(v, b.id), loads = v.loads.filter((l) => l.busId === b.id), gens = v.generators.filter((g) => g.busId === b.id);
    const indent = 22 + kids.length * 14 + 22;
    const lw = Math.max(b.name.length * 7.4, 46 * 6.3) + 24;
    const width = Math.max(indent + Math.max(loads.length * DROP, 160) + 24, (gens.length ? Math.max(indent + 30, lw + 44) + gens.length * GEN : 0));
    const r: Row = { bus: b, x0, y: y + (gens.length ? GEN_H : TOP_H), width, indent, kids, loads, gens };
    rows.push(r); y = r.y + DROP_H;
    for (const k of kids) place(k, x0 + Math.max(70, indent));
  };
  place(top, 24);
  // boards not connected to the main tree (e.g. an emergency board without a tie)
  for (const b of v.buses) if (!rows.some((r) => r.bus.id === b.id) && !b.parentId) place(b, 24);
  const W = Math.max(...rows.map((r) => r.x0 + r.width)) + 30, H = y + 10;

  const plan = genPlan(v, cond), onIds = new Set(plan.online.map((g) => g.id));
  const esb = emergencyBus(v);
  const emerOnly = cond === 'emer';
  const live = (b: Bus) => !emerOnly || (esb && isUnder(v, b, esb.id));
  const out: string[] = [];
  const rowOf = (id: string) => rows.find((r) => r.bus.id === id)!;

  for (const r of rows) {
    const { bus: b, x0, y: by } = r;
    const isE = b.kind === 'ESB', lv = b.voltage < 400;
    // feeder from the parent
    if (b.parentId) {
      const p = rowOf(b.parentId); const k = p.kids.findIndex((x) => x.id === b.id);
      const rx = p.x0 + 22 + k * 14;
      const feedOn = live(b) && !(emerOnly && b.kind === 'ESB');
      const path = `M${rx},${p.y} V${by} H${x0}`;
      let sym = '';
      if (b.feed === 'tx') sym = `<rect x="${rx - 4}" y="${p.y + 12}" width="8" height="8" class="brk${feedOn ? ' closed' : ''}" /><circle cx="${rx}" cy="${by - 46}" r="9" class="tx" /><circle cx="${rx}" cy="${by - 34}" r="9" class="tx" />`;
      else sym = `<rect x="${rx - 4}" y="${p.y + 12}" width="8" height="8" class="brk${feedOn ? ' closed' : ''}" />`;
      out.push(`<path d="${path}" class="wire${feedOn ? '' : ' off'}" />${sym}`);
    }
    // busbar and title
    const bl = `${b.name}`, sub = `${volts(b.voltage)}${b.phases === 1 ? ' 1~' : ' 3~'} · ${b.parentId ? (b.feed === 'tx' ? `via ${b.txKVA ?? '?'} kVA transformer, uk ${b.txUk ?? '?'} %` : b.feed === 'tie' ? 'bus-tie' : 'cable feeder') : BUS_KINDS[b.kind]}${b.icuKA ? ` · ${b.icuKA} kA` : ''}`;
    const labelW = Math.max(bl.length * 7.4, sub.length * 6.3) + 24;
    out.push(`<g class="el${sel === 'b:' + b.id ? ' sel' : ''}" data-sel="b:${esc(b.id)}" tabindex="0" role="button" aria-label="${esc(`${bl}, ${sub}`)}">
      <rect x="${x0 - 4}" y="${by - 34}" width="${labelW}" height="28" rx="6" class="hl" />
      <text x="${x0}" y="${by - 20}" class="t-b">${esc(bl)}</text><text x="${x0}" y="${by - 8}" class="t-m">${esc(sub)}</text></g>
      <line x1="${x0}" x2="${x0 + r.width}" y1="${by}" y2="${by}" class="bar${isE ? ' esb' : ''}${lv ? ' lv' : ''}" />`);
    // generators
    r.gens.forEach((g, i) => {
      const gx = x0 + Math.max(r.indent + 30, labelW + 44) + i * GEN, on = onIds.has(g.id);
      const em = g.kind === 'emergency';
      out.push(`<g class="el${sel === 'g:' + g.id ? ' sel' : ''}" data-sel="g:${esc(g.id)}" tabindex="0" role="button" aria-label="${esc(`${g.name}, ${g.ratedKVA} kVA, ${on ? 'on line' : 'off line'}`)}" data-tip="${esc(`${g.name}\n${g.ratedKVA} kVA · ${Math.round(genKW(g))} kW at pf ${g.pf}\n${g.make} ${g.model}\n${on ? 'On line' : 'Off line'} in ${v.conds[cond]}`)}">
        <rect x="${gx - 40}" y="${by - GEN_H + 2}" width="80" height="${GEN_H - 4}" rx="8" class="hl" />
        <path d="M${gx},${by} V${by - 30} M${gx},${by - 38} V${by - 52}" class="wire${on ? '' : ' off'}" />
        <rect x="${gx - 4}" y="${by - 38}" width="8" height="8" class="brk${on ? ' closed' : ''}" />
        <circle cx="${gx}" cy="${by - 68}" r="16" class="gen${on ? ' on' : ''}${em ? ' em' : ''}" /><text x="${gx}" y="${by - 68}" class="t-sym">G</text>
        <text x="${gx}" y="${by - GEN_H + 14}" class="t-s" text-anchor="middle">${esc(trunc(g.name.replace(/^(Main |Emergency )?generator /i, (m) => (/emerg/i.test(m) ? 'EG ' : 'G ')), 14))}</text>
        <text x="${gx}" y="${by - GEN_H + 26}" class="t-m" text-anchor="middle">${g.ratedKVA} kVA</text></g>`);
    });
    // consumers
    r.loads.forEach((l, i) => {
      const lx = x0 + r.indent + 20 + i * DROP + DROP / 2;
      const u = l.use[cond], run = !!u && u[0] > 0 && l.duty !== 'S' && live(b);
      const cab = v.cables.find((c) => c.to.kind === 'load' && c.to.id === l.id);
      const ck = cab ? checks.get(cab.id) : undefined;
      const st = ck?.status === 'bad' ? ' bad' : ck?.status === 'warn' ? ' warn' : '';
      const y1 = by + 16, y2 = by + 46, cy = by + 74;
      const vfd = l.starter === 'VFD' ? `<rect x="${lx - 9}" y="${y2}" width="18" height="12" rx="2" class="vfd" /><text x="${lx}" y="${y2 + 6}" class="t-sym" style="font-size:10px">≈</text>` : '';
      const ly = l.starter === 'VFD' ? y2 + 12 : y2;
      const sym = l.starter === 'none'
        ? `<rect x="${lx - 11}" y="${cy - 9}" width="22" height="18" rx="2" class="mot${run ? ' run' : ''}${st}" /><text x="${lx}" y="${cy}" class="t-sym">${/light/i.test(l.name) || l.category === 'Lighting' ? 'L' : l.category === 'Nautical' ? 'N' : l.category === 'Reefer' ? 'R' : /charger|ups/i.test(l.name) ? '=' : 'H'}</text>`
        : `<circle cx="${lx}" cy="${cy}" r="12" class="mot${run ? ' run' : ''}${st}" /><text x="${lx}" y="${cy}" class="t-sym">M</text>`;
      const tip = `${l.name}\n${l.qty > 1 ? l.qty + ' × ' : ''}${l.kW} kW · ${Math.round(loadCurrent(v, l))} A · ${STARTERS[l.starter]}\n${v.conds[cond]}: ${run ? `${u![0]} running at ${Math.round(u![1] * 100)} % → ${Math.round(u![0] * u![1] * inputKW(l))} kW` : 'not running'}${cab ? `\nCable ${cab.tag}: ${cab.parallel > 1 ? cab.parallel + ' × ' : ''}${cab.cores === 1 ? '3 × 1C ' : cab.cores + 'C '}${cab.sizeMm2} mm², ${cab.lengthM} m${ck ? ` — ${ck.status === 'ok' ? 'checks pass' : ck.issues[0]}` : ''}` : ''}`;
      out.push(`<g class="el${sel === 'l:' + l.id ? ' sel' : ''}" data-sel="l:${esc(l.id)}" tabindex="0" role="button" aria-label="${esc(`${l.name}, ${l.kW} kW, ${run ? 'running' : 'stopped'}`)}" data-tip="${esc(tip)}">
        <rect x="${lx - DROP / 2 + 2}" y="${by + 4}" width="${DROP - 4}" height="${DROP_H - 14}" rx="6" class="hl" />
        <path d="M${lx},${by} V${y1} M${lx},${y1 + 8} V${y2} ${vfd ? '' : `V${cy - 12}`} M${lx},${ly} V${cy - (l.starter === 'none' ? 9 : 12)}" class="wire${run ? '' : ' off'}" />
        <rect x="${lx - 4}" y="${y1}" width="8" height="8" class="brk${run ? ' closed' : ''}" />${vfd}${sym}
        <text x="${lx}" y="${cy + 26}" class="t-m" text-anchor="middle">${l.qty > 1 ? `${l.qty}×` : ''}${l.kW < 10 ? l.kW : Math.round(l.kW)}</text>
        ${cab ? `<text x="${lx + 6}" y="${y1 + 24}" class="t-m">${esc(cab.sizeMm2 + '')}</text>` : ''}
        <text transform="translate(${lx + 4},${cy + 36}) rotate(90)" class="t-s">${esc(trunc(l.name, 23))}</text></g>`);
    });
  }
  return {
    svg: `<svg class="sld" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="group" aria-label="${esc(`Single-line diagram of ${v.name}, ${v.conds[cond]}`)}">${out.join('')}</svg>`,
    w: W,
  };
}

function isUnder(v: Vessel, b: Bus, rootId: string) {
  let cur: Bus | undefined = b; const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) { if (cur.id === rootId) return true; seen.add(cur.id); cur = cur.parentId ? v.buses.find((x) => x.id === cur!.parentId) : undefined; }
  return false;
}
