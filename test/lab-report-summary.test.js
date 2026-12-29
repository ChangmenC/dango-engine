// Round 11 hardened G09 (H65-H72): Offline release tarball entry self-checks (normal & debug,
// verifying test/lab/* never ships), missing browser & optional tool skip-vs-fail separation,
// CLI vs MCP consistency, and strict acceptance summary tool (test/lab/report-summary.mjs)
// with real Node TAP positive/negative runs and corrupted/adversarial false-success counterexamples.
// Pure-Node offline suite; runs cleanly in both npm test and npm run test:light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatText, parseJsonReport, parseTap, summarizeFiles, summarizeInputs } from './lab/report-summary.mjs';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const DANGO = join(HOME, 'dango.js');
const MCP = join(HOME, 'attach', 'mcp.js');
const SUMMARY_CLI = join(HOME, 'test', 'lab', 'report-summary.mjs');

function makeTemp(prefix) {
  return mkdtempSync(join(tmpdir(), prefix));
}

function cleanNodeEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.NODE_OPTIONS;
  delete env.DANGO_LIGHT;
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function linkNodeModules(dir) {
  const dst = join(dir, 'node_modules');
  const src = join(HOME, 'node_modules');
  if (process.platform === 'win32') {
    const r = spawnSync('cmd', ['/c', 'mklink', '/J', dst, src], { windowsHide: true });
    if (r.status !== 0) throw new Error('failed to junction node_modules');
  } else {
    spawnSync('ln', ['-s', src, dst]);
  }
}

function unlinkNodeModules(dir) {
  const dst = join(dir, 'node_modules');
  if (!existsSync(dst)) return;
  if (process.platform === 'win32') spawnSync('cmd', ['/c', 'rmdir', dst], { windowsHide: true });
  else rmSync(dst, { force: true });
}

test('H65 & H66: offline lean and debug release tarballs exclude test/lab tools and pass entry self-checks', { timeout: 60000 }, () => {
  const work = makeTemp('dango-g09-release-');
  const outDir = join(work, 'tarballs');
  const leanDir = join(work, 'lean');
  const dbgDir = join(work, 'dbg');
  const gameDir = join(work, 'game');
  mkdirSync(outDir, { recursive: true });
  mkdirSync(leanDir, { recursive: true });
  mkdirSync(dbgDir, { recursive: true });
  mkdirSync(gameDir, { recursive: true });

  writeFileSync(join(gameDir, 'scene.json'), JSON.stringify({
    name: 'release-smoke',
    win: 'goal',
    player: { at: [0, 0.2, 0] },
    things: [
      { id: 'floor', box: [16, 1, 6], at: [4, -0.5, 0] },
      { id: 'flag', kind: 'goal', box: [1.4, 2, 1.4], at: [6, 1, 0] },
    ],
  }, null, 2));

  try {
    const build = spawnSync(process.execPath, [join(HOME, 'tools', 'release.mjs'), outDir], {
      cwd: HOME,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 45000,
    });
    assert.equal(build.status, 0, build.stderr || build.stdout);
    const tgzs = readdirSync(outDir).filter((f) => f.endsWith('.tgz')).sort();
    const leanTgz = tgzs.find((f) => /^dango-engine-\d/.test(f));
    const dbgTgz = tgzs.find((f) => /^dango-engine-debug-\d/.test(f));
    assert.ok(leanTgz, `missing lean tarball in ${tgzs.join(', ')}`);
    assert.ok(dbgTgz, `missing debug tarball in ${tgzs.join(', ')}`);

    assert.equal(spawnSync('tar', ['-xzf', join(outDir, leanTgz), '-C', leanDir], { windowsHide: true }).status, 0);
    assert.equal(spawnSync('tar', ['-xzf', join(outDir, dbgTgz), '-C', dbgDir], { windowsHide: true }).status, 0);

    const leanPkg = join(leanDir, 'package');
    const dbgPkg = join(dbgDir, 'package');

    // Neither tarball may ship test/ or test/lab/ or tools/lab/
    for (const [label, pkgDir] of [['lean', leanPkg], ['debug', dbgPkg]]) {
      assert.equal(existsSync(join(pkgDir, 'test')), false, `${label} tarball must NOT ship test/`);
      assert.equal(existsSync(join(pkgDir, 'tools', 'lab')), false, `${label} tarball must NOT ship tools/lab/`);
      assert.equal(existsSync(join(pkgDir, 'tools', 'release.mjs')), false, `${label} tarball must exclude release.mjs`);
    }

    assert.equal(existsSync(join(leanPkg, 'debug')), false, 'H65 lean tarball must not ship debug/');
    assert.equal(existsSync(join(leanPkg, 'dango.js')), true);
    linkNodeModules(leanPkg);
    const leanHelp = spawnSync(process.execPath, [join(leanPkg, 'dango.js'), 'help'], { cwd: gameDir, encoding: 'utf8', windowsHide: true });
    assert.equal(leanHelp.status, 0, leanHelp.stderr);
    const leanChk = spawnSync(process.execPath, [join(leanPkg, 'dango.js'), 'check', 'scene.json'], { cwd: gameDir, encoding: 'utf8', windowsHide: true });
    assert.equal(leanChk.status, 0, leanChk.stdout + leanChk.stderr);
    assert.match(leanChk.stdout, /OK: no problems found/);

    assert.equal(existsSync(join(dbgPkg, 'debug', 'server.js')), true, 'H66 debug tarball must include debug/server.js');
    linkNodeModules(dbgPkg);
    const dbgChk = spawnSync(process.execPath, [join(dbgPkg, 'dango.js'), 'check', 'scene.json'], { cwd: gameDir, encoding: 'utf8', windowsHide: true });
    assert.equal(dbgChk.status, 0, dbgChk.stdout + dbgChk.stderr);
    const dbgKnobs = spawnSync(process.execPath, [join(dbgPkg, 'dango.js'), 'knobs', 'scene.json'], { cwd: gameDir, encoding: 'utf8', windowsHide: true });
    assert.equal(dbgKnobs.status, 0, dbgKnobs.stdout + dbgKnobs.stderr);
  } finally {
    unlinkNodeModules(join(leanDir, 'package'));
    unlinkNodeModules(join(dbgDir, 'package'));
    rmSync(work, { recursive: true, force: true });
  }
});

test('H67 & H68: missing browser preserves logic results and missing optional Blender separates skip vs fail', () => {
  const dir = makeTemp('dango-g09-light-');
  const mixTest = join(dir, 'mixed.test.js');
  writeFileSync(mixTest, `
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, blender } from ${JSON.stringify(new URL('../tools/browser.js', import.meta.url).href)};
test('logic pass stays pass without browser', () => { assert.equal(2 + 2, 4); });
test('gpu check skips when browser missing', () => { const p = chromium(); throw new Error('launch failed: ' + p); });
test('optional blender check skips cleanly', () => { blender(); });
test('real logic failure stays fail (not misclassified as skip)', () => { assert.equal(1, 2); });
`);
  try {
    const env = cleanNodeEnv();
    const r = spawnSync(process.execPath, [
      '--test', '--test-concurrency=1', '--test-reporter=tap',
      '--import', './test/light.js',
      mixTest,
    ], { cwd: HOME, encoding: 'utf8', windowsHide: true, env });
    assert.equal(r.status, 1, `real logic failure must still exit 1 under test:light:\nSTDOUT:\n${r.stdout}\nSTDERR:\n${r.stderr}`);
    const parsed = parseTap(r.stdout, 'mixed.tap');
    assert.deepEqual(parsed.errors, [], `real Node TAP must parse cleanly without false errors: ${parsed.errors.join(' | ')}`);
    const summary = summarizeInputs([parsed]);
    assert.equal(summary.counts.pass, 1);
    assert.equal(summary.counts.skip, 2);
    assert.equal(summary.counts.fail, 1);
    assert.equal(summary.ok, false);
    assert.equal(summary.verdict, 'FAIL');

    const doc = spawnSync(process.execPath, [DANGO, 'doctor', '--quick'], {
      cwd: HOME,
      encoding: 'utf8',
      windowsHide: true,
      env: { ...env, BLENDER_EXE: join(dir, 'no-such-blender.exe') },
    });
    assert.ok(doc.status === 0 || doc.status === 1, 'doctor must exit cleanly');
    assert.match(doc.stdout + doc.stderr, /blender/i, 'doctor output must mention optional Blender status');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('H69: CLI and MCP stdio server return consistent structured check/play results on the same game', { timeout: 30000 }, async () => {
  const dir = makeTemp('dango-g09-mcp-');
  writeFileSync(join(dir, 'scene.json'), JSON.stringify({
    name: 'mcp-vs-cli',
    win: 'goal',
    player: { at: [0, 0.2, 0], speed: 6 },
    things: [
      { id: 'floor', box: [20, 1, 6], at: [4, -0.5, 0] },
      { id: 'flag', kind: 'goal', box: [1.4, 2, 1.4], at: [5, 1, 0] },
    ],
  }, null, 2));

  try {
    const cliCheck = JSON.parse(spawnSync(process.execPath, [DANGO, 'check', 'scene.json', '--json'], { cwd: dir, encoding: 'utf8', windowsHide: true }).stdout.trim());
    const cliPlay = JSON.parse(spawnSync(process.execPath, [DANGO, 'play', 'scene.json', 'right 90', '--json'], { cwd: dir, encoding: 'utf8', windowsHide: true }).stdout.trim());

    const mcp = spawn(process.execPath, [MCP, '--root', dir], { cwd: HOME, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const reqs = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'game', arguments: { args: 'check scene.json --json' } } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'game', arguments: { args: 'play scene.json "right 90" --json' } } },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'game', arguments: { args: 'check ../outside.json --json' } } },
    ];
    let buf = '';
    const answers = new Map();
    const done = new Promise((ok, no) => {
      const t = setTimeout(() => { mcp.kill(); no(new Error('MCP timeout')); }, 20000);
      mcp.stdout.on('data', (d) => {
        buf += d.toString();
        for (const line of buf.split('\n')) {
          if (!line.trim()) continue;
          try {
            const msg = JSON.parse(line);
            if (msg.id !== undefined) answers.set(msg.id, msg);
          } catch {}
        }
        buf = buf.endsWith('\n') ? '' : buf.split('\n').at(-1);
        if (answers.size >= reqs.length) { clearTimeout(t); ok(); }
      });
    });
    for (const r of reqs) mcp.stdin.write(JSON.stringify(r) + '\n');
    await done;
    mcp.stdin.end();
    await new Promise((r) => mcp.once('exit', r));

    const mcpCheck = JSON.parse(answers.get(2).result.content[0].text.split('\n').at(-1));
    const mcpPlay = JSON.parse(answers.get(3).result.content[0].text.split('\n').at(-1));
    const mcpOutside = JSON.parse(answers.get(4).result.content[0].text);

    assert.equal(mcpCheck.ok, cliCheck.ok);
    assert.equal(mcpPlay.ok, cliPlay.ok);
    assert.equal(mcpPlay.status, cliPlay.status);
    assert.equal(mcpPlay.hash, cliPlay.hash);
    assert.equal(mcpOutside.ok, false);
    assert.equal(mcpOutside.code, 'OUTSIDE');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('G09 real Node TAP positive and negative suites (flat, nested subtests, describe suites, timeout/cancelled)', () => {
  const dir = makeTemp('dango-g09-realtap-');
  const env = cleanNodeEnv();
  const runTap = (file) => spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=tap', file], {
    cwd: dir,
    encoding: 'utf8',
    windowsHide: true,
    env,
  });

  try {
    // 1. Real positive TAP with flat test + nested subtests + describe/it suite
    const posFile = join(dir, 'pos.test.js');
    writeFileSync(posFile, `
import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
test('flat green', () => assert.equal(1 + 1, 2));
test('nested green', async (t) => {
  await t.test('sub A', () => assert.ok(true));
  await t.test('sub B', () => assert.ok(true));
});
describe('suite green', () => {
  it('spec 1', () => assert.equal('a', 'a'));
  it('spec 2', () => assert.equal('b', 'b'));
});
`);
    const posRun = runTap(posFile);
    assert.equal(posRun.status, 0, posRun.stderr);
    const posParsed = parseTap(posRun.stdout, 'pos.tap');
    assert.deepEqual(posParsed.errors, [], `positive real TAP errors: ${posParsed.errors.join(' | ')}`);
    const posSum = summarizeInputs([posParsed]);
    assert.equal(posSum.ok, true);
    assert.equal(posSum.verdict, 'PASS');
    assert.equal(posSum.counts.pass, 6); // flat + nested + subA + subB + spec1 + spec2

    // 2. Real negative TAP: passing subtest + failing top-level sibling + parent throwing after subtest
    const negNestedFile = join(dir, 'neg-nested.test.js');
    writeFileSync(negNestedFile, `
import test from 'node:test';
import assert from 'node:assert/strict';
test('parent with green child', async (t) => {
  await t.test('inner ok', () => assert.ok(true));
});
test('parent throws after green child', async (t) => {
  await t.test('inner ok 2', () => assert.ok(true));
  throw new Error('parent boom');
});
test('top-level failing sibling', () => assert.equal(1, 2));
`);
    const negNestedRun = runTap(negNestedFile);
    assert.equal(negNestedRun.status, 1);
    const negNestedParsed = parseTap(negNestedRun.stdout, 'neg-nested.tap');
    assert.deepEqual(negNestedParsed.errors, [], `negative real TAP errors: ${negNestedParsed.errors.join(' | ')}`);
    const negNestedSum = summarizeInputs([negNestedParsed]);
    assert.equal(negNestedSum.ok, false);
    assert.equal(negNestedSum.verdict, 'FAIL');
    assert.equal(negNestedSum.counts.fail, 2, 'must capture BOTH throwing parent and top-level failing sibling');

    // 3. Real negative TAP: timeout / cancelled test
    const timeoutFile = join(dir, 'timeout.test.js');
    writeFileSync(timeoutFile, `
import test from 'node:test';
test('quick pass', () => {});
test('timed out test', { timeout: 30 }, async () => { await new Promise((r) => setTimeout(r, 300)); });
`);
    const toRun = runTap(timeoutFile);
    assert.equal(toRun.status, 1);
    const toParsed = parseTap(toRun.stdout, 'timeout.tap');
    assert.deepEqual(toParsed.errors, [], `timeout real TAP errors: ${toParsed.errors.join(' | ')}`);
    const toSum = summarizeInputs([toParsed]);
    assert.equal(toSum.ok, false);
    assert.equal(toSum.verdict, 'CANCELLED');
    assert.equal(toSum.counts.cancelled, 1);
    assert.equal(toSum.counts.pass, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('G09 adversarial counterexamples: rejects all 5 Astra false-success bugs + corrupted/truncated samples', () => {
  // Exact 5 false-success cases + extra corrupt cases must ALL yield ok=false
  const tapNegatives = {
    nestedTopFailLost: 'TAP version 13\n    ok 1 - inner\n    1..1\nok 1 - parent\nnot ok 2 - failed sibling\n1..2',
    summaryContradiction: 'TAP version 13\nok 1 - green\n1..1\n# tests 1\n# pass 0\n# fail 0\n# skipped 1',
    duplicateNumber: 'TAP version 13\nok 1 - one\nok 1 - another\n1..2',
    outOfRangeNumber: 'TAP version 13\nok 1 - one\nok 3 - three\n1..2',
    parentOkChildFail: 'TAP version 13\n    not ok 1 - inner red\n    1..1\nok 1 - lying parent\n1..1',
    unclosedSubtest: 'TAP version 13\n    ok 1 - orphan\n    1..1\n',
    missingSubtestPlan: 'TAP version 13\n    ok 1 - no plan\nok 1 - parent\n1..1',
    truncatedYaml: 'TAP version 13\nok 1 - green\n  ---\n  duration_ms: 1.2\n1..1',
    bailOut: 'TAP version 13\nok 1 - green\nBail out! crashed\n1..1',
    missingTopPlan: 'TAP version 13\nok 1 - started only\n',
  };
  for (const [name, tap] of Object.entries(tapNegatives)) {
    const parsed = parseTap(tap, `${name}.tap`);
    const sum = summarizeInputs([parsed]);
    assert.equal(sum.ok, false, `TAP counterexample "${name}" MUST NOT return ok=true (got ${JSON.stringify(sum)})`);
  }

  const jsonNegatives = {
    emptyBenchObjects: { results: [{ id: 'H38', plain: {}, batched: {} }] },
    nanBenchMetrics: { results: [{ id: 'H33', plain: { calls: 100, samples: 0, cpuP50: 1 }, batched: { calls: 2, samples: 10, cpuP50: 0.2 } }] },
    topLevelOkFalseWithErrors: { ok: false, errors: ['runner failed'], cases: [{ name: 'x', status: 'pass' }] },
    topLevelOkFalseNoErrors: { ok: false, cases: [{ name: 'x', status: 'pass' }] },
    topLevelErrorsOnly: { ok: true, errors: ['background crash'], cases: [{ name: 'x', status: 'pass' }] },
    topLevelErrorString: { error: 'fatal error', cases: [{ name: 'x', status: 'pass' }] },
    nonZeroExitCode: { exitCode: 1, cases: [{ name: 'x', status: 'pass' }] },
    contradictoryOkTrue: { ok: true, cases: [{ name: 'x', status: 'fail' }] },
    allSkipped: { complete: true, cases: [{ name: 'gpu', status: 'skip', reason: 'no gpu' }] },
    incompleteFlag: { complete: false, cases: [{ name: 'x', status: 'pass' }] },
    // R15 G15-01 Astra counterexamples + strict type/schema/contradiction guards
    stringFalseOk: { ok: 'false', cases: [{ name: 'example', status: 'pass' }] },
    stringTrueOk: { ok: 'true', cases: [{ name: 'example', status: 'pass' }] },
    numericOk: { ok: 1, cases: [{ name: 'example', status: 'pass' }] },
    conflictingCasesAndTests: { cases: [{ name: 'example', status: 'pass' }], tests: [{ name: 'broken', status: 'fail' }] },
    conflictingCasesAndResults: { cases: [{ name: 'example', status: 'pass' }], results: [{ id: 'H33', plain: { calls: 1, samples: 1, cpuP50: 1 }, batched: { calls: 1, samples: 1, cpuP50: 1 } }] },
    contradictoryCasePassOkFalse: { cases: [{ name: 'broken', status: 'pass', ok: false, error: 'startup failed' }] },
    contradictoryCasePassErrorOnly: { cases: [{ name: 'broken', status: 'pass', error: 'runtime panic' }] },
    contradictoryCasePassNonZeroExit: { cases: [{ name: 'broken', status: 'pass', exitCode: 2 }] },
    contradictoryCaseNonBoolOk: { cases: [{ name: 'broken', status: 'pass', ok: 'false' }] },
    contradictoryCountsMismatch: { ok: true, counts: { pass: 1, fail: 1 }, cases: [{ name: 'example', status: 'pass' }] },
    contradictoryTotalMismatch: { ok: true, total: 2, cases: [{ name: 'example', status: 'pass' }] },
    unknownVerdictString: { verdict: 'PARTIAL', cases: [{ name: 'example', status: 'pass' }] },
    nonBoolTruncated: { truncated: 'true', cases: [{ name: 'example', status: 'pass' }] },
  };
  for (const [name, obj] of Object.entries(jsonNegatives)) {
    const parsed = parseJsonReport(JSON.stringify(obj), `${name}.json`);
    const sum = summarizeInputs([parsed]);
    assert.equal(sum.ok, false, `JSON counterexample "${name}" MUST NOT return ok=true (got ${JSON.stringify(sum)})`);
    assert.ok(sum.inputErrors.length > 0 || sum.counts.fail > 0 || sum.counts.pass === 0, `${name} must surface failure/inputErrors`);
  }

  // Positive control with strict boolean ok=true and matching counts MUST succeed
  const validControl = parseJsonReport(JSON.stringify({
    ok: true,
    complete: true,
    truncated: false,
    total: 1,
    counts: { pass: 1, fail: 0, skip: 0, cancelled: 0, untested: 0 },
    cases: [{ name: 'example', status: 'pass', ok: true, exitCode: 0 }],
  }), 'control.json');
  assert.deepEqual(validControl.errors, []);
  const controlSum = summarizeInputs([validControl]);
  assert.equal(controlSum.ok, true);
  assert.equal(controlSum.verdict, 'PASS');

  // Verify CLI exit code, JSON, and text output stay strictly aligned on Astra R15 contradictions
  const cliDir = makeTemp('dango-g09-r15-cli-');
  try {
    const r15Bad = [
      ['string-false.json', { ok: 'false', cases: [{ name: 'example', status: 'pass' }] }],
      ['conflict-cols.json', { cases: [{ name: 'example', status: 'pass' }], tests: [{ name: 'broken', status: 'fail' }] }],
      ['contradict-case.json', { cases: [{ name: 'broken', status: 'pass', ok: false, error: 'startup failed' }] }],
    ];
    for (const [fname, payload] of r15Bad) {
      const fpath = join(cliDir, fname);
      writeFileSync(fpath, JSON.stringify(payload));
      const rJson = spawnSync(process.execPath, [SUMMARY_CLI, fpath, '--format', 'json'], { encoding: 'utf8', windowsHide: true });
      const rText = spawnSync(process.execPath, [SUMMARY_CLI, fpath, '--format', 'text'], { encoding: 'utf8', windowsHide: true });
      assert.equal(rJson.status, 1, `${fname} JSON CLI must exit 1`);
      assert.equal(rText.status, 1, `${fname} text CLI must exit 1`);
      const parsed = JSON.parse(rJson.stdout);
      assert.equal(parsed.ok, false, `${fname} JSON ok must be false`);
      assert.equal(parsed.verdict, 'INVALID_INPUT', `${fname} verdict must be INVALID_INPUT`);
      assert.match(rText.stdout, /Acceptance Verdict: INVALID_INPUT \(ok=false\)/, `${fname} text verdict must match JSON`);
    }
  } finally {
    rmSync(cliDir, { recursive: true, force: true });
  }

  // Positive benchmark JSON with real numeric metrics MUST succeed
  const validBench = parseJsonReport(JSON.stringify({
    errors: [],
    results: [{
      id: 'H33',
      label: '100 static objects',
      plain: { calls: 100, triangles: 1200, samples: 24, cpuP50: 1.5, cpuP95: 2.1, rafP50: 16.6, rafP95: 17.2 },
      batched: { calls: 1, triangles: 1200, samples: 24, cpuP50: 0.4, cpuP95: 0.6, rafP50: 16.6, rafP95: 17.0 },
      verdict: 'batched_faster',
    }],
  }), 'bench.json');
  assert.deepEqual(validBench.errors, []);
  const benchSum = summarizeInputs([validBench]);
  assert.equal(benchSum.ok, true);
  assert.equal(benchSum.verdict, 'PASS');
});

test('H70, H71 & H72: CLI report-summary.mjs formats text/JSON, rejects corrupt files with exit 1, and outputs coverage gaps + Top 3 ROI', () => {
  const dir = makeTemp('dango-g09-summary-');
  try {
    const tapSample = [
      'TAP version 13',
      'ok 1 - pure logic check',
      'not ok 2 - broken invariant',
      'ok 3 - webgpu check # SKIP needs a browser with a graphics card',
      'not ok 4 - long soak # CANCELLED timeout',
      '1..4',
      '# tests 4',
      '# pass 1',
      '# fail 1',
      '# skipped 1',
      '# cancelled 1',
    ].join('\n');
    const jsonSample = JSON.stringify({
      complete: true,
      cases: [
        { name: 'fixture-a', status: 'pass' },
        { name: 'mobile-device', status: 'untested', reason: 'no physical phone' },
      ],
    });
    const fTap = join(dir, 'suite.tap');
    const fJson = join(dir, 'extra.json');
    writeFileSync(fTap, tapSample);
    writeFileSync(fJson, jsonSample);

    const mixed = summarizeFiles([fTap, fJson]);
    assert.deepEqual(mixed.inputErrors, []);
    assert.equal(mixed.counts.pass, 2);
    assert.equal(mixed.counts.fail, 1);
    assert.equal(mixed.counts.skip, 1);
    assert.equal(mixed.counts.cancelled, 1);
    assert.equal(mixed.counts.untested, 1);
    assert.equal(mixed.ok, false);
    assert.equal(mixed.verdict, 'FAIL');
    assert.ok(mixed.coverageGaps.length >= 3);
    assert.equal(mixed.recommendations.length, 3);
    assert.match(formatText(mixed), /Top 3 ROI Next Actions:/);

    const fCorrupt = join(dir, 'corrupt.json');
    const fTruncTap = join(dir, 'truncated.tap');
    const fAllSkip = join(dir, 'allskip.json');
    const fBadStatus = join(dir, 'badstatus.json');
    writeFileSync(fCorrupt, '{"cases": [broken');
    writeFileSync(fTruncTap, 'TAP version 13\nok 1 - started only\n');
    writeFileSync(fAllSkip, JSON.stringify({ complete: true, cases: [{ name: 'gpu', status: 'skip', reason: 'no gpu' }] }));
    writeFileSync(fBadStatus, JSON.stringify({ ok: false, errors: ['runner failed'], cases: [{ name: 'x', status: 'pass' }] }));

    for (const badFile of [fCorrupt, fTruncTap, fAllSkip, fBadStatus, join(dir, 'missing.json')]) {
      const cli = spawnSync(process.execPath, [SUMMARY_CLI, badFile, '--format', 'json'], { encoding: 'utf8', windowsHide: true });
      assert.equal(cli.status, 1, `H71 must exit 1 on ${badFile}`);
      const parsed = JSON.parse(cli.stdout);
      assert.equal(parsed.ok, false, `H71 must set ok=false on ${badFile}`);
    }

    const fClean = join(dir, 'clean.json');
    const outFile = join(dir, 'summary.out.json');
    writeFileSync(fClean, JSON.stringify({ complete: true, cases: [{ name: 'c1', status: 'pass' }, { name: 'c2', status: 'pass' }] }));
    const okCli = spawnSync(process.execPath, [SUMMARY_CLI, fClean, '--format', 'json', '--out', outFile], { encoding: 'utf8', windowsHide: true });
    assert.equal(okCli.status, 0, okCli.stderr);
    const cleanOut = JSON.parse(okCli.stdout);
    assert.equal(cleanOut.ok, true);
    assert.equal(cleanOut.verdict, 'PASS');
    assert.equal(cleanOut.recommendations.length, 3);
    assert.equal(existsSync(outFile), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
