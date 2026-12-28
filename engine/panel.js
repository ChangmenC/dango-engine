// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// The window of sim.ask and of the pause menu, and the list of tasks. Mouse, touch, keys 1-9, arrows, controller. Loaded only with rules.
const CSS = `.ask{position:fixed;inset:0;z-index:6;display:flex;justify-content:center;align-items:flex-end;padding:max(20px,env(safe-area-inset-top)) 16px max(28px,env(safe-area-inset-bottom));box-sizing:border-box;touch-action:manipulation}.ask.live{pointer-events:none}.ask.mid{align-items:center}
.ask>div{pointer-events:auto;box-sizing:border-box;width:min(680px,100%);max-height:100%;overflow:auto;background:#123452e8;border-radius:22px;box-shadow:0 10px 40px #0a284660;padding:18px 20px;font-weight:600;line-height:1.5}.ask.grid>div{width:min(760px,100%)}
.ask header{display:flex;gap:14px;align-items:baseline;font-size:19px;font-weight:800;margin-bottom:8px}.ask header:empty{display:none}.ask header u{text-decoration:none;color:#ffd84f}.ask header s{text-decoration:none;margin-left:auto;font-size:15px;font-variant-numeric:tabular-nums}
.ask p{margin:0 0 4px;font-size:18px;white-space:pre-wrap;min-height:1.5em}.ask p:empty{display:none}.ask .go{text-align:right;font-size:14px;opacity:.75}
.ask .list{display:grid;gap:7px;margin-top:10px}.ask .list:empty{display:none}.ask button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:12px;min-height:46px;padding:7px 14px;border-radius:13px;background:#ffffff1f;font-size:17px;position:relative}
.ask button.on{background:#ffffff;color:#123452}.ask button.off{opacity:.42;cursor:default}.ask kbd{font:700 13px/22px inherit;font-family:inherit;min-width:22px;text-align:center;border-radius:7px;background:#ffffff26}.ask .on kbd{background:#12345222}.ask button em{font-style:normal;margin-left:auto;text-align:right;font-variant-numeric:tabular-nums}.ask input{margin-left:auto;width:min(240px,42vw);accent-color:#ffd84f;height:30px}
.ask .icon{font-size:26px;line-height:1;display:grid;place-items:center}.ask .icon img{width:32px;height:32px;object-fit:contain}
.ask.grid .list{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}.ask.grid .list button{flex-direction:column;justify-content:center;text-align:center;gap:3px;padding:12px 6px 8px;font-size:15px;min-height:104px}.ask.grid kbd{position:absolute;left:7px;top:7px}.ask.grid .icon{font-size:38px;height:46px}.ask.grid .icon img{width:46px;height:46px}.ask.grid em{margin:0;font-size:13px;opacity:.85}.ask.grid b{position:absolute;right:9px;top:7px;font-size:14px}.ask .foot button{justify-content:center;margin-top:8px;width:100%;min-height:42px;padding:5px;font-size:16px;flex-direction:row}
body.asking #keys{display:none}
@media(max-height:420px){.ask{padding-top:8px;padding-bottom:10px}.ask>div{padding:12px 14px}.ask p,.ask button{font-size:16px}.ask.grid .list button{min-height:84px}}@media(pointer:coarse){.ask kbd{display:none}}
#tasks{display:grid;gap:4px;font-size:15px;font-weight:600;max-width:320px}#tasks div::before{content:"○ "}#tasks .done{opacity:.6;text-decoration:line-through}#tasks .done::before{content:"✓ "}`;
const front = []; // of several open windows only the last one hears the keys
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/** picture(name): address of a picture of the game. done(n): the answer as sim.ask wants it. still: no letter by letter (pictures for tests). */
export function createPanel({ say, picture, done, still = false }) {
  if (!document.getElementById('askcss')) document.head.append(Object.assign(el('style'), { id: 'askcss', textContent: CSS }));
  const root = el('div', 'ask'), box = root.appendChild(el('div')), head = box.appendChild(el('header')), text = box.appendChild(el('p')), go = box.appendChild(el('div', 'go')), list = box.appendChild(el('div', 'list')), foot = box.appendChild(el('div', 'foot')); box.setAttribute('role', 'dialog'); root.hidden = true; document.body.append(root);
  let p = null, page = -1, at = 0, rows = [], letters = 0, whole = '', born = 0, pushed = 0, sent = false /* one answer per window, however fast somebody presses */; const last = () => page >= p.text.length - 1, reading = () => !last() || !p.options.length;
  const mark = (i) => { at = i; rows.forEach((r, n) => r.el.classList.toggle('on', n === i)); rows[i]?.el.scrollIntoView({ block: 'nearest' }); };
  const move = (d) => { if (!rows.length) return; let i = at; for (let n = 0; n < rows.length; n++) { i = (i + d + rows.length) % rows.length; if (!rows[i].off) break; } mark(i); };
  const slide = (d) => { const s = rows[at]?.slider; if (s) { s.value = +s.value + d * s.step; s.oninput(); } return !!s; };
  /** n: what was chosen; the first press only finishes the writing. */
  const press = (n) => { if (letters < whole.length) { letters = whole.length; text.textContent = whole; return; } if (sent || !p.plain && performance.now() - born < 120) return; if (n === undefined) n = reading() ? true : rows[at]?.n; if (n === undefined || n === null || n !== true && n !== 0 && (reading() || !p.options[n - 1] || p.options[n - 1].off)) return; if (n === 0 && !p.close && p.options.length) return; sent = !p.plain; done(n); };
  const build = () => {
    sent = false; page = p.page; whole = p.text[page] ?? ''; letters = still ? whole.length : 0; text.textContent = still ? whole : ''; text.style.minHeight = ''; head.replaceChildren(...(p.who ? [el('u', '', p.who)] : []), ...(p.title ? [el('span', '', p.title)] : []), ...(p.note !== undefined ? [el('s', '', p.note)] : [])); list.replaceChildren(); foot.replaceChildren(); rows = []; go.textContent = reading() ? say.goOn : ''; go.hidden = !reading();
    if (!reading()) { p.options.forEach((o, i) => { const b = el('button', o.off ? 'off' : ''); if (i < 9 && !p.plain) b.append(el('kbd', '', i + 1)); if (o.icon) { const c = el('span', 'icon'); if (/\.\w{3,4}$/.test(o.icon)) c.append(Object.assign(el('img'), { src: picture(o.icon), alt: '' })); else c.textContent = o.icon; b.append(c); } if (o.text !== undefined) b.append(el('span', '', o.text)); if (o.count !== undefined) b.append(el('b', '', p.grid ? o.count : `×${o.count}`)); if (o.note !== undefined) b.append(el('em', '', o.note));
      const row = { el: b, n: i + 1, off: !!o.off }; if (o.value !== undefined) { const s = row.slider = Object.assign(el('input'), { type: 'range', min: 0, max: 1, step: 0.05, value: o.value }); s.oninput = () => o.set(+s.value); s.addEventListener('keydown', (e) => e.preventDefault()); b.append(s); } else b.addEventListener('click', () => press(i + 1)); b.addEventListener('pointerenter', () => { if (!row.off) mark(rows.indexOf(row)); }); rows.push(row); list.append(b); }); }
    if (p.close && last()) { const b = el('button', 'shut', typeof p.close === 'string' ? p.close : say.close); b.addEventListener('click', () => press(0)); b.addEventListener('pointerenter', () => mark(rows.findIndex((r) => r.el === b))); rows.push({ el: b, n: 0 }); foot.append(b); }
    root.className = `ask${p.grid ? ' grid' : ''}${p.live ? ' live' : ''}${p.grid || p.mid ? ' mid' : ''}`; const i = rows.findIndex((r, n) => n >= at && !r.off); mark(i < 0 ? Math.max(0, rows.findIndex((r) => !r.off)) : i);
  };
  root.addEventListener('pointerdown', (e) => e.stopPropagation()); root.addEventListener('click', (e) => { e.stopPropagation(); if (!p) return; if (reading() && !e.target.closest('button')) press(true); else if (p.away && e.target === root) press(0); });
  addEventListener('keydown', (e) => {
    if (root.hidden || front.at(-1) !== root || e.ctrlKey || e.altKey || e.metaKey || /^(KeyP|KeyM|Minus|Equal|F\d+)$/.test(e.code) && !p.plain || /^F\d+$/.test(e.code)) return; e.stopImmediatePropagation(); e.preventDefault(); if (p.grab) return p.grab(e.code); if (p.plain && e.code === 'KeyP') return press(0); const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (/^(ArrowUp|KeyW)$/.test(e.code) || p.grid && /^(ArrowLeft|KeyA)$/.test(e.code)) move(p.grid && !/Left|KeyA/.test(e.code) ? -across() : -1); else if (/^(ArrowDown|KeyS|Tab)$/.test(e.code) || p.grid && /^(ArrowRight|KeyD)$/.test(e.code)) move(p.grid && /Down|KeyS/.test(e.code) ? across() : 1); else if (/^(ArrowLeft|KeyA)$/.test(e.code)) slide(-1); else if (/^(ArrowRight|KeyD)$/.test(e.code)) slide(1);
    else if (e.repeat) return; else if (n && !p.plain) press(+n); else if (/^(Enter|NumpadEnter|Space|KeyF|KeyE)$/.test(e.code)) press(); else if (/^(Escape|Backspace)$/.test(e.code)) press(0);
  }, true);
  const across = () => { const y = rows[0]?.el.offsetTop; return Math.max(1, rows.filter((r) => r.el.offsetTop === y).length); };
  return {
    get shown() { return !root.hidden; },
    /** The window as sim.state.panel describes it, null hides it. */
    show(next, dt = 0) {
      if (next !== p) { const same = p && next && p.title === next.title && p.options.length === next.options.length; p = next; root.hidden = !p; if (front.includes(root)) front.splice(front.indexOf(root), 1); if (p) front.push(root); document.body.classList.toggle('asking', !!p && !p.live); page = -1; if (!p) { at = 0; return; } if (!same) { at = 0; born = performance.now(); } }
      if (!p) return; if (page !== p.page) build(); if (letters < whole.length) { letters = Math.min(whole.length, letters + dt * 48); text.textContent = whole.slice(0, letters); }
    },
    /** Controller: stick or cross moves, A chooses. */
    pad(s) { if (s.taps.has('jump') || s.taps.has('action')) press(); const y = Math.abs(s.z) > 0.5 ? Math.sign(s.z) : 0, x = y ? 0 : Math.abs(s.x) > 0.5 ? Math.sign(s.x) : 0, d = y || x ? `${x},${y}` : 0; if (d && (d !== pushed || performance.now() > pad.next)) { if (x && !p.grid) slide(x); else move(x || (p.grid ? y * across() : y)); pad.next = performance.now() + (d === pushed ? 130 : 380); } pushed = d; s.taps.clear(); },
    };
}
const pad = { next: 0 };

/** sim.state.tasks: ['Find the key', { text: 'Apples', n: [2, 5] }, { text: 'Talk to Bo', done: true }] */
let told = '[]'; export function showTasks(tasks, under) {
  const now = JSON.stringify(tasks); if (now === told) return; told = now; let d = document.getElementById('tasks'); if (!d) { d = el('div', 'pill'); d.id = 'tasks'; under.append(d); } d.hidden = !tasks.length;
  d.replaceChildren(...tasks.map((t) => { const o = typeof t === 'string' ? { text: t } : t, done = o.done ?? (o.n ? o.n[0] >= o.n[1] : false); return el('div', done ? 'done' : '', `${o.text}${o.n ? ` ${o.n[0]}/${o.n[1]}` : ''}`); }));
}
