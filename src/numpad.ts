// On a phone, every numeric field uses an in-app keypad instead of the OS keyboard, so the keyboard can never cover the
// model or a dialog. Desktop (fine pointer) is not changed. Covers fields that exist now and ones created later.
const coarse = () => window.matchMedia('(pointer: coarse)').matches;
const isNum = (t: EventTarget | null): t is HTMLInputElement => t instanceof HTMLInputElement && t.dataset.np !== '0' && (t.type === 'number' || t.dataset.np === '1');

let pad: HTMLDivElement | null = null;
let cur: HTMLInputElement | null = null;
let fresh = false;

function fire(el: HTMLInputElement, type: string) { el.dispatchEvent(new Event(type, { bubbles: true })); }

function build(): HTMLDivElement {
  const p = document.createElement('div');
  p.id = 'numpad';
  p.setAttribute('role', 'group'); p.setAttribute('aria-label', 'Number keypad');
  const keys = ['7', '8', '9', '⌫', '4', '5', '6', '±', '1', '2', '3', '.', '0', 'Done'];
  p.innerHTML = keys.map((k) => `<button type="button" data-k="${k}"${k === 'Done' ? ' class="done"' : ''}>${k}</button>`).join('');
  // keep focus on the field: pressing a key must not blur it
  p.addEventListener('pointerdown', (e) => e.preventDefault());
  p.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => press(b.dataset.k || '')));
  document.body.append(p);
  return p;
}

function press(k: string) {
  const el = cur; if (!el) return;
  let v = el.value;
  if (k === 'Done') { close(); return; }
  if (k === '⌫') { fresh = false; v = v.slice(0, -1); }
  else if (k === '±') v = v.startsWith('-') ? v.slice(1) : '-' + v;
  else if (k === '.') { if (fresh) v = ''; fresh = false; if (!v.includes('.')) v = (v === '' || v === '-' ? v + '0' : v) + '.'; }
  else { v = (fresh ? '' : v) + k; fresh = false; }
  el.value = v; fire(el, 'input');
}

function open(el: HTMLInputElement) {
  // a number input drops a trailing "." from its value, so the field is a text field with no OS keyboard
  if (el.type === 'number') { el.dataset.np = '1'; el.type = 'text'; }
  el.readOnly = true; el.inputMode = 'none';
  cur = el; fresh = true;
  if (!pad) pad = build();
  pad.style.display = 'grid';
  document.body.classList.add('padopen');
  window.dispatchEvent(new Event('resize')); // the dialogs refit: they now have to end above the keypad
  requestAnimationFrame(() => {
    if (!pad || !cur) return;
    const top = pad.getBoundingClientRect().top;
    const r = cur.getBoundingClientRect();
    if (r.bottom > top - 8) cur.scrollIntoView({ block: 'center' });
    const r2 = cur.getBoundingClientRect();
    if (r2.bottom > top - 8) { const dlg = cur.closest('[id$="dlg"]') as HTMLElement | null; if (dlg) dlg.scrollTop += r2.bottom - (top - 8); }
  });
}

function close() {
  if (cur) { const el = cur; cur = null; const n = parseFloat(el.value); if (el.value.trim() !== '' && !isFinite(n)) el.value = ''; else if (el.value.endsWith('.')) el.value = String(n); fire(el, 'change'); }
  if (pad) pad.style.display = 'none';
  document.body.classList.remove('padopen');
  window.dispatchEvent(new Event('resize')); // the keypad is gone: the dialogs may use the room again
}

/** Wire the keypad to every numeric field in the page, including ones created later. No effect on a mouse. */
export function setupNumpad(): void {
  if (!coarse()) return;
  document.addEventListener('focusin', (e) => { if (isNum(e.target)) { if (cur && cur !== e.target) close(); open(e.target); } });
  // tapping anywhere that is not a field or the keypad closes it, and commits the value
  document.addEventListener('pointerdown', (e) => { const t = e.target as Element; if (cur && !t.closest('#numpad') && t !== cur) { cur.blur(); close(); } }, true);
}

/** Test and debug hook: which numeric fields are in the page right now. */
export function numberFields(): { id: string; keypad: boolean }[] {
  return Array.from(document.querySelectorAll<HTMLInputElement>("input")).filter((i) => i.type === 'number' || i.dataset.np === '1').map((i) => ({ id: i.id || i.className || '(dynamic)', keypad: true }));
}
