# Checking a part size

`verified-dimensions.json` lists the parts whose length and width someone has checked against a datasheet. Check a part once, when a lab or build first uses it. Then nobody has to check it again.

## Steps

1. Open the maker's datasheet for the exact part number, including the package suffix.
2. Find the package drawing. Read the body length and width in millimetres.
3. Match them to the axes of the record (see below).
4. Add an entry to `verified-dimensions.json`. Copy the ID, manufacturer and part number from the catalogue record.
5. If the catalogue size is wrong, correct `bodyMM` in the record too. The two must agree.
6. Run `node tools/sync-skill.js --write`, redraw the cover if the size changed, and run `node website/scripts/check-component-covers.mjs`.

## Terms

- **Length and width.** For a part with a footprint, `length` is the footprint X axis and `width` is the Z axis. They do not mean longer and shorter. MDB8S is 4.4 x 5.0.
- **Body.** Leave out leads and solder tabs. Leave out a switch actuator. Include a connector nose or a flange when it is moulded into the body, and say so in `note`.
- **Basis.** `nominal`, `maximum` or `typical`. Use one basis for both axes, and prefer nominal.
- **Height** is not checked here. It stays unknown for imported parts. A lab part keeps the height in its own record.

## Citation

`datasheet` holds the document number, revision, drawing, page and link. Give what you read and leave out what you do not know. If a document number already ends in its revision letter, leave `revision` out. Leave out the link if you cannot tell that it opens the document you read. If you read a copy from somewhere other than the maker, say so in `copy`.

## Mistakes already made

| Part | Wrong size | Right size | What was misread |
|---|---|---|---|
| MCP73871 | 2.7 mm | 4 mm | The exposed pad was read as the body |
| NX3225GD | 2.7 mm | 2.5 mm | The land pattern was read as the part |
| QRE1113GR | 2.9 mm | 2.7 mm | The maximum was read as the nominal size |

If the footprint outline is wrong, leave it as it is. The drawing and covers use `bodyMM`. If the pads are wrong, replace the footprint and add the part to `replacedFootprints` in `verified-dimensions.mjs`, so that an import keeps it.
