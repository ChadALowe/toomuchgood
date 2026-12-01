// Extra weapons, and what everything does when you throw it.
import * as THREE from 'three';
import { SEATED, LIMP } from './lab.js';

// held and swung like the weapons on the wall
export const EXTRA_MELEE = {
  boomerang: { label: 'Boomerang', mystery: 'bent stick', dmg: 6, knock: .3, time: .4, reach: 2.0, sound: 'thud', force: 2.2 },
  plunger: { label: 'Toilet Plunger', mystery: 'suspicious stick', dmg: 6, knock: 1.2, time: .7, reach: 2.4, sound: 'boing', force: 5, how: 'click to yank', yank: true },
};
// weapons that do something of their own when you click
export const TOOLS = {
  bowling_ball: { label: 'Bowling Ball', mystery: 'heavy ball', how: 'hold click, release to roll' },
  extinguisher: { label: 'Fire Extinguisher', mystery: 'red canister', how: 'hold click to spray' },
  umbrella: { label: 'Umbrella', mystery: 'rainy day thing', how: 'hold click to open and block' },
  magnet: { label: 'Giant Magnet', mystery: 'horseshoe thing', how: 'hold click to pull metal' },
  slingshot: { label: 'Rubber Band Slingshot', how: 'hold click to stretch, release to fire · R loads a nearby banana' },
  trombone: { label: 'Trombone', how: 'hold click to play · look up and down to change the note' },
};
// weapons you swing, found on the second rack
export const NOVELTY_MELEE = {
  tickler: { label: 'The Tickler', dmg: 2, knock: .1, time: .3, reach: 2.2, sound: 'slap', force: 1, tickle: true },
  marrow: { label: 'Massive Marrow', dmg: 11, knock: .8, time: .7, reach: 2.3, sound: 'thud', force: 4.5 },
  sausage: { label: 'String of Sausages', dmg: 7, knock: .45, time: .45, reach: 2.5, sound: 'slap', force: 2.8, bangers: true },
};
// how each of these flies. Anything not listed is an ordinary throwable and keeps its own numbers.
const gadgetShot = kind => ({ dmg: 4, knock: .3, r: .15, sound: 'smash', speed: .95, misfire: kind });
export const THROWN = {
  pan: { dmg: 15, knock: .9, r: .2, sound: 'clang', bounce: .85, ricochet: 2 },
  bat: { dmg: 5, knock: .25, r: .14, sound: 'thud', speed: 1.4, grav: .5 },
  jelly: { dmg: 6, knock: .45, r: .15, sound: 'boing', speed: 1.3, grav: .5, bounce: .6, rump: true },
  fish: { dmg: 11, knock: .8, r: .22, sound: 'slap', speed: .8, flop: true },
  hammer: { dmg: 8, knock: .9, r: .2, sound: 'boing', bounce: .85, speed: .9, chain: 3 },
  glove: { dmg: 12, knock: 6, r: .18, sound: 'boing', launch: true },
  shrink_ray: gadgetShot('shrink'), freeze_ray: gadgetShot('freeze'), balloon_gun: gadgetShot('balloon'),
  grav_gun: gadgetShot('gravity'), leaf_blower: gadgetShot('blower'),
  bowling_ball: { dmg: 20, knock: 5, r: .17, sound: 'thud', speed: .62, ball: true, bounce: .15 },
  boomerang: { dmg: 9, knock: .55, r: .2, sound: 'thud', returns: true },
  plunger: { dmg: 3, knock: .1, r: .13, sound: 'slap', stick: true },
  extinguisher: { dmg: 8, knock: .8, r: .18, sound: 'clang', rocket: true },
  umbrella: { dmg: 14, knock: .85, r: .1, sound: 'thud', speed: 1.4, grav: .4, javelin: true },
  magnet: { dmg: 6, knock: .4, r: .15, sound: 'clang', magnet: true },
  slingshot: { dmg: 3, knock: .2, r: .12, sound: 'thud', speed: 1.2 },
  trombone: { dmg: 6, knock: .7, r: .2, sound: 'clang', bounce: .6 },
  tickler: { dmg: 1, knock: .1, r: .12, sound: 'slap', speed: 1.2, grav: .5 },
  marrow: { dmg: 13, knock: 1, r: .17, sound: 'thud', speed: .75 },
  sausage: { dmg: 5, knock: .3, r: .14, sound: 'slap', speed: 1.1, grav: .6, rump: true },
};
const SOFT = { dmg: 0, knock: 0, r: .12, sound: 'thud', bounce: .3 }; // something that is just falling
const METAL = ['pan', 'stapler', 'shrink_ray', 'freeze_ray', 'grav_gun', 'balloon_gun', 'leaf_blower', 'extinguisher'];
const MOVING = ['chase', 'attack', 'charge', 'return', 'dance', 'panic', 'blind', 'gloat'];
const NAMES_OF = { pig: 'the pig', ape: 'the gorilla', man: 'the man' };

export function createArms(g) {
  const { scene, V, clamp, rand, player, foes, camera, world, lab } = g;
  const standing = f => f.pose && f.hp > 0 && !LIMP.includes(f.state) && f.state !== 'frozen';
  const alive = f => f.pose && f.hp > 0;
  const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const UP = V(0, 1, 0);

  let using = null, puff = 0, foamCool = 0;
  let live = [];        // thrown things that move by their own rules
  let patches = [];     // foam on the floor
  let fields = [];      // thrown magnets that are switched on
  let puffs = [];
  const fx = { tiny: 0, iced: 0, up: 0, lift: 0 }; // misfires that have caught you

  // ----- foam -----
  const foamGeo = new THREE.IcosahedronGeometry(1, 1);
  const foamMat = new THREE.MeshStandardMaterial({ color: 0xf6fbff, roughness: .9, flatShading: true });
  const blob = (pos, s) => { const m = new THREE.Mesh(foamGeo, foamMat); m.position.copy(pos); m.scale.setScalar(s); scene.add(m); return m; };
  const wetMat = new THREE.MeshStandardMaterial({ color: 0x7ac7f2, roughness: .08, transparent: true, opacity: .62 });
  function addPatch(x, z, mat = foamMat, life = 14) {
    x = clamp(x, -4.7, 4.7); z = clamp(z, -4.2, 11.3);
    const near = patches.find(p => Math.hypot(p.x - x, p.z - z) < .45);
    if (near) { near.t = Math.max(near.t, life); return; }
    if (patches.length > 40) { const old = patches.shift(); scene.remove(old.group); }
    const group = new THREE.Group(); group.position.set(x, 0, z); scene.add(group);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(foamGeo, mat);
      m.position.set(rand(-.32, .32), .012, rand(-.32, .32)); m.scale.set(rand(.12, .24), mat === wetMat ? .006 : rand(.03, .06), rand(.12, .24)); m.receiveShadow = true; group.add(m);
    }
    patches.push({ x, z, t: life, group });
  }
  function spray(from, dir, n) {
    for (let i = 0; i < n; i++) {
      const m = blob(from, rand(.025, .06));
      puffs.push({ m, v: dir.clone().add(V(rand(-.18, .18), rand(-.14, .14), rand(-.18, .18))).multiplyScalar(rand(4, 6.5)), life: .55 });
    }
  }

  // someone loses their footing
  function trip(f) {
    const back = V(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
    f.angry = true; f.tripCool = 4;
    if (g.hurtPig(f, 6, 6, f.pose.H.clone(), back.clone().setY(.2), 3.5) && f.state === 'ragdoll')
      f.doll.push(f.doll.pos.anL, back.multiplyScalar(-4).setY(2.5), .3);
    g.tone(500, 1400, .3, 'sine', .2); g.say('WHOOPS!');
  }

  // ----- the muzzle end of whatever you're holding -----
  const muzzle = () => camera.position.clone().add(V(.22, -.2, -.65).applyQuaternion(camera.quaternion));

  // ----- rubber band slingshot -----
  let draw = 0, toot = 0, creak = 0;
  const bandsFlying = [], waves = [];
  const bandGeo = new THREE.TorusGeometry(.035, .008, 6, 14), bandMat = new THREE.MeshStandardMaterial({ color: 0xff5a3c, roughness: .5 });
  const stringMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: .6 }), pouchMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: .8 });
  const TIPS = [V(-.075, .205, 0), V(.075, .205, 0)];
  // the two bands and the pouch, drawn from the fork tips to wherever the pouch is pulled to
  function drawBands(it, pull) {
    if (!it.bands) {
      const mk = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(.011, .011, 1), stringMat); m.castShadow = false; it.obj.add(m); return m; };
      it.bands = [mk(), mk()]; it.pouch = new THREE.Mesh(new THREE.BoxGeometry(.05, .014, .04), pouchMat); it.obj.add(it.pouch);
      it.ammo = new THREE.Mesh(bandGeo, bandMat); it.ammo.scale.setScalar(.6); it.obj.add(it.ammo);
    }
    const at = V(0, .19, .03 + .36*pull);
    it.bands.forEach((m, i) => {
      const d = at.clone().sub(TIPS[i]);
      m.position.copy(TIPS[i]).addScaledVector(d, .5); m.scale.z = d.length(); m.quaternion.setFromUnitVectors(V(0, 0, 1), d.normalize());
    });
    it.pouch.position.copy(at); it.ammo.position.copy(at).add(V(0, .02, 0)); it.ammo.rotation.set(Math.PI/2, 0, 0); it.ammo.visible = pull > .08;
  }
  // R with the slingshot in your hand loads a bunch of bananas from nearby
  function loadBanana() {
    const sling = player.held;
    if (!sling || sling.type !== 'slingshot') return false;
    if (sling.loaded) { g.say('Already loaded with bananas!'); return true; }
    let best = null, bd = 3.2;
    for (const it of g.items) if (it.type === 'bananas' && it.state === 'rest' && it.obj.visible) { const d = it.obj.position.distanceTo(player.pos); if (d < bd) { bd = d; best = it; } }
    if (!best) { g.say('No bananas close enough to load'); return true; }
    best.state = 'loaded'; best.obj.visible = false; sling.loaded = best; g.tone(500, 900, .12, 'triangle', .12); g.say('Banana loaded!');
    return true;
  }
  function shoot(power, sling) {
    const dir = g.forward().add(V(rand(-.012, .012), rand(.01, .04), rand(-.012, .012))).normalize();
    const banana = sling?.loaded ?? null;
    const m = banana ? banana.obj : new THREE.Mesh(bandGeo, bandMat);
    if (banana) { sling.loaded = null; banana.state = 'shot'; m.visible = true; m.scale.setScalar(.7); }
    m.position.copy(muzzle()); if (!banana) scene.add(m);
    bandsFlying.push({ m, item: banana, v: dir.multiplyScalar(11 + 15*power), power, life: 2.6, bounces: 0, spin: V(rand(-14, 14), rand(-14, 14), rand(-14, 14)) });
    g.tone(1500, 260, .14, 'triangle', .16); g.noise(.05, 3500, .18); player.kick = .6;
  }
  const landBanana = b => { if (!b.item || b.item.state !== 'shot') return; b.item.obj.scale.setScalar(1); drop(b.item, V(0, 0, 0)); b.item = null; };
  function flyBands(dt) {
    for (let i = bandsFlying.length - 1; i >= 0; i--) {
      const b = bandsFlying[i]; b.life -= dt;
      const steps = Math.ceil(b.v.length()*dt/.1), h = dt/steps; let dead = b.life <= 0;
      for (let k = 0; k < steps && !dead; k++) {
        const was = b.m.position.clone(); b.v.y -= 3.4*g.G.value*h; b.m.position.addScaledVector(b.v, h);
        const found = g.touching(b.m.position, .13);
        if (found && b.item) { // a banana: gorillas eat it, everyone else just gets a bonk
          if (lab.feed(found.foe)) { g.consume(b.item); b.item = null; g.tone(700, 1100, .1, 'triangle', .15); }
          else { g.hurtPig(found.foe, 2, .15, b.m.position.clone(), b.v, 1); landBanana(b); }
          dead = true; break;
        }
        if (found && g.hurtPig(found.foe, (2 + 6*b.power)*(found.part === 'H' ? 1.5 : 1), .3 + .35*b.power, b.m.position.clone(), b.v, 2)) {
          g.tone(1900, 700, .1, 'triangle', .16); g.spark(b.m.position.clone()); lab.discover('ping'); g.game.hitMark = .15; dead = true; break;
        }
        const probe = b.m.position.clone(); world.collidePoint(probe, was.clone(), .04);
        if (probe.distanceTo(b.m.position) > .01) { // off a wall, the floor or furniture
          const n = probe.sub(b.m.position).normalize(); b.m.position.copy(was);
          b.v.reflect(n).multiplyScalar(.6); g.tone(1100, 900, .05, 'triangle', .08);
          if (++b.bounces > 3 || b.v.length() < 1.5) dead = true;
        }
      }
      b.m.rotation.x += b.spin.x*dt; b.m.rotation.y += b.spin.y*dt;
      if (dead) { if (b.item) landBanana(b); else scene.remove(b.m); bandsFlying.splice(i, 1); }
    }
  }
  // ----- trombone -----
  function blast(it, dt) {
    toot -= dt; if (toot > 0) return; toot = .42;
    const eye = camera.position, dir = g.forward(), flat = V(dir.x, 0, dir.z).normalize();
    const note = 196*Math.pow(2, clamp(player.pitch, -1, 1)*1.6);
    g.tone(note, note*1.015, .38, 'sawtooth', .2); g.tone(note*2, note*2.02, .38, 'square', .05);
    player.kick = .5;
    for (let k = 0; k < 3; k++) { // rings of sound
      const m = new THREE.Mesh(new THREE.TorusGeometry(.12 + k*.06, .012, 5, 24), new THREE.MeshBasicMaterial({ color: [0xffd23f, 0xff8a3c, 0xfff2a0][k], transparent: true, opacity: .8 }));
      m.position.copy(muzzle()).addScaledVector(dir, k*.05); m.quaternion.setFromUnitVectors(V(0, 0, 1), dir); scene.add(m);
      waves.push({ m, dir: dir.clone(), t: 0 });
    }
    for (const f of foes) {
      if (!alive(f) || f.state === 'frozen') continue;
      const d = f.pose.C.clone().sub(eye), L = d.length();
      if (L > 5.5 || d.normalize().dot(dir) < .8 || !g.clear(eye, f.pose.C)) continue;
      if (g.hurtPig(f, 3, .95, f.pose.C.clone(), flat.clone().setY(.4), 5.5)) lab.discover('toot');
    }
    for (const dbg of g.debris) dbg.v.addScaledVector(dir, 6);
  }
  function flyWaves(dt) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i]; w.t += dt; w.m.position.addScaledVector(w.dir, 7*dt); w.m.scale.setScalar(1 + w.t*5); w.m.material.opacity = Math.max(0, .8 - w.t*1.5);
      if (w.t > .55) { scene.remove(w.m); waves.splice(i, 1); }
    }
  }

  // ----- using the new tools -----
  function press(it) {
    lab.markTried(it.type);
    using = it;
    if (it.type === 'bowling_ball') { using = null; if (player.charge < 0) { player.charge = 0; player.chargeKind = 'roll'; } }
    if (it.type === 'umbrella') { showCanopy(it, true); g.noise(.12, 1500, .25); }
    if (it.type === 'slingshot') draw = 0;
    if (it.type === 'trombone') toot = 0;
  }
  // fire is true when you let go of the button on purpose (not when something takes the weapon away)
  function release(fire = false) {
    if (using?.type === 'slingshot' && fire && draw > .12) shoot(draw, using);
    if (using?.type === 'slingshot') draw = 0;
    if (!using) return;
    if (using.type === 'umbrella') showCanopy(using, false);
    if (using.type === 'magnet') for (const it of g.items) if (it.state === 'pulled' && it.pulledBy === 'hand') drop(it, V(0, 0, 0));
    using = null;
  }
  function showCanopy(it, open) {
    if (open && !it.canopy) {
      it.canopy = g.prop('umbrella_open', 0, 0, 0, 0, g.hand);
      const see = new Map();
      it.canopy.traverse(m => {
        if (!m.isMesh) return;
        if (!see.has(m.material)) see.set(m.material, Object.assign(m.material.clone(), { transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false }));
        m.material = see.get(m.material); m.castShadow = false;
      });
      // held out in front, dome facing away from you
      it.canopy.rotation.set(-Math.PI/2 + .12, 0, 0); it.canopy.position.set(-.12, .06, -.2); it.canopy.scale.setScalar(.5);
    }
    if (!open && it.canopy) { g.hand.remove(it.canopy); it.canopy = null; }
    it.obj.visible = !open;
  }
  const shielding = () => using?.type === 'umbrella' && player.held === using;

  // called before you take damage; true means the umbrella stopped it
  function blocks(dir) {
    if (!shielding() || dir.lengthSq() < .01) return false;
    const ahead = g.forward().setY(0).normalize();
    if (dir.clone().setY(0).normalize().dot(ahead) > -.35) return false; // it came from the side or behind
    g.SFX.clang(); player.shake = Math.max(player.shake, .12); player.vel.addScaledVector(dir, 1.5);
    g.say('BLOCKED!'); lab.discover('block');
    const charger = foes.find(f => f.state === 'charge' && flatDist(f.pos, player.pos) < 1.15);
    if (charger) g.knockdown(charger, charger.pose.C.clone(), dir.clone().multiplyScalar(-4).setY(1.2));
    return true;
  }

  // bowling: along the floor, straight where you're looking
  function roll(it, power) {
    const dir = g.forward().setY(0).normalize();
    scene.add(it.obj); it.obj.visible = true; it.obj.scale.setScalar(1);
    const from = player.pos.clone().addScaledVector(dir, .4); world.walk(from, .17);
    it.obj.position.set(from.x, .17, from.z);
    startRoll(it, dir.multiplyScalar(5.5 + 5*power), new Set());
    g.noise(.5, 220, .35);
  }
  function startRoll(it, vel, downed) {
    it.state = 'rolling'; it.t = 0; it.vel.set(vel.x, 0, vel.z);
    live.push({ kind: 'roll', it, downed, hit: new Set(), rumble: 0 });
  }
  function strikeCheck(downed) {
    if (downed.size === foes.length) { lab.discover('strike'); setTimeout(() => g.say('STRIKE!'), 250); }
  }
  function ballHit(f, it, downed, dir) {
    const was = f.hp > 0;
    if (!g.hurtPig(f, 18, 6, f.pose.anL.clone().lerp(f.pose.P, .5), dir.clone().setY(.55), 5.5)) return false;
    if (was) downed.add(f.id);
    g.SFX.thud(); g.noise(.2, 2400, .2); strikeCheck(downed);
    return true;
  }

  // let something fall where it is
  function drop(it, vel) { it.state = 'flying'; it.t = 0; it.shot = SOFT; it.hitPig = true; it.vel.copy(vel); it.pulledBy = null; }
  const rest = it => { it.state = 'rest'; it.t = 0; it.vel.set(0, 0, 0); };

  // ----- throwing -----
  function launch(it, power) {
    it.struck = new Set(); it.hits = 0; it.downed = new Set();
    it.shot = THROWN[it.type] ?? it.def;
    if (it.shot.returns) {
      const dir = g.forward(); dir.y = clamp(dir.y, -.35, .45); dir.normalize();
      it.state = 'boomerang'; it.t = 0;
      const l = { kind: 'boomerang', it, dir, right: V(Math.cos(player.yaw), 0, -Math.sin(player.yaw)), start: it.obj.position.clone(),
        target: it.obj.position.clone(), reach: 3.4 + 2.8*power, wide: 1.3, T: 1.7, out: new Set(), back: new Set(), whirr: 0 };
      fitLoop(l); live.push(l);
    } else if (it.shot.rocket) startRocket(it, g.forward(), 'foam');
  }
  const loopPoint = (l, u) => {
    const s = Math.sin(Math.PI*Math.min(u, 1));
    return l.start.clone().lerp(l.target, Math.min(u, 1)**2).addScaledVector(l.dir, l.reach*s).addScaledVector(l.right, l.wide*s*s);
  };
  function fitLoop(l) { // shrink the loop until it misses the walls and furniture, if it can
    const clearPath = () => {
      let was = loopPoint(l, .08);
      for (let i = 3; i <= 18; i++) {
        const p = loopPoint(l, i/20), probe = p.clone(); world.collidePoint(probe, was.clone(), .08);
        if (probe.distanceTo(p) > .03 || !g.clear(l.start, p)) return false;
        was = p;
      }
      return true;
    };
    for (let tries = 0; tries < 8 && !clearPath(); tries++) { l.reach *= .85; l.wide *= .82; }
  }
  function startRocket(it, dir, mode) {
    it.state = 'rocket'; it.t = 0; it.vel.copy(dir).setY(Math.max(dir.y, .15)).setLength(6.5);
    live.push({ kind: 'rocket', it, mode, cool: new Map(), youCool: .7, trail: 0 });
    if (mode === 'foam') { lab.discover('rocket'); g.say('Fire in the hole!'); }
  }

  // a thrown gadget breaks and goes off on everyone close by, you included
  function misfire(it, kind) {
    const at = it.obj.position.clone();
    g.SFX.smash(); g.burst('shard', at, 8, 2.4);
    for (let i = 0; i < 4; i++) g.spark(at.clone().add(V(rand(-.4, .4), rand(-.2, .4), rand(-.4, .4))));
    if (kind === 'blower') { g.say('It\'s going haywire!'); lab.discover('misfire'); startRocket(it, V(rand(-1, 1), .4, rand(-1, 1)).normalize(), 'blower'); return; }
    const R = 2.4;
    if (kind === 'gravity') g.blast(at, 1.8);
    ring(at, R, { shrink: 0xc76bff, freeze: 0x8fe0ff, balloon: 0xff8fc0, gravity: 0xffa040 }[kind]);
    let caught = 0;
    for (const f of foes) {
      if (!alive(f) || f.pose.C.distanceTo(at) > R || !g.clear(at, f.pose.C)) continue;
      caught++;
      if (kind === 'shrink') lab.shrink(f);
      else if (kind === 'freeze') { f.immune = 0; lab.freeze(f); }
      else if (kind === 'balloon') lab.floatAway(f);
      else {
        lab.rouse(f); f.angry = true;
        const v = V(rand(-3, 3), rand(3.5, 5), rand(-3, 3));
        if (!LIMP.includes(f.state)) g.knockdown(f, f.pose.anL.clone(), v); else f.doll.push(f.doll.pos.P, v, 2);
        f.flung = { speed: 6, time: 2 };
      }
    }
    if (kind === 'gravity') for (const o of g.items) if ((o.state === 'home' || o.state === 'rest') && o !== it && o.obj.visible && !o.melee && o.obj.position.distanceTo(at) < R) drop(o, V(rand(-2, 2), rand(3, 5), rand(-2, 2)));
    if (caught) lab.discover('misfire');
    const you = camera.position.distanceTo(at) < R && g.clear(at, camera.position);
    if (you) {
      lab.discover('backfire');
      if (kind === 'shrink') { fx.tiny = 8; g.say('You shrank!'); }
      else if (kind === 'freeze') { fx.iced = 2.8; g.say('You\'re frozen!'); }
      else if (kind === 'balloon') { fx.up = 4; g.say('Up you go!'); }
      else { const away = player.pos.clone().sub(at).setY(0).normalize(); player.vel.addScaledVector(away, 9); fx.up = 1.1; player.shake = .4; g.say('WHOA!'); }
    }
    g.tone(1100, 120, .5, 'sawtooth', .2);
  }
  function ring(at, R, color) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .45, wireframe: true, depthWrite: false }));
    m.position.copy(at); scene.add(m); puffs.push({ m, v: V(), life: .55, ring: R });
  }

  function stickTo(it, f) { // the plunger finds a face
    if (!standing(f)) return false;
    lab.rouse(f); f.angry = true;
    if (f.cream) scene.remove(f.cream);
    f.hp = Math.max(1, f.hp - 3);
    g.setPig(f, 'blind'); f.wander = rand(0, 6); f.cream = g.prop('plunger_stuck');
    g.SFX.boing(); g.say('GET IT OFF!'); g.game.hitMark = .18; lab.discover('plunger');
    return true;
  }
  // pin the tail on the pig: a springy stick thrown at someone who is down goes in the rump and wobbles there.
  // Someone who is still in the fight ends up pinned on all fours until you pull it out (or they work it loose).
  const rumped = [];
  const OOPS = { pig: 'OINK! Not the BUM!', ape: 'OOH! OOH! AAAH!', man: 'OI! My BACKSIDE!' };
  function stickInRump(it, f) {
    it.state = 'rump'; it.t = 0; it.vel.set(0, 0, 0); it.obj.scale.setScalar(.9);
    if ((f.state === 'ragdoll' || f.state === 'getup') && f.hp > 0) { // pin them where they lie, rump towards you
      const P = f.pose.P; f.pos.set(P.x, 0, P.z); world.walk(f.pos, .38); f.flung = null; f.pinT = 0;
      f.yaw = Math.atan2(player.pos.x - f.pos.x, player.pos.z - f.pos.z) + Math.PI; g.setPig(f, 'pinned');
    }
    const slot = rumped.filter(r => r.f === f).length; // a second stick fans out beside the first
    rumped.push({ it, f, t: 0, depth: 0, slot, jolt: 0 });
    if (slot >= 1) { lab.discover('twofer'); g.say('TWO?! OH, COME ON!'); }
    g.hurtPig(f, 6, .2, it.obj.position.clone(), V(0, 1, 0), 1.5);
    if (!slot) g.say(OOPS[f.id] ?? 'OOF!');
    g.SFX.boing(); g.tone(900, 300, .25, 'sine', .15); lab.discover('rump'); g.game.hitMark = .18;
  }
  // the stick comes out: it pops free and the foe, if pinned, gets up
  function popOut(r, say) {
    const { it, f } = r;
    it.obj.scale.setScalar(1); drop(it, V(rand(-1, 1), 3, rand(-1, 1))); g.SFX.boing(); g.tone(300, 1100, .18, 'sine', .2);
    rumped.splice(rumped.indexOf(r), 1);
    if (f.state === 'pinned' && f.pose && !rumped.some(o => o.f === f)) {
      f.from = {}; for (const n in f.pose) f.from[n] = f.pose[n].clone();
      f.pos.set(f.pose.P.x, 0, f.pose.P.z); f.angry = true; g.setPig(f, 'getup'); f.scream(); if (say) g.say(say);
    }
  }
  const stuckStates = ['ragdoll', 'ko', 'pinned'];
  function updateRumped(dt) {
    for (const r of rumped) r.f.depth = 0;
    for (const r of rumped) r.f.depth = Math.max(r.f.depth, r.depth);
    for (let i = rumped.length - 1; i >= 0; i--) {
      const r = rumped[i], { it, f } = r; r.t += dt;
      if (it.state !== 'rump') { rumped.splice(i, 1); continue; }
      if (!f.pose || !stuckStates.includes(f.state) || (f.state === 'pinned' && r.t > 16)) { popOut(r); continue; } // they get up, or work it loose
      const out = f.pose.B.clone().sub(f.pose.P).normalize(); out.y += .5; out.normalize();
      if (f.state === 'pinned') out.set(-Math.sin(f.yaw), .55, -Math.cos(f.yaw)).normalize(); // out of the back, angled up
      if (r.slot) out.applyAxisAngle(UP, (r.slot % 2 ? 1 : -1)*(.3 + .12*r.slot));
      // the rounded end goes in and the handle sticks out
      const tip = (it.type === 'sausage' ? 1.02 : .80)*.9 - .06 - r.depth*.07;
      it.obj.position.copy(f.pose.B).addScaledVector(out, tip); it.obj.position.y += .17; // in between the cheeks, not under them
      it.obj.quaternion.setFromUnitVectors(UP, out.clone().negate());
      if (r.jolt > .01) { // it boings about when somebody bumps, hits or sits on them
        r.jolt = Math.max(0, r.jolt - dt*1.3);
        const axis = out.clone().cross(UP).normalize(), ang = r.jolt*Math.sin(r.t*36)*.55;
        it.obj.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, ang));
      }
    }
  }
  // the stick you are looking at, if it is in someone and close enough to grab
  function pullable() {
    if (g.game.mode !== 'play') return null;
    const eye = camera.position, dir = g.forward();
    for (const r of rumped) {
      if (r.f.state !== 'pinned') continue;
      for (const p of [r.it.obj.position, r.f.pose.B]) {
        const d = p.clone().sub(eye), L = d.length();
        if (L < 2.5 && d.normalize().dot(dir) > .9 && g.clear(eye, p)) return r;
      }
    }
    return null;
  }
  // push it in further: it goes a bit deeper each time (three pushes) and they are not happy about it
  const SHRIEK = { pig: ['Ooooh!', 'Ooooooh!!', 'OOOOOOOH!!!'], ape: ['OOH!', 'OOH! OOH!', 'AAAAAAH!'], man: ['Oi!', 'OI! STOP IT!', 'YEEEOW!'] };
  function pushIn(r) {
    const { f } = r;
    if (r.depth >= 3) { g.say('It won\'t go any further!'); g.SFX.boing(); return; }
    r.depth++; f.wob = .7;
    const lo = 260 + r.depth*70, hi = 420 + r.depth*230; // the moan climbs the deeper it goes
    g.tone(lo, hi, .35 + r.depth*.12, 'sine', .22); g.tone(lo*1.5, hi*1.5, .3 + r.depth*.1, 'triangle', .07, .03); g.SFX.boing(); r.jolt = 1;
    g.say((SHRIEK[f.id] ?? ['OOF!', 'OOF!', 'OOF!'])[r.depth - 1]); g.game.hitMark = .18;
    g.hurtPig(f, 3, 0, f.pose.B.clone(), V(0, 1, 0), 1);
  }
  const jolt = (f, amt = 1) => { for (const r of rumped) if (r.f === f) r.jolt = Math.max(r.jolt, amt); };
  // a tickle makes them thrash about and work the stick loose faster
  function tickle(f) {
    f.giggle = 2.6; for (const r of rumped) if (r.f === f) { r.t += 4; r.jolt = Math.max(r.jolt, .6); }
    lab.discover('hoot');
  }
  const pushIt = () => { const r = pullable(); if (r) pushIn(r); return !!r; };
  const pullOut = r => popOut(r, ({ pig: 'SQUEEEE! RIGHT! THAT DOES IT!', ape: 'RAAAAH!', man: 'Right, that\'s it!' })[r.f.id]);
  function magnetOn(it, foe) {
    it.state = 'magnet'; it.t = 0; it.vel.set(0, 0, 0);
    const field = { it, foe, t: 5.5, hum: 0, off: foe ? V(0, 0, .26) : null };
    fields.push(field); g.SFX.clang();
    for (const o of metalNear(it.obj.position, 9)) { o.state = 'pulled'; o.t = 0; o.pulledBy = field; o.shot = THROWN[o.type] ?? o.def; o.struck = new Set(); o.vel.set(0, 2.2, 0); }
  }
  const metalNear = (at, range) => g.items.filter(o => METAL.includes(o.type) && (o.state === 'home' || o.state === 'rest') && o.obj.visible
    && o.obj.position.distanceTo(at) < range && g.clear(o.obj.position, at));

  // what happens when a thrown thing meets a person. Returns true if the flight is over.
  function hit(it, found) {
    const s = it.shot, f = found.foe, p = it.obj.position.clone();
    if (it.struck.has(f.id)) return false;
    it.struck.add(f.id);
    if (s.misfire) { g.hurtPig(f, s.dmg, s.knock, p, it.vel, 2.5); misfire(it, s.misfire); if (it.state === 'flying') g.consume(it); return true; }
    if (s.rump && (f.state === 'ragdoll' || f.state === 'getup' || f.state === 'ko' || f.state === 'pinned')) { stickInRump(it, f); return true; }
    if (s.stick && stickTo(it, f)) { g.consume(it); return true; }
    if (s.magnet) { g.hurtPig(f, s.dmg, s.knock, p, it.vel, 2.5); magnetOn(it, f); return true; }
    if (s.ball) { if (ballHit(f, it, it.downed, it.vel)) it.vel.multiplyScalar(.8); return false; }
    if (!g.hurtPig(f, s.dmg*(found.part === 'H' ? 1.3 : 1), s.knock, p, it.vel, s.launch ? 9 : 2.2 + Math.min(s.knock, 2)*2.4)) return false;
    g.SFX[s.sound]();
    if (s.launch) { f.flung = { speed: 9, time: 1.6 }; if (f.state === 'ragdoll') f.doll.push(f.doll.pos.C, it.vel.clone().setY(0).setLength(4).setY(2), 1.5); g.say('KA-BOING!'); lab.discover('punch'); }
    if (s.chain && ++it.hits < s.chain) {
      let next = null, near = 8;
      for (const o of foes) if (alive(o) && !it.struck.has(o.id) && g.clear(p, o.pose.C) && o.pose.C.distanceTo(p) < near) { near = o.pose.C.distanceTo(p); next = o; }
      if (next) {
        const to = next.pose.C.clone().sub(p), time = Math.max(.12, to.length()/9);
        it.vel.copy(to.divideScalar(time)); it.vel.y += 4.9*g.G.value*time; it.t = 0; g.SFX.boing(); return false;
      }
    }
    it.vel.multiplyScalar(s.ricochet ? -.55 : -.22); it.vel.y = s.ricochet ? 2.6 : 1.8;
    it.hitPig = !s.ricochet || ++it.hits >= s.ricochet; // the pan is still dangerous after one bounce
    return false;
  }

  // what happens when it meets a wall, the floor or furniture. Returns true if the flight is over.
  function surface(it, n, speed) {
    const s = it.shot, p = it.obj.position;
    if (s.misfire && speed > 1.5) { misfire(it, s.misfire); if (it.state === 'flying') g.consume(it); return true; }
    if (s.magnet && speed > 1) { magnetOn(it, null); return true; }
    if ((s.stick || s.javelin) && speed > 3.5 && Math.abs(n.y) < .6) { // sticks in the wall
      const d = it.flightDir ?? V(0, 0, 1);
      if (s.javelin) p.addScaledVector(d, -.78);
      it.state = 'stuck'; it.t = 0; it.vel.set(0, 0, 0); live.push({ kind: 'stuck', it, t: 6 });
      s.stick ? g.SFX.boing() : g.SFX.thud(); return true;
    }
    if (s.ball && n.y > .7 && p.y < .35) { g.SFX.thud(); player.shake = Math.max(player.shake, .08); startRoll(it, it.vel, it.downed); return true; }
    if (s.flop && n.y > .7 && p.y < .4) {
      it.state = 'flop'; it.t = 0; g.SFX.slap();
      live.push({ kind: 'flop', it, hop: 0, v: V(it.vel.x*.25, 1.8, it.vel.z*.25) }); return true;
    }
    if (s.ricochet && speed > 2.5) { g.SFX.clang(); g.spark(p.clone()); }
    return false;
  }
  // some things should point the way they're going rather than tumble
  function orient(it, dt) {
    const s = it.shot;
    if ((s.javelin || s.stick) && it.vel.lengthSq() > 4) {
      it.flightDir = it.vel.clone().normalize(); it.obj.quaternion.setFromUnitVectors(UP, it.flightDir); return true;
    }
    return !!s.javelin;
  }

  function tryCatch() {
    const b = live.find(l => l.kind === 'boomerang' && l.it.state === 'boomerang' && l.it.t/l.T > .68 && l.it.obj.position.distanceTo(camera.position) < 2.1);
    if (!b) return false;
    live.splice(live.indexOf(b), 1); g.hold(b.it); g.say('Nice catch!'); lab.discover('catch');
    return true;
  }
  const catchable = () => live.some(l => l.kind === 'boomerang' && l.it.state === 'boomerang' && l.it.t/l.T > .68 && l.it.obj.position.distanceTo(camera.position) < 2.1);

  const moves = {
    roll(l, dt) {
      const it = l.it, p = it.obj.position;
      const before = p.clone(); p.addScaledVector(it.vel, dt);
      const want = p.clone(); const q = V(p.x, 0, p.z); world.walk(q, .17); p.set(q.x, Math.max(.17, p.y - 3*dt), q.z);
      const nx = q.x - want.x, nz = q.z - want.z;
      if (Math.hypot(nx, nz) > 1e-4) { // bounce off walls and furniture
        const n = V(nx, 0, nz).normalize(), into = it.vel.dot(n);
        if (into < 0) { it.vel.addScaledVector(n, -1.55*into); if (-into > 1.5) g.SFX.thud(); }
      }
      it.vel.multiplyScalar(Math.exp(-.38*dt));
      const speed = it.vel.length();
      const axis = V(it.vel.z, 0, -it.vel.x).normalize();
      if (speed > .05) it.obj.rotateOnWorldAxis(axis, before.distanceTo(p)/.17);
      if ((l.rumble -= dt) <= 0 && speed > 1.5) { g.noise(.14, 180, .18); l.rumble = .12; }
      for (const f of foes) {
        if (!standing(f) || l.hit.has(f.id) || speed < 2) continue;
        // seated people are caught round the chair legs
        const where = SEATED.includes(f.state) ? f.pos : f.pose.P;
        if (flatDist(where, p) < (SEATED.includes(f.state) ? .72 : .52)) { l.hit.add(f.id); if (ballHit(f, it, l.downed, it.vel)) it.vel.multiplyScalar(.85); }
      }
      if (speed < .35 || it.t > 6) { rest(it); return false; }
      return true;
    },
    boomerang(l, dt) {
      const it = l.it, p = it.obj.position, u = it.t/l.T;
      if (u < .72) l.target.set(player.pos.x, camera.position.y - .22, player.pos.z); // after this you can step out of its way
      const was = p.clone();
      p.copy(loopPoint(l, u));
      it.obj.rotation.set(Math.PI/2, 0, it.t*19);
      if ((l.whirr -= dt) <= 0) { g.noise(.08, 1300, .12); l.whirr = .13; }
      const probe = p.clone(); world.collidePoint(probe, was.clone(), .08);
      if (probe.distanceTo(p) > .03 && it.t > .1) { p.copy(probe); g.SFX.thud(); drop(it, V(0, .5, 0)); return false; }
      const done = u < .5 ? l.out : l.back;
      const found = g.touching(p, it.shot.r);
      if (found && !done.has(found.foe.id)) {
        done.add(found.foe.id);
        if (g.hurtPig(found.foe, it.shot.dmg, it.shot.knock, p.clone(), p.clone().sub(was), 3)) g.SFX.thud();
      }
      if (u >= 1) {
        const back = p.clone().sub(was).setY(0).normalize();
        if (flatDist(p, player.pos) < .8) { g.hurtPlayer(7, back, 3); g.say('You forgot to catch it!'); }
        drop(it, back.multiplyScalar(1.2));
        return false;
      }
      return true;
    },
    rocket(l, dt) {
      const it = l.it, p = it.obj.position;
      it.vel.add(V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(36*dt));
      it.vel.y += ((1.1 - p.y)*5)*dt; it.vel.setLength(6.5);
      const was = p.clone(); p.addScaledVector(it.vel, dt);
      const want = p.clone(); world.collidePoint(p, was, .18);
      const push = p.clone().sub(want);
      if (push.lengthSq() > 1e-8) { const n = push.normalize(), into = it.vel.dot(n); if (into < 0) { it.vel.addScaledVector(n, -2*into); g.SFX.clang(); } }
      it.obj.quaternion.setFromUnitVectors(UP, it.vel.clone().normalize());
      if ((l.trail -= dt) <= 0) {
        l.trail = .07; g.noise(.1, l.mode === 'foam' ? 2600 : 700, .2);
        spray(p, it.vel.clone().normalize().negate(), 3);
        if (l.mode === 'foam') addPatch(p.x, p.z);
      }
      for (const f of foes) {
        l.cool.set(f.id, (l.cool.get(f.id) ?? 0) - dt);
        if (!alive(f) || l.cool.get(f.id) > 0 || f.pose.C.distanceTo(p) > .75) continue;
        l.cool.set(f.id, 1.1);
        g.hurtPig(f, 6, l.mode === 'foam' ? 1.1 : 5, f.pose.C.clone(), it.vel.clone().setY(1.5), 4.5);
      }
      l.youCool -= dt;
      if (l.youCool <= 0 && p.distanceTo(camera.position) < .75) { l.youCool = 1; g.hurtPlayer(6, it.vel.clone().setY(0).normalize(), 5); }
      if (it.t > 3.8) { for (let i = 0; i < 5; i++) { spray(p, V(rand(-1, 1), rand(0, 1), rand(-1, 1)), 3); } g.noise(.4, 3000, .3); g.consume(it); return false; }
      return true;
    },
    flop(l, dt) {
      const it = l.it, p = it.obj.position;
      l.v.y -= 9.8*g.G.value*dt; p.addScaledVector(l.v, dt);
      const q = V(p.x, 0, p.z); world.walk(q, .25); p.x = q.x; p.z = q.z;
      if (p.y <= .09) {
        p.y = .09;
        if ((l.hop -= dt) <= 0) { l.hop = rand(.12, .4); l.v.set(rand(-1.1, 1.1), rand(1, 2.2), rand(-1.1, 1.1)); g.noise(.07, 2200, .25); }
        else l.v.set(0, 0, 0);
      }
      it.obj.rotation.set(Math.PI/2 + Math.sin(it.t*21)*.3, 0, it.obj.rotation.z + l.v.x*dt*3);
      const f = foes.find(f => alive(f) && MOVING.includes(f.state) && !(f.tripCool > 0) && flatDist(f.pos, p) < .55);
      if (f) trip(f);
      if (it.t > 8) { rest(it); p.y = .09; it.obj.rotation.set(Math.PI/2, 0, it.obj.rotation.z); return false; }
      return true;
    },
    stuck(l, dt) {
      if ((l.t -= dt) > 0) return true;
      drop(l.it, V(0, 0, 0)); return false;
    },
  };

  // metal flying towards a magnet
  function pull(it, dt) {
    const held = it.pulledBy === 'hand';
    const goal = held ? player.pos.clone().add(g.forward().setY(0).setLength(.75)).setY(1.05) : it.pulledBy.it.obj.position;
    const to = goal.clone().sub(it.obj.position), d = to.length();
    it.vel.lerp(to.setLength(held ? 6.5 : 9), Math.min(1, dt*5));
    it.obj.position.addScaledVector(it.vel, dt);
    it.obj.rotation.x += 7*dt; it.obj.rotation.z += 5*dt;
    const found = g.touching(it.obj.position, .16);
    if (found && it.t > .12 && !it.struck.has(found.foe.id)) {
      it.struck.add(found.foe.id);
      if (g.hurtPig(found.foe, 9, .75, it.obj.position.clone(), it.vel, 3.5)) { g.SFX.clang(); lab.discover('metal'); }
    }
    if (d < (held ? .35 : .3)) {
      if (held) drop(it, V(0, 0, 0));
      else { // clings to the magnet
        it.vel.set(0, 0, 0); it.obj.position.copy(goal).add(it.cling ??= V(rand(-.2, .2), rand(-.18, .2), rand(-.2, .2)));
      }
    } else if (it.t > 5) drop(it, it.vel.clone().multiplyScalar(.2));
  }

  function update(dt) {
    if (using && (player.held !== using || g.game.mode !== 'play')) release();
    if (using?.type === 'extinguisher') {
      const dir = g.forward();
      spray(muzzle(), dir, 2);
      if ((puff -= dt) <= 0) {
        puff = .13; g.noise(.17, 3200, .18);
        const flat = dir.clone().setY(0).normalize();
        // foam settles where you point on the floor, or a couple of steps ahead
        let reach = dir.y < -.15 ? clamp(camera.position.y/-dir.y*Math.hypot(dir.x, dir.z), .8, 3.6) : 2.6;
        const spot = player.pos.clone().addScaledVector(flat, reach*rand(.5, 1.15));
        if (g.clear(player.pos, spot)) addPatch(spot.x + rand(-.2, .2), spot.z + rand(-.2, .2));
      }
    }
    if (using?.type === 'slingshot') {
      const was = draw; draw = Math.min(1, draw + dt/.6);
      if (draw < 1 && (creak -= dt) <= 0) { creak = .11; g.tone(160 + draw*420, 180 + draw*420, .09, 'sawtooth', .04); }
      if (was < 1 && draw >= 1) g.tone(700, 700, .05, 'square', .05);
    }
    for (const it of g.items) if (it.type === 'slingshot' && it.obj.visible) { it.pull = (it.pull ?? 0) + ((using === it ? draw : 0) - (it.pull ?? 0))*Math.min(1, dt*(using === it ? 18 : 40)); drawBands(it, it.pull); }
    if (using?.type === 'trombone') blast(using, dt);
    flyBands(dt); flyWaves(dt); updateRumped(dt);
    if (using?.type === 'magnet') {
      const dir = g.forward();
      if ((puff -= dt) <= 0) { puff = .16; g.tone(110, 150, .16, 'sawtooth', .07); }
      for (const o of metalNear(camera.position, 7)) {
        if (o === using || o.obj.position.clone().sub(camera.position).normalize().dot(dir) < .86) continue;
        o.state = 'pulled'; o.t = 0; o.pulledBy = 'hand'; o.shot = THROWN[o.type] ?? o.def; o.struck = new Set(); o.vel.set(0, 1.8, 0);
        lab.discover('magnetic');
      }
    }

    // thrown things with minds of their own
    for (let i = live.length - 1; i >= 0; i--) {
      const l = live[i];
      const mine = { roll: 'rolling', boomerang: 'boomerang', rocket: 'rocket', flop: 'flop', stuck: 'stuck' }[l.kind];
      if (l.it.state !== mine) { live.splice(i, 1); continue; }
      l.it.t += dt;
      if (!moves[l.kind](l, dt)) { const at = live.indexOf(l); if (at >= 0) live.splice(at, 1); }
    }
    for (let i = fields.length - 1; i >= 0; i--) {
      const m = fields[i];
      if (m.it.state !== 'magnet') { fields.splice(i, 1); continue; }
      m.t -= dt;
      if (m.foe?.pose) m.it.obj.position.copy(m.foe.pose.C).add(m.off.clone().applyQuaternion(m.foe.body.headQ ?? new THREE.Quaternion()));
      else if (m.it.obj.position.y > .1) m.it.obj.rotation.y += dt*2;
      if ((m.hum -= dt) <= 0) { m.hum = .2; g.tone(95, 125, .2, 'sawtooth', .06); g.spark(m.it.obj.position.clone().add(V(rand(-.2, .2), rand(-.1, .3), rand(-.2, .2)))); }
      if (m.t <= 0) {
        for (const o of g.items) if (o.state === 'pulled' && o.pulledBy === m) { o.cling = null; drop(o, V(rand(-.5, .5), .6, rand(-.5, .5))); }
        drop(m.it, V(0, .4, 0)); fields.splice(i, 1);
      }
    }
    for (const it of g.items) {
      if (it.state !== 'pulled') continue;
      it.t += dt;
      if (it.pulledBy !== 'hand' && !fields.includes(it.pulledBy)) { drop(it, V()); continue; }
      pull(it, dt);
    }

    // foam
    for (let i = patches.length - 1; i >= 0; i--) {
      const q = patches[i]; q.t -= dt; q.group.scale.y = clamp(q.t/3, .05, 1);
      if (q.t <= 0) { scene.remove(q.group); patches.splice(i, 1); }
    }
    for (const f of foes) {
      f.tripCool = (f.tripCool ?? 0) - dt;
      if (!alive(f) || f.tripCool > 0 || !['chase', 'charge', 'return', 'panic', 'blind'].includes(f.state) || (f.state === 'charge' && f.t < .9)) continue;
      if (!patches.some(q => Math.hypot(f.pos.x - q.x, f.pos.z - q.z) < .42)) continue;
      if (f.state === 'charge') lab.discover('skate');
      trip(f);
    }
    const running = keys => keys.TouchRun || ((keys.ShiftLeft || keys.ShiftRight) && (keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD));
    if (g.game.mode === 'play' && running(g.keys) && (foamCool -= dt) <= 0
        && patches.some(q => Math.hypot(player.pos.x - q.x, player.pos.z - q.z) < .35)) { player.slip = 1.5; foamCool = 3; g.say('Don\'t run on foam!'); g.tone(500, 1400, .3, 'sine', .2); }

    for (let i = puffs.length - 1; i >= 0; i--) {
      const q = puffs[i]; q.life -= dt;
      if (q.ring) { q.m.scale.setScalar(q.ring*(1 - q.life/.55) + .1); q.m.material.opacity = q.life; }
      else { q.v.y -= 5*dt; q.m.position.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.exp(-3*dt)); q.m.scale.multiplyScalar(1 + 1.2*dt); if (q.m.position.y < .03) q.m.position.y = .03; }
      if (q.life <= 0) { scene.remove(q.m); puffs.splice(i, 1); }
    }

    fx.tiny -= dt; fx.iced -= dt; fx.up -= dt;
    const lifting = fx.up > 0;
    fx.lift = lifting ? Math.min(1, fx.lift + dt*1.6) : Math.max(0, fx.lift - dt*3.5);
  }

  // how misfires change the way you move and see
  const eye = y => (y + fx.lift*1.15) * (fx.tiny > 0 ? 1 - .55*Math.min(1, fx.tiny*3, (8 - fx.tiny)*4) : 1);
  const speed = () => fx.iced > 0 ? 0 : (fx.tiny > 0 ? .75 : 1) * (shielding() ? .6 : 1) * (fx.lift > .3 ? .5 : 1);
  const stunned = () => fx.iced > 0;
  const tint = () => fx.iced > 0 ? Math.min(.55, fx.iced) : 0;

  function reset() {
    release();
    live = []; fields = []; rumped.length = 0; for (const it of g.items) if (it.loaded) it.loaded = null;
    for (const b of bandsFlying) scene.remove(b.m); bandsFlying.length = 0; for (const w of waves) scene.remove(w.m); waves.length = 0;
    for (const q of patches) scene.remove(q.group); patches = [];
    for (const q of puffs) scene.remove(q.m); puffs = [];
    for (const it of g.items) { if (it.canopy) showCanopy(it, false); it.pulledBy = null; it.cling = null; }
    Object.assign(fx, { tiny: 0, iced: 0, up: 0, lift: 0 });
    for (const f of foes) f.tripCool = 0;
  }

  return { puddle: (x, z, life) => addPatch(x, z, wetMat, life), attach: game => { g.game = game; }, press, release, pullable, pullOut, pushIt, jolt, tickle, loadBanana, roll, launch, hit, surface, orient, update, reset, blocks, tryCatch, catchable, eye, speed, stunned, tint, shielding, fx,
    patches: () => patches.length, live: () => live.map(l => l.kind), fields: () => fields.length };
}
