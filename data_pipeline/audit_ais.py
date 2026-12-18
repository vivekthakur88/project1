"""Audit a bounded NOAA AIS CSV extract and optionally write ordered track segments.

Accepts canonical MarineCadastre CSV names and current snake_case exports.
This is a dataset audit, not an arrival-label or a model-training pipeline.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import json
import math
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

FIELDS = {
    'mmsi': ('mmsi',), 'timestamp': ('basedatetime', 'base_date_time', 'timestamp'),
    'latitude': ('lat', 'latitude'), 'longitude': ('lon', 'longitude'),
    'sog': ('sog', 'speed_over_ground'), 'cog': ('cog', 'course_over_ground'),
}


def number(raw, low, high, upper_inclusive=True):
    try:
        value = float(raw)
        return value if math.isfinite(value) and low <= value <= high and (upper_inclusive or value < high) else None
    except (ValueError, TypeError):
        return None


def utctime(raw):
    try:
        value = datetime.fromisoformat((raw or '').strip().replace('Z', '+00:00'))
        return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)
    except ValueError:
        return None


def audit(path: Path, limit: int | None = None, gap=120, tracks: Path | None = None):
    signs = Counter(); invalid = Counter(); seen = set(); points = []
    open_text = gzip.open if path.suffix == '.gz' else open
    with open_text(path, 'rt', newline='', encoding='utf-8-sig') as f:
        reader = csv.DictReader(f)
        available = {x.strip().casefold(): x for x in reader.fieldnames or []}
        keys = {k: next((available[name] for name in choices if name in available), '') for k, choices in FIELDS.items()}
        absent = [k for k in ('timestamp', 'mmsi', 'latitude', 'longitude') if not keys[k]]
        if absent:
            raise ValueError('Required columns missing: ' + ', '.join(absent))
        for row in reader:
            if limit is not None and signs['rows'] >= limit:
                break
            signs['rows'] += 1
            def get(k):
                return (row.get(keys[k]) or '').strip()
            mmsi = get('mmsi'); t = utctime(get('timestamp'))
            lat, lon = number(get('latitude'), -90, 90), number(get('longitude'), -180, 180)
            sog, cog = number(get('sog'), 0, 102.3, False), number(get('cog'), 0, 360, False)
            invalid['mmsi'] += int(len(mmsi) != 9 or not mmsi.isascii() or not mmsi.isdigit())
            invalid['timestamp'] += int(t is None)
            invalid['coordinates'] += int(lat is None or lon is None)
            invalid['sog'] += int(sog is None)
            invalid['cog'] += int(cog is None)
            if len(mmsi) != 9 or not mmsi.isascii() or not mmsi.isdigit() or t is None or lat is None or lon is None:
                signs['rejected'] += 1
                continue
            key = (mmsi, t)
            if key in seen:
                signs['duplicates'] += 1
                continue
            seen.add(key)
            points.append((mmsi, t, lat, lon, sog, cog))
    points.sort(key=lambda r: (r[0], r[1])); segments = 0; before = None; labeled = []
    for p in points:
        if before is None or p[0] != before[0] or (p[1] - before[1]).total_seconds() >= gap * 60:
            segments += 1
        if tracks:
            labeled.append((segments, p[0], p[1].isoformat(), *p[2:]))
        before = p
    if tracks:
        with tracks.open('w', newline='') as f:
            writer = csv.writer(f)
            writer.writerow(['segment', 'mmsi', 'timestamp_utc', 'latitude', 'longitude', 'sog', 'cog'])
            writer.writerows(labeled)
    return {'rows': signs['rows'], 'valid': len(points), 'duplicates': signs['duplicates'], 'rejected': signs['rejected'],
            'invalidOrMissing': dict(invalid), 'vessels': len({p[0] for p in points}), 'segments': segments,
            'gapMinutes': gap, 'fromUtc': min((p[1].isoformat() for p in points), default=None),
            'toUtc': max((p[1].isoformat() for p in points), default=None), 'columns': list(available.values())}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv', type=Path)
    parser.add_argument('--limit', type=int, default=50000)
    parser.add_argument('--gap-minutes', type=int, default=120)
    parser.add_argument('--tracks', type=Path)
    args = parser.parse_args()
    if args.limit < 1 or args.gap_minutes < 1:
        parser.error('limit and gap-minutes must be positive')
    print(json.dumps(audit(args.csv, args.limit, args.gap_minutes, args.tracks), indent=2))
