// Save As: download the part under a name the user types. A browser decides where the file goes, so the app says what it did, not where.
const EXT = '.cadlite.json';
/** A safe file name from what the user typed, or null when nothing usable is left. The .cadlite.json ending is always added once. */
export function fileNameFrom(raw: string | null): string | null {
  if (raw === null) return null;
  let s = raw.trim().replace(/\.cadlite\.json$/i, '').replace(/\.json$/i, '');
  s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').replace(/[. ]+$/, '').trim();
  if (!s || /^_+$/.test(s)) return null;
  return Array.from(s).slice(0, 80).join('') + EXT;
}
export function setupSaveAs(btn: HTMLElement | null, serialize: () => string, say: (m: string) => void): void {
  if (!btn) return;
  btn.onclick = () => {
    const raw = window.prompt('Save As: file name (the ' + EXT + ' ending is added for you)', 'part');
    if (raw === null) { say('Save As cancelled: nothing was saved.'); return; }
    const name = fileNameFrom(raw);
    if (!name) { say('Save As: that name has no usable letters or digits, so nothing was saved. Type a name such as bracket.'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([serialize()], { type: 'application/json' })); a.download = name; a.click();
    say(`Saved ${name}. Your browser puts it in its download location, and may ask where.`);
  };
}
