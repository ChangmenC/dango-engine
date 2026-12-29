// Handing a game to the next AI: doctor says what is there, init sets a folder up and can be taken back, summary is one screen that runs nothing, patch changes one value and only that.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process'; import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const X = fileURLToPath(new URL('../dango.js', import.meta.url)), base = mkdtempSync(join(tmpdir(), 'dango handover ')), run = (cwd, ...a) => new Promise((r) => execFile(process.execPath, [X, ...a], { cwd }, (e, out, err) => r({ code: e?.code ?? 0, out: `${out}${err}`.trim() })));
after(() => rmSync(base, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }));
const SCENE = { name: 'Hand over', win: 'goal', logic: 'rules.js', player: { at: [-3, 0.1, 0], speed: 6 }, things: [{ id: 'ground', box: [30, 1, 6], at: [5, -0.5, 0] }, { id: 'crate', box: [1, 1, 1], at: [2, 0.5, 0], mass: 4 }, { id: 'coin', kind: 'coin', at: [4, 1, 0], repeat: { count: [3, 1, 1], step: [1, 0, 0] } }, { id: 'save', kind: 'checkpoint', at: [8, 1, 0] }, { id: 'end', kind: 'goal', at: [14, 1, 0] }] };
const clean = (name) => { const d = join(base, name); mkdirSync(d); writeFileSync(join(d, 'scene.json'), JSON.stringify({ ...SCENE, logic: 'rules.js' }, null, 1)); writeFileSync(join(d, 'rules.js'), 'export function tick() {}\n'); return d; };
const game = (name) => { const d = join(base, name); mkdirSync(d); writeFileSync(join(d, 'scene.json'), JSON.stringify(SCENE, null, 1)); writeFileSync(join(d, 'rules.js'), `import { writeFileSync } from 'node:fs';\nimport { help } from './help.js';\nwriteFileSync(${JSON.stringify(join(d, 'ran.txt'))}, 'ran');\nexport function start(sim) { help(sim); }\nexport function tick() {}\n`); writeFileSync(join(d, 'help.js'), 'export const help = () => {};\n'); writeFileSync(join(d, 'scene.test.txt'), 'reach: right until x > 13 max 400 => won\nsafe: right 30 => deaths == 0\n'); return d; };

test('doctor names node, engine, browser, the folder and the AI clients, each with what to do', async (t) => {
  const { browsers } = await import('../tools/browser.js'); if (!browsers().length) return t.skip('no browser on this computer to start (doctor says so in its browser row)');
  const d = clean('doctor'), r = await run(d, 'doctor'); assert.equal(r.code, 0, r.out);
  for (const part of ['node', 'engine', 'browser', 'blender', 'this folder', 'AI clients']) assert.match(r.out, new RegExp(`^(ok|NO) +${part} `, 'm'), part);
  assert.match(r.out, /^ok +browser .*(WebGPU|WebGL 2)/m, 'the browser was started'); assert.match(r.out, /this folder +a dango game: scene\.json, its data is right/); const bad = game('doctor-bad'), b = await run(bad, 'doctor', '--quick'); assert.equal(b.code, 1); assert.match(b.out, /^NO +this folder .*1 errors/m, 'node:fs in the rules breaks the page'); assert.ok(!existsSync(join(bad, 'ran.txt')), 'doctor ran nothing of the game');
  const quick = await run(d, 'doctor', '--quick'); assert.match(quick.out, /not started: --quick/);
});
test('doctor: Blender is optional, a wrong BLENDER_EXE is a NO that says what to do', async () => {
  const d = clean('doctor-blender'), env = (v) => { const e = { ...process.env }; if (v === undefined) delete e.BLENDER_EXE; else e.BLENDER_EXE = v; return e; }, go = (v) => new Promise((r) => execFile(process.execPath, [X, 'doctor', '--quick'], { cwd: d, env: env(v) }, (e, out, err) => r({ code: e?.code ?? 0, out: `${out}${err}` })));
  const lost = join(base, 'no blender here', 'blender.exe'), bad = await go(lost); assert.equal(bad.code, 1, bad.out); assert.match(bad.out, /^NO +blender .*no blender here.*\(BLENDER_EXE\) did not start: ENOENT/m); assert.match(bad.out, /next: set BLENDER_EXE to a blender(\.exe)? that starts, or remove it/);
  const own = await go(process.env.BLENDER_EXE); assert.equal(own.code, 0, own.out); assert.match(own.out, /^ok +blender +(\d[\w.]* \(.+\)|none found \(optional: only import, bake and render need it\)\n +next: install Blender)/m, 'found with its version, or missing without failing doctor');
});
/** Three placeholder Blenders in a Blender Foundation folder of a made-up Program Files, nothing else on PATH; the real environment comes back after. Windows only. */
const fakeBlenders = async (fn) => { const pf = join(base, 'program files'), keep = Object.fromEntries(['ProgramFiles', 'ProgramFiles(x86)', 'PATH', 'BLENDER_EXE'].map((k) => [k, process.env[k]]));
  for (const v of ['Blender 5.9', 'Blender 5.10', 'Blender 4.5']) { mkdirSync(join(pf, 'Blender Foundation', v), { recursive: true }); writeFileSync(join(pf, 'Blender Foundation', v, 'blender.exe'), 'placeholder'); }
  try { process.env.ProgramFiles = pf; delete process.env['ProgramFiles(x86)']; process.env.PATH = ''; delete process.env.BLENDER_EXE; await fn(pf, await import('../tools/browser.js')); }
  finally { for (const [k, v] of Object.entries(keep)) if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
const WINDOWS = { skip: process.platform !== 'win32' && 'the Blender Foundation folder is Windows only' };
test('blenders() only looks: BLENDER_EXE first if it is there, then the newest in Blender Foundation by number (5.10 before 5.9)', WINDOWS, () => fakeBlenders((pf, { blenders }) => {
  assert.deepEqual(blenders().map((p) => p.slice(pf.length + 20)), ['Blender 5.10\\blender.exe', 'Blender 5.9\\blender.exe', 'Blender 4.5\\blender.exe']);
  const own = join(base, 'own blender.exe'); writeFileSync(own, 'placeholder'); process.env.BLENDER_EXE = own; assert.equal(blenders()[0], own); assert.equal(blenders().length, 4);
  process.env.BLENDER_EXE = join(base, 'gone.exe'); assert.equal(blenders().length, 3, 'a BLENDER_EXE that is not there is not listed');
}));
test('blender() starts the first of blenders(), or a wrong BLENDER_EXE so that its mistake is seen', WINDOWS, () => fakeBlenders((pf, { blenders, blender }) => {
  assert.equal(blender(), blenders()[0]); assert.match(blender(), /Blender 5\.10/); process.env.BLENDER_EXE = join(base, 'gone.exe'); assert.equal(blender(), join(base, 'gone.exe'));
}));
test('init keeps what is not its own (a skill of the same name, another "dango" server, its own words between the marks); --undo without an init touches nothing', async () => {
  const d = clean('init-theirs'), files = { '.claude/skills/dango-game/SKILL.md': '---\nname: dango-game\ndescription: mine\n---\nMy own skill.\n', '.mcp.json': JSON.stringify({ mcpServers: { dango: { command: 'python', args: ['my_dango.py'] }, other: { command: 'x' } } }), 'AGENTS.md': '# Mine\n\n<!-- dango -->\nmy own words\n<!-- /dango -->\n' };
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } const same = () => { for (const [f, t] of Object.entries(files)) assert.equal(readFileSync(join(d, f), 'utf8'), t, f); };
  const never = await run(d, 'init', '--undo'); assert.equal(never.code, 0); assert.match(never.out, /never run here.*nothing is taken back/); same(); assert.ok(!existsSync(join(d, '.claude/dango-install.json')));
  const dry = await run(d, 'init', '--dry'); for (const f of ['dango-game/SKILL.md: kept', '.mcp.json: kept', 'AGENTS.md: kept']) assert.ok(dry.out.includes(f), `${f}\n${dry.out}`); assert.match(dry.out, /dango-threejs\/SKILL\.md: new/); same();
  const one = await run(d, 'init'); assert.equal(one.code, 1, 'no MCP entry of dango\'s, so no real call: not set up'); assert.match(one.out, /kept: \.mcp\.json has a server called "dango" of its own/); assert.match(one.out, /a real call: game "how publish" -> not made/); same(); assert.ok(existsSync(join(d, '.claude/skills/dango-threejs/SKILL.md')));
  const undo = await run(d, 'init', '--undo'); assert.equal(undo.code, 0); assert.match(undo.out, /taken back .*\.claude\/skills\/dango-threejs\/SKILL\.md/); same(); assert.ok(!existsSync(join(d, '.claude/skills/dango-threejs')), 'its own skill went'); assert.ok(!existsSync(join(d, '.claude/dango-install.json')), 'and its record'); assert.ok(!existsSync(join(d, '.dango')), 'no .dango in a game folder');
});
test('init after somebody changed its files: again keeps their changes, --undo takes back only dango\'s part', async () => {
  const d = clean('init-edited'); writeFileSync(join(d, 'AGENTS.md'), 'Mine.\n'); assert.equal((await run(d, 'init', '--quick')).code, 0);
  const skill = join(d, '.claude/skills/dango-game/SKILL.md'), mine = `${readFileSync(skill, 'utf8')}\nMy line.\n`; writeFileSync(skill, mine);
  const m = JSON.parse(readFileSync(join(d, '.mcp.json'), 'utf8')); m.mcpServers.dango.env = { MINE: '1' }; writeFileSync(join(d, '.mcp.json'), JSON.stringify(m, null, 2) + '\n'); writeFileSync(join(d, 'AGENTS.md'), `${readFileSync(join(d, 'AGENTS.md'), 'utf8')}\nAfter dango.\n`);
  const again = await run(d, 'init', '--quick'); assert.equal(again.code, 0, again.out); assert.match(again.out, /kept: \.claude\/skills\/dango-game\/SKILL\.md is not the one dango wrote/); assert.equal(readFileSync(skill, 'utf8'), mine); assert.deepEqual(JSON.parse(readFileSync(join(d, '.mcp.json'), 'utf8')).mcpServers.dango.env, { MINE: '1' }, 'what they put into dango\'s entry stays');
  const undo = await run(d, 'init', '--undo'); assert.equal(undo.code, 0); assert.match(undo.out, /kept: \.claude\/skills\/dango-game\/SKILL\.md: changed since dango wrote it/); assert.equal(readFileSync(skill, 'utf8'), mine, 'an edited skill stays');
  assert.equal(readFileSync(join(d, 'AGENTS.md'), 'utf8'), 'Mine.\n\nAfter dango.\n', 'the dango note went, their lines stayed'); assert.ok(!existsSync(join(d, '.mcp.json')), 'dango made .mcp.json and only its entry was in it'); assert.ok(!existsSync(join(d, '.claude/skills/dango-threejs')));
  assert.match((await run(d, 'init', '--undo')).out, /never run here/);
});
test('init sets a folder up and proves it with a real call; again changes nothing; --dry shows, --undo takes back only its own', async () => {
  const d = clean('init'); writeFileSync(join(d, 'AGENTS.md'), 'My notes.\n'); writeFileSync(join(d, '.mcp.json'), JSON.stringify({ mcpServers: { mine: { command: 'x' } } }));
  const dry = await run(d, 'init', '--dry'); assert.equal(dry.code, 0); assert.match(dry.out, /nothing was written/); assert.match(dry.out, /\.mcp\.json: changes/); assert.match(dry.out, /dango-game\/SKILL\.md: new/); assert.equal(readFileSync(join(d, 'AGENTS.md'), 'utf8'), 'My notes.\n');
  const one = await run(d, 'init'); assert.equal(one.code, 0, one.out); assert.match(one.out, /MCP answers .* 7 tools/); assert.match(one.out, /a real call: game "how publish" -> /); const snap = () => ['AGENTS.md', '.mcp.json', '.claude/skills/dango-game/SKILL.md'].map((f) => readFileSync(join(d, f), 'utf8')), first = snap();
  const two = await run(d, 'init'); assert.equal(two.code, 0); assert.deepEqual(snap(), first, 'a second init writes the same'); assert.match((await run(d, 'init', '--dry')).out, /AGENTS\.md: as it is/);
  const undo = await run(d, 'init', '--undo'); assert.equal(undo.code, 0); assert.equal(readFileSync(join(d, 'AGENTS.md'), 'utf8'), 'My notes.\n'); assert.deepEqual(JSON.parse(readFileSync(join(d, '.mcp.json'), 'utf8')), { mcpServers: { mine: { command: 'x' } } }); assert.ok(!existsSync(join(d, '.claude/skills/dango-game')));
  assert.match((await run(d, 'init', '--undo')).out, /nothing of dango/);
});
test('summary: one screen, the parts and the tests, nothing of the game runs; its stamp tells when it is old', async () => {
  const d = game('summary'), r = await run(d, 'summary', 'scene.json'); assert.equal(r.code, 0, r.out); assert.ok(!existsSync(join(d, 'ran.txt')), 'nothing ran'); assert.ok(r.out.length < 2000, `${r.out.length} characters`);
  for (const has of [/"Hand over", 1 level/, /win: goal/, /coin 3/, /goal 1 \(end\)/, /checkpoint 1 \(save\)/, /rules: rules\.js \(\d+ lines; exports start, tick; imports help\.js\)/, /tests: 2 kept in scene\.test\.txt: reach, safe/, /next: dango test scene\.json|next: node .* test scene\.json/]) assert.match(r.out, has);
  const stamp = /stamp ([0-9a-f]{7})/.exec(r.out)[1]; assert.match((await run(d, 'summary', 'scene.json', '--since', stamp)).out, /nothing changed since/);
  writeFileSync(join(d, 'help.js'), 'export const help = () => { };\n'); assert.match((await run(d, 'summary', 'scene.json', '--since', stamp)).out, /changed since/, 'a change in a file it imports counts');
});
test('patch: one value by id and field, the rest of the file as it was; the old value is checked, a wrong scene refused, and it can be taken back', async () => {
  const d = game('patch'), file = join(d, 'scene.json'), text = readFileSync(file, 'utf8'), long = text; // what is written by hand stays character for character
  const dry = await run(d, 'patch', 'scene.json', 'crate.at.0', '3', '--dry'); assert.equal(dry.code, 0, dry.out); assert.match(dry.out, /crate\.at\.0: 2 -> 3 {3}\(not written: --dry\)/); assert.equal(readFileSync(file, 'utf8'), text);
  const ok = await run(d, 'patch', 'scene.json', 'crate.at.0', '3', '--was', '2'); assert.equal(ok.code, 0, ok.out); const now = readFileSync(file, 'utf8'); assert.equal(JSON.parse(now).things[1].at[0], 3); assert.equal(now.replace(/("at": \[\n\s+)3,/, '$12,'), long, 'nothing else moved');
  const stale = await run(d, 'patch', 'scene.json', 'crate.at.0', '4', '--was', '2'); assert.equal(stale.code, 1); assert.match(stale.out, /is 3 now, not 2: nothing was changed/);
  const bad = await run(d, 'patch', 'scene.json', 'crate.mass', '"heavy"'); assert.equal(bad.code, 1); assert.match(bad.out, /would not be right.*"mass" is a number/s); assert.equal(readFileSync(file, 'utf8'), now);
  for (const [a, says] of [['coin.1.at', /made by "repeat" of "coin"/], ['crat.at', /no thing called "crat".*crate/]]) { const r = await run(d, 'patch', 'scene.json', a, '1'); assert.equal(r.code, 1); assert.match(r.out, says); }
  assert.equal((await run(d, 'patch', 'scene.json', 'player.speed', '8')).code, 0); assert.equal(JSON.parse(readFileSync(file, 'utf8')).player.speed, 8);
  assert.equal((await run(d, 'patch', 'scene.json', '--undo')).code, 0); assert.equal(readFileSync(file, 'utf8'), now, 'the last one taken back'); writeFileSync(file, now.replace('"Hand over"', '"Mine"'));
  const clash = await run(d, 'patch', 'scene.json', '--undo'); assert.equal(clash.code, 1); assert.match(clash.out, /changed after the patch.*nothing was taken back/s); assert.match(readFileSync(file, 'utf8'), /"Mine"/);
  assert.ok(readdirSync(d).every((f) => !f.endsWith('.tmp')));
});
test('patch and its undo do all or nothing: a broken or unwritable undo record, a scene that cannot be written', async () => {
  const d = clean('patch-guard'), file = join(d, 'scene.json'), rec = join(d, '.dango', 'patches', 'scene.json'), scene = readFileSync(file, 'utf8'), tmps = (dir) => readdirSync(dir).filter((f) => f.endsWith('.tmp'));
  mkdirSync(dirname(rec), { recursive: true }); const broken = '[{"address":"crate.at.0","before":"{'; writeFileSync(rec, broken);
  const a = await run(d, 'patch', 'scene.json', 'crate.at.0', '3'); assert.equal(a.code, 1); assert.match(a.out, /undo record .* is not valid JSON .*: nothing was changed/); assert.equal(readFileSync(file, 'utf8'), scene, 'the scene as it was'); assert.equal(readFileSync(rec, 'utf8'), broken, 'the record as it was');
  const u = await run(d, 'patch', 'scene.json', '--undo'); assert.equal(u.code, 1); assert.match(u.out, /not valid JSON .*: nothing was taken back/); assert.equal(readFileSync(file, 'utf8'), scene);
  rmSync(join(d, '.dango'), { recursive: true }); mkdirSync(join(d, '.dango')); writeFileSync(join(d, '.dango', 'patches'), 'a file where the folder of the record would be');
  const b = await run(d, 'patch', 'scene.json', 'crate.at.0', '3'); assert.equal(b.code, 1); assert.match(b.out, /the undo record .* could not be written .*: nothing was changed/); assert.equal(readFileSync(file, 'utf8'), scene); rmSync(join(d, '.dango'), { recursive: true });
  if (process.platform === 'win32') { /* a read-only file cannot be replaced on Windows: the two places where the second of two writes fails */
    assert.equal((await run(d, 'patch', 'scene.json', 'crate.at.0', '3')).code, 0); const kept = readFileSync(rec, 'utf8'), patched = readFileSync(file, 'utf8');
    chmodSync(file, 0o444); try { const c = await run(d, 'patch', 'scene.json', 'crate.at.0', '4'); assert.equal(c.code, 1); assert.match(c.out, /could not be written .*it is as it was, and so is the undo record/); assert.equal(readFileSync(file, 'utf8'), patched); assert.equal(readFileSync(rec, 'utf8'), kept, 'the record went back'); } finally { chmodSync(file, 0o644); }
    chmodSync(rec, 0o444); try { const e = await run(d, 'patch', 'scene.json', '--undo'); assert.equal(e.code, 1); assert.match(e.out, /the undo record .* could not be written .*nothing was taken back, scene\.json is as it was/); assert.equal(readFileSync(file, 'utf8'), patched, 'the scene went back to the patched text'); assert.equal(readFileSync(rec, 'utf8'), kept); } finally { chmodSync(rec, 0o644); }
    assert.equal((await run(d, 'patch', 'scene.json', '--undo')).code, 0); assert.equal(readFileSync(file, 'utf8'), scene, 'and then it is taken back'); assert.deepEqual(tmps(dirname(rec)), []); }
  assert.deepEqual(tmps(d), [], 'nothing half written is left');
});
test('what the blind take-over asked for: why a coin is out, how high one reaches, distinct lines in a patch, where the history is', async () => {
  const d = clean('reach'), f = join(d, 'scene.json'), s = JSON.parse(readFileSync(f, 'utf8')); s.things[2] = { id: 'high', kind: 'coin', at: [4, 9, 0] }; s.win = 'goal+all-coins'; writeFileSync(f, JSON.stringify(s, null, 1)); writeFileSync(join(d, 'scene.test.txt'), 'all: right 200 => coins == 1\n');
  const c = await run(d, 'check', 'scene.json'); assert.match(c.out, /WARN high: looks unreachable .*the floor under it is at y 0, a jumping player touches up to about y 3\.64, it is at y 9\. The win needs every coin, so the game cannot be won like this\. Move it lower or closer/);
  const t = await run(d, 'test', 'scene.json'); assert.match(t.out, /not taken: high at \[4, 9, 0\] \(out of reach: the floor under it is at y 0, a jump reaches about y 3\.64\)/);
  const p = await run(d, 'patch', 'scene.json', 'high.at', '[4, 1, 0]', '--dry'); assert.match(p.out, /^- (\d+): .*\n- (?!\1)\d+: /m, 'each removed line has its own number'); assert.match((await run(d, 'patch', 'scene.json', 'high.at', '[4, 1, 0]')).out, /old text is kept in \.dango\/patches/);
  assert.match((await run(d, 'summary', 'scene.json')).out, /changes: no git here, so earlier values are not kept; .* patch kept its own in \.dango\/patches/); assert.equal((await run(d, 'test', 'scene.json')).code, 0);
});
