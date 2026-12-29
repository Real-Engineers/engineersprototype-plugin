import labs from './labs.json' with { type: 'json' };
import series from './dimension-series.json' with { type: 'json' };
import packages from './package-references.json' with { type: 'json' };
import components from './physical-components.json' with { type: 'json' };
import { dimensionBases, verifiedEntries } from './verified-dimensions.mjs';

// IDs are published references. Append new rows, never sort or renumber a series.
// Keep the frozen benchmark snapshot and saved starter records unchanged.
export function hostedSnapshot(base) {
  const parts = { ...base.parts };
  function put(id, record) {
    if (Object.hasOwn(parts, id)) throw Error('Duplicate part ' + id);
    parts[id] = record;
  }
  // A lab part that a later build pinned is already in the base snapshot.
  for (const [id, record] of Object.entries(labs)) if (parts[id]?.mpn !== record.mpn) put(id, record);
  const add = (number, record) => put('P' + number, {
    revision: 1, status: 'draft', sourcedOn: '2026-12-23', internal: [],
    dimensionBasis: 'nominal', ...record,
  });

  series.resistors.forEach((ohms, i) => {
    const unit = ohms >= 1e6 ? 'M' : ohms >= 1000 ? 'K' : 'R';
    const magnitude = ohms / { R:1, K:1000, M:1e6 }[unit];
    const code = Number.isInteger(magnitude) ? magnitude + unit : String(magnitude).replace('.', unit);
    const value = magnitude + ({R:'', K:'k', M:'M'})[unit];
    add(1001+i, {
      type:'res', manufacturer:'YAGEO', mpn:'CFR-25JB-52-'+code, package:'Axial carbon film',
      description:value+'\u03a9 resistor', value, aliases:[ohms+' ohm', code, 'CFR-25'],
      source:'https://www.yageogroup.com/component-documentation/download/specsheet/CFR-25JB-52-200R#page=3',
      drawing:'CFR series, pp. 2-3, CFR-25 ordering code and dimensions',
      ratings:{ohms, watts:.25, tolerancePercent:5},
      bodyMM:{length:6.3,width:2.4,height:2.4}, toleranceMM:{length:.5,width:.2,height:.2},
      leadDiameterMM:.55, pins:['1','2'], span:4,
      orientation:'Nonpolar. Either direction.',
      assumptions:'Body excludes leads. Four grid intervals are a suggested bend span, not factory pitch.',
    });
  });

  series.trimmers.forEach((code, i) => {
    const ohms = Math.floor(code/10)*10**(code%10);
    const value = ohms >= 1e6 ? ohms/1e6+'M' : ohms >= 1000 ? ohms/1000+'k' : String(ohms);
    const {sample,sampleProject,sourcedOn,...family} = labs.P34;
    add(2001+i, {
      ...family, mpn:'3296W-1-'+code+'LF', description:value+'\u03a9 trimpot', value,
      ratings:{...family.ratings,ohms}, aliases:['3296W',ohms+' ohm trimmer',code+' top adjust'],
      drawing:'3296W top adjustment and standard resistance table, p. 1',
    });
  });

  series.headers.forEach((n, i) => {
    add(3001+i, {
      type:'header', manufacturer:'Samtec', mpn:'SSQ-1'+String(n).padStart(2,'0')+'-03-G-S',
      description:'1 \u00d7 '+n+' female header', package:'Single-row socket strip',
      source:'https://suddendocs.samtec.com/prints/ssq-mkt.pdf#page=1',
      drawing:'SSQ, sheet 1, single row, body length A and -03 contact',
      bodyMM:{length:(254*n+51)/100,width:2.54,height:8.51}, toleranceMM:{length:.25},
      aliases:[n+' pin female header','1x'+n+' header','socket strip '+n],
      n, pitch:2.54, kind:'female', pins:Array.from({length:n},(_,j)=>String(j+1)),
      orientation:'Open sockets face up. Pin 1 starts the row.',
      assumptions:'Housing includes both end walls. Reference height excludes solder tails. Check cut flash and hole fit.',
    });
  });

  // FR straight-lead rows, individually transcribed from the case-size table.
  series.capacitors.forEach(([mpn,uf,dia,length,pitch,leadDiameterMM,page], i) => {
    const volts = {'0J':6.3,'1A':10,'1C':16,'1E':25,'1V':35,'1H':50,'1J':63,'2A':100}[mpn.slice(5,7)];
    if (!volts) throw Error('Unknown FR voltage code '+mpn);
    const value = uf+' \u00b5F';
    add(4001+i, {
      type:'ecap', manufacturer:'Panasonic', mpn, package:'Radial aluminium can',
      description:value+' '+volts+' V electrolytic', value,
      aliases:[uf+' uF',volts+'V','FR series','radial capacitor',dia+'x'+length+' mm'],
      source:'https://industrial.panasonic.com/content/data/CP/PDF/S_Alm_A_cap_catalog_e.pdf#page='+page,
      drawing:'FR straight lead, case size and spacing, PDF p. '+page,
      ratings:{farads:uf/1e6,volts,tolerancePercent:20}, bodyMM:{length:dia,width:dia,height:length},
      pitch, leadDiameterMM, pins:['+','\u2212'],
      orientation:'Stripe marks negative. Positive lead goes first.',
      assumptions:'Straight leads. Case length is upright height, excluding leads. No formed grid pitch assumed. Check current availability and clearance.',
    });
  });
  for (const entry of packages.entries) {
    const { id, library, name, family, bodyMM, outline, pads } = entry;
    const libraryPath = library.endsWith('.pretty') ? library : library + '.pretty';
    const mountTypes = new Set(pads.filter(pad => pad.pin && pad.mount !== 'npth').map(pad => pad.mount));
    const mounting = mountTypes.size > 1 ? 'Mixed mounting'
      : mountTypes.has('tht') ? 'Through-hole' : 'Surface-mount';
    const pins = [...new Set(pads.filter(pad => pad.pin && pad.mount !== 'npth').map(pad => pad.pin))]
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    put(id, {
      type: 'footprint', revision: 1, status: 'draft', sourcedOn: Number(id.slice(1)) > 8000 ? '2026-12-25' : '2026-12-23', internal: [],
      category: 'PCB packages', variantFamily: family,
      description: name, package: family, mounting, pins, bodyMM,
      aliases: [library + ':' + name, family + ' footprint', mounting, family],
      source: 'https://gitlab.com/kicad/libraries/kicad-footprints/-/blob/' +
        packages.revision + '/' + encodeURIComponent(libraryPath) + '/' + encodeURIComponent(name) + '.kicad_mod',
      drawing: 'KiCad fabrication outline and pad locations',
      rights: 'KiCad library contributors, CC BY-SA 4.0. See /licenses/kicad-footprints.txt.',
      dimensionBasis: 'KiCad fabrication outline',
      footprint: { library, name, revision: packages.revision, outline, pads },
      assumptions: 'Draft PCB reference. Pad labels come from the footprint. Check the exact device datasheet for electrical pin assignments, height and mechanical fit.',
      constraints: ['Use for PCB package comparison only. No perfboard or breadboard placement is defined.'],
    });
  }
  for (const { id, ...component } of components.entries) {
    const mounts = new Set(component.footprint.pads.filter(pad => pad.pin && pad.mount !== 'npth')
      .map(pad => pad.mount));
    const mounting = mounts.size > 1 ? 'Mixed mounting'
      : mounts.has('tht') ? 'Through-hole' : 'Surface-mount';
    put(id, {
      ...component,
      type: 'component', revision: 1, status: 'draft', sourcedOn: components.sourcedOn, internal: [],
      mounting, placementSupported: false,
      dimensionBasis: 'Package fabrication outline',
      mechanicalSource: { url: component.drawingSource, kind: 'fabrication-outline' },
      licensePath: component.supplier === 'DigiKey' ? '/licenses/digikey-components.txt' : '/licenses/kicad-components.txt',
      rights: (component.supplier === 'DigiKey' ? 'DigiKey KiCad Library contributors' : 'KiCad library contributors') + ', CC BY-SA 4.0.',
      aliases: [component.manufacturer, component.mpn, mounting, component.category, component.package],
      drawing: 'Manufacturer datasheet',
      assumptions: 'Package length and width come from the cited fabrication drawing. Confirm the mechanical limits and electrical pin functions in the manufacturer datasheet.',
      constraints: ['Review the device and board design before defining an assembly placement.'],
    });
  }
  for (const { id, basis, checked, note, datasheet } of verifiedEntries) {
    const record = parts[id];
    if (!record || !dimensionBases.includes(basis)) continue; // The catalogue check reports a bad entry.
    parts[id] = {
      ...record,
      mechanicalSource: { ...datasheet, kind: 'datasheet', basis, checked, ...(note && { note }) },
      ...(record.type === 'component' && {
        dimensionBasis: basis[0].toUpperCase() + basis.slice(1) + ' size from the manufacturer datasheet',
        assumptions: 'Package length and width were checked against the cited datasheet. Confirm the height, mechanical limits and electrical pin functions there.',
      }),
    };
  }
  for (const [id, record] of Object.entries(parts)) {
    parts[id] = { ...record, dimensionPath:'/dimensions/'+id+'-'+record.revision+'.svg' };
  }
  return { ...base, snapshot:'starter-2026-12-30-sensing-1', parts };
}
