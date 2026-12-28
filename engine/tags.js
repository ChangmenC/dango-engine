// Words and bars that follow somebody on the screen: speech bubbles (sim.say(text, id)) and health bars (sim.bar(id, 0.5)).
export function createTags(screen, headOf, seen) {
  const css = document.createElement('style'), root = document.createElement('div'), said = new Map(), bars = new Map(), names = new Map(), clear = new Map(); let beat = 0; css.textContent = `#tags{position:fixed;inset:0;pointer-events:none;overflow:hidden}#tags p{position:absolute;left:0;top:0;margin:0;max-width:260px;padding:7px 13px;border-radius:13px;background:#fffffff2;color:#1b2f47;font-size:15px;font-weight:700;line-height:1.4;box-shadow:0 4px 14px #0a284640;width:max-content}#tags p:after{content:"";position:absolute;left:50%;bottom:-6px;width:12px;height:12px;margin-left:-6px;background:inherit;transform:rotate(45deg);border-radius:2px}#tags b{position:absolute;left:0;top:0;color:#fff;font-size:13px;font-weight:700;white-space:nowrap;text-shadow:0 1px 3px #000c,0 0 2px #000c}#tags i{position:absolute;left:0;top:0;width:56px;height:7px;border-radius:5px;background:#0c1a2bb8;padding:1.5px;box-sizing:border-box}#tags i:before{content:"";display:block;height:100%;width:var(--p);border-radius:4px;background:var(--c)}`; root.id = 'tags'; document.head.append(css); document.body.append(root);
  const put = (el, p, lift) => { el.hidden = !p; if (p) el.style.transform = `translate(${p[0].toFixed(1)}px,${(p[1] - lift).toFixed(1)}px) translate(-50%,-100%)`; };
  /** Behind a wall nothing is shown; looked up a few times a second. */
  const visible = (id, h, i) => { if (!clear.has(id) || (beat + i) % 8 === 0) clear.set(id, seen(h)); return clear.get(id); };
  return {
    tick(sim, clock, events) { beat++; let i = 0;
      for (const e of events) if (e.type === 'say' && e.id) { said.get(e.id)?.el.remove(); const el = document.createElement('p'); el.textContent = e.text; root.append(el); said.set(e.id, { el, until: clock + 1.6 + e.text.length * 0.09 }); }
      for (const [id, s] of said) { const h = headOf(id); if (!h || clock > s.until) { s.el.remove(); said.delete(id); } else put(s.el, screen(h), 20); }
      for (const [id, b] of names) if (!sim.things.get(id)?.label) { b.remove(); names.delete(id); clear.delete(id); }
      for (const [id, b] of bars) if (sim.things.get(id)?.bar == null || !sim.things.get(id).alive) { b.remove(); bars.delete(id); clear.delete(id); }
      for (const t of sim.things.values()) if (t.label && t.alive) { let b = names.get(t.id); if (!b) { b = document.createElement('b'); root.append(b); names.set(t.id, b); } if (b.textContent !== t.label) b.textContent = t.label; const h = headOf(t.id); put(b, visible(t.id, h, i++) ? screen(h) : null, t.bar != null ? 14 : 4); }
      for (const t of sim.things.values()) if (t.bar != null && t.alive) { let b = bars.get(t.id); if (!b) { b = document.createElement('i'); root.append(b); bars.set(t.id, b); } const v = Math.max(0, Math.min(1, t.bar)); b.style.setProperty('--p', `${(v * 100).toFixed(1)}%`); b.style.setProperty('--c', v > 0.5 ? '#5fd36a' : v > 0.25 ? '#ffc23d' : '#ff5a4f'); const h = headOf(t.id); put(b, visible(t.id, h, i++) ? screen(h) : null, 4); }
    },
    clear() { root.textContent = ''; said.clear(); bars.clear(); names.clear(); clear.clear(); },
  };
}
