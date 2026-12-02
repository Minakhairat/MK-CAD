// OBJ import tests: a cube written the way other programs write OBJ (o/g/usemtl lines, f v/vt/vn, a 4-corner face,
// a negative index), plus the refusals.
import { parseObj } from './obj-import';
const log: string[] = []; let fails = 0;
const near = (a: number, b: number, tol: number, m: string) => { const ok = Math.abs(a - b) <= tol; log.push(`${ok ? 'PASS' : 'FAIL'} ${m} got=${a} want=${b}`); if (!ok) fails++; };
const ok = (c: boolean, m: string) => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };

// A 10 mm cube, 8 vertices, six 4-corner faces (the usual OBJ way to write a box), with the extra lines a real file has.
const cube = `# exported by some other program
mtllib cube.mtl
o Cube
v 0 0 0
v 10 0 0
v 10 10 0
v 0 10 0
v 0 0 10
v 10 0 10
v 10 10 10
v 0 10 10
vt 0 0
vn 0 0 1
usemtl steel
s off
g top
f 1/1/1 2/1/1 3/1/1 4/1/1
f 5/1/1 8/1/1 7/1/1 6/1/1
f 1/1/1 5/1/1 6/1/1 2/1/1
f 2/1/1 6/1/1 7/1/1 3/1/1
f 3/1/1 7/1/1 8/1/1 4/1/1
f -8/1/1 -5/1/1 -1/1/1 -4/1/1
`;
{
  const m = parseObj(cube);
  ok(m.stats.tris === 12, 'six 4-corner faces become 12 triangles');
  ok(m.stats.closed, 'the cube reads as a closed mesh');
  near(m.stats.vol as number, 1000, 1e-4, 'the cube encloses 1000 mm3');
  near(m.stats.area, 600, 1e-4, 'the cube surface is 600 mm2');
  ok(JSON.stringify(m.stats.min) === '[0,0,0]' && JSON.stringify(m.stats.max) === '[10,10,10]', 'the cube keeps its 0..10 coordinates');
  ok(m.positions.length === 12 * 9, 'the triangles come out as 12 x 3 corners');
}
{ // a single triangle with negative indices and no normal or texture: 3 vertices, 1 face
  const m = parseObj('v 0 0 0\nv 10 0 0\nv 0 10 0\nf -3 -2 -1\n');
  ok(m.stats.tris === 1, 'a triangle with negative indices reads as one triangle');
  ok(!m.stats.closed && m.stats.vol === null, 'one triangle is an open mesh with no volume');
  near(m.stats.area, 50, 1e-6, 'its area is 50 mm2');
}
{ // vertices with a 4th number (w) are accepted; the first three are the position
  const m = parseObj('v 0 0 0 1\nv 10 0 0 1\nv 0 10 0 1\nf 1 2 3\n');
  near(m.stats.area, 50, 1e-6, 'a vertex with a w value still reads its x y z');
}
const bad = (t: string, want: RegExp, m: string) => { let e = ''; try { parseObj(t); } catch (er) { e = (er as Error).message; } ok(want.test(e), m + (e ? ` (${e.slice(0, 60)})` : ' (no error)')); };
bad('', /empty/, 'an empty file is refused');
bad('v 0 0 0\nv 1 0 0\n', /no face lines/, 'vertices with no faces are refused');
bad('o thing\n# nothing\n', /no vertex lines/, 'a file with no vertices is refused');
bad('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 9\n', /refers to a vertex the file does not have/, 'a face pointing past the last vertex is refused');
bad('v 0 0 0\nv 1 0 0\nf 1 2\n', /fewer than 3 corners/, 'a 2-corner face is refused');
bad('v 0 0 x\nv 1 0 0\nv 0 1 0\nf 1 2 3\n', /vertex line has a number that cannot be read/, 'a vertex with a non-number is refused');
bad('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 a\n', /index that cannot be read/, 'a face with a non-number index is refused');

console.log(log.join('\n'));
if (fails) { console.error(`${fails} FAIL`); process.exit(1); }
console.log('obj-import tests passed');
