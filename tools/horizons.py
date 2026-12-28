"""Refresh the small-body and mission snapshots using the JPL Horizons API.

Default: reuse already downloaded tables. See docs/visitors.md before refreshing.
Python 3.11+ on macOS/Linux. One API connection at a time across ORBIT tasks.
"""

import csv
import datetime as dt
import fcntl
import json
import math
import os
from pathlib import Path
import re
import time
from urllib.parse import urlencode, quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".qa"
DEST = ROOT / "src/astro/fixtures"
BEGIN = dt.date(2024, 1, 1)
END = dt.date(2034, 1, 4)
API = "https://ssd.jpl.nasa.gov/api/horizons.api"
# Alias, query, target name check, sampling interval for distribution, coverage.
TARGETS = {
    "ceres": ("1;", "Ceres", 8, END),
    "vesta": ("4;", "Vesta", 8, END),
    "eros": ("433;", "Eros", 4, END),
    "halley": ("DES=1P; NOFRAG; CAP;", "1P/Halley", 8, END),
    "churyumov": ("DES=67P; NOFRAG; CAP;", "67P/Churyumov", 4, END),
    "voyager1": ("-31", "Voyager 1", 8, END),
    "newhorizons": ("-98", "New Horizons", 8, END),
}


def acquire(key, cmd, days, end):
    params = dict(
        COMMAND=cmd,
        CENTER="500@10",
        EPHEM_TYPE="VECTORS",
        OBJ_DATA="YES",
        MAKE_EPHEM="YES",
        START_TIME=BEGIN.isoformat(),
        STOP_TIME=end.isoformat(),
        STEP_SIZE=f"{days // 2} d",
        TIME_TYPE="UT",
        OUT_UNITS="KM-S",
        REF_PLANE="FRAME",
        REF_SYSTEM="ICRF",
        VEC_CORR="NONE",
        VEC_TABLE="2",
        CSV_FORMAT="YES",
    )
    url = (
        API + "?format=json&" + urlencode({k: f"'{v}'" for k, v in params.items()}, quote_via=quote)
    )
    cache = CACHE / f"visitors-{key}-{BEGIN}-{end}-{days}.json"
    if cache.exists():
        return json.loads(cache.read_text())
    contact = os.getenv("ORBIT_CONTACT")
    if not contact:
        raise ValueError(
            "Set ORBIT_CONTACT to the client's public maintainer contact for JPL fair use"
        )
    headers = {"User-Agent": f"ORBIT/0.2 (Horizons offline import; {contact})"}
    with open(CACHE / "horizons.lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        print(f"Fetching {key}", flush=True)
        with urlopen(Request(url, headers=headers), timeout=70) as stream:
            response = json.load(stream)
        if response["signature"]["version"] not in {"1.2", "1.3"}:
            raise ValueError(response["signature"])
        if response.get("error") or "$$SOE" not in response["result"]:
            raise ValueError(response.get("error") or response["result"][:1200])
        entry = {
            "url": url,
            "downloaded": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
            "version": response["signature"]["version"],
            "text": response["result"],
        }
        cache.write_text(json.dumps(entry))
        time.sleep(0.5)
        return entry


def table(key):
    cmd, expected, days, end = TARGETS[key]
    entry = acquire(key, cmd, days, end)
    header, rest = entry["text"].split("$$SOE")
    target = re.search(r"Target body name:\s*(.+)", header)[1].strip()
    print(target)
    if expected.lower() not in target.lower():
        raise ValueError(target)
    if not re.search(r"Center body name:\s*Sun \(10\)", header):
        raise ValueError(header[-1600:])
    if "ICRF" not in header or "KM-S" not in header or "JDUT" not in header:
        raise ValueError(header[-1600:])
    sequence = []
    jd0 = 2440587.5 + (BEGIN - dt.date(1970, 1, 1)).days
    for i, row in enumerate(csv.reader(rest.split("$$EOE")[0].strip().splitlines())):
        jd = float(row[0])
        state = list(map(float, row[2:8]))
        if jd != jd0 + i * days / 2 or len(state) != 6 or not all(map(math.isfinite, state)):
            raise ValueError(row)
        sequence.append(state)
    if (len(sequence) - 1) * days / 2 != (end - BEGIN).days or len(sequence) % 2 == 0:
        raise ValueError(f"{key} coverage is incomplete")
    return entry, target, sequence


def refresh():
    """
    Even rows are the runtime knots. Odd rows remain independent checks.
    Skip the New Horizons trajectory seam from the 2024-06-05 change of solution.
    """
    runtime, references = {}, {}
    for key, (cmd, _, days, end) in TARGETS.items():
        entry, target, series = table(key)
        skip = 160 if key == "newhorizons" else 0
        series = series[2 * skip // days :]
        assert len(series) % 2 == 1
        start = BEGIN + dt.timedelta(days=skip)
        runtime[key] = dict(
            command=cmd,
            solution=re.search(r"{source: (.+?)}", target)[1],
            updatedAt=entry["downloaded"].replace("+00:00", "Z"),
            version=entry["version"],
            start=start.isoformat() + "T00:00:00Z",
            end=end.isoformat() + "T00:00:00Z",
            stepDays=days,
            # Quantize only the distributed knots, to 1 m and 1 μm/s.
            knots=[[round(v, 3 if i < 3 else 9) for i, v in enumerate(row)] for row in series[::2]],
        )
        references[key] = series[1::2]
    DEST.mkdir(parents=True, exist_ok=True)
    for name, obj in [("visitors", runtime), ("visitors-reference", references)]:
        path = DEST / f"{name}.json"
        data = json.dumps(obj, separators=(",", ":"), allow_nan=False)
        path.write_text(data.replace("],[", "],\n[") + "\n")


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    refresh()
