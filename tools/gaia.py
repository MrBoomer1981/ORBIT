"""Build the offline ORBIT Gaia DR3 snapshot with Python 3.11+.

Reuse complete TAP responses from .qa/gaia-*.csv between runs.
"""

import csv
import datetime as dt
import itertools
import json
import math
from pathlib import Path
import struct
import tempfile
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".qa"
STARS = ROOT / "public/stars"
DEST = STARS / "gaia"
ENDPOINT = "https://gea.esac.esa.int/tap-server/tap/sync"
SELECT = (
    "g.source_id,g.ra,g.dec,g.phot_g_mean_mag,g.bp_rp,g.parallax,g.parallax_error,"
    "g.pmra,g.pmdec,g.radial_velocity,g.teff_gspphot,a.lum_flame,g.ruwe"
)
COLUMNS = [column.split(".")[1] for column in SELECT.split(",")]
QUERY = (
    f"SELECT {SELECT} FROM gaiadr3.gaia_source AS g "
    "LEFT OUTER JOIN gaiadr3.astrophysical_parameters AS a "
    "ON g.source_id=a.source_id WHERE "
)
MAX_ROWS = 50_000
# Pin row counts because a truncated TAP CSV can end on a complete record.
# Each pair is an exclusive G limit and the count since the previous limit.
BANDS = [
    (7.8, 29306), (8.25, 31279), (8.55, 30031), (8.8, 32902), (9.0, 32579),
    (9.17, 33669), (9.31, 31728), (9.43, 31474), (9.54, 31943), (9.64, 31877),
    (9.73, 31750), (9.82, 34084), (9.90, 32842), (9.97, 31108), (10.0, 14205),
]
FIELDS = {
    "nearby": ("g.phot_g_mean_mag>=10 AND g.parallax>=50 AND g.parallax_over_error>=10", 1897),
    "pleiades": (
        "g.phot_g_mean_mag>=10 AND g.phot_g_mean_mag<16 AND "
        "1=CONTAINS(POINT('ICRS',g.ra,g.dec),CIRCLE('ICRS',56.75,24.117,2))",
        10845,
    ),
}
RECORD = struct.Struct("<Qdd10f")
INDEX = struct.Struct("<QII")
RADIUS = 2 * math.sin(math.radians(3 / 3600) / 2)


def acquire(name, condition, expected):
    """Keep downloads sequential and retryable within anonymous TAP limits."""
    cache = CACHE / f"gaia-{name}.csv"
    if cache.exists():
        data = cache.read_text()
    else:
        params = dict(
            REQUEST="doQuery", LANG="ADQL", FORMAT="csv", MAXREC=MAX_ROWS, QUERY=QUERY + condition
        )
        request = Request(ENDPOINT + "?" + urlencode(params), headers={"User-Agent": "ORBIT/0.3"})
        print(f"Downloading {name}", flush=True)
        with urlopen(request, timeout=90) as response:
            data = response.read().decode("utf-8")
        time.sleep(1)
    lines = data.splitlines()
    if not lines or lines[0].split(",") != COLUMNS or not data.endswith("\n"):
        raise ValueError(f"Unexpected TAP response for {name}: {data[:512]}")
    if len(lines) - 1 != expected:
        raise ValueError(f"{name}: expected {expected} sources, received {len(lines) - 1}")
    if not cache.exists():
        with tempfile.NamedTemporaryFile(mode="w", dir=CACHE, delete=False) as stream:
            stream.write(data)
        Path(stream.name).replace(cache)
    return cache


def download():
    CACHE.mkdir(exist_ok=True)
    files = []
    lo = 7.0
    for hi, count in BANDS:
        files.append(acquire(f"{lo}-{hi}", f"g.phot_g_mean_mag>={lo} AND g.phot_g_mean_mag<{hi}", count))
        lo = hi
    files.extend(acquire(name, condition, count) for name, (condition, count) in FIELDS.items())
    return files


def direction(ra, dec):
    a, d = math.radians(ra), math.radians(dec)
    return math.cos(a) * math.cos(d), math.sin(a) * math.cos(d), math.sin(d)


def grid(point):
    return tuple(math.floor(value / RADIUS) for value in point)


def bright_stars():
    """Move HYG to J2016.0 and index directions for the 3 arcsec overlap test."""
    cells = {}
    for _, _, _, x, y, z, vx, vy, vz in json.loads((STARS / "hyg-v41.json").read_text()):
        position = (x + 16 * vx, y + 16 * vy, z + 16 * vz)
        length = math.hypot(*position)
        point = tuple(value / length for value in position)
        cells.setdefault(grid(point), []).append(point)
    return cells


def overlaps(point, cells):
    x, y, z = grid(point)
    for a, b, c in itertools.product((-1, 0, 1), repeat=3):
        for candidate in cells.get((x + a, y + b, z + c), ()):
            if math.dist(candidate, point) <= RADIUS:
                return True
    return False


def catalog(files):
    rows = {}
    cells = bright_stars()
    skipped = 0
    for file in files:
        with file.open(newline="") as stream:
            reader = csv.reader(stream)
            next(reader)  # Header checked in acquire().
            for record in reader:
                if len(record) != len(COLUMNS):
                    raise ValueError(record)
                source_id = int(record[0])
                fields = [float(v) if v else math.nan for v in record[1:]]
                ra, dec, g = fields[:3]
                if not (0 < source_id < 12 * 4**12 * 2**35 and 0 <= ra < 360 and -90 <= dec <= 90):
                    raise ValueError(record)
                if not 7 <= g <= 25 or any(value <= 0 for value in (fields[5], *fields[9:])):
                    raise ValueError(record)
                if any(v and not math.isfinite(f) for v, f in zip(record[1:], fields)):
                    raise ValueError(record)
                point = direction(ra, dec)
                if overlaps(point, cells):
                    skipped += 1
                    continue
                binary = RECORD.pack(source_id, *fields)
                if source_id in rows and rows[source_id][3] != binary:
                    raise ValueError(f"Conflicting DR3 rows for {source_id}")
                # Sort by the actual binary32 magnitude, breaking ties by source ID.
                rows[source_id] = (RECORD.unpack(binary)[3], source_id, point, binary)
    if not {5853498713190525696, 4472832130942575872}.issubset(rows):
        raise ValueError("Missing Proxima Centauri or Barnard's star")
    print(f"Skipped {skipped} HYG overlaps. Selected {len(rows)} distinct DR3 sources.")
    return list(rows.values())


def leaves(rows, key="", center=(0, 0, 0), half=1):
    if key and (len(rows) <= 1600 or len(key) == 9):
        yield key, sorted(rows)
        return
    children = [[] for _ in range(8)]
    x, y, z = center
    for row in rows:
        a, b, c = row[2]
        child = (a >= x) + 2 * (b >= y) + 4 * (c >= z)
        children[child].append(row)
    for index, child_rows in enumerate(children):
        if child_rows:
            origin = tuple(
                value + (half / 2 if index & (1 << axis) else -half / 2)
                for axis, value in enumerate(center)
            )
            yield from leaves(child_rows, key + str(index), origin, half / 2)


def build(files):
    rows = catalog(files)
    latest = dt.datetime.fromtimestamp(max(f.stat().st_mtime for f in files), dt.UTC)
    tiles, lookup = [], []
    DEST.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=DEST.parent) as temp:
        stage = Path(temp)
        for key, leaf in leaves(rows):
            with (stage / f"{key}.bin").open("wb") as stream:
                for index, (_, source_id, _, binary) in enumerate(leaf):
                    stream.write(binary)
                    lookup.append((source_id, len(tiles), index))
            tiles.append(dict(key=key, count=len(leaf), minG=leaf[0][0], maxG=leaf[-1][0]))
        with (stage / "lookup.bin").open("wb") as stream:
            for entry in sorted(lookup):
                stream.write(INDEX.pack(*entry))
        manifest = dict(
            version=1, release="Gaia DR3", epoch=2016.0, frame="ICRS",
            updatedAt=latest.isoformat(timespec="seconds").replace("+00:00", "Z"),
            count=len(lookup), tiles=tiles,
        )
        index_file = stage / "manifest.json"
        index_file.write_text(json.dumps(manifest, indent=2, allow_nan=False) + "\n")
        for file in stage.glob("*.bin"):
            file.replace(DEST / file.name)
        index_file.replace(DEST / index_file.name)
    print(f"Wrote {len(tiles)} tiles and {len(lookup)} index entries.")


if __name__ == "__main__":
    build(download())
