/** Where a floating value box should sit: near the click, but never hanging off the bottom of the
 *  window. On a phone the box is tall (it carries the number keypad), so the click point can leave
 *  its last row below the screen; this slides it up until the whole box fits. */
export function boxTop(top: number, height: number, viewportH: number, margin = 6): number {
  const lo = margin, hi = Math.max(lo, viewportH - height - margin);
  return Math.round(Math.min(Math.max(lo, top), hi));
}
