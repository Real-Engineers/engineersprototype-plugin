
"""Stage source records for assemble-physical-components.mjs."""

import argparse
import importlib.util
import json
from pathlib import Path
import sys


def importer(name):
    file = Path(__file__).with_name(name + ".py")
    spec = importlib.util.spec_from_file_location(name, file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("digikey", type=Path)
    parser.add_argument("symbols", type=Path)
    parser.add_argument("footprints", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    sys.dont_write_bytecode = True
    sources = {
        "digikey": importer("digikey-components").records(args.digikey),
        "kicad": importer("kicad-components").records(args.symbols, args.footprints),
    }
    for name, source in sources.items():
        records = list(source)
        target = args.output / (name + "-components.json")
        target.write_text(json.dumps(records, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        print(f"{target}: {len(records)} candidates", flush=True)


if __name__ == "__main__":
    main()
