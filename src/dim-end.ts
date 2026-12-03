/**
 * Which end of a line a length dimension drives.
 * A line drawn as part of a filleted corner has one end joined to the arc. Growing the line from
 * that end drags the arc end with it and changes the arc's radius, so the dimension has to drive
 * the free end and leave the joined one where it is.
 */
export type LineEnd = 'a' | 'b';

/** The end to move: the free one. Null when both ends are joined, so no end can move without breaking an arc. */
export function dimMovingEnd(joinedA: boolean, joinedB: boolean): LineEnd | null {
  if (joinedA && joinedB) return null;
  if (joinedB) return 'a';
  return 'b';
}
