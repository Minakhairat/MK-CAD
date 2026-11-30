// ACAD insert: read an ASCII DXF and return sketch shapes. LINE, CIRCLE, ARC and LWPOLYLINE (straight segments) are read.
// Everything else is counted and reported as skipped, never silently dropped. Binary DXF and DWG are not supported.
export type DxfShape = { t: 'line'; a: { x: number; y: number }; b: { x: number; y: number } } | { t: 'circle'; c: { x: number; y: number }; r: number } | { t: 'arc'; a: { x: number; y: number }; b: { x: number; y: number }; m: { x: number; y: number } };
export type DxfResult = { shapes: DxfShape[]; skipped: Record<string, number>; scale: number; unitNote: string };
const UNIT: Record<number, [number, string]> = { 1: [25.4, 'inches converted to mm'], 4: [1, 'mm'], 5: [10, 'cm converted to mm'], 6: [1000, 'm converted to mm'] };
export function parseDxf(text: string): DxfResult {
  if (text.startsWith('AutoCAD Binary DXF')) throw new Error('ACAD: this is a binary DXF. Save it as an ASCII DXF and try again. Nothing was added.');
  const L = text.split(/\r?\n/); const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < L.length; i += 2) { const c = parseInt(L[i].trim(), 10); if (!Number.isFinite(c)) throw new Error('ACAD: this does not look like an ASCII DXF file. Nothing was added.'); pairs.push([c, L[i + 1].trim()]); }
  let scale = 1, unitNote = 'no unit stored in the file: read as mm';
  for (let i = 0; i + 1 < pairs.length; i++) if (pairs[i][0] === 9 && pairs[i][1] === '$INSUNITS') { const u = Number(pairs[i + 1][1]); if (UNIT[u]) { [scale, unitNote] = UNIT[u]; } else if (u !== 0) unitNote = `file unit code ${u} is not known: read as mm`; }
  let s = pairs.findIndex((p, i) => p[0] === 0 && p[1] === 'SECTION' && pairs[i + 1]?.[0] === 2 && pairs[i + 1][1] === 'ENTITIES'); if (s < 0) throw new Error('ACAD: no ENTITIES section found. Nothing was added.');
  const shapes: DxfShape[] = []; const skipped: Record<string, number> = {}; const sk = (n: string) => { skipped[n] = (skipped[n] || 0) + 1; };
  let i = s + 2;
  while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === 'ENDSEC')) {
    if (pairs[i][0] !== 0) { i++; continue; }
    const kind = pairs[i][1]; let j = i + 1; const g: [number, string][] = []; while (j < pairs.length && pairs[j][0] !== 0) { g.push(pairs[j]); j++; } i = j;
    const num = (c: number, k = 0) => { const v = g.filter((p) => p[0] === c); const x = v[k] ? Number(v[k][1]) : NaN; return x; };
    const P = (cx: number, cy: number) => ({ x: cx * scale, y: cy * scale });
    if (kind === 'LINE') { const v = [num(10), num(20), num(11), num(21)]; if (v.every(Number.isFinite)) shapes.push({ t: 'line', a: P(v[0], v[1]), b: P(v[2], v[3]) }); else sk('LINE (bad numbers)'); }
    else if (kind === 'CIRCLE') { const v = [num(10), num(20), num(40)]; if (v.every(Number.isFinite) && v[2] > 0) shapes.push({ t: 'circle', c: P(v[0], v[1]), r: v[2] * scale }); else sk('CIRCLE (bad numbers)'); }
    else if (kind === 'ARC') { const v = [num(10), num(20), num(40), num(50), num(51)]; if (v.every(Number.isFinite) && v[2] > 0) { let a0 = v[3], a1 = v[4]; while (a1 <= a0) a1 += 360; const r = (d: number) => P(v[0] + v[2] * Math.cos((d * Math.PI) / 180), v[1] + v[2] * Math.sin((d * Math.PI) / 180)); shapes.push({ t: 'arc', a: r(a0), b: r(a1), m: r((a0 + a1) / 2) }); } else sk('ARC (bad numbers)'); }
    else if (kind === 'LWPOLYLINE') {
      const xs = g.filter((p) => p[0] === 10).map((p) => Number(p[1])), ys = g.filter((p) => p[0] === 20).map((p) => Number(p[1]));
      const bulge = g.some((p) => p[0] === 42 && Math.abs(Number(p[1])) > 1e-12); const closed = (num(70) & 1) === 1;
      if (bulge) sk('LWPOLYLINE with arc segments'); else if (xs.length < 2 || xs.length !== ys.length || xs.concat(ys).some((x) => !Number.isFinite(x))) sk('LWPOLYLINE (bad data)');
      else { const n = xs.length; for (let k = 0; k + 1 < n; k++) shapes.push({ t: 'line', a: P(xs[k], ys[k]), b: P(xs[k + 1], ys[k + 1]) }); if (closed && n > 2) shapes.push({ t: 'line', a: P(xs[n - 1], ys[n - 1]), b: P(xs[0], ys[0]) }); }
    } else sk(kind);
    if (shapes.length > 2000) throw new Error('ACAD: more than 2000 shapes. Nothing was added.');
  }
  return { shapes, skipped, scale, unitNote };
}
