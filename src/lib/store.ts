/**
 * Browser store: the whole fleet is one JSON document in localStorage ("marineelect-v2").
 * On first load, data from MarineElect v1 ("marineelect-v1") is converted and added; a v1 vessel
 * replaces a demo vessel with the same IMO number. The demo fleet is regenerated weekly (dates
 * stay current) until a demo vessel is edited.
 */
import type { Db, Vessel } from './model';
import { todayIso, daysBetween } from './model';
import { demoFleet } from './seed';
import { convertV1, isV1Fleet } from './importV1';

export const KEY = 'marineelect-v2';
export const V1_KEY = 'marineelect-v1';
let cache: Db | null = null;

const fresh = (): Db => ({ version: 2, fleet: demoFleet(todayIso()), activeId: 'demo-bulk', demo: { seeded: todayIso(), touched: false } });

function read(): Db | null {
  try { const raw = localStorage.getItem(KEY); if (!raw) return null; const d = JSON.parse(raw); return d && d.version === 2 && Array.isArray(d.fleet) ? d : null; } catch { return null; }
}
export function load(): Db {
  if (cache) return cache;
  let db = read() ?? fresh();
  // weekly refresh of an untouched demo fleet
  if (!db.demo.touched && db.fleet.some((v) => v.source === 'demo') && daysBetween(db.demo.seeded, todayIso()) >= 7) {
    const demo = demoFleet(todayIso()), keep = db.fleet.filter((v) => v.source !== 'demo');
    db.fleet = [...demo.filter((d) => !keep.some((k) => k.imo && k.imo === d.imo)), ...keep]; db.demo.seeded = todayIso();
  }
  // one-time import of v1 data
  if (!db.importedV1) {
    try {
      const raw = localStorage.getItem(V1_KEY);
      if (raw) { const v1 = JSON.parse(raw); if (isV1Fleet(v1)) mergeVessels(db, convertV1(v1)); }
    } catch { /* unreadable v1 data is left where it is */ }
    db.importedV1 = todayIso();
  }
  if (!db.fleet.some((v) => v.id === db.activeId)) db.activeId = db.fleet[0]?.id ?? null;
  cache = db; save(db, false); return db;
}
/** add vessels; one with the same IMO number as a vessel already in the fleet replaces it */
export function mergeVessels(db: Db, vs: Vessel[]) {
  for (const v of vs) {
    const i = v.imo ? db.fleet.findIndex((x) => x.imo === v.imo) : -1;
    if (i >= 0) { v.id = db.fleet[i].id; db.fleet[i] = v; } else { while (db.fleet.some((x) => x.id === v.id)) v.id += 'x'; db.fleet.push(v); }
  }
}
export function save(db: Db, notify = true) {
  cache = db;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota or private mode: keep in memory */ }
  if (notify) dispatchEvent(new CustomEvent('mel:change'));
}
export function active(db = load()): Vessel | null { return db.fleet.find((v) => v.id === db.activeId) ?? db.fleet[0] ?? null; }
export function setActive(id: string) { const db = load(); db.activeId = id; save(db); }
/** change the active vessel and save */
export function mutate(fn: (v: Vessel, db: Db) => void) {
  const db = load(), v = active(db); if (!v) return;
  fn(v, db); v.updatedAt = new Date().toISOString();
  if (v.source === 'demo') db.demo.touched = true;
  save(db);
}
export function replaceDb(d: Db) { cache = null; save(d); cache = d; }
export function resetDemo() { const keep = load().fleet.filter((v) => v.source !== 'demo'); const d = fresh(); mergeVessels(d, keep); d.importedV1 = todayIso(); replaceDb(d); }
export function clearAll() { replaceDb({ version: 2, fleet: [], activeId: null, demo: { seeded: todayIso(), touched: true }, importedV1: todayIso() }); }
