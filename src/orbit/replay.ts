import { clamp, detectAnomaly, estimateEta, etaVector, forecastCongestion, MODEL_REPORT, round, waves } from "./inference";
import { CORRIDORS, LANES, lanePosition, PORT_BY_CODE, PORTS } from "./network";
import { severityForDelay, severityForLoad, SNAPSHOTS, snapshotTime, type Severity, type Snapshot } from "./shared";

const HOUR = 3_600_000;
const ANCHOR = new Date(snapshotTime(SNAPSHOTS[0])).getTime() / HOUR;
const FLEET: readonly number[] = [128, 120, 124, 114, 119, 108, 112];
const NAMED = ["Atlas Horizon", "Pacific Meridian", "Singapore Star", "Caspian Voyager", "Nereid Express", "Eastern Compass", "Asteria Dawn", "Rotterdam Crown", "Osprey Endeavour", "Ocean Sable", "Cape Solstice", "Strait Phoenix", "Arctic Mariner", "Indian Venture"];
const PREFIX = ["Aurora", "Baltic", "Cobalt", "Coral", "Crescent", "Eclipse", "Equinox", "Evergreen", "Frontier", "Halcyon", "Harbour", "Jade", "Lumen", "Marlin", "Nautilus", "Northwind", "Olympia", "Pelican", "Polar", "Seabright", "Terra", "Trident", "Vega", "Western"];
const SUFFIX = ["Navigator", "Trader", "Spirit", "Quest", "Bridge", "Pioneer", "Crown"];

function noise(n: number) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function observation(port: number, t: number) {
  const p = PORTS[port];
  const delta = t - ANCHOR;
  const drift = .022 * Math.sin(delta / 29 + port * 1.43) + .047 * Math.sin(delta / 51 - port * .38);
  const daily = .038 * Math.sin(delta * 2 * Math.PI / 24 + port * .29);
  const peak = [.007, .021, .031, .12, .031, .11, .048, .16, .05, .037, .004, .046][port];
  const pulse = peak * Math.exp(-((delta - 4) ** 2) / 1900);
  const same = .022 * Math.sin(port * 1.43) + .047 * Math.sin(-port * .38) + .038 * Math.sin(port * .29) + peak * Math.exp(-16 / 1900);
  return clamp(p.load + drift + daily + pulse - same + .011 * (noise(Math.round(t) + port * 5007) - noise(ANCHOR + port * 5007)), .24, .98);
}

function portStates(hour: number) {
  return PORTS.map((p, i) => {
    const load = observation(i, hour);
    const approaching = Math.round(4 + 16 * load + 3 * waves(hour + 4, 24)[0] + noise(i * 611 + hour) * 3);
    const wait = round(5 + 17 * (load - .33) + 8 * Math.max(0, load - .72) + noise(i * 111 + hour) * 3);
    const history = Array.from({ length: 13 }, (_, j) => {
      const offset = (j - 12) * 3;
      return { offset, load: round(observation(i, hour + offset), 3) };
    });
    const trailing = Array.from({ length: 6 }, (_, k) => observation(i, hour - k)).reduce((a, b) => a + b, 0) / 6;
    return {
      ...p, load: round(load, 3), wait, approaching, anchored: Math.round(2 + 26 * load ** 2), history,
      risk: severityForLoad(load), forecast: forecastCongestion([load, observation(i, hour - 6), observation(i, hour - 24), trailing, approaching, ...waves(hour, 24), ...waves(hour, 168), p.nominal]),
      change: round(load - observation(i, hour - 24), 3),
    };
  });
}

export type PortState = ReturnType<typeof portStates>[number];
export type Vessel = {
  id: string; name: string; type: number; voyage: string; from: string; to: string; path: string[]; leg: number;
  position: [number, number]; trail: [number, number][]; distance: number; speed: number; cruise: number; recentSpeed: number;
  idle: number; weather: number; crossTrack: number; pingGap: number; schedule: number; etaAt: string;
  eta: ReturnType<typeof estimateEta>; delay: number; risk: Severity; anomaly: ReturnType<typeof detectAnomaly>;
};

type DriftPoint = { label: string; shift: number; units: string; reference: number; replay: number };

function fleetStates(iDay: number, hour: number, ports: PortState[]) {
  const drifts: number[][] = [];
  const dayNoise = noise(iDay * 15 + 742);
  const portMap = Object.fromEntries(ports.map(p => [p.code, p]));
  const vessels: Vessel[] = Array.from({ length: FLEET[iDay] }, (_, i) => {
    const r = (seed: number) => noise(i * 1009 + seed * 317 + 39);
    const w = (seed: number) => noise(i * 2251 + seed * 181 + iDay * 471 + 7);
    const lane = i === 0 ? 16 : i === 1 ? 8 : i === 2 ? 7 : i === 3 ? 5 : i === 4 ? 17 : i % LANES.length;
    const route = (i > 5 && r(35) < .44) ? [...LANES[lane]].reverse() : LANES[lane];
    const leg = i === 0 ? route.length - 2 : (i > 5 && route.length > 2 && r(19) < .38) ? route.length - 2 : 0;
    const from = route[0]; const to = route[leg + 1]; const port = portMap[to];
    const type = i < 6 ? 0 : r(7) < .64 ? 0 : r(7) < .86 ? 1 : 2;
    const cruise = round([17.6, 14.5, 15.5][type] + (r(5) - .5) * 2.9);
    const tendency = r(83);
    const affected = (i < 4 || tendency > .85) && (i < 4 || (w(20) * .35 + dayNoise) > .37 || iDay < 2);
    const distance = round(i === 0 ? 362 + iDay * 42 : 147 + r(37) * 508 + iDay * 7, 0);
    const weather = round(affected ? clamp(.41 + r(42) * .43) : .12 + r(42) * .23, 2);
    const idle = round(i === 3 ? 8.4 - iDay * .7 : affected ? .12 + r(2) * 1.9 : r(2) * .64);
    const speed = round(i === 0 ? 10.7 + iDay * .6 : i === 3 ? 6.7 + iDay * .5 : Math.max(6.2, cruise - (affected ? 3.1 + r(11) * 3.2 : r(11) * 2.5) + (w(17) - .5) * 1.2));
    const recentSpeed = round(clamp(speed * .69 + cruise * .31 + (r(99) - .5) * 1.4, 7, 22));
    const schedule = round(distance / cruise + (affected ? 9.0 + r(13) * 2 : 13.1 + r(13) * 6.1));
    const sample = { distance, speed, cruise, recentSpeed, load: port.load, wait: port.wait, idle, weather, vesselType: type, hour, route: lane };
    drifts.push(etaVector(sample));
    const eta = estimateEta(sample);
    const delay = round(eta.hours - schedule);
    const crossTrack = round(i === 6 ? 49 - iDay * 2 : 1.1 + r(14) * 12.1);
    const pingGap = round(i === 11 ? 51 - iDay * 2 : 3 + 23 * r(8), 0);
    const edge = CORRIDORS.find(e => e.from === route[leg] && e.to === to || e.from === to && e.to === route[leg]);
    const f = clamp(1 - distance / (edge?.distance ?? (distance + 600)), .34, .96);
    const trail = Array.from({ length: 7 }, (_, j) => lanePosition(route[leg], to, Math.max(.04, f - (6 - j) * .027)));
    return { id: `ORB-${String(1042 + i)}`, name: `MV ${NAMED[i] ?? `${PREFIX[i % PREFIX.length]} ${SUFFIX[Math.floor(i / PREFIX.length)]}`}`,
      type, voyage: `VX-${String(iDay + 13)}${String(i + 1).padStart(3, "0")}`, from, to, path: route, leg,
      position: trail[trail.length - 1], trail, distance, speed, cruise, recentSpeed, idle, weather, crossTrack, pingGap, schedule,
      etaAt: new Date((hour + eta.hours) * HOUR).toISOString(), eta, delay, risk: severityForDelay(delay), anomaly: detectAnomaly({ speed, cruise, idle, crossTrack, pingGap }) };
  });
  const ref = MODEL_REPORT.eta.reference;
  const chosen = [{ idx: 0, label: "Remaining distance", units: " nm" }, { idx: 1, label: "Observed speed", units: " kn" },
    { idx: 4, label: "Destination load", units: "" }, { idx: 6, label: "Idle duration", units: " h" }];
  const drift: DriftPoint[] = chosen.map(k => {
    const now = drifts.reduce((total, r) => total + r[k.idx], 0) / drifts.length;
    return { label: k.label, units: k.units, shift: round((now - ref.mean[k.idx]) / ref.sd[k.idx], 2), reference: round(ref.mean[k.idx], 2), replay: round(now, 2) };
  });
  return { vessels, drift };
}

export type RiskEvent = { id: string; title: string; description: string; kind: "port" | "eta" | "anomaly"; severity: Severity; minutes: number; target: string; evidence: string; timestamp: string };

function eventsFor(snapshot: Snapshot, hour: number, ports: PortState[], vessels: Vessel[]) {
  const top = [...ports].sort((a, b) => b.load - a.load);
  const delays = vessels.filter(v => v.risk !== "normal");
  const named = delays.find(v => v.id === "ORB-1042") ?? [...delays].sort((a, b) => b.delay - a.delay)[0];
  const anomaly = [...vessels].filter(v => v.anomaly.flagged).sort((a, b) => b.anomaly.score - a.anomaly.score)[0];
  const secondary = top.find(p => p.code === "NLRTM" && p.risk !== "normal") ?? top[1];
  const entries: Omit<RiskEvent, "id" | "timestamp">[] = [
    { title: `${top[0].name} congestion spike`, description: `Port load is at ${Math.round(top[0].load * 100)}% in the replay.`, kind: "port", severity: top[0].risk, minutes: 12, target: top[0].code, evidence: `Observed replay load ${top[0].load.toFixed(2)}; benchmark port reference ${top[0].nominal.toFixed(2)}. The ${top[0].forecast[0].horizon} h forecast is ${top[0].forecast[0].load.toFixed(2)} and is a separate model output.` },
  ];
  if (named) entries.push({ title: `ETA slip · ${named.name.slice(3)}`, description: `Predicted ${named.delay.toFixed(1)} h behind its schedule.`, kind: "eta", severity: named.risk, minutes: 27, target: named.id,
    evidence: `Next call: ${PORT_BY_CODE[named.to].name}. Predicted remaining time is ${named.eta.hours} h vs ${named.schedule} h scheduled; 80% interval ${named.eta.lower}–${named.eta.upper} h.` });
  if (anomaly) entries.push({ title: `${anomaly.anomaly.type} near ${PORT_BY_CODE[anomaly.to].name}`, description: `${anomaly.anomaly.evidence}.`, kind: "anomaly", severity: anomaly.anomaly.score >= .7 ? "high" : "elevated", minutes: 44, target: anomaly.id,
    evidence: `${anomaly.name} scored ${anomaly.anomaly.score.toFixed(3)} on Isolation Forest. Review together with sampling gaps and operating context.` });
  entries.push({ title: `${secondary.name} berth pressure`, description: `Estimated queue wait is ${secondary.wait.toFixed(1)} h.`, kind: "port", severity: secondary.risk, minutes: 68, target: secondary.code,
    evidence: `${secondary.approaching} approaching vessels in the synthetic port series. Estimated queue wait is a replay proxy, not an official berth report.` });
  return entries.map(e => ({ ...e, id: `${snapshot}:${e.kind}:${e.target}`, timestamp: new Date(hour * HOUR - e.minutes * 60000).toISOString() }));
}

function build(snapshot: Snapshot) {
  const iDay = SNAPSHOTS.indexOf(snapshot);
  const timestamp = snapshotTime(snapshot);
  const t = new Date(timestamp).getTime() / HOUR;
  const ports = portStates(t);
  const { vessels, drift } = fleetStates(iDay, t, ports);
  const alerts = eventsFor(snapshot, t, ports, vessels);
  const stats = { active: vessels.length, risk: vessels.filter(v => v.risk !== "normal").length,
    load: round(ports.reduce((sum, p) => sum + p.load, 0) / ports.length, 3),
    forecastMaes: MODEL_REPORT.eta.metrics.filter(m => m.name === MODEL_REPORT.eta.selected)[0].mae };
  return { snapshot, timestamp, ports, vessels, alerts, stats, drift };
}

const cache = new Map<Snapshot, ReturnType<typeof build>>();
export function getSnapshot(snapshot: Snapshot) {
  let data = cache.get(snapshot);
  if (!data) { data = build(snapshot); cache.set(snapshot, data); }
  return data;
}

export function snapshotHistory(snapshot: Snapshot) {
  const idx = SNAPSHOTS.indexOf(snapshot);
  return SNAPSHOTS.slice(idx).reverse().map(date => ({ snapshot: date, ...getSnapshot(date).stats }));
}
