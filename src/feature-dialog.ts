// The Extrude / Revolve / Sweep / Loft / Coil dialog: which rows are shown, and opening it with saved values.
// The dialog's own state (kind, direction, boolean op) stays in main.ts; this module reads and writes it through deps.
export type DlgKind = 'extrude' | 'revolve' | 'sweep' | 'loft' | 'coil' | null;
export type DlgDir = 'normal' | 'flip' | 'sym' | 'asym' | 'to';
export type DlgOp = 'new' | 'join' | 'cut' | 'intersect';

export type DlgDeps = {
  $: (id: string) => HTMLElement;
  getKind: () => DlgKind;
  getDir: () => DlgDir;
  getOp: () => DlgOp;
  setKind: (k: DlgKind) => void;
  setDir: (d: DlgDir) => void;
  setOp: (o: DlgOp) => void;
  getEditing: () => number | null;
  getFeatures: () => any[];
  getPending: () => unknown;
  msg: (t: string) => void;
  fillLoftRow: (show: boolean) => boolean;
};

export function installFeatureDialog(deps: DlgDeps) {
  const { $, getKind, getDir, getOp, setKind, setDir, setOp, getEditing, getFeatures, getPending, msg, fillLoftRow } = deps;
  const kindNow = () => getKind(), dirNow = () => getDir(), opNow = () => getOp();
  const editingNow = () => getEditing(), feats = () => getFeatures();

  function sync() {
    const dlgKind = kindNow(), dlgDir = dirNow(), dlgOp = opNow();
    document.querySelectorAll<HTMLButtonElement>('#dlg [data-op]').forEach((b) => b.classList.toggle('on', b.dataset.op === dlgOp));
    document.querySelectorAll<HTMLButtonElement>('#dlg [data-dir]').forEach((b) => b.classList.toggle('on', b.dataset.dir === dlgDir));
    { const d2r = document.getElementById('d2row'); if (d2r) d2r.style.display = dlgKind === 'extrude' && dlgDir === 'asym' ? '' : 'none'; const tr = document.getElementById('thrurow'); const tc = document.getElementById('thru') as HTMLInputElement | null; const okT = dlgKind === 'extrude' && dlgOp === 'cut' && dlgDir !== 'asym' && dlgDir !== 'to'; if (tr) tr.style.display = okT ? '' : 'none'; if (tc && !okT) tc.checked = false;
      const rr = document.getElementById('rangrow'); if (rr) rr.style.display = dlgKind === 'revolve' ? '' : 'none'; const raxr = document.getElementById('raxrow'); if (raxr) raxr.style.display = dlgKind === 'revolve' ? '' : 'none'; { const dr = document.getElementById('dirrow'); if (dr) dr.style.display = dlgKind === 'loft' || dlgKind === 'coil' || dlgKind === 'revolve' || dlgKind === 'sweep' ? 'none' : ''; } { const op = document.getElementById('oprow'); if (op) op.style.display = dlgKind === 'coil' ? 'none' : ''; const cn = document.getElementById('coilnote'); if (cn) cn.style.display = dlgKind === 'coil' ? '' : 'none'; } { const dr = document.getElementById('dirrow'); if (dr) dr.style.display = dlgKind === 'revolve' || dlgKind === 'coil' ? 'none' : ''; }
      const tor = document.getElementById('torow'); if (tor) tor.style.display = dlgKind === 'extrude' && dlgDir === 'to' ? '' : 'none';
      { const dp = document.getElementById('depth'); if (dp && dp.parentElement && dlgKind) dp.parentElement.style.display = dlgKind === 'extrude' && dlgDir === 'to' ? 'none' : dlgKind === 'extrude' || dlgKind === 'coil' ? '' : 'none'; }
      const tp = document.getElementById('tprrow'); const okP = dlgKind === 'extrude' && dlgDir !== 'sym' && dlgDir !== 'asym'; if (tp) tp.style.display = okP ? '' : 'none'; const tpc = document.getElementById('tpr') as HTMLInputElement | null; if (tpc && !okP) tpc.checked = false; }
  }

  function open(kind: Exclude<DlgKind, null>, depth = 20, op: DlgOp = 'new', dir: DlgDir = 'normal') {
    setOp(kind === 'coil' ? 'new' : op); setDir(dir); sync();
    if (!getPending()) { msg('Start a 2D sketch first.'); return; }
    setKind(kind); sync(); $('dlgt').textContent = kind === 'extrude' ? 'Extrude' : kind === 'sweep' ? 'Sweep' : kind === 'loft' ? 'Loft' : kind === 'coil' ? 'Coil' : 'Revolve';
    { const cr = document.getElementById('cprow'); if (cr) cr.style.display = kind === 'coil' ? '' : 'none'; const cp = document.getElementById('cpitch') as HTMLInputElement | null; if (cp) cp.value = String(editingNow() !== null && feats()[editingNow() as number].pitch ? feats()[editingNow() as number].pitch : 5); const fc = $('depth').parentElement?.firstChild; if (fc && fc.nodeType === 3) fc.textContent = kind === 'coil' ? 'Height (mm, along the axis)' : 'Distance A (mm)'; }
    { const sr = document.getElementById('swrow'); if (sr) sr.style.display = kind === 'sweep' ? '' : 'none'; const sp = document.getElementById('swpath') as HTMLInputElement | null; if (sp && kind === 'sweep') { const ed = editingNow() !== null ? feats()[editingNow() as number]?.path : null; sp.value = ed ? ed.map((q: { u: number; w: number }) => `${q.u},${q.w}`).join('; ') : '0,20'; } }
    { const db = document.getElementById('depth2') as HTMLInputElement | null; if (db) db.value = String(editingNow() !== null ? feats()[editingNow() as number].depth2 ?? 0 : 10); const tc = document.getElementById('thru') as HTMLInputElement | null; if (tc) tc.checked = editingNow() !== null && !!feats()[editingNow() as number].thru; sync();
      const tz = document.getElementById('toz') as HTMLInputElement | null; if (tz) tz.value = String(editingNow() !== null && feats()[editingNow() as number] && feats()[editingNow() as number].to != null ? feats()[editingNow() as number].to : 20);
      const tpc = document.getElementById('tpr') as HTMLInputElement | null; const tpa = document.getElementById('tprang') as HTMLInputElement | null; if (tpc) tpc.checked = editingNow() !== null && !!feats()[editingNow() as number].taper; if (tpa) tpa.value = String(editingNow() !== null && feats()[editingNow() as number].taper ? feats()[editingNow() as number].taper : 5); }
    if (kind === 'revolve') {
      const rs = document.getElementById('raxsel') as HTMLSelectElement | null;
      if (rs) { rs.innerHTML = ''; const o0 = document.createElement('option'); o0.value = '-1'; o0.textContent = 'Vertical sketch axis (Y)'; rs.append(o0);
        const pend = (getPending() as any[]) ?? [];
        pend.forEach((en, k) => { if (en && en.t === 'line') { const o = document.createElement('option'); o.value = String(k); o.textContent = `Line ${k + 1}: (${en.a.x}, ${en.a.y}) to (${en.b.x}, ${en.b.y})`; rs.append(o); } });
        const sv = editingNow() !== null ? feats()[editingNow() as number]?.rax : undefined;
        rs.value = typeof sv === 'number' && sv >= 0 ? String(sv) : '-1'; }
    }
    const loftOK = fillLoftRow(kind === 'loft');
    ($('depth') as HTMLInputElement).value = String(depth); ($('depth').parentElement as HTMLElement).style.display = kind === 'extrude' && dir === 'to' ? 'none' : kind === 'extrude' || kind === 'coil' ? '' : 'none';
    { const dr = document.getElementById('dirrow'); if (dr) dr.style.display = kind === 'loft' || kind === 'coil' || kind === 'revolve' || kind === 'sweep' ? 'none' : ''; }
    $('dlgmsg').textContent = kind === 'loft' ? (loftOK ? 'Loft: this finished profile is section 1; section 2 is the earlier sketch you pick. Both must be closed; only the first closed shape of each is used.' : 'Loft needs an earlier sketch on the same plane and orientation at a different offset. Start a sketch on an offset plane (or a named Work Plane) and finish it first.') : kind === 'sweep' ? 'Profile: finished sketch, swept along the typed path. Straight pipe: one point, e.g. 0,20. Elbow: 0,20; 15,35. Corners are rounded. Sketch the profile around the origin; it moves with the path start.' : kind === 'coil' ? 'Coil: the sketch circle is the wire cross-section. Its centre x is the coil radius (must be larger than the wire radius), its centre y is the start height, and the axis is the vertical sketch axis. Height and pitch are typed here. A New Solid only.' : kind === 'extrude' ? 'Profile: finished sketch. Direction: +Z.' : 'The profile turns around the vertical Z axis through the origin: its X is the radius and its Y is the height along Z, so keep it at X ≥ 0. The angle is in the Revolve dialog (up to 360°). Join, Cut and Intersect work with it.';
    $('dlg').classList.add('show');
  }

  function wire() {
    document.querySelectorAll<HTMLButtonElement>('#dlg [data-op]').forEach((b) => (b.onclick = () => { setOp(b.dataset.op as DlgOp); sync(); }));
    document.querySelectorAll<HTMLButtonElement>('#dlg [data-dir]').forEach((b) => (b.onclick = () => { setDir(dirNow() === b.dataset.dir ? 'normal' : (b.dataset.dir as DlgDir)); sync(); }));
    $('extrude').onclick = () => open('extrude'); $('revolve').onclick = () => open('revolve');
    const sw = document.getElementById('sweep'); if (sw) sw.onclick = () => open('sweep');
    const cl = document.getElementById('coil'); if (cl) cl.onclick = () => open('coil');
    const lf = document.getElementById('loft'); if (lf) (lf as HTMLButtonElement).onclick = () => open('loft');
  }

  return { sync, open, wire };
}
