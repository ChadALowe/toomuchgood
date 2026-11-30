// The office can be smashed up. Every breakable has a box, a number of hits and a price for the damage bill.
import * as THREE from 'three';
import { LIMP } from './lab.js';

export function createOffice(g) {
  const { scene, V, clamp, rand, player, foes, prop } = g;
  const things = [];
  let bill = 0, broken = 0;
  const bits = [];   // loose paper, glass and water
  const anims = [];  // things in the middle of falling over

  // ----- shared little shapes -----
  const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .7, flatShading: true, ...extra });
  const paperMat = flat(0xf7f5ee, { side: THREE.DoubleSide }), glassMat = flat(0xbfe4ff, { transparent: true, opacity: .75, roughness: .1, side: THREE.DoubleSide });
  const waterMat = flat(0x6cc4f5, { transparent: true, opacity: .7, roughness: .1 }), soilMat = flat(0x3b2a1e), leafMat = flat(0x3f7f3f, { side: THREE.DoubleSide });
  const potMat = flat(0xb9623f), mugMat = flat(0xc8433c);
  const sheetGeo = new THREE.PlaneGeometry(.2, .27), dropGeo = new THREE.IcosahedronGeometry(.028, 0);
  const chipGeo = new THREE.BufferGeometry().setFromPoints([V(-.05, -.03, 0), V(.06, -.01, 0), V(-.01, .06, 0)]); chipGeo.computeVertexNormals();
  const leafGeo = new THREE.ConeGeometry(.035, .18, 4);

  function throwBits(kind, at, n, speed, push = V()) {
    const [geo, mat] = { paper: [sheetGeo, paperMat], glass: [chipGeo, glassMat], water: [dropGeo, waterMat], soil: [dropGeo, soilMat],
      leaf: [leafGeo, leafMat], pot: [chipGeo, potMat], mug: [chipGeo, mugMat] }[kind];
    for (let i = 0; i < n; i++) {
      if (bits.length > 260) scene.remove(bits.shift().m);
      const m = new THREE.Mesh(geo, mat); m.position.copy(at).add(V(rand(-.12, .12), rand(-.1, .15), rand(-.12, .12)));
      m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6)); m.scale.setScalar(rand(.7, 1.4)); scene.add(m);
      bits.push({ m, kind, v: V(rand(-1, 1), rand(.1, 1.6), rand(-1, 1)).multiplyScalar(speed).addScaledVector(push, .25),
        spin: V(rand(-8, 8), rand(-8, 8), rand(-8, 8)), life: kind === 'water' ? rand(.8, 1.6) : kind === 'paper' ? rand(16, 24) : rand(5, 9), flutter: rand(0, 9) });
    }
  }
  const canvasPlane = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256*h/w);
    draw(c.getContext('2d'), c.width, c.height);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  };
  function cracks(x, W, H, cx, cy, arms) {
    x.strokeStyle = '#ffffff'; x.lineCap = 'round';
    const rim = [];
    for (let i = 0; i < arms; i++) {
      let a = i/arms*Math.PI*2 + rand(-.2, .2), px = cx, py = cy;
      x.lineWidth = 2.5; x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 5; k++) { a += rand(-.35, .35); px += Math.cos(a)*W*.13; py += Math.sin(a)*W*.13; x.lineTo(px, py); if (k === 0) rim.push([px, py]); }
      x.stroke();
    }
    x.lineWidth = 1.5; x.beginPath(); rim.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath(); x.stroke();
  }

  // ----- registering things -----
  function add(kind, centre, size, o) {
    const box = new THREE.Box3().setFromCenterAndSize(centre, size);
    const t = { kind, centre, box, hits: o.hits ?? 1, left: o.hits ?? 1, cost: o.cost, onHit: o.onHit, onBreak: o.onBreak, restore: o.restore, cool: 0 };
    things.push(t); return t;
  }

  function damage(t, push) {
    if (t.left <= 0 || t.cool > 0) return false;
    t.cool = .25; t.left--;
    if (t.left > 0) { t.onHit?.(t, push); pay(Math.round(t.cost*.2)); }
    else {
      t.onBreak(t, push); pay(t.cost); broken++;
      if (broken === 10) g.discover('redecorate');
      if (t.kind === 'window') g.discover('window');
    }
    return true;
  }
  function pay(n) { bill += n; }

  // something solid moving through a point
  function strike(p, r, speed, push = V()) {
    if (speed < 2) return false;
    let any = false;
    for (const t of things) if (t.left > 0 && t.cool <= 0 && t.box.distanceToPoint(p) < r) any = damage(t, push) || any;
    return any;
  }
  // a swung weapon: the first thing along your line of sight
  function swing(eye, dir, reach) {
    for (let d = .35; d <= reach; d += .1) {
      const p = eye.clone().addScaledVector(dir, d);
      const t = things.find(t => t.left > 0 && t.box.distanceToPoint(p) < .08);
      if (t && g.clear(eye, p)) return damage(t, dir.clone().multiplyScalar(5));
    }
    return false;
  }
  function blast(at, R) {
    for (const t of things) if (t.box.distanceToPoint(at) < R && g.clear(at, t.centre)) damage(t, t.centre.clone().sub(at).setLength(4));
  }

  // ----- monitors -----
  function monitor(obj) {
    const home = { p: obj.position.clone(), q: obj.quaternion.clone() };
    let face = null, smoke = 0;
    add('monitor', home.p.clone().add(V(0, .31, 0)), V(.42, .42, .5), {
      cost: 240,
      onBreak: (t, push) => {
        face = canvasPlane(.61, .35, (x, W, H) => { x.fillStyle = '#0b0d12'; x.fillRect(0, 0, W, H); cracks(x, W, H, W*rand(.3, .7), H*rand(.3, .7), 11); });
        face.position.set(0, .31, -.001); obj.add(face);
        throwBits('glass', t.centre, 12, 1.5, push); for (let i = 0; i < 3; i++) g.spark(t.centre.clone().add(V(rand(-.2, .2), rand(-.1, .2), rand(-.2, .2))));
        g.SFX.smash(); g.tone(1400, 60, .4, 'sawtooth', .12);
        anims.push({ t: 0, dur: .45, run: u => { obj.quaternion.copy(home.q); obj.rotateX(-1.42*u*u); obj.position.y = home.p.y + .03*u; } });
        smoke = 4; t.fizz = () => { if ((smoke -= .35) > 0) g.spark(t.centre.clone().add(V(rand(-.15, .15), -.2, rand(-.15, .15)))); };
      },
      restore: t => { if (face) obj.remove(face); face = null; obj.position.copy(home.p); obj.quaternion.copy(home.q); t.fizz = null; },
    });
  }

  // ----- windows: crack, then shatter -----
  function windowAt(x, y, z) {
    let pane = null;
    const show = broken => {
      if (pane) scene.remove(pane);
      pane = canvasPlane(1.56, 1.11, (c, W, H) => {
        if (!broken) { cracks(c, W, H, W*rand(.3, .7), H*rand(.3, .7), 9); return; }
        const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#6db8ee'); sky.addColorStop(1, '#d8f0fd'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
        c.fillStyle = '#8c9bb0'; for (let i = 0; i < 9; i++) { const h = rand(.12, .38)*H; c.fillRect(i*W/9, H - h, W/9 - 3, h); }
        c.fillStyle = '#cfeaffcc'; c.strokeStyle = '#ffffff'; c.lineWidth = 2; // jagged glass left in the frame
        const tooth = (ax, ay, bx, by, cx, cy) => { c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(cx, cy); c.closePath(); c.fill(); c.stroke(); };
        for (let i = 0; i < 7; i++) { const a = i*W/7, b = a + W/7; tooth(a, 0, b, 0, rand(a, b), rand(.06, .3)*H); tooth(a, H, b, H, rand(a, b), H - rand(.05, .24)*H); }
        for (let i = 0; i < 4; i++) { const a = i*H/4, b = a + H/4; tooth(0, a, 0, b, rand(.03, .16)*W, rand(a, b)); tooth(W, a, W, b, W - rand(.03, .16)*W, rand(a, b)); }
      });
      pane.position.set(x, y, z); scene.add(pane);
    };
    add('window', V(x, y, z), V(1.6, 1.15, .14), {
      hits: 2, cost: 380,
      onHit: () => { show(false); g.noise(.12, 6000, .3); g.tone(2200, 1500, .12, 'triangle', .1); },
      onBreak: t => { show(true); throwBits('glass', t.centre.clone().add(V(0, 0, .12)), 34, 1.4, V(0, 0, 3)); g.SFX.smash(); g.noise(.5, 7000, .35); g.say('CRASH!'); },
      restore: () => { if (pane) scene.remove(pane); pane = null; },
    });
  }

  // ----- wall clock -----
  function clock(obj) {
    const home = obj.position.clone(); let fall = null;
    add('clock', home.clone(), V(.56, .56, .18), {
      cost: 35,
      onBreak: () => {
        g.SFX.clang(); fall = { v: 0, z: 0, done: false };
        anims.push({ t: 0, dur: 4, run: (u, dt) => {
          if (fall.done) return;
          fall.v -= 9.8*g.G.value*dt; obj.position.y += fall.v*dt; obj.position.z = Math.min(home.z + .3, obj.position.z + .5*dt); obj.rotation.z += 5*dt;
          if (obj.position.y < .27) { obj.position.y = .27; if (fall.v < -1.5) { fall.v *= -.35; g.SFX.clang(); } else { fall.done = true; obj.rotation.x = -.3; } }
        } });
      },
      restore: () => { obj.position.copy(home); obj.rotation.set(0, 0, 0); },
    });
  }

  // ----- water cooler -----
  function cooler(obj) {
    const home = { p: obj.position.clone(), q: obj.quaternion.clone() }; let gush = 0;
    add('cooler', home.p.clone().add(V(0, .75, 0)), V(.54, 1.45, .54), {
      hits: 2, cost: 160,
      onHit: t => { throwBits('water', t.centre.clone().add(V(.2, .3, .2)), 16, 1.4, V(2, 0, 2)); g.SFX.thud(); g.noise(.3, 900, .3);
        anims.push({ t: 0, dur: .6, run: u => { obj.quaternion.copy(home.q); obj.rotateZ(Math.sin(u*14)*.09*(1 - u)); } }); },
      onBreak: () => {
        g.SFX.thud(); g.noise(1.4, 1100, .35); g.say('SPLOOSH!'); gush = 1.6;
        const axis = V(1, 0, -.8).normalize(); // topples into the room
        anims.push({ t: 0, dur: 1.6, run: (u, dt) => {
          const k = Math.min(1, u*3.2);
          obj.quaternion.copy(home.q); obj.rotateOnWorldAxis(axis, 1.46*k*k); obj.position.y = home.p.y + .19*k;
          if (k >= 1 && gush > 0) {
            gush -= dt; throwBits('water', home.p.clone().add(V(.95, .25, .85)), 2, 1.1, V(3, 0, 3));
            if (Math.random() < dt*9) g.puddle(home.p.x + rand(.5, 2.1), home.p.z + rand(.4, 1.7), 45);
          }
        } });
      },
      restore: () => { obj.position.copy(home.p); obj.quaternion.copy(home.q); },
    });
  }

  // ----- filing cabinet -----
  function cabinet(obj) {
    const home = obj.quaternion.clone();
    const burst = (t, n) => { throwBits('paper', t.centre.clone().add(V(-.2, .35, .35)), n, 1.7, V(-2, 1, 3)); g.SFX.clang(); g.noise(.2, 1800, .2);
      anims.push({ t: 0, dur: .5, run: u => { obj.quaternion.copy(home); obj.rotateZ(Math.sin(u*18)*.05*(1 - u)); } }); };
    add('cabinet', obj.position.clone().add(V(0, .62, 0)), V(.66, 1.24, .68), {
      hits: 3, cost: 210, onHit: t => burst(t, 14), onBreak: t => { burst(t, 40); g.say('PAPERWORK EVERYWHERE'); }, restore: () => obj.quaternion.copy(home),
    });
  }

  // ----- small things that simply smash -----
  function small(obj, kind, size, lift, cost, mix) {
    const c = obj.position.clone().add(V(0, lift, 0));
    add(kind, c, size, { cost,
      onBreak: (t, push) => { obj.visible = false; for (const [bit, n, speed] of mix) throwBits(bit, c, n, speed, push); kind === 'keyboard' ? g.burst('keycap', c, 18, 2.2) : g.SFX.smash(); },
      restore: () => { obj.visible = true; } });
  }
  const plant = obj => small(obj, 'plant', V(.36, .44, .36), .02, 25, [['pot', 10, 1.5], ['soil', 14, 1.2], ['leaf', 9, 1.3]]);
  const mug = obj => small(obj, 'mug', V(.16, .17, .16), 0, 8, [['mug', 9, 1.5], ['soil', 4, .8]]);
  const keyboard = obj => small(obj, 'keyboard', V(.2, .08, .42), .02, 45, [['glass', 2, 1]]);
  function paperStack(x, y, z) {
    const stack = new THREE.Group(); stack.position.set(x, y, z);
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.2, .018, .27), paperMat); m.position.y = .01 + i*.02; m.rotation.y = rand(-.18, .18); m.castShadow = true; stack.add(m); }
    scene.add(stack);
    add('papers', V(x, y + .08, z), V(.24, .18, .3), { cost: 5,
      onBreak: (t, push) => { stack.visible = false; throwBits('paper', t.centre, 24, 1.4, push); g.noise(.25, 2500, .22); },
      restore: () => { stack.visible = true; } });
  }

  // ----- specimen jars in the Lab -----
  function jar(x, z, color) {
    const goo = flat(color, { emissive: color, emissiveIntensity: .45, transparent: true, opacity: .8 });
    const group = new THREE.Group(); group.position.set(x, 0, z);
    const part = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; group.add(o); return o; };
    part(new THREE.CylinderGeometry(.24, .27, .16, 10), flat(0x2e3136), .08);
    const liquid = part(new THREE.CylinderGeometry(.18, .18, .68, 10), goo, .52);
    const blob = part(new THREE.IcosahedronGeometry(.09, 0), flat(0x1a1030), .55);
    const glass = part(new THREE.CylinderGeometry(.21, .21, .82, 10, 1, true), glassMat.clone(), .57); glass.material.opacity = .25;
    part(new THREE.CylinderGeometry(.24, .24, .08, 10), flat(0x2e3136), 1.02);
    scene.add(group);
    let puddle = null;
    const t = add('jar', V(x, .58, z), V(.46, .9, .46), { cost: 300,
      onBreak: (t, push) => {
        liquid.visible = glass.visible = blob.visible = false;
        throwBits('glass', t.centre, 22, 1.8, push);
        for (let i = 0; i < 20; i++) throwBits('water', t.centre, 1, 1.6, push);
        puddle = new THREE.Mesh(new THREE.CircleGeometry(.6, 11), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .55 }));
        puddle.rotation.x = -Math.PI/2; puddle.position.set(x, .012, z); scene.add(puddle);
        g.SFX.smash(); g.tone(160, 700, .7, 'sine', .2); g.say('It was alive!');
      },
      restore: () => { liquid.visible = glass.visible = blob.visible = true; if (puddle) scene.remove(puddle); puddle = null; } });
    t.bob = time => { blob.position.y = .55 + Math.sin(time*1.7 + x)*.14; blob.rotation.y = time*.8; };
  }

  function update(dt, time) {
    for (const t of things) { t.cool -= dt; t.fizzT = (t.fizzT ?? 0) - dt; if (t.fizz && t.fizzT <= 0) { t.fizzT = .35; t.fizz(); } t.bob?.(time); }
    // people flying about, or charging, wreck whatever they hit
    for (const f of foes) {
      if (!f.pose) continue;
      if (LIMP.includes(f.state)) {
        for (const n of ['H', 'C', 'P', 'wrL', 'wrR', 'anL', 'anR']) {
          const v = f.doll.pos[n].clone().sub(f.doll.prev[n]).multiplyScalar(120);
          if (v.lengthSq() > 5) strike(f.doll.pos[n], .17*f.scale, v.length(), v);
        }
      } else if (f.state === 'charge' && f.t > .9 && f.scale > .8) {
        strike(f.pose.C, .45, 5, V(Math.sin(f.yaw)*5, 0, Math.cos(f.yaw)*5)); strike(f.pose.wrL, .15, 5); strike(f.pose.wrR, .15, 5);
      }
    }
    // thrown things that move by their own rules
    for (const it of g.items) if (['rolling', 'rocket', 'boomerang', 'pulled'].includes(it.state)) strike(it.obj.position, it.shot.r ?? .15, it.state === 'boomerang' ? 7 : it.vel.length(), it.vel);

    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i]; a.t += dt; a.run(Math.min(1, a.t/a.dur), dt);
      if (a.t >= a.dur) anims.splice(i, 1);
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i], p = b.m.position; b.life -= dt;
      const paper = b.kind === 'paper' || b.kind === 'leaf';
      const rest = paper ? .008 + (i % 40)*.0003 : .02;
      if (p.y > rest + .001 || b.v.y > .1) {
        b.v.y -= (paper ? 3.2 : 9.8)*g.G.value*dt;
        if (paper) { // sheets drift down, swaying
          b.v.multiplyScalar(Math.exp(-2.2*dt)); b.flutter += dt*6; p.x += Math.sin(b.flutter)*.35*dt;
        }
        p.addScaledVector(b.v, dt);
        p.x = clamp(p.x, -4.9, 4.9); p.z = clamp(p.z, -4.4, 11.45);
        b.m.rotation.x += b.spin.x*dt*(paper ? .45 : 1); b.m.rotation.z += b.spin.z*dt*(paper ? .45 : 1);
        if (p.y <= rest) {
          p.y = rest;
          if (!paper && b.v.y < -1.4) { b.v.y *= -.3; b.v.x *= .5; b.v.z *= .5; p.y = rest + .002; }
          else { b.v.set(0, 0, 0); b.m.rotation.set(-Math.PI/2, 0, b.m.rotation.z); }
        }
      } else if (paper && Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < .35 && player.vel.lengthSq() > 1) b.v.set(rand(-1, 1), 1.2, rand(-1, 1));
      if (b.life < 1) b.m.scale.setScalar(Math.max(.05, b.life));
      if (b.life <= 0) { scene.remove(b.m); bits.splice(i, 1); }
    }
  }

  function reset() {
    anims.length = 0;
    for (const t of things) { t.restore?.(t); t.left = t.hits; t.cool = 0; t.fizz = null; }
    for (const b of bits) scene.remove(b.m); bits.length = 0;
    bill = 0; broken = 0;
  }

  return { monitor, windowAt, clock, cooler, cabinet, plant, mug, keyboard, paperStack, jar, strike, swing, blast, update, reset,
    things, bill: () => bill, broken: () => broken, bits: () => bits.length };
}
