import { CORRIDORS, PORTS, shortestPath } from "./network";
import { clamp, round } from "./inference";
import { getSnapshot } from "./replay";
import { SCENARIOS, isSnapshot, type ScenarioKind, type SimInput } from "./shared";

export function parseScenario(value: unknown): SimInput | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!isSnapshot(v.snapshot) || typeof v.port !== "string" || !PORTS.some(p => p.code === v.port)) return null;
  if (typeof v.kind !== "string" || !Object.hasOwn(SCENARIOS, v.kind) || typeof v.intensity !== "number" || !Number.isInteger(v.intensity)) return null;
  const kind = v.kind as ScenarioKind;
  if (kind === "closure" ? v.intensity !== 100 : v.intensity < 5 || v.intensity > 70) return null;
  return { snapshot: v.snapshot, port: v.port, kind, intensity: v.intensity };
}

export function simulate(input: SimInput) {
  const data = getSnapshot(input.snapshot);
  const selected = data.ports.find(p => p.code === input.port)!;
  const scale = input.intensity / 100;
  const connected = CORRIDORS.filter(e => e.from === selected.code || e.to === selected.code);
  const queueChange = input.kind === "congestion" ? selected.wait * scale
    : input.kind === "capacity" ? selected.wait * (1 / (1 - scale) - 1) : 0;
  const selectedNeighbors = new Set(connected.map(e => e.from === selected.code ? e.to : e.from));
  const portMap = Object.fromEntries(data.ports.map(p => [p.code, p]));
  const impacts = data.vessels.flatMap(v => {
    const active = v.path.slice(v.leg);
    const visit = active.indexOf(selected.code);
    const next = active[1];
    const final = active[active.length - 1];
    if (!(input.kind === "weather" || input.kind === "closure" ? visit >= 0 : visit >= 1)) return [];
    const from = active[0];
    const baseline = shortestPath(from, final, (edge, to) => edge.hours + portMap[to].wait);
    const alternative = shortestPath(from, final, (edge, to) => {
      const touches = edge.from === selected.code || edge.to === selected.code;
      if (touches && input.kind === "closure") return Infinity;
      return edge.hours * (touches && input.kind === "weather" ? 1 / (1 - scale) : 1) + portMap[to].wait + (to === selected.code ? queueChange : 0);
    });
    const blocked = input.kind === "closure" && !alternative;
    let shift = 0;
    if (input.kind === "closure") shift = alternative && baseline ? Math.max(0, alternative.hours - baseline.hours) : 0;
    else if (input.kind === "weather") {
      // Stress the remaining next leg. More distant affected legs use a bounded approach proxy.
      shift = (visit < 2 ? v.distance : Math.min(v.distance, 180)) / v.cruise * (1 / (1 - scale) - 1);
    } else shift = queueChange;
    const delta = round(shift);
    const nextCallAffected = input.kind === "weather" ? visit < 2 : visit === 1;
    return [{ id: v.id, name: v.name, from, next, final, direct: nextCallAffected, baseline: v.eta.hours,
      simulated: blocked || input.kind === "closure" ? null : round(v.eta.hours + (nextCallAffected ? shift : 0)),
      delta, blocked, alternate: alternative?.path ?? [], planned: active }];
  }).sort((a, b) => Number(b.blocked) - Number(a.blocked) || b.delta - a.delta);
  const propagation = new Map<string, { code: string; vessels: number; hours: number; hops: number }>();
  impacts.filter(v => !v.blocked).forEach(v => {
    const index = v.planned.indexOf(selected.code);
    v.planned.slice(index + 1).forEach((code, i) => {
      const hops = i + 1;
      const point = propagation.get(code) ?? { code, vessels: 0, hours: 0, hops };
      point.vessels++;
      point.hours += v.delta * .58 ** hops;
      point.hops = Math.min(point.hops, hops);
      propagation.set(code, point);
    });
  });
  const downstream = [...propagation.values()].map(p => ({ ...p, hours: round(p.hours / p.vessels) })).sort((a, b) => b.hours - a.hours);
  const finite = impacts.filter(v => !v.blocked);
  return { input, observed: { load: selected.load, wait: selected.wait, approaching: selected.approaching },
    predicted: { horizon: selected.forecast[0].horizon, load: selected.forecast[0].load },
    scenario: { newWait: input.kind === "closure" ? null : round(selected.wait + queueChange), extraQueue: round(queueChange),
      indicativeLoad: input.kind === "congestion" ? round(clamp(selected.load * (1 + scale)), 2) : null },
    totals: { affected: impacts.length, average: finite.length ? round(finite.reduce((sum, v) => sum + v.delta, 0) / finite.length) : 0,
      blocked: impacts.length - finite.length, links: connected.length, downstream: downstream.length },
    impacts, downstream, neighbors: [...selectedNeighbors],
  };
}

export type SimResult = ReturnType<typeof simulate>;
