"""Reproduce ORBIT's 2MRS snapshot from Huchra et al. (2012), VizieR table 3."""

import hashlib
from pathlib import Path
import tempfile
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".qa/deep-redshift-table3.tsv"
DEST = ROOT / "public/deep/redshift/2mrs.tsv"
COLUMNS = ["ID", "RAJ2000", "DEJ2000", "cz", "e_cz", "n_cz", "r_cz", "Kcmag", "e_Kcmag"]
URL = (
    "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?"
    "-source=J/ApJS/199/26/table3&-out=" + ",".join(COLUMNS) + "&-out.max=50000"
)
# Pin the normalized table, independent of response time and input ordering.
EXPECTED = "559cd24276b29544de7ea8c421244e2eca1f37a6c125e3ed7dc509b2150c2861"


def normalize(raw):
    rows = [
        [cell.strip() for cell in line.split("\t")]
        for line in raw.splitlines()
        if line.strip() and not line.startswith("#")
    ]
    if len(rows) != 44599 + 3 or rows[0] != COLUMNS:
        raise ValueError("Unexpected VizieR table schema or row count")
    if rows[1] != ["", "deg", "deg", "km/s", "km/s", "", "", "mag", "mag"]:
        raise ValueError("Unexpected 2MRS column units")
    data = rows[3:]
    if any(len(row) != len(COLUMNS) for row in data) or len({r[0] for r in data}) != len(data):
        raise ValueError("Malformed row or duplicate 2MASS ID")
    # Positive cz gives a positive radial coordinate. A measured blueshift
    # remains a real observation but is outside this mapping convention.
    galaxies = [row for row in data if row[3] and int(row[3]) > 0]
    galaxies.sort(key=lambda row: (int(row[3]), row[0]))
    result = "".join("\t".join(row) + "\n" for row in [COLUMNS, *galaxies]).encode("ascii")
    if hashlib.sha256(result).hexdigest() != EXPECTED:
        raise ValueError("2MRS differs from the verified release. Review the upstream changes.")
    return result


def replace(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        stream.write(data)
    staged = Path(stream.name)
    staged.chmod(0o644)
    staged.replace(path)


def main():
    if CACHE.is_file():
        raw = CACHE.read_bytes()
    else:
        request = Request(URL, headers={"User-Agent": "ORBIT/0.4 (2MRS catalog import)"})
        with urlopen(request, timeout=90) as response:
            raw = response.read()
    table = normalize(raw.decode("utf-8"))
    if not CACHE.is_file():
        replace(CACHE, raw)
    replace(DEST, table)
    print(f"Wrote {len(table.splitlines()) - 1:,} galaxies to {DEST}")


if __name__ == "__main__":
    main()
