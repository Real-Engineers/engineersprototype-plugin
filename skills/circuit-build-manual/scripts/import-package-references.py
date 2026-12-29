"""Build the draft PCB package references from the pinned KiCad Footprints release."""

import argparse
from collections import Counter, defaultdict, deque
from io import BytesIO
import json
import math
from pathlib import Path, PurePosixPath
import re
import subprocess
from zipfile import ZipFile


# The tag is annotated. This is the commit to which the tag resolves.
REVISION = "2b941bf1d97862be429793b46fd52a5add09a2fc"
COUNT = 1000
FIRST_ID = 5001
# Published after the initial sample. Each entry pins an ID to one footprint: append, never renumber.
ADDITIONS = Path(__file__).resolve().parents[1] / "library/package-reference-additions.json"
TOKEN = re.compile(r'"(?:\\.|[^"\\])*"|[()]|[^\s()"]+')
VARIANT = re.compile(
    r"hand.?solder|thermalvias|(?:_|-)via(?:s|_)?(?:$|_)|"
    r"(?:_|-)pad[0-9]|(?:_|-)mask|heatsink.*via|"
    r"(?:_|-)(?:custom|density)(?:$|_)", re.IGNORECASE
)
SIMPLE_PAD_SHAPES = {"rect", "roundrect", "circle", "oval"}


def parse(source):
    """Read the KiCad S-expression while preserving quoted pin identifiers."""
    stack = [[]]
    for atom in TOKEN.findall(source):
        if atom == "(":
            node = []
            stack[-1].append(node)
            stack.append(node)
        elif atom == ")":
            stack.pop()
        elif atom.startswith('"'):
            stack[-1].append(atom[1:-1].replace(r'\"', '"').replace(r"\\", "\\"))
        else:
            stack[-1].append(atom)
    return stack[0][0]


def fields(node):
    return {child[0]: child[1:] for child in node if isinstance(child, list) and child}


def point(raw):
    return tuple(round(float(axis), 5) for axis in raw[:2])


def distance(first, second):
    return math.hypot(first[0] - second[0], first[1] - second[1])


def signed_area(points):
    return sum(
        x * next_y - next_x * y
        for (x, y), (next_x, next_y) in zip(points, points[1:] + points[:1])
    ) / 2


def arc(start, mid, end):
    """Approximate a Fab arc polyline while preserving source cardinal extrema."""
    ax, ay = start
    bx, by = mid
    cx, cy = end
    base = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
    if abs(base) < 1e-8:
        return [start, mid, end]
    a, b, c = ax * ax + ay * ay, bx * bx + by * by, cx * cx + cy * cy
    px = (a * (by - cy) + b * (cy - ay) + c * (ay - by)) / base
    py = (a * (cx - bx) + b * (ax - cx) + c * (bx - ax)) / base
    radius = distance(start, (px, py))
    origin = math.atan2(ay - py, ax - px)
    middle = (math.atan2(by - py, bx - px) - origin) % math.tau
    sweep = (math.atan2(cy - py, cx - px) - origin) % math.tau
    direction = 1
    if middle > sweep:
        direction = -1
        sweep = math.tau - sweep
    segments = max(2, math.ceil(sweep / (math.pi / 12)))
    offsets = {sweep * i / segments for i in range(1, segments)}
    for cardinal in range(4):
        delta = ((math.pi * cardinal / 2 - origin) * direction) % math.tau
        if 1e-7 < delta < sweep - 1e-7:
            offsets.add(delta)
    curve = [point((px + radius * math.cos(origin + direction * d),
                    py + radius * math.sin(origin + direction * d)))
             for d in sorted(offsets)]
    return [start, *curve, end]


def fabrication_body(root):
    """Select the largest closed F.Fab contour and omit inner feature markings."""
    edges = set()
    contours = []
    for primitive in root[2:]:
        if not isinstance(primitive, list) or primitive[0] not in {
            "fp_arc", "fp_circle", "fp_line", "fp_poly", "fp_rect"
        }:
            continue
        data = fields(primitive)
        if data.get("layer") != ["F.Fab"]:
            continue
        match primitive[0]:
            case "fp_line":
                curve = [point(data["start"]), point(data["end"])]
            case "fp_arc":
                curve = arc(point(data["start"]), point(data["mid"]), point(data["end"]))
            case "fp_circle":
                x, y = point(data["center"])
                radius = distance((x, y), point(data["end"]))
                contours.append([point((x + math.cos(a * math.tau / 24) * radius,
                                        y + math.sin(a * math.tau / 24) * radius))
                                 for a in range(24)])
                continue
            case "fp_poly":
                contours.append([point(item[1:]) for item in data["pts"] if item[0] == "xy"])
                continue
            case "fp_rect":
                x1, y1 = point(data["start"])
                x2, y2 = point(data["end"])
                contours.append([(x1, y1), (x2, y1), (x2, y2), (x1, y2)])
                continue
        for a, b in zip(curve, curve[1:]):
            if a != b:
                edges.add(tuple(sorted((a, b))))

    neighbors = defaultdict(set)
    for a, b in edges:
        neighbors[a].add(b)
        neighbors[b].add(a)
    # Trace only simple closed chains. A branched shape may contain a detail
    # mark connected to its body, so prune open branches before traversal.
    leaves = deque(p for p, adjacent in neighbors.items() if len(adjacent) == 1)
    while leaves:
        leaf = leaves.popleft()
        if not neighbors[leaf]:
            continue
        adjacent = neighbors[leaf].pop()
        neighbors[adjacent].remove(leaf)
        if len(neighbors[adjacent]) == 1:
            leaves.append(adjacent)
    remaining = {p for p, adjacent in neighbors.items() if len(adjacent) == 2}
    while remaining:
        start = min(remaining)
        chain = []
        previous, current = None, start
        while current in remaining:
            chain.append(current)
            remaining.remove(current)
            previous, current = current, min(neighbors[current] - {previous})
        if current == start and len(chain) > 2:
            contours.append(chain)

    options = []
    for contour in contours:
        if len(contour) > 3 and contour[0] == contour[-1]:
            contour = contour[:-1]
        if 3 <= len(contour) <= 100 and len(set(contour)) == len(contour):
            options.append(contour)
    return max(options, key=lambda contour: abs(signed_area(contour)), default=[])


def pads_for(root):
    pads = []
    for pad in root[2:]:
        if not isinstance(pad, list) or pad[0] != "pad":
            continue
        pin, kind, shape = pad[1:4]
        data = fields(pad)
        if not ({"F.Cu", "*.Cu"} & set(data.get("layers", []))):
            continue
        if shape not in SIMPLE_PAD_SHAPES or kind not in {"smd", "thru_hole", "np_thru_hole"}:
            return []
        drill = data.get("drill", [])
        if drill and len(drill) != 1:  # Slots and offset drills require a separate schema.
            return []
        x, z = point(data["at"])
        length, width = point(data["size"])
        diameter = float(drill[0]) if drill else None
        if min(length, width) <= 0 or (diameter is not None and not 0 < diameter <= min(length, width)):
            return []
        mount = {"smd": "smd", "thru_hole": "tht", "np_thru_hole": "npth"}[kind]
        rotation = round(float((data["at"] + [0])[2]) % 360, 4)
        pads.append({
            "pin": pin if mount != "npth" else "", "x": x, "z": z,
            "length": length, "width": width, "shape": shape, "mount": mount,
            **({"rotation": rotation} if rotation else {}),
            **({"drill": diameter} if diameter is not None else {}),
        })
    return pads


def family_for(library, name, mount):
    if library.startswith("Package_"):
        label = re.match(r"[A-Z]+(?:-[A-Z]+)?", name)
        prefix = label[0] if label else None
        if prefix and re.match(r"[A-Z]{2,8}(?:-[A-Z]{2,5})?$", prefix):
            return prefix
        return library.removeprefix("Package_").replace("_", " ")
    if library == "Connector_JST":
        series = re.match(r"JST_([A-Z0-9]+)", name)
        return "JST " + series[1] if series else "JST"
    if library.startswith("Connector_Pin"):
        words = "Pin sockets" if "Socket" in library else "Pin headers"
        return words + " · " + mount
    if library.startswith("Connector_"):
        return library.removeprefix("Connector_").replace("_", " ")
    if library.startswith("TerminalBlock"):
        return "Terminal blocks" + library.removeprefix("TerminalBlock").replace("_", " ")
    generic = {
        "Audio_Module": "Audio modules", "Battery": "Battery holders",
        "Buzzer_Beeper": "Buzzers", "Crystal": "Crystals", "Oscillator": "Oscillators",
        "Display": "Displays", "Display_7Segment": "7-segment displays",
        "OptoDevice": "Optoelectronics", "Socket": "IC sockets",
        "Button_Switch_SMD": "Surface-mount switches",
        "Button_Switch_THT": "Through-hole switches",
    }
    return generic.get(library, library.replace("_", " "))


def group_for(library):
    if library.startswith(("Connector_", "TerminalBlock")):
        return "connectors"
    if library.startswith(("Package_", "Diode_", "Transistor_Power")):
        return "semiconductors"
    if library.startswith(("Capacitor_", "Resistor_", "Inductor_", "Transformer_", "Ferrite_", "Varistor")):
        return "passives"
    if library.startswith(("Button_Switch_", "Relay_", "Rotary_Encoder", "Fuse", "Potentiometer_")):
        return "controls"
    if library.startswith(("Buzzer_", "LED_", "Display", "OptoDevice", "Audio_")):
        return "indicators"
    if library.startswith(("Converter_", "Crystal", "Oscillator", "RF_", "Sensor", "Module", "Battery")):
        return "modules"
    return None


def build_record(path, source):
    library = path.parent.stem
    name = path.stem
    if VARIANT.search(name):
        return None
    if library == "Connector_PinSocket_2.54mm" and name.startswith("PinSocket_1x"):
        return None  # The shared catalogue already carries axial single-row 2.54 mm sockets.
    if library == "Resistor_THT" and name.startswith("R_Axial"):
        return None
    root = parse(source)
    outline = fabrication_body(root)
    pads = pads_for(root)
    if not outline or not 2 <= len(pads) <= 160 or sum(bool(p["pin"]) for p in pads) < 2:
        return None
    xs, zs = zip(*outline)
    length, width = max(xs) - min(xs), max(zs) - min(zs)
    if min(length, width) < .45 or max(length, width) > 70:
        return None
    if abs(signed_area(outline)) < .3 * length * width:
        return None
    center_x, center_z = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
    outline = [point((x - center_x, z - center_z)) for x, z in outline]
    # Reject records whose pads are remote from the selected Fab outline, e.g.
    # symbol markings or the inner contours of multi-part modules.
    for pad in pads:
        x, z = point((pad["x"] - center_x, pad["z"] - center_z))
        if abs(x) > length * 1.55 + 2 or abs(z) > width * 1.55 + 2:
            return None
        pad.update(x=x, z=z)
    mount = "THT" if any(pad["mount"] == "tht" for pad in pads) else "SMD"
    family = family_for(library, name, mount)
    return {
        "library": path.parent.name, "name": name, "family": family,
        "bodyMM": {"length": round(length, 5), "width": round(width, 5), "height": None},
        "outline": outline, "pads": pads,
    }


def signature(record):
    """Group identical envelope and contact locations, even at a quarter turn.

    Solder land widths, pin labels and small chamfer changes do not create
    another physical package. Use the body span and contact centres instead.
    """
    length, width = (record["bodyMM"][axis] for axis in ("length", "width"))
    contacts = [(p["x"], p["z"], p["mount"]) for p in record["pads"]]
    signatures = []
    for side in range(4):
        if side:
            length, width = width, length
            contacts = [(-z, x, mount) for x, z, mount in contacts]
        signatures.append((round(length, 2), round(width, 2),
                           tuple(sorted({(round(x, 2), round(z, 2), mount) for x, z, mount in contacts}))))
    return min(signatures)


def select(candidates):
    by_group = defaultdict(lambda: defaultdict(deque))
    seen = set()
    # Prefer ordinary names to optional layout selections when two records
    # share a physical geometry.
    candidates.sort(key=lambda r: (len(r["name"]), r["library"], r["name"]))
    for record in candidates:
        key = signature(record)
        if key in seen:
            continue
        seen.add(key)
        by_group[group_for(Path(record["library"]).stem)][record["family"]].append(record)

    # Sample from the different engineering uses before filling with the
    # remaining profiles. Uniform library order would mostly yield connectors.
    quotas = {"semiconductors": 270, "connectors": 260, "passives": 160,
              "controls": 120, "indicators": 80, "modules": 110}
    cycle = {key: deque(sorted(families)) for key, families in by_group.items()}

    def next_record(group):
        if not cycle[group]:
            return None
        family = cycle[group].popleft()
        records = by_group[group][family]
        record = records.popleft()
        if records:
            cycle[group].append(family)
        return record

    selected = []
    for group, quota in quotas.items():
        for _ in range(quota):
            record = next_record(group)
            if record is not None:
                selected.append(record)
    while len(selected) < COUNT:
        count = len(selected)
        for group in quotas:
            record = next_record(group)
            if record is not None:
                selected.append(record)
            if len(selected) == COUNT:
                break
        if len(selected) == count:
            raise ValueError(f"Only {count} geometrically distinct compatible packages were found")
    return sorted(selected, key=lambda r: (r["library"], r["name"]))


def add_published(entries, candidates):
    """Append the reviewed additions, built from the same candidate records."""
    by_name = {(row["library"], row["name"]): row for row in candidates}
    ids = {row["id"] for row in entries}
    names = {(row["library"], row["name"]) for row in entries}
    for addition in json.loads(ADDITIONS.read_text(encoding="utf-8"))["entries"]:
        name = addition["library"], addition["name"]
        if addition["id"] in ids or name in names:
            raise ValueError(f"Addition repeats a published reference: {addition}")
        if name not in by_name:
            raise ValueError(f"Addition is not a supported footprint: {addition}")
        ids.add(addition["id"])
        names.add(name)
        entries.append({"id": addition["id"], **by_name[name]})
    return entries


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("upstream", type=Path, help="Clone containing KiCad Footprints 9.0.8")
    parser.add_argument("--output", type=Path,
                        default=Path(__file__).resolve().parents[1] / "library/package-references.json")
    args = parser.parse_args()
    commit = subprocess.check_output(
        ["git", "-C", str(args.upstream), "rev-parse", "HEAD"], text=True
    ).strip()
    if commit != REVISION:
        parser.error(f"Expected KiCad Footprints commit {REVISION}, found {commit}")
    options = []
    unsupported = []
    # Read the pinned tree from Git, independent of untracked files or working
    # copy edits in the upstream clone.
    archive = subprocess.check_output(["git", "-C", str(args.upstream), "archive",
                                       "--format=zip", REVISION])
    with ZipFile(BytesIO(archive)) as files:
        for entry in sorted(files.namelist()):
            path = PurePosixPath(entry)
            if path.suffix != ".kicad_mod" or not group_for(path.parent.stem):
                continue
            try:
                record = build_record(path, files.read(entry).decode("utf-8"))
            except (KeyError, IndexError, TypeError, ValueError) as error:
                unsupported.append((path.name, str(error)))
                continue
            if record:
                options.append(record)
    entries = [{"id": f"P{FIRST_ID + i}", **row} for i, row in enumerate(select(options))]
    add_published(entries, options)
    with args.output.open("w", encoding="utf-8", newline="\n") as stream:
        stream.write(f'{{"revision":"{REVISION}","entries":[\n')
        for index, record in enumerate(entries):
            stream.write(json.dumps(record, ensure_ascii=False, separators=(",", ":")))
            stream.write(",\n" if index < len(entries) - 1 else "\n")
        stream.write("]}\n")
    counts = Counter(group_for(Path(r["library"]).stem) for r in entries)
    print(f"Imported {len(entries)} references from {len(options)} candidates at {REVISION}")
    print(f"{len({r['family'] for r in entries})} families, {dict(counts)}")
    if unsupported:
        print(f"Skipped {len(unsupported)} files with unsupported coordinate records")


if __name__ == "__main__":
    main()
