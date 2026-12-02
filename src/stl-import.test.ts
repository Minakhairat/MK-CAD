// STL import tests: a cube (closed) and an open triangle pair, in both ASCII and binary form, plus the refusals.
import { parseStl, bytesToB64, b64ToBytes, parseStlB64 } from './stl-import';
import { writeFileSync } from 'node:fs';
const log: string[] = []; let fails = 0;
const near = (a: number, b: number, tol: number, m: string) => { const ok = Math.abs(a - b) <= tol; log.push(`${ok ? 'PASS' : 'FAIL'} ${m} got=${a} want=${b}`); if (!ok) fails++; };
const ok = (c: boolean, m: string) => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };

/** 12 triangles of the cube 0..s on every axis, wound outward. */
function cubeTris(s: number): number[][] {
  const v = (x: number, y: number, z: number) => [x * s, y * s, z * s];
  const q = (a: number[], b: number[], c: number[], d: number[]) => [[...a, ...b, ...c], [...a, ...c, ...d]];
  return [
    ...q(v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)), // z = 0 (facing -z)
    ...q(v(0, 0, 1), v(0, 1, 1), v(1, 1, 1), v(1, 0, 1)), // z = 1 (facing +z)
    ...q(v(0, 0, 0), v(0, 0, 1), v(1, 0, 1), v(1, 0, 0)), // y = 0
    ...q(v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)), // y = 1
    ...q(v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)), // x = 0
    ...q(v(1, 0, 0), v(1, 0, 1), v(1, 1, 1), v(1, 1, 0)), // x = 1
  ].map((t) => t.map((n) => +n.toFixed(6)));
}
function asciiStl(tris: number[][]): ArrayBuffer {
  let s = 'solid test\n';
  for (const t of tris) s += ` facet normal 0 0 0\n  outer loop\n   vertex ${t[0]} ${t[1]} ${t[2]}\n   vertex ${t[3]} ${t[4]} ${t[5]}\n   vertex ${t[6]} ${t[7]} ${t[8]}\n  endloop\n endfacet\n`;
  return new TextEncoder().encode(s + 'endsolid test\n').buffer as ArrayBuffer;
}
function binaryStl(tris: number[][], headerWord = 'solid binary'): ArrayBuffer {
  const buf = new ArrayBuffer(84 + tris.length * 50); const dv = new DataView(buf); const u8 = new Uint8Array(buf);
  const h = new TextEncoder().encode(headerWord); u8.set(h.subarray(0, 80), 0);
  dv.setUint32(80, tris.length, true);
  tris.forEach((t, i) => {
    const b = 84 + i * 50;
    for (let k = 0; k < 9; k++) dv.setFloat32(b + 12 + k * 4, t[k], true);
    dv.setUint16(b + 48, 0, true);
  });
  return buf;
}

// 1) ASCII cube 20 mm
{
  const m = parseStl(asciiStl(cubeTris(20)));
  log.push(`ascii cube: tris=${m.stats.tris} closed=${m.stats.closed} vol=${m.stats.vol} area=${+m.stats.area.toFixed(4)} bbox=${JSON.stringify(m.stats.min)}..${JSON.stringify(m.stats.max)}`);
  ok(m.stats.ascii, 'an ASCII file is reported as ASCII');
  ok(m.stats.tris === 12, 'a cube reads as 12 triangles');
  ok(m.stats.closed && m.stats.openEdges === 0, 'a cube mesh is closed (every edge shared by two triangles)');
  near(m.stats.vol as number, 8000, 1e-6, 'a 20 mm cube mesh encloses 8000 mm3');
  near(m.stats.area, 2400, 1e-6, 'a 20 mm cube mesh has 2400 mm2 of surface');
  ok(JSON.stringify(m.stats.min) === '[0,0,0]' && JSON.stringify(m.stats.max) === '[20,20,20]', 'the bounding box is 0..20 on every axis');
  ok(m.positions.length === 108, 'the positions array holds 3 numbers per corner of every triangle');
}
// 2) the same cube as binary, with a header that starts with the word "solid" (the size must decide, not the header)
{
  const m = parseStl(binaryStl(cubeTris(20)));
  ok(!m.stats.ascii, 'a binary file whose header starts with "solid" is still read as binary');
  ok(m.stats.tris === 12 && m.stats.closed, 'the binary cube has 12 triangles and is closed');
  near(m.stats.vol as number, 8000, 1e-6, 'the binary cube encloses 8000 mm3');
  ok(JSON.stringify(m.stats.max) === '[20,20,20]', 'the binary cube keeps its coordinates');
}
// 3) a scaled cube: 40 x 30 x 10, so the numbers are not symmetric
{
  const sc = [40, 30, 10]; const t = cubeTris(1).map((q) => q.map((n, i) => n * sc[i % 3]));
  const m = parseStl(asciiStl(t));
  near(m.stats.vol as number, 12000, 1e-6, 'a 40 x 30 x 10 mesh encloses 12000 mm3');
  ok(JSON.stringify(m.stats.max) === '[40,30,10]', 'the 40 x 30 x 10 bounding box is read exactly');
}
// 4) an open mesh: two triangles that share one edge, so it cannot enclose a volume
{
  const open = [[0, 0, 0, 10, 0, 0, 10, 10, 0], [0, 0, 0, 10, 10, 0, 0, 10, 0]];
  const m = parseStl(asciiStl(open));
  log.push(`open mesh: tris=${m.stats.tris} closed=${m.stats.closed} openEdges=${m.stats.openEdges} vol=${m.stats.vol}`);
  ok(!m.stats.closed, 'an open mesh is reported as open');
  ok(m.stats.vol === null, 'no volume is reported for an open mesh');
  ok(m.stats.openEdges > 0 && /no volume is reported/.test(m.stats.note), 'the note says why there is no volume');
}
// 5) refusals, each with a message and no partial result
{
  let e1 = ''; try { parseStl(new ArrayBuffer(0)); } catch (e) { e1 = (e as Error).message; }
  ok(/empty/.test(e1), 'an empty file is refused');
  let e2 = ''; try { parseStl(new TextEncoder().encode('hello, this is not an STL').buffer as ArrayBuffer); } catch (e) { e2 = (e as Error).message; }
  ok(/no triangles found/.test(e2), 'a file with no triangles is refused');
  let e3 = ''; try { parseStl(new TextEncoder().encode('solid x\nfacet normal 0 0 0\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nendloop\nendfacet\nendsolid\n').buffer as ArrayBuffer); } catch (e) { e3 = (e as Error).message; }
  ok(/incomplete/.test(e3), 'a file whose vertex count is not a whole number of triangles is refused');
}
// 6) the saved-file round trip: base64 of the bytes parses back to the same numbers
{
  const bytes = binaryStl(cubeTris(20));
  const back = parseStlB64(bytesToB64(bytes));
  near(back.stats.vol as number, 8000, 1e-6, 'the base64 round trip rebuilds the same mesh volume');
  ok(b64ToBytes(bytesToB64(bytes)).byteLength === bytes.byteLength, 'the base64 round trip keeps the byte length');
}
writeFileSync('/tmp/stl-import-result.txt', log.join('\n') + '\n'); console.log(log.join('\n')); process.exit(fails ? 1 : 0);
