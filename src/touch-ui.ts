// Touch UI for a phone: an in-app number keypad for the dimension box, so the OS keyboard never covers the model, and
// the one-line gesture hint. Nothing here changes typing on a desktop: the keypad only appears on a coarse pointer.
import { setupNumpad } from './numpad';
const coarse = () => window.matchMedia('(pointer: coarse)').matches;

/** Wire the keypad buttons to the dimension field. On a touch device the field is read-only, so no OS keyboard opens. */
export function setupTouch(input: HTMLInputElement): void {
  setupNumpad();
  // On a phone the Model browser slides over the dialogs. A dialog that opens from it (Edit Feature) must not stay hidden behind it.
  const drawer = document.getElementById('browser');
  const dlgs = ['dlg', 'mdlg', 'xdlg', 'wadlg'].map((i) => document.getElementById(i)).filter((e): e is HTMLElement => !!e);
  const mo = new MutationObserver(() => { if (window.innerWidth <= 800 && drawer && drawer.classList.contains('open') && dlgs.some((d) => d.classList.contains('show'))) drawer.classList.remove('open'); });
  dlgs.forEach((d) => mo.observe(d, { attributes: true, attributeFilter: ['class'] }));
  const pad = document.getElementById('keypad');
  if (!pad) return;
  if (coarse()) { input.readOnly = true; input.inputMode = 'none'; pad.style.display = 'grid'; }
  let fresh = false; // the box opens with a value selected, so the first digit must replace it, not append
  input.addEventListener('focus', () => { fresh = true; });
  input.addEventListener('select', () => { fresh = true; });
  pad.querySelectorAll<HTMLButtonElement>('button').forEach((k) => (k.onclick = () => {
    const v = k.dataset.k || '';
    if (v === 'bs') { fresh = false; input.value = input.value.slice(0, -1); }
    else if (v === '±') input.value = input.value.startsWith('-') ? input.value.slice(1) : '-' + input.value;
    else { input.value = (fresh ? '' : input.value) + v; fresh = false; }
  }));
}

/** The gesture line under the canvas: what one finger and two fingers do in this mode. */
export function setTouchHint(mode: string): void {
  const el = document.getElementById('ghint');
  if (!el) return;
  el.textContent = mode === 'sketch'
    ? 'One finger: draw or pick · two fingers: pinch to zoom, drag to pan'
    : 'One finger: orbit · two fingers: pinch to zoom, drag to pan';
}

// Typing in the exact-size boxes scrolls the ribbon to the far right so the boxes stay visible. Once the shape is placed or the sketch ends, bring the tools back into view instead of leaving a half-cut group on the left.
document.addEventListener('click', (e) => {
  const t = e.target as Element | null;
  if (!t || !t.closest || !t.closest('#addnum, #finish, #cancelsk')) return;
  setTimeout(() => { const r = document.getElementById('ribbon'); if (r) r.scrollLeft = 0; }, 30);
});
