"""Stage exact KiCad STEP references and their 9.0.8 footprint transforms."""

import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import hashlib
import importlib.util
import io
import json
import math
from pathlib import Path, PurePosixPath
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen
from zipfile import ZipFile


REPO = Path(__file__).resolve().parents[2]
REVISION = "2a697f255a3654e5175e2e9b5d2abdb4ca874015"
PROJECT = "https://gitlab.com/kicad/libraries/kicad-packages3D"
TREE = "https://gitlab.com/api/v4/projects/kicad%2Flibraries%2Fkicad-packages3D/repository/tree?"
EXPECTED = 1024
SUPPLEMENT = {
    # Only exact paths absent from the primary release. Preserve the iteration
    # order so the newest model wins if more than one revision supplies a path.
    "8975715167d1a76f9b44be155ac02326f704cdbb": 4,  # KiCad 10.0.8
    "fdd65b7b79d120b3c36b83c125297af7b4522f4f": 2,  # KiCad 8.0.9
}
SUPPLEMENT_EXCLUSIONS = {
    # The archived SO model has no exposed metal on the central land (pad 17).
    "cff3d1361063c425c78fbc6efd6f3c00c1e4591c",
}

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("footprints", Path(__file__).with_name("import-package-references.py"))
footprints = importlib.util.module_from_spec(spec)
spec.loader.exec_module(footprints)


def request(url, missing_ok=False):
    for attempt in range(5):
        try:
            with urlopen(Request(url, headers={"User-Agent": "package-solids-import/1.0"}), timeout=45) as response:
                return response.read()
        except HTTPError as error:
            if error.code == 404 and missing_ok:
                return None
            if attempt == 4 or (error.code != 429 and error.code < 500):
                raise
            retry = error.headers.get("Retry-After")
            time.sleep(min(60, int(retry)) if retry and retry.isdigit() else 2**attempt)
        except (TimeoutError, URLError):
            if attempt == 4:
                raise
            time.sleep(2**attempt)


def model_placement(model, outline):
    options = footprints.fields(model)

    def xyz(key, default):
        if key not in options:
            return default
        axes = footprints.fields([key, *options[key]]).get("xyz", ())
        values = [float(value) for value in axes]
        if len(values) != 3 or not all(math.isfinite(value) for value in values):
            raise ValueError(f"Invalid {key} in {model[1]}")
        return values

    xs, zs = zip(*outline)
    return {
        "fabCenter": [(min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2],
        "offset": xyz("offset", [0, 0, 0]),
        "scale": xyz("scale", [1, 1, 1]),
        "rotate": xyz("rotate", [0, 0, 0]),
    }


def catalogue_candidates(clone):
    dataset = json.loads((REPO / "circuit-build-manual/library/package-references.json").read_text(encoding="utf-8"))
    revision = dataset["revision"]
    if revision != footprints.REVISION:
        raise ValueError("Package references require a different footprint revision")
    archive = subprocess.check_output(["git", "-C", str(clone), "archive", "--format=zip", revision])
    with ZipFile(io.BytesIO(archive)) as files:
        for entry in dataset["entries"]:
            path = f'{entry["library"]}/{entry["name"]}.kicad_mod'
            root = footprints.parse(files.read(path).decode("utf-8"))
            declarations = [item for item in root if isinstance(item, list) and item and item[0] == "model"]
            if not declarations:
                continue
            if len(declarations) != 1 or not declarations[0][1].startswith("${KICAD9_3DMODEL_DIR}/"):
                raise ValueError(f"Unexpected model path for {entry['id']}")
            model = declarations[0]
            relative = model[1].split("/", 1)[1]
            if relative.startswith("/"):
                continue  # This batch uses only exact, relative upstream references.
            source = PurePosixPath(relative)
            if len(source.parts) != 2 or source.suffix != ".step" or ".." in source.parts:
                raise ValueError(f"Unexpected STEP path for {entry['id']}")
            outline = footprints.fabrication_body(root)
            placement = model_placement(model, outline)
            if 0 in placement["scale"]:
                raise ValueError(f"Singular model placement for {entry['id']}")
            yield {
                "id": entry["id"], "sourcePath": source.as_posix(),
                "placement": placement, "mounting": sorted({pad["mount"] for pad in entry["pads"]}),
            }


def tree_entries(item):
    revision, folder, names = item
    missing = set(names)
    page = 1
    blobs = {}
    while missing:
        query = urlencode({"ref": revision, "path": folder, "per_page": 100, "page": page})
        data = request(TREE + query, missing_ok=True)
        if data is None:
            if page != 1:
                raise ValueError(f"Missing tree page {page} for {folder}")
            break
        rows = json.loads(data)
        if not isinstance(rows, list):
            raise ValueError(f"Unexpected tree response for {folder}")
        for row in rows:
            if row["path"] in names and row["type"] == "blob":
                blobs[row["path"]] = row["id"]
                missing.discard(row["path"])
        if len(rows) < 100:
            break
        page += 1
    return blobs


def git_blob(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode("ascii") + data).hexdigest()


def download(item):
    revision, source, blob, cache = item
    target = cache / f"{blob}.step"
    if target.is_file() and git_blob(target.read_bytes()) == blob:
        return
    data = request(f"{PROJECT}/-/raw/{revision}/{quote(source, safe='/')}")
    if not data.startswith(b"ISO-10303-21") or git_blob(data) != blob:
        raise ValueError(f"STEP response does not match the pinned catalogued blob for {source}")
    temporary = target.with_suffix(".pending")
    temporary.write_bytes(data)
    temporary.replace(target)


def find_models(candidates, revision, expected):
    folders = defaultdict(set)
    for record in candidates:
        source = record["sourcePath"]
        folders[source.rsplit("/", 1)[0]].add(source)
    with ThreadPoolExecutor(max_workers=10) as pool:
        queries = ((revision, folder, paths) for folder, paths in folders.items())
        blobs = {path: blob for group in pool.map(tree_entries, queries) for path, blob in group.items()}
    matches = [dict(record, sourceBlob=blobs[record["sourcePath"]]) for record in candidates if record["sourcePath"] in blobs]
    if len(matches) != expected:
        raise ValueError(f"Expected {expected} exact STEP references at {revision}, resolved {len(matches)}")
    return matches


def manifest_source(revision):
    return {"sourceBase": f"{PROJECT}/-/blob/{revision}/", "license": "CC-BY-SA-4.0"}


def supplement_manifest(candidates):
    primary = json.loads((REPO / "circuit-build-manual/library/package-solids.json").read_text(encoding="utf-8"))
    ids = set(primary["models"])
    models = []
    for revision, expected in SUPPLEMENT.items():
        for model in find_models([record for record in candidates if record["id"] not in ids], revision, expected):
            if model["sourceBlob"] in SUPPLEMENT_EXCLUSIONS:
                continue
            ids.add(model["id"])
            models.append(dict(model, sourceRevision=revision))
    return {
        "sources": {revision: manifest_source(revision) for revision in SUPPLEMENT},
        "models": sorted(models, key=lambda model: model["id"]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("upstream", type=Path, help="Git clone containing the pinned KiCad 9.0.8 footprints commit")
    parser.add_argument("--stage", type=Path)
    parser.add_argument("--supplement", action="store_true", help="Stage additional exact STEP models from other pinned releases")
    args = parser.parse_args()
    directory = args.stage or REPO / f".work/package-solids{'-extra' if args.supplement else ''}"
    cache = directory.resolve() / "step"
    cache.mkdir(parents=True, exist_ok=True)
    candidates = list(catalogue_candidates(args.upstream.resolve()))
    manifest = supplement_manifest(candidates) if args.supplement else {
        "sourceRevision": REVISION,
        **manifest_source(REVISION),
        "models": find_models(candidates, REVISION, EXPECTED),
    }
    models = manifest["models"]
    blobs = {model["sourceBlob"]: (model.get("sourceRevision", REVISION), model["sourcePath"]) for model in models}
    print(f"Resolved {len(models)} entries. Downloading {len(blobs)} pinned STEP files.", flush=True)
    with ThreadPoolExecutor(max_workers=12) as pool:
        for index, _ in enumerate(pool.map(download, ((revision, path, blob, cache) for blob, (revision, path) in blobs.items())), 1):
            if index % 50 == 0 or index == len(blobs):
                print(f"Verified {index}/{len(blobs)} STEP files", flush=True)
    output = directory / "input.json"
    output.write_text(json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Staged {len(models)} model placements in {output}")


if __name__ == "__main__":
    main()
