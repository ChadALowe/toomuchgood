// The springy weapons (the jelly stick and the string of sausages): a rigid grip with a chain of links that bend on springs.
// Each link is pulled by how the stick is being moved, so swings whip, stops wobble and it sags a little under gravity.
import * as THREE from 'three';

const START = .10;                              // where the first joint sits, in the stick's own units
const MAX_ACC = 60;                             // cap on the accelerations used, so a camera snap can't tie it in a knot
// Each kind of springy weapon: how long, how stiff, and how it's shaped.
//   STIFF/DAMP: spring strength and damping, PUSH: how strongly motion bends it, LIMIT: most any one joint can bend (radians)
const KINDS = {
  jelly: { LINKS: 7, LEN: .10, STIFF: 560, DAMP: 6.2, PUSH: 1.7, SAG: .55, LIMIT: .20,
    // pure black and glossy, with a wide dome on the end
    material: new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: .14, metalness: 0, clearcoat: 1, clearcoatRoughness: .08 }),
    profile(len) {
      const R0 = .031, R1 = .042, RH = .068, DOME = .055, LIP = .03, TOP = START + len, yb = TOP - DOME - LIP, body = 35, rings = [[START - .03, R0]];
      for (let i = 0; i <= body; i++) rings.push([START + (yb - START)*i/body, R0 + (R1 - R0)*i/body]);
      for (let k = 1; k <= 5; k++) { const t = k/5; rings.push([yb + LIP*t, R1 + (RH - R1)*Math.sin(t*Math.PI/2)]); } // the head flares out from the stick
      for (let k = 1; k <= 8; k++) { const t = k/8*Math.PI/2; rings.push([TOP - DOME + DOME*Math.sin(t), Math.max(RH*Math.cos(t), .0005)]); } // then a dome on top
      return rings;
    } },
  // a string of sausages: pinched at every joint, floppier than the stick, closed off at the end
  sausage: { LINKS: 8, LEN: .115, STIFF: 330, DAMP: 4.6, PUSH: 2.5, SAG: .8, LIMIT: .36,
    material: new THREE.MeshStandardMaterial({ color: 0xc65b4b, roughness: .38, metalness: 0 }),
    profile(len) {
      const R = .052, rings = [[START - .03, .03]], per = 14, n = Math.round(len/.115);
      for (let i = 0; i < n*per; i++) {
        const u = (i + .5)/per % 1, last = i >= (n - 1)*per, r = R*(.55 + .45*Math.pow(Math.sin(Math.PI*u), .5));
        rings.push([START + (i + .5)/per*.115, last && u > .5 ? R*Math.pow(Math.sin(Math.PI*u), .5)*(1 - (u - .5)*.2) : r]);
      }
      rings.push([START + len, .001]);
      return rings;
    } },
};

// One continuous tube, skinned to the joints so it bends smoothly instead of looking like separate beads.
function buildTube(K) {
  const SIDES = 20, LINKS = K.LINKS, LEN = K.LEN, rings = K.profile(LINKS*LEN);
  const pos = [], idx = [], si = [], sw = [];
  rings.forEach(([y, r]) => {
    const u = (y - START)/LEN;                         // 0 at the first joint, LINKS - 1 at the last
    const a = Math.min(Math.max(Math.floor(u), 0), LINKS - 1), t = u <= 0 || u >= LINKS - 1 ? 0 : u - a; // between joint a and a + 1
    for (let k = 0; k < SIDES; k++) {
      const th = k/SIDES*Math.PI*2; pos.push(Math.cos(th)*r, y, Math.sin(th)*r);
      if (a >= LINKS - 1) si.push(LINKS - 1, 0, 0, 0), sw.push(1, 0, 0, 0); else si.push(a, a + 1, 0, 0), sw.push(1 - t, t, 0, 0);
    }
  });
  for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < SIDES; k++) {
    const a = r*SIDES + k, b = r*SIDES + (k + 1)%SIDES, c = (r + 1)*SIDES + (k + 1)%SIDES, d = (r + 1)*SIDES + k;
    idx.push(a, d, b, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const clamp01 = x => Math.min(Math.max(x, 0), 1);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function createJelly(obj, protos, camera, kind = 'jelly') {
  const K = KINDS[kind], { LINKS, LEN, STIFF, DAMP, PUSH, SAG, LIMIT } = K;
  const joints = [];                          // joints[i].node is a bone; its parent is the previous bone
  const rig = new THREE.Group(), bones = [];
  for (let i = 0; i < LINKS; i++) {
    const bone = new THREE.Bone(); bone.position.set(0, i === 0 ? START : LEN, 0);
    (i ? bones[i - 1] : rig).add(bone); bones.push(bone);
    joints.push({ node: bone, ax: 0, az: 0, vx: 0, vz: 0, p: V(), v: V(), ready: false });
  }
  const tube = new THREE.SkinnedMesh(buildTube(K), K.material);
  tube.castShadow = tube.receiveShadow = true; tube.frustumCulled = false;
  rig.add(tube); rig.updateMatrixWorld(true);
  tube.bind(new THREE.Skeleton(bones));
  obj.add(rig);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), s = V(), pos = V();
  const point = V(), vel = V(), acc = V(), f = V(), g = V(0, -9.8 * SAG, 0);

  let wasHeld = false;
  function straighten() { for (const j of joints) { j.ax = j.az = j.vx = j.vz = 0; j.node.rotation.set(0, 0, 0); j.ready = false; } }

  // held: the stick is in the first-person hand, whose own space sits at the camera
  function update(dt, held) {
    if (!(dt > 1e-4)) return;
    dt = Math.min(dt, 1/20);
    if (held !== wasHeld) { wasHeld = held; for (const j of joints) j.ready = false; } // changing space: don't read that as a jump
    obj.updateWorldMatrix(true, false);
    M.copy(obj.matrixWorld); if (held) M.premultiply(camera.matrixWorld);
    M.decompose(pos, q, s); qi.copy(q).invert();
    const n = 2 + Math.ceil(dt/.006), h = dt/n;
    joints.forEach((j, i) => {
      // where this joint would be if the stick were rigid: its accelerations are the stick's own motion
      point.set(0, START + i*LEN, 0).multiply(s).applyQuaternion(q).add(pos);
      if (j.ready && point.distanceToSquared(j.p) < 4) {
        vel.copy(point).sub(j.p).divideScalar(dt);
        acc.copy(vel).sub(j.v).divideScalar(dt);
        if (acc.length() > MAX_ACC) acc.setLength(MAX_ACC);
        j.acc = (j.acc ?? V()).lerp(acc, .6);         // a little smoothing, frames aren't perfectly even
        j.v.copy(vel);
      } else { j.v.set(0, 0, 0); (j.acc ??= V()).set(0, 0, 0); }
      j.p.copy(point); j.ready = true;
      f.copy(g).sub(j.acc).applyQuaternion(qi);          // the push the link feels, in the stick's own directions
      const w = .55 + .45*(LINKS - i)/LINKS;             // links near the grip carry more stick, so they feel more
      for (let k = 0; k < n; k++) {
        // the stick points along y; bending about x tips it towards +z, about z tips it towards -x
        j.vx += (PUSH*w*f.z - STIFF*j.ax - DAMP*j.vx)*h;
        j.vz += (-PUSH*w*f.x - STIFF*j.az - DAMP*j.vz)*h;
        j.ax += j.vx*h; j.az += j.vz*h;
        if (Math.abs(j.ax) > LIMIT) { j.ax = Math.sign(j.ax)*LIMIT; j.vx *= -.25; }
        if (Math.abs(j.az) > LIMIT) { j.az = Math.sign(j.az)*LIMIT; j.vz *= -.25; }
      }
      j.node.rotation.set(j.ax, 0, j.az);
    });
  }
  return { update, straighten, joints };
}
