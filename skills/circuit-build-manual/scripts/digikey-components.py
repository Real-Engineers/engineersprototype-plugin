"""Read orderable devices and fabrication geometry from DigiKey's pinned atomic library."""

import importlib.util
from collections import defaultdict
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import quote, urljoin, urlsplit


REVISION = "d4bd68f42e6ccc474526811a853a03692e170b58"
UPSTREAM = "https://github.com/Digi-Key/digikey-kicad-library"
LICENSE = "CC-BY-SA-4.0"
NON_COMPONENT = re.compile(
    r"\b(?:evaluation|development|breakout)\b|\bmodule(?:s|_)\b|_module_|"
    r"\bmodule\b|\b(?:pcb|circuit)\s+(?:assembly|board)\b|"
    r"\b(?:cable assemblies|cable assembly|programmer|batteries rechargeable)\b",
    re.IGNORECASE,
)
SYMBOL = re.compile(r"^DEF (\S+) [^\n]*\n(.*?)^ENDDEF\b", re.MULTILINE | re.DOTALL)
PROPERTY = re.compile(r'^F(\d+) "((?:\\.|[^"\\])*)"', re.MULTILINE)
PIN = re.compile(r"^X (\S+) (\S+) ", re.MULTILINE)
PART = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ./_+()#,\-]*\Z")


def footprint_reader():
    # The pinned upstream footprints use the same pad schema as our package
    # references. Unsupported slots and missing Fab outlines stay excluded.
    spec = importlib.util.spec_from_file_location(
        "package_reference_reader", Path(__file__).with_name("import-package-references.py")
    )
    reader = importlib.util.module_from_spec(spec)
    previous = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec.loader.exec_module(reader)
    finally:
        sys.dont_write_bytecode = previous
    return reader


def pin_order(pin):
    return tuple((0, int(token)) if token.isdigit() else (1, token.upper())
                 for token in re.findall(r"\d+|\D+", pin))


def official_source(url):
    parsed = urlsplit(url)
    return (
        parsed.scheme in {"https", "http"} and parsed.hostname and
        parsed.hostname != "example.com" and not parsed.username
    )


def package_kind(name, category, family, mount):
    """Select an existing shared-engine body family from the assigned package."""
    domain = (category + " " + family).lower()
    key = name.lower()
    if re.search(r"(?:qfn|dfn|son)", key):
        return "Package_DFN_QFN"
    if re.search(r"(?:bga|wlcsp)", key):
        return "Package_BGA"
    if re.search(r"(?:^|_)lga|^[a-z]*lga-", key):
        return "Package_LGA"
    if any(piece in key for piece in ("to-220", "to-92", "to-247", "to-126", "to-3", "to-202", "multiwatt")):
        return "Package_TO_SOT_THT"
    if key.startswith(("sot", "sod", "to-25", "to-26", "d-pak", "dpak")):
        return "Package_TO_SOT_SMD"
    if re.search(r"^(?:[a-z]*qfp|dqp)", key):
        return "Package_QFP"
    if re.search(r"^(?:[a-z]*sop|[a-z]*soic|[a-z]*soj)", key):
        return "Package_SO"
    if key.startswith("dip"):
        return "Package_DIP"
    if "connectors" in domain or "shunts" in domain:
        if any(label in key for label in ("hdmi", "usb", "displayport")):
            return "Connector_USB"
        if any(label in key for label in ("ethernet", "mag_jack", "rj45")):
            return "Connector_RJ"
        if any(label in key for label in ("microsd", "sd_card", "memory_card")):
            return "Connector_Card"
        if any(label in key for label in ("headphone", "audio")):
            return "Connector_Audio"
        if any(label in key for label in ("barrel", "power_jack")):
            return "Connector_BarrelJack"
        if "coax" in domain or any(label in key for label in ("u.fl", "sma")):
            return "Connector_Coaxial"
        if "terminal block" in domain:
            return "TerminalBlock"
        if "sockets" in domain or key.startswith("socket"):
            return "Socket"
        return "Connector_PinHeader" if "headers" in domain else "Connector_Generic"
    if key.startswith("fuse"):
        return "Fuse"
    if "relays" in domain:
        return "Relay_" + mount
    if "potentiometer" in domain and category != "Integrated Circuits (ICs)":
        return "Potentiometer_" + mount
    if "switches" in domain and category == "Switches":
        return "Button_Switch_" + mount
    if "encoders" in domain:
        return "Rotary_Encoder"
    if "oscillator" in domain and category.startswith("Crystals"):
        return "Oscillator"
    if "crystal" in domain and category.startswith("Crystals"):
        return "Crystal"
    if "inductor" in domain:
        return "Inductor_" + mount
    if key.startswith("do-") or "tvs - diodes" in domain or family.startswith("Diodes"):
        return "Diode_" + mount
    if "led indication" in domain or "emitters" in domain or family == "Addressable, Specialty":
        return "LED_" + mount
    if re.search(r"(?:^|[_ -])7\s*seg", key):
        return "Display_7Segment"
    if "photodiode" in domain or "photo detector" in domain or "optical sensor" in domain:
        return "OptoDevice"
    if "microphone" in domain or "buzzers" in domain:
        return "Buzzer_Beeper"
    if "pressure sensor" in domain:
        return "Sensor_Pressure"
    if "gas sensor" in domain or "humidity" in domain:
        return "Sensor"
    if "battery holders" in domain:
        return "Battery"
    if "antenna" in domain:
        return "RF_Antenna"
    if "ferrite" in domain or category == "Resistors":
        return "Resistor_SMD"
    if "converter" in domain and category == "Power Supplies - Board Mount":
        return "Converter_DCDC"
    if "test points" in domain:
        return "Connector_Generic"
    return "Package_Generic"


def category_label(category, family):
    direct = {
        "Audio Products": "Audio components",
        "Connectors, Interconnects": "Connectors",
        "Circuit Protection": "Circuit protection",
        "Discrete Semiconductor Products": "Discrete semiconductors",
        "Battery Products": "Battery accessories",
        "Crystals, Oscillators, Resonators": "Frequency control",
        "Filters": "Filters",
        "Inductors, Coils, Chokes": "Inductors",
        "Isolators": "Isolators",
        "Optoelectronics": "Optoelectronics",
        "Potentiometers, Variable Resistors": "Potentiometers",
        "Power Supplies - Board Mount": "Power components",
        "Relays": "Relays",
        "Resistors": "Resistors",
        "RF/IF and RFID": "RF components",
        "Sensors, Transducers": "Sensors",
        "Switches": "Switches",
        "Test and Measurement": "Test points",
    }
    if category == "Integrated Circuits (ICs)":
        if family.startswith("Logic - "):
            return "Logic ICs"
        if family.startswith("PMIC - "):
            return "Power management ICs"
        if family.startswith("Embedded - "):
            return "Microcontrollers"
        if family.startswith("Linear - "):
            return "Analog ICs"
        if family.startswith("Interface - "):
            return "Interface ICs"
        if family.startswith("Clock/Timing - "):
            return "Frequency control"
        return "Integrated circuits"
    return direct.get(category, category)


def package_label(name):
    # Legacy footprint filenames can contain misleading dimensional suffixes.
    # The numerical dimensions come from the parsed outline and are displayed separately.
    pin_package = re.match(r"^([A-Z]*(?:DIP|SOIC|SOP|SOJ|QFP|QFN|DFN|LGA|BGA))-(\d+)(?:[_-]|$)", name)
    if pin_package:
        style, count = pin_package.groups()
        return f"{count}-pin {style}"
    return name.replace("_", " ")


def design_key(manufacturer, mpn):
    """Collapse well-defined tape, reel and distributor packing suffixes."""
    company = manufacturer.upper()
    device = mpn.upper()
    device = re.sub(r"[-/](?:TR|TRT|T/R|RL|RL7|R7|NOPB)$", "", device)
    if company.startswith(("NXP ", "NEXPERIA ")):
        device = re.sub(r",\d{3}$", "", device)
        device = re.sub(r"(?:QT|QR\d|R1)$", lambda suffix: "Q" if suffix[0].startswith("Q") else "", device)
    elif company.startswith("NORDIC "):
        # Letter separated on the Nordic orderable P/N refers to its container.
        device = re.sub(r"-(?:T|R|R\d)$", "", device)
    elif company.startswith("MICROCHIP "):
        device = re.sub(r"(?:-AU|-MU|-PU)R$", lambda suffix: suffix[0][:-1], device)
        device = re.sub(r"^(MCP\d+)T(?=-)", r"\1", device)
    elif company.startswith("TEXAS INSTRUMENTS"):
        device = re.sub(r"(DBV|DCK|PW|RGY|DRL|DGK|D|PWR)R$", r"\1", device)
    return company + "/" + device


def rows(checkout, reader):
    symbols = checkout / "digikey-symbols"
    footprints = checkout / "digikey-footprints.pretty"
    base = f"{UPSTREAM}/blob/{REVISION}/"
    geometry_cache = {}
    for library in sorted(symbols.glob("*.lib")):
        raw = library.read_text(encoding="utf-8-sig")
        for symbol in SYMBOL.finditer(raw):
            props = {
                int(key): value.replace(r'\"', '"').strip()
                for key, value in PROPERTY.findall(symbol[2])
            }
            sku, mpn = props.get(4, ""), props.get(5, "")
            category, family = props.get(6, ""), props.get(7, "")
            datasheet, catalog_url = props.get(8, ""), props.get(9, "")
            description, manufacturer = props.get(10, ""), props.get(11, "")
            if not (manufacturer and PART.fullmatch(mpn) and sku and category and family and description):
                continue
            if props.get(12) not in {"Active", "Active NonStock"}:
                continue
            if not official_source(datasheet) or not catalog_url.startswith("/product-detail/"):
                continue
            prefix, _, name = props.get(2, "").partition(":")
            if prefix != "digikey-footprints" or not name or "/" in name or "\\" in name:
                continue
            if NON_COMPONENT.search(f"{category} {family} {description} {name}"):
                continue
            footprint_path = footprints / (name + ".kicad_mod")
            if name not in geometry_cache:
                geometry_cache[name] = None
                if footprint_path.is_file():
                    try:
                        geometry_cache[name] = reader.build_record(
                            footprint_path, footprint_path.read_text(encoding="utf-8-sig")
                        )
                    except KeyError:
                        # Legacy Fab arcs have no modern three-point midpoint.
                        pass
            geometry = geometry_cache[name]
            if not geometry:
                continue
            pads = geometry["pads"]
            pins = sorted({pad["pin"] for pad in pads if pad["pin"]}, key=lambda pin: (pin_order(pin), pin))
            pin_rows = PIN.findall(symbol[2])
            symbol_pins = {number for _, number in pin_rows}
            if not symbol_pins or not symbol_pins.issubset(pins):
                continue
            labels_by_pin = defaultdict(set)
            for label, number in pin_rows:
                if label not in {"~", number}:
                    labels_by_pin[number].add(label)
            pin_labels = {number: next(iter(labels)) for number, labels in labels_by_pin.items() if len(labels) == 1}
            mounts = {p["mount"] for p in pads if p["pin"]}
            mount = "Through-hole" if mounts == {"tht"} else "Surface-mount" if mounts == {"smd"} else "Mixed mounting"
            render = package_kind(name, category, family, "THT" if "tht" in mounts else "SMD")
            line = raw.count("\n", 0, symbol.start()) + 1
            # Include an exact symbol anchor and the separately authored body reference.
            source_record = f'{base}digikey-symbols/{quote(library.name)}#L{line}'
            yield {
                "manufacturer": manufacturer, "mpn": mpn, "supplier": "DigiKey", "sku": sku,
                "description": description, "source": datasheet, "sourceRecord": source_record,
                "supplierURL": urljoin("https://www.digikey.com", catalog_url),
                "drawingSource": f'{base}digikey-footprints.pretty/{quote(footprint_path.name)}',
                "sourceLicense": LICENSE, "sourceFamily": family, "category": category_label(category, family),
                "package": package_label(name), "mounting": mount, "bodyMM": geometry["bodyMM"],
                "footprint": {
                    "library": footprints.name, "name": name, "revision": REVISION,
                    "outline": geometry["outline"], "pads": pads,
                },
                "pins": pins, "pinLabels": pin_labels, "renderFamily": render,
                "designKey": design_key(manufacturer, mpn),
            }


def records(checkout):
    checkout = Path(checkout).resolve()
    actual = subprocess.check_output(
        ["git", "-C", str(checkout), "rev-parse", "HEAD"], text=True
    ).strip()
    if actual != REVISION:
        raise ValueError(f"Expected DigiKey atomic library {REVISION}, found {actual}")
    unique = {}
    for record in sorted(rows(checkout, footprint_reader()),
                         key=lambda row: (len(row["mpn"]), row["mpn"], row["manufacturer"], row["sku"])):
        unique.setdefault(record["designKey"], record)
    return sorted(unique.values(), key=lambda row: (row["manufacturer"].casefold(), row["mpn"].casefold()))
