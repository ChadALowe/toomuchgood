import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NAMES, makePose, blendPose, Ragdoll, PigBody, PIG_RIG, APE_RIG } from './pig.js';
import { createLab, GADGETS, SPECIALS, SEATED, LIMP, DISCOVERIES } from './lab.js';
import { createArms, EXTRA_MELEE, NOVELTY_MELEE, TOOLS, THROWN } from './arms.js';
import { createOffice } from './office.js';
import { createGrab } from './grab.js';
import { createFeel, DEFAULTS } from './feel.js';
import { createTouch } from './touch.js';
import { createJelly } from './jelly.js';
import { createPinFx } from './pinfx.js';
const G = { value: 1 }; // gravity multiplier
let lab, arms, office, grab;
const feel = createFeel();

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
  o.connect(g).connect(feel.out()); o.start(t); o.stop(t + dur);
}
function noise(dur, freq, vol = .25) {
  if (!ac || muted) return;
  const n = Math.floor(ac.sampleRate*dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random()*2 - 1) * (1 - i/n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(feel.out()); s.start();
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
  huh: () => tone(210, 150, .18, 'triangle', .3),
  yell: () => { tone(330, 170, .4, 'triangle', .32); noise(.2, 900, .12); },
  ouch: () => tone(190, 90, .22, 'sawtooth', .2),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .25, 'square', .1, i*.14)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, f, .3, 'triangle', .18, i*.2)),
};

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!window.__TEST });
const handheld = matchMedia('(pointer: coarse)').matches; // phones get lighter graphics
renderer.setPixelRatio(Math.min(devicePixelRatio, handheld ? 1.35 : 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9ed3f0);
const camera = new THREE.PerspectiveCamera(72, 1, .05, 60); camera.rotation.order = 'YXZ';
const handScene = new THREE.Scene(), handCam = new THREE.PerspectiveCamera(55, 1, .02, 10);
for (const s of [scene, handScene]) {
  s.add(new THREE.HemisphereLight(0xf4f6ff, 0x8a735c, 1.7));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6); sun.position.set(2.5, 6, 3);
  if (s === scene) { sun.position.set(2.5, 8, 7); sun.target.position.set(0, 0, 3.5); s.add(sun.target); }
  if (s === scene) {
    sun.castShadow = true; sun.shadow.mapSize.setScalar(handheld ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
    Object.assign(sun.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 1, far: 22 });
  }
  s.add(sun);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); camera.aspect = handCam.aspect = w/h; handCam.fov = w < h ? 68 : 55; camera.updateProjectionMatrix(); handCam.updateProjectionMatrix();
}
addEventListener('resize', resize); window.visualViewport?.addEventListener('resize', resize); resize();

const load = b64 => new Promise((ok, no) => {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  new GLTFLoader().parse(u.buffer, '', ok, no);
});
const [pigFile, propFile, apeFile, manFile] = await Promise.all([load(PIG_GLB), load(PROPS_GLB), load(APE_GLB), load(MAN_GLB)]);
const protos = {};
for (const o of [...propFile.scene.children]) { o.position.set(0,0,0); o.rotation.set(0,0,0); protos[o.name] = o; }
function prop(name, x = 0, y = 0, z = 0, yaw = 0, parent = scene) {
  const o = protos[name].clone(); o.position.set(x, y, z); o.rotation.set(0, yaw, 0);
  o.traverse(m => { if (m.isMesh) { m.castShadow = name !== 'room' && name !== 'lab'; m.receiveShadow = true; } });
  parent.add(o); return o;
}

// ---------- the office ----------
prop('room');
const smashable = { monitor: [], keyboard: [], plant: [], mug: [] };
const keep = (kind, o) => smashable[kind].push(o);
prop('desk', -1.2, 0, -2.2, -Math.PI/2);
keep('monitor', prop('monitor_a', -1.04, .772, -1.80, -1.98));
keep('monitor', prop('monitor_b', -1.04, .772, -2.60, -1.16));
keep('keyboard', prop('keyboard', -1.43, .773, -2.2, -Math.PI/2));
prop('mouse', -1.43, .773, -1.85, -Math.PI/2);
prop('tree', 1.2, 0, -1.8, 0);                    // the gorilla works up a tree, on a laptop
prop('laptop', 1.72, 1.30, -1.8, Math.PI/2);
prop('banana', 1.62, 1.305, -1.55, .6);
prop('desk', -2.4, 0, 2.95, Math.PI/2);
keep('monitor', prop('monitor_a', -2.58, .772, 2.58, 1.40));
keep('keyboard', prop('keyboard', -2.16, .773, 2.95, Math.PI/2));
prop('mouse', -2.16, .773, 2.59, Math.PI/2);
keep('mug', prop('mug', -2.42, .838, 3.58, 2.5));
prop('rack', -4.94, 0, .7, Math.PI/2);
prop('rack2', 4.94, 0, 1.8, -Math.PI/2); // the novelty rack, on the east wall
prop('table', 4.2, 0, .5, -Math.PI/2);
const cabinetObj = prop('cabinet', 4.55, 0, -3.9, 0);
prop('armchair', 2.2, 0, -3.95, 0);
const coolerObj = prop('cooler', -4.55, 0, -4.1, .5);
const clockObj = prop('clock', 0, 2.35, -4.49, 0);
keep('plant', prop('plant', -.6, .15, -4.2, 0));
keep('plant', prop('plant', 4.55, 1.38, -3.9, 1));

prop('lab');
for (const [c, z] of [[0xff5cc8, 6.4], [0x58c8ff, 9.6]]) { const l = new THREE.PointLight(c, 5, 9, 1.5); l.position.set(0, 2.7, z); scene.add(l); }
const GUN_SPOTS = [['shrink_ray', -3.6], ['freeze_ray', -2.0], ['grav_gun', -.4], ['balloon_gun', 1.2], ['leaf_blower', 2.8]];
for (const [, x] of GUN_SPOTS) prop('pedestal', x, 0, 10.9);
prop('pedestal', 4.4, 0, 8.0, -Math.PI/2); prop('pedestal', 4.4, 0, 10.0, -Math.PI/2);
prop('table', -4.4, 0, 6.5, Math.PI/2); prop('table', -4.4, 0, 8.9, Math.PI/2);
prop('button_base', .2, 0, 8);
prop('table', 4.4, 0, 6.2, -Math.PI/2); prop('table', 2.3, 0, 9.0, Math.PI/2);
function sign(lines, x, y, z, yaw, w, h, color = '#ffe45c', back = '#1c1830') {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512*h/w);
  const x2 = c.getContext('2d'); x2.fillStyle = back; x2.fillRect(0, 0, c.width, c.height);
  x2.strokeStyle = color; x2.lineWidth = 10; x2.strokeRect(8, 8, c.width - 16, c.height - 16);
  x2.fillStyle = color; x2.textAlign = 'center'; x2.textBaseline = 'middle';
  lines.forEach((t, i) => { let px = Math.floor(c.height/(lines.length + .8)); do { x2.font = `900 ${px--}px system-ui, sans-serif`; } while (x2.measureText(t).width > c.width - 44); x2.fillText(t, c.width/2, c.height*(i + 1)/(lines.length + 1)); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.set(x, y, z); m.rotation.y = yaw; scene.add(m);
}
sign(['THE LAB', 'please touch everything'], 3.4, 2.82, 4.485, Math.PI, 1.7, .56);
sign(['THE LAB'], 0, 2.35, 11.48, Math.PI, 2.6, .62, '#5cffb0');
sign(['DO NOT PRESS'], .2, .62, 7.735, Math.PI, .46, .13, '#ffffff', '#b3202a');
sign(['NEW IN', 'throw them too!'], 4.975, 1.75, 6.2, -Math.PI/2, 1.3, .5, '#ffe45c');
for (const [, x] of GUN_SPOTS) sign(['?'], x, 1.85, 11.48, Math.PI, .36, .36, '#ff5cc8');
sign(matchMedia('(pointer: coarse)').matches ? ['Tap the book for your', 'discovery journal'] : ['Press J for your', 'discovery journal'], -4.975, 2.2, 7.7, Math.PI/2, 1.7, .6, '#58c8ff');
const BOXES = [ // x0, x1, z0, z1, height
  [-1.63, -.77, -3.15, -1.25, .775], [.9, 1.5, -2.1, -1.5, 3.3], [3.87, 4.53, -.35, 1.35, .75], [4.23, 4.9, -4.25, -3.55, 1.24],
  [1.70, 2.70, -4.4, -3.55, .6], [-4.9, -4.3, -4.4, -3.85, .96],
  [-2.83, -1.97, 2.0, 3.9, .775],                                       // the man's desk
  [-5.1, 2.5, 4.48, 4.66, 3.3], [4.3, 5.1, 4.48, 4.66, 3.3],            // wall between the rooms
  [4.07, 4.73, 5.35, 7.05, .75], [1.97, 2.63, 8.15, 9.85, .75],         // new weapon tables
  [4.36, 4.84, 10.76, 11.24, .16], [-4.84, -4.36, 10.46, 10.94, .16], [-4.84, -4.36, 4.76, 5.24, .16], // jar stands
  ...[-3.6, -2.0, -.4, 1.2, 2.8].map(x => [x - .29, x + .29, 10.62, 11.2, .9]),
  [4.12, 4.68, 7.72, 8.28, .9], [4.12, 4.68, 9.72, 10.28, .9],
  [-4.73, -4.07, 5.65, 7.35, .75], [-4.73, -4.07, 8.05, 9.75, .75], [-.07, .47, 7.73, 8.27, .93],
];
const SOLIDS = [ ...BOXES.slice(2).filter(b => !(b[0] === -2.83 && b[2] === 2.0)),
  [-2.83, -1.97, 2.0, 3.9, .775, .715], [-2.75, -2.05, 2.09, 2.49, .715, .33], [-2.79, -2.75, 2.09, 3.81, .715, .35],
  [.9, 1.5, -2.1, -1.5, 3.3], [1.3, 2.8, -1.93, -1.67, 1.0, .75],      // the gorilla's tree trunk and his branch
  [-1.63, -.77, -3.15, -1.25, .775, .715],   // desk top
  [-1.55, -.85, -1.74, -1.34, .715, .33],    // drawer unit
  [-.85, -.81, -3.06, -1.34, .715, .35],     // back panel
  [2.5, 4.3, 4.48, 4.66, 3.3, 2.4],          // lintel over the doorway
];
const clear = (a, b) => (a.z - 4.57)*(b.z - 4.57) > 0 || Math.abs(a.x + (b.x - a.x)*((4.57 - a.z)/((b.z - a.z) || 1)) - 3.4) < .88;
const world = {
  get gravity() { return G.value; },
  collidePoint(p, prev, r) {
    const touch = (axis, value) => {
      p[axis] = value;
      if (axis === 'y') { prev.x = lerp(prev.x, p.x, .18); prev.z = lerp(prev.z, p.z, .18); }
      else prev[axis] = value;
    };
    if (p.y < r) touch('y', r);
    if (p.x < -4.93 + r) touch('x', -4.93 + r); if (p.x > 4.93 - r) touch('x', 4.93 - r);
    if (p.z < -4.43 + r) touch('z', -4.43 + r); if (p.z > 11.5 - r) touch('z', 11.5 - r);
    if (p.y > 3.17 - r) touch('y', 3.17 - r);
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
    p.x = clamp(p.x, -4.9 + r, 4.9 - r); p.z = clamp(p.z, -4.4 + r, 11.45 - r);
    for (let [x0, x1, z0, z1] of BOXES) {
      if (x0 < -4.2) x0 = -5.5; if (x1 > 4.2) x1 = 5.5; // no squeezing between furniture and a side wall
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
  route(a, b) { // go through the doorway when the target is in the other room
    const inLab = a.z > 4.57;
    if (inLab === (b.z > 4.57)) return this.waypoint(a, b);
    const near = V(3.4, 0, inLab ? 5.25 : 3.9), far = V(3.4, 0, inLab ? 3.6 : 5.55);
    if (Math.abs(a.x - 3.4) < .5 && Math.abs(a.z - 4.57) < .85) return far;
    return this.waypoint(a, near);
  },
  waypoint(a, b) { // walk round furniture by way of a corner
    if (!this.blocked(a, b, .3)) return b;
    let best = b, score = 1e9;
    for (const [x0, x1, z0, z1] of BOXES) for (const x of [x0 - .5, x1 + .5]) for (const z of [z0 - .5, z1 + .5]) {
      const c = V(x, 0, z);
      if (Math.abs(x) > 4.5 || z < -4.05 || z > 11.05 || a.distanceTo(c) < .15 || this.blocked(a, c, .3)) continue;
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
  jelly: { label: 'Jelly stick', dmg: 8, knock: .5, time: .4, reach: 2.2, sound: 'boing', force: 3.0 },
};
Object.assign(THROW, SPECIALS);
MELEE.glove = { label: 'Spring Boxing Glove', mystery: 'springy something', dmg: 12, knock: 3, time: .7, reach: 3.0, sound: 'boing', force: 10 };
for (const n of ['shoe_l', 'shoe_r']) THROW[n] = { label: "The Man's Shoe", dmg: 9, knock: .5, r: .075, sound: 'thud' };
Object.assign(MELEE, EXTRA_MELEE, NOVELTY_MELEE);
const items = [];
function addItem(type, x, y, z, yaw = 0, roll = 0) {
  const melee = !!MELEE[type], gadget = !!GADGETS[type], tool = !!TOOLS[type];
  const obj = prop(type, x, y, z, yaw); obj.rotation.z = roll;
  const def = melee ? MELEE[type] : gadget ? GADGETS[type] : tool ? TOOLS[type] : THROW[type];
  const it = { type, melee, gadget, tool, def, shot: def, obj, home: { p: V(x, y, z), q: obj.quaternion.clone() },
    state: 'home', vel: V(), spin: V(), t: 0 };
  if (type === 'jelly' || type === 'sausage') it.jelly = createJelly(obj, protos, camera, type);
  items.push(it); return it;
}
['pan','bat','fish','hammer'].forEach((n, i) => addItem(n, -4.78, [1.42, 1.25, 1.22, 1.28][i], .7 + [1.5, .5, -.5, -1.5][i], Math.PI/2));
addItem('jelly', -4.78, 1.27, -1.8, Math.PI/2);
['slingshot', 'tickler', 'sausage', 'marrow', 'trombone'].forEach((n, i) => addItem(n, 4.78, [1.30, 1.27, 1.27, 1.27, 1.29][i], 1.8 + [-1.6, -.8, 0, .8, 1.6][i], -Math.PI/2));
addItem('pillow', 2.2, .50, -3.95, 2.2); addItem('whoopee', 4.52, 1.275, -3.68, .4); // on the armchair, and on top of the cabinet
addItem('mug', 4.1, .815, -.18, 2.2); addItem('stapler', 4.08, .79, .12, 1.2);
addItem('throw_keyboard', 4.12, .78, .52, -Math.PI/2); addItem('chicken', 4.12, .885, .94, -Math.PI/2);
addItem('plant', 4.14, .90, 1.23); addItem('mug', -1.28, .84, -1.45, .8);
addItem('chicken', -.1, .13, 3.0, 2.4); addItem('plant', 2.0, .15, 3.9);
for (const [type, x] of GUN_SPOTS) addItem(type, x, type === 'leaf_blower' ? 1.12 : 1.04, 10.9, type === 'leaf_blower' ? Math.PI/2 : -Math.PI/2);
addItem('glove', 4.4, 1.05, 8.0, -Math.PI/2);
addItem('peel', -4.35, .78, 5.95); addItem('disco_bomb', -4.35, .85, 6.5); addItem('bee_jar', -4.35, .865, 7.05, Math.PI/2);
addItem('pie', -4.35, .80, 8.35); addItem('bananas', -4.35, .845, 8.9, Math.PI/2); addItem('peel', -4.35, .78, 9.45, 1.4);
addItem('shoe_l', -2.05, .06, 2.50, 1.15); addItem('shoe_r', -2.05, .06, 3.40, 1.95);
const lay = (it, x, y, z) => { it.obj.rotation.set(x, y, z); it.home.q.copy(it.obj.quaternion); }; // lie it down
addItem('bowling_ball', 4.4, .92, 5.65, -Math.PI/2); lay(addItem('boomerang', 4.5, .775, 6.15), -Math.PI/2, 0, -.5); addItem('plunger', 4.4, .89, 6.8);
addItem('extinguisher', 2.3, .975, 8.4, Math.PI/2); lay(addItem('umbrella', 2.12, .835, 8.75), Math.PI/2, 0, 0); addItem('magnet', 2.42, .88, 9.65, Math.PI/2);
addItem('stapler', 2.45, .8, 9.1, .6); addItem('stapler', -1.9, .05, 7.4, 2.2); lay(addItem('pan', 1.1, .06, 7.0), Math.PI/2, 0, 1.9);
const goldItem = addItem('gold_chicken', 4.4, 1.03, 10.0, -Math.PI/2); goldItem.obj.visible = false;
function resetItem(it) {
  it.state = 'home'; it.obj.visible = true; it.obj.position.copy(it.home.p); it.obj.quaternion.copy(it.home.q);
  it.obj.scale.setScalar(1); it.jelly?.straighten(); it.vel.set(0,0,0); it.shot = it.def; it.pulledBy = null; it.cling = null;
  if (it.obj.parent !== scene) scene.add(it.obj);
}

const debris = [];
function burst(name, pos, n, speed, life = 3) {
  for (let i = 0; i < n; i++) {
    const o = prop(name === 'shard_ice' ? 'shard' : name, pos.x, pos.y, pos.z, rand(0, 6));
    if (name === 'shard_ice') shardColour(o);
    debris.push({ o, v: V(rand(-1,1), rand(.2,1.4), rand(-1,1)).multiplyScalar(speed), spin: V(rand(-9,9), rand(-9,9), rand(-9,9)), life });
  }
}
const iceShardMat = new THREE.MeshStandardMaterial({ color: 0xcdf0ff, roughness: .15, flatShading: true });
function shardColour(o) { o.traverse(m => { if (m.isMesh) m.material = iceShardMat; }); o.scale.setScalar(1.7); }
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
  seat: V(2.30, .55, -1.8), homeYaw: -Math.PI/2, chairHome: V(2.36, 0, -1.8), hasPhone: false, noChair: true, cry: () => SFX.grunt(), scream: () => SFX.roar(), shout: 'RAAAAH!' });
const man = makeFoe({ id: 'man', file: manFile, root: 'Man', rig: PIG_RIG, maxHp: 120, toughness: 1.15, walk: 1.8, hurry: 2.3,
  seat: V(-1.60, 0, 2.95), homeYaw: -Math.PI/2, chairHome: V(-1.54, 0, 2.95), hasPhone: false, cry: () => SFX.huh(), scream: () => SFX.yell(), shout: 'OI!' });
ape.chair.visible = false; // he sits on a branch, not a chair
const CLIMB = V(1.2, 0, -1.2); // where he starts climbing back up the trunk
const foes = [pig, ape, man];
// floating Zs over the sleeping man
const zzzTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.font = '900 52px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 7; x.strokeStyle = '#1c2b4a'; x.strokeText('Z', 32, 34); x.fillStyle = '#ffffff'; x.fillText('Z', 32, 34); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const zeds = []; let zedT = 0;
function updateZeds(dt) {
  const sleeping = man.hp > 0 && man.state === 'sit' && man.pose && game.mode === 'play';
  if (sleeping && (zedT -= dt) <= 0) {
    zedT = 1.05;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: zzzTex, transparent: true, depthWrite: false })); sp.position.copy(man.pose.H).add(V(.05, .3, .12)); sp.scale.setScalar(.12);
    scene.add(sp); zeds.push({ sp, t: 0, drift: rand(-.25, .25) });
    if (Math.hypot(player.pos.x - man.pos.x, player.pos.z - man.pos.z) < 7) tone(95, 70, .7, 'sawtooth', .05); // a snore
  }
  for (let i = zeds.length - 1; i >= 0; i--) {
    const z = zeds[i]; z.t += dt; z.sp.position.y += .24*dt; z.sp.position.x += z.drift*dt; z.sp.scale.setScalar(.12 + z.t*.1); z.sp.material.opacity = Math.max(0, 1 - z.t/2.2);
    if (z.t > 2.2 || !sleeping && z.t > .6) { scene.remove(z.sp); z.sp.material.dispose(); zeds.splice(i, 1); }
  }
}
const toWorld = (J, pos, yaw, s = 1) => {
  const out = {}; for (const n of NAMES) out[n] = J[n].clone().multiplyScalar(s).applyAxisAngle(V(0,1,0), yaw).add(pos); return out;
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
function apeClimb(phase) { // arms over the head, reaching up the trunk
  const s = Math.sin(phase);
  return ape_({ hipY: .83, lean: .3, headPitch: -.55, rawHands: true,
    hands: { L: V(.26, 1.35 + s*.18, .5), R: V(-.26, 1.35 - s*.18, .5) },
    feet: { L: V(.22, .2 + Math.max(0, -s)*.2, .3), R: V(-.22, .2 + Math.max(0, s)*.2, .3) }, kneePole: V(0, .6, 1) });
}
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

// the man is fast asleep at his desk, head on his arms
function manSit(t) {
  const breathe = Math.sin(t*1.5), twitch = Math.max(0, Math.sin(t*.37 + 1))*Math.max(0, Math.sin(t*9))*.01;
  return makePose({ hipY: .64, lean: .52 + breathe*.012, headPitch: .85 + breathe*.02,
    hands: { L: V(.17, .80 + twitch, .50), R: V(-.17, .80, .46) }, elbowPole: { L: V(1, -.2, .2), R: V(-1, -.2, .2) },
    feet: { L: V(.17, .17, .38), R: V(-.17, .17, .41) }, kneePole: V(0, 1, .6) });
}
// on all fours with the rump in the air, wriggling (more when pushed, tickled or sat on a cushion)
function pinnedPose(f, t) {
  const wob = Math.max(0, f.wob ?? 0), gig = f.giggle > 0 ? 1 : 0, mun = f.munch > 0;
  const wig = Math.sin(t*(7 + wob*14 + gig*9))*(1 + wob*2.5 + gig*2);
  const rHand = mun ? V(-.2, .5 + Math.abs(Math.sin(t*7))*.07, .42) : V(-.22, .05, .62 - wig*.03);
  return makePose({ rig: f.rig, hipY: .62 + Math.abs(Math.sin(t*3.5))*.015 + gig*Math.abs(Math.sin(t*15))*.035, lean: 1.38, twist: wig*.12,
    headPitch: mun ? .05 + Math.abs(Math.sin(t*7))*.1 : .35 + Math.sin(t*5)*.1 - wob*.3, rawHands: true,
    hands: { L: V(.22, .05, .62 + wig*.03), R: rHand }, feet: { L: V(.2, .09, -.3), R: V(-.2, .09, -.3) }, kneePole: V(0, -.3, 1) });
}
// the gorilla, laughing and pointing at somebody who is stuck
function gawkPose(t) {
  const sh = Math.sin(t*17)*.014;
  return ape_({ hipY: .84 + sh, lean: .14, headPitch: -.42 + Math.sin(t*17)*.05, rawHands: true,
    hands: { L: V(.3, .82 + sh*2, .4), R: V(-.34, 1.12, .92 + Math.sin(t*5)*.04) }, elbowPole: { L: V(1, -.3, -.3), R: V(-1, .2, .3) } });
}
function manYawn(t) { // a long stretch
  const u = Math.min(t/2.4, 1), s = Math.sin(u*Math.PI);
  return makePose({ hipY: .875, lean: -.14*s, headPitch: -.45*s, hands: { L: V(.3 - s*.1, .86 + s*.95, .05), R: V(-.3 + s*.1, .86 + s*.95, .05) },
    feet: { L: V(.22, .17, 0), R: V(-.22, .17, 0) } });
}
const keys3 = (u, list) => { // interpolate between [time, vector] keys
  for (let i = 1; i < list.length; i++) if (u <= list[i][0])
    return list[i-1][1].clone().lerp(list[i][1], ease((u - list[i-1][0]) / (list[i][0] - list[i-1][0])));
  return list[list.length-1][1].clone();
};
const ATTACKS = {
  shove: { time: .95, hit: .55, pose: u => makePose({ lean: keys3(u, [[0,V(.03)], [.4,V(-.1)], [.62,V(.34)], [1,V(.03)]]).x,
    hands: Object.fromEntries([[1,'L'],[-1,'R']].map(([s,n]) => [n, keys3(u, [[0,V(s*.5,.9,.1)], [.42,V(s*.26,1.25,.08)], [.62,V(s*.17,1.28,.66)], [1,V(s*.5,.9,.1)]])])),
    feet: { L: V(.21,.17,.26), R: V(-.21,.17,-.18) } }) },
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
  lab.resetFoe(pig);
  Object.assign(pig, { pos: pig.seat.clone(), yaw: pig.homeYaw, hp: pig.maxHp, angry: false, poise: 0, headYaw: 0, phase: 0, cooldown: 1,
    flinch: V(), flinchVel: V(), flinchAt: V(), pose: null, prevPose: null, vel: {}, idle: 0, armour: 0, hitDone: false,
    attack: null, chargeDir: V(), from: null, phoneBack: 0, chairVel: V(), chairHit: false, chairUsed: false,
    wob: 0, giggle: 0, munch: 0, depth: 0, gawking: false, pinT: 0 });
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
  if (!pig.noChair) { pig.chairVel.set(Math.sin(pig.homeYaw)*-2.2, 0, flat.z*1.4); pig.chairHit = true; }
  if (pig === ape) lab.discover('treefall');
  say(pig.shout);
}
function hurtPig(pig, dmg, knock, point, dir, force) {
  if (pig.hp <= 0 || game.mode !== 'play') return false;
  if (pig.state === 'pinned') { // stuck on the floor: they can be hurt but not knocked about
    pig.hp = Math.max(0, pig.hp - dmg*.5); pig.angry = true; spark(point); game.hitMark = .18; pig.cry(); arms.jolt(pig, dmg >= 8 ? 1.1 : .6);
    if (pig.hp <= 0) { feel.impact(.12); feel.slowmo(1.6); pig.doll.start(pig.pose, pig.vel); setPig(pig, 'ko'); pig.halo.visible = true; checkWin(); }
    else if (dmg >= 12) feel.impact(.075);
    return true;
  }
  if (pig.state === 'frozen') { // the ice breaks: a big combo hit
    dmg = dmg*2.2 + 8; knock = 5; force = Math.max(force, 6);
    lab.removeIce(pig); pig.immune = 6; burst('shard_ice', pig.pose.C, 26, 3.2); SFX.smash(); say('SHATTER!'); lab.discover('shatter');
    pig.vel = {}; setPig(pig, 'chase');
    lab.rouse(pig);
  } else if (pig.scale < .8) { dmg *= 1.5; knock *= 2; force *= 1.4; }
  const down = LIMP.includes(pig.state);
  pig.hp = Math.max(0, pig.hp - (down ? dmg*.4 : dmg));
  pig.angry = true;
  spark(point); game.hitMark = .18;
  const impulse = dir.clone().normalize().multiplyScalar(force);
  if (pig.hp <= 0) {
    feel.impact(.12); feel.slowmo(1.6);
    const wasSitting = SEATED.includes(pig.state);
    if (!down) knockdown(pig, point, impulse.multiplyScalar(1.4)); else pig.doll.push(point, impulse, .6);
    if (wasSitting && !pig.noChair) { pig.chairVel.set(Math.sin(pig.homeYaw)*-2.2, 0, 0); pig.chairHit = true; }
    setPig(pig, 'ko'); pig.halo.visible = true; checkWin(); return true;
  }
  if (down) { pig.doll.push(point, impulse, .5); return true; }
  if (dmg >= 12) feel.impact(.075);
  pig.poise += knock / pig.toughness * (pig.armour > 0 ? .35 : 1);
  const atDesk = SEATED.includes(pig.state);
  if (atDesk || pig.poise >= 1) feel.impact(.06);
  if (atDesk) knockOffChair(pig, point, impulse, force);
  else if (pig.poise >= 1) knockdown(pig, point, impulse);
  else {
    pig.flinchAt.copy(point); pig.flinchVel.addScaledVector(impulse, .55 / pig.toughness);
    pig.cry();
    if (['attack', 'charge', 'return', 'eat', 'climb', 'yawn'].includes(pig.state)) { setPig(pig, 'chase'); pig.cooldown = .5; }
  }
  return true;
}
// you only win once all three of them are down
function checkWin() {
  const left = foes.filter(f => f.hp > 0);
  if (!left.length) endRound(true);
  else say(`${left.length === 1 ? 'Two' : 'One'} down! Still standing: ${left.map(f => ({ pig: 'the pig', ape: 'the gorilla', man: 'the man' })[f.id]).join(' and ')}`);
}

function chooseAttack(pig, dist, sight) {
  if (pig === man) {
    if (dist < 1.35) return Math.random() < .5 ? 'shove' : 'slap';
    return sight && dist > 2.4 && Math.random() < .5 ? 'charge' : null;
  }
  if (pig === ape) {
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
  lab.tick(pig, dt);
  const small = pig.scale < .8;
  const isApe = pig === ape, forwardHome = V(Math.sin(pig.homeYaw), 0, Math.cos(pig.homeYaw));
  pig.t += dt; pig.cooldown -= dt; pig.armour -= dt; pig.poise = Math.max(0, pig.poise - dt*.28);
  const toP = V(player.pos.x - pig.pos.x, 0, player.pos.z - pig.pos.z), dist = toP.length();
  let local = null, wantHead = 0;
  const lookRel = () => clamp(Math.atan2(Math.sin(faceYaw(pig) - pig.yaw), Math.cos(faceYaw(pig) - pig.yaw)), -1.1, 1.1);
  const stand = t => isApe ? apeStand(t) : standPose(t), walking = (ph, run, t) => isApe ? apeWalk(ph, run) : walkPose(ph, run, t);
  const sitting = t => isApe ? apeSit(t) : pig === man ? manSit(t) : sitPose(t);

  switch (pig.state) {
    case 'sit':
      if (player.pos.z < 4.5) pig.idle += dt; local = sitting(pig.t);
      if (isApe && !pig.angry && pig.hp > 0 && pig.t > 1.5 && game.mode === 'play' && foes.some(f => f !== pig && f.state === 'pinned')) { pig.gawking = false; setPig(pig, 'gawk'); say('Ooh? Ooh ooh?'); }
      // only the pig gets cross on her own; the gorilla carries on working until you hit him
      if (pig.hasPhone && game.mode === 'play' && ((dist < 2.1 && player.pos.z < 4.5) || pig.idle > 45)) provoke(pig, dist < 2.1 ? 'Do you MIND? OINK!' : "Right. That's it!");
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
      if (u >= 1) { setPig(pig, 'chase'); pig.cooldown = .4; say(isApe ? 'OOH OOH AH!' : pig === man ? 'Right, that does it!' : 'Come here!'); }
      break;
    }
    case 'chase': {
      const sight = !world.blocked(pig.pos, player.pos, .15);
      const goal = world.route(pig.pos, V(player.pos.x, 0, player.pos.z));
      const way = V(goal.x - pig.pos.x, 0, goal.z - pig.pos.z);
      const speed = dist > (small ? .62 : 1.05) || !sight ? (pig.hp < pig.maxHp*.4 ? pig.hurry : pig.walk) * (small ? 1.2 : 1) * (lab.moon() ? .6 : 1) : 0;
      turnTo(pig, Math.atan2(way.x, way.z), 5, dt);
      pig.pos.addScaledVector(way.normalize(), speed*dt); world.walk(pig.pos, .38*pig.scale);
      pig.phase += dt*speed*(small ? 8 : 4.6);
      local = speed ? walking(pig.phase, pig.hp < pig.maxHp*.4 ? .6 : .15, pig.t) : stand(pig.t);
      wantHead = lookRel();
      if (pig.cooldown <= 0 && game.mode === 'play') {
        const a = small && dist > .85 ? null : chooseAttack(pig, dist, sight);
        if (a === 'charge') { setPig(pig, 'charge'); if (isApe) SFX.chest(); else SFX.squeal(); say(pig.shout); }
        else if (a) { pig.attack = a; pig.hitDone = false; setPig(pig, 'attack'); if (a === 'phone') SFX.ring(); }
        else if (dist > 2.4) pig.cooldown = .6;
      }
      break;
    }
    case 'return': {
      if (pig.angry) { setPig(pig, 'chase'); local = stand(pig.t); break; }
      const door = isApe ? CLIMB : V(pig.chairHome.x + (pig.homeYaw > 0 ? -.55 : .55), 0, pig.chairHome.z + .75);
      const goal = world.route(pig.pos, door), way = V(goal.x - pig.pos.x, 0, goal.z - pig.pos.z);
      turnTo(pig, Math.atan2(way.x, way.z), 5, dt);
      pig.pos.addScaledVector(way.normalize(), 1.5*dt); world.walk(pig.pos, .34);
      pig.phase += dt*6.5; local = walking(pig.phase, 0, pig.t);
      if (isApe && (Math.hypot(pig.pos.x - door.x, pig.pos.z - door.z) < .3 || pig.t > 9)) {
        pig.pos.copy(CLIMB); pig.yaw = Math.PI; setPig(pig, 'climb'); // face the trunk
      } else if (!isApe && (Math.hypot(pig.pos.x - door.x, pig.pos.z - door.z) < .35 || pig.t > 9)) {
        pig.pos.copy(pig.seat); pig.yaw = pig.homeYaw; pig.chair.position.copy(pig.chairHome); pig.chair.rotation.y = pig.homeYaw;
        pig.chairVel.set(0,0,0); pig.idle = 0; setPig(pig, 'sit'); say(pig.hasPhone ? 'Hmph.' : pig === man ? 'Zzzzzz…' : 'Back to work.');
      }
      break;
    }
    case 'climb': { // back up the tree: up the trunk, along the branch, and sit down
      if (pig.angry) { setPig(pig, 'chase'); local = stand(pig.t); break; }
      const UP = 1.8, SIT = 1.1, t = pig.t;
      if (t < UP) {
        pig.pos.set(CLIMB.x, ease(t/UP)*.95, CLIMB.z); local = apeClimb(t*6.5); wantHead = 0;
      } else {
        const v = ease(Math.min((t - UP)/SIT, 1)), d = Math.atan2(Math.sin(pig.homeYaw - Math.PI), Math.cos(pig.homeYaw - Math.PI));
        pig.pos.set(lerp(CLIMB.x, pig.seat.x, v), lerp(.95, pig.seat.y, v), lerp(CLIMB.z, pig.seat.z, v)); pig.yaw = Math.PI + d*v;
        local = blendPose(apeClimb(UP*6.5), apeSit(t), v);
        if (t >= UP + SIT) { pig.pos.copy(pig.seat); pig.yaw = pig.homeYaw; pig.idle = 0; setPig(pig, 'sit'); say('Back to work.'); }
      }
      break;
    }
    case 'pinned': { // stuck on the floor until somebody pulls the stick out
      pig.wob = Math.max(0, (pig.wob ?? 0) - dt);
      if ((pig.giggle = Math.max(0, (pig.giggle ?? 0) - dt)) > 0 && (pig.laughT = (pig.laughT ?? 0) - dt) <= 0) { pig.laughT = .42; tone(520 + Math.random()*320, 820, .12, 'square', .08); }
      if (pig.munch > 0) { pig.munch -= dt; if ((pig.chewT = (pig.chewT ?? 0) - dt) <= 0) { pig.chewT = .38; noise(.06, 900, .12); } if (pig.munch <= 0) say('*burp*'); }
      // walking into somebody who is stuck makes the stick boing
      if (game.mode === 'play' && (pig.bumpT = (pig.bumpT ?? 0) - dt) <= 0 && dist < .8 && (keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || keys.ArrowUp)) {
        pig.bumpT = .6; arms.jolt(pig, .9); SFX.boing(); pig.wob = Math.max(pig.wob, .35);
      }
      local = pinnedPose(pig, pig.t); wantHead = 0;
      if (pig.t % 1.7 < dt) pig.cry();
      break;
    }
    case 'gawk': { // down out of the tree to stand and laugh at somebody who is stuck
      const target = foes.find(f => f !== pig && f.state === 'pinned');
      if (pig.angry || pig.hp <= 0) { setPig(pig, 'chase'); local = stand(pig.t); break; }
      if (!target && pig.t > .3) { say('Heh heh. Back to work.'); setPig(pig, 'return'); local = stand(pig.t); break; }
      const SIT = 1.1, DN = 1.8, t = pig.t;
      if (t < SIT) { // off the branch and on to the trunk
        const v = ease(t/SIT), d = Math.atan2(Math.sin(pig.homeYaw - Math.PI), Math.cos(pig.homeYaw - Math.PI));
        pig.pos.set(lerp(pig.seat.x, CLIMB.x, v), lerp(pig.seat.y, .95, v), lerp(pig.seat.z, CLIMB.z, v)); pig.yaw = Math.PI + d*(1 - v);
        local = blendPose(apeSit(t), apeClimb(0), v); wantHead = 0;
      } else if (t < SIT + DN) { // down the trunk
        const u = (t - SIT)/DN; pig.pos.set(CLIMB.x, (1 - ease(u))*.95, CLIMB.z); pig.yaw = Math.PI; local = apeClimb((SIT + DN - t)*6.5); wantHead = 0;
      } else {
        const away = V(CLIMB.x - target.pos.x, 0, CLIMB.z - target.pos.z).normalize();
        const spot = target.pos.clone().addScaledVector(away, 1.9); spot.y = 0;
        const gap = Math.hypot(spot.x - pig.pos.x, spot.z - pig.pos.z);
        pig.pos.y = 0;
        if (gap > .3 && !pig.gawking) {
          const goal = world.route(pig.pos, spot), way = V(goal.x - pig.pos.x, 0, goal.z - pig.pos.z);
          turnTo(pig, Math.atan2(way.x, way.z), 5, dt); pig.pos.addScaledVector(way.normalize(), 1.7*dt); world.walk(pig.pos, .34);
          pig.phase += dt*6.5; local = walking(pig.phase, 0, pig.t); wantHead = 0;
        } else {
          if (!pig.gawking) { pig.gawking = true; lab.discover('gawk'); say('OO OO OO OO OO!'); }
          turnTo(pig, Math.atan2(target.pos.x - pig.pos.x, target.pos.z - pig.pos.z), 6, dt);
          local = gawkPose(pig.t); wantHead = 0;
          if ((pig.laughT = (pig.laughT ?? 0) - dt) <= 0) { pig.laughT = .5; SFX.grunt(); }
        }
      }
      break;
    }
    case 'yawn': // the man stretches, rubs his eyes and goes back to bed… his desk
      if (pig.angry) { setPig(pig, 'chase'); local = stand(pig.t); break; }
      local = manYawn(pig.t); wantHead = 0;
      if (pig.t > 2.6) setPig(pig, 'return');
      break;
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
        if (!pig.hitDone && dist < (small ? .55 : .95) && clear(pig.pos, player.pos)) { pig.hitDone = true; hurtPlayer((isApe ? 20 : 18)*(small ? .35 : 1), pig.chargeDir, 6.5*pig.scale); SFX.thud(); }
        if (intended.distanceTo(pig.pos) > .04 && pig.t > (isApe ? 1.1 : .85)) { // ran into something
          pig.pose = toWorld(local, before, pig.yaw, pig.scale);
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
      if (pig.t > 3 && (pig.doll.energy < .0009 || pig.t > 6) && !pig.flung && (pig.pose.P.y < 1.25 || pig.t > 10) && !(lab.moon() && pig.t < 4)) { // down long enough to line up a throw
        pig.from = {}; for (const n of NAMES) pig.from[n] = pig.doll.pos[n].clone();
        pig.pos.set(pig.doll.pos.P.x, 0, pig.doll.pos.P.z); world.walk(pig.pos, .38); pig.yaw = faceYaw(pig); setPig(pig, 'getup');
      }
      break;
    case 'getup': {
      const u = pig.t / 2;
      const crouch = toWorld(makePose({ rig: pig.rig, hipY: .5, lean: .75, headPitch: -.45, hands: { L: V(.38,.3,.5), R: V(-.38,.3,.5) },
        feet: { L: V(.24,.17,.12), R: V(-.24,.17,-.2) } }), pig.pos, pig.yaw, pig.scale);
      pig.pose = u < .55 ? blendPose(pig.from, crouch, ease(u/.55)) : blendPose(crouch, toWorld(stand(0), pig.pos, pig.yaw, pig.scale), ease((u - .55)/.45));
      for (const n of NAMES) { pig.pose[n].x = clamp(pig.pose[n].x, -4.9, 4.9); pig.pose[n].z = clamp(pig.pose[n].z, -4.4, 11.45); }
      if (u >= 1) { setPig(pig, pig.angry ? 'chase' : 'return'); pig.cooldown = .55; pig.armour = 2.2; pig.cry(); }
      break;
    }
    case 'ko': case 'carried':
      pig.doll.step(dt, world); pig.pose = pig.doll.pos;
      break;
    case 'gloat': {
      const j = Math.abs(Math.sin(pig.t*5))*.07;
      local = isApe ? apeBeat(pig.t) : makePose({ hipY: .86 + j, lean: -.06, hands: { L: V(.5,1.72,.12), R: V(-.5,1.72,.12) }, feet: { L: V(.22,.17 + j,0), R: V(-.22,.17 + j,0) } });
      turnTo(pig, faceYaw(pig), 3, dt);
      break;
    }
    default: local = lab.act(pig, dt);
  }

  // anyone who ends up off their branch comes down to the floor
  if (pig.pos.y > 0 && !['sit', 'notice', 'standup', 'climb', 'gawk', 'ragdoll', 'ko', 'carried', 'getup', 'frozen'].includes(pig.state)) pig.pos.y = Math.max(0, pig.pos.y - 6*dt);
  if (local) {
    if (lab.moon() && !SEATED.includes(pig.state)) for (const n of NAMES) local[n].y += Math.abs(Math.sin(pig.t*3.2))*.22;
    const target = toWorld(local, pig.pos, pig.yaw, pig.scale);
    for (const n of NAMES) { target[n].x = clamp(target[n].x, -4.9, 4.9); target[n].z = clamp(target[n].z, -4.4, 11.45); } // no arms through walls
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
  if (pig.flinch.lengthSq() > 1e-6 && !LIMP.includes(pig.state) && pig.state !== 'frozen') {
    shown = {};
    for (const n of NAMES) {
      const w = (n.startsWith('an') || n.startsWith('to')) ? 0 : Math.exp(-pig.pose[n].distanceToSquared(pig.flinchAt)/.16);
      shown[n] = pig.pose[n].clone().addScaledVector(pig.flinch, w);
    }
  }
  pig.headYaw = lerp(pig.headYaw, wantHead, 1 - Math.exp(-8*dt));
  pig.body.apply(shown, pig.headYaw, pig.state === 'frozen' ? 0 : dt); pinFx.update(pig, dt);
  if (pig.halo.visible) { pig.halo.position.copy(shown.H).add(V(0,(isApe ? .55 : .42)*pig.scale,0)); pig.halo.rotation.y += dt*3; }
  if (pig.hasPhone) updatePhone(pig, dt, shown);
  updateChair(pig, dt);
}

function doAttackHit(pig, kind) {
  const power = pig.scale < .8 ? .35 : 1, wall = !clear(pig.pos, player.pos);
  const fwd = V(Math.sin(pig.yaw), 0, Math.cos(pig.yaw));
  const to = V(player.pos.x - pig.pos.x, 0, player.pos.z - pig.pos.z), d = to.length();
  if (kind === 'pound') {
    SFX.thud(); player.shake = Math.max(player.shake, .2);
    if (!wall && d < 1.75*Math.max(pig.scale, .6) && fwd.dot(to.normalize()) > .4) hurtPlayer(16*power, fwd, 5*power);
  } else if (kind === 'swipe') {
    SFX.whoosh();
    if (!wall && d < 1.75*Math.max(pig.scale, .6) && fwd.dot(to.normalize()) > .4) { hurtPlayer(12*power, fwd, 4.5*power); SFX.slap(); }
  } else if (kind === 'shove') {
    SFX.whoosh();
    if (!wall && d < 1.55*Math.max(pig.scale, .6) && fwd.dot(to.normalize()) > .45) { hurtPlayer(9*power, fwd, 7*power); SFX.thud(); }
  } else if (kind === 'slap') {
    SFX.whoosh();
    if (!wall && d < 1.55*Math.max(pig.scale, .6) && fwd.dot(to.normalize()) > .45) { hurtPlayer(10*power, fwd, 3.5*power); SFX.slap(); }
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
    thrownPhone.vel.y -= 9*G.value*dt; phoneObj.position.addScaledVector(thrownPhone.vel, dt);
    phoneObj.rotation.x += 14*dt; phoneObj.rotation.z += 9*dt;
    const p = phoneObj.position;
    if (office.strike(p, .08, thrownPhone.vel.length(), thrownPhone.vel)) thrownPhone.vel.multiplyScalar(.5);
    if (!thrownPhone.hit && Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < .38 && p.y < 1.9 && p.y > .4) {
      thrownPhone.hit = true; hurtPlayer(8, thrownPhone.vel.clone().setY(0).normalize(), 2); SFX.thud(); thrownPhone.vel.multiplyScalar(-.2);
    }
    if (p.y < .02) { p.y = .02; thrownPhone.vel.set(0,0,0); thrownPhone.hit = true; phoneObj.rotation.set(Math.PI/2, 0, 0); }
    if (thrownPhone.t > 4.5) thrownPhone.active = false; // she pulls it back out
    return;
  }
  const holding = (pig.state === 'frozen' && phoneObj.visible) || pig.state === 'sit' || pig.state === 'notice' || (pig.state === 'attack' && pig.attack === 'phone' && !pig.hitDone);
  phoneObj.visible = holding; phoneObj.scale.setScalar(pig.scale);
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
  office.strike(V(chair.position.x, .75, chair.position.z), .34, pig.chairVel.length(), pig.chairVel);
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
}
hand.add(fist);
// The sleeve is not part of the hand: it runs from the wrist back to a shoulder fixed near the camera,
// so the arm stays out of the way however far the hand turns in a swing.
const sleeveMesh = new THREE.Mesh(new THREE.CylinderGeometry(.045, .07, .4, 7), new THREE.MeshStandardMaterial({ color: 0x33435e, flatShading: true }));
handScene.add(sleeveMesh);
const SHOULDER = V(.2, -.35, .45), WRIST = V(.174, -.22, .088), armDir = V(), wristAt = V();
function placeSleeve() {
  wristAt.copy(WRIST).applyEuler(hand.rotation).add(hand.position);
  armDir.copy(SHOULDER).sub(wristAt).normalize();
  sleeveMesh.quaternion.setFromUnitVectors(V(0, 1, 0), armDir);
  sleeveMesh.position.copy(wristAt).addScaledVector(armDir, .2);
}
let touch; // on-screen controls, set up once the game is ready
function hold(it) {
  grab.setDown(); lab.release(); arms.release(); player.charge = -1; player.swing = 0;
  if (player.held) resetItem(player.held);
  player.held = it; it.state = 'held';
  hand.add(it.obj); it.obj.visible = true; it.cling = null; it.pulledBy = null; it.obj.position.set(0,0,0); it.obj.rotation.set(0, it.melee ? Math.PI/2 : .3, 0);
  it.obj.scale.setScalar(it.melee ? (it.type === 'fish' ? .54 : .56) : .72);
  if (it.type === 'plant') it.obj.position.set(-.03, .08, -.05);
  if (it.type.startsWith('shoe')) { it.obj.rotation.set(.25, 1.25, .1); it.obj.position.set(-.02, .05, -.02); it.obj.scale.setScalar(.85); }
  if (it.gadget) { it.obj.rotation.set(0, .06, 0); it.obj.scale.setScalar(it.type === 'leaf_blower' ? .78 : .9); it.obj.position.set(-.02, .02, -.02); if (it.type === 'leaf_blower') it.obj.position.set(-.05, .03, -.04); }
  if (it.type === 'peel' || it.type === 'pie' || it.type === 'whoopee') it.obj.position.set(-.02, .06, -.03);
  if (it.type === 'pillow') { it.obj.position.set(-.02, .04, -.02); it.obj.rotation.set(.35, .4, 0); it.obj.scale.setScalar(.9); }
  if (it.type === 'throw_keyboard') it.obj.rotation.set(.5, .2, 0);
  if (it.type === 'chicken') it.obj.rotation.set(0, 1.9, 0);
  const grip = { // [x, y, z], [turn x, y, z], size
    boomerang: [[0,0,0], [-.2,.5,.25], .6], bowling_ball: [[.01,.01,-.05], [0,.4,0], .44], extinguisher: [[-.06,.02,-.06], [0,2.7,0], .58],
    umbrella: [[0,0,0], [-.75,0,-.15], .58], magnet: [[0,0,0], [-.45,.3,0], .62],
    slingshot: [[.02,.0,0], [-.1,0,0], 1.15], trombone: [[0,.04,-.02], [-1.45,.05,0], .72] }[it.type];
  if (grip) { it.obj.position.set(...grip[0]); it.obj.rotation.set(...grip[1]); it.obj.scale.setScalar(grip[2]); }
  tone(420, 640, .08, 'sine', .15);
}
const forward = () => V(0,0,-1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
function lookedAt() {
  const eye = camera.position, dir = forward();
  let best = null, score = touch?.on() ? .945 : .965;
  for (const it of items) {
    if ((it.state !== 'home' && it.state !== 'rest') || !it.obj.visible || !clear(eye, it.obj.position)) continue;
    const c = it.obj.position.clone(); if (it.melee && it.state === 'home' && it.home.p.x < -4.5) c.y += .3; // the wall rack
    const d = c.sub(eye), L = d.length();
    if (L > 2.8) continue;
    const dot = d.normalize().dot(dir) + (.14 / Math.max(L, .6))*.12;
    if (dot > score) { score = dot; best = it; }
  }
  return best;
}
function interact() {
  if (arms.stunned() || arms.tryCatch()) return;
  if (grab.held()) { player.charge = -1; return grab.setDown(); }
  if (lab.lookingAtButton()) return lab.pressButton();
  const stuck = arms.pullable(); if (stuck) return arms.pullOut(stuck);
  const body = grab.target();
  if (body) return grab.take(body);
  const it = lookedAt(); if (it) hold(it);
}
function drop() { grab.setDown(); lab.release(); arms.release(); player.charge = -1; if (player.held) { resetItem(player.held); player.held = null; } }

function actionDown() {
  if (game.mode !== 'play' || arms.stunned() || arms.tryCatch()) return;
  if (grab.held()) { if (player.charge < 0) { player.charge = 0; player.chargeKind = 'body'; } return; }
  if (!player.held) return interact();
  if (lab.lookingAtButton()) return lab.pressButton();
  if (player.charge >= 0) return; // already winding up a throw
  if (player.held.gadget) return lab.press(player.held);
  if (player.held.tool) return arms.press(player.held);
  if (player.held.melee) {
    lab.markTried(player.held.type);
    if (player.swing <= 0) { player.swing = player.held.def.time; player.swingHit = false; SFX.whoosh(); }
  } else { player.charge = 0; player.chargeKind = 'use'; }
}
function actionUp() {
  lab.release(); arms.release(true);
  if (player.charge < 0 || player.chargeKind === 'toss') return;
  const power = clamp(player.charge/.7, 0, 1), it = player.held; player.charge = -1;
  if (player.chargeKind === 'body') return grab.hurl(power);
  if (!it) return;
  if (player.chargeKind === 'roll') { player.held = null; arms.roll(it, power); }
  else if (!it.melee && !it.gadget && !it.tool) throwHeld(power);
}
// right-click or F throws whatever you're holding
function throwDown() {
  if (game.mode === 'play' && !player.held && !grab.held() && arms.pushIt()) return; // empty-handed, looking at a stuck stick: push it in
  if (game.mode !== 'play' || arms.stunned() || player.charge >= 0 || !(player.held || grab.held())) return;
  lab.release(); arms.release(); player.swing = 0; player.charge = 0; player.chargeKind = grab.held() ? 'body' : 'toss';
}
function throwUp() {
  if (player.charge < 0) return;
  const power = clamp(player.charge/.7, 0, 1);
  if (player.chargeKind === 'body') { player.charge = -1; return grab.hurl(power); }
  if (player.chargeKind !== 'toss') return;
  player.charge = -1;
  if (player.held) throwHeld(power);
}
function throwHeld(power) {
  const it = player.held; player.held = null; lab.markTried(it.type);
  scene.add(it.obj); it.obj.visible = true; it.obj.scale.setScalar(1); it.state = 'flying'; it.t = 0;
  const dir = forward(), right = V(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  it.obj.position.copy(camera.position).addScaledVector(dir, .45).addScaledVector(right, .12).add(V(0,-.08,0));
  const speed = (8.5 + 6*power) * ((THROWN[it.type] ?? it.def).speed ?? 1);
  it.vel.copy(dir).multiplyScalar(speed); it.vel.y += .9;
  it.spin.set(rand(-12,-5), rand(-6,6), rand(-5,5)); it.hitPig = false;
  arms.launch(it, power);
  SFX.whoosh(); if (it.type === 'chicken') SFX.squeak();
}

// joints that can be hit, with how big each one is
const HITBOX = [['H',.22], ['C',.22], ['W',.29], ['P',.29], ['B',.2], ['elL',.12], ['elR',.12], ['knL',.17], ['knR',.17], ['anL',.12], ['anR',.12]];
function touching(p, r, downed = false) { // downed: someone who has been knocked out can still be hit (by something that wants them)
  for (const foe of foes) {
    if (!foe.pose || (foe.hp <= 0 && !(downed && foe.state === 'ko'))) continue;
    const extra = foe === ape ? 1.18 : 1;
    for (const [n, s] of HITBOX) if (foe.pose[n].distanceTo(p) < s*extra*foe.scale + r) return { foe, part: n };
  }
  return null;
}

function consume(it) { it.obj.visible = false; it.state = 'gone'; it.t = 0; }
function breakItem(it) {
  if (it.shot.smash) { burst('shard', it.obj.position, 9, 2.2); SFX.smash(); it.obj.visible = false; it.state = 'gone'; it.t = 0; return true; }
  if (it.shot.keys && !it.scattered) { burst('keycap', it.obj.position, 16, 2.4); it.scattered = true; }
  return false;
}
function updateItems(dt) {
  for (const it of items) {
    if (it.state === 'gone' || it.state === 'rest') {
      it.t += dt; if (it.t > (it.state === 'gone' ? 5 : 10)) { it.scattered = false; resetItem(it); }
      continue;
    }
    if (it.state !== 'flying') continue;
    it.t += dt;
    const steps = Math.ceil(it.vel.length()*dt/.08) || 1, h = dt/steps;
    for (let s = 0; s < steps && it.state === 'flying'; s++) {
      it.vel.y -= 9.8*G.value*(it.shot.grav ?? 1)*h; it.obj.position.addScaledVector(it.vel, h);
      const p = it.obj.position, r = it.shot.r;
      if (office.strike(p, r, it.vel.length(), it.vel)) it.vel.multiplyScalar(.72);
      if (!it.hitPig && it.vel.length() > 3) {
        const found = touching(p, r, it.shot.rump);
        if (found && it.shot === THROWN[it.type]) { if (arms.hit(it, found)) break; }
        else if (found) {
          const where = found.part;
          it.hitPig = true;
          const bonus = where === 'H' ? 1.3 : 1;
          if (it.shot.special) { // special items do their own thing
            if (!['disco', 'snack', 'storm'].includes(it.shot.special)) hurtPig(found.foe, it.shot.dmg, it.shot.knock, p.clone(), it.vel, 2);
            if (lab.impact(it, found)) { consume(it); break; }
            it.vel.multiplyScalar(-.15); it.vel.y = 1;
          } else if (hurtPig(found.foe, it.shot.dmg*bonus, it.shot.knock*bonus, p.clone(), it.vel, 2.2 + it.shot.knock*2.4)) {
            SFX[it.shot.sound](); if (where === 'H' && found.foe === pig && pig.state !== 'ragdoll') say('Right in the snout!');
            if (it.type.startsWith('shoe') && found.foe === man && man.hp > 0) say('Oi! Those are MY shoes!');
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
          it.vel.addScaledVector(n, -into*(1 + (it.shot.bounce ?? .35))).multiplyScalar(it.shot.ricochet ? .86 : .74);
          it.spin.multiplyScalar(.7);
          if (it.shot === THROWN[it.type] && arms.surface(it, n, speed)) break;
          if (it.shot.special && !['peel', 'snack', 'snooze', 'whoopee'].includes(it.shot.special) && speed > 1.5) { if (lab.impact(it, null)) { consume(it); break; } }
          if (['peel', 'snooze', 'whoopee'].includes(it.shot.special) && n.y > .7 && p.y < .3) { lab.landed(it); break; }
          if (speed > 3) { if (it.shot.smash) { breakItem(it); break; } if (!it.shot.ricochet) SFX[it.shot.sound === 'squeak' ? 'squeak' : 'thud'](); breakItem(it); }
        }
      }
      if (it.state === 'flying' && it.vel.length() < .5 && p.y < 1.3) { it.state = 'rest'; it.t = 0; lab.landed(it); }
    }
    if (it.state === 'flying') {
      if (!(it.shot === THROWN[it.type] && arms.orient(it, dt))) { it.obj.rotation.x += it.spin.x*dt; it.obj.rotation.y += it.spin.y*dt; it.obj.rotation.z += it.spin.z*dt; }
      if (it.t > 6) { it.state = 'rest'; it.t = 5; }
    }
  }
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.life -= dt; d.v.y -= 9.8*G.value*dt; d.o.position.addScaledVector(d.v, dt);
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
  if (game.mode !== 'play' || arms.blocks(dir)) return;
  player.hp = Math.max(0, player.hp - dmg);
  player.vel.addScaledVector(dir, force); player.shake = .35; game.flash = .5; SFX.ouch();
  if (player.hp <= 0) { endRound(false); foes.forEach(f => { if (f.angry && f.hp > 0 && !LIMP.includes(f.state) && f.state !== 'frozen') setPig(f, 'gloat'); }); }
}

function updatePlayer(dt) {
  if (game.mode === 'play') {
    const turn = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0), tilt = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
    const look = feel.settings.sensitivity;
    player.yaw += turn*2.2*look*dt; player.pitch = clamp(player.pitch + tilt*1.6*look*dt, -1.35, 1.35);
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const move = V(s, 0, -f); if (move.lengthSq()) move.normalize();
    if (touch.move.x || touch.move.y) move.set(touch.move.x, 0, touch.move.y); // the stick: gentle push, gentle walk
    move.applyAxisAngle(V(0,1,0), player.yaw);
    keys.TouchRun = touch.move.run;
    const speed = ((keys.ShiftLeft || keys.ShiftRight || keys.TouchRun) ? 4.2 : 2.7) * (player.slip > 0 ? .15 : 1) * arms.speed() * (grab.held() ? .7 : 1);
    player.pos.addScaledVector(move, speed*dt);
    player.bob += move.length()*speed*dt*3.4;
  }
  player.pos.addScaledVector(player.vel, dt); player.vel.multiplyScalar(Math.exp(-7*dt));
  for (const f of foes) {
    if (!f.pose || LIMP.includes(f.state) || f.state === 'sit' || f.scale < .8) continue;
    const dx = player.pos.x - f.pos.x, dz = player.pos.z - f.pos.z, d = Math.hypot(dx, dz), gap = f === ape ? .82 : .72;
    if (d < gap && d > 1e-4) { player.pos.x = f.pos.x + dx/d*gap; player.pos.z = f.pos.z + dz/d*gap; }
  }
  world.walk(player.pos, .28);
  player.fall = game.mode === 'lost' ? Math.min(1, player.fall + dt*1.8) : 0;
  player.shake = Math.max(0, player.shake - dt);
  player.slip = Math.max(0, (player.slip ?? 0) - dt);
  const tumble = Math.min(1, player.slip*2.5) * Math.min(1, (1.5 - player.slip)*5);   // flat on your back after a slip
  const eyeY = 1.62 + Math.sin(player.bob)*.025 + (lab.moon() ? Math.abs(Math.sin(player.bob*.45))*.3 : 0);
  camera.position.set(player.pos.x, lerp(lerp(arms.eye(eyeY), .55, Math.max(0, tumble)), .35, ease(player.fall)), player.pos.z);
  const jolt = feel.settings.shake ? .07 : 0;
  camera.rotation.set(player.pitch + Math.max(0, tumble)*.7 + rand(-1,1)*player.shake*jolt, player.yaw + rand(-1,1)*player.shake*jolt, ease(player.fall)*.9 + Math.max(0, tumble)*.3);
  camera.updateMatrixWorld();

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
  pos.z += (player.kick ?? 0)*.07; rot.x += (player.kick ?? 0)*.18;
  if (it?.gadget) pos.add(V(-.01, .02, 0));
  if (it?.type === 'glove') { const u = player.swing > 0 ? 1 - player.swing/it.def.time : 0; it.obj.scale.set(.56, .56*(1 + Math.max(0, Math.sin(clamp((u - .25)/.45, 0, 1)*Math.PI))*1.1), .56); }
  pos.x *= clamp(handCam.aspect/1.35, .5, 1);
  if (touch.on() && handCam.aspect < 1) pos.y += .13; // above the buttons
  hand.position.copy(pos); hand.rotation.copy(rot); placeSleeve();
}
function swingHit(it) {
  const dir = forward(), eye = camera.position;
  let best = null, target = null, bd = 1e9;
  for (const foe of foes) {
    if (!foe.pose || foe.hp <= 0) continue;
    for (const [n, s] of HITBOX) {
      const d = foe.pose[n].clone().sub(eye), L = d.length();
      if (L - s*foe.scale > it.def.reach - .35) continue;
      if (!clear(eye, foe.pose[n])) continue;
      const angle = Math.acos(clamp(d.normalize().dot(dir), -1, 1));
      if (angle < .45 + Math.asin(Math.min(s/Math.max(L, s), 1))*.6 && angle*L < bd) { bd = angle*L; best = n; target = foe; }
    }
  }
  if (!best) { if (office.swing(eye, dir, it.def.reach)) SFX[it.def.sound](); return; }
  const point = target.pose[best].clone().addScaledVector(dir, -.15);
  const push = V(dir.x, 0, dir.z).normalize().multiplyScalar(it.def.yank ? -1 : 1).add(V(0, it.type === 'hammer' ? .75 : .3, 0)); // the plunger pulls
  const right = V(Math.cos(player.yaw), 0, -Math.sin(player.yaw)); push.addScaledVector(right, -.35);
  if (hurtPig(target, it.def.dmg, it.def.knock, point, push, it.def.force)) {
    SFX[it.def.sound]();
    if (it.type === 'glove') { lab.discover('punch'); target.flung = { speed: 8, time: 1.5 }; say('POW!'); }
    if (it.def.tickle && target.hp > 0) { // too busy giggling to hit you
      lab.discover('tickle'); target.cooldown = Math.max(target.cooldown, 4); if (target.state === 'pinned') arms.tickle(target);
      say(['Hee hee hee! Stop it!', 'Not the feathers! Hahaha!', 'Oh no… I\'m… HAHAHA!'][Math.floor(Math.random()*3)]);
    }
    if (it.def.bangers) lab.discover('bangers');
  }
}

lab = createLab({ scene, camera, V, clamp, rand, player, foes, pig, ape, G, game: null, HITBOX, world, debris,
  prop, tone, noise, SFX, spark, burst, say: t => say(t), hurtPig, hurtPlayer: (...a) => hurtPlayer(...a), knockdown, setPig, provoke, resetItem, touching,
  forward, clear, checkWin, jolt: (f, a) => arms.jolt(f, a), consume });
lab.setGolden(goldItem);
const pinFx = createPinFx({ scene });
office = createOffice({ scene, V, clamp, rand, player, foes, prop, spark, burst, SFX, tone, noise, say: t => say(t), discover: id => lab.discover(id),
  clear, G, items, puddle: (x, z, life) => arms.puddle(x, z, life) });
smashable.monitor.forEach(office.monitor); smashable.keyboard.forEach(office.keyboard); smashable.plant.forEach(office.plant); smashable.mug.forEach(office.mug);
office.cabinet(cabinetObj); office.cooler(coolerObj); office.clock(clockObj);
office.windowAt(-2.2, 1.85, -4.405); office.windowAt(2.2, 1.85, -4.405);
office.paperStack(-1.28, .775, -2.98); office.paperStack(1.62, .775, -2.55); office.paperStack(-2.3, .775, 3.68); office.paperStack(4.12, .755, -.2);
office.jar(4.6, 11.0, 0x5cffb0); office.jar(-4.6, 10.7, 0xff5cc8); office.jar(-4.6, 5.0, 0x58c8ff);
grab = createGrab({ V, clamp, rand, player, foes, camera, forward, clear, setPig, hurtPig, hurtPlayer: (...a) => hurtPlayer(...a), say: t => say(t), SFX, tone, spark,
  putDown: () => drop(), discover: id => lab.discover(id), impact: feel.impact, game: null });
arms = createArms({ blast: (at, R) => office.blast(at, R), debris, scene, camera, V, clamp, rand, player, foes, world, lab, G, hand, keys, items, game: null, prop, tone, noise, SFX, spark, burst,
  say: t => say(t), hurtPig, hurtPlayer: (...a) => hurtPlayer(...a), knockdown, setPig, touching, forward, clear, consume, hold, resetItem });

// ---------- game state and interface ----------
const game = { mode: 'menu', flash: 0, hitMark: 0, msgT: 0, endT: 0, time: 0 };
lab.attach(game); arms.attach(game); grab.attach(game);
touch = createTouch({ canvas: renderer.domElement, playing: () => game.mode === 'play', sensitivity: () => feel.settings.sensitivity,
  look: (x, y) => { player.yaw -= x; player.pitch = clamp(player.pitch - y, -1.35, 1.35); },
  actionDown, actionUp, throwDown, throwUp, interact: () => interact(), drop: () => drop(), cancel: () => { player.charge = -1; },
  pause: () => pause(), journal: () => toggleJournal() });
function say(text) { $('msg').textContent = text; $('msg').style.opacity = 1; game.msgT = 1.8; }
function reset() {
  grab.reset(); lab.reset(); arms.reset(); pinFx.clear(); office.reset(); feel.reset();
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
  $('panel').hidden = false; $('journal').hidden = true; $('settings').hidden = true; lab.journal();
  const over = kind === 'won' || kind === 'lost';
  $('tally').textContent = over ? `Damage bill: £${office.bill().toLocaleString('en-GB')} · ${office.broken()} things smashed` : '';
  $('title').textContent = { menu: 'Office Hog', paused: 'Paused', won: 'Knockout! You win', lost: 'Knocked out! You lose' }[kind];
  $('play').textContent = { menu: 'Start', paused: 'Resume', won: 'Play again', lost: 'Try again' }[kind];
}
let locked = false;
function fullscreen() { // not every phone or page allows this, and the game is fine without it
  try { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {}); } catch (e) { /* carry on in the page */ }
}
function lockPointer() {
  try { const r = renderer.domElement.requestPointerLock?.(); r?.catch?.(() => {}); } catch (e) { /* drag-to-look still works */ }
}
function start() {
  try { ac ??= new AudioContext(); ac.resume(); feel.attach(ac); } catch (e) { ac = null; }
  const fresh = game.mode !== 'paused';
  if (fresh) reset();
  game.mode = 'play'; $('panel').hidden = true; $('journal').hidden = true; $('settings').hidden = true; $('play').blur(); focus();
  if (touch.on()) fullscreen(); else lockPointer();
  if (fresh) say('Psst… try the door behind you');
}
$('play').addEventListener('click', start);
// settings
function showSettings(open) {
  $('settings').hidden = !open; $('panel').hidden = open;
  for (const el of document.querySelectorAll('[data-set]')) { const v = feel.settings[el.dataset.set]; if (el.type === 'checkbox') el.checked = v; else el.value = v; }
}
$('openSettings').addEventListener('click', () => showSettings(true));
$('closeSettings').addEventListener('click', () => showSettings(false));
for (const el of document.querySelectorAll('[data-set]')) el.addEventListener('input', () => {
  feel.settings[el.dataset.set] = el.type === 'checkbox' ? el.checked : +el.value; feel.save(); feel.levels();
});
$('defaults').addEventListener('click', () => { Object.assign(feel.settings, DEFAULTS); feel.save(); feel.levels(); showSettings(true); });
function pause() { if (game.mode === 'play') { lab.release(); arms.release(); game.mode = 'paused'; showPanel('paused'); for (const k in keys) keys[k] = false; player.charge = -1; touch.hide(); } }
document.addEventListener('pointerlockchange', () => {
  const now = document.pointerLockElement === renderer.domElement;
  if (locked && !now) pause();
  locked = now;
});
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
let reading = false;
function toggleJournal() {
  if (!reading && game.mode === 'play') { pause(); reading = true; $('panel').hidden = true; lab.journal(); $('journal').hidden = false; document.exitPointerLock?.(); }
  else if (reading) { reading = false; start(); }
  else { lab.journal(); $('journal').hidden = false; $('panel').hidden = true; reading = 'menu'; }
}
function closeJournal() { if (reading === true) { reading = false; start(); } else { reading = false; $('journal').hidden = true; $('panel').hidden = false; } }
$('openJournal').addEventListener('click', () => { lab.journal(); $('journal').hidden = false; $('panel').hidden = true; reading = 'menu'; });
$('closeJournal').addEventListener('click', closeJournal);
addEventListener('keydown', e => {
  if (e.code === 'KeyJ' || e.code === 'Tab') {
    e.preventDefault(); if (e.repeat) return;
    if (reading) closeJournal(); else if (game.mode === 'play') toggleJournal();
    return;
  }
  if (game.mode !== 'play') return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyR' && !arms.loadBanana()) arms.pushIt();
  if (e.code === 'KeyQ') drop();
  if (e.code === 'Space') actionDown();
  if (e.code === 'KeyF') throwDown();
  if (e.code === 'KeyM') { muted = !muted; feel.mute(muted); say(muted ? 'Sound off' : 'Sound on'); }
  if (e.code === 'KeyP' || e.code === 'Escape') { pause(); document.exitPointerLock?.(); }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space') actionUp(); if (e.code === 'KeyF') throwUp(); });
// mouse events, because pointer events don't report a second button pressed while the first is held
renderer.domElement.addEventListener('mousedown', e => { if (e.button === 2) throwDown(); });
addEventListener('mouseup', e => { if (e.button === 2) throwUp(); });
addEventListener('contextmenu', e => e.preventDefault());
let drag = null;
renderer.domElement.addEventListener('pointerdown', e => {
  if (game.mode !== 'play' || e.button !== 0 || e.pointerType === 'touch') return;
  if (locked) actionDown(); else { drag = { moved: 0, start: performance.now() }; lockPointer(); }
});
addEventListener('pointerup', e => {
  if (e.pointerType === 'touch') return;
  if (locked) { if (e.button === 0) actionUp(); return; }
  // without mouse capture: a click acts, a drag only looks around
  if (drag && drag.moved < 7 && game.mode === 'play') {
    const held = (performance.now() - drag.start)/1000;
    actionDown(); if (player.charge >= 0) player.charge = held; actionUp();
  }
  drag = null;
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  if (game.mode !== 'play' || (!locked && !drag)) return;
  if (drag) drag.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
  const k = (locked ? .0022 : .005)*feel.settings.sensitivity;
  player.yaw -= e.movementX*k; player.pitch = clamp(player.pitch - e.movementY*k, -1.35, 1.35);
});

function hud() {
  $('youbar').style.width = player.hp + '%'; $('pigbar').style.width = pig.hp + '%';
  $('youhp').textContent = Math.ceil(player.hp); $('pighp').textContent = Math.ceil(pig.hp);
  $('manbar').style.width = man.hp/man.maxHp*100 + '%'; $('manhp').textContent = man.angry ? Math.ceil(man.hp) : 'busy working'; $('manbox').style.opacity = man.angry ? 1 : .6;
  $('apebar').style.width = ape.hp/ape.maxHp*100 + '%'; $('apehp').textContent = ape.angry ? Math.ceil(ape.hp) : 'busy working'; $('apebox').style.opacity = ape.angry ? 1 : .6;
  const playing = game.mode === 'play', target = playing ? lookedAt() : null;
  const carrying = grab.held(), body = playing && !carrying ? grab.target() : null;
  const tapping = touch.on(), E = tapping ? '' : 'E: ';
  const catching = playing && arms.catchable(), pressing = playing && lab.lookingAtButton(), pulling = playing && !carrying && !!arms.pullable();
  $('prompt').textContent = catching ? (tapping ? 'CATCH IT!' : 'E or click: CATCH IT!') : pressing ? `${E}${tapping ? 'Press' : 'press'} the button`
    : pulling ? tapping ? 'Pull the stick out, or push it in' : 'E: pull the stick out  ·  R: push it in'
    : body ? `${E}${tapping ? 'Grab' : 'grab'} ${grab.name(body)}` : !carrying && target ? `${E}${tapping ? 'Pick up' : 'pick up'} ${lab.label(target)}` : '';
  $('bill').textContent = office.bill() ? `Damage bill £${office.bill().toLocaleString('en-GB')}` : '';
  $('grip').style.display = carrying && carrying.hp > 0 ? 'block' : 'none';
  $('gripfill').style.width = grab.left()*100 + '%';
  $('found').textContent = `Discoveries ${lab.found.size}/${DISCOVERIES.length}${touch.on() ? '' : '  ·  J'}`;
  const h = player.held, plain = h && !h.gadget && !h.melee && !h.tool;
  touchButtons(playing, catching, pressing, carrying, body, target, pulling);
  $('held').textContent = tapping ? (carrying ? `Holding ${grab.name(carrying)}` : h ? lab.label(h) : '') : carrying ? `Holding ${grab.name(carrying)} · hold click, release to throw · E or Q to put down` : h ? `${lab.label(h)} · ${plain ? 'hold click, release to throw' : h.def.how ?? 'click to swing'}${plain ? '' : ' · right-click or F to throw'} · Q to put back` : '';
  $('ice').style.opacity = arms.tint();
  $('power').style.display = player.charge >= 0 ? 'block' : 'none';
  $('powerfill').style.width = clamp(player.charge/.7, 0, 1)*100 + '%';
  $('cross').classList.toggle('hit', game.hitMark > 0);
  $('flash').style.opacity = game.flash;
}
function touchButtons(playing, catching, pressing, carrying, body, target, pulling) {
  const h = player.held, plain = h && !h.gadget && !h.melee && !h.tool;
  const near = pulling ? 'Pull out' : body ? 'Grab' : target ? 'Pick up' : '';
  let act;
  if (catching) act = 'Catch!';
  else if (pressing) act = 'Press';
  else if (carrying || plain) act = 'Throw';
  else if (!h) act = near || 'Use';
  else if (h.melee) act = 'Swing';
  else if (h.gadget) act = h.def.mode === 'hold' ? (h.type === 'leaf_blower' ? 'Blow' : 'Hold') : 'Fire';
  else act = { bowling_ball: 'Roll', extinguisher: 'Spray', umbrella: 'Block', magnet: 'Pull' }[h.type] ?? 'Use';
  touch.show({ playing, act, ready: !!(h || carrying || near || catching || pressing),
    grab: carrying ? 'Put down' : h && near && !pressing ? near : '', toss: pulling && !h ? 'Push in' : !carrying && h && !plain ? 'Throw' : '', drop: !carrying && h ? 'Put back' : '' });
}
function separate() { // the two of them can't stand inside each other
  const busy = f => [...SEATED, ...LIMP, 'getup', 'frozen', 'eat', 'climb', 'yawn', 'pinned', 'gawk'].includes(f.state);
  for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) {
    const a = foes[i], b = foes[j];
    if (busy(a) || busy(b)) continue;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    if (d >= .85 || d < 1e-4) continue;
    const k = (.85 - d)/2/d; a.pos.x -= dx*k; a.pos.z -= dz*k; b.pos.x += dx*k; b.pos.z += dz*k;
    world.walk(a.pos, .38); world.walk(b.pos, .38);
  }
}
function update(dt) {
  if (game.mode === 'paused') return;
  game.time += dt;
  game.flash = Math.max(0, game.flash - dt*1.6); game.hitMark -= dt;
  if (game.msgT > 0 && (game.msgT -= dt) <= 0) $('msg').style.opacity = 0;
  updatePlayer(dt); grab.update(dt); foes.forEach(f => updatePig(f, dt)); separate(); updateZeds(dt); pinFx.tick(dt); updateItems(dt); for (const it of items) if (it.jelly && it.obj.visible) it.jelly.update(dt, player.held === it); lab.update(dt); arms.update(dt); office.update(dt, game.time);
  if (game.endT > 0 && (game.endT -= dt) <= 0) { document.exitPointerLock?.(); showPanel(game.mode); }
  hud();
}
function render() {
  const drama = feel.drama(), wide = clamp(2*Math.atan(.5/camera.aspect)*180/Math.PI, 72, 90);
  const fov = wide - 9*drama; // lean in for knockouts
  if (Math.abs(camera.fov - fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  document.body.style.setProperty('--bars', `${(drama*8).toFixed(2)}vh`);
  renderer.clear(); renderer.render(scene, camera);
  if (game.mode === 'play' || game.mode === 'paused') { renderer.clearDepth(); fist.visible = true; renderer.render(handScene, handCam); }
}
reset(); showPanel('menu'); $('play').disabled = false;
let last = performance.now();
function frame(now) {
  const real = Math.min((now - last)/1000, 1/30); last = now;
  const rate = ['play', 'won', 'lost'].includes(game.mode) ? feel.pace(real) : 1;
  update(real*rate);
  const fighting = foes.some(f => f.angry && f.hp > 0 && f.state !== 'sit');
  feel.music(game.mode !== 'play' || lab.disco() ? 'off' : fighting ? 'fight' : 'calm', rate < .5 && rate > .1 ? .6 : 1);
  render(); requestAnimationFrame(frame);
}
if (window.__TEST) window.__g = { touch, office, grab, feel, foes, arms, items, throwDown, throwUp, actionDown, actionUp, drop, interact, DISCOVERIES, man, lab, G, world, clear, resetItem, game, player, pig, ape, camera, update, render, start, hold, hurtPig, hurtPlayer, setPig, knockdown, THREE };
else requestAnimationFrame(frame);
