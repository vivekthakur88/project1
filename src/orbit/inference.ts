import rawArtifact from "./model-artifact.json";

export type Tree = number[][];
type TreeModel = { kind: "tree"; base: number; factor: number; strict: boolean; trees: Tree[] };
type LinearModel = { kind: "linear"; base: number; weights: number[] };
type RouteModel = { kind: "route"; base: number; offsets: number[] };
type Regressor = TreeModel | LinearModel | RouteModel;
const artifact = rawArtifact as unknown as {
  version: string; seed: number; source: string;
  eta: { report: typeof rawArtifact.eta.report; serving: Regressor; parity: typeof rawArtifact.eta.parity };
  congestion: { features: string[]; examples: number[] | number; forecasts: (Omit<(typeof rawArtifact.congestion.forecasts)[number], "model"> & { model: TreeModel })[] };
  anomaly: { features: string[]; limit: number; maxSamples: number; trees: Tree[]; precision: number; topK: number; reviewed: number; injected: number; examples: number; parity: typeof rawArtifact.anomaly.parity };
};

const { forecasts } = artifact.congestion;
export const MODEL_REPORT = {
  version: artifact.version, seed: artifact.seed, source: artifact.source, eta: artifact.eta.report,
  congestion: { examples: rawArtifact.congestion.examples, features: rawArtifact.congestion.features,
    forecasts: rawArtifact.congestion.forecasts.map(({ horizon, radius, test, baseline, coverage }) => ({ horizon, radius, test, baseline, coverage })) },
  anomaly: { precision: artifact.anomaly.precision, topK: artifact.anomaly.topK, reviewed: artifact.anomaly.reviewed,
    injected: artifact.anomaly.injected, limit: artifact.anomaly.limit, examples: artifact.anomaly.examples },
};
export const PARITY_CASES = { eta: artifact.eta.parity, anomaly: artifact.anomaly.parity };

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const round = (x: number, places = 1) => Number(x.toFixed(places));
export const waves = (t: number, period: number) => [Math.sin((t % period) * 2 * Math.PI / period), Math.cos((t % period) * 2 * Math.PI / period)];

function walk(tree: Tree, features: number[], strict = false) {
  let index = 0; let depth = 0;
  while (tree[index][2] >= 0) {
    const [feature, cut, left, right] = tree[index];
    const value = Math.fround(features[feature]);
    index = (strict ? value < Math.fround(cut) : value <= cut) ? left : right;
    depth++;
  }
  return { leaf: tree[index][4], depth };
}

function predict(model: Regressor, features: number[], route = -1) {
  if (model.kind === "route") return features[0] / features[2] + (model.offsets[route] ?? model.base);
  if (model.kind === "linear") return model.base + model.weights.reduce((sum, v, i) => sum + v * features[i], 0);
  return model.base + model.factor * model.trees.reduce((sum, tree) => sum + walk(tree, features, model.strict).leaf, 0);
}

export type EtaInput = {
  distance: number; speed: number; cruise: number; recentSpeed: number; load: number; wait: number;
  idle: number; weather: number; vesselType: number; hour: number; route: number;
};

export function etaVector(x: EtaInput) {
  return [x.distance, x.speed, x.cruise, x.recentSpeed, x.load, x.wait, x.idle, x.weather, x.vesselType,
    x.distance / Math.max(6, .62 * x.speed + .38 * x.recentSpeed), ...waves(x.hour, 24)];
}
export function predictEtaVector(features: number[], route: number) {
  return Math.max(.75, predict(artifact.eta.serving, features, route));
}

export function estimateEta(x: EtaInput) {
  const center = predictEtaVector(etaVector(x), x.route);
  const radius = artifact.eta.report.radius;
  const references = [
    { label: "Observed speed", value: `${x.speed.toFixed(1)} kn vs ${x.cruise.toFixed(1)} kn cruise`, change: { speed: x.cruise, recentSpeed: x.cruise } },
    { label: "Port conditions", value: `${Math.round(x.load * 100)}% load · ${x.wait.toFixed(1)} h queue proxy`, change: { load: .55, wait: 9 } },
    { label: "Stop duration", value: `${x.idle.toFixed(1)} h idle vs 0.3 h reference`, change: { idle: .3 } },
    { label: "Weather signal", value: `${(x.weather * 100).toFixed(0)} / 100 vs 25 reference`, change: { weather: .25 } },
  ];
  return {
    hours: round(center), lower: round(Math.max(.75, center - radius)), upper: round(center + radius),
    drivers: references.map(r => ({ label: r.label, value: r.value, delta: round(center - predictEtaVector(etaVector({ ...x, ...r.change }), x.route)) }))
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
  };
}

export function forecastCongestion(values: number[]) {
  return forecasts.map(f => {
    const p = clamp(predict(f.model, values));
    return { horizon: f.horizon, load: round(p, 3), lower: round(clamp(p - f.radius), 3), upper: round(clamp(p + f.radius), 3) };
  });
}

function meanPathLength(n: number) {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  return 2 * (Math.log(n - 1) + .5772156649015329) - 2 * (n - 1) / n;
}

export function isolationScore(values: number[]) {
  const { trees, maxSamples } = artifact.anomaly;
  const length = trees.reduce((sum, t) => {
    const { depth, leaf } = walk(t, values);
    return sum + depth + meanPathLength(leaf);
  }, 0);
  return 2 ** (-length / (trees.length * meanPathLength(maxSamples)));
}

export function detectAnomaly(x: { speed: number; cruise: number; idle: number; crossTrack: number; pingGap: number }) {
  const score = isolationScore([x.speed / x.cruise, x.idle, x.crossTrack, x.pingGap]);
  const evidence = x.idle >= 3 ? { type: "Prolonged stop", evidence: `${x.idle.toFixed(1)} h stationary in replay` }
    : x.crossTrack >= 18 ? { type: "Route deviation", evidence: `${Math.round(x.crossTrack)} nm from reference corridor` }
    : x.speed / x.cruise < .57 ? { type: "Atypical speed", evidence: `${x.speed.toFixed(1)} kn vs ${x.cruise.toFixed(1)} kn reference` }
    : { type: "Irregular telemetry", evidence: `${Math.round(x.pingGap)} min since last synthetic signal` };
  return { score: round(score, 3), flagged: score >= artifact.anomaly.limit, ...evidence };
}
