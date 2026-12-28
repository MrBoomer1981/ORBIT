"""Rebuild ORBIT's OpenNGC snapshot using only the Python standard library."""

import csv
import hashlib
import io
import json
import re
import tempfile
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen


ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "public/deep/catalog/openngc.json"
REVISION = "d839b002484f4de9b3c3ead060df2bf12bc1e072"
URL = f"https://raw.githubusercontent.com/mattiaverga/OpenNGC/{REVISION}/database_files/"
CHECKSUMS = {
    "NGC.csv": "e78523ee0cf278d6e6baa74ea967b2e128f5a4567912d7be56620f860b93f63c",
    "addendum.csv": "c93f983dda6780b76b7b2e9271a856a892627710148a982ee98101a54c642fdd",
}


def source(filename, checksum):
    cache = ROOT / ".qa" / ("deep-catalog-" + filename)
    if cache.exists():
        data = cache.read_bytes()
    else:
        with urlopen(URL + filename, timeout=60) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f"Unexpected OpenNGC revision or incomplete file: {filename}")
    if not cache.exists():
        cache.parent.mkdir(exist_ok=True)
        cache.write_bytes(data)
    return csv.DictReader(io.StringIO(data.decode("utf-8")), delimiter=";")


def designation(value):
    """Remove padding on the main number and preserve component suffixes."""
    prefix, number, suffix = re.fullmatch(r"([A-Za-z]+)(\d+)(.*)", value).groups()
    return f"{prefix} {int(number)}{suffix}"


def degrees(value):
    # Parse the sign separately to preserve declinations in (−1°, 0°).
    # IC 3322A has +07:12:60.0 in the pinned release.
    whole, minutes, seconds = map(float, value.lstrip("+-").split(":"))
    angle = whole + minutes / 60 + seconds / 3600
    return -angle if value.startswith("-") else angle


def references(row):
    for key in ("NGC", "IC"):
        for number in row[key].split(","):
            if number:
                yield key + number


def catalog():
    rows = [row for file, digest in CHECKSUMS.items() for row in source(file, digest)]
    # Retain M40 (a double star) and M73 (Other) for Messier coverage.
    kept = {
        row["Name"]: row for row in rows
        if row["Type"] not in {"*", "**", "Nova", "NonEx", "Dup", "Other"}
        or row["M"] in {"040", "073"}
    }
    duplicates = defaultdict(list)
    for row in rows:
        if row["Type"] != "Dup":
            continue
        for parent in references(row):
            if parent in kept:
                duplicates[parent].append(row["Name"])
    # The OpenNGC addendum identifies disputed M102 with M101.
    duplicates["NGC5457"].append("M102")

    for name, row in kept.items():
        main = designation("M" + row["M"] if row["M"] else name)
        labels = [designation(name)]
        # Never turn another primary object or galaxy group into an alias.
        labels.extend(designation(key) for key in references(row) if key not in kept)
        labels.extend(designation(key) for key in duplicates[name])
        labels.extend(row["Common names"].split(","))
        for ref in row["Identifiers"].split(","):
            if re.fullmatch(r"(?:C|PGC|UGC|UGCA|MWSC|LBN) \d+(?: NED\d+)?", ref):
                labels.append(designation(ref.replace(" ", "", 1)))
        aliases = list(dict.fromkeys(label for label in labels if label and label != main))

        def number(field):
            return float(row[field]) if row[field] else None

        # NGC 6857 reports 32767, outside the domain of a position angle.
        angle = number("PosAng")
        if angle == 32767:
            angle = None
        band = "V" if row["V-Mag"] else "B" if row["B-Mag"] else None
        yield [
            main, aliases, row["Type"], round(15 * degrees(row["RA"]), 9),
            round(degrees(row["Dec"]), 9), number("MajAx"), number("MinAx"), angle,
            number(band + "-Mag") if band else None, band, row["Const"], number("Redshift"),
            number("RadVel"), row["Hubble"] or None,
        ]


def build():
    rows = list(catalog())
    if len(rows) != 12161 or len({row[0] for row in rows}) != len(rows):
        raise ValueError("Incomplete or duplicate OpenNGC rows")
    encoded = [json.dumps(row, ensure_ascii=False, allow_nan=False, separators=(",", ":")) for row in rows]
    DEST.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=DEST.parent, encoding="utf-8", delete=False) as out:
        out.write("[\n" + ",\n".join(encoded) + "\n]\n")
    staged = Path(out.name)
    staged.chmod(0o644)
    staged.replace(DEST)
    print(f"Wrote {len(rows)} OpenNGC objects to {DEST.name}.")


if __name__ == "__main__":
    build()
