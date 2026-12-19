#!/usr/bin/env python3
"""Fetch HKO's gridded two-hour rainfall nowcast and keep three Zhuhai districts."""

import csv
import io
import json
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path


SOURCE_URL = (
    "https://data.weather.gov.hk/weatherAPI/hko_data/F3/"
    "Gridded_rainfall_nowcast.csv"
)
SOURCE_NAME = "香港天文台区域降雨临近预报"
OUTPUT = Path(__file__).resolve().parent.parent / "data" / "rain-nowcast.json"
HKT = timezone(timedelta(hours=8))

DISTRICTS = {
    "香洲区": (22.2707, 113.5767),
    "斗门区": (22.2098, 113.2966),
    "金湾区": (22.1464, 113.3635),
}


class IncompleteNowcast(RuntimeError):
    pass


def fetch_range(start: int, end: int) -> tuple[bytes, int | None, int]:
    request = urllib.request.Request(
        SOURCE_URL,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; ZhuhaiWeatherCampus/1.0)",
            "Range": f"bytes={start}-{end}",
        },
    )
    with urllib.request.urlopen(request, timeout=40) as response:
        body = response.read()
        if response.status == 200:
            return body, None, 200
        if response.status != 206:
            raise RuntimeError(f"Unexpected HTTP status {response.status}")
        content_range = response.headers.get("Content-Range", "")
        total = int(content_range.rsplit("/", 1)[-1]) if "/" in content_range else None
        return body, total, 206


def fetch_csv() -> bytes:
    """Use byte ranges because the HKO host can stall on long single reads."""
    start = 0
    total = None
    chunks = []
    while total is None or start < total:
        end = start + 200_000 - 1
        last_error = None
        for attempt in range(4):
            try:
                chunk, reported_total, status = fetch_range(start, end)
                if status == 200:
                    return chunk
                total = reported_total or total
                chunks.append(chunk)
                start += len(chunk)
                last_error = None
                break
            except (OSError, urllib.error.URLError, TimeoutError, RuntimeError) as error:
                last_error = error
                time.sleep(3 + attempt * 3)
        if last_error is not None:
            raise last_error
        if not chunks or not chunks[-1]:
            raise RuntimeError("HKO returned an empty chunk")
    return b"".join(chunks)


def parse_hkt(value: str) -> datetime:
    return datetime.strptime(value, "%Y%m%d%H%M").replace(tzinfo=HKT)


def build_nowcast(raw: bytes) -> dict:
    reader = csv.reader(io.StringIO(raw.decode("utf-8-sig")))
    header = next(reader, None)
    if not header or len(header) < 5:
        raise IncompleteNowcast("HKO CSV header is incomplete")

    rows = [row for row in reader if len(row) >= 5]
    if not rows:
        raise IncompleteNowcast("HKO CSV has no data rows")

    latest_update = max(row[0] for row in rows)
    latest_rows = [row for row in rows if row[0] == latest_update]
    endings = sorted({row[1] for row in latest_rows})
    grid = {(row[2], row[3]) for row in latest_rows}
    if len(endings) != 4 or len(grid) < 10_000:
        raise IncompleteNowcast(
            f"HKO nowcast is still being updated ({len(endings)} periods, {len(grid)} grid points)"
        )

    counts = {ending: 0 for ending in endings}
    for row in latest_rows:
        counts[row[1]] += 1
    if len(set(counts.values())) != 1:
        raise IncompleteNowcast(f"HKO periods have different grid completeness: {counts}")

    lats = sorted({float(row[2]) for row in latest_rows})
    lons = sorted({float(row[3]) for row in latest_rows})
    values_by_grid = {ending: {} for ending in endings}
    for row in latest_rows:
        values_by_grid[row[1]][(float(row[2]), float(row[3]))] = float(row[4])

    districts = {}
    for name, (lat, lon) in DISTRICTS.items():
        nearest_lat = min(lats, key=lambda value: abs(value - lat))
        nearest_lon = min(lons, key=lambda value: abs(value - lon))
        values = [
            values_by_grid[ending].get((nearest_lat, nearest_lon), 0.0)
            for ending in endings
        ]
        districts[name] = {
            "gridLat": nearest_lat,
            "gridLon": nearest_lon,
            "values": values,
            "twoHour": round(sum(values), 2),
        }

    updated_at = parse_hkt(latest_update)
    return {
        "source": SOURCE_NAME,
        "sourceUrl": SOURCE_URL,
        "updatedAt": updated_at.isoformat(),
        "periodMinutes": 30,
        "units": "mm per 30 minutes",
        "periods": [
            {
                "endingAt": parse_hkt(ending).isoformat(),
                "endingLocal": parse_hkt(ending).strftime("%H:%M"),
            }
            for ending in endings
        ],
        "districts": districts,
    }


def main() -> None:
    error = None
    for attempt in range(4):
        try:
            raw = fetch_csv()
            payload = build_nowcast(raw)
            OUTPUT.parent.mkdir(parents=True, exist_ok=True)
            OUTPUT.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
            print(
                f"Updated {OUTPUT} from {payload['updatedAt']} "
                f"({len(payload['periods'])} periods)"
            )
            return
        except IncompleteNowcast as exc:
            error = exc
            print(f"Attempt {attempt + 1}: {exc}")
            time.sleep(12)
    raise SystemExit(f"Could not obtain a complete HKO nowcast: {error}")


if __name__ == "__main__":
    main()
