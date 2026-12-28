// Talking, choosing, shop, bag: one window for all of it. The answer is an input like any key ("choose 2"), so tests and recordings can give it.
const LINE = ['text', 'note', 'icon', 'count', 'off'], WINDOW = ['who', 'title', 'text', 'note', 'options', 'grid', 'close', 'live'], str = (v) => typeof v === 'string' || typeof v === 'number';
const only = (o, allowed, what) => { for (const k of Object.keys(o)) if (!allowed.includes(k)) throw new Error(`ask: ${what} has an unknown field "${k}". It knows ${allowed.join(', ')}.`); };

/** The spoken form for tests and error messages: "1 Yes, 2 No" */
export const choices = (p) => (p.page < p.text.length - 1 || !p.options.length ? 'choose (go on)' : [...p.options.map((o, i) => `${i + 1} ${o.text ?? o.icon}${o.note === undefined ? '' : ` (${o.note})`}${o.off ? ' [off]' : ''}`), ...(p.close ? ['0 close'] : [])].join(', '));

export function createAsk(state, emit, halt, files) {
  const waiting = []; let pick = null; state.panel = null;
  const open = ([p, f]) => { state.panel = p; pick = f; if (!p.live) halt(); emit('ask', null, { text: `${p.who ? `${p.who}: ` : ''}${p.text[0] ?? p.title ?? ''}`, choices: choices(p) }); };
  return {
    /** ask('text') · ask('text', ['Yes', 'No'], (i) => ...) · ask({ who, title, text, options, ... }, (i, option) => ...) */
    ask(what, options, then) {
      const o = what && typeof what === 'object' && !Array.isArray(what) ? { ...what } : { text: what, options }; if (typeof options === 'function' && then === undefined) then = options; if (o.options === options && typeof options === 'function') o.options = [];
      only(o, WINDOW, 'the window'); const list = o.options ?? []; if (!Array.isArray(list)) throw new Error('ask: options is a list: ["Yes", "No"] or [{ "text": "Sword", "note": "30 coins", "icon": "🗡", "off": coins < 30 }].');
      const p = { ...o, text: [o.text ?? []].flat().map(String), page: 0, close: o.close ?? false, options: list.map((x, i) => { const l = str(x) ? { text: String(x) } : { ...x }; only(l, LINE, `option ${i + 1}`); if (!str(l.text) && !l.icon) throw new Error(`ask: option ${i + 1} needs a text or an icon.`); if (/\.(png|jpe?g|webp|avif|svg|gif)$/i.test(l.icon ?? '') && !files[l.icon]) throw new Error(`ask: ${l.icon} is not loaded. Add it at the top of the scene: "assets": ["${l.icon}"].`); return l; }) };
      if (!p.text.length && !p.options.length && !p.title) throw new Error('ask: nothing to show. Give a text or options.'); if (p.options.length && p.options.every((l) => l.off) && !p.close) throw new Error('ask: every option is off, so nobody could ever go on. Add "close": true.');
      if (then !== undefined && typeof then !== 'function') throw new Error('ask: the last value is a function that gets the number of the option (0 is the first) and the option.'); if (state.panel) waiting.push([p, then]); else open([p, then]);
    },
    /** n: 1 is the first option (also before the last page was read), 0 closes, true goes on reading. */
    answer(n) {
      const p = state.panel, f = pick, more = p?.page < p?.text.length - 1; if (!p) throw new Error(`choose: nothing is asked at frame ${state.frame}.`); if (more && n === true) { p.page++; return; }
      const i = n === true ? (p.options.length ? NaN : -1) : n - 1, o = p.options[i]; if (n === 0 ? !p.close && p.options.length : p.options.length && !o || o?.off) throw new Error(`choose ${n === true ? '' : n}: ${o?.off ? 'this option is off' : 'not possible here'}. There is: ${choices(p)}.`);
      state.panel = pick = null; if (n) emit('chose', null, { text: o ? String(o.text ?? o.icon) : undefined, n: o ? n : undefined }); f?.(o ? i : -1, o); if (!state.panel && waiting.length) open(waiting.shift());
    },
  };
}
