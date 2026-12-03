/** Inventor-style browser context menu: right-click or long-press a model browser node.
 *  The menu repeats the row's whole name at the top, so a name the pane had to shorten is still
 *  readable on a phone, where the row's hover title never shows. */
export type TreeAct = (i: number, a: 'e' | 's' | 'x' | 'd') => void;
export function installTreeMenu(act: TreeAct) {
  const m = document.createElement('div');
  m.id = 'treectx';
  m.style.cssText = 'position:fixed;display:none;z-index:40;background:#fff;border:1px solid #34506f;border-radius:4px;padding:4px 0;font:12px sans-serif;box-shadow:0 2px 8px #0003;min-width:160px';
  document.body.append(m);
  let cur = -1; let sk = false; let sup = false; let nm = '';
  const hide = () => { m.style.display = 'none'; };
  const rows = (): [string, string][] => sk
    ? [['Edit Sketch', 's'], ['Edit Feature', 'e'], [sup ? 'Unsuppress' : 'Suppress', 'x'], ['Delete Feature', 'd']]
    : [['Edit Feature', 'e'], [sup ? 'Unsuppress' : 'Suppress', 'x'], ['Delete Feature', 'd']];
  const build = () => {
    m.innerHTML = '';
    if (nm) {
      const h = document.createElement('div');
      h.id = 'treectxnm';
      h.textContent = nm;
      h.style.cssText = 'padding:4px 12px 6px;border-bottom:1px solid #dde3ec;margin-bottom:4px;font:600 12px sans-serif;color:#22364f;max-width:260px;white-space:normal;overflow-wrap:anywhere';
      m.append(h);
    }
    for (const [label, a] of rows()) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'display:block;width:100%;text-align:left;border:0;background:#fff;padding:6px 12px;font:12px sans-serif;cursor:pointer';
      b.onclick = () => { hide(); if (cur >= 0) act(cur, a as 'e' | 's' | 'x' | 'd'); };
      b.onmouseenter = () => { b.style.background = '#e8eef6'; };
      b.onmouseleave = () => { b.style.background = '#fff'; };
      m.append(b);
    }
  };
  const open = (i: number, isSk: boolean, isSup: boolean, x: number, y: number, name = '') => {
    cur = i; sk = isSk; sup = isSup; nm = name.trim(); build();
    const h = 34 * rows().length + (nm ? 30 : 0) + 12;
    m.style.left = Math.max(4, Math.min(x, window.innerWidth - 180)) + 'px';
    m.style.top = Math.max(4, Math.min(y, window.innerHeight - h)) + 'px';
    m.style.display = 'block';
  };
  addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('#treectx')) hide(); }, true);
  addEventListener('scroll', hide, true);
  addEventListener('resize', hide);
  return (n: HTMLElement, i: number, isSk: boolean, isSup: boolean, name = '') => {
    n.addEventListener('contextmenu', (e) => { e.preventDefault(); open(i, isSk, isSup, e.clientX, e.clientY, name); });
    let t = 0;
    n.addEventListener('touchstart', (e) => { const p = e.touches[0]; t = window.setTimeout(() => open(i, isSk, isSup, p.clientX, p.clientY, name), 550); }, { passive: true });
    const clr = () => { window.clearTimeout(t); };
    n.addEventListener('touchend', clr); n.addEventListener('touchmove', clr); n.addEventListener('touchcancel', clr);
  };
}
