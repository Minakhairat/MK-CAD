// Physical properties card rules: no invented density, mesh bodies are not applicable, failures are visible, numbers are right.
import { physView, massKg, boxOfPositions, type Material } from './phys-card';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string) => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const near = (a: number, b: number, tol: number, m: string) => ok(Math.abs(a - b) <= tol, `${m} got=${a} want=${b}`);
const mats: Material[] = [['Generic (placeholder, not a real material)', 1.0, 'placeholder'], ['Steel AISI 1018', 7.87, 'MatWeb AISI 1018']];

ok(massKg(1000, mats, 0) === null, 'placeholder material gives no mass');
near(massKg(1000, mats, 1) as number, 0.00787, 1e-12, '1000 mm3 of 7.87 g/cm3 is 0.00787 kg');
near(massKg(40 * 30 * 20, mats, 1) as number, 0.188880, 1e-9, '40x30x20 block of steel is 0.18888 kg');

const solid = { bodies: 1, vol: 24000, area: 5200, cg: { x: 20, y: 15, z: 10 }, exact: true, bbox: { min: [0, 0, 0] as [number, number, number], max: [40, 30, 20] as [number, number, number] } };
const noMat = physView(solid, mats, 0);
ok(/Mass: <b>not set<\/b>/.test(noMat) && !/ kg/.test(noMat), 'no material: mass says not set and shows no kg figure');
ok(/24000\.00 mm/.test(noMat) && /5200\.00 mm/.test(noMat), 'volume and area still shown without a material');
ok(/size <b>40\.000 \u00D7 30\.000 \u00D7 20\.000<\/b>/.test(noMat) && /mm/.test(noMat), 'bounding box size in mm');
ok(/measured by the geometry kernel/.test(noMat) && !/Approximate/.test(noMat), 'exact solid is labelled exact, with no approximate disclaimer');
const steel = physView(solid, mats, 1);
ok(/Mass: <b>0\.18888 kg<\/b>/.test(steel) && /7\.87 g\/cm/.test(steel) && /MatWeb AISI 1018/.test(steel), 'with steel: mass 0.18888 kg, the density and its source named');

const mesh = physView({ bodies: 1, mesh: true, bbox: { min: [0, 0, 0], max: [10, 10, 10] } }, mats, 1);
ok(/not applicable/.test(mesh) && !/ kg/.test(mesh) && !/Volume: /.test(mesh) && !/Surface area/.test(mesh), 'mesh body: not applicable, no mass, volume or area');
ok(/size <b>10\.000 \u00D7 10\.000 \u00D7 10\.000/.test(mesh) && /mesh vertices/.test(mesh), 'mesh body still gets its bounding box');

const approx = physView({ bodies: 2, vol: 100, area: 10, cg: null, exact: false }, mats, 0);
ok(/Approximate/.test(approx) && !/measured by the geometry kernel/.test(approx), 'mesh-measured numbers are labelled approximate');
ok(/1 of 2 bodies could not be measured/.test(physView({ ...solid, bodies: 2, failed: 1 }, mats, 0)), 'a body the kernel could not measure is stated');
ok(/No solid in the part yet/.test(physView({ bodies: 0 }, mats, 1)), 'empty part says so');
const b = boxOfPositions([[0, 0, 0, 5, -2, 3], [1, 9, 1]]);
ok(!!b && b.min[1] === -2 && b.max[1] === 9 && b.max[0] === 5 && b.min[2] === 0 && b.max[2] === 3, 'box of positions');
ok(boxOfPositions([]) === null, 'no points gives no box');
console.log(log.join('\n')); console.log(fails ? `FAIL: ${fails}` : 'phys-card tests passed'); process.exit(fails ? 1 : 0);
