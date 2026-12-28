// "sound": true. Every sound is computed here, no files. Browsers allow sound only after the first key or click. M switches it off and on, - and = change the volume (remembered). Sounds of things come from where they are.
/** Notes for the built-in events; a game adds its own with "sound": { "hit": { "wave": "noise", "from": 900, "to": 200, "time": 0.12 } }. */
const SOUNDS = {
  jump: { wave: 'sine', from: 300, to: 620, time: 0.16, gain: 0.5 }, landed: { wave: 'noise', from: 420, to: 120, time: 0.09, gain: 0.35 }, coin: { notes: [988, 1319], wave: 'triangle', step: 0.07, time: 0.22, gain: 0.45 },
  spring: { wave: 'triangle', from: 220, to: 880, time: 0.3, gain: 0.5 }, checkpoint: { notes: [523, 659, 784], wave: 'triangle', step: 0.09, time: 0.3, gain: 0.4 }, died: { wave: 'sawtooth', from: 320, to: 70, time: 0.4, gain: 0.3 },
  won: { notes: [523, 659, 784, 1047], wave: 'triangle', step: 0.12, time: 0.5, gain: 0.5 }, lost: { notes: [392, 330, 262], wave: 'triangle', step: 0.2, time: 0.5, gain: 0.45 }, action: { wave: 'noise', from: 1800, to: 500, time: 0.08, gain: 0.2 },
};
/** These belong to the player: always in the middle. */
const MINE = new Set(Object.keys(SOUNDS));
/** ear([x,y,z]) -> { pan: -1..1, gain: 0..1 }; told(text) shows a short note. */
export function createSound(scene, files = {}, ear = () => ({ pan: 0, gain: 1 }), told = () => {}, say = {}) {
  const own = typeof scene.sound === 'object' ? scene.sound : {}, all = { ...SOUNDS, ...own, ...(own.win && !own.won ? { won: own.win } : {}), ...(own.lose && !own.lost ? { lost: own.lose } : {}) }, last = new Map(); let ctx = null, out = null, hiss = null, level = 1, mute = false; try { level = Math.max(0, Math.min(1, +(localStorage.dangoVolume ?? 1))); mute = localStorage.dangoMute === '1'; } catch {} const clips = new Map();
  const loud = () => { if (out) out.gain.value = mute ? 0 : 0.5 * (own.volume ?? 1) * level; }, keepIt = () => { try { localStorage.dangoVolume = level; localStorage.dangoMute = mute ? '1' : ''; } catch {} loud(); told(mute ? say.muted : `${say.volume} ${Math.round(level * 100)}%`); };
  /** The place a sound comes from: one small mixer per sound. */
  const from = (at) => { if (!at) return out; const { pan, gain } = ear(at), g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = gain; p.pan.value = pan; g.connect(p).connect(out); return g; };
  /** Sounds from files: "hit": "hit.mp3"; "music": "song.mp3" plays in a loop. */
  const file = (name, gain, loop = false, to = out) => { const b = clips.get(name); if (!b) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = loop; g.gain.value = gain; s.connect(g).connect(to); s.start(); };
  const fetchClips = () => { for (const [k, v] of Object.entries(own)) if (typeof v === 'string') ctx.decodeAudioData(files[v].slice().buffer).then((b) => { clips.set(v, b); if (k === 'music') file(v, 0.7 * (own.musicVolume ?? 1), true); }, () => console.error(`sound "${k}": the browser cannot play ${v}`)); };
  const wake = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } ctx = new AudioContext(); out = ctx.createGain(); loud(); const soft = ctx.createDynamicsCompressor(); out.connect(soft).connect(ctx.destination);
    const n = ctx.sampleRate; hiss = ctx.createBuffer(1, n * 2, n); const d = hiss.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; }
    fetchClips(); const rain = scene.weather.rain ?? 0, wind = Math.max(scene.weather.wind ?? 0, (scene.weather.snow ?? 0) * 0.6); if (rain) bed(5200, 0.05 * Math.min(2, rain)); if (wind) bed(420, 0.09 * Math.min(2, wind), 0.13);
  };
  /** Rain or wind under everything else. */
  const bed = (pitch, gain, sway = 0) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; s.loop = true; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 0.5; g.gain.value = gain; if (sway) { const o = ctx.createOscillator(), k = ctx.createGain(); o.frequency.value = sway; k.gain.value = gain * 0.7; o.connect(k).connect(g.gain); o.start(); } s.connect(f).connect(g).connect(out); s.start(); };
  const tone = (s, at, from, to, time, into = out) => {
    const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime((s.gain ?? 0.4) * 0.6, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, at + time); g.connect(into);
    if (s.wave === 'noise') { const b = ctx.createBufferSource(), f = ctx.createBiquadFilter(); b.buffer = hiss; f.type = 'lowpass'; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + time); b.connect(f).connect(g); b.start(at, Math.random()); b.stop(at + time); }
    else { const o = ctx.createOscillator(); o.type = s.wave ?? 'sine'; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + time); o.connect(g); o.start(at); o.stop(at + time); }
  };
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && !Object.values(scene.keys).flat().includes('KeyM')) { mute = !mute; keepIt(); } const k = { Minus: -0.1, Equal: 0.1 }[e.code]; if (k && !Object.values(scene.keys).flat().includes(e.code)) { level = Math.round(Math.max(0, Math.min(1, level + k)) * 10) / 10; mute = false; keepIt(); } wake(); });
  addEventListener('visibilitychange', () => { if (!ctx) return; document.hidden ? ctx.suspend() : ctx.resume(); }); // nobody wants music from a hidden page addEventListener('pointerdown', wake);
  return (events, sim) => { if (!ctx || ctx.state !== 'running' || mute) return; for (const e of events) { const s = all[e.type]; if (!s || ctx.currentTime - (last.get(e.type) ?? -1) < 0.04) continue; last.set(e.type, ctx.currentTime); const t = ctx.currentTime, to = from(MINE.has(e.type) ? null : e.at ?? (e.id && e.id !== 'player' ? sim?.position(e.id) : null)); if (typeof s === 'string') file(s, 1, false, to); else if (s.notes) s.notes.forEach((n, i) => tone(s, t + i * (s.step ?? 0.1), n, n, s.time ?? 0.25, to)); else if (typeof s === 'object') tone(s, t, s.from ?? 440, s.to ?? s.from ?? 440, s.time ?? 0.2, to); } };
}
