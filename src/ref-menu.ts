/** Right-click / long-press menu for Work Plane, Work Axis, Work Point and UCS nodes of the model browser. */
export type RefKind = 'plane' | 'axis' | 'point' | 'ucs';
export type RefAct = (k: RefKind, i: number) => void;
const NAME: Record<RefKind, string> = { plane: 'Work Plane', axis: 'Work Axis', point: 'Work Point', ucs: 'UCS' };
export function installRefMenu(del: RefAct) {
  const m = document.createElement('div'); m.id = 'refctx';
  m.style.cssText = 'position:fixed;display:none;z-index:40;background:#fff;border:1px solid #34506f;border-radius:4px;padding:4px 0;font:12px sans-serif;box-shadow:0 2px 8px #0003;min-width:160px';
  document.body.append(m);
  const hide = () => { m.style.display = 'none'; };
  const open = (n: HTMLElement, k: RefKind, i: number, x: number, y: number) => {
    m.innerHTML = '';
    const rows: [string, () => void][] = [];
    if (k === 'plane') rows.push(['New Sketch on This Plane', () => n.click()]);
    rows.push([`Delete ${NAME[k]}`, () => del(k, i)]);
    for (const [label, f] of rows) {
      const b = document.createElement('button'); b.textContent = label;
      b.style.cssText = 'display:block;width:100%;text-align:left;border:0;background:#fff;padding:6px 12px;font:12px sans-serif;cursor:pointer';
      b.onclick = () => { hide(); f(); };
      b.onmouseenter = () => { b.style.background = '#e8eef6'; }; b.onmouseleave = () => { b.style.background = '#fff'; };
      m.append(b);
    }
    m.style.left = Math.max(4, Math.min(x, window.innerWidth - 200)) + 'px';
    m.style.top = Math.max(4, Math.min(y, window.innerHeight - 34 * rows.length - 12)) + 'px'; m.style.display = 'block';
  };
  addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('#refctx')) hide(); }, true);
  addEventListener('scroll', hide, true); addEventListener('resize', hide);
  return (n: HTMLElement, k: RefKind, i: number) => {
    n.addEventListener('contextmenu', (e) => { e.preventDefault(); open(n, k, i, e.clientX, e.clientY); });
    let t = 0;
    n.addEventListener('touchstart', (e) => { const p = e.touches[0]; t = window.setTimeout(() => open(n, k, i, p.clientX, p.clientY), 550); }, { passive: true });
    const clr = () => window.clearTimeout(t); n.addEventListener('touchend', clr); n.addEventListener('touchmove', clr); n.addEventListener('touchcancel', clr);
  };
}
