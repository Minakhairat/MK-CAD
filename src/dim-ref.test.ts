import { isRefDim, drivingDims, heldByDrivingDim, refLabel } from './dim-ref';
let bad = 0;
const ok = (c: boolean, m: string) => { if (c) console.log('PASS ' + m); else { bad++; console.error('FAIL ' + m); } };
ok(isRefDim({ ref: true }) === true, 'a dimension marked ref is a reference dimension');
ok(isRefDim({}) === false, 'a dimension with no flag drives');
ok(isRefDim({ ref: undefined }) === false, 'an explicit undefined flag still drives');
const a = { ref: true as const }, b = {}, c = { ref: true as const }, d = {};
ok(drivingDims([a, b, c, d]).length === 2, 'drivingDims keeps only the driving ones');
ok(drivingDims([a, b, c, d])[0] === b && drivingDims([a, b, c, d])[1] === d, 'drivingDims keeps order and identity');
ok(heldByDrivingDim([{ e: 'L1', ref: true as const }], 'L1') === false, 'a reference dimension does not hold its entity');
ok(heldByDrivingDim([{ e: 'L1' }], 'L2') === false, 'a dimension on another entity holds nothing here');
const dims = [{ e: 'L1', ref: true as const }, { e: 'L2' }];
ok(heldByDrivingDim(dims, 'L1') === false, 'L1 is only referenced, so it is free');
ok(heldByDrivingDim(dims, 'L2') === true, 'L2 is held by a driving dimension');
ok(refLabel('60.000', true) === '(60.000)', 'a reference label is in parentheses');
ok(refLabel('60.000', false) === '60.000', 'a driving label is bare');
ok(refLabel('R6.000 = w*2', true) === '(R6.000 = w*2)', 'an expression label is parenthesised whole');
if (bad) { console.error(bad + ' dim-ref assertion(s) failed'); process.exit(1); }
console.log('dim-ref tests passed');
