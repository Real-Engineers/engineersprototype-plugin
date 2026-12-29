
# Physical components

The catalogue holds 1,135 manufacturer-specific parts from DigiKey’s atomic component library and the fully specified KiCad symbol library. Choose **Physical components** in the parts catalogue to browse them with the existing physical parts. PCB package references have their own filter.

Each entry has a manufacturer, a manufacturer part number, a datasheet citation, a pinned source record and a package drawing source. DigiKey records also include their distributor code and listing URL. The two source snapshots document part identities. Check the distributor or manufacturer directly for current availability, packing and order suffixes.

## Dimensions and previews

Package length and width come from the linked fabrication outlines, except for parts whose size was [checked against a datasheet](verified-dimensions.md). Height stays unknown. The model uses the documented contact positions, with approximate body details and lead shapes. Source pad labels identify contact geometry. Consult the manufacturer datasheet for electrical functions, tolerances and clearance. The imported records are draft and require a reviewed assembly placement before use in a build.

Component, Footprint and Drawing are separate views. The manual engine renders both the interactive component geometry and the catalogue covers. Parts that use the same documented package share the corresponding cover. A matching existing CAD model is reused when its source and footprint match. P8001 to P8563 supply CAD bodies for 147 of these records, in 44 packages. The catalogue shows illustrative models as labelled illustrations.

## Covers

Every new or regenerated preview for these records must use the shared manual engine. A simple renderer is prohibited, including as a fallback for missing geometry, a failed generation or a time-consuming batch. A record whose body or callouts cannot be rendered fails the capture and the check. The dimension drawing is a fallback for the part page only and is identified as a drawing.

Each cover shows the body with millimetre callouts for the dimensions the record documents. These records document length and width. None documents height, pitch, row spacing or diameter, so covers leave them off. Callouts attach to the fabrication outline on the footprint datum. Leads and tabs may extend past them. The [component cover rules](../references/ui-ux.md#component-covers) give the full requirements.

`website/public/catalogue/solid/covers.json` records the renderer, measurements, label boxes, file hash, body digest and drawing code of each capture. `check-component-covers.mjs` compares it with the raw records, the dimension drawings, the MCP resolve response and the built catalogue pages. It also lists unverified records whose size differs from the size in their footprint name, for a person to review. It fails when a part disagrees with its entry in `verified-dimensions.json`, and prints how many parts have no entry.

## Sources and reproduction

- DigiKey’s [atomic component library](https://github.com/Digi-Key/digikey-kicad-library/tree/d4bd68f42e6ccc474526811a853a03692e170b58) supplies manufacturer and distributor part numbers and assigned footprints. See its [license](digikey-components.LICENSE.md).
- KiCad’s [9.0.8 symbol library](https://gitlab.com/kicad/libraries/kicad-symbols/-/tree/ad36cd14bcd1b1cd0484f629ccdd3481366f74f3) and [9.0.8 footprint library](https://gitlab.com/kicad/libraries/kicad-footprints/-/tree/2b941bf1d97862be429793b46fd52a5add09a2fc) supply complete device symbols and package geometry. See the [KiCad license](kicad-components.LICENSE.md).

Check out those revisions in the directories below. Extraction requires matching symbol and footprint terminals and excludes generic packages, boards, modules and alternate packing codes for the same device. KiCad-derived records also require the cited manufacturer document path to identify the device code. The assembler excludes repeats against the previous catalogue and across both sources. IDs P6001 through P7135 identify the resulting components. Keep them attached to the assigned part numbers when correcting the dataset.

The assembler keeps every published identity and appends new ones. It keeps verified sizes and the replaced P6249 footprint. It also holds back a short list of candidates that the shared manual engine cannot yet draw as themselves: nine Nexperia DSN1608-2 diodes, which would be plain chip blocks with no cathode mark, and one Infineon BUZ31 variant. A held candidate takes no ID. Remove it from the list once its body has a builder.

```sh
python circuit-build-manual/scripts/extract-physical-components.py .work/digikey-kicad-source .work/kicad-symbols-9.0.8 .work/kicad-footprints-9.0.8 .work/physical-components
node circuit-build-manual/scripts/assemble-physical-components.mjs .work/physical-components/digikey-components.json .work/physical-components/kicad-components.json
node website/scripts/check-package-illustrations.mjs --components
node website/scripts/build-demo.mjs
node website/scripts/capture-package-models.mjs --components
node website/scripts/check-package-illustrations.mjs --components --covers
npm --prefix services/mcp run build
node --test services/product/tests/components.test.mjs
node --test website/scripts/check-component-covers.test.mjs
npm --prefix website run build
node website/scripts/check-catalogue-assets.mjs
```

`check-catalogue-assets.mjs` includes the component cover check.

The website build publishes these records in the hashed parts index, from which the browser draws their cards, and scales each cover down to a card thumbnail. A new part category must also be added to `website/src/catalogue-categories.js`, or the build fails.

Run the catalogue discovery and dimension checks against the local website preview.
