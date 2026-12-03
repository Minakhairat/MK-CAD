/**
 * Keeps every floating dialog inside the window: the title and the button row stay where they are
 * and the body between them scrolls, so OK and Cancel are reachable however short the window is.
 *
 * Nothing here knows any tool by name: a dialog is any element with a direct <h5> title, so a
 * dialog added later is covered without touching this file. The dialog's own display is never
 * touched, so the app's show and hide rules keep working exactly as they did.
 */

/** End index (exclusive) of the <div> that starts at `from`, counting nested <div> tags. */
function divEnd(html: string, from: number): number {
  const re = /<div\b|<\/div>/g;
  re.lastIndex = from;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (m[0] === '</div>') { depth--; if (depth === 0) return m.index + m[0].length; }
    else depth++;
  }
  return html.length;
}

/** Opening tags of the elements directly inside the div that opens at `start` and closes by `end`. */
export function directChildTags(html: string, start: number, end: number): string[] {
  const out: string[] = [];
  const re = /<(\/?)([a-zA-Z0-9]+)\b[^>]*?(\/?)>/g;
  re.lastIndex = start;
  let depth = 1;
  const voidTag = /^(br|img|input|hr|meta|link|source)$/i;
  for (let m = re.exec(html); m && m.index < end; m = re.exec(html)) {
    if (m[1]) { depth--; if (depth === 0) break; continue; }
    if (depth === 1) out.push(m[0]);
    if (!m[3] && !voidTag.test(m[2])) depth++;
  }
  return out;
}

/** Ids of the floating dialogs in a page's markup: each one has its own <h5> title. */
export function dialogIdsInHtml(html: string): string[] {
  const out: string[] = [];
  const open = /<div id="([A-Za-z0-9_-]+)"[^>]*>/g;
  for (let m = open.exec(html); m; m = open.exec(html)) {
    const kids = directChildTags(html, m.index + m[0].length, divEnd(html, m.index));
    if (kids.some((k) => /^<h5\b/.test(k)) && kids.length > 1) out.push(m[1]);
  }
  return out;
}

/**
 * The height the scrolling body may take: the window below the dialog's own top, minus the title,
 * the button row and a margin so the bottom border stays on screen.
 */
export function bodyMaxHeight(viewportH: number, dialogTop: number, headerH: number, footerH: number, margin = 12): number {
  return Math.max(80, Math.round(viewportH - dialogTop - headerH - footerH - margin));
}

/**
 * Cap every dialog's body to the window and let it scroll. Safe to call twice.
 * Returns the ids it fitted.
 */
export function installDialogFit(doc: Document = document): string[] {
  const view = doc.defaultView;
  if (!view || doc.getElementById('dlgfit')) return [];
  const mark = doc.createElement('style');
  mark.id = 'dlgfit';
  mark.textContent = '.dlgfit-body{overflow:auto;overscroll-behavior:contain}';
  doc.head.appendChild(mark);

  const dialogs = Array.from(doc.querySelectorAll<HTMLElement>('div')).filter((d) => d.querySelector(':scope > h5') && d.children.length > 1);
  const ids: string[] = [];
  const fits: Array<() => void> = [];
  for (const d of dialogs) {
    if (d.id) ids.push(d.id);
    const head = Array.from(d.children).find((c) => c.tagName === 'H5') as HTMLElement | undefined;
    const foot = Array.from(d.children).find((c) => c.classList.contains('ok')) as HTMLElement | undefined;
    const body = Array.from(d.children).find((c) => c !== head && c !== foot) as HTMLElement | undefined;
    if (!body) continue;
    body.classList.add('dlgfit-body');
    const fit = () => {
      if (view.getComputedStyle(d).display === 'none') return;
      const top = d.getBoundingClientRect().top;
      const h = (head ? head.offsetHeight : 0) + (foot ? foot.offsetHeight : 0);
      body.style.maxHeight = `${bodyMaxHeight(view.innerHeight, top, h, 0)}px`;
      body.scrollTop = 0;
    };
    fits.push(fit);
    new MutationObserver(fit).observe(d, { attributes: true, attributeFilter: ['class', 'style'] });
    new MutationObserver(fit).observe(body, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    fit();
  }
  view.addEventListener('resize', () => fits.forEach((f) => f()));
  return ids;
}
