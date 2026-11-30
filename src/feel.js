// How the game feels: pauses on big hits, slow motion on knockouts, music and the settings that control them.
export const DEFAULTS = { sensitivity: 1, music: .5, effects: .8, slowmo: true, shake: true };

export function createFeel() {
  let settings = { ...DEFAULTS };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('officehog-settings') || '{}')); } catch (e) { /* use the defaults */ }
  const save = () => { try { localStorage.setItem('officehog-settings', JSON.stringify(settings)); } catch (e) { /* this visit only */ } };

  let stopT = 0, slowT = 0, slowLen = 1, gap = 0;
  const impact = secs => { if (gap <= 0) { stopT = Math.max(stopT, secs); gap = .22; } };
  const slowmo = secs => { if (settings.slowmo) { slowT = slowLen = secs; } };
  // call once a frame with real seconds; returns how fast the game should run
  function pace(dt) {
    gap -= dt;
    if (stopT > 0) { stopT -= dt; return .04; }
    if (slowT <= 0) return 1;
    slowT -= dt;
    const u = 1 - Math.max(0, slowT)/slowLen;
    return u < .65 ? .22 : .22 + .78*(u - .65)/.35; // eases back up to speed
  }
  // 0 to 1: how far into the knockout camera we are
  const drama = () => slowT <= 0 ? 0 : Math.min(1, slowT/.35, (slowLen - slowT)/.12 + .2);
  const reset = () => { stopT = slowT = gap = 0; };

  // ----- audio: two volume knobs, and a little band that plays itself -----
  let ac = null, sfxBus = null, musicBus = null, muted = false;
  function attach(context) {
    if (!context || context === ac) return;
    ac = context; sfxBus = ac.createGain(); musicBus = ac.createGain();
    sfxBus.connect(ac.destination); musicBus.connect(ac.destination); levels();
  }
  function levels() {
    if (!ac) return;
    sfxBus.gain.value = muted ? 0 : settings.effects/DEFAULTS.effects;
    musicBus.gain.value = muted ? 0 : settings.music*.55;
  }
  const out = () => sfxBus ?? ac?.destination;

  const hz = n => 440*2**((n - 69)/12);
  function note(freq, at, len, type, vol, cutoff) {
    const o = ac.createOscillator(), a = ac.createGain();
    o.type = type; o.frequency.value = freq;
    a.gain.setValueAtTime(.001, at); a.gain.exponentialRampToValueAtTime(vol, at + .012); a.gain.exponentialRampToValueAtTime(.001, at + len);
    if (cutoff) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f).connect(a); } else o.connect(a);
    a.connect(musicBus); o.start(at); o.stop(at + len + .02);
  }
  let hiss = null;
  function drum(at, len, freq, vol, type = 'highpass') {
    if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate*.3, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain();
    s.buffer = hiss; f.type = type; f.frequency.value = freq;
    a.gain.setValueAtTime(vol, at); a.gain.exponentialRampToValueAtTime(.001, at + len);
    s.connect(f).connect(a).connect(musicBus); s.start(at); s.stop(at + len);
  }
  function kick(at) {
    const o = ac.createOscillator(), a = ac.createGain();
    o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(42, at + .13);
    a.gain.setValueAtTime(.5, at); a.gain.exponentialRampToValueAtTime(.001, at + .17);
    o.connect(a).connect(musicBus); o.start(at); o.stop(at + .2);
  }

  // original tunes, written as note numbers: four bars of eight steps
  const CALM = { bpm: 88, bass: [45, 41, 48, 43], chords: [[57,60,64], [57,60,65], [55,60,64], [55,59,62]],
    tune: [76,0,0,72, 0,0,74,0, 72,0,0,69, 0,0,0,0, 79,0,0,76, 0,0,72,0, 74,0,71,0, 0,0,0,0] };
  const FIGHT = { bpm: 138, bass: [40, 40, 43, 38], chords: [[52,55,59], [52,55,60], [55,59,62], [50,54,57]],
    tune: [76,0,76,79, 0,76,0,74, 76,0,76,79, 0,81,79,0, 79,0,79,83, 0,79,0,76, 74,0,74,78, 0,76,74,71] };
  let step = 0, next = 0, song = CALM;
  // schedules a little ahead of the clock; mood is 'calm', 'fight' or 'off'
  function music(mood, rate = 1) {
    if (!ac || ac.state !== 'running') return;
    if (mood === 'off' || muted || settings.music <= 0) { next = 0; return; }
    const wanted = mood === 'fight' ? FIGHT : CALM;
    if (wanted !== song) { song = wanted; step = 0; }
    if (!next || next < ac.currentTime - .1) next = ac.currentTime + .05;
    while (next < ac.currentTime + .18) {
      const beat = 30/song.bpm/Math.max(.55, rate), bar = Math.floor(step/8) % 4, i = step % 8, fight = song === FIGHT;
      if (fight ? i % 2 === 0 : i % 4 === 0) note(hz(song.bass[bar] + (fight && i === 6 ? 12 : 0)), next, beat*(fight ? 1.5 : 3), fight ? 'sawtooth' : 'triangle', fight ? .2 : .26, fight ? 520 : 0);
      if (i === 0 || (!fight && i === 5)) for (const n of song.chords[bar]) note(hz(n), next, beat*(fight ? 1.4 : 3), 'triangle', .055);
      const m = song.tune[step % 32];
      if (m) note(hz(m), next, beat*(fight ? .9 : 1.8), fight ? 'square' : 'sine', fight ? .045 : .085, fight ? 2400 : 0);
      if (fight) { if (i % 4 === 0) kick(next); if (i % 4 === 2) drum(next, .12, 1400, .2); drum(next, .035, 7500, i % 2 ? .07 : .045); }
      else { if (i === 0) kick(next); if (i % 2) drum(next, .03, 8000, .035); if (i === 4) drum(next, .08, 2200, .06); }
      step++; next += beat;
    }
  }

  return { settings, save, levels, impact, slowmo, pace, drama, reset, attach, out, music, mute: m => { muted = m; levels(); },
    song: () => song === FIGHT ? 'fight' : 'calm', state: () => ({ stopT, slowT }) };
}
