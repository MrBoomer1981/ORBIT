"""Reproduce ORBIT's local deep-sky photographs and ICRS registration.

Run with Python 3 (standard library only). Cache entries are unmodified JPEGs.
A changed upstream image requires visual, rights and astrometric review.
"""

import hashlib
import json
from math import atan, atan2, cos, degrees, hypot, radians, sin
from pathlib import Path
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "public/deep/fields"
SNAPSHOT = "2026-12-20T07:30:42Z"
# Object, public archive resource, display name, vertical camera FOV (deg), SHA-256.
FIELDS = [
    ("m1", "heic0515a", "Hubble", 0.126, "9b9162b9a679c04fe9224dd3338691fa1eb56599e111ebd750f6eafe9d028bdc"),
    ("m3", "potw1914a", "Hubble", 0.042, "7fddc0d35b181d133580fb3d2f8b351c3770d2c7ffa1a74c7a1cce5bf4e54e5b"),
    ("m8", "eso1403a", "ESO", 0.649, "b5ff07e411fb2cc705f2477eaa411cb2f430cc09f5c86a0f44bdef540a933580"),
    ("m13", "opo0840a", "Hubble", 0.056, "6b1efff4ef6ece877edce6c3decaeceafa33744c78458310b49f74667e16598c"),
    ("m16", "eso0926a", "ESO", 0.462, "54910346ee8758b32c9e94521ff3163f2c460090199b12418adc793f0bea3920"),
    ("m20", "eso0930b", "ESO", 0.384, "1fe8719066b3c19b7f88411956f998bd6ea58730fa792d26f6301cce4b3f17ba"),
    ("m27", "eso9846a", "ESO", 0.136, "e8b7969ab150cc3b04deee70b59f5f624b26fb22724fafc393c70604f7853c2d"),
    ("m31", "heic1112f-pub", "DSS2", 3.1, "b2f56235d2b2df514eba9d7840898e60e8006cdc4cd82412de30367456e811bb"),
    ("m33", "heic1901f", "DSS2", 1.45, "a1f0de0a5ea436846026b99f90c4538a488c6e73194733676382e1a9966fd40c"),
    ("m42", "heic0601a", "Hubble", 0.46, "545d43079d936bbce3ad3dac33145992b504327e74db8f30dd92b8da538d6aec"),
    ("m51", "heic0506a", "Hubble", 0.18, "626f7d6ba30d186a87b834c089b449e3b77c8defce4fe85ab7edf2078e3633e2"),
    ("m57", "heic1310b", "Hubble/LBT", 0.055, "e554e3c3733c775f4993992fa14f05fcca156288468025a5eb6038c54d50d275"),
    ("m81", "heic0710a", "Hubble", 0.337, "51d4bc130bfa616f962004702061f66c695f42c5133e7762ae8d7d3a5e245190"),
    ("m82", "heic0604a", "Hubble", 0.155, "c7b68b2083e73acdbbeb040b1f44abaeccada4e1a0adaaaceda669a50fd0f06e"),
    ("m87", "heic0815j", "Hubble/NRAO/CXC", 0.158, "22521a41c03431c033b12e65b9c1b02c764e65033f2156c4c0b4581969a90218"),
    ("m101", "heic0602a", "Hubble", 0.211, "a9eb72f086a910bdea0848651034b947f2ab832a31a6b437bd66c6cc7ce4d60e"),
    ("m104", "heic2506a", "Hubble", 0.126, "53d9f561f04400ebf232cd0cfa11f56081d4b25e9dba665935221dfb11d67e83"),
    ("ngc3372", "eso1828a", "VISTA", 1.03, "073cb9bc2bdd58b213fed77a2c202b694b966a24314c823eb7374aec23b87f81"),
    ("ngc5139", "eso1119b", "ESO", 0.779, "fde5cacdc6ee88f4dfd62dd77f3ae698cb298a1d9d41cd016f8c407a1cfaeed1"),
    ("ngc7293", "heic0307a", "Hubble", 0.469, "35048613781cf879df32e854b026dce62634353f5de05d09ba5bc3a1f36973f9"),
    ("coma", "coma", "DESI", 1.29, "34381331521d8ac4208098d77ca598db814916662fe5205e8b93eaf823dac807"),
]
COMA_URL = (
    "https://www.legacysurvey.org/viewer/jpeg-cutout?ra=194.95&dec=27.98"
    "&size=2048&layer=ls-dr10&pixscale=4.0435117496313895"
)


def links(resource):
    if resource == "coma":
        return "https://www.legacysurvey.org/viewer?ra=194.95&dec=27.98&layer=ls-dr10&zoom=9", COMA_URL
    code, _, variant = resource.partition("-")
    kind = "publicationjpg" if variant == "pub" else "screen"
    if code.startswith("eso"):
        return (f"https://www.eso.org/public/images/{code}/",
                f"https://cdn.eso.org/images/{kind}/{code}.jpg")
    return (f"https://esahubble.org/images/{code}/",
            f"https://cdn.esahubble.org/archives/images/{kind}/{code}.jpg")


def source(resource, url, expected):
    path = ROOT / ".qa" / f"deep-fields-{resource}.jpg"
    if path.exists():
        data = path.read_bytes()
    else:
        request = Request(url, headers={"User-Agent": "ORBIT/0.4 (deep sky image import)"})
        with urlopen(request, timeout=100) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"{resource} differs from the verified JPEG. Review before updating.")
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(data)
    return data


def registration(resource, data):
    if resource == "coma":
        # North-up TAN cutout. The plate scale maps the edge to tan(1.15°).
        return dict(ra=194.95, dec=27.98, width=2.3, height=2.3, northRight=0,
                    credit="Legacy Surveys / D. Lang (Perimeter Institute)")

    # The publishers embed Astronomy Visualization Metadata in the original JPEG.
    start = data.index(b"<x:xmpmeta")
    end = data.index(b"</x:xmpmeta>", start) + len(b"</x:xmpmeta>")
    root = ET.fromstring(data[start:end])
    attributes = {key.split("}")[-1]: val for el in root.iter() for key, val in el.attrib.items()}
    terms = "".join(root.find(".//{*}UsageTerms").itertext()).strip()
    if (attributes["ResourceID"] != resource.split("-")[0]
            or attributes["Spatial.CoordinateFrame"] != "ICRS"
            or attributes["Spatial.CoordsystemProjection"] != "TAN"
            or terms != "Creative Commons Attribution 4.0 International License"):
        raise ValueError(f"Unverified archive metadata for {resource}")

    def pair(name):
        return [float(el.text) for el in root.findall(".//{*}Spatial." + name + "//{*}li")]

    # AVM uses FITS pixel coordinates, starting at (1, 1) in the lower left.
    # ReferenceDimension describes the full-resolution grid even in smaller JPEGs.
    w, h = pair("ReferenceDimension")
    xp, yp = pair("ReferencePixel")
    sx, sy = pair("Scale")
    if not sx < 0 < sy:
        raise ValueError(f"Unsupported image parity for {resource}")
    ra0, dec0 = map(radians, pair("ReferenceValue"))
    roll = -radians(float(attributes["Spatial.Rotation"]))
    x = radians(-sx * ((w + 1) / 2 - xp))
    y = radians(sy * ((h + 1) / 2 - yp))

    # Inverse gnomonic projection of the frame center. A non-central reference
    # pixel also changes the position angle of local north (e.g. M101).
    east = -x * cos(roll) + y * sin(roll)
    north = x * sin(roll) + y * cos(roll)
    radial = cos(dec0) - north * sin(dec0)
    z = sin(dec0) + north * cos(dec0)
    ra = ra0 + atan2(east, radial)
    dec = atan2(z, hypot(east, radial))
    slope = z / (1 + x*x + y*y)
    north_right = atan2(cos(dec0) * sin(roll) - x * slope,
                        cos(dec0) * cos(roll) - y * slope)
    credit = attributes["Credit"].replace("(STScI)Science Credit", "(STScI) Science Credit")
    return dict(
        ra=round(degrees(ra) % 360, 9), dec=round(degrees(dec), 9),
        width=round(degrees(2 * atan(radians(-sx * w) / 2)), 9),
        height=round(degrees(2 * atan(radians(sy * h) / 2)), 9),
        northRight=round(degrees(north_right), 8), credit=credit,
    )


def main():
    fields = []
    images = {}
    for key, resource, survey, fov, digest in FIELDS:
        url, image_url = links(resource)
        data = source(resource, image_url, digest)
        file = f"{key}.jpg"
        fields.append(dict(
            id=f"dso-{key}", file=file, survey=survey, defaultFov=fov,
            **registration(resource, data), url=url, imageUrl=image_url, sha256=digest,
        ))
        images[file] = data
    if len(images) != len(fields):
        raise ValueError("Duplicate field ID")
    manifest = json.dumps(dict(updatedAt=SNAPSHOT, fields=fields), indent=2, ensure_ascii=False)
    DEST.mkdir(parents=True, exist_ok=True)
    for name, data in images.items():
        (DEST / name).write_bytes(data)
    (DEST / "manifest.json").write_text(manifest + "\n", encoding="utf-8")
    print(f"Wrote {len(images)} unmodified JPEGs and {len(fields)} registrations.")


if __name__ == "__main__":
    main()
