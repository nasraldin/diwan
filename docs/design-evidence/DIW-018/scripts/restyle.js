// Puts detached texts back on their library text styles (DIW-018, 12 November 2026).
// Run in the Desktop App file with `await RESTYLE(frames)`. Used once on all 80 S17 frames (896 texts) and on the
// S09 Settings page (26 texts); kept for any frame that picks up detached texts again.
//
// The match is by metrics: size / line height / weight, in English-mode and Arabic-mode values (the Language
// collection gives Arabic larger line heights and Readex Pro). Each text is replaced by a clone of a styled
// sample text, which keeps the style; importStyleByKeyAsync can't be relied on in a session. Then:
// - Arabic frames: nothing else; the frame's Language mode gives Readex Pro.
// - English frames, Arabic-led text: the text gets the Arabic Language mode itself.
// - English frames, English sentence with an Arabic word: Readex Pro on the Arabic run only.
// Mixed-font and Geist Mono texts are skipped and listed.
async function RESTYLE(frames) {
  const LANG_COLL = 'VariableCollectionId:48118e4eebb86ae2b53991c2ef665d15126024fa/13:97', AR_MODE = '13:3';
  const coll = await figma.variables.getVariableCollectionByIdAsync(LANG_COLL);
  const KEY = { 'Title/L': '98e7844a343db4504813dc3a16a647ebfe25652e', 'Body/S': 'af59631a6360add090d18bb956f9567185b0d2e7', 'Body/S Strong': 'a60adbded5c3fd11a2664fef2ea69ad8ff14796a', 'Body/M': '7e9964751036983392a41ff00ea832b7852280d4', 'Body/M Strong': '24ac0e7fa96c22e58c7b6922e2f0279052939a26', 'Caption': 'd8cb13178d7639cb9efb171ae4cf970a4ce76a4e', 'Caption Strong': '643f1651c7799d4cd09e27deb3a00f7b7ad38d3d', 'Overline': '85bdfffb025adf2d63241893fa62e7a1261915cb' };
  // size/lineHeight/weight → style, for English-mode and Arabic-mode metrics
  const MAP = { '24/32/M': 'Title/L', '24/38/M': 'Title/L', '13/18/R': 'Body/S', '13/20/R': 'Body/S', '13/18/M': 'Body/S Strong', '13/20/M': 'Body/S Strong', '14/20/R': 'Body/M', '14/22/R': 'Body/M', '14/20/M': 'Body/M Strong', '14/22/M': 'Body/M Strong', '12/16/R': 'Caption', '12/20/R': 'Caption', '12/16/M': 'Caption Strong', '12/20/M': 'Caption Strong', '11/16/M': 'Overline', '11/18/M': 'Overline' };
  // samples: styled Geist texts in the S17 section; Body/M from the S09 page (no S17 text used it)
  const SAMPLE = {};
  const pools = [await figma.getNodeByIdAsync('162:3'), await figma.getNodeByIdAsync('247:35575')];
  const sec = pools[0];
  for (const [name, key] of Object.entries(KEY)) {
    const hit = sec.findOne(t => t.type === 'TEXT' && typeof t.textStyleId === 'string' && t.textStyleId.startsWith('S:' + key + ',') && typeof t.fontName === 'object' && t.fontName.family === 'Geist');
    SAMPLE[name] = hit || (pools[1].textStyleId.startsWith('S:' + key + ',') ? pools[1] : null);
  }
  const AR_RE = /[؀-ۿݐ-ݿ]/; const AR_G = /[؀-ۿݐ-ݿ]/g; const LAT_G = /[A-Za-z]/g;
  const runs = s => { const out = []; const re = /[؀-ۿݐ-ݿ](?:[؀-ۿݐ-ݿ‏\s،]*[؀-ۿݐ-ݿ])?/g; let m; while ((m = re.exec(s))) out.push([m.index, m.index + m[0].length]); return out; };
  const w = s => (/Regular|Book/.test(s) ? 'R' : 'M');
  for (const st of ['Regular', 'Medium', 'SemiBold']) { await figma.loadFontAsync({ family: 'Readex Pro', style: st }); await figma.loadFontAsync({ family: 'Geist', style: st }); }
  const log = { done: 0, mode: 0, ranges: 0, skipped: [] };
  for (const f of frames) {
    const enFrame = !f.name.includes(' AR ');
    const texts = f.findAll(n => n.type === 'TEXT' && n.textStyleId === '');
    for (const t of texts) {
      let p = t.parent, inInst = false; while (p && p !== f) { if (p.type === 'INSTANCE') { inInst = true; break; } p = p.parent; } if (inInst) continue;
      if (typeof t.fontSize !== 'number' || typeof t.fontName !== 'object') { log.skipped.push(f.name + ': mixed "' + t.characters.slice(0, 20) + '"'); continue; }
      if (/Mono/.test(t.fontName.family)) { log.skipped.push(f.name + ': mono "' + t.characters.slice(0, 20) + '"'); continue; }
      const k = t.fontSize + '/' + (t.lineHeight.value || 'auto') + '/' + w(t.fontName.style);
      const style = MAP[k]; const s = style && SAMPLE[style];
      if (!s) { log.skipped.push(f.name + ': ' + k + ' "' + t.characters.slice(0, 20) + '"'); continue; }
      const n = s.clone(); const parent = t.parent; parent.insertChild(parent.children.indexOf(t), n);
      const chars = t.characters; const nAr = (chars.match(AR_G) || []).length, nLat = (chars.match(LAT_G) || []).length;
      if (enFrame && AR_RE.test(chars) && nAr >= nLat) { n.setExplicitVariableModeForCollection(coll, AR_MODE); log.mode++; }
      await figma.loadFontAsync(n.fontName);
      n.characters = chars; n.name = t.name; n.fills = t.fills; n.opacity = t.opacity; n.visible = t.visible;
      n.textAlignHorizontal = t.textAlignHorizontal; n.textAlignVertical = t.textAlignVertical; n.textDecoration = t.textDecoration;
      n.textTruncation = t.textTruncation; if (t.maxLines) n.maxLines = t.maxLines;
      if (enFrame && AR_RE.test(chars) && nAr < nLat) { const fam = n.fontName; for (const [a, b] of runs(chars)) { n.setRangeFontName(a, b, { family: 'Readex Pro', style: fam.style === 'Regular' ? 'Regular' : fam.style === 'Medium' ? 'Medium' : 'SemiBold' }); log.ranges++; } }
      const inAuto = parent.type !== 'GROUP' && 'layoutMode' in parent && parent.layoutMode !== 'NONE' && t.layoutPositioning !== 'ABSOLUTE';
      n.textAutoResize = t.textAutoResize;
      if (inAuto) { n.layoutGrow = t.layoutGrow; n.layoutAlign = t.layoutAlign; n.layoutSizingHorizontal = t.layoutSizingHorizontal; if (t.layoutSizingHorizontal === 'FIXED') n.resize(t.width, n.height); }
      else { n.x = t.x; n.y = t.y; n.constraints = t.constraints; if (t.textAutoResize !== 'WIDTH_AND_HEIGHT') n.resize(t.width, t.textAutoResize === 'NONE' ? t.height : n.height); }
      if (t.layoutPositioning === 'ABSOLUTE') { n.layoutPositioning = 'ABSOLUTE'; n.x = t.x; n.y = t.y; }
      t.remove(); log.done++;
    }
  }
  return log;
}
