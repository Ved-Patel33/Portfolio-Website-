// An original single-engine fighter, built from code. Nose points to -Z, up is +Y, units are metres.
import * as T from '../vendor/three.min.js';

const { sign, abs, cos, sin, pow, PI } = Math;
export const NOZZLE_Z = 7.55;

// Skin a closed tube through a list of cross-sections.
// [z, halfWidth, top, bottom, centreY, topExponent, bottomExponent]
function loft(sections, around = 40) {
  const pos = [], idx = [];
  for (const [z, w, top, bot, cy, nt, nb] of sections) {
    for (let i = 0; i < around; i++) {
      const a = (i / around) * PI * 2, c = cos(a), s = sin(a), n = s >= 0 ? nt : nb;
      pos.push(w * sign(c) * pow(abs(c), 2 / n), cy + (s >= 0 ? top : bot) * sign(s) * pow(abs(s), 2 / n), z);
    }
  }
  for (let r = 0; r < sections.length - 1; r++)
    for (let i = 0; i < around; i++) {
      const a = r * around + i, b = r * around + ((i + 1) % around), c = a + around, d = b + around;
      idx.push(a, c, b, b, c, d);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// Catmull-Rom resample so a few hand-placed sections give a smooth body.
function smooth(rows, steps = 5) {
  const out = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const p0 = rows[Math.max(0, i - 1)], p1 = rows[i], p2 = rows[i + 1], p3 = rows[Math.min(rows.length - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push(p1.map((_, j) => j === 0 ? p1[0] + (p2[0] - p1[0]) * t :
        0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t)));
    }
  }
  out.push(rows.at(-1));
  return out;
}

// A slice of a tapered lifting surface: s0..s1 along the span, c0..c1 along the chord.
function foil(root, tip, thick, s0, s1, c0, c1) {
  const chord = [0, .04, .14, .32, .55, .78, 1].map(t => c0 + (c1 - c0) * t);
  const half = c => thick * 1.9 * pow(c, .55) * (1 - c) + .006;
  const pos = [], idx = [], up = new T.Vector3(tip.y - root.y, -(tip.x - root.x), 0).normalize().multiplyScalar(-1);
  const ring = chord.length * 2;
  for (const s of [s0, s1]) {
    const x = root.x + (tip.x - root.x) * s, y = root.y + (tip.y - root.y) * s;
    const le = root.le + (tip.le - root.le) * s, te = root.te + (tip.te - root.te) * s, len = te - le;
    for (const side of [1, -1]) for (const c of side > 0 ? chord : [...chord].reverse()) {
      const h = half(c) * len * side;
      pos.push(x + up.x * h, y + up.y * h, le + c * len);
    }
  }
  for (let i = 0; i < ring; i++) { const j = (i + 1) % ring; idx.push(i, j, i + ring, j, j + ring, i + ring); }
  for (const o of [0, ring]) for (let i = 1; i < ring - 1; i++) idx.push(o, o + i, o + i + 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const mirror = g => { const m = g.clone(); m.scale(-1, 1, 1); return m; };

export function buildJet() {
  const jet = new T.Group();
  const skin = new T.MeshStandardMaterial({ color: 0x7d878f, metalness: .35, roughness: .5, side: T.DoubleSide });
  const skinDark = new T.MeshStandardMaterial({ color: 0x59636b, metalness: .4, roughness: .55, side: T.DoubleSide });
  const glass = new T.MeshStandardMaterial({ color: 0x0d1418, metalness: .9, roughness: .12, side: T.DoubleSide });
  const black = new T.MeshStandardMaterial({ color: 0x07090b, metalness: .2, roughness: .9, side: T.DoubleSide });
  const line = new T.LineBasicMaterial({ color: 0x10181f, transparent: true, opacity: .38 });

  const add = (geo, mat, { crease = .55, edges = 28, parent = jet } = {}) => {
    const m = new T.Mesh(T.toCreasedNormals(geo, crease), mat);
    parent.add(m);
    if (edges) m.add(new T.LineSegments(new T.EdgesGeometry(geo, edges), line));
    return m;
  };

  // Fuselage
  const body = smooth([
    [-8.1, .02, .02, .02, -.12, 1.6, 1.6],
    [-7.3, .36, .22, .2, -.09, 1.5, 1.6],
    [-6.1, .72, .42, .38, -.04, 1.45, 1.7],
    [-4.6, 1.02, .58, .56, 0, 1.45, 1.9],
    [-3.1, 1.22, .72, .68, .02, 1.5, 2.4],
    [-1.2, 1.55, .88, .74, .02, 1.6, 2.8],
    [1.2, 1.62, .9, .74, .02, 1.7, 2.8],
    [3.6, 1.36, .84, .72, .02, 1.8, 2.5],
    [5.4, 1.08, .82, .76, 0, 2, 2.1],
    [6.7, .93, .88, .88, 0, 2, 2]
  ]);
  add(loft(body), skin, { edges: 34 });

  // Panel seams
  const seams = [];
  for (const target of [-6.6, -3.9, -2.2, -.4, 1.7, 3.3, 4.8, 6.2]) {
    const r = body.reduce((a, b) => abs(b[0] - target) < abs(a[0] - target) ? b : a);
    const g = loft([r, r], 48).attributes.position;
    for (let i = 0; i < 48; i++) for (const k of [i, (i + 1) % 48]) seams.push(g.getX(k) * 1.003, g.getY(k) * 1.003, g.getZ(k));
  }
  const seamGeo = new T.BufferGeometry();
  seamGeo.setAttribute('position', new T.Float32BufferAttribute(seams, 3));
  jet.add(new T.LineSegments(seamGeo, line));

  // Canopy and the spine behind it
  add(loft(smooth([[-6.05, .03, .03, .1, .3, 2, 2], [-5.3, .36, .4, .2, .34, 2, 2], [-4.3, .47, .62, .2, .4, 2, 2], [-3.3, .42, .52, .2, .48, 2, 2], [-2.4, .26, .3, .2, .56, 2, 2]], 6), 32), glass, { edges: 0, crease: 1 });
  add(loft(smooth([[-3.2, .3, .34, .2, .52, 2, 2], [-2, .42, .42, .2, .56, 2, 2], [.6, .46, .4, .2, .54, 2, 2], [3.4, .34, .3, .2, .56, 2, 2], [5.6, .08, .1, .1, .7, 2, 2]]), 24), skin, { edges: 0, crease: 1 });

  // Side intakes, swept lips
  const intake = [[-3.35, .02, 0], [-2.6, .3, 0], [-1, .42, 0], [1.2, .36, 0], [3, .1, 0]];
  const duct = new T.BufferGeometry(), dp = [], di = [];
  intake.forEach(([z, out]) => {
    const top = .3, bot = -.6, x = z < -2.8 ? 1.12 : z < 0 ? 1.3 : 1.35;
    dp.push(x - .2, top, z + (z < -3 ? .5 : 0), x + out + .28, top - .1, z + (z < -3 ? .25 : 0), x + out + .1, bot, z + (z < -3 ? .75 : 0), x - .3, bot - .08, z + (z < -3 ? .95 : 0));
  });
  for (let r = 0; r < intake.length - 1; r++) for (let i = 0; i < 4; i++) { const a = r * 4 + i, b = r * 4 + (i + 1) % 4; di.push(a, a + 4, b, b, a + 4, b + 4); }
  duct.setAttribute('position', new T.Float32BufferAttribute(dp, 3)); duct.setIndex(di);
  const mouth = new T.BufferGeometry();
  mouth.setAttribute('position', new T.Float32BufferAttribute(dp.slice(0, 12).map((v, i) => i % 3 === 2 ? v + .06 : v), 3)); mouth.setIndex([0, 1, 2, 0, 2, 3]);
  for (const f of [g => g, mirror]) { add(f(duct), skin, { crease: .3 }); add(f(mouth), black, { edges: 0 }); }

  // Lifting surfaces; the ailerons and stabilators move
  const surf = { ail: [], stab: [] };
  const wr = { x: 1.3, y: .02, le: -2.1, te: 4.5 }, wt = { x: 5.55, y: -.06, le: 2.25, te: 3.75 };
  const at = (s, c) => { const le = wr.le + (wt.le - wr.le) * s, te = wr.te + (wt.te - wr.te) * s; return new T.Vector3(wr.x + (wt.x - wr.x) * s, wr.y + (wt.y - wr.y) * s, le + (te - le) * c); };
  for (const m of [1, -1]) {
    const f = m > 0 ? g => g : mirror;
    for (const [s0, s1, c1] of [[0, .3, 1], [.3, .88, .77], [.88, 1, 1]]) add(f(foil(wr, wt, .028, s0, s1, 0, c1)), skin, { edges: 40 });
    const hinge = new T.Group(), a = at(.3, .78), b = at(.88, .78);
    hinge.position.set(a.x * m, a.y, a.z);
    const g = f(foil(wr, wt, .028, .305, .875, .785, 1)); g.translate(-a.x * m, -a.y, -a.z);
    add(g, skinDark, { edges: 40, parent: hinge });
    jet.add(hinge);
    surf.ail.push({ hinge, axis: new T.Vector3((b.x - a.x) * m, b.y - a.y, b.z - a.z).normalize(), dir: m });

    const st = new T.Group(); st.position.set(1.0 * m, -.02, 6.5);
    const sg = f(foil({ x: 1.0, y: -.02, le: 5.1, te: 7.7 }, { x: 3.35, y: -.06, le: 7.2, te: 8.25 }, .026, 0, 1, 0, 1)); sg.translate(-1.0 * m, .02, -6.5);
    add(sg, skin, { edges: 40, parent: st }); jet.add(st); surf.stab.push({ hinge: st, dir: m });

    add(f(foil({ x: .98, y: .45, le: 3.2, te: 6.5 }, { x: 1.95, y: 2.75, le: 5.6, te: 6.85 }, .026, 0, .99, 0, 1)), skin, { edges: 40 });
  }

  // Nozzle petals around the engine
  const petals = 15, pg = [];
  for (let i = 0; i < petals; i++) {
    const a0 = (i + .05) / petals * PI * 2, a1 = (i + .95) / petals * PI * 2, am = (a0 + a1) / 2, p = [];
    const pt = (a, r, z) => p.push(cos(a) * r, sin(a) * r, z);
    pt(a0, .93, 6.62); pt(a1, .93, 6.62); pt(a1, .86, 7.62); pt(am, .84, 7.86); pt(a0, .86, 7.62);
    pt(a0, .86, 6.62); pt(a1, .86, 6.62); pt(a1, .8, 7.6); pt(am, .79, 7.84); pt(a0, .8, 7.6);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex([0, 1, 2, 0, 2, 4, 4, 2, 3, 5, 7, 6, 5, 9, 7, 9, 8, 7, 0, 4, 9, 0, 9, 5, 1, 6, 7, 1, 7, 2, 4, 3, 8, 4, 8, 9, 3, 2, 7, 3, 7, 8]);
    pg.push(g);
  }
  const petalMat = new T.MeshStandardMaterial({ color: 0x4a4f53, metalness: .85, roughness: .38, side: T.DoubleSide });
  add(T.mergeGeometries(pg), petalMat, { crease: .2, edges: 30 });

  jet.add(new T.Mesh(new T.CylinderGeometry(.815, .85, 1.0, 64, 1, true).rotateX(PI / 2).translate(0, 0, 7.05), black));

  const q = new T.Object3D();
  return {
    group: jet, line,
    deflect(roll, pitch = 0) {
      for (const s of surf.ail) { q.quaternion.setFromAxisAngle(s.axis, roll * .5); s.hinge.quaternion.copy(q.quaternion); }
      for (const s of surf.stab) s.hinge.rotation.x = pitch * .35 - roll * s.dir * .18;
    }
  };
}
