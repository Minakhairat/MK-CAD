import { Entity, P, circle3 } from './geometry';
import { refLabel, RefDim } from './dim-ref';
import { ppText, ppDist, endPoint, type Seg } from './dim-pts';
import { angleAtDeg, angleAnchor, angleText } from './dim-angle';
/** The measurements a dimension can be put on. */
export type DimW = 'len' | 'dia' | 'rad' | 'w' | 'h' | 'ang' | 'pp';
/** What the shape measures right now, in mm (a circle measures its diameter). */
export function dimValue(e: Entity, w: DimW, e2?: Entity): number {
  if (w === 'ang') return e.t === 'line' && e2 && e2.t === 'line' ? angleAtDeg(e, e2) : 0;
  if (e.t === 'line') return Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
  if (e.t === 'circle') return e.r * 2;
  if (e.t === 'arc') return circle3(e.a, e.b, e.m)?.r ?? 0;
  if (e.t === 'rect') return w === 'w' ? Math.abs(e.b.x - e.a.x) : Math.abs(e.b.y - e.a.y);
  return 0;
}
export const dimName = (w: DimW) => (w === 'len' ? 'Length' : w === 'dia' ? 'Diameter' : w === 'rad' ? 'Radius' : w === 'w' ? 'Width' : w === 'h' ? 'Height' : w === 'ang' ? 'Angle' : 'Distance');
/** The measurements a shape offers straight after it is drawn. */
export const primaryDims = (e: Entity): DimW[] => (e.t === 'line' ? ['len'] : e.t === 'circle' ? ['dia'] : e.t === 'arc' ? ['rad'] : e.t === 'rect' ? ['w', 'h'] : []);
/** Where the label sits by default. */
export const dimAnchor = (e: Entity, w: DimW, e2?: Entity): P => {
  if (w === 'ang') return e.t === 'line' && e2 && e2.t === 'line' ? angleAnchor(e, e2, 25) : { x: 0, y: 0 };
  if (e.t === 'line') return { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 };
  if (e.t === 'circle') return { x: e.c.x + e.r, y: e.c.y };
  if (e.t === 'arc') return { x: e.m.x, y: e.m.y };
  if (e.t === 'rect') return w === 'w' ? { x: (e.a.x + e.b.x) / 2, y: Math.max(e.a.y, e.b.y) } : { x: Math.max(e.a.x, e.b.x), y: (e.a.y + e.b.y) / 2 };
  return { x: 0, y: 0 };
};
/** The label as drawn: the measured number, the diameter or radius mark where it applies, the expression
 *  if it has one, and parentheses when the dimension only reads the shape. */
export const dimText = (d: RefDim & { e: Entity; w: DimW; x?: string; pos?: P; e2?: Entity; ea?: number; eb?: number }): string => {
  if (d.w === 'pp') return d.e2 ? ppText(ppDist(endPoint(d.e as unknown as Seg, d.ea ?? 0), endPoint(d.e2 as unknown as Seg, d.eb ?? 0)), d.ref === true) : '';
  if (d.w === 'ang') return angleText(dimValue(d.e, d.w, d.e2), d.ref === true);
  const v = dimValue(d.e, d.w);
  return refLabel((d.w === 'dia' ? '\u00D8' : d.w === 'rad' ? 'R' : '') + (+v.toFixed(3)) + (d.x ? ' = ' + d.x : ''), d.ref === true);
};
