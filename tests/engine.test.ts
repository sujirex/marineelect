import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoFleet, imoValid } from '../src/lib/seed';
import { allPlans, ambientFactor, cableIz, cableVD, checkCable, faultLevels, findings, motorStartDip, ratedCurrent, shipDemand } from '../src/lib/elec';
import type { Cable } from '../src/lib/model';
import { COND_KEYS } from '../src/lib/model';

const today = '2026-12-02';
const fleet = demoFleet(today);

test('ambient factor reproduces the IEC 60092-352 table', () => {
  assert.equal(ambientFactor(90, 45), 1);
  assert.ok(Math.abs(ambientFactor(90, 50) - 0.94) < 0.01);
  assert.ok(Math.abs(ambientFactor(90, 60) - 0.82) < 0.01);
  assert.ok(Math.abs(ambientFactor(90, 70) - 0.64) < 0.02);
});

test('rated current and 3-phase voltage drop', () => {
  // 100 kW input, 440 V, pf 0.85 → 154.4 A
  assert.ok(Math.abs(ratedCurrent(100, 440, 0.85, 3) - 154.4) < 0.2);
  const c = { sizeMm2: 70, parallel: 1, lengthM: 100, insulation: 'HEPR', cores: 3, ambientC: 45, bunched: false } as Cable;
  // √3 · 154.4 A · 0.1 km · (0.342·0.85 + 0.0948·0.527) = 9.21 V → 2.09 %
  const vd = cableVD(c, 154.4, 440, 0.85, 3, 60);
  assert.ok(Math.abs(vd - 2.09) < 0.05, `vd ${vd}`);
  // 3-core 70 mm², 90 °C, 45 °C: 242 × 0.7 = 169 A
  assert.ok(Math.abs(cableIz(c, 440).iz - 169.4) < 0.5);
});

test('demo IMO numbers carry valid check digits', () => {
  for (const v of fleet.filter((x) => !x.id.startsWith('demo-v1'))) assert.ok(imoValid(v.imo), v.imo);
  assert.ok(imoValid('9074729')); assert.ok(!imoValid('9074728'));
});

test('demo fleet is self-consistent', () => {
  for (const v of fleet) {
    const sum = COND_KEYS.map((c) => `${c} ${shipDemand(v, c).p.toFixed(0)} kW`).join(', ');
    const plans = allPlans(v);
    const lines = plans.map((p) => `${p.cond}:${p.online.length}×(${p.loadPct.toFixed(0)}%) n1=${p.n1ok ? 'ok' : 'FAIL'} dip=${motorStartDip(v, p).dipPct.toFixed(1)}%`).join('  ');
    console.log(`${v.name}: ${sum}\n   ${lines}`);
    if (!v.id.startsWith('demo-v1')) for (const p of plans) if (p.load.p > 0) assert.ok(p.ok, `${v.name} ${p.cond} cannot be supplied`);
    const fl = faultLevels(v);
    console.log('   fault', [...fl.entries()].map(([id, f]) => `${v.buses.find((b) => b.id === id)!.name.slice(0, 18)} ${f.ikKA.toFixed(1)}/${f.icuKA ?? '-'}kA`).join(' · '));
    const vd = new Map<string, number>();
    const checks = v.cables.map((c) => ({ c, k: checkCable(v, c, fl, vd) }));
    const bad = checks.filter((x) => x.k.status === 'bad');
    console.log(`   cables ${v.cables.length}, bad ${bad.length}: ${bad.map((b) => b.c.tag + ' ' + b.k.issues[0]).join(' | ')}`);
    console.log('   findings:', findings(v, today).map((f) => f.level + ': ' + f.text).join(' / '));
  }
});

test('v1 data converts without loss', async () => {
  const { legacyDemo } = await import('../src/lib/legacyDemo');
  const DEMO_DATA = legacyDemo(today);
  const { convertV1, isV1Fleet } = await import('../src/lib/importV1');
  const raw = JSON.parse(JSON.stringify(DEMO_DATA));
  assert.ok(isV1Fleet(raw));
  const vs = convertV1(raw);
  assert.equal(vs.length, 2);
  const p = vs.find((v) => v.imo === '9876543')!;
  assert.equal(p.buses.length, 2); assert.equal(p.loads.length, 14); assert.equal(p.generators.length, 3); assert.equal(p.cables.length, 6);
  assert.equal(p.faults.length, 5); assert.equal(p.maintenance.length, 8); assert.equal(p.log.length, 90);
  assert.equal(p.generators.find((g) => g.kind === 'emergency')!.busId, p.buses.find((b) => b.kind === 'ESB')!.id);
  const c1 = p.cables.find((c) => c.tag === 'MSB-001')!;
  assert.equal(c1.to.kind, 'load'); assert.equal(c1.ratingA, 420); assert.equal(c1.measuredA, 380);
  const fl = faultLevels(p); const k = checkCable(p, c1, fl);
  console.log('v1 MSB-001:', k.status, k.issues.join(' | '));
  assert.equal(k.status, 'bad'); // 3,200 kW at 440 V on 240 mm² — the audit finding
  console.log('v1 findings:', findings(p, today).map((f) => f.text).join(' / '));
});
