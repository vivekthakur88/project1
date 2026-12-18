import assert from "node:assert/strict";
import test from "node:test";
import { isolationScore, MODEL_REPORT, PARITY_CASES, predictEtaVector } from "../src/orbit/inference";
import { CORRIDORS, PORT_BY_CODE, shortestPath } from "../src/orbit/network";
import { getSnapshot } from "../src/orbit/replay";
import { parseScenario, simulate } from "../src/orbit/simulation";
import { DEFAULT_SNAPSHOT, SNAPSHOTS } from "../src/orbit/shared";

test("portable inference agrees with Python model predictions", () => {
  for (const sample of PARITY_CASES.eta) assert.ok(Math.abs(predictEtaVector(sample.features, sample.route) - sample.expected) < .0005);
  for (const sample of PARITY_CASES.anomaly) assert.ok(Math.abs(isolationScore(sample.features) - sample.expected) < 1e-9);
});

test("snapshots have bounded forecasts, valid ETA intervals, and consistent counts", () => {
  for (const day of SNAPSHOTS) {
    const d = getSnapshot(day);
    assert.equal(d.vessels.length, d.stats.active);
    assert.equal(d.vessels.filter(v => v.delay >= 5).length, d.stats.risk);
    assert.equal(new Set(d.vessels.map(v => v.id)).size, d.vessels.length);
    assert.ok(d.vessels.every(v => v.eta.lower <= v.eta.hours && v.eta.hours <= v.eta.upper && !!PORT_BY_CODE[v.to]));
    for (const p of d.ports) {
      assert.deepEqual(p.forecast.map(f => f.horizon), [6, 12, 24, 48]);
      assert.ok(p.forecast.every(f => 0 <= f.lower && f.lower <= f.load && f.load <= f.upper && f.upper <= 1));
    }
  }
});

test("ETA model selection uses validation; evaluation partitions are ordered", () => {
  const { selected, metrics, splits } = MODEL_REPORT.eta;
  assert.equal(selected, [...metrics].sort((a, b) => a.validationMae - b.validationMae)[0].name);
  assert.ok(splits.every((s, i) => s.start < s.endExclusive && (i === 0 || splits[i - 1].endExclusive <= s.start)));
  assert.ok(splits.every(s => s.voyages * 2 === s.examples));
});

test("graph returns usable paths and closure removes adjacent edges", () => {
  assert.equal(CORRIDORS.length, 17);
  assert.equal(shortestPath("USLAX", "USLAX", edge => edge.hours)?.hours, 0);
  const before = shortestPath("INBOM", "NLRTM", edge => edge.hours);
  const after = shortestPath("INBOM", "NLRTM", edge => edge.from === "EGSUZ" || edge.to === "EGSUZ" ? Infinity : edge.hours);
  assert.ok(before?.path.includes("EGSUZ"));
  assert.ok(after && !after.path.includes("EGSUZ") && before && after.hours > before.hours);
});

test("disruption runs recompute effects without altering the replay baseline", () => {
  const input = { snapshot: DEFAULT_SNAPSHOT, port: "SGSIN", kind: "congestion", intensity: 40 } as const;
  const data = getSnapshot(input.snapshot);
  const copy = JSON.stringify(data);
  const result = simulate(input);
  assert.ok(result.totals.affected > 0);
  assert.ok(result.scenario.newWait! > result.observed.wait);
  assert.ok(result.impacts.every(v => v.delta >= 0));
  assert.equal(JSON.stringify(data), copy);
  assert.equal(parseScenario({ ...input, intensity: 0 }), null);
  assert.equal(parseScenario({ ...input, port: "invalid" }), null);
  assert.equal(parseScenario({ ...input, kind: "toString" }), null);
  assert.equal(parseScenario({ ...input, kind: "closure", intensity: 40 }), null);
});
