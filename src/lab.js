// The Lab: strange gadgets, what they do to people, and the discovery journal.
import * as THREE from 'three';
import { NAMES, makePose } from './pig.js';

// ---------- discoveries ----------
export const DISCOVERIES = [
  ['shrink', 'Pocket-sized', 'The purple gadget makes big problems smaller.'],
  ['stomp', 'Watch your step', 'Small things should look out for your feet.'],
  ['freeze', 'Cold shoulder', 'Something in the Lab is very, very chilly.'],
  ['shatter', 'Break the ice', 'Frozen things are fragile.'],
  ['gravity', 'Hands-free', 'Hold the button and lift without touching.'],
  ['pinball', 'Pinball', 'What you can lift, you can also let go of. At a wall.'],
  ['balloons', 'Up, up and away', 'Some things are lighter with party supplies.'],
  ['wind', 'Gone with the wind', 'Gardening tools can clear more than leaves.'],
  ['punch', 'Special delivery', 'A weapon with a spring in its step.'],
  ['slip', 'Oldest trick in the book', 'Leave some litter where they like to walk.'],
  ['owngoal', 'Own goal', 'Litter does not care who dropped it.'],
  ['disco', 'Disco fever', 'Nobody can resist that shiny ball.'],
  ['bees', 'Bee-having badly', 'Do NOT shake the jar. Throw it.'],
  ['pie', 'Just desserts', 'A classic from the comedy bakery.'],
  ['peace', 'Peace offering', 'Someone in a bobble hat might be hungry.'],
  ['moon', 'One small step', 'There is a button you really should not press.'],
  ['strike', 'Strike!', 'All three pins, one very heavy ball.'],
  ['catch', 'Nice catch', 'What goes around comes around. Be ready.'],
  ['plunger', 'Unblocked', 'Something from the bathroom would love to meet a face.'],
  ['rocket', 'Lift off', 'Safety equipment should never be thrown.'],
  ['skate', 'Skating rink', 'Get someone to run where you have been spraying.'],
  ['block', 'Brolly good', 'Rainy day gear stops more than rain.'],
  ['magnetic', 'Magnetic personality', 'Some things find you very attractive.'],
  ['metal', 'Metal storm', 'Let the metal go through someone to get there.'],
  ['misfire', 'Handle with care', 'What happens if you throw a gadget?'],
  ['backfire', 'Too close for comfort', 'Do not stand so near your own mistakes.'],
  ['bodyslam', 'Human bowling', 'Pick up whoever is down. Aim at whoever is not.'],
  ['window', 'Fresh air', 'It was a bit stuffy in the office.'],
  ['redecorate', 'Redecorating', 'Break ten things before the day is out.'],
  ['sleepy', 'Sweet dreams', 'Some people just need a pillow.'],
  ['tickle', 'Tickled pink', 'Feathers, and a very short temper.'],
  ['ping', 'Ping!', 'Stretch it. Let go. Say sorry later.'],
  ['toot', 'Blow your own trombone', 'Look up and down while you play. Stand well back.'],
  ['whoopee', 'Whoopee!', 'Some seats make a noise. So does the floor.'],
  ['bangers', 'Bangers!', 'A very long link of breakfast.'],
  ['treefall', 'Timber!', 'Everybody falls out of a tree eventually.'],
  ['rump', 'Pin the tail on the pig', 'Throw something long and springy at someone who is already down.'],
  ['twofer', 'Double trouble', 'If one will not do, try a second.'],
  ['hoot', 'Stuck in a giggle', 'Tickle somebody who cannot get away.'],
  ['bananabum', 'Snack attack', 'Even stuck, a gorilla will not say no to a banana.'],
  ['gawk', 'Rubbernecker', 'Some people cannot help but stare.'],
];

export const GADGETS = {
  shrink_ray: { label: 'Shrink Ray', mystery: 'purple gadget', mode: 'zap', cooldown: 1.1, how: 'click to fire' },
  freeze_ray: { label: 'Freeze Blaster', mystery: 'frosty gadget', mode: 'zap', cooldown: 1.1, how: 'click to fire' },
  balloon_gun: { label: 'Balloon Launcher', mystery: 'party gadget', mode: 'zap', cooldown: 1.1, how: 'click to fire' },
  grav_gun: { label: 'Gravity Grabber', mystery: 'clawed gadget', mode: 'hold', how: 'hold click to grab, release to fling' },
  leaf_blower: { label: 'Leaf Blower', mystery: 'noisy gadget', mode: 'hold', how: 'hold click to blow' },
};
export const SPECIALS = {
  peel: { label: 'Banana Peel', mystery: 'slippery something', dmg: 2, knock: .1, r: .06, sound: 'thud', speed: .75, special: 'peel' },
  disco_bomb: { label: 'Disco Bomb', mystery: 'sparkly ball', dmg: 3, knock: .1, r: .1, sound: 'thud', special: 'disco' },
  bee_jar: { label: 'Jar of Bees', mystery: 'buzzing jar', dmg: 4, knock: .2, r: .1, sound: 'smash', special: 'bees' },
  pie: { label: 'Cream Pie', mystery: 'baked something', dmg: 3, knock: .1, r: .12, sound: 'slap', special: 'pie' },
  bananas: { label: 'Bunch of Bananas', mystery: 'yellow bunch', dmg: 2, knock: .1, r: .09, sound: 'thud', special: 'snack' },
  pillow: { label: 'Pillow', dmg: 1, knock: .1, r: .13, sound: 'slap', special: 'snooze' },
  whoopee: { label: 'Whoopee Cushion', dmg: 1, knock: 0, r: .1, sound: 'slap', speed: .8, special: 'whoopee' },
  gold_chicken: { label: 'THE GOLDEN CHICKEN', mystery: 'golden legend', dmg: 30, knock: 3, r: .17, sound: 'squeak', special: 'storm', bounce: .8 },
};

const FREE = ['chase', 'attack', 'charge', 'return', 'dance', 'panic', 'blind', 'eat', 'gloat', 'climb', 'yawn', 'gawk']; // on their feet
export const SEATED = ['sit', 'notice', 'standup'];
export const LIMP = ['ragdoll', 'float', 'grabbed', 'carried', 'ko'];

export function createLab(g) {
  const { scene, V, clamp, rand, player, foes, pig, ape, camera } = g;
  const G = g.G; // { value } gravity multiplier shared with the rest of the game

  // ----- journal -----
  const store = key => { try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch (e) { return new Set(); } };
  const save = (key, set) => { try { localStorage.setItem(key, JSON.stringify([...set])); } catch (e) { /* private mode: keep for this visit */ } };
  const found = store('officehog-found'), tried = store('officehog-tried');
  // once earned, the golden chicken stays, even when more discoveries are added
  let goldKept = false;
  const keepGold = () => { goldKept = true; try { localStorage.setItem('officehog-gold', '1'); } catch (e) { /* this visit only */ } };
  try {
    goldKept = localStorage.getItem('officehog-gold') === '1';
    if (!localStorage.getItem('officehog-v2')) { // first visit since there were only sixteen
      if (DISCOVERIES.slice(0, 16).every(d => found.has(d[0]))) keepGold();
      localStorage.setItem('officehog-v2', '1');
    }
  } catch (e) { /* private mode */ }
  const complete = () => goldKept || found.size === DISCOVERIES.length;
  let toastT = 0;
  function discover(id) {
    if (found.has(id)) return;
    found.add(id); save('officehog-found', found);
    const d = DISCOVERIES.find(x => x[0] === id);
    document.getElementById('toast').innerHTML = `<b>NEW DISCOVERY ${found.size}/${DISCOVERIES.length}</b><span>${d[1]}</span>`;
    document.getElementById('toast').classList.add('on'); toastT = 3.2;
    [784, 988, 1319].forEach((f, i) => g.tone(f, f, .18, 'triangle', .14, i*.09));
    if (found.size === DISCOVERIES.length && !goldKept) { keepGold(); setTimeout(() => g.say('Something golden appeared in the Lab…'), 1500); }
  }
  function journal() {
    document.getElementById('count').textContent = `${found.size} of ${DISCOVERIES.length} found`;
    document.getElementById('list').innerHTML = DISCOVERIES.map(([id, name, hint]) =>
      found.has(id) ? `<li class="got"><b>${name}</b></li>` : `<li><b>???</b> ${hint}</li>`).join('');
  }
  const label = it => !it.def.mystery || tried.has(it.type) ? it.def.label : `??? (${it.def.mystery})`;
  const markTried = type => { if (!tried.has(type)) { tried.add(type); save('officehog-tried', tried); } };

  // ----- little visual helpers -----
  const temps = []; // meshes with a lifetime
  function temp(mesh, life, update) { scene.add(mesh); temps.push({ mesh, life, max: life, update }); return mesh; }
  const glow = (color, opacity = .9) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  function beam(a, b, color) {
    const d = b.clone().sub(a), L = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, L, 6, 1, true), glow(color));
    m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0,1,0), d.normalize());
    temp(m, .22, (t, u) => { t.material.opacity = u; t.scale.x = t.scale.z = .4 + u; });
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(.035), glow(color));
      s.position.copy(b); const v = V(rand(-1,1), rand(-1,1), rand(-1,1)).multiplyScalar(1.8);
      temp(s, .45, (t, u, dt) => { t.position.addScaledVector(v, dt); t.material.opacity = u; });
    }
  }
  const muzzle = () => camera.position.clone().add(V(.24, -.2, -.75).applyQuaternion(camera.quaternion));

  // what the crosshair points at, out to a range
  function aim(range, slack = .12) {
    const eye = camera.position, dir = g.forward();
    let best = null, along = range;
    for (const foe of foes) {
      if (!foe.pose || foe.hp <= 0) continue;
      for (const [n, s] of g.HITBOX) {
        const d = foe.pose[n].clone().sub(eye), t = d.dot(dir);
        if (t < 0 || t > along) continue;
        if (d.addScaledVector(dir, -t).length() < s*foe.scale + slack && g.clear(eye, foe.pose[n])) { best = { foe, point: foe.pose[n].clone(), part: n }; along = t; }
      }
    }
    return best ?? { foe: null, point: eye.clone().addScaledVector(dir, range) };
  }

  // get someone out of their chair (or any pose) so an effect can take over
  function rouse(f) {
    if (SEATED.includes(f.state)) {
      if (!f.noChair) f.chairVel.set(Math.sin(f.homeYaw)*-2.2, 0, 0); f.chairHit = true;
      f.pos.copy(f.seat).add(V(Math.sin(f.homeYaw)*-.08, 0, 0));
    }
  }
  const resume = f => g.setPig(f, f.angry ? 'chase' : 'return');

  // ----- ice -----
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xaee6ff, transparent: true, opacity: .38, roughness: .1, flatShading: true, depthWrite: false });
  function addIce(f) {
    const box = new THREE.Box3().setFromPoints(NAMES.map(n => f.pose[n])).expandByScalar(.24*f.scale);
    f.ice = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 2, 3, 2), iceMat);
    box.getCenter(f.ice.position); box.getSize(f.ice.scale); scene.add(f.ice);
  }
  function removeIce(f) { if (f.ice) { scene.remove(f.ice); f.ice = null; } }

  // ----- balloons -----
  function addBalloons(f) {
    f.balloons = [0,1,2,3,4].map(i => {
      const o = g.prop(`balloon_${i}`);
      const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V()]), new THREE.LineBasicMaterial({ color: 0xffffff }));
      string.frustumCulled = false; scene.add(string);
      return { o, string, off: V(Math.cos(i*1.26)*.28, .62 + (i%2)*.2, Math.sin(i*1.26)*.28) };
    });
  }
  function removeBalloons(f, pop) {
    for (const b of f.balloons ?? []) {
      if (pop) { g.spark(b.o.position.clone()); }
      scene.remove(b.o); scene.remove(b.string);
    }
    f.balloons = null;
  }

  // ----- effects on a person -----
  function shrink(f) {
    if (f.state === 'frozen') return;
    f.shrinkT = 11; f.angry = true;
    if (f.state === 'sit') g.provoke(f, 'Why is everything BIG?'); else g.say('Squeak!');
    g.tone(900, 200, .5, 'sine', .25); discover('shrink');
  }
  function freeze(f) {
    if (f.state === 'frozen') return;
    if (f.immune > 0) { g.say('Still defrosting. Try again soon'); return; }
    f.angry = true; removeBalloons(f); f.doll.pins = null;
    const pose = {}; for (const n of NAMES) pose[n] = f.pose[n].clone();
    f.pose = pose; g.setPig(f, 'frozen'); addIce(f); f.flinch.set(0,0,0);
    g.tone(1500, 2400, .4, 'triangle', .15); g.noise(.3, 6000, .15); g.say('FROZEN!'); discover('freeze');
  }
  function floatAway(f) {
    if (f.state === 'float' || f.state === 'frozen') return;
    f.angry = true; rouse(f);
    if (!LIMP.includes(f.state)) g.knockdown(f, f.pose.C.clone(), V(0, .8, 0));
    g.setPig(f, 'float'); addBalloons(f);
    f.floatAt = V(clamp(f.doll.pos.C.x, -4.2, 4.2), f.doll.pos.C.y, f.doll.pos.C.z);
    f.doll.pins = [{ n: 'C', target: f.floatAt, k: .012 }];
    g.tone(200, 700, .8, 'sine', .2); g.say('Wheee!'); discover('balloons');
  }

  // ----- throwables with a trick -----
  let disco = null, swarm = null;
  const traps = [];
  function startDisco(at) {
    stopDisco();
    const zone = at.z > 4.57 ? 8 : 0;
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(.3, 1), new THREE.MeshStandardMaterial({ color: 0xdfe8ff, metalness: .7, roughness: .2, flatShading: true, emissive: 0x333355 }));
    ball.position.set(clamp(at.x, -3, 3), 2.75, zone); scene.add(ball);
    const lights = [0xff3dbb, 0x3dd8ff, 0x7dff3d].map(c => { const l = new THREE.PointLight(c, 9, 7, 1.6); scene.add(l); return l; });
    const spots = Array.from({ length: 36 }, (_, i) => { const m = new THREE.Mesh(new THREE.CircleGeometry(.14, 6), glow([0xff3dbb, 0x3dd8ff, 0xfff23d][i%3], .55)); m.rotation.x = -Math.PI/2; scene.add(m); return m; });
    disco = { t: 8, beat: 0, ball, lights, spots, zone };
    g.say('DISCO TIME!');
  }
  function stopDisco() {
    if (!disco) return;
    [disco.ball, ...disco.lights, ...disco.spots].forEach(o => scene.remove(o)); disco = null;
    for (const f of foes) if (f.state === 'dance') resume(f);
  }
  function startBees(at) {
    stopBees();
    const bees = Array.from({ length: 34 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(.028), new THREE.MeshBasicMaterial({ color: i%3 ? 0xffd21f : 0x1a1a1a }));
      m.position.copy(at); scene.add(m); return { m, phase: rand(0, 9), r: rand(.18, .55) };
    });
    swarm = { t: 9, at: at.clone().setY(Math.max(at.y, 1)), bees, sting: 0, buzz: 0 };
  }
  function stopBees() {
    if (!swarm) return;
    swarm.bees.forEach(b => scene.remove(b.m)); swarm = null;
    for (const f of foes) if (f.state === 'panic') resume(f);
  }
  let storm = 0, stormDrop = 0;
  const rain = [];

  function splat(at) {
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(.025,.06), 0), new THREE.MeshStandardMaterial({ color: 0xfff3d6, flatShading: true }));
      m.position.copy(at); const v = V(rand(-1.6,1.6), rand(0,2.4), rand(-1.6,1.6));
      temp(m, 1.1, (t, u, dt) => { v.y -= 8*dt*G.value; t.position.addScaledVector(v, dt); if (t.position.y < .02) { t.position.y = .02; v.set(0,0,0); t.scale.y = .2; } });
    }
    g.noise(.15, 1200, .4);
  }

  // called when a special item first hits a person (who) or the scenery (who = null); returns true if used up
  function impact(it, who) {
    const at = it.obj.position.clone(), f = who?.foe;
    switch (it.def.special) {
      case 'disco': startDisco(at); if (foes.some(x => x.hp > 0)) discover('disco'); return true;
      case 'bees': g.SFX.smash(); g.burst('shard', at, 6, 1.8); startBees(at); return true;
      case 'pie':
        splat(at);
        if (f && f.hp > 0 && !LIMP.includes(f.state) && f.state !== 'frozen') {
          rouse(f); f.angry = true; g.setPig(f, 'blind'); f.wander = rand(0, 6);
          f.cream = g.prop('pie'); f.cream.scale.set(1.05, .8, 1.05); g.say('I CAN\'T SEE!'); discover('pie');
        }
        return true;
      case 'snack':
        if (calm(at, f)) return true;
        if (f === pig) g.say('I am NOT a monkey!');
        return false;
      case 'snooze':
        if (snooze(at, f)) return true;
        return false;
      case 'storm':
        storm = 5; stormDrop = 0; g.say('CHICKEN STORM!'); g.SFX.win(); return true;
      default: return false;
    }
  }
  // a gorilla pinned to the floor tucks in to a banana anyway
  function feed(f) {
    if (f !== ape || ape.hp <= 0) return false;
    if (ape.state === 'pinned') { ape.snack ??= g.prop('bananas'); ape.munch = 7; ape.angry = false; g.say('Ooh… bananas!'); discover('bananabum'); return true; }
    return calm(ape.pos, ape);
  }
  function calm(at, hit) {
    if (ape.state === 'pinned') { if (hit !== ape && Math.hypot(at.x - ape.pos.x, at.z - ape.pos.z) > 1.5) return false; return feed(ape); }
    if (ape.hp <= 0 || !ape.angry || LIMP.includes(ape.state) || ape.state === 'frozen' || ape.state === 'eat') return false;
    if (hit !== ape && Math.hypot(at.x - ape.pos.x, at.z - ape.pos.z) > 1.5) return false;
    rouse(ape); ape.angry = false; g.setPig(ape, 'eat');
    ape.snack = g.prop('bananas'); g.say('Ooh… bananas!'); discover('peace');
    return true;
  }
  // a pillow for the man: he yawns, stretches and goes back to sleep at his desk
  function snooze(at, hit) {
    const man = foes.find(f => f.id === 'man');
    if (man.hp <= 0 || !man.angry || LIMP.includes(man.state) || man.state === 'frozen' || man.state === 'yawn') return false;
    if (hit !== man && Math.hypot(at.x - man.pos.x, at.z - man.pos.z) > 1.5) return false;
    rouse(man); man.angry = false; g.setPig(man, 'yawn'); g.say('Ooh… a pillow… *yawn*'); discover('sleepy');
    return true;
  }
  const parp = () => { g.tone(95, 55, .55, 'sawtooth', .3); g.tone(130, 70, .35, 'square', .1, .06); g.noise(.45, 260, .3); };
  // special items that stay where they land
  function landed(it) {
    if (it.def.special === 'snooze') snooze(it.obj.position, null);
    if (it.def.special === 'peel' || it.def.special === 'whoopee') {
      it.state = 'trap'; it.t = 0; it.vel.set(0,0,0);
      it.obj.position.y = .035; it.obj.rotation.set(0, it.obj.rotation.y, 0); traps.push(it); return true;
    }
    if (it.def.special === 'snack') calm(it.obj.position, null);
    return false;
  }

  // ----- gadgets in your hands -----
  let using = null, grabbed = null, cool = 0, windSound = 0;
  function press(it) {
    markTried(it.type);
    const def = it.def;
    if (def.mode === 'hold') {
      using = it;
      if (it.type === 'grav_gun') {
        const hit = aim(8, .3);
        const f = hit.foe;
        if (!f || f.state === 'frozen') { g.tone(180, 120, .15, 'square', .12); return; }
        f.angry = true; rouse(f); removeBalloons(f);
        if (!LIMP.includes(f.state)) g.knockdown(f, hit.point, V(0, .5, 0));
        g.setPig(f, 'grabbed'); grabbed = f;
        f.holdAt = f.doll.pos.C.clone(); f.doll.pins = [{ n: 'C', target: f.holdAt, k: .05 }];
        g.tone(300, 900, .3, 'sawtooth', .14); discover('gravity');
      }
      return;
    }
    if (cool > 0) return;
    cool = def.cooldown; player.kick = 1;
    const hit = aim(10);
    const color = { shrink_ray: 0xc76bff, freeze_ray: 0x8fe0ff, balloon_gun: 0xff8fc0 }[it.type];
    beam(muzzle(), hit.point, color);
    g.tone(it.type === 'freeze_ray' ? 1800 : 700, 200, .22, 'sawtooth', .13);
    if (!hit.foe) return;
    g.game.hitMark = .18;
    ({ shrink_ray: shrink, freeze_ray: freeze, balloon_gun: floatAway })[it.type](hit.foe);
  }
  function release() {
    if (grabbed) {
      const f = grabbed; grabbed = null;
      if (f.state === 'grabbed') {
        const v = g.forward().multiplyScalar(10.5); v.y += 1.4;
        f.doll.pins = null;
        for (const n of NAMES) f.doll.prev[n].copy(f.doll.pos[n]).addScaledVector(v, -1/120);
        g.setPig(f, 'ragdoll'); f.flung = { speed: 10, time: 2 }; g.SFX.whoosh(); f.scream();
      }
    }
    using = null;
  }
  const holdingBlower = () => using?.type === 'leaf_blower' && player.held === using;
  function blow(dt) {
    const eye = camera.position, dir = g.forward(), flat = V(dir.x, 0, dir.z).normalize();
    if ((windSound -= dt) <= 0) { g.noise(.16, 700, .22); windSound = .12; }
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(.012, .012, .22), glow(0xffffff, .5));
      m.position.copy(muzzle()); const v = dir.clone().add(V(rand(-.22,.22), rand(-.16,.16), rand(-.22,.22))).multiplyScalar(9);
      m.quaternion.setFromUnitVectors(V(0,0,1), v.clone().normalize());
      temp(m, .4, (t, u, d) => { t.position.addScaledVector(v, d); t.material.opacity = u*.6; });
    }
    for (const f of foes) {
      if (!f.pose || f.state === 'frozen') continue;
      const d = f.pose.W.clone().sub(eye), L = d.length();
      if (L > 5 || d.normalize().dot(dir) < .88 || !g.clear(eye, f.pose.W)) continue;
      if (LIMP.includes(f.state)) {
        for (const n of NAMES) f.doll.prev[n].addScaledVector(dir, -24*dt/120);
        continue;
      }
      f.angry = true; f.windT += dt*2;
      if (!SEATED.includes(f.state)) { f.pos.addScaledVector(flat, 3.4*dt); g.world.walk(f.pos, .38*f.scale); }
      if (f.windT > (SEATED.includes(f.state) ? .7 : 1.5) || f.scale < .7) {
        f.windT = 0; discover('wind');
        g.hurtPig(f, 3, 5, f.pose.C.clone(), flat.clone().setY(.45), 6);
      }
    }
    for (const dbg of g.debris) dbg.v.addScaledVector(dir, 14*dt);
  }

  // ----- the button -----
  const cap = g.prop('button_cap', .2, .945, 8);
  const BUTTON = V(.2, 1.05, 8);
  let moon = 0;
  const lookingAtButton = () => {
    const d = BUTTON.clone().sub(camera.position), L = d.length();
    return L < 2.3 && d.normalize().dot(g.forward()) > .95;
  };
  function pressButton() {
    if (moon > 0) return;
    moon = 15; G.value = .16; cap.position.y = .90;
    g.tone(90, 600, 1.2, 'sine', .3); g.say('MOON MODE!'); discover('moon');
    for (const f of foes) {
      if (!f.pose || f.hp <= 0 || f.state === 'frozen' || f.state === 'float') continue;
      rouse(f);
      if (!LIMP.includes(f.state)) g.knockdown(f, f.pose.anL.clone(), V(rand(-.5,.5), 2.6, rand(-.5,.5)));
      else f.doll.push(f.doll.pos.P, V(0, 2.4, 0), 2);
    }
  }

  // ----- golden reward -----
  let golden = null;

  // ----- per-person timers -----
  function resetFoe(f) {
    removeIce(f); removeBalloons(f);
    if (f.cream) scene.remove(f.cream); if (f.snack) scene.remove(f.snack);
    Object.assign(f, { scale: 1, shrinkT: 0, immune: 0, windT: 0, cream: null, snack: null, flung: null, wander: 0 });
    f.body.scale = 1; f.doll.scale = 1; f.doll.pins = null;
  }
  function tick(f, dt) {
    f.immune -= dt; f.windT = Math.max(0, f.windT - dt);
    if (f.state !== 'frozen') f.shrinkT -= dt;
    const want = f.shrinkT > 0 ? .45 : 1;
    if (Math.abs(f.scale - want) > .002) f.scale += (want - f.scale)*Math.min(1, dt*7); else f.scale = want;
    f.body.scale = f.scale; f.doll.scale = f.scale;
    if (f.state !== 'frozen') removeIce(f);
    if (f.state !== 'float') removeBalloons(f);
    if (!['float', 'grabbed', 'carried'].includes(f.state)) f.doll.pins = null;
    if (f.state !== 'blind' && f.cream) { scene.remove(f.cream); f.cream = null; }
    if (!(f.state === 'eat' || (f.state === 'pinned' && f.munch > 0)) && f.snack) { scene.remove(f.snack); f.snack = null; }
    if (disco && f.hp > 0 && f.pose && f.state !== 'dance' && (FREE.includes(f.state) || f.state === 'sit')
        && !['eat', 'gloat'].includes(f.state)) { rouse(f); g.setPig(f, 'dance'); }
  }

  // poses and behaviour for the states that only the Lab can cause; returns a local pose, or null
  function act(f, dt) {
    const isApe = f === ape, rig = f.rig;
    const mk = o => makePose({ rig, ...o });
    switch (f.state) {
      case 'frozen':
        if (f.t > 4.5) {
          removeIce(f); f.immune = 6; g.burst('shard_ice', f.pose.C, 10, 1.6);
          f.from = {}; for (const n of NAMES) f.from[n] = f.pose[n].clone();
          rouse(f); f.pos.set(f.pose.P.x, 0, f.pose.P.z); g.world.walk(f.pos, .38); g.setPig(f, 'getup');
        }
        return null;
      case 'float':
        f.floatAt.y = Math.min(2.62, f.floatAt.y + dt*.75);
        f.floatAt.x += Math.sin(f.t*1.4)*dt*.3;
        f.doll.step(dt, g.world); f.pose = f.doll.pos;
        for (const b of f.balloons ?? []) {
          const want = f.pose.C.clone().add(b.off); want.y = Math.min(want.y, 3.0);
          b.o.position.lerp(want, Math.min(1, dt*8));
          b.string.geometry.setFromPoints([f.pose.C, b.o.position]);
        }
        if (f.t > 5.5) {
          removeBalloons(f, true); f.doll.pins = null; g.setPig(f, 'ragdoll'); f.flung = { fall: true, time: 3 };
          g.noise(.12, 4000, .5); g.say('POP!');
        }
        return null;
      case 'grabbed': {
        const reach = 2.4, p = camera.position.clone().addScaledVector(g.forward(), reach);
        p.y = clamp(p.y, .4, 2.6); p.x = clamp(p.x, -4.6, 4.6); p.z = clamp(p.z, -4.1, 11.1);
        f.holdAt.lerp(p, Math.min(1, dt*9));
        f.doll.step(dt, g.world); f.pose = f.doll.pos;
        if (Math.random() < dt*9) g.spark(f.pose.C.clone().add(V(rand(-.3,.3), rand(-.3,.3), rand(-.3,.3))));
        if (grabbed !== f || f.t > 6) { if (grabbed === f) release(); else { f.doll.pins = null; g.setPig(f, 'ragdoll'); } }
        return null;
      }
      case 'dance': {
        const b = f.t*8.2, s = Math.sin(b), up = Math.sin(b*.5) > 0;
        f.yaw += dt*(Math.sin(f.t*1.7) > .55 ? 7 : 0);
        return mk({ hipY: .83 + Math.abs(s)*.07, lean: .02, twist: Math.sin(b*.5)*.35, headPitch: s*.18,
          hands: { L: up ? V(.55, 1.85 + s*.1, .15) : V(.3, .95, .3), R: up ? V(-.3, .95, .3) : V(-.55, 1.85 - s*.1, .15) },
          feet: { L: V(.24 + s*.07, .17 + Math.max(0, s)*.14, 0), R: V(-.24 + s*.07, .17 + Math.max(0, -s)*.14, 0) } });
      }
      case 'panic': {
        f.wander += dt*(2.2 + Math.sin(f.t*3)*2);
        f.pos.x += Math.sin(f.wander)*2.4*dt; f.pos.z += Math.cos(f.wander)*2.4*dt; g.world.walk(f.pos, .38*f.scale);
        f.yaw = f.wander; const s = Math.sin(f.t*15), c = Math.cos(f.t*19);
        return mk({ hipY: .85, lean: .18, headPitch: c*.25,
          hands: { L: V(.4 + c*.25, 1.55 + s*.35, .25), R: V(-.4 + s*.25, 1.55 + c*.35, .25) },
          feet: { L: V(.2, .17 + Math.max(0, s)*.22, s*.2), R: V(-.2, .17 + Math.max(0, -s)*.22, -s*.2) } });
      }
      case 'blind': {
        f.wander += Math.sin(f.t*2.3)*dt*2.2;
        const before = f.pos.clone();
        f.pos.x += Math.sin(f.wander)*.7*dt; f.pos.z += Math.cos(f.wander)*.7*dt;
        const aimAt = f.pos.clone(); g.world.walk(f.pos, .38*f.scale);
        if (aimAt.distanceTo(f.pos) > .004) f.wander += 2.4;
        f.yaw = f.wander; const s = Math.sin(f.t*5);
        if (f.t > 5) resume(f);
        const wipe = f.t % 1.6 < .8;
        return mk({ hipY: .85, lean: .12, headPitch: -.1, hands: { L: wipe ? V(.12, 1.52 + s*.06, .32) : V(.38, 1.2, .62), R: V(-.3 - s*.1, 1.25, .62) },
          feet: { L: V(.22, .17 + Math.max(0, s)*.1, s*.15), R: V(-.22, .17 + Math.max(0, -s)*.1, -s*.15) } });
      }
      case 'eat': {
        const chew = Math.sin(f.t*11)*.04;
        if (f.t > 3.6) { g.setPig(f, 'return'); if (pig.hp <= 0) g.checkWin(); }
        return mk({ hipY: .62, lean: .12, headPitch: .12 + chew, rawHands: true, hands: { L: V(.2, 1.0 + chew, .48), R: V(-.14, 1.2 + chew*2, .40) },
          feet: { L: V(.34, .17, .30), R: V(-.34, .17, .30) }, kneePole: V(.5, .4, 1) });
      }
      default: return null;
    }
  }

  // a flung or dropped body takes a knock when it stops suddenly
  function impacts(f, dt) {
    const fl = f.flung;
    if (!fl) return;
    if (f.state !== 'ragdoll' || (fl.time -= dt) <= 0) { f.flung = null; return; }
    const speed = f.doll.pos.C.distanceTo(f.doll.prev.C)*120;
    const hit = fl.fall ? f.doll.pos.P.y < .45*f.scale + .1 : fl.speed - speed > 2.6;
    fl.speed = speed;
    if (!hit) return;
    f.flung = null; g.SFX.thud(); player.shake = Math.max(player.shake, .12);
    if (!fl.fall) discover('pinball');
    g.hurtPig(f, 30, 0, f.doll.pos.C.clone(), V(0, .2, 0), .3);   // already limp, so this lands at reduced strength
  }

  // ----- everything else, once a frame -----
  function update(dt) {
    cool -= dt; player.kick = Math.max(0, (player.kick ?? 0) - dt*5);
    if (toastT > 0 && (toastT -= dt) <= 0) document.getElementById('toast').classList.remove('on');
    if (using && (player.held !== using || g.game.mode !== 'play')) release();
    if (holdingBlower()) blow(dt);
    for (const f of foes) {
      impacts(f, dt);
      if (!f.pose) continue;
      if (f.ice) { const box = new THREE.Box3().setFromPoints(NAMES.map(n => f.pose[n])).expandByScalar(.24*f.scale); box.getCenter(f.ice.position); box.getSize(f.ice.scale); }
      if (f.cream) { f.cream.position.copy(f.pose.H).add(V(0, -.01, .24*f.scale).applyQuaternion(f.body.headQ)); f.cream.quaternion.copy(f.body.headQ); f.cream.rotateX(Math.PI/2); f.cream.scale.setScalar(f.scale); }
      if (f.snack) f.snack.position.copy(f.pose.wrR).add(V(0, .08, 0));
      // tiny people can be trodden on
      if (f.scale < .65 && FREE.includes(f.state) && g.game.mode === 'play' && Math.hypot(player.pos.x - f.pos.x, player.pos.z - f.pos.z) < .5) {
        discover('stomp'); g.say('STOMP!'); g.hurtPig(f, 9, 5, f.pose.H.clone(), V(f.pos.x - player.pos.x, .9, f.pos.z - player.pos.z), 4);
      }
    }
    for (let i = traps.length - 1; i >= 0; i--) {
      const it = traps[i];
      if (it.state !== 'trap') { traps.splice(i, 1); continue; }
      it.t += dt;
      const used = () => { traps.splice(i, 1); it.state = 'gone'; it.t = 0; it.obj.visible = false; };
      const f = foes.find(f => f.hp > 0 && FREE.includes(f.state) && Math.hypot(f.pos.x - it.obj.position.x, f.pos.z - it.obj.position.z) < .5);
      const cushion = it.def.special === 'whoopee';
      const stuck = cushion ? foes.find(o => o.hp > 0 && o.state === 'pinned' && Math.hypot(o.pos.x - it.obj.position.x, o.pos.z - it.obj.position.z) < .75) : null;
      if (stuck) { // they land on it, bounce, and the stick goes boing
        used(); discover('whoopee'); parp(); g.say('PBBBBBBBT!'); stuck.pos.y = .35; stuck.wob = 1; g.jolt(stuck, 1.3); g.hurtPig(stuck, 2, 0, stuck.pose.B.clone(), V(0, 1, 0), 1); g.tone(250, 700, .4, 'sine', .15, .1);
      } else if (f && cushion) {
        used(); discover('whoopee'); g.say('PBBBBBBT! Not me!'); parp();
        f.angry = true; f.cooldown = Math.max(f.cooldown, 2.5);
        g.hurtPig(f, 3, .9, f.pose.H.clone(), V(0, 1, 0), 2.2);
      } else if (f) {
        used(); discover('slip'); g.say('WHOOPS!'); g.tone(500, 1400, .3, 'sine', .2);
        const back = V(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
        f.angry = true; g.hurtPig(f, 10, 5, f.pose.H.clone(), back.clone().setY(.2), 3.5);
        if (f.state === 'ragdoll') f.doll.push(f.doll.pos.anL, back.multiplyScalar(-4).setY(2.5), .3);
      } else if (it.t > 1 && g.game.mode === 'play' && Math.hypot(player.pos.x - it.obj.position.x, player.pos.z - it.obj.position.z) < .3) {
        if (cushion) { used(); discover('whoopee'); parp(); g.say('PBBBBBT! Oh no.'); player.shake = Math.max(player.shake, .1); continue; }
        used(); discover('owngoal'); player.slip = 1.5; g.hurtPlayer(4, g.forward().setY(0).normalize(), 3); g.say('You slipped!');
      } else if (it.t > 40) { traps.splice(i, 1); g.resetItem(it); }
    }
    if (disco) {
      disco.t -= dt; disco.ball.rotation.y += dt*2.5;
      const t = g.game.time;
      disco.lights.forEach((l, i) => l.position.set(Math.cos(t*2.6 + i*2.1)*2.4, 2.4, disco.zone + Math.sin(t*2.6 + i*2.1)*2.4));
      disco.spots.forEach((s, i) => { const a = i*2.4 + t*(i%2 ? 1.4 : -1.1), r = .5 + (i%7)*.55; s.position.set(clamp(disco.ball.position.x + Math.cos(a)*r, -4.8, 4.8), .006 + i*.0001, clamp(disco.zone + Math.sin(a)*r, disco.zone > 4 ? 4.8 : -4.3, disco.zone > 4 ? 11.2 : 4.3)); });
      if ((disco.beat -= dt) <= 0) {
        disco.beat = .23; const n = Math.round((8 - disco.t)/.23);
        g.tone(n%2 ? 90 : 140, 45, .12, 'sine', .3); g.tone([392,494,587,494,440,523,659,523][n%8], [392,494,587,494,440,523,659,523][n%8], .1, 'square', .05);
        if (n%2) g.noise(.04, 7000, .12);
      }
      if (disco.t <= 0) stopDisco();
    }
    if (swarm) {
      swarm.t -= dt;
      let target = null, near = 7;
      for (const f of foes) if (f.pose && f.hp > 0 && f.state !== 'frozen') { const d = f.pose.H.distanceTo(swarm.at); if (d < near && g.clear(swarm.at, f.pose.H)) { near = d; target = f; } }
      const goal = target ? target.pose.H : camera.position;
      const step = goal.clone().sub(swarm.at); if (step.length() > .05) swarm.at.addScaledVector(step.normalize(), 3.2*dt);
      const t = g.game.time;
      for (const b of swarm.bees) b.m.position.set(swarm.at.x + Math.sin(t*9 + b.phase)*b.r, swarm.at.y + Math.sin(t*13 + b.phase*2)*b.r*.7, swarm.at.z + Math.cos(t*11 + b.phase)*b.r);
      if ((swarm.buzz -= dt) <= 0) { swarm.buzz = .1; g.tone(rand(190,240), rand(190,240), .11, 'sawtooth', .035); }
      swarm.sting -= dt;
      if (swarm.at.distanceTo(goal) < .8) {
        if (target) {
          if (!LIMP.includes(target.state) && target.state !== 'panic') { rouse(target); target.angry = true; target.wander = rand(0, 6); g.setPig(target, 'panic'); g.say('NOT THE BEES!'); discover('bees'); }
          if (swarm.sting <= 0) { swarm.sting = .7; if (target.hp > 3) { target.hp -= 3; target.cry(); } }
        } else if (swarm.sting <= 0) { swarm.sting = .8; g.hurtPlayer(3, V(), 0); g.say('The bees like you too!'); }
      }
      for (const f of foes) if (f.state === 'panic' && f !== target) resume(f);
      if (swarm.t <= 0) stopBees();
    }
    if (storm > 0) {
      storm -= dt; stormDrop -= dt;
      if (stormDrop <= 0) {
        stormDrop = .07;
        const alive = foes.filter(f => f.pose && f.hp > 0);
        const over = alive.length && Math.random() < .6 ? alive[Math.floor(Math.random()*alive.length)].pose.C : null;
        const o = g.prop('chicken', over ? over.x + rand(-.4,.4) : rand(-4.5,4.5), 3.0, over ? over.z + rand(-.4,.4) : rand(-4,11), rand(0,6));
        rain.push({ o, v: V(rand(-.5,.5), rand(-3,-1), rand(-.5,.5)), life: 4, hit: false });
        if (Math.random() < .4) g.SFX.squeak();
      }
    }
    for (let i = rain.length - 1; i >= 0; i--) {
      const c = rain[i]; c.life -= dt; c.v.y -= 8*dt*G.value; c.o.position.addScaledVector(c.v, dt); c.o.rotation.x += dt*5;
      if (c.o.position.y < .12) { c.o.position.y = .12; c.v.y = Math.abs(c.v.y)*.6; c.v.multiplyScalar(.85); }
      if (!c.hit) { const h = g.touching(c.o.position, .12); if (h) { c.hit = true; c.v.y = 2; g.hurtPig(h.foe, 6, .6, c.o.position.clone(), V(rand(-1,1), .2, rand(-1,1)), 3); } }
      if (c.life <= 0) { scene.remove(c.o); rain.splice(i, 1); }
    }
    if (moon > 0 && (moon -= dt) <= 0) { G.value = 1; cap.position.y = .945; g.say('Gravity restored'); }
    scene.background.set(moon > 0 ? 0x1a1440 : 0x9ed3f0);
    for (let i = temps.length - 1; i >= 0; i--) {
      const t = temps[i]; t.life -= dt;
      if (t.life <= 0) { scene.remove(t.mesh); temps.splice(i, 1); } else t.update(t.mesh, t.life/t.max, dt);
    }
    if (golden) golden.obj.visible = complete() && golden.state !== 'gone';
    if (golden && golden.state === 'home') golden.obj.rotation.y += dt;
  }

  function reset() {
    stopDisco(); stopBees(); using = null; grabbed = null; cool = 0; storm = 0; moon = 0; G.value = 1; cap.position.y = .945;
    traps.length = 0; temps.forEach(t => scene.remove(t.mesh)); temps.length = 0;
    rain.forEach(c => scene.remove(c.o)); rain.length = 0;
    foes.forEach(resetFoe); player.slip = 0; player.kick = 0;
    document.getElementById('toast').classList.remove('on'); toastT = 0;
  }

  return { attach: game => { g.game = game; }, found, discover, journal, label, markTried, press, release, impact, landed, feed, tick, act, update, reset, resetFoe, rouse,
    lookingAtButton, pressButton, removeIce, setGolden: it => { golden = it; }, complete, shrink, freeze, floatAway, disco: () => !!disco,
    moon: () => moon > 0 };
}
