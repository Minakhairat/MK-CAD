import * as THREE from 'three';
type Ax = { d: 'X' | 'Y' | 'Z'; x: number; y: number; z: number };
type Pt = { x: number; y: number; z: number };
/** Work axes, work points and UCS markers drawn in the 3D view (reference geometry; no feature consumes them). */
export function drawWorkRefs(group: THREE.Group, axes: Ax[], points: Pt[], ucs: Pt[]): void {
  axes.forEach((a) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1000, 8), new THREE.MeshBasicMaterial({ color: 0xc2185b }));
    if (a.d === 'X') m.rotation.z = Math.PI / 2; else if (a.d === 'Z') m.rotation.x = Math.PI / 2;
    m.position.set(a.x, a.y, a.z); m.userData.wax = true; group.add(m);
  });
  points.forEach((q) => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(1.5), new THREE.MeshBasicMaterial({ color: 0xe8a33a })); m.position.set(q.x, q.y, q.z); m.userData.wpt = true; group.add(m); });
  ucs.forEach((u) => {
    const L = 12;
    const arms: [number, number, number, number][] = [[L, 0, 0, 0xd32f2f], [0, L, 0, 0x2e7d32], [0, 0, L, 0x1565c0]];
    arms.forEach(([dx, dy, dz, c]) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, L, 8), new THREE.MeshBasicMaterial({ color: c }));
      if (dx) m.rotation.z = Math.PI / 2; else if (dz) m.rotation.x = Math.PI / 2;
      m.position.set(u.x + dx / 2, u.y + dy / 2, u.z + dz / 2); m.userData.ucs = true; group.add(m);
    });
    const o = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb300 })); o.position.set(u.x, u.y, u.z); o.userData.ucs = true; group.add(o);
  });
}
