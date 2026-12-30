// Real frames, no ?manual: the keyboard and mouse are those of a player. The menu example of MORE.md ("A menu of your own"), run as it is written: a press on the menu never reaches the game, closing gives the focus back, R shows it again and no key stays held.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core'; import { chromium as exe, FLAGS } from '../tools/browser.js'; import { start } from '../showcase/serve.js';
const root = dirname(dirname(fileURLToPath(import.meta.url))), dir = join(root, 'showcase', 'ours', `_menu${process.pid}`);
const example = /```js\n(\/\/ view\.js: a menu of your own[^]*?)```/.exec(readFileSync(join(root, 'MORE.md'), 'utf8'))?.[1];
let server, b;
before(async () => {
  assert.ok(example, 'MORE.md holds the menu example');
  mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'view.js'), example);
  writeFileSync(join(dir, 'scene.json'), JSON.stringify({ win: 'none', view: 'view.js', player: { at: [0, 0, 0] }, things: [{ id: 'g', box: [20, 1, 20], at: [0, -0.5, 0] }] }));
  server = await start(20000 + (process.pid + 7) % 20000); b = await chromium.launch({ executablePath: exe(), args: FLAGS });
});
after(async () => { await Promise.race([b?.close(), new Promise((r) => setTimeout(r, 2000))]); server?.close(); for (const f of ['view.js', 'scene.json']) try { unlinkSync(join(dir, f)); } catch {} try { rmdirSync(dir); } catch {} });

test('a menu of your own: presses stay in it, the focus comes back, R shows it again, nothing stays held', async () => {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  try {
    await p.goto(`http://127.0.0.1:${server.address().port}/engine/view.html?scene=ours/${dir.split(/[\\/]/).pop()}/scene.json`); await p.waitForFunction(() => window.__dango, null, { timeout: 60000 });
    const heard = () => p.evaluate(() => window.__dango.heard()), shown = () => p.evaluate(() => !document.getElementById('menu').hidden);
    assert.equal(await shown(), true, 'the menu is there at the start');
    assert.equal(await p.evaluate(() => document.activeElement?.dataset?.go), 'play', 'its first button has the focus, for the keyboard');
    // the mouse on a menu button: the game must not hear it as the action
    const box = await p.locator('#menu [data-go="board"]').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down();
    assert.equal((await heard()).action, false, 'a click on the menu is not the action'); await p.mouse.up();
    // keys while a menu button has the focus: the menu's, not the game's
    await p.evaluate(() => { window.__run0 = window.__dango.sim; }); await p.focus('#menu [data-go="board"]');
    await p.keyboard.down('Space'); assert.equal((await heard()).jump, false, 'Space on a button is not a jump'); await p.keyboard.up('Space');
    await p.keyboard.press('KeyR'); assert.equal(await shown(), true, 'the menu stays'); assert.equal(await p.evaluate(() => window.__dango.sim === window.__run0), true, 'R pressed on the menu does not start a new run behind it');
    // Play closes it and gives the focus back: Space is a jump again and does not press the button once more
    await p.click('#menu [data-go="play"]'); assert.equal(await shown(), false, 'Play closes it');
    assert.equal(await p.evaluate(() => document.activeElement === document.body), true, 'no button keeps the focus');
    await p.keyboard.down('Space'); assert.equal((await heard()).jump, true, 'Space reaches the game'); assert.equal(await shown(), false, 'and does not open the menu again'); await p.keyboard.up('Space');
    // a key held through R: the menu is back, and letting go on the menu reaches the game
    await p.keyboard.down('KeyW'); assert.equal((await heard()).z, -1, 'W held drives forward'); await p.keyboard.press('KeyR');
    assert.equal(await p.evaluate(() => window.__dango.sim !== window.__run0), true, 'R in the game is a new run'); assert.equal(await shown(), true, 'R (a new run) shows the menu again'); await p.keyboard.up('KeyW'); await p.waitForTimeout(200); /* real frames (no ?manual): a key pressed counts until the next frame, so that a short tap is not lost */ assert.equal((await heard()).z, 0, 'W let go on the menu is let go in the game too');
  } finally { await p.close(); }
});
