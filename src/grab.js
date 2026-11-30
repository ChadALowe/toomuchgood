// Grab anyone who's down, carry them about and throw them, into each other if you like.
import { NAMES } from './pig.js';
import { LIMP } from './lab.js';

const WHO = { pig: 'the pig', ape: 'the gorilla', man: 'the man' };
const WRIGGLE = 3.5; // seconds before someone who's still awake gets free

export function createGrab(g) {
  const { V, clamp, rand, player, foes, camera } = g;
  let held = null;

  const down = f => f.pose && (f.state === 'ragdoll' || f.state === 'ko');
  // the person on the floor you're looking at
  function target() {
    if (held) return null;
    const eye = camera.position, dir = g.forward();
    let best = null, score = .9;
    for (const f of foes) {
      if (!down(f) || (f.grabCool > 0 && f.hp > 0)) continue;
      for (const n of ['C', 'P', 'H', 'knL', 'knR', 'wrL', 'wrR']) {
        const d = f.pose[n].clone().sub(eye), L = d.length();
        if (L > 2.5 || !g.clear(eye, f.pose[n])) continue;
        const dot = d.normalize().dot(dir) + .1/Math.max(L, .6)*.2;
        if (dot > score) { score = dot; best = f; }
      }
    }
    return best;
  }

  function take(f) {
    if (player.held) g.putDown();
    held = f; f.angry = true; f.flung = null; f.thrown = null; f.carryT = 0;
    f.holdAt = f.doll.pos.C.clone(); f.doll.pins = [{ n: 'C', target: f.holdAt, k: .07 }];
    g.setPig(f, 'carried'); player.charge = -1;
    g.tone(260, 520, .18, 'sine', .18); f.cry();
    g.say(f.hp > 0 ? `Got ${WHO[f.id]}!` : `Picked up ${WHO[f.id]}`);
  }
  // put the body back into physics; a conked-out one stays conked out
  function free(f) {
    f.doll.pins = null;
    if (f.state === 'carried') g.setPig(f, f.hp > 0 ? 'ragdoll' : 'ko');
    held = null;
  }
  const setDown = () => { if (held) free(held); };

  function hurl(power) {
    const f = held; if (!f) return;
    free(f);
    const v = g.forward().multiplyScalar(5.5 + 5*power); v.y += 1.5;
    const lift = clamp(1.25 - f.doll.pos.C.y, 0, .6); // heave them up to shoulder height as you let go
    for (const n of NAMES) { f.doll.pos[n].y += lift; f.doll.prev[n].copy(f.doll.pos[n]).addScaledVector(v, -1/120); }
    f.thrown = { time: 2.2, speed: v.length(), hit: new Set(), landed: false };
    f.grabCool = 3.5;
    g.SFX.whoosh(); f.scream(); player.shake = Math.max(player.shake, .1);
  }

  // anyone moving fast and limp knocks over whoever they run into
  function collide(f) {
    const speed = f.doll.pos.C.distanceTo(f.doll.prev.C)*120;
    const t = f.thrown;
    if (speed > 3.2) {
      const dir = f.doll.pos.C.clone().sub(f.doll.prev.C).setY(0).normalize();
      for (const o of foes) {
        if (o === f || !o.pose || t.hit.has(o.id) || o.state === 'carried') continue;
        const touching = ['C', 'P', 'H'].some(a => ['C', 'P', 'H', 'W'].some(b => f.pose[a].distanceTo(o.pose[b]) < .5*Math.max(f.scale, o.scale)));
        if (!touching) continue;
        t.hit.add(o.id);
        const push = dir.clone().setY(.5);
        if (o.hp > 0) {
          if (g.hurtPig(o, 14, 5, o.pose.C.clone(), push, 5.5)) { g.say('BODY SLAM!'); g.discover('bodyslam'); }
        } else o.doll.push(o.doll.pos.C, push.multiplyScalar(4), .8);
        if (f.hp > 0) g.hurtPig(f, 12, 0, f.pose.C.clone(), V(0, .2, 0), .3);
        g.SFX.thud(); g.impact(.09); player.shake = Math.max(player.shake, .2);
        for (const n of NAMES) f.doll.prev[n].lerp(f.doll.pos[n], .45); // gives up some speed to them
      }
    }
    // a hard landing hurts
    if (!t.landed && t.speed - speed > 2.4) {
      t.landed = true; g.SFX.thud(); g.impact(.06); player.shake = Math.max(player.shake, .15);
      for (let i = 0; i < 3; i++) g.spark(f.pose.C.clone().add(V(rand(-.3, .3), rand(-.2, .3), rand(-.3, .3))));
      if (f.hp > 0) g.hurtPig(f, 20, 0, f.pose.C.clone(), V(0, .2, 0), .3);
    }
    t.speed = speed;
  }

  function update(dt) {
    for (const f of foes) {
      f.grabCool = (f.grabCool ?? 0) - dt;
      if (!f.thrown) continue;
      if (!down(f) || (f.thrown.time -= dt) <= 0) { f.thrown = null; continue; }
      collide(f);
    }
    if (!held) return;
    const f = held;
    if (f.state !== 'carried') { held = null; return; } // something else got them, like a gadget
    if (g.game.mode === 'lost') return setDown();
    f.carryT += dt;
    const dir = g.forward();
    // held low and a little out, so you can still see where you're aiming
    const want = camera.position.clone().addScaledVector(dir, 1.35*Math.max(f.scale, .6)); want.y = clamp(want.y - .55, .35, 1.7);
    want.x = clamp(want.x, -4.55, 4.55); want.z = clamp(want.z, -4.1, 11.1);
    if (!g.clear(player.pos, want)) want.set(player.pos.x, want.y, player.pos.z);
    f.holdAt.lerp(want, Math.min(1, dt*12));
    if (f.hp > 0) {
      // wriggling: a kick of the legs now and then, harder as they work free
      if (Math.random() < dt*(3 + f.carryT*2)) f.doll.push(f.doll.pos[Math.random() < .5 ? 'anL' : 'anR'], V(rand(-1.4, 1.4), rand(0, 1.2), rand(-1.4, 1.4)), .25);
      if (f.carryT > WRIGGLE) {
        free(f); f.grabCool = 4.5; f.cry(); g.say(`${WHO[f.id][0].toUpperCase()}${WHO[f.id].slice(1)} wriggled free!`);
        g.hurtPlayer(5, g.forward().setY(0).normalize().negate(), 3);
      }
    }
  }

  function reset() { held = null; for (const f of foes) { f.thrown = null; f.grabCool = 0; f.carryT = 0; } }

  return { attach: game => { g.game = game; }, target, take, hurl, setDown, update, reset, held: () => held, name: f => WHO[f.id],
    left: () => held && held.hp > 0 ? clamp(1 - held.carryT/WRIGGLE, 0, 1) : 1 };
}
