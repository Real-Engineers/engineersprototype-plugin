# PCB package references

`package-references.json` contains 1,563 draft references derived from the [KiCad 9.0.8 Footprint Libraries](https://gitlab.com/kicad/libraries/kicad-footprints/-/tree/2b941bf1d97862be429793b46fd52a5add09a2fc). Credit goes to the KiCad Footprint Libraries contributors. The extracted library data and its derived drawings are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The original notice and library exception are in [package-references.LICENSE.md](package-references.LICENSE.md).

Each record names its source file. The importer selects the largest closed outline on the front fabrication layer, recentres it around its bounding box, and keeps supported front copper pad geometry. The renderer uses that outline and the pad positions in millimetres. This dataset describes mechanical footprints. Source pad numbers identify PCB contacts and carry no electrical function. Height is unknown. Check the component drawing and actual fit before using the geometry to design or manufacture a board.

The importer excludes hand-solder and similar layout variants, ambiguous outlines, unsupported pads and slots. It groups equivalent body extents and pad centres across quarter-turns before choosing a sample across semiconductors, connectors, passives, controls, indicators and modules. Pin positions and footprint geometry provide the difference between entries.

## Component models

All 1,563 references have a Component view. There are 1,029 CAD models, including 1,024 from [KiCad Packages3D 9.0.8](https://gitlab.com/kicad/libraries/kicad-packages3D/-/tree/2a697f255a3654e5175e2e9b5d2abdb4ca874015), four from [10.0.8](https://gitlab.com/kicad/libraries/kicad-packages3D/-/tree/8975715167d1a76f9b44be155ac02326f704cdbb) and one from [8.0.9](https://gitlab.com/kicad/libraries/kicad-packages3D/-/tree/fdd65b7b79d120b3c36b83c125297af7b4522f4f). The importer checks each source blob, applies the footprint's model transform and converts the geometry to glTF. The model manifests record the pinned source and the overall mesh envelope in millimetres. That envelope includes contacts and stays separate from catalogue body dimensions.

The other 534 component views use illustrative bodies and contacts generated from their package family, fabrication outline and footprint. Body heights, lead shapes and unsourced details are approximate and the catalogue labels these models as illustrative. Use the part's manufacturer drawing and the documented footprint for mechanical and electrical decisions. P5640 uses an illustrative model with an exposed pad because its archived STEP file lacks that contact.

Component view opens the body in the shared manual engine. Footprint view keeps the original pad geometry and inspection targets. Drawing remains the static engineering fallback. Keep the same engine for future models and their covers, and preserve the source and license with each batch. Newly captured covers carry millimetre callouts under the [component cover rules](../references/ui-ux.md#component-covers). Those shared with physical components already do, as do those whose illustrative geometry changed when the callouts were introduced. The rest keep their earlier transparent covers until they are recaptured. The converted models and covers carry the KiCad Packages3D attribution and CC BY-SA 4.0 license, with the original KiCad notice in [package-references.LICENSE.md](package-references.LICENSE.md). The illustrative models and covers retain the source attribution for the footprint geometry they use.

The Adafruit OLED variants P5347 and P5348 share the breakout board model. Their pin headers are separate assembly pieces. The drilled thermal features in P5699 and P5712 are PCB vias and appear in Footprint view.

P8001 to P8563 were chosen from footprints that engineers commonly use, and only where Packages3D 9.0.8 has a matching STEP model. None uses an illustrative body. Their IDs and footprints are listed in [package-reference-additions.json](package-reference-additions.json), which the importer appends to its original sample. A further 182 candidates are held back because their STEP files contain a GPLv3 notice, and 34 were rejected because the model did not match the footprint or could not be read on a cover. Check the notice inside each new STEP file before adding it. Of the CAD models behind P5001 to P6000, 42 carry the same notice in the file. KiCad publishes the library as a whole under CC BY-SA 4.0.

Regenerate the model assets from the repository root with the pinned footprints checkout, the website development dependencies and Chrome installed.

```sh
python circuit-build-manual/scripts/stage-package-solids.py .work/kicad-footprints-9.0.8
node website/scripts/convert-package-solids.mjs
python circuit-build-manual/scripts/stage-package-solids.py .work/kicad-footprints-9.0.8 --supplement
node website/scripts/convert-package-solids.mjs --supplement
node website/scripts/check-package-solids.mjs
node website/scripts/capture-package-models.mjs
npm --prefix website run build
node website/scripts/check-package-views.mjs http://127.0.0.1:4396
```

Run the viewer check against a running website preview. Staged STEP files stay in `.work/package-solids` and `.work/package-solids-extra`. The viewer and production build read the checked-in GLB models and covers. Use `node website/scripts/capture-package-models.mjs --illustrations` to regenerate only the covers for generated bodies.

The initial import used the pinned tag below and requires Python 3.10 or greater. IDs `P5001` through `P6000` are published catalogue references. Keep the assigned IDs when correcting records. Add a reference by appending an unused ID and its footprint to `package-reference-additions.json`, then rerun the importer and update the counts in the stager, converter and checks. Physical components number upward from `P7136`, so package additions start at `P8001`.

```sh
git clone --single-branch --branch 9.0.8 --depth 1 https://gitlab.com/kicad/libraries/kicad-footprints.git .work/kicad-footprints-9.0.8
python circuit-build-manual/scripts/import-package-references.py .work/kicad-footprints-9.0.8
```
