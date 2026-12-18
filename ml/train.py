"""Train and export the deterministic ORBIT replay benchmark (no network calls)."""
from __future__ import annotations

import json
import math
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, IsolationForest, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from xgboost import XGBRegressor

SEED = 1857
ROOT = Path(__file__).resolve().parents[1]
HORIZONS = [6, 12, 24, 48]
ETA_FEATURES = ['distance', 'speed', 'cruise', 'recent_speed', 'load', 'wait', 'idle', 'weather', 'type', 'pace', 'hour_sin', 'hour_cos']
PORT_FEATURES = ['now', 'lag6', 'lag24', 'mean6', 'approaching', 'hour_sin', 'hour_cos', 'week_sin', 'week_cos', 'nominal']
ANOMALY_FEATURES = ['speed_ratio', 'idle', 'cross_track', 'ping_gap']
NOMINAL_LOAD = [.58, .59, .57, .73, .53, .72, .64, .77, .70, .58, .48, .55]
NAMES = ['Container', 'Bulk carrier', 'Tanker']


def hour(day: str) -> int:
    return int(datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp() // 3600)


# Subsequent ranges start only after all retained outcomes from the preceding range are known.
BOUNDS = list(map(hour, ['2024-01-01', '2024-12-01', '2025-01-15', '2025-03-01', '2025-05-20']))
SPLITS = ['Train', 'Validation', 'Calibration', 'Test']


def date(h):
    return datetime.fromtimestamp(h * 3600, tz=timezone.utc).strftime('%Y-%m-%d')


def split_for(t):
    return int(np.searchsorted(BOUNDS, t, side='right') - 1)


def units(t, period):
    return [math.sin(2 * math.pi * (t % period) / period), math.cos(2 * math.pi * (t % period) / period)]


def compact_tree(tree, leaf):
    return [[int(f), float(t), int(l), int(r), float(leaf(i)) if l == -1 else 0] for i, (f, t, l, r) in enumerate(zip(tree.feature, tree.threshold, tree.children_left, tree.children_right))]


def server_tree(node, out):
    idx = len(out)
    out.append(None)
    if 'leaf' in node:
        out[idx] = [-1, 0, -1, -1, node['leaf']]
    else:
        parts = {x['nodeid']: x for x in node['children']}
        left = server_tree(parts[node['yes']], out)
        right = server_tree(parts[node['no']], out)
        out[idx] = [int(node['split'][1:]), node['split_condition'], left, right, 0]
    return out if idx == 0 else idx


def export_model(model):
    if isinstance(model, XGBRegressor):
        return {'kind': 'tree', 'base': model.get_params()['base_score'], 'factor': 1., 'strict': True,
                'trees': [server_tree(json.loads(t), []) for t in model.get_booster().get_dump(dump_format='json')]}
    if isinstance(model, RandomForestRegressor):
        return {'kind': 'tree', 'base': 0., 'factor': 1. / len(model.estimators_), 'strict': False,
                'trees': [compact_tree(est.tree_, lambda i: est.tree_.value[i, 0, 0]) for est in model.estimators_]}
    if isinstance(model, GradientBoostingRegressor):
        return {'kind': 'tree', 'base': float(model.init_.constant_[0, 0]), 'factor': model.learning_rate, 'strict': False,
                'trees': [compact_tree(est.tree_, lambda i: est.tree_.value[i, 0, 0]) for est, in model.estimators_]}
    return {'kind': 'linear', 'base': float(model.intercept_), 'weights': model.coef_.tolist()}


def artifact_predict(model, values):
    if model['kind'] == 'linear':
        return model['base'] + sum(a * b for a, b in zip(model['weights'], values))
    def walk(tree):
        i = 0
        while tree[i][2] >= 0:
            f, threshold, left, right, _ = tree[i]
            value = np.float32(values[f])
            go_left = value < np.float32(threshold) if model['strict'] else float(value) <= threshold
            i = left if go_left else right
        return tree[i][4]
    return model['base'] + model['factor'] * sum(map(walk, model['trees']))


def finite_quantile(values, coverage=.8):
    sorted_vals = np.sort(values)
    idx = min(len(sorted_vals) - 1, math.ceil((len(sorted_vals) + 1) * coverage) - 1)
    return float(sorted_vals[idx])


def metrics(y, pred):
    err = np.abs(y - pred)
    return {'mae': round(float(err.mean()), 3), 'rmse': round(float(np.sqrt(np.mean(err ** 2))), 3),
            'medianError': round(float(np.median(err)), 3), 'n': len(y)}


def voyage_samples():
    """Two asynchronous checkpoints per simulated voyage; one shared arrival label."""
    rng = np.random.default_rng(SEED)
    rows = []
    purged = 0
    for voyage, t in enumerate(np.linspace(BOUNDS[0], BOUNDS[-1] - 2, 5800)):
        idx = split_for(t)
        route = int(rng.integers(18))
        port = route % len(NOMINAL_LOAD)
        kind = int(rng.choice(3, p=[.66, .22, .12]))
        cruise = float(rng.normal([17.6, 14.5, 15.5][kind], 1.05))
        load = float(np.clip(NOMINAL_LOAD[port] + rng.normal(0, .147), .22, .97))
        weather = float(rng.beta(2, 5))
        idle = float(rng.uniform(2, 8)) if rng.random() < .09 else float(rng.exponential(.25))
        speed = max(5., cruise - weather * 4.9 - idle * .61 + rng.normal(0, 1.35))
        recent = max(6., .66 * speed + .34 * cruise + rng.normal(0, .8))
        distance = float(rng.uniform(145, 720))
        wait = max(1., 5 + 17 * (load - .33) + rng.normal(0, 2.6))
        lane_speed = max(6., .62 * speed + .38 * recent)
        travel = (distance / lane_speed) * (1 + .10 * (weather ** 2))
        berth_wait = 2.4 + 4 * load + 32 * max(0, load - .63) ** 1.6 + .45 * wait + idle * .75
        arrival = t + max(10., travel + berth_wait + 1.4 * units(t, 24)[1] + rng.normal(0, 3.65 + 1.8 * weather))
        if arrival >= BOUNDS[idx + 1]:
            purged += 1
            continue
        checkpoint_delta = int(rng.integers(3, 7))
        for stage, elapsed in enumerate([0, checkpoint_delta]):
            checkpoint = t + elapsed
            # Only the observed travel of this interval (not the latent arrival) is used at the second checkpoint.
            observed_dist = max(23., distance - elapsed * lane_speed + (rng.normal(0, 4.0) if stage else 0.))
            timeline_speed = max(5., speed + (rng.normal(0, .9) if stage else 0.))
            timeline_load = np.clip(load + (rng.normal(0, .021) if stage else 0.), .22, .97)
            pace = observed_dist / max(6., .62 * timeline_speed + .38 * recent)
            features = [observed_dist, timeline_speed, cruise, recent, timeline_load, wait,
                        idle, weather, kind, pace, *units(checkpoint, 24)]
            rows.append((idx, voyage, route, checkpoint, arrival, features, arrival - checkpoint))
    return rows, purged


def eta_report():
    rows, purged = voyage_samples()
    x = np.array([r[5] for r in rows]); y = np.array([r[6] for r in rows]); group = np.array([r[0] for r in rows])
    route = np.array([r[2] for r in rows]); train, val, cal, test = [group == n for n in range(4)]
    baseline_speed = x[:, 0] / x[:, 2]
    offset = y - baseline_speed
    route_median = [float(np.median(offset[train & (route == code)])) for code in range(18)]
    global_median = float(np.median(offset[train]))
    outcomes = {'Route median': baseline_speed + np.array(route_median)[route]}
    candidates = {
        'Linear regression': LinearRegression(),
        'Random forest': RandomForestRegressor(n_estimators=56, max_depth=8, min_samples_leaf=12, random_state=SEED, n_jobs=2),
        'XGBoost': XGBRegressor(n_estimators=136, max_depth=4, learning_rate=.075, subsample=.89, colsample_bytree=.86,
                                reg_lambda=7, objective='reg:squarederror', base_score=float(np.median(y[train])), random_state=SEED, n_jobs=2),
    }
    for name, model in candidates.items():
        model.fit(x[train], y[train]); outcomes[name] = np.maximum(.75, model.predict(x))
    selected = min(outcomes, key=lambda k: metrics(y[val], outcomes[k][val])['mae'])
    serving = export_model(candidates[selected]) if selected in candidates else {'kind': 'route', 'offsets': route_median, 'base': global_median}
    sample = np.flatnonzero(test)[::max(1, test.sum() // 8)][:8]
    parity = [{'features': x[i].tolist(), 'route': int(route[i]), 'expected': float(outcomes[selected][i])} for i in sample]
    if serving['kind'] != 'route':
        for v in parity:
            assert abs(max(.75, artifact_predict(serving, v['features'])) - v['expected']) < 5e-4
    pred = outcomes[selected]; radius = finite_quantile(np.abs(y[cal] - pred[cal]))
    coverage = float(np.mean(np.abs(y[test] - pred[test]) <= radius))
    cuts = [('Under 300 nm', x[:, 0] < 300), ('300–500 nm', (x[:, 0] >= 300) & (x[:, 0] < 500)), ('500+ nm', x[:, 0] >= 500)]
    slices = [{'label': name, **metrics(y[test & mask], pred[test & mask])} for name, mask in
              [(n, x[:, 8] == i) for i, n in enumerate(NAMES)] + cuts]
    counts = Counter(r[0] for r in rows)
    report = {'selected': selected, 'metrics': [{'name': name, 'validationMae': metrics(y[val], out[val])['mae'], **metrics(y[test], out[test])} for name, out in outcomes.items()],
              'radius': radius, 'coverage': coverage, 'slices': slices, 'purgedVoyages': purged,
              'splits': [{'name': name, 'start': date(BOUNDS[i]), 'endExclusive': date(BOUNDS[i+1]), 'examples': counts[i], 'voyages': counts[i] // 2} for i, name in enumerate(SPLITS)],
              'reference': {'features': ETA_FEATURES, 'mean': x[train].mean(axis=0).tolist(), 'sd': x[train].std(axis=0).tolist()}}
    return {'serving': serving, 'report': report, 'parity': parity}


def congestion_report():
    rng = np.random.default_rng(SEED + 1)
    base_t = BOUNDS[0] - 30
    t = np.arange(base_t, BOUNDS[-1])
    full = []
    for port, nominal in enumerate(NOMINAL_LOAD):
        state = 0.
        series = []
        for tt in t:
            state = .946 * state + rng.normal(0, .018) + (rng.uniform(.07, .17) if rng.random() < .016 else 0.)
            load = nominal + .083 * units(tt + port * 2, 24)[0] + .056 * units(tt + port * 6, 168)[1] + state + rng.normal(0, .012)
            series.append(float(np.clip(load, .15, .99)))
        for j in range(30, len(t) - 48, 3):
            idx = split_for(t[j])
            if t[j] + 48 >= BOUNDS[idx+1]:
                continue
            now = series[j]
            incoming = round(np.clip(5 + now * 15 + 3 * units(t[j] + 4, 24)[0] + rng.normal(0, 2), 2, 28))
            xx = [now, series[j-6], series[j-24], np.mean(series[j-5:j+1]), incoming, *units(t[j], 24), *units(t[j], 168), nominal]
            full.append((idx, xx, [series[j+h] for h in HORIZONS]))
    x = np.array([r[1] for r in full]); z = np.array([r[2] for r in full]); g = np.array([r[0] for r in full])
    train, cal, test = g == 0, g == 2, g == 3
    forecasts = []
    for i, h in enumerate(HORIZONS):
        target = z[:, i]
        model = GradientBoostingRegressor(n_estimators=58, max_depth=3, learning_rate=.085, min_samples_leaf=35, random_state=SEED)
        model.fit(x[train], target[train]); point = np.clip(model.predict(x), 0, 1)
        radius = finite_quantile(np.abs(point[cal] - target[cal]))
        forecasts.append({'horizon': h, 'model': export_model(model), 'radius': radius, 'test': metrics(target[test], point[test]),
                          'baseline': metrics(target[test], x[test, 0]), 'coverage': float(np.mean(np.abs(point[test] - target[test]) <= radius))})
    return {'features': PORT_FEATURES, 'forecasts': forecasts, 'examples': len(full)}


def anomaly_report():
    rng = np.random.default_rng(SEED + 2)
    x, y, groups = [], [], []
    for i in range(8200):
        t = BOUNDS[0] + i * (BOUNDS[-1] - BOUNDS[0]) / 8200
        group = split_for(t)
        speed = np.clip(rng.normal(.89, .11), .52, 1.25)
        idle = rng.exponential(.39); offset = rng.exponential(3.25); gap = rng.gamma(2, 6)
        unusual = rng.random() < .032
        if unusual:
            kind = int(rng.integers(3))
            if kind == 0: idle += rng.uniform(3.5, 12); speed *= rng.uniform(.35, .75)
            if kind == 1: offset += rng.uniform(17, 75)
            if kind == 2: speed *= rng.uniform(.32, .65); gap += rng.uniform(16, 64)
        x.append([speed, idle, offset, gap]); y.append(unusual); groups.append(group)
    x, y, groups = np.array(x), np.array(y), np.array(groups)
    train, cal, test = groups == 0, groups == 2, groups == 3
    model = IsolationForest(n_estimators=48, max_samples=192, random_state=SEED, n_jobs=2)
    model.fit(x[train])
    score = -model.score_samples(x)
    limit = float(np.quantile(score[cal & ~y], .985))
    indices = np.argsort(-score[test])[:30]
    return {'features': ANOMALY_FEATURES, 'limit': limit, 'maxSamples': int(model.max_samples_),
            'trees': [compact_tree(est.tree_, lambda i: int(est.tree_.n_node_samples[i])) for est in model.estimators_],
            'precision': float(y[test][indices].mean()), 'topK': len(indices), 'reviewed': int(test.sum()),
            'injected': int(y[test].sum()), 'examples': len(x),
            'parity': [{'features': x[i].tolist(), 'expected': float(score[i])} for i in np.flatnonzero(test)[::133][:8]]}


def main():
    eta = eta_report()
    model = {'version': 'orbit-replay-1.0.0', 'seed': SEED, 'source': 'Synthetic maritime benchmark', 'eta': eta,
             'congestion': congestion_report(), 'anomaly': anomaly_report()}
    path = ROOT / 'src/orbit/model-artifact.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(model, separators=(',', ':'), allow_nan=False) + '\n')
    print(json.dumps({'selected': eta['report']['selected'], 'eta': eta['report']['metrics'],
                      'coverage': eta['report']['coverage'], 'port_mae': [f['test']['mae'] for f in model['congestion']['forecasts']],
                      'anomaly_precision_at_30': model['anomaly']['precision'], 'artifact': str(path.relative_to(ROOT))}, indent=2))


if __name__ == '__main__':
    main()
