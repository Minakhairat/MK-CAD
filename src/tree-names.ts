/**
 * Long names in the model browser end with an ellipsis instead of being cut off by the pane edge,
 * and the whole name is on the row's title so a hover shows it. The row keeps its icon and its
 * click behaviour: only the text after the icon is wrapped.
 */

/** The rules the truncation needs. A flex row will not ellipsise a bare text node, so the text gets a span. */
export const TREE_NAME_CSS = `.node>.nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`;

/** The title to put on a row: the name with runs of whitespace collapsed, or null when it is empty. */
export function titleOf(text: string): string | null {
  const t = text.replace(/\s+/g, ' ').trim();
  return t ? t : null;
}

/** Wrap the text after a row's icon so it can be ellipsised, and keep the title in step with it. */
export function nameTreeRows(root: ParentNode): number {
  let done = 0;
  for (const row of Array.from(root.querySelectorAll<HTMLElement>('.node'))) {
    let span = row.querySelector<HTMLElement>(':scope > .nm');
    if (!span) {
      const text = Array.from(row.childNodes).find((n) => n.nodeType === 3 && (n.textContent ?? '').trim());
      if (!text) continue;
      span = row.ownerDocument.createElement('span');
      span.className = 'nm';
      span.textContent = text.textContent;
      row.replaceChild(span, text);
      done++;
    }
    const t = titleOf(span.textContent ?? '');
    if (t) row.title = t; else row.removeAttribute('title');
  }
  return done;
}

/** Apply it once and keep it applied as the tree is redrawn. */
export function installTreeNames(doc: Document = document): void {
  if (!doc.getElementById('treenames')) {
    const st = doc.createElement('style');
    st.id = 'treenames';
    st.textContent = TREE_NAME_CSS;
    doc.head.appendChild(st);
  }
  const tree = doc.getElementById('tree');
  if (!tree) return;
  nameTreeRows(tree);
  new MutationObserver(() => nameTreeRows(tree)).observe(tree, { childList: true, subtree: true, characterData: true });
}
