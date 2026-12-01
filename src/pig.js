// The pig's skeleton is a set of joint points. Animations place the points; the ragdoll simulates them.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const REST = { P: V(0,.90,0), B: V(0,.85,-.19), W: V(0,1.07,0), C: V(0,1.36,0), H: V(0,1.575,0), T: V(0,1.74,0) };
for (const [s, n] of [[1,'L'], [-1,'R']]) Object.assign(REST, {
  ['hip'+n]: V(s*.168,.89,0), ['sh'+n]: V(s*.282,1.31,0), ['el'+n]: V(s*.42,1.095,0), ['wr'+n]: V(s*.50,.86,.022),
  ['kn'+n]: V(s*.183,.50,0), ['an'+n]: V(s*.188,.17,0), ['to'+n]: V(s*.188,.07,.17) });
export const NAMES = Object.keys(REST);
const RADIUS = { P:.19, B:.13, W:.21, C:.15, H:.17, T:.09, hip:.16, sh:.11, el:.085, wr:.065, kn:.11, an:.10, to:.065 };
export const PIG_RIG = { REST, radius: RADIUS, arm: null };

// the gorilla shares her legs but has a broader chest and much longer arms
const APE_REST = {};
for (const n of NAMES) APE_REST[n] = REST[n].clone();
APE_REST.W.y = 1.09; APE_REST.C.y = 1.42; APE_REST.H.y = 1.62; APE_REST.T.y = 1.82;
for (const [s, n] of [[1,'L'], [-1,'R']]) {
  APE_REST['sh'+n].set(s*.36, 1.35, 0); APE_REST['el'+n].set(s*.52, 1.07, 0); APE_REST['wr'+n].set(s*.60, .76, .04);
}
export const APE_RIG = { REST: APE_REST, arm: 1.2,
  radius: { ...RADIUS, W:.24, C:.21, H:.19, sh:.14, el:.11, wr:.085, kn:.12, an:.10 } };
const radiusOf = (rig, n) => rig.radius[n] ?? rig.radius[n.slice(0, -1)];
const len = (rig, a, b) => rig.REST[a].distanceTo(rig.REST[b]);

// Two-bone inverse kinematics: returns [middle joint, end joint].
function ik(a, target, l1, l2, pole) {
  const d = target.clone().sub(a);
  const dist = THREE.MathUtils.clamp(d.length(), Math.abs(l1 - l2) + .01, l1 + l2 - .002);
  const dir = d.normalize();
  const along = (l1*l1 - l2*l2 + dist*dist) / (2*dist);
  const h = Math.sqrt(Math.max(l1*l1 - along*along, 0));
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return [a.clone().addScaledVector(dir, along).addScaledVector(side, h), a.clone().addScaledVector(dir, dist)];
}

// Build a full pose from a few controls, in the pig's local space (she faces +Z).
export function makePose({ rig = PIG_RIG, hipY = .88, hipZ = 0, lean = .03, twist = 0, headPitch = 0, hands, feet, kneePole, elbowPole, rawHands = false } = {}) {
  const J = {};
  const R = rig.REST, lowerSpine = R.W.y - R.P.y, upperSpine = R.C.y - R.P.y, shX = R.shL.x, shDrop = R.C.y - R.shL.y;
  J.P = V(0, hipY, hipZ);
  const spine = (y, z = 0, x = 0) => V(x, y*Math.cos(lean) - z*Math.sin(lean), y*Math.sin(lean) + z*Math.cos(lean));
  const turn = v => v.applyAxisAngle(V(0,1,0), twist);
  J.B = J.P.clone().add(V(0, -.05, -.19));
  J.W = J.P.clone().add(spine(lowerSpine));
  J.C = J.P.clone().add(spine(upperSpine));
  const neck = V(0, Math.cos(lean*.4 + headPitch), Math.sin(lean*.4 + headPitch));
  J.H = J.C.clone().addScaledVector(neck, R.H.y - R.C.y);
  J.T = J.C.clone().addScaledVector(neck, R.T.y - R.C.y);
  for (const [s, n] of [[1,'L'], [-1,'R']]) {
    J['hip'+n] = J.P.clone().add(V(s*.168, -.01, 0));
    J['sh'+n] = J.C.clone().add(turn(spine(-shDrop, 0, s*shX)));
    const foot = feet?.[n] ?? V(s*.20, .17, 0);
    const [kn, an] = ik(J['hip'+n], foot, len(rig,'hipL','knL'), len(rig,'knL','anL'), kneePole ?? V(s*.12, 0, 1));
    J['kn'+n] = kn; J['an'+n] = an;
    J['to'+n] = an.clone().add(V(0, -.10, .17));
    let hand = hands?.[n] ?? V(s*.50, .84, .05);
    // reuse the pig's arm animations on longer arms by scaling them out from the shoulder
    if (rig.arm && !rawHands) hand = hand.clone().sub(V(s*.282, 1.31, 0)).multiplyScalar(rig.arm).add(V(s*shX, R.shL.y, 0));
    const [el, wr] = ik(J['sh'+n], hand, len(rig,'shL','elL'), len(rig,'elL','wrL'), elbowPole?.[n] ?? V(s*.8, -.1, -.6));
    J['el'+n] = el; J['wr'+n] = wr;
  }
  return J;
}

export function blendPose(a, b, t) {
  const J = {};
  for (const n of NAMES) J[n] = a[n].clone().lerp(b[n], t);
  return J;
}

// ---------- ragdoll (position-based / Verlet) ----------
const LINKS = [];
const rigid = list => { for (let i = 0; i < list.length; i++) for (let j = i+1; j < list.length; j++) LINKS.push([list[i], list[j], 1, 0]); };
rigid(['P','B','hipL','hipR','W']);
rigid(['C','shL','shR','W']);
for (const [a, b, k] of [['P','C',.25], ['hipL','shL',.12], ['hipR','shR',.12], ['hipL','shR',.12], ['hipR','shL',.12]]) LINKS.push([a,b,k,0]);
LINKS.push(['C','H',1,0], ['H','T',1,0], ['C','T',.35,0], ['shL','H',.12,0], ['shR','H',.12,0], ['W','H',.08,0]);
for (const n of ['L','R']) {
  for (const [a, b] of [['sh','el'], ['el','wr'], ['hip','kn'], ['kn','an'], ['an','to']]) LINKS.push([a+n, b+n, 1, 0]);
  LINKS.push(['kn'+n, 'to'+n, .5, 0]);
  // minimum distances stop limbs folding flat or passing through the body (mode 1)
  LINKS.push(['sh'+n,'wr'+n,1,1,.22], ['hip'+n,'an'+n,1,1,.38], ['wr'+n,'W',1,1,.26], ['el'+n,'W',1,1,.25],
             ['kn'+n,'C',1,1,.42], ['an'+n,'P',1,1,.34], ['H','kn'+n,1,1,.34]);
}
LINKS.push(['knL','knR',1,1,.22], ['anL','anR',1,1,.2]);

export class Ragdoll {
  constructor(rig = PIG_RIG) { this.rig = rig; this.pos = {}; this.prev = {}; this.energy = 0; this.scale = 1; this.pins = null; }
  start(pose, velocity) {
    for (const n of NAMES) {
      this.pos[n] = pose[n].clone();
      this.prev[n] = pose[n].clone().addScaledVector(velocity?.[n] ?? V(), -1/120);
    }
    this.acc = 0;
  }
  push(point, impulse, spread = .6) {
    for (const n of NAMES) {
      const w = Math.exp(-this.pos[n].distanceToSquared(point) / (spread*spread));
      this.prev[n].addScaledVector(impulse, -(0.3 + w) / 120);
    }
  }
  step(dt, world) {
    this.acc = Math.min(this.acc + dt, .1);
    const h = 1/120;
    while (this.acc >= h) {
      this.acc -= h;
      this.energy = 0;
      for (const n of NAMES) {
        const p = this.pos[n], q = this.prev[n];
        const vel = p.clone().sub(q).multiplyScalar(.995);
        if (vel.length() > .12) vel.setLength(.12);
        this.energy += vel.lengthSq();
        q.copy(p); p.add(vel); p.y -= 11 * (world.gravity ?? 1) * (this.pins ? .35 : 1) * h * h;
      }
      for (const pin of this.pins ?? []) this.pos[pin.n].lerp(pin.target, pin.k);
      for (let it = 0; it < 8; it++) {
        for (const [a, b, k, mode, min] of LINKS) {
          const pa = this.pos[a], pb = this.pos[b];
          const d = pb.clone().sub(pa); const L = d.length() || 1e-4;
          const target = (mode ? min : len(this.rig, a, b)) * this.scale;
          if (mode && L >= target) continue;
          d.multiplyScalar((L - target) / L * .5 * k);
          pa.add(d); pb.sub(d);
        }
        for (const n of NAMES) world.collidePoint(this.pos[n], this.prev[n], radiusOf(this.rig, n) * this.scale);
      }
    }
  }
}

// ---------- drawing the Blender parts onto the joints ----------
const basis = (x, y) => {
  const yy = y.clone().normalize();
  const xx = x.clone().addScaledVector(yy, -x.dot(yy)).normalize();
  const zz = xx.clone().cross(yy);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, yy, zz));
};
const aim = (REST, parent, restA, restB, a, b) => {
  const from = REST[restB].clone().sub(REST[restA]).normalize().applyQuaternion(parent);
  return new THREE.Quaternion().setFromUnitVectors(from, b.clone().sub(a).normalize()).multiply(parent);
};

export class PigBody {
  constructor(gltfScene, scene, rootName = 'PigWoman', rig = PIG_RIG) {
    this.rig = rig; this.parts = {}; this.scale = 1;
    const meshes = [];
    gltfScene.updateMatrixWorld(true);
    const root = gltfScene.getObjectByName(rootName);
    for (const child of [...root.children]) meshes.push(child);
    for (const o of meshes) {
      this.parts[o.name] = { obj: o, origin: o.position.clone() };
      o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
      scene.add(o);
    }
    this.hairSwing = V(); this.hairVel = V(); this.lastHead = null; this.clock = 0;
  }
  place(name, q, J, joint) {
    const p = this.parts[name];
    p.obj.quaternion.copy(q);
    p.obj.position.copy(p.origin).sub(this.rig.REST[joint]).multiplyScalar(this.scale).applyQuaternion(q).add(J[joint]);
    p.obj.scale.setScalar(this.scale);
  }
  apply(J, headYaw, dt) {
    const REST = this.rig.REST;
    this.clock += dt;
    const hipsQ = basis(J.hipL.clone().sub(J.hipR), J.W.clone().sub(J.P));
    const chestQ = basis(J.shL.clone().sub(J.shR), J.C.clone().sub(J.W));
    this.place('hips', hipsQ, J, 'P');
    this.place('torso', chestQ, J, 'W');
    this.place('neck', chestQ, J, 'C');
    const up = J.H.clone().sub(J.C).normalize();
    const headQ = basis(V(1,0,0).applyQuaternion(chestQ), up);
    headQ.premultiply(new THREE.Quaternion().setFromAxisAngle(up, headYaw));
    this.place('head', headQ, J, 'C');
    // hair: a damped spring that trails behind the head
    if (this.lastHead && dt > 0) {
      const move = J.H.clone().sub(this.lastHead).divideScalar(dt).clampLength(0, 6).applyQuaternion(headQ.clone().invert());
      this.hairVel.addScaledVector(move, -dt * 3.2);
    }
    this.lastHead = J.H.clone();
    this.hairVel.addScaledVector(this.hairSwing, -90 * dt).multiplyScalar(Math.exp(-7 * dt));
    this.hairSwing.addScaledVector(this.hairVel, dt).clampLength(0, .4);
    const swing = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      THREE.MathUtils.clamp(-this.hairSwing.z, -.12, .35), 0, THREE.MathUtils.clamp(this.hairSwing.x, -.22, .22)));
    for (const name of ['hair', 'ear_L', 'ear_R', 'bobble']) {
      const p = this.parts[name];
      if (!p) continue;
      const offset = p.origin.clone().sub(REST.C).multiplyScalar(this.scale).applyQuaternion(headQ).add(J.C);
      p.obj.scale.setScalar(this.scale);
      const q = headQ.clone();
      if (name === 'hair') q.multiply(swing);
      else if (name === 'bobble') q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-this.hairSwing.z*1.8, 0, this.hairSwing.x*1.8)));
      else q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0,0,1), (name === 'ear_L' ? 1 : -1) * (this.hairSwing.y*.8 + Math.max(0, Math.sin(this.clock*2.3)-.93)*2)));
      p.obj.position.copy(offset); p.obj.quaternion.copy(q);
    }
    for (const n of ['L','R']) {
      const ua = aim(REST, chestQ, 'sh'+n, 'el'+n, J['sh'+n], J['el'+n]);
      const fa = aim(REST, ua, 'el'+n, 'wr'+n, J['el'+n], J['wr'+n]);
      this.place('upperarm_'+n, ua, J, 'sh'+n);
      this.place('forearm_'+n, fa, J, 'el'+n);
      this.place('hand_'+n, fa, J, 'wr'+n);
      const th = aim(REST, hipsQ, 'hip'+n, 'kn'+n, J['hip'+n], J['kn'+n]);
      const sn = aim(REST, th, 'kn'+n, 'an'+n, J['kn'+n], J['an'+n]);
      const ft = aim(REST, sn, 'an'+n, 'to'+n, J['an'+n], J['to'+n]);
      this.place('thigh_'+n, th, J, 'hip'+n);
      this.place('shin_'+n, sn, J, 'kn'+n);
      this.place('foot_'+n, ft, J, 'an'+n);
    }
    this.headQ = headQ; this.hipsQ = hipsQ;
  }
}
