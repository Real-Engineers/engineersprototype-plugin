"""Read named device codes and package geometry from KiCad 9.0.8."""

from collections import defaultdict, deque
from functools import lru_cache
import importlib.util
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
from urllib.parse import quote, unquote, urlsplit


SYMBOL_REVISION = "ad36cd14bcd1b1cd0484f629ccdd3481366f74f3"
FOOTPRINT_REVISION = "2b941bf1d97862be429793b46fd52a5add09a2fc"
SYMBOL_BASE = f"https://gitlab.com/kicad/libraries/kicad-symbols/-/blob/{SYMBOL_REVISION}/"
FOOTPRINT_BASE = f"https://gitlab.com/kicad/libraries/kicad-footprints/-/blob/{FOOTPRINT_REVISION}/"

MANUFACTURERS = {
    "allegromicro.com": "Allegro MicroSystems",
    "alliancememory.com": "Alliance Memory",
    "analog.com": "Analog Devices",
    "bourns.com": "Bourns",
    "broadcom.com": "Broadcom",
    "diodes.com": "Diodes Incorporated",
    "ftdichip.com": "FTDI",
    "infineon.com": "Infineon",
    "issi.com": "ISSI",
    "latticesemi.com": "Lattice Semiconductor",
    "lem.com": "LEM",
    "littelfuse.com": "Littelfuse",
    "microchip.com": "Microchip Technology",
    "monolithicpower.com": "Monolithic Power Systems",
    "nexperia.com": "Nexperia",
    "nxp.com": "NXP Semiconductors",
    "onsemi.com": "onsemi",
    "power.com": "Power Integrations",
    "powerint.com": "Power Integrations",
    "renesas.com": "Renesas Electronics",
    "rohm.com": "ROHM Semiconductor",
    "silabs.com": "Silicon Labs",
    "skyworksinc.com": "Skyworks",
    "st.com": "STMicroelectronics",
    "te.com": "TE Connectivity",
    "ti.com": "Texas Instruments",
    "ti.com.cn": "Texas Instruments",
    "toshiba.semicon-storage.com": "Toshiba",
    "trinamic.com": "Trinamic",
    "vishay.com": "Vishay",
    "winbond.com": "Winbond",
    "wolfspeed.com": "Wolfspeed",
}

CATEGORIES = {
    "Amplifier": "Amplifiers",
    "Analog": "Analog ICs",
    "Audio": "Audio components",
    "Comparator": "Comparators",
    "Connector": "Connectors",
    "CPLD": "Programmable logic",
    "Diode": "Diodes",
    "Driver": "Drivers",
    "DSP": "Digital signal processors",
    "FPGA": "Programmable logic",
    "Interface": "Interface ICs",
    "Isolator": "Isolation components",
    "LED": "LEDs",
    "Logic": "Logic ICs",
    "MCU": "Microcontrollers",
    "Memory": "Memory ICs",
    "Oscillator": "Oscillators",
    "Power": "Power management",
    "Reference": "Precision references",
    "Regulator": "Voltage regulators",
    "Relay": "Relays",
    "RF": "RF components",
    "Sensor": "Sensors",
    "Switch": "Switches",
    "Timer": "Timing ICs",
    "Transistor": "Transistors",
    "Triac": "Thyristors",
}
ASSEMBLY_LIBRARY = re.compile(
    r"Module|Arduino|Raspberry|^MountingHole|^TestPoint|^Jumper|"
    r"^RF_(?:Shielding|GPS|GSM|WiFi)|^Connector_PCBEdge|^Converter_", re.IGNORECASE
)
ASSEMBLY_DESCRIPTION = re.compile(
    r"\b(?:breakout board|daughterboard|development (?:module|board)|evaluation (?:board|kit)|"
    r"single.board computer|radio module|wi.fi module|gsm module|gps module|"
    r"transceiver module|bare pcb|printed circuit board)\b",
    re.IGNORECASE,
)
DEVICE_CODE = re.compile(r"[A-Za-z0-9][A-Za-z0-9.+/-]{2,}")
BASE_CODE = re.compile(r"(?:[A-Z][A-Z-]*\d+|[1-9]N\d+)")
SYMBOL_LINE = re.compile(r'^\t\(symbol "([^"]+)"')
PROPERTY_LINE = re.compile(r'^\t\t\(property "([^"]+)" "((?:\\.|[^"\\])*)"')
PIN_NUMBER = re.compile(r'^\t\t\t\t\(number "([^"]+)"')
EXTENDS = re.compile(r'^\t\t\(extends "([^"]+)"')

# These libraries often omit package details from generic symbol names.
# Keep the well-specified variants and leave pack format to the source.
PACKAGE_CODES = {
    "Analog Devices": re.compile(r"(?:Z|[A-Z](?:N\d|I\d|W\d|S\d|W|MSE|MS8|UD|DD|DCB))(?:-\d(?:\.\d+)?)?$"),
    "Microchip Technology": re.compile(r"(?:/[A-Z]+|-(?:MU|MUR|PU|PN|AU|AUR|SU|SUR|SSN|SN|SO|SL|MR|ML|SY)(?:-[A-Z]+)?)$"),
    "Texas Instruments": re.compile(r"(?:[A-Z](?:R|T|M|E4|G4)|N|P|PE3)$"),
    "onsemi": re.compile(r"(?:[A-Z]{2,}|[A-Z]\d[A-Z]|\d[A-Z])$"),
}
REJECTED_SOURCE_ROWS = {
    # The schematic symbol's link points to NCD5702, a different component.
    ("onsemi", "Si8241CB"),
}


@lru_cache(maxsize=1)
def footprint_reader():
    spec = importlib.util.spec_from_file_location("package_reference_geometry",
        Path(__file__).with_name("import-package-references.py"))
    module = importlib.util.module_from_spec(spec)
    previous = sys.dont_write_bytecode
    try:
        sys.dont_write_bytecode = True
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode = previous
    return module.build_record


def require_revision(path, revision):
    head = subprocess.check_output(["git", "-C", str(path), "rev-parse", "HEAD"], text=True).strip()
    if head != revision:
        raise ValueError(f"Expected {path} at {revision}, found {head}")


def symbols_in(path):
    name, line, props, numbers, parent = None, 0, {}, set(), None
    with path.open(encoding="utf-8") as source:
        for n, text in enumerate(source, 1):
            if match := SYMBOL_LINE.match(text):
                if name:
                    yield name, line, props, numbers, parent
                name, line, props, numbers, parent = match[1], n, {}, set(), None
            elif name and (match := PROPERTY_LINE.match(text)):
                props[match[1]] = match[2].replace(r'\"', '"').replace(r"\\", "\\")
            elif match := PIN_NUMBER.match(text):
                numbers.add(match[1])
            elif match := EXTENDS.match(text):
                parent = match[1]
    if name:
        yield name, line, props, numbers, parent


def device_family(code):
    key = BASE_CODE.match(code.upper())
    return key[0] if key else code.upper()


def source_manufacturer(url):
    host = urlsplit(url).hostname or ""
    return next((name for domain, name in MANUFACTURERS.items()
                 if host == domain or host.endswith("." + domain)), None)


def accepted_code(code, maker, library):
    if not DEVICE_CODE.fullmatch(code) or "x" in code or len(code) < 5:
        return False
    if not re.search(r"[A-Za-z]", code) or not re.search(r"\d", code):
        return False
    if maker == "Microchip Technology" and code.upper().startswith(("PIC", "DSPIC")) and "/" not in code:
        return False  # Symbol aliases such as PIC16F18344-SO omit the orderable grade.
    if maker == "Infineon" and code.startswith("STK") and "-" not in code:
        return False  # The data sheet describes multiple orderable memory grades.
    # Relay family numbers alone omit the orderable coil configuration.
    if library.startswith("Relay") and maker == "TE Connectivity":
        return bool(re.fullmatch(r"RT\d{3}[AF]\d{2}", code))
    pattern = PACKAGE_CODES.get(maker)
    return not pattern or bool(pattern.search(code))


def code_in_source_path(code, datasheet):
    # A package-specific symbol name alone can be a library convenience alias.
    # Require the manufacturer's document path to identify the same device.
    order_code = re.sub(r"[^A-Z0-9]", "", code.upper())
    tokens = re.findall(r"[A-Z0-9]+", unquote(urlsplit(datasheet).path).upper())
    for start in range(len(tokens)):
        current = ""
        for token in tokens[start:]:
            current += token
            if len(current) >= len(order_code):
                if current == order_code:
                    return True
                break
    return False


def geometry_for(root, library, name):
    if not library or not name or ASSEMBLY_LIBRARY.search(library):
        return None
    path = root / (library + ".pretty") / (name + ".kicad_mod")
    if not path.is_file():
        return None
    try:
        return footprint_reader()(PurePosixPath(library + ".pretty", path.name), path.read_text(encoding="utf-8"))
    except (KeyError, TypeError, ValueError):
        # Omit pad constructs the package importer cannot represent, including
        # offset-only drills used by some otherwise valid footprint files.
        return None


def records(symbols, footprints):
    """Yield balanced device candidates, each linked to its symbol and footprint."""
    symbols, footprints = Path(symbols), Path(footprints)
    require_revision(symbols, SYMBOL_REVISION)
    require_revision(footprints, FOOTPRINT_REVISION)
    geometries = {}
    buckets = defaultdict(deque)
    seen = set()
    for path in sorted(symbols.glob("*.kicad_sym")):
        category = CATEGORIES.get(path.stem.partition("_")[0])
        if category is None or ASSEMBLY_LIBRARY.search(path.stem):
            continue
        entries = {name: (line, props, numbers, parent)
                   for name, line, props, numbers, parent in symbols_in(path)}

        @lru_cache(maxsize=None)
        def symbol_pins(name):
            entry = entries.get(name)
            if not entry:
                return set()
            _, _, numbers, parent = entry
            return numbers or (symbol_pins(parent) if parent else set())

        for name, (line, props, _, _) in entries.items():
            datasheet = props.get("Datasheet", "")
            if not datasheet.startswith(("https://", "http://")):
                continue
            datasheet_key = urlsplit(datasheet).path.lower()
            if re.search(r"(?:inactive|obsolete|discontinued)", datasheet_key):
                continue
            maker = source_manufacturer(datasheet)
            description = " ".join(props.get("Description", "").split())
            code = props.get("MPN") or name
            if not maker or not accepted_code(code, maker, path.stem) or not code_in_source_path(code, datasheet) or not description:
                continue
            if (maker, code) in REJECTED_SOURCE_ROWS:
                continue
            if ASSEMBLY_DESCRIPTION.search(description):
                continue
            library, _, package = props.get("Footprint", "").partition(":")
            geometry_key = (library, package)
            if geometry_key not in geometries:
                geometries[geometry_key] = geometry_for(footprints, library, package)
            geometry = geometries[geometry_key]
            if not geometry:
                continue
            footprint_pins = {pad["pin"] for pad in geometry["pads"] if pad["pin"]}
            numbered_pins = symbol_pins(name)
            if not numbered_pins or numbered_pins - footprint_pins:
                continue
            family = device_family(code)
            keys = [(maker, family), (maker, datasheet_key)]
            if any(key in seen for key in keys):
                continue
            seen.update(keys)
            pins = sorted(footprint_pins,
                          key=lambda pin: tuple(int(piece) if piece.isdigit() else piece
                                                for piece in re.split(r"(\d+)", pin)))
            buckets[(category, maker)].append({
                "manufacturer": maker,
                "mpn": code,
                "description": description,
                "package": package.replace("_", " "),
                "source": datasheet,
                "drawingSource": FOOTPRINT_BASE + quote(geometry["library"]) + "/" + quote(package) + ".kicad_mod",
                "sourceRecord": SYMBOL_BASE + quote(path.name) + "#L" + str(line),
                "category": category,
                "bodyMM": geometry["bodyMM"],
                "footprint": {
                    "library": geometry["library"],
                    "name": geometry["name"],
                    "revision": FOOTPRINT_REVISION,
                    "outline": geometry["outline"],
                    "pads": geometry["pads"],
                },
                "pins": pins,
                "designKey": maker + "/" + family,
                "variantFamily": maker + " " + family,
            })
    # Cycle through families before drawing the next part from a busy one.
    stream = deque(buckets[key] for key in sorted(buckets))
    while stream:
        bucket = stream.popleft()
        yield bucket.popleft()
        if bucket:
            stream.append(bucket)
