import verified from './verified-dimensions.json' with { type: 'json' };

export const verifiedEntries = verified.entries;
export const dimensionBases = ['nominal', 'maximum', 'typical'];

// Footprints replaced by hand from the maker's own land pattern. An import keeps the published one.
const replacedFootprints = new Set(['P6249']);

const samePart = (entry, record) => Boolean(entry.manufacturer && entry.mpn) && entry.manufacturer === record.manufacturer && entry.mpn === record.mpn;

// Each entry that is incomplete or disagrees with its catalogue part, as [id, problems].
export function verifiedProblems(parts, entries = verifiedEntries) {
  const byId = new Map(parts.map(part => [part.id, part]));
  const seen = new Set();
  return entries.flatMap(entry => {
    const { id, bodyMM: size, basis, checked, datasheet } = entry;
    const part = byId.get(id);
    const problems = [];
    if (seen.has(id)) problems.push('has more than one verified size');
    seen.add(id);
    if (!(size?.length > 0 && size.width > 0) || !dimensionBases.includes(basis)
      || !/^\d{4}-\d\d-\d\d$/.test(checked ?? '') || Number.isNaN(Date.parse(checked)) || !datasheet?.document?.trim())
      problems.push('the verified size needs a length, width, basis, date checked and datasheet document');
    if (datasheet?.url !== undefined && !/^https?:\/\//.test(datasheet.url)) problems.push('the datasheet link must be a web address');
    if (!part) problems.push('has a verified size but is not in the catalogue');
    else if (!samePart(entry, part))
      problems.push(`the verified size is for ${entry.manufacturer} ${entry.mpn}, not ${part.manufacturer} ${part.mpn}`);
    else if (size && (part.bodyMM?.length !== size.length || part.bodyMM?.width !== size.width)) {
      const swapped = part.bodyMM?.length === size.width && part.bodyMM?.width === size.length;
      problems.push(`bodyMM ${part.bodyMM?.length} x ${part.bodyMM?.width} ${swapped ? 'swaps the axes of' : 'differs from'}`
        + ` the verified ${size.length} x ${size.width}`);
    }
    return problems.length ? [[id, problems]] : [];
  });
}

// An imported row with its verified size, and its published footprint where that was replaced.
export function keepCorrections(row, published, entries = verifiedEntries) {
  const entry = entries.find(({ id }) => id === row.id);
  if (entry && !samePart(entry, row)) throw new Error(row.id + ' is not the part whose size was verified');
  return {
    ...row,
    ...(entry && { bodyMM: { ...row.bodyMM, length: entry.bodyMM.length, width: entry.bodyMM.width } }),
    ...(replacedFootprints.has(row.id) && published
      && { drawingSource: published.drawingSource, footprint: published.footprint }),
  };
}
