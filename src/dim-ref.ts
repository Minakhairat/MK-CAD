/** A reference (driven) dimension reads the sketch and never changes it.
 *  Inventor draws a driven dimension in parentheses, so the label itself says "read only". */
export type RefDim = { ref?: true };
export const isRefDim = (d: RefDim): boolean => d.ref === true;
/** The dimensions that may drive geometry: everything except the reference ones. */
export const drivingDims = <T extends RefDim>(dims: T[]): T[] => dims.filter((d) => !isRefDim(d));
/** True when a DRIVING dimension holds this entity. A reference dimension holds nothing,
 *  so it must not stop the shape being moved, filleted or re-dimensioned. */
export const heldByDrivingDim = (dims: Array<RefDim & { e: unknown }>, e: unknown): boolean =>
  dims.some((d) => d.e === e && !isRefDim(d));
/** The label text: parentheses mean "this number reads the shape, it does not set it". */
export const refLabel = (text: string, ref: boolean): string => (ref ? '(' + text + ')' : text);
