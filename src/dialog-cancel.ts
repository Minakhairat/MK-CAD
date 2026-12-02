/** What the feature dialog's Cancel button says. Cancel never changes the model: an edit is only applied by OK. */
export function cancelText(editing: number | null, name: string, kind: string | null): string {
  const k = kind ? kind[0].toUpperCase() + kind.slice(1) : 'Feature';
  return editing !== null ? `${k} edit cancelled. ${name}${editing + 1} is unchanged: nothing in the model was touched, and your edits to its sketch were discarded.` : `${k} cancelled. Nothing was added; your sketch is kept as the unfinished sketch.`;
}
