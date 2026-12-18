"""Reproduce the audited CSV prefix without downloading the whole NOAA archive.

Optional dependency: zstandard. Raw sample rows belong outside version control.
"""
from __future__ import annotations

import argparse
import csv
import io
from datetime import date
from itertools import islice
from pathlib import Path
from urllib.request import Request, urlopen


def extract(day: date, output: Path, count: int, max_bytes: int) -> int:
    import zstandard

    if day.year != 2024:
        raise ValueError('This downloader targets only the documented 2024 NOAA export.')
    url = f'https://noaaocm.blob.core.windows.net/ais/csv2/csv2024/ais-{day.isoformat()}.csv.zst'
    request = Request(url, headers={'Range': f'bytes=0-{max_bytes - 1}'})
    with urlopen(request, timeout=45) as response:
        if response.status != 206 or not response.headers.get('Content-Range', '').startswith('bytes 0-'):
            raise RuntimeError('Server did not honor the byte range; no full-archive download was attempted.')
        content = io.BytesIO(response.read(max_bytes))
    with zstandard.ZstdDecompressor().stream_reader(content) as stream, io.TextIOWrapper(stream, encoding='utf-8-sig', newline='') as text:
        rows = list(islice(csv.reader(text), count + 2))
    # The spare row avoids saving a partially decoded final line from a truncated frame.
    if len(rows) != count + 2 or len(rows[-1]) != len(rows[0]):
        raise ValueError('The compressed prefix is too short; use a larger range or a smaller row count.')
    with output.open('w', encoding='utf-8', newline='') as handle:
        csv.writer(handle).writerows(rows[:-1])
    return count


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('date', type=date.fromisoformat)
    parser.add_argument('output', type=Path)
    parser.add_argument('--rows', type=int, default=10_000)
    parser.add_argument('--bytes', type=int, default=1_048_576)
    opts = parser.parse_args()
    if not (1 <= opts.rows <= 100_000 and 1024 <= opts.bytes <= 16_777_216):
        parser.error('Choose 1–100,000 rows and a byte range between 1 KiB and 16 MiB.')
    print(f'Wrote {extract(opts.date, opts.output, opts.rows, opts.bytes):,} rows to {opts.output}.')
