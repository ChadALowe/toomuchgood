// What a foe looks like while somebody has stuck something in their rump: a red face, steam from the ears,
// and (for the pig) a little curly tail that spins like a propeller when you push it in.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function createPinFx({ scene }) {
  // a soft white puff
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const puffs = [];
  function puff(at, vel, size) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: .7 }));
    s.position.copy(at); s.scale.setScalar(size); scene.add(s);
    puffs.push({ s, vel, size, life: 1.15, t: 0 });
  }

  // the curly tail: a little corkscrew that grows out of the back of the trousers
  const tailGeo = (() => {
    const pts = [];
    for (let i = 0; i <= 14; i++) { const u = i/14, a = u*Math.PI*3.2, r = .004 + u*.024; pts.push(V(Math.cos(a)*r, Math.sin(a)*r, -u*.12)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .0085, 6, false);
  })();
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xf0a6a6, roughness: .7, flatShading: true });

  // blush: two red patches on the cheeks, stuck to the head so they turn with it
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xff3347, transparent: true, opacity: 0, depthWrite: false });
  const blushGeo = new THREE.SphereGeometry(1, 12, 8);

  function setup(f) {
    f.fx = { flush: 0, spin: 0, clock: Math.random()*6, steam: 0 };
    if (f.id !== 'pig') return;
    const tail = new THREE.Mesh(tailGeo, tailMat); tail.castShadow = true; tail.frustumCulled = false;
    const holder = new THREE.Group(); holder.add(tail); holder.frustumCulled = false; scene.add(holder); f.fx.tail = holder;
    const head = f.body.parts.head?.obj;
    if (head) for (const s of [1, -1]) {
      const m = new THREE.Mesh(blushGeo, blushMat); m.scale.set(.05, .036, .02);
      m.position.set(s*.105, .07, .122); m.rotation.y = s*.62; m.renderOrder = 3; m.frustumCulled = false; head.add(m);
    }
  }

  // called every frame for every foe, after the body has been drawn onto its pose
  function update(f, dt) {
    if (!f.pose || !f.body?.headQ) return;
    const x = f.fx ?? (setup(f), f.fx);
    x.clock += dt;
    const pinned = f.state === 'pinned', depth = f.depth ?? 0, wob = Math.max(0, f.wob ?? 0);
    const want = pinned ? Math.min(1, .4 + depth*.2 + (wob > 0 ? .2 : 0)) : 0;
    x.flush += (want - x.flush)*Math.min(1, dt*(want > x.flush ? 3 : 1.2));
    if (f.id === 'pig') blushMat.opacity = x.flush*.8; // one pig, one face
    // steam from both ears
    if (pinned) {
      x.steam += dt*(1.5 + depth*4 + wob*7);
      while (x.steam >= 1) {
        x.steam -= 1;
        for (const s of [1, -1]) {
          const q = f.body.headQ, at = V(s*.15, .13, -.02).multiplyScalar(f.scale).applyQuaternion(q).add(f.pose.H);
          puff(at, V(s*.18, .55 + Math.random()*.25, (Math.random() - .5)*.2), .07*f.scale + .03);
        }
      }
    }
    // the tail wags, and spins like a propeller when things get serious
    const tail = x.tail;
    if (tail) {
      const spinning = pinned && wob > 0;
      x.spin += dt*(spinning ? 28 : 0);
      const sway = Math.sin(x.clock*(pinned ? 7 : 3))*(pinned ? .55 : .18);
      const rest = f.rig.REST;
      tail.position.copy(rest.B).sub(rest.P).add(V(0, .03, -.04)).multiplyScalar(f.scale).applyQuaternion(f.body.hipsQ).add(f.pose.P);
      tail.quaternion.copy(f.body.hipsQ).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), x.spin + sway));
      tail.scale.setScalar(f.scale*3);
      tail.visible = !!f.body.parts.hips?.obj.visible;
    }
  }

  function tick(dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.t += dt;
      const u = p.t/p.life;
      if (u >= 1) { scene.remove(p.s); p.s.material.dispose(); puffs.splice(i, 1); continue; }
      p.s.position.addScaledVector(p.vel, dt); p.vel.y += dt*.3;
      p.s.scale.setScalar(p.size*(1 + u*3)); p.s.material.opacity = .65*(1 - u)*(1 - u);
    }
  }
  const clear = () => { for (const p of puffs) { scene.remove(p.s); p.s.material.dispose(); } puffs.length = 0; };
  return { update, tick, clear };
}
