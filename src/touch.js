// On-screen controls for phones and tablets: a thumb stick on the left, drag to look, buttons on the right.
const LOOK = .0056;      // radians per pixel dragged
const REACH = 58;        // how far the thumb moves the stick, in pixels
const DEAD = .14;

export function createTouch(g) {
  const $ = id => document.getElementById(id);
  const canvas = g.canvas, pad = $('pad'), knob = $('knob');
  const move = { x: 0, y: 0, run: false };
  const fingers = new Map(); // pointer id -> what that finger is doing
  let on = false;

  function enable() {
    if (on) return;
    on = true; document.body.classList.add('touch'); g.enabled?.();
  }
  if (matchMedia('(pointer: coarse)').matches) enable();
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') enable(); }, true);

  function look(f, e) {
    const k = LOOK*g.sensitivity();
    g.look((e.clientX - f.x)*k, (e.clientY - f.y)*k);
    f.x = e.clientX; f.y = e.clientY;
  }
  function steer(f, e) {
    let dx = e.clientX - f.cx, dy = e.clientY - f.cy;
    const raw = Math.hypot(dx, dy)/REACH;
    if (raw > 1) { dx /= raw; dy /= raw; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(1, raw), k = m < DEAD ? 0 : (m - DEAD)/(1 - DEAD)/(m*REACH);
    move.x = dx*k; move.y = dy*k;
    move.run = raw > 1.25; // shove past the ring to run
    pad.classList.toggle('run', move.run);
  }
  function restStick() {
    move.x = move.y = 0; move.run = false;
    pad.classList.remove('on', 'run'); pad.style.left = pad.style.top = ''; knob.style.transform = '';
  }

  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !g.playing()) return;
    e.preventDefault();
    const stickBusy = [...fingers.values()].some(f => f.kind === 'stick');
    if (!stickBusy && e.clientX < innerWidth*.45 && e.clientY > innerHeight*.35) {
      const f = { kind: 'stick', cx: e.clientX, cy: e.clientY };
      fingers.set(e.pointerId, f);
      pad.classList.add('on'); pad.style.left = `${f.cx}px`; pad.style.top = `${f.cy}px`; // it comes to your thumb
      steer(f, e);
    } else fingers.set(e.pointerId, { kind: 'look', x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* finger already gone */ }
  });

  // The two big buttons act while held, and dragging from them still aims.
  function button(id, down, up) {
    const el = $(id);
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (!g.playing() || [...fingers.values()].some(f => f.el === el)) return;
      fingers.set(e.pointerId, { kind: 'button', el, up, x: e.clientX, y: e.clientY });
      el.classList.add('down');
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* finger already gone */ }
      down();
    });
  }
  button('tAct', g.actionDown, g.actionUp);
  button('tThrow', g.throwDown, g.throwUp);
  button('tGrab', g.interact);
  button('tDrop', g.drop);
  button('tPause', g.pause);
  button('tBook', g.journal);

  addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId);
    if (!f || !g.playing()) return;
    if (f.kind === 'stick') steer(f, e);
    else if (f.kind === 'look' || f.up) look(f, e);
  });
  function lift(e) {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    if (f.kind === 'stick') restStick();
    if (f.kind === 'button') {
      f.el.classList.remove('down');
      if (e.type === 'pointercancel') g.cancel(); // the phone took the finger away: don't let fly
      f.up?.();
    }
  }
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  // stop pinch and long-press from fighting the game
  document.addEventListener('gesturestart', e => e.preventDefault());

  function reset() {
    for (const f of fingers.values()) f.el?.classList.remove('down');
    fingers.clear(); restStick();
  }
  function hide() { reset(); $('touch').hidden = true; }
  const label = (id, text) => {
    const el = $(id);
    el.hidden = !text;
    if (text && el.textContent !== text) el.textContent = text;
  };
  // what each button says right now
  function show({ playing, act, ready, grab, toss, drop }) {
    $('touch').hidden = !(on && playing);
    if (!playing) { if (fingers.size) reset(); return; }
    label('tAct', act); label('tGrab', grab); label('tThrow', toss); label('tDrop', drop);
    $('tAct').classList.toggle('idle', !ready);
  }

  return { move, show, hide, on: () => on };
}
