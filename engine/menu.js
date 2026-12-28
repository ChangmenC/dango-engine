// The pause menu: go on, again, volume, mouse, own keys, full screen. Fetched the first time somebody pauses.
import { createPanel } from './panel.js';
const SIGNS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse: '🖱' }, NEVER = /^(KeyP|KeyM|Minus|Equal|Escape|F\d+|Meta.*)$/;
/** "KeyD" -> "D", "ShiftLeft" -> "Shift" */
export const keyName = (code, say) => SIGNS[code] ?? (code === 'Space' ? say.space : code.replace(/^(Key|Digit)/, '').replace(/(Left|Right)$/, ''));

/** binds: { right: ['KeyD', ...], ... }; bind(name, code) and bind() (all as before) change them. */
export function createMenu({ say, binds, bind, names, sound, mouse, resume, restart }) {
  let acts = [], spec = null; const panel = createPanel({ say, picture: String, done: (n) => (n === 0 ? resume() : acts[n - 1]?.()) });
  const show = (title, lines, more) => { acts = lines.map((l) => l.act); panel.show(spec = { title, text: [], page: 0, options: lines.map(({ act, ...l }) => l), mid: true, plain: true, away: true, close: say.resume, ...more }); };
  const keys = (waits) => show(waits ? say.pressKey : say.keysTitle, [
    ...Object.keys(names).map((k) => ({ text: names[k], note: waits === k ? '…' : keyName(binds[k][0], say), act: () => keys(k) })), { text: say.asBefore, act: () => { bind(); keys(); } }, { text: say.backTo, act: main }],
    waits ? { grab: (code) => { if (!NEVER.test(code)) bind(waits, code); keys(); } } : {});
  const main = () => show(say.pauseTitle, [
    ...(sound ? [{ text: say.volume, value: sound.level, set: (v) => { sound.level = v; } }] : []), ...(mouse ? [{ text: say.mouse, value: mouse.level, set: (v) => { mouse.level = v; } }] : []),
    ...(names ? [{ text: say.keysTitle, act: () => keys() }] : []), ...(document.documentElement.requestFullscreen ? [{ text: say.full, act: () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); } }] : []), { text: say.restart, act: () => { resume(); restart(); } }]);
  return { open: main, close: () => panel.show(null), pad: (s) => panel.pad(s) };
}
