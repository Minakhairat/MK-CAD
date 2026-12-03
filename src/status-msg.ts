/**
 * What the status bar says when a command is chosen.
 * A click that leaves the previous message on screen reads as if the click did nothing, so every
 * command speaks for itself: the tool that was picked, or the dialog that was cancelled.
 */

/** The name a tool button shows. The glyph text inside the button's icon is not part of it: the
 *  Dimension icon carries "4.0" and the radius icon an "R", and those must never reach the message. */
export function labelOf(parts: { tag: string; nodeType: number; text: string | null }[]): string {
  return parts
    .filter((p) => (p.nodeType === 3 ? true : p.tag.toLowerCase() !== 'svg'))
    .map((p) => p.text ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The message a sketch tool leaves: its own name, and its tooltip when the button has one. */
export function toolMessage(label: string, title: string | null | undefined): string {
  const name = (label ?? '').replace(/\s+/g, ' ').trim();
  const t = (title ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return name ? `${name} tool selected.` : 'Tool selected.';
  // Most tooltips open with the tool's own name; then the tooltip already reads as the whole message.
  if (name && t.toLowerCase().startsWith(name.toLowerCase())) return /[.!?]$/.test(t) ? t : `${t}.`;
  return `${name ? name + ' tool selected. ' : ''}${/[.!?]$/.test(t) ? t : t + '.'}`;
}

/** The feature dialog's Cancel. It never changes the model, and the message says so. */
export function modCancelText(kind: string | null, editing: number | null, name: string): string {
  const k = kind ? kind[0].toUpperCase() + kind.slice(1) : 'Feature';
  if (editing !== null) return `${k} edit cancelled. ${name}${editing + 1} is unchanged: nothing in the model was touched.`;
  return `${k} cancelled. Nothing was added. The model is unchanged.`;
}

/** The message a feature dialog leaves when it opens: the model is untouched until OK. */
export function dialogOpenText(title: string): string {
  const t = (title ?? '').replace(/\s+/g, ' ').trim() || 'Feature';
  return `${t} dialog open. Set the values and press OK, or Cancel to leave the model as it is.`;
}

/** What Save says when the file was written in full. */
export const saveOk = (): string => 'Saved part.cadlite.json. Your browser puts it in its download location.';
/** What Save says when the sketch on screen could not be packed, so its dimensions and constraints are not in the file.
 *  Save must never report a clean save while part of the work was left out. */
export const saveSketchNotPacked = (): string => 'Saved part.cadlite.json, but the sketch you have open could not be written with its dimensions and constraints, so the file holds its shapes only. Keep this page open: the dimensions are still on screen, but they are not in the file.';
/** Appended to the "Opened:" line when a reload left an unfinished sketch in the document. */
export const keptSketchNote = (): string => ' An unfinished sketch is kept: continue it with Start 2D Sketch.';
/** What the tree calls the sketch that is drawn but not yet used by a feature. */
export const pendingSketchLabel = (hasSrc: boolean): string => (hasSrc ? 'Unfinished sketch (kept from last time)' : 'Sketch (not used yet)');

/** What Save says. Save must never report a clean save while the sketch's dimensions and constraints were left out:
 *  the file would hold the shapes only, and the user would find out later. */
export const saveText = (o: { sketchMode: boolean; shapes: number; src: unknown; detail: number }): string =>
  o.sketchMode && o.shapes > 0 && !o.src && o.detail > 0 ? saveSketchNotPacked() : saveOk();

/** The message a New Part leaves. */
export const newDocText = (): string => 'New part started. The previous model is gone from this browser; Open a saved file to get it back.';

/** The Draft dialog's explanation. */
export const draftTip = (): string => 'Tilts the side faces by this angle. The bottom face of each solid stays where it is (neutral plane), so a positive angle leans the walls inward toward the top and a negative one outward. Faces: All flat side faces tilts every one; Picked faces tilts only the faces you click in the 3D view. Curved side faces are left alone; the kernel fails above 50°.';

/** Deleting one dimension: what the box asks for, what it says when there is nothing to delete, and what it says after. */
export const dimDeleteAsk = (): string => 'Double-click a dimension first, then press Delete.';
export const dimDeleteNone = (): string => 'There is no dimension here to delete.';
export const dimDeleteDone = (name: string): string => `${name} deleted. The shape is free again. Undo brings it back.`;
