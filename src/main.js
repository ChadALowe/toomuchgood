import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NAMES, makePose, blendPose, Ragdoll, PigBody, PIG_RIG, APE_RIG } from './pig.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ease = t => { t = clamp(t, 0, 1); return t*t*(3 - 2*t); };
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random()*(b - a);

// ---------- sound (synthesised, so there are no audio files) ----------
let ac = null, muted = false;
function tone(f0, f1, dur, type = 'square', vol = .15, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
function noise(dur, freq, vol = .25) {
  if (!ac || muted) return;
  const n = Math.floor(ac.sampleRate*dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random()*2 - 1) * (1 - i/n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(ac.destination); s.start();
}
const SFX = {
  oink: () => { tone(230, 120, .13, 'sawtooth', .2); tone(260, 130, .18, 'sawtooth', .2, .17); },
  squeal: () => tone(500, 950, .28, 'sawtooth', .13),
  thud: () => { noise(.18, 420, .5); tone(120, 50, .15, 'sine', .3); },
  clang: () => { tone(620, 590, .6, 'triangle', .22); tone(931, 905, .45, 'square', .07); noise(.06, 3000); },
  squeak: () => { tone(900, 1700, .1, 'square', .1); tone(1700, 800, .16, 'square', .1, .1); },
  boing: () => tone(140, 620, .35, 'sine', .35),
  slap: () => { noise(.09, 2600, .5); },
  smash: () => { noise(.3, 5000, .35); tone(1800, 500, .12, 'triangle', .1); },
  whoosh: () => noise(.2, 900, .13),
  ring: () => { for (let i = 0; i < 3; i++) tone(1318, 1318, .07, 'sine', .08, i*.12); },
  grunt: () => { tone(110, 75, .16, 'sawtooth', .25); tone(125, 80, .2, 'sawtooth', .25, .19); },
  roar: () => { tone(150, 65, .55, 'sawtooth', .3); noise(.5, 500, .35); },
  chest: () => { for (let i = 0; i < 6; i++) tone(130, 70, .07, 'sine', .35, i*.11); },
  ouch: () => tone(190, 90, .22, 'sawtooth', .2),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .25, 'square', .1, i*.14)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, f, .3, 'triangle', .18, i*.2)),
};

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!window.__TEST });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9ed3f0);
const camera = new THREE.PerspectiveCamera(72, 1, .05, 60); camera.rotation.order = 'YXZ';
const handScene = new THREE.Scene(), handCam = new THREE.PerspectiveCamera(55, 1, .02, 10);
for (const s of [scene, handScene]) {
  s.add(new THREE.HemisphereLight(0xf4f6ff, 0x8a735c, 1.7));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6); sun.position.set(2.5, 6, 3);
  if (s === scene) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
    Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 16 });
  }
  s.add(sun);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); camera.aspect = handCam.aspect = w/h; camera.updateProjectionMatrix(); handCam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const load = b64 => new Promise((ok, no) => {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  new GLTFLoader().parse(u.buffer, '', ok, no);
});
const [pigFile, propFile, apeFile] = await Promise.all([load(PIG_GLB), load(PROPS_GLB), load(APE_GLB)]);
const protos = {};
for (const o of [...propFile.scene.children]) { o.position.set(0,0,0); o.rotation.set(0,0,0); protos[o.name] = o; }
function prop(name, x = 0, y = 0, z = 0, yaw = 0, parent = scene) {
  const o = protos[name].clone(); o.position.set(x, y, z); o.rotation.set(0, yaw, 0);
  o.traverse(m => { if (m.isMesh) { m.castShadow = name !== 'room'; m.receiveShadow = true; } });
  parent.add(o); return o;
}

// ---------- the office ----------
prop('room');
prop('desk', -1.2, 0, -2.2, -Math.PI/2);
prop('monitor_a', -1.04, .772, -1.80, -1.98);
prop('monitor_b', -1.04, .772, -2.60, -1.16);
prop('keyboard', -1.43, .773, -2.2, -Math.PI/2);
prop('mouse', -1.43, .773, -1.85, -Math.PI/2);
prop('desk', 1.5, 0, -1.8, Math.PI/2);
prop('monitor_a', 1.34, .772, -2.28, 1.20);
prop('monitor_b', 1.30, .772, -1.30, 1.95);
prop('keyboard', 1.74, .773, -1.80, Math.PI/2);
prop('mouse', 1.74, .773, -2.16, Math.PI/2);
prop('banana', 1.62, .79, -1.24, .6);
prop('rack', -4.94, 0, .7, Math.PI/2);
prop('table', 4.2, 0, .5, -Math.PI/2);
prop('cabinet', 4.55, 0, -3.9, 0);
prop('armchair', 2.2, 0, -3.95, 0);
prop('cooler', -4.55, 0, -4.1, .5);
prop('clock', 0, 2.35, -4.49, 0);
prop('plant', -.6, .15, -4.2, 0);
prop('plant', 4.55, 1.38, -3.9, 1);

const BOXES = [ // x0, x1, z0, z1, height
  [-1.63, -.77, -3.15, -1.25, .775], [1.07, 1.93, -2.75, -.85, .775], [3.87, 4.53, -.35, 1.35, .75], [4.23, 4.9, -4.25, -3.55, 1.24],
  [1.70, 2.70, -4.4, -3.55, .6], [-4.9, -4.3, -4.4, -3.85, .96],
];
const SOLIDS = [ ...BOXES.slice(2),
  [1.07, 1.93, -2.75, -.85, .775, .715], [1.15, 1.85, -2.66, -2.26, .715, .33], [1.11, 1.15, -2.66, -.94, .715, .35],
  [-1.63, -.77, -3.15, -1.25, .775, .715],   // desk top
  [-1.55, -.85, -1.74, -1.34, .715, .33],    // drawer unit
  [-.85, -.81, -3.06, -1.34, .715, .35],     // back panel
];
const world = {
  collidePoint(p, prev, r) {
    const touch = (axis, value) => {
      p[axis] = value;
      if (axis === 'y') { prev.x = lerp(prev.x, p.x, .18); prev.z = lerp(prev.z, p.z, .18); }
      else prev[axis] = value;
    };
    if (p.y < r) touch('y', r);
    if (p.x < -4.93 + r) touch('x', -4.93 + r); if (p.x > 4.93 - r) touch('x', 4.93 - r);
    if (p.z < -4.43 + r) touch('z', -4.43 + r); if (p.z > 4.43 - r) touch('z', 4.43 - r);
    const s = r*.7;
    for (const [x0, x1, z0, z1, h, y0 = -1] of SOLIDS) {
      if (p.x <= x0 - s || p.x >= x1 + s || p.z <= z0 - s || p.z >= z1 + s || p.y >= h + s || p.y <= y0 - s) continue;
      const faces = [['x', x0 - s, p.x - x0 + s], ['x', x1 + s, x1 + s - p.x], ['z', z0 - s, p.z - z0 + s], ['z', z1 + s, z1 + s - p.z], ['y', h + s, h + s - p.y]];
      if (y0 > 0) faces.push(['y', y0 - s, p.y - y0 + s]);
      const out = faces.sort((a, b) => a[2] - b[2])[0];
      touch(out[0], out[1]);
    }
  },
  walk(p, r) { // keep a standing body out of walls and furniture
    p.x = clamp(p.x, -4.9 + r, 4.9 - r); p.z = clamp(p.z, -4.4 + r, 4.4 - r);
    for (const [x0, x1, z0, z1] of BOXES) {
      const cx = clamp(p.x, x0, x1), cz = clamp(p.z, z0, z1);
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d > 1e-5) { if (d < r) { p.x = cx + dx/d*r; p.z = cz + dz/d*r; } }
      else {
        const o = [[x0 - r - p.x, 0], [x1 + r - p.x, 0], [0, z0 - r - p.z], [0, z1 + r - p.z]]
          .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
        p.x += o[0]; p.z += o[1];
      }
    }
  },
  blocked(a, b, r) {
    for (let i = 1; i < 20; i++) {
      const x = lerp(a.x, b.x, i/20), z = lerp(a.z, b.z, i/20);
      if (BOXES.some(([x0, x1, z0, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r)) return true;
    }
    return false;
  },
  waypoint(a, b) { // walk round furniture by way of a corner
    if (!this.blocked(a, b, .3)) return b;
    let best = b, score = 1e9;
    for (const [x0, x1, z0, z1] of BOXES) for (const x of [x0 - .5, x1 + .5]) for (const z of [z0 - .5, z1 + .5]) {
      const c = V(x, 0, z);
      if (Math.abs(x) > 4.5 || Math.abs(z) > 4.05 || a.distanceTo(c) < .15 || this.blocked(a, c, .3)) continue;
      const s = Math.hypot(a.x - x, a.z - z) + Math.hypot(b.x - x, b.z - z) + (this.blocked(c, b, .3) ? 1.5 : 0);
      if (s < score) { score = s; best = c; }
    }
    return best;
  },
};

// ---------- items ----------
const THROW = {
  mug: { label: 'Coffee mug', dmg: 8, knock: .45, r: .09, sound: 'smash', smash: true },
  stapler: { label: 'Stapler', dmg: 6, knock: .25, r: .09, sound: 'thud', speed: 1.15 },
  throw_keyboard: { label: 'Keyboard', dmg: 9, knock: .5, r: .17, sound: 'slap', keys: true },
  chicken: { label: 'Rubber chicken', dmg: 5, knock: .3, r: .13, sound: 'squeak', bounce: .75 },
  plant: { label: 'Pot plant', dmg: 18, knock: 1.15, r: .17, sound: 'thud', speed: .7 },
};
const MELEE = {
  pan: { label: 'Frying pan', dmg: 14, knock: .65, time: .55, reach: 2.0, sound: 'clang', force: 3.2 },
  bat: { label: 'Foam bat', dmg: 8, knock: .35, time: .36, reach: 2.2, sound: 'thud', force: 2.4 },
  fish: { label: 'Giant fish', dmg: 13, knock: .75, time: .8, reach: 2.25, sound: 'slap', force: 3.8 },
  hammer: { label: 'Inflatable hammer', dmg: 10, knock: 1.2, time: .85, reach: 2.2, sound: 'boing', force: 6.5 },
};
const items = [];
function addItem(type, x, y, z, yaw = 0, roll = 0) {
  const melee = !!MELEE[type];
  const obj = prop(type, x, y, z, yaw); obj.rotation.z = roll;
  const it = { type, melee, def: melee ? MELEE[type] : THROW[type], obj, home: { p: V(x, y, z), q: obj.quaternion.clone() },
    state: 'home', vel: V(), spin: V(), t: 0 };
  items.push(it); return it;
}
['pan','bat','fish','hammer'].forEach((n, i) => addItem(n, -4.78, [1.42, 1.25, 1.22, 1.28][i], .7 + [1.5, .5, -.5, -1.5][i], Math.PI/2));
addItem('mug', 4.1, .815, -.18, 2.2); addItem('stapler', 4.08, .79, .12, 1.2);
addItem('throw_keyboard', 4.12, .78, .52, -Math.PI/2); addItem('chicken', 4.12, .885, .94, -Math.PI/2);
addItem('plant', 4.14, .90, 1.23); addItem('mug', -1.28, .84, -1.45, .8);
addItem('chicken', -.1, .13, 3.0, 2.4); addItem('plant', 2.0, .15, 3.9);
function resetItem(it) {
  it.state = 'home'; it.obj.visible = true; it.obj.position.copy(it.home.p); it.obj.quaternion.copy(it.home.q);
  it.obj.scale.setScalar(1); it.vel.set(0,0,0);
  if (it.obj.parent !== scene) scene.add(it.obj);
}

const debris = [];
function burst(name, pos, n, speed, life = 3) {
  for (let i = 0; i < n; i++) {
    const o = prop(name, pos.x, pos.y, pos.z, rand(0, 6));
    debris.push({ o, v: V(rand(-1,1), rand(.2,1.4), rand(-1,1)).multiplyScalar(speed), spin: V(rand(-9,9), rand(-9,9), rand(-9,9)), life });
  }
}
const starGeo = new THREE.OctahedronGeometry(.045, 0), starMat = new THREE.MeshBasicMaterial({ color: 0xffd93b });
const sparks = [];
function spark(pos) {
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(starGeo, starMat); m.position.copy(pos); scene.add(m);
    sparks.push({ m, v: V(rand(-1,1), rand(-.3,1), rand(-1,1)).normalize().multiplyScalar(rand(1.2, 2.6)), life: .4 });
  }
}

// ---------- the pig ----------
const phoneObj = prop('phone');
const thrownPhone = { active: false, vel: V(), t: 0 };
function makeFoe(cfg) {
  const foe = { ...cfg, body: new PigBody(cfg.file.scene, scene, cfg.root, cfg.rig), doll: new Ragdoll(cfg.rig),
    chair: prop('chair', cfg.chairHome.x, 0, cfg.chairHome.z, cfg.homeYaw), halo: new THREE.Group() };
  scene.add(foe.halo);
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(starGeo, starMat); m.position.set(Math.cos(i*1.256)*.27, 0, Math.sin(i*1.256)*.27); foe.halo.add(m);
  }
  return foe;
}
const pig = makeFoe({ id: 'pig', file: pigFile, root: 'PigWoman', rig: PIG_RIG, maxHp: 100, toughness: 1, walk: 1.85, hurry: 2.35,
  seat: V(-1.97, 0, -2.2), homeYaw: Math.PI/2, chairHome: V(-2.0, 0, -2.2), hasPhone: true, cry: () => SFX.oink(), scream: () => SFX.squeal(), shout: 'SQUEEEE!' });
const ape = makeFoe({ id: 'ape', file: apeFile, root: 'Gorilla', rig: APE_RIG, maxHp: 140, toughness: 1.35, walk: 1.65, hurry: 2.1,
  seat: V(2.30, 0, -1.8), homeYaw: -Math.PI/2, chairHome: V(2.36, 0, -1.8), hasPhone: false, cry: () => SFX.grunt(), scream: () => SFX.roar(), shout: 'RAAAAH!' });
const foes = [pig, ape];
const toWorld = (J, pos, yaw) => {
  const out = {}; for (const n of NAMES) out[n] = J[n].clone().applyAxisAngle(V(0,1,0), yaw).add(pos); return out;
};
function setPig(pig, state) { pig.state = state; pig.t = 0; }

function sitPose(t) {
  const tap = Math.sin(t*11)*.006*(Math.sin(t*1.3) > 0);
  return makePose({ hipY: .66, lean: .06, headPitch: .30 + Math.sin(t*.7)*.04,
    hands: { L: V(.085, 1.00 + tap, .43), R: V(-.085, 1.00 - tap, .43) },
    elbowPole: { L: V(1, -.7, -.2), R: V(-1, -.7, -.2) },
    feet: { L: V(.21, .17, .36), R: V(-.21, .17, .40) }, kneePole: V(0, 1, .6) });
}
function standPose(t) {
  const b = Math.sin(t*3)*.008;
  return makePose({ hipY: .875 + b, hands: { L: V(.52, .86, .08), R: V(-.52, .86, .08) } });
}
function walkPose(phase, run, t) {
  const feet = {}, hands = {};
  for (const [s, n, o] of [[1,'L',0], [-1,'R',Math.PI]]) {
    const a = phase + o;
    feet[n] = V(s*.20, .17 + Math.max(0, Math.cos(a))*(.10 + run*.08), Math.sin(a)*(.19 + run*.08));
    hands[n] = V(s*.50, .93 + run*.1, -Math.sin(a)*(.22 + run*.1) + .08);
  }
  return makePose({ hipY: .855 + Math.abs(Math.cos(phase))*.025, lean: .09 + run*.18, headPitch: -run*.1, hands, feet, twist: Math.sin(phase)*.08 });
}
// ---------- gorilla animations ----------
const ape_ = o => makePose({ rig: APE_RIG, ...o });
function apeSit(t) {
  const tap = n => Math.max(0, Math.sin(t*9 + n))*.035*(Math.sin(t*.9) > -.4);
  return ape_({ hipY: .66, lean: .12, headPitch: .12 + Math.sin(t*.6)*.05, rawHands: true,
    hands: { L: V(.17, .85 + tap(0), .53), R: V(-.17, .85 + tap(2.4), .53) },
    elbowPole: { L: V(1, -.4, -.3), R: V(-1, -.4, -.3) },
    feet: { L: V(.23, .17, .36), R: V(-.23, .17, .40) }, kneePole: V(0, 1, .6) });
}
const apeStand = t => ape_({ hipY: .865 + Math.sin(t*2.4)*.01, lean: .2, headPitch: -.2, rawHands: true,
  hands: { L: V(.58, .76, .22), R: V(-.58, .76, .22) } });
function apeWalk(phase, run) {
  const feet = {}, hands = {};
  for (const [s, n, o] of [[1,'L',0], [-1,'R',Math.PI]]) {
    const a = phase + o;
    feet[n] = V(s*.23, .17 + Math.max(0, Math.cos(a))*(.10 + run*.08), Math.sin(a)*(.18 + run*.08));
    hands[n] = V(s*.57, .74 + Math.max(0, -Math.cos(a))*.14, -Math.sin(a)*(.28 + run*.1) + .24);
  }
  return ape_({ hipY: .83 + Math.abs(Math.cos(phase))*.03, lean: .34 + run*.16, headPitch: -.4, hands, feet, rawHands: true, twist: Math.sin(phase)*.14 });
}
function apeBeat(t) {
  const l = Math.max(0, Math.sin(t*28)), r = Math.max(0, -Math.sin(t*28));
  return ape_({ lean: -.12, headPitch: -.28, rawHands: true, hands: { L: V(.17, 1.22, .30 + l*.2), R: V(-.17, 1.22, .30 + r*.2) },
    elbowPole: { L: V(1, -.2, 0), R: V(-1, -.2, 0) }, feet: { L: V(.28,.17,.08), R: V(-.28,.17,-.08) } });
}

const keys3 = (u, list) => { // interpolate between [time, vector] keys
  for (let i = 1; i < list.length; i++) if (u <= list[i][0])
    return list[i-1][1].clone().lerp(list[i][1], ease((u - list[i-1][0]) / (list[i][0] - list[i-1][0])));
  return list[list.length-1][1].clone();
};
const ATTACKS = {
  pound: { time: 1.35, hit: .62, pose: u => ape_({ rawHands: true, hipY: keys3(u, [[0,V(.86)], [.45,V(.9)], [.64,V(.68)], [1,V(.86)]]).x,
    lean: keys3(u, [[0,V(.2)], [.45,V(-.22)], [.64,V(.62)], [1,V(.2)]]).x, headPitch: -.25,
    hands: Object.fromEntries([[1,'L'],[-1,'R']].map(([s,n]) => [n, keys3(u, [[0,V(s*.58,.76,.22)], [.45,V(s*.24,2.02,.05)], [.64,V(s*.18,.70,.78)], [1,V(s*.58,.76,.22)]])])),
    feet: { L: V(.26,.17,.14), R: V(-.26,.17,-.14) } }) },
  swipe: { time: 1.1, hit: .56, pose: u => ape_({ lean: keys3(u, [[0,V(.2)], [.4,V(0)], [.65,V(.4)], [1,V(.2)]]).x,
    twist: keys3(u, [[0,V(0)], [.4,V(-.65)], [.65,V(.6)], [1,V(0)]]).x,
    hands: { L: V(.46, 1.0, .3), R: keys3(u, [[0,V(-.5,.9,.1)], [.42,V(-.75,1.45,-.22)], [.62,V(-.05,1.3,.58)], [.74,V(.22,1.1,.36)], [1,V(-.5,.9,.1)]]) },
    feet: { L: V(.25,.17,.18), R: V(-.25,.17,-.14) } }) },
  slap: { time: 1.05, hit: .56, pose: u => makePose({ hipY: .85, lean: keys3(u, [[0,V(.05)], [.4,V(-.08)], [.65,V(.3)], [1,V(.05)]]).x,
    twist: keys3(u, [[0,V(0)], [.4,V(-.55)], [.65,V(.5)], [1,V(0)]]).x,
    hands: { L: V(.42, 1.05, .28), R: keys3(u, [[0,V(-.5,.9,.1)], [.42,V(-.72,1.45,-.2)], [.62,V(-.08,1.32,.55)], [.74,V(.2,1.15,.35)], [1,V(-.5,.9,.1)]]) },
    feet: { L: V(.22,.17,.18), R: V(-.22,.17,-.14) } }) },
  phone: { time: 1.35, hit: .58, pose: u => makePose({ lean: keys3(u, [[0,V(.03)], [.45,V(-.16)], [.65,V(.28)], [1,V(.03)]]).x,
    twist: keys3(u, [[0,V(0)], [.45,V(-.4)], [.65,V(.35)], [1,V(0)]]).x,
    hands: { L: V(.45, 1.1, .3), R: keys3(u, [[0,V(-.3,1.0,.35)], [.45,V(-.45,1.68,-.18)], [.6,V(-.18,1.5,.5)], [1,V(-.5,.9,.1)]]) },
    feet: { L: V(.21,.17,.2), R: V(-.21,.17,-.15) } }) },
  kick: { time: 1.1, hit: .52, pose: u => makePose({ lean: -.1, hands: { L: V(.62,1.15,.05), R: V(-.62,1.15,.05) },
    feet: { L: V(.2,.17,-.06), R: keys3(u, [[0,V(-.2,.17,0)], [.38,V(-.2,.34,-.3)], [.55,V(-.16,.55,.52)], [1,V(-.2,.17,0)]]) } }) },
};

function resetPig(pig) {
  Object.assign(pig, { pos: pig.seat.clone(), yaw: pig.homeYaw, hp: pig.maxHp, angry: false, poise: 0, headYaw: 0, phase: 0, cooldown: 1,
    flinch: V(), flinchVel: V(), flinchAt: V(), pose: null, prevPose: null, vel: {}, idle: 0, armour: 0, hitDone: false,
    attack: null, chargeDir: V(), from: null, phoneBack: 0, chairVel: V(), chairHit: false, chairUsed: false });
  setPig(pig, 'sit');
  pig.chair.position.copy(pig.chairHome); pig.chair.rotation.y = pig.homeYaw; pig.body.lastHead = null; pig.halo.visible = false;
  if (pig.hasPhone) { thrownPhone.active = false; phoneObj.visible = true; }
}

function provoke(pig, msg) {
  if (pig.state !== 'sit') return;
  pig.angry = true; setPig(pig, 'notice'); pig.cry(); say(msg);
}
const faceYaw = pig => Math.atan2(player.pos.x - pig.pos.x, player.pos.z - pig.pos.z);
function turnTo(pig, yaw, rate, dt) {
  let d = Math.atan2(Math.sin(yaw - pig.yaw), Math.cos(yaw - pig.yaw));
  pig.yaw += clamp(d, -rate*dt, rate*dt);
}

function knockdown(pig, point, impulse) {
  pig.doll.start(pig.pose, pig.vel);
  pig.doll.push(point, impulse, .55);
  pig.doll.push(point, V(0, 1.1, 0), 2);
  setPig(pig, 'ragdoll'); pig.poise = 0; pig.scream();
}
function knockOffChair(pig, point, impulse, force) {
  const flat = V(impulse.x, 0, impulse.z).normalize();
  const shove = flat.clone().multiplyScalar(clamp(force, 3, 6.5)); shove.y = 1.4;
  knockdown(pig, point, shove);
  // the chair rolls out from under them, backwards and away from the hit (it can't hurt you)
  pig.chairVel.set(Math.sin(pig.homeYaw)*-2.2, 0, flat.z*1.4); pig.chairHit = true;
  say(pig.shout);
}
function hurtPig(pig, dmg, knock, point, dir, force) {
  if (pig.hp <= 0 || game.mode !== 'play') return false;
  const down = pig.state === 'ragdoll';
  pig.hp = Math.max(0, pig.hp - (down ? dmg*.4 : dmg));
  pig.angry = true;
  spark(point); game.hitMark = .18;
  const impulse = dir.clone().normalize().multiplyScalar(force);
  if (pig.hp <= 0) {
    const wasSitting = ['sit', 'notice', 'standup'].includes(pig.state);
    if (!down) knockdown(pig, point, impulse.multiplyScalar(1.4)); else pig.doll.push(point, impulse, .6);
    if (wasSitting) { pig.chairVel.set(Math.sin(pig.homeYaw)*-2.2, 0, 0); pig.chairHit = true; }
    setPig(pig, 'ko'); pig.halo.visible = true; checkWin(); return true;
  }
  if (down) { pig.doll.push(point, impulse, .5); return true; }
  pig.poise += knock / pig.toughness * (pig.armour > 0 ? .35 : 1);
  const atDesk = ['sit', 'notice', 'standup'].includes(pig.state);
  if (atDesk) knockOffChair(pig, point, impulse, force);
  else if (pig.poise >= 1) knockdown(pig, point, impulse);
  else {
    pig.flinchAt.copy(point); pig.flinchVel.addScaledVector(impulse, .55 / pig.toughness);
    pig.cry();
    if (pig.state === 'attack' || pig.state === 'charge') { setPig(pig, 'chase'); pig.cooldown = .5; }
  }
  return true;
}
// you win once she is down, along with the gorilla if you dragged him into it
function checkWin() {
  if (pig.hp <= 0 && (!ape.angry || ape.hp <= 0)) endRound(true);
  else say(pig.hp <= 0 ? 'She is out! Now the gorilla' : 'Gorilla down! Now the pig');
}

function chooseAttack(pig, dist, sight) {
  if (!pig.hasPhone) { // the gorilla
    if (dist < 1.5) return Math.random() < .5 ? 'pound' : 'swipe';
    return sight && dist > 2.4 && Math.random() < .55 ? 'charge' : null;
  }
  const chairNear = pig.chair.position.distanceTo(pig.pos) < 1.15 && pig.chairVel.length() < .1;
  if (dist < 1.35) return 'slap';
  if (chairNear && sight && dist > 1.6 && Math.random() < .8) return 'kick';
  if (sight && dist > 2.4) {
    const r = Math.random();
    if (r < .35 && !thrownPhone.active) return 'phone';
    if (r < .65) return 'charge';
  }
  return null;
}

function updatePig(pig, dt) {
  const isApe = pig === ape, forwardHome = V(Math.sin(pig.homeYaw), 0, Math.cos(pig.homeYaw));
  pig.t += dt; pig.cooldown -= dt; pig.armour -= dt; pig.poise = Math.max(0, pig.poise - dt*.28);
  const toP = V(player.pos.x - pig.pos.x, 0, player.pos.z - pig.pos.z), dist = toP.length();
  let local = null, wantHead = 0;
  const lookRel = () => clamp(Math.atan2(Math.sin(faceYaw(pig) - pig.yaw), Math.cos(faceYaw(pig) - pig.yaw)), -1.1, 1.1);
  const stand = t => isApe ? apeStand(t) : standPose(t), walking = (ph, run, t) => isApe ? apeWalk(ph, run) : walkPose(ph, run, t);
  const sitting = t => isApe ? apeSit(t) : sitPose(t);

  switch (pig.state) {
    case 'sit':
      pig.idle += dt; local = sitting(pig.t);
      // only the pig gets cross on her own; the gorilla carries on working until you hit him
      if (!isApe && game.mode === 'play' && (dist < 2.1 || pig.idle > 22)) provoke(pig, dist < 2.1 ? 'Do you MIND? OINK!' : "Right. That's it!");
      break;
    case 'notice':
      local = sitting(0); wantHead = lookRel();
      if (pig.t > 1.0) setPig(pig, 'standup');
      break;
    case 'standup': {
      const u = pig.t / 1.2;
      const mid = makePose({ rig: pig.rig, hipY: .70, lean: .6, headPitch: -.3, hands: { L: V(.4,.85,.4), R: V(-.4,.85,.4) }, feet: { L: V(.21,.17,.18), R: V(-.21,.17,.2) } });
      local = u < .5 ? blendPose(sitting(0), mid, ease(u*2)) : blendPose(mid, stand(0), ease(u*2 - 1));
      pig.chair.position.copy(pig.chairHome).addScaledVector(forwardHome, -ease((u - .25)*1.6)*.55);
      pig.pos.copy(pig.seat).addScaledVector(forwardHome, -ease(u*2 - 1)*.08);
      wantHead = lookRel()*(1 - u);
      if (u >= 1) { setPig(pig, 'chase'); pig.cooldown = .4; say(isApe ? 'OOH OOH AH!' : 'Come here!'); }
      break;
    }
    case 'chase': {
      const sight = !world.blocked(pig.pos, player.pos, .15);
      const goal = world.waypoint(pig.pos, V(player.pos.x, 0, player.pos.z));
      const way = V(goal.x - pig.pos.x, 0, goal.z - pig.pos.z);
      const speed = dist > 1.05 ? (pig.hp < pig.maxHp*.4 ? pig.hurry : pig.walk) : 0;
      turnTo(pig, Math.atan2(way.x, way.z), 5, dt);
      pig.pos.addScaledVector(way.normalize(), speed*dt); world.walk(pig.pos, .38);
      pig.phase += dt*speed*4.6;
      local = speed ? walking(pig.phase, pig.hp < pig.maxHp*.4 ? .6 : .15, pig.t) : stand(pig.t);
      wantHead = lookRel();
      if (pig.cooldown <= 0 && game.mode === 'play') {
        const a = chooseAttack(pig, dist, sight);
        if (a === 'charge') { setPig(pig, 'charge'); if (isApe) SFX.chest(); else SFX.squeal(); say(pig.shout); }
        else if (a) { pig.attack = a; pig.hitDone = false; setPig(pig, 'attack'); if (a === 'phone') SFX.ring(); }
        else if (dist > 2.4) pig.cooldown = .6;
      }
      break;
    }
    case 'attack': {
      const a = ATTACKS[pig.attack], u = pig.t / a.time;
      if (u < a.hit - .1) turnTo(pig, faceYaw(pig), 4.5, dt);
      local = a.pose(Math.min(u, 1));
      if (!pig.hitDone && u >= a.hit) { pig.hitDone = true; doAttackHit(pig, pig.attack); }
      if (u >= 1) { setPig(pig, 'chase'); pig.cooldown = rand(.7, 1.5); }
      break;
    }
    case 'charge': {
      if (pig.t < (isApe ? 1 : .75)) { // wind-up gives the player time to dodge
        turnTo(pig, faceYaw(pig), 7, dt);
        const f = Math.max(0, Math.sin(pig.t*17))*.14;
        local = isApe ? apeBeat(pig.t) : makePose({ hipY: .76, lean: .42, headPitch: -.35, hands: { L: V(.55,.85,-.28), R: V(-.55,.85,-.28) },
          feet: { L: V(.21,.17,.14), R: V(-.21,.17 + f,-.2 - f) } });
        pig.chargeDir.set(Math.sin(pig.yaw), 0, Math.cos(pig.yaw)); pig.hitDone = false;
      } else {
        const before = pig.pos.clone();
        pig.pos.addScaledVector(pig.chargeDir, 5.2*dt); const intended = pig.pos.clone(); world.walk(pig.pos, .38);
        pig.phase += dt*17; local = walking(pig.phase, 1, pig.t);
        if (!pig.hitDone && dist < .95) { pig.hitDone = true; hurtPlayer(isApe ? 20 : 18, pig.chargeDir, 6.5); SFX.thud(); }
        if (intended.distanceTo(pig.pos) > .04 && pig.t > (isApe ? 1.1 : .85)) { // ran into something
          pig.pose = toWorld(local, before, pig.yaw);
          pig.hp = Math.max(1, pig.hp - 4); SFX.thud(); say('Oof!');
          knockdown(pig, pig.pose.H, pig.chargeDir.clone().multiplyScalar(-2.5));
          return updatePig(pig, 0);
        }
        if (pig.t > (isApe ? 2 : 1.75)) { setPig(pig, 'chase'); pig.cooldown = 1.1; }
      }
      break;
    }
    case 'ragdoll':
      pig.doll.step(dt, world); pig.pose = pig.doll.pos;
      if (pig.t > 1.6 && (pig.doll.energy < .0009 || pig.t > 4.2)) {
        pig.from = {}; for (const n of NAMES) pig.from[n] = pig.doll.pos[n].clone();
        pig.pos.set(pig.doll.pos.P.x, 0, pig.doll.pos.P.z); world.walk(pig.pos, .38); pig.yaw = faceYaw(pig); setPig(pig, 'getup');
      }
      break;
    case 'getup': {
      const u = pig.t / 1.35;
      const crouch = toWorld(makePose({ rig: pig.rig, hipY: .5, lean: .75, headPitch: -.45, hands: { L: V(.38,.3,.5), R: V(-.38,.3,.5) },
        feet: { L: V(.24,.17,.12), R: V(-.24,.17,-.2) } }), pig.pos, pig.yaw);
      pig.pose = u < .55 ? blendPose(pig.from, crouch, ease(u/.55)) : blendPose(crouch, toWorld(stand(0), pig.pos, pig.yaw), ease((u - .55)/.45));
      for (const n of NAMES) { pig.pose[n].x = clamp(pig.pose[n].x, -4.9, 4.9); pig.pose[n].z = clamp(pig.pose[n].z, -4.4, 4.4); }
      if (u >= 1) { setPig(pig, 'chase'); pig.cooldown = .55; pig.armour = 2.2; pig.cry(); }
      break;
    }
    case 'ko':
      pig.doll.step(dt, world); pig.pose = pig.doll.pos;
      break;
    case 'gloat': {
      const j = Math.abs(Math.sin(pig.t*5))*.07;
      local = isApe ? apeBeat(pig.t) : makePose({ hipY: .86 + j, lean: -.06, hands: { L: V(.5,1.72,.12), R: V(-.5,1.72,.12) }, feet: { L: V(.22,.17 + j,0), R: V(-.22,.17 + j,0) } });
      turnTo(pig, faceYaw(pig), 3, dt);
      break;
    }
  }

  if (local) {
    const target = toWorld(local, pig.pos, pig.yaw);
    for (const n of NAMES) { target[n].x = clamp(target[n].x, -4.9, 4.9); target[n].z = clamp(target[n].z, -4.4, 4.4); } // no arms through walls
    // ease between states so poses never snap
    if (pig.pose && dt > 0) { const k = 1 - Math.exp(-22*dt); for (const n of NAMES) target[n].lerpVectors(pig.pose[n], target[n], k); }
    pig.pose = target;
  }
  if (!pig.pose) return;
  if (dt > 0) {
    if (pig.prevPose) for (const n of NAMES) pig.vel[n] = pig.pose[n].clone().sub(pig.prevPose[n]).divideScalar(dt).clampLength(0, 6);
    pig.prevPose = {}; for (const n of NAMES) pig.prevPose[n] = pig.pose[n].clone();
  }
  // light hits: jolt only the part that was struck
  pig.flinchVel.addScaledVector(pig.flinch, -130*dt).multiplyScalar(Math.exp(-9*dt));
  pig.flinch.addScaledVector(pig.flinchVel, dt).clampLength(0, .3);
  let shown = pig.pose;
  if (pig.flinch.lengthSq() > 1e-6 && pig.state !== 'ragdoll' && pig.state !== 'ko') {
    shown = {};
    for (const n of NAMES) {
      const w = (n.startsWith('an') || n.startsWith('to')) ? 0 : Math.exp(-pig.pose[n].distanceToSquared(pig.flinchAt)/.16);
      shown[n] = pig.pose[n].clone().addScaledVector(pig.flinch, w);
    }
  }
  pig.headYaw = lerp(pig.headYaw, wantHead, 1 - Math.exp(-8*dt));
  pig.body.apply(shown, pig.headYaw, dt);
  if (pig.halo.visible) { pig.halo.position.copy(shown.H).add(V(0,isApe ? .55 : .42,0)); pig.halo.rotation.y += dt*3; }
  if (pig.hasPhone) updatePhone(pig, dt, shown);
  updateChair(pig, dt);
}

function doAttackHit(pig, kind) {
  const fwd = V(Math.sin(pig.yaw), 0, Math.cos(pig.yaw));
  const to = V(player.pos.x - pig.pos.x, 0, player.pos.z - pig.pos.z), d = to.length();
  if (kind === 'pound') {
    SFX.thud(); player.shake = Math.max(player.shake, .2);
    if (d < 1.75 && fwd.dot(to.normalize()) > .4) hurtPlayer(16, fwd, 5);
  } else if (kind === 'swipe') {
    SFX.whoosh();
    if (d < 1.75 && fwd.dot(to.normalize()) > .4) { hurtPlayer(12, fwd, 4.5); SFX.slap(); }
  } else if (kind === 'slap') {
    SFX.whoosh();
    if (d < 1.55 && fwd.dot(to.normalize()) > .45) { hurtPlayer(10, fwd, 3.5); SFX.slap(); }
  } else if (kind === 'phone') {
    thrownPhone.active = true; thrownPhone.t = 0;
    phoneObj.position.copy(pig.pose.wrR);
    const aimAt = V(player.pos.x, 1.4, player.pos.z), T = clamp(d/9, .25, .8);
    thrownPhone.vel.copy(aimAt.sub(phoneObj.position).divideScalar(T)); thrownPhone.vel.y += 4.5*T;
    thrownPhone.hit = false; SFX.whoosh();
  } else if (kind === 'kick') {
    pig.chairVel.set(player.pos.x - pig.chair.position.x, 0, player.pos.z - pig.chair.position.z).setLength(6.5);
    pig.chairHit = false; SFX.thud(); say('Have a chair!');
  }
}

function updatePhone(pig, dt, J) {
  if (thrownPhone.active) {
    thrownPhone.t += dt;
    thrownPhone.vel.y -= 9*dt; phoneObj.position.addScaledVector(thrownPhone.vel, dt);
    phoneObj.rotation.x += 14*dt; phoneObj.rotation.z += 9*dt;
    const p = phoneObj.position;
    if (!thrownPhone.hit && Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < .38 && p.y < 1.9 && p.y > .4) {
      thrownPhone.hit = true; hurtPlayer(8, thrownPhone.vel.clone().setY(0).normalize(), 2); SFX.thud(); thrownPhone.vel.multiplyScalar(-.2);
    }
    if (p.y < .02) { p.y = .02; thrownPhone.vel.set(0,0,0); thrownPhone.hit = true; phoneObj.rotation.set(Math.PI/2, 0, 0); }
    if (thrownPhone.t > 4.5) thrownPhone.active = false; // she pulls it back out
    return;
  }
  const holding = pig.state === 'sit' || pig.state === 'notice' || (pig.state === 'attack' && pig.attack === 'phone' && !pig.hitDone);
  phoneObj.visible = holding;
  if (!holding) return;
  if (pig.state === 'attack') phoneObj.position.copy(J.wrR).add(V(0,.09,0));
  else phoneObj.position.copy(J.wrL).add(J.wrR).multiplyScalar(.5).add(V(0,.085,.0)).add(V(Math.sin(pig.yaw), 0, Math.cos(pig.yaw)).multiplyScalar(.075));
  phoneObj.rotation.set(-.55, pig.yaw + Math.PI, 0, 'YXZ');
}

function updateChair(pig, dt) {
  const chair = pig.chair;
  if (pig.chairVel.lengthSq() < .01) { pig.chairVel.set(0,0,0); return; }
  const before = chair.position.clone();
  chair.position.addScaledVector(pig.chairVel, dt);
  const intended = chair.position.clone(); world.walk(chair.position, .34);
  if (intended.distanceTo(chair.position) > .02) pig.chairVel.multiplyScalar(.2);
  chair.rotation.y += dt*pig.chairVel.length()*.9;
  pig.chairVel.multiplyScalar(Math.exp(-1.1*dt));
  if (!pig.chairHit && pig.chairVel.length() > 1.5 && Math.hypot(chair.position.x - player.pos.x, chair.position.z - player.pos.z) < .62) {
    pig.chairHit = true; hurtPlayer(12, pig.chairVel.clone().normalize(), 4); SFX.thud(); pig.chairVel.multiplyScalar(.2);
  }
}

// ---------- player ----------
const player = { pos: V(), vel: V(), yaw: 0, pitch: 0, hp: 100, held: null, swing: 0, swingHit: false, charge: -1, shake: 0, bob: 0, fall: 0 };
const keys = {};
const hand = new THREE.Group(); handScene.add(hand);
const fist = new THREE.Group();
{
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a07c, flatShading: true });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x33435e, flatShading: true });
  const piece = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); fist.add(o);
  };
  // a gripping hand: palm, four curled fingers, thumb and sleeve
  piece(new THREE.BoxGeometry(.045, .095, .075), skin, .034, 0, .004);
  for (let i = 0; i < 4; i++) {
    piece(new THREE.BoxGeometry(.062, .021, .024), skin, -.002, .034 - i*.023, -.036);
    piece(new THREE.BoxGeometry(.022, .021, .04), skin, -.032, .034 - i*.023, -.016);
  }
  piece(new THREE.BoxGeometry(.028, .03, .07), skin, -.012, .052, .016, 0, .6, 0);
  piece(new THREE.CylinderGeometry(.033, .037, .09, 7), skin, .052, -.035, .07, 1.1, 0, .35);
  piece(new THREE.CylinderGeometry(.045, .07, .4, 7), sleeve, .105, -.135, .255, 1.1, 0, .35);
}
hand.add(fist);
function hold(it) {
  if (player.held) resetItem(player.held);
  player.held = it; it.state = 'held';
  hand.add(it.obj); it.obj.position.set(0,0,0); it.obj.rotation.set(0, it.melee ? Math.PI/2 : .3, 0);
  it.obj.scale.setScalar(it.melee ? (it.type === 'fish' ? .54 : .56) : .72);
  if (it.type === 'plant') it.obj.position.set(-.03, .08, -.05);
  if (it.type === 'throw_keyboard') it.obj.rotation.set(.5, .2, 0);
  if (it.type === 'chicken') it.obj.rotation.set(0, 1.9, 0);
  tone(420, 640, .08, 'sine', .15);
}
const forward = () => V(0,0,-1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
function lookedAt() {
  const eye = camera.position, dir = forward();
  let best = null, score = .965 ;
  for (const it of items) {
    if (it.state !== 'home' && it.state !== 'rest') continue;
    const c = it.obj.position.clone(); if (it.melee && it.state === 'home') c.y += .3;
    const d = c.sub(eye), L = d.length();
    if (L > 2.8) continue;
    const dot = d.normalize().dot(dir) + (.14 / Math.max(L, .6))*.12;
    if (dot > score) { score = dot; best = it; }
  }
  return best;
}
function interact() { const it = lookedAt(); if (it) hold(it); }
function drop() { if (player.held) { resetItem(player.held); player.held = null; } }

function actionDown() {
  if (game.mode !== 'play' || !player.held) { if (game.mode === 'play') interact(); return; }
  if (player.held.melee) {
    if (player.swing <= 0) { player.swing = player.held.def.time; player.swingHit = false; SFX.whoosh(); }
  } else if (player.charge < 0) player.charge = 0;
}
function actionUp() {
  if (player.charge >= 0 && player.held && !player.held.melee) throwHeld(clamp(player.charge/.7, 0, 1));
  player.charge = -1;
}
function throwHeld(power) {
  const it = player.held; player.held = null;
  scene.add(it.obj); it.obj.scale.setScalar(1); it.state = 'flying'; it.t = 0;
  const dir = forward(), right = V(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  it.obj.position.copy(camera.position).addScaledVector(dir, .45).addScaledVector(right, .12).add(V(0,-.08,0));
  const speed = (8.5 + 6*power) * (it.def.speed ?? 1);
  it.vel.copy(dir).multiplyScalar(speed); it.vel.y += .9;
  it.spin.set(rand(-12,-5), rand(-6,6), rand(-5,5)); it.hitPig = false;
  SFX.whoosh(); if (it.type === 'chicken') SFX.squeak();
}

// joints that can be hit, with how big each one is
const HITBOX = [['H',.22], ['C',.22], ['W',.29], ['P',.29], ['B',.2], ['elL',.12], ['elR',.12], ['knL',.17], ['knR',.17], ['anL',.12], ['anR',.12]];
function touching(p, r) {
  for (const foe of foes) {
    if (!foe.pose || foe.hp <= 0) continue;
    const extra = foe === ape ? 1.18 : 1;
    for (const [n, s] of HITBOX) if (foe.pose[n].distanceTo(p) < s*extra + r) return { foe, part: n };
  }
  return null;
}

function breakItem(it) {
  if (it.def.smash) { burst('shard', it.obj.position, 9, 2.2); SFX.smash(); it.obj.visible = false; it.state = 'gone'; it.t = 0; return true; }
  if (it.def.keys && !it.scattered) { burst('keycap', it.obj.position, 16, 2.4); it.scattered = true; }
  return false;
}
function updateItems(dt) {
  for (const it of items) {
    if (it.state === 'gone' || it.state === 'rest') {
      it.t += dt; if (it.t > (it.state === 'gone' ? 5 : 7)) { it.scattered = false; resetItem(it); }
      continue;
    }
    if (it.state !== 'flying') continue;
    it.t += dt;
    const steps = Math.ceil(it.vel.length()*dt/.08) || 1, h = dt/steps;
    for (let s = 0; s < steps && it.state === 'flying'; s++) {
      it.vel.y -= 9.8*h; it.obj.position.addScaledVector(it.vel, h);
      const p = it.obj.position, r = it.def.r;
      if (!it.hitPig && it.vel.length() > 3) {
        const found = touching(p, r);
        if (found) {
          const where = found.part;
          it.hitPig = true;
          const bonus = where === 'H' ? 1.3 : 1;
          if (hurtPig(found.foe, it.def.dmg*bonus, it.def.knock*bonus, p.clone(), it.vel, 2.2 + it.def.knock*2.4)) {
            SFX[it.def.sound](); if (where === 'H' && found.foe === pig && pig.state !== 'ragdoll') say('Right in the snout!');
            if (breakItem(it)) break;
            it.vel.multiplyScalar(-.22); it.vel.y = 1.8;
          }
        }
      }
      const prev = p.clone().addScaledVector(it.vel, -h), was = p.clone();
      world.collidePoint(p, prev.clone(), r);
      const push = p.clone().sub(was);
      if (push.lengthSq() > 1e-9) {
        const n = push.normalize(), into = it.vel.dot(n);
        if (into < 0) {
          const speed = it.vel.length();
          it.vel.addScaledVector(n, -into*(1 + (it.def.bounce ?? .35))).multiplyScalar(.74);
          it.spin.multiplyScalar(.7);
          if (speed > 3) { if (it.def.smash) { breakItem(it); break; } SFX[it.def.sound === 'squeak' ? 'squeak' : 'thud'](); breakItem(it); }
        }
      }
      if (it.vel.length() < .5 && p.y < 1.3) { it.state = 'rest'; it.t = 0; }
    }
    if (it.state === 'flying') {
      it.obj.rotation.x += it.spin.x*dt; it.obj.rotation.y += it.spin.y*dt; it.obj.rotation.z += it.spin.z*dt;
      if (it.t > 6) { it.state = 'rest'; it.t = 5; }
    }
  }
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.life -= dt; d.v.y -= 9.8*dt; d.o.position.addScaledVector(d.v, dt);
    if (d.o.position.y < .015) { d.o.position.y = .015; d.v.multiplyScalar(.5); d.v.y = Math.abs(d.v.y)*.4; d.spin.multiplyScalar(.6); }
    d.o.rotation.x += d.spin.x*dt; d.o.rotation.z += d.spin.z*dt;
    if (d.life < 0) { scene.remove(d.o); debris.splice(i, 1); }
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]; s.life -= dt; s.m.position.addScaledVector(s.v, dt); s.m.scale.setScalar(Math.max(s.life/.4, .01)); s.m.rotation.y += dt*8;
    if (s.life < 0) { scene.remove(s.m); sparks.splice(i, 1); }
  }
}

function hurtPlayer(dmg, dir, force) {
  if (game.mode !== 'play') return;
  player.hp = Math.max(0, player.hp - dmg);
  player.vel.addScaledVector(dir, force); player.shake = .35; game.flash = .5; SFX.ouch();
  if (player.hp <= 0) { endRound(false); foes.forEach(f => { if (f.angry && f.hp > 0 && f.state !== 'ragdoll') setPig(f, 'gloat'); }); }
}

function updatePlayer(dt) {
  if (game.mode === 'play') {
    const turn = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0), tilt = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
    player.yaw += turn*2.2*dt; player.pitch = clamp(player.pitch + tilt*1.6*dt, -1.35, 1.35);
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const move = V(s, 0, -f); if (move.lengthSq()) move.normalize().applyAxisAngle(V(0,1,0), player.yaw);
    const speed = (keys.ShiftLeft || keys.ShiftRight) ? 4.2 : 2.7;
    player.pos.addScaledVector(move, speed*dt);
    player.bob += move.length()*speed*dt*3.4;
  }
  player.pos.addScaledVector(player.vel, dt); player.vel.multiplyScalar(Math.exp(-7*dt));
  for (const f of foes) {
    if (!f.pose || ['ko', 'ragdoll', 'sit'].includes(f.state)) continue;
    const dx = player.pos.x - f.pos.x, dz = player.pos.z - f.pos.z, d = Math.hypot(dx, dz), gap = f === ape ? .82 : .72;
    if (d < gap && d > 1e-4) { player.pos.x = f.pos.x + dx/d*gap; player.pos.z = f.pos.z + dz/d*gap; }
  }
  world.walk(player.pos, .28);
  player.fall = game.mode === 'lost' ? Math.min(1, player.fall + dt*1.8) : 0;
  player.shake = Math.max(0, player.shake - dt);
  camera.position.set(player.pos.x, lerp(1.62 + Math.sin(player.bob)*.025, .35, ease(player.fall)), player.pos.z);
  camera.rotation.set(player.pitch + rand(-1,1)*player.shake*.07, player.yaw + rand(-1,1)*player.shake*.07, ease(player.fall)*.9);

  if (player.charge >= 0) player.charge += dt;
  // first-person hand and weapon swing
  const it = player.held, pos = V(.30, -.27, -.58);
  const rot = new THREE.Euler(it?.melee ? -.25 : 0, 0, it?.melee ? -.22 : 0);
  if (player.swing > 0 && it?.melee) {
    const u = 1 - player.swing/it.def.time;
    pos.copy(keys3(u, [[0,V(.30,-.27,-.58)], [.28,V(.46,-.10,-.50)], [.52,V(-.04,-.24,-.66)], [.68,V(-.24,-.34,-.60)], [1,V(.30,-.27,-.58)]]));
    const r = keys3(u, [[0,V(-.25,0,-.22)], [.28,V(.35,-.3,-.75)], [.52,V(-1.35,.2,.45)], [.68,V(-1.55,.4,1.0)], [1,V(-.25,0,-.22)]]);
    rot.set(r.x, r.y, r.z);
    player.swing -= dt;
    if (!player.swingHit && u >= .48) { player.swingHit = true; swingHit(it); }
  } else player.swing = 0;
  if (player.charge >= 0) { const c = clamp(player.charge/.7, 0, 1); pos.add(V(.06*c, .09*c, .12*c)); rot.x += .5*c; }
  pos.y += Math.sin(player.bob)*.008;
  hand.position.copy(pos); hand.rotation.copy(rot);
}
function swingHit(it) {
  const dir = forward(), eye = camera.position;
  let best = null, target = null, bd = 1e9;
  for (const foe of foes) {
    if (!foe.pose || foe.hp <= 0) continue;
    for (const [n, s] of HITBOX) {
      const d = foe.pose[n].clone().sub(eye), L = d.length();
      if (L - s > it.def.reach - .35) continue;
      const angle = Math.acos(clamp(d.normalize().dot(dir), -1, 1));
      if (angle < .45 + Math.asin(Math.min(s/Math.max(L, s), 1))*.6 && angle*L < bd) { bd = angle*L; best = n; target = foe; }
    }
  }
  if (!best) return;
  const point = target.pose[best].clone().addScaledVector(dir, -.15);
  const push = V(dir.x, 0, dir.z).normalize().add(V(0, it.type === 'hammer' ? .75 : .3, 0));
  const right = V(Math.cos(player.yaw), 0, -Math.sin(player.yaw)); push.addScaledVector(right, -.35);
  if (hurtPig(target, it.def.dmg, it.def.knock, point, push, it.def.force)) SFX[it.def.sound]();
}

// ---------- game state and interface ----------
const game = { mode: 'menu', flash: 0, hitMark: 0, msgT: 0, endT: 0, time: 0 };
function say(text) { $('msg').textContent = text; $('msg').style.opacity = 1; game.msgT = 1.8; }
function reset() {
  items.forEach(it => { it.scattered = false; resetItem(it); });
  debris.forEach(d => scene.remove(d.o)); debris.length = 0;
  Object.assign(player, { yaw: .04, pitch: -.2, hp: 100, held: null, swing: 0, charge: -1, shake: 0, fall: 0 });
  player.pos.set(.25, 0, 2.15); player.vel.set(0,0,0);
  foes.forEach(resetPig); game.flash = 0; game.endT = 0;
}
function endRound(won) {
  game.mode = won ? 'won' : 'lost'; game.endT = won ? 2.6 : 1.6; player.charge = -1;
  say(won ? 'KNOCKOUT!' : "You're down!");
  game.winner = won ? 'you' : null;
  setTimeout(won ? SFX.win : SFX.lose, 350);
}
function showPanel(kind) {
  $('panel').hidden = false;
  $('title').textContent = { menu: 'Office Hog', paused: 'Paused', won: 'Knockout! You win', lost: 'Knocked out! You lose' }[kind];
  $('play').textContent = { menu: 'Start', paused: 'Resume', won: 'Play again', lost: 'Try again' }[kind];
}
let locked = false;
function lockPointer() {
  try { const r = renderer.domElement.requestPointerLock?.(); r?.catch?.(() => {}); } catch (e) { /* drag-to-look still works */ }
}
function start() {
  try { ac ??= new AudioContext(); ac.resume(); } catch (e) { ac = null; }
  if (game.mode !== 'paused') reset();
  game.mode = 'play'; $('panel').hidden = true; $('play').blur(); focus(); lockPointer();
}
$('play').addEventListener('click', start);
function pause() { if (game.mode === 'play') { game.mode = 'paused'; showPanel('paused'); for (const k in keys) keys[k] = false; player.charge = -1; } }
document.addEventListener('pointerlockchange', () => {
  const now = document.pointerLockElement === renderer.domElement;
  if (locked && !now) pause();
  locked = now;
});
addEventListener('blur', pause);
addEventListener('keydown', e => {
  if (game.mode !== 'play') return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyQ') drop();
  if (e.code === 'Space') actionDown();
  if (e.code === 'KeyM') { muted = !muted; say(muted ? 'Sound off' : 'Sound on'); }
  if (e.code === 'KeyP' || e.code === 'Escape') { pause(); document.exitPointerLock?.(); }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space') actionUp(); });
let drag = null;
renderer.domElement.addEventListener('pointerdown', e => {
  if (game.mode !== 'play' || e.button !== 0) return;
  if (locked) actionDown(); else { drag = { moved: 0, start: performance.now() }; lockPointer(); }
});
addEventListener('pointerup', e => {
  if (locked) { if (e.button === 0) actionUp(); return; }
  // without mouse capture: a click acts, a drag only looks around
  if (drag && drag.moved < 7 && game.mode === 'play') {
    const held = (performance.now() - drag.start)/1000;
    actionDown(); if (player.charge >= 0) player.charge = held; actionUp();
  }
  drag = null;
});
addEventListener('pointermove', e => {
  if (game.mode !== 'play' || (!locked && !drag)) return;
  if (drag) drag.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
  const k = locked ? .0022 : .005;
  player.yaw -= e.movementX*k; player.pitch = clamp(player.pitch - e.movementY*k, -1.35, 1.35);
});

function hud() {
  $('youbar').style.width = player.hp + '%'; $('pigbar').style.width = pig.hp + '%';
  $('youhp').textContent = Math.ceil(player.hp); $('pighp').textContent = Math.ceil(pig.hp);
  $('apebar').style.width = ape.hp/ape.maxHp*100 + '%'; $('apehp').textContent = ape.angry ? Math.ceil(ape.hp) : 'busy working'; $('apebox').style.opacity = ape.angry ? 1 : .6;
  const playing = game.mode === 'play', target = playing ? lookedAt() : null;
  $('prompt').textContent = target ? `E: pick up ${target.def.label}` : '';
  $('held').textContent = player.held ? `${player.held.def.label} · ${player.held.melee ? 'click to swing' : 'hold click, release to throw'} · Q to put back` : '';
  $('power').style.display = player.charge >= 0 ? 'block' : 'none';
  $('powerfill').style.width = clamp(player.charge/.7, 0, 1)*100 + '%';
  $('cross').classList.toggle('hit', game.hitMark > 0);
  $('flash').style.opacity = game.flash;
}
function separate() { // the two of them can't stand inside each other
  if (foes.some(f => ['sit', 'notice', 'standup', 'ragdoll', 'getup', 'ko'].includes(f.state))) return;
  const dx = ape.pos.x - pig.pos.x, dz = ape.pos.z - pig.pos.z, d = Math.hypot(dx, dz);
  if (d >= .9 || d < 1e-4) return;
  const k = (.9 - d)/2/d; pig.pos.x -= dx*k; pig.pos.z -= dz*k; ape.pos.x += dx*k; ape.pos.z += dz*k;
  world.walk(pig.pos, .38); world.walk(ape.pos, .38);
}
function update(dt) {
  if (game.mode === 'paused') return;
  game.time += dt;
  game.flash = Math.max(0, game.flash - dt*1.6); game.hitMark -= dt;
  if (game.msgT > 0 && (game.msgT -= dt) <= 0) $('msg').style.opacity = 0;
  updatePlayer(dt); foes.forEach(f => updatePig(f, dt)); separate(); updateItems(dt);
  if (game.endT > 0 && (game.endT -= dt) <= 0) { document.exitPointerLock?.(); showPanel(game.mode); }
  hud();
}
function render() {
  renderer.clear(); renderer.render(scene, camera);
  if (game.mode === 'play' || game.mode === 'paused') { renderer.clearDepth(); fist.visible = true; renderer.render(handScene, handCam); }
}
reset(); showPanel('menu'); $('play').disabled = false;
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last)/1000, 1/30); last = now;
  update(dt); render(); requestAnimationFrame(frame);
}
if (window.__TEST) window.__g = { game, player, pig, ape, items, camera, update, render, start, hold, actionDown, actionUp, hurtPig, hurtPlayer, setPig, knockdown, THREE };
else requestAnimationFrame(frame);
