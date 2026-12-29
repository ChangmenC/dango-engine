// Round 13 G13-09 & G14-06 (A12 independent candidate):
// Verifies summary default ~2000-char budget across 1/100/300 assets, long level chains,
// Chinese filenames/paths, many kept tests + broken test/missing asset visibility,
// last-asset mutation detection via --since, and full expansion via --full.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const DANGO = join(HOME, 'dango.js');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

function runSummary(cwd, ...args) {
  const r = spawnSync(process.execPath, [DANGO, 'summary', ...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
  });
  if (r.error) throw r.error;
  return { code: r.status, out: r.stdout, err: r.stderr };
}

test('A12 (G13-09): 1 / 100 / 300 assets stay within ~2000-char default budget while --since detects 300th asset change and --full expands all', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'dango-a12-assets-'));
  try {
    const metrics = [];
    for (const count of [1, 100, 300]) {
      const dir = join(base, `n${count}`);
      mkdirSync(dir);
      const assets = Array.from({ length: count }, (_, i) => `grass_dry_summer_diffuse_${String(i).padStart(3, '0')}.png`);
      for (const a of assets) writeFileSync(join(dir, a), PNG);
      writeFileSync(join(dir, 'scene.json'), JSON.stringify({
        name: `assets-${count}`,
        win: 'none',
        assets,
        things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }],
      }));

      const def = runSummary(dir, 'scene.json');
      assert.equal(def.code, 0, def.err);
      const longest = Math.max(...def.out.split('\n').map((l) => l.length));
      metrics.push({ count, chars: def.out.length, longest });
      assert.ok(def.out.length <= 2000, `count=${count} default summary ${def.out.length} > 2000 chars:\n${def.out}`);
      assert.ok(longest <= 360, `count=${count} longest line ${longest} > 360`);
      assert.match(def.out, /stamp ([0-9a-f]{7})/);
      assert.match(def.out, /next:/);

      if (count >= 100) {
        assert.match(def.out, new RegExp(`assets\\(${count}\\): ${count} \\.png`));
        assert.match(def.out, /--full/);
        const full = runSummary(dir, 'scene.json', '--full');
        assert.equal(full.code, 0);
        assert.equal((full.out.match(/grass_dry_summer_diffuse_/g) || []).length, count, `--full must list all ${count} assets`);
      }

      if (count === 300) {
        const stamp = /stamp ([0-9a-f]{7})/.exec(def.out)[1];
        assert.match(runSummary(dir, 'scene.json', '--since', stamp).out, /nothing changed since/);
        // Mutate the 300th (last) asset -> --since MUST detect change!
        writeFileSync(join(dir, assets[299]), Buffer.concat([PNG, Buffer.from('x')]));
        const after = runSummary(dir, 'scene.json', '--since', stamp);
        assert.equal(after.code, 0);
        assert.match(after.out, /changed since/, 'mutating the 300th asset must invalidate stamp/--since');
      }
    }
    t.diagnostic(`A12 asset scaling: ${JSON.stringify(metrics)}`);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('A12 (G13-09 & G14-06): long level chain, Chinese paths, 40 kept tests + broken test file + missing asset NEVER hide failures under budget', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'dango-a12-edge-'));
  const dir = join(base, '中文 关卡');
  mkdirSync(dir, { recursive: true });
  try {
    // 10-level chain with 40 kept tests on level 1, a broken test file on level 5, and a missing asset on level 10
    const assets = Array.from({ length: 120 }, (_, i) => `贴图_${String(i).padStart(3, '0')}.png`);
    for (let i = 0; i < 119; i++) writeFileSync(join(dir, assets[i]), PNG);
    // Deliberately leave assets[119] MISSING on disk!

    for (let lv = 1; lv <= 10; lv++) {
      const name = `第${lv}关.json`;
      const next = lv < 10 ? `第${lv + 1}关.json` : undefined;
      writeFileSync(join(dir, name), JSON.stringify({
        name: `关卡${lv}`,
        win: 'goal',
        ...(next ? { next } : {}),
        ...(lv === 1 ? { assets: assets.slice(0, 60) } : {}),
        ...(lv === 10 ? { assets: assets.slice(60) } : {}),
        things: [
          { id: 'floor', box: [20, 1, 6], at: [4, -0.5, 0] },
          { id: 'end', kind: 'goal', at: [8, 1, 0] },
        ],
      }));
    }
    // 40 valid tests on level 1
    writeFileSync(join(dir, '第1关.test.txt'), Array.from({ length: 40 }, (_, i) => `ok_${i + 1}: wait 1 => !lost`).join('\n') + '\n');
    // 1 broken/corrupted test line on middle level 5 (MUST NOT be hidden by level collapsing!)
    writeFileSync(join(dir, '第5关.test.txt'), 'broken_case_without_arrow\n');

    const def = runSummary(dir, '第1关.json');
    assert.equal(def.code, 0, def.err);
    t.diagnostic(`A12 10-level+120-asset+Chinese default chars=${def.out.length}`);
    assert.ok(def.out.length <= 2100, `budget exceeded: ${def.out.length} chars:\n${def.out}`);
    // Critical failure signals MUST stay visible in default summary!
    assert.match(def.out, /issues:/, 'must surface issues banner at top');
    assert.match(def.out, /贴图_119\.png/, 'must explicitly name the missing 120th asset');
    assert.match(def.out, /第5关\.test\.txt/, 'must surface broken test file even in middle level 5');
    assert.match(def.out, /40 kept in 第1关\.test\.txt/, 'must preserve test count');
    assert.match(def.out, /middle level\(s\) omitted/, 'must collapse normal middle levels');

    // --full expands all 10 levels and all 120 assets
    const full = runSummary(dir, '第1关.json', '--full');
    assert.equal(full.code, 0);
    assert.match(full.out, /\[第4关\.json\]/);
    assert.match(full.out, /\[第8关\.json\]/);
    assert.ok((full.out.match(/贴图_\d{3}\.png/g) || []).length >= 120, '--full must list every asset');
    assert.ok(full.out.length > def.out.length * 2, `--full (${full.out.length}) must expand beyond default (${def.out.length})`);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('A12 r3 (G15-02): 24 broken levels stay bounded with grouped diagnostics, single broken last level is pinpointed, bad root scene recovers, and assets are read once', async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'dango-a12-r3-'));
  const dir24 = join(base, '长路径_中文关卡集_测试二十四关');
  mkdirSync(dir24, { recursive: true });
  try {
    const data = { win: 'none', things: [{ id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0] }] };
    // 1. All 24 levels have broken .test.txt files -> default summary MUST stay <= 2000 chars (well under 2400) with grouped count + --full + recovery commands!
    for (let i = 0; i < 24; i++) {
      const next = i < 23 ? { next: `scene${i + 1}.json` } : {};
      writeFileSync(join(dir24, i ? `scene${i}.json` : 'scene.json'), JSON.stringify({ ...data, ...next }));
      writeFileSync(join(dir24, i ? `scene${i}.test.txt` : 'scene.test.txt'), 'bad: wait 1 => ');
    }
    const allBad = runSummary(dir24, 'scene.json');
    assert.equal(allBad.code, 0, allBad.err);
    t.diagnostic(`A12 r3 24-broken-levels default chars=${allBad.out.length}`);
    assert.ok(allBad.out.length <= 2000, `24 broken levels exceeded 2000 chars (${allBad.out.length}):\n${allBad.out}`);
    assert.match(allBad.out, /broken test files \(24 levels\)/);
    assert.match(allBad.out, /\+23 more/);
    assert.match(allBad.out, /--full/);
    assert.match(allBad.out, /next:.*test scene\.json/);

    const allBadFull = runSummary(dir24, 'scene.json', '--full');
    assert.equal(allBadFull.code, 0, allBadFull.err);
    assert.ok(allBadFull.out.includes('scene23.test.txt'), '--full must expose all 24 broken test files including scene23.test.txt');

    // 2. Only the 24th (last) level has a broken test file -> default summary MUST pinpoint scene23.test.txt directly!
    for (let i = 0; i < 23; i++) {
      writeFileSync(join(dir24, i ? `scene${i}.test.txt` : 'scene.test.txt'), 'ok: wait 1 => frame >= 1\n');
    }
    const lastOnlyBad = runSummary(dir24, 'scene.json');
    assert.equal(lastOnlyBad.code, 0, lastOnlyBad.err);
    assert.ok(lastOnlyBad.out.length <= 2000, `single last broken level exceeded 2000 chars (${lastOnlyBad.out.length})`);
    assert.match(lastOnlyBad.out, /scene23\.test\.txt/, 'single broken last level must be named directly in default summary');

    // 3. Corrupt root scene.json returns actionable check diagnostic without "undefined"
    const badRoot = join(base, 'bad-root');
    mkdirSync(badRoot);
    writeFileSync(join(badRoot, 'scene.json'), '{bad');
    const badRes = runSummary(badRoot, 'scene.json');
    assert.equal(badRes.code, 0, badRes.err);
    assert.match(badRes.out, /check scene\.json/);
    assert.doesNotMatch(badRes.out, /undefined/);

    // 4. Verify single-pass read (no duplicate readFileSync per asset in summary())
    const dirPerf = join(base, 'read-once');
    mkdirSync(dirPerf);
    const bigAssets = Array.from({ length: 40 }, (_, i) => `big_${String(i).padStart(2, '0')}.bin`);
    const payload = Buffer.alloc(64 * 1024, 0x41);
    for (const a of bigAssets) writeFileSync(join(dirPerf, a), payload);
    writeFileSync(join(dirPerf, 'scene.json'), JSON.stringify({ ...data, assets: bigAssets }));
    const fsMod = await import('node:fs');
    const origRead = fsMod.default.readFileSync;
    const readCounts = new Map();
    const { syncBuiltinESMExports } = await import('node:module');
    fsMod.default.readFileSync = function trackedRead(p, ...rest) {
      const key = String(p).replaceAll('\\', '/');
      if (key.includes('/read-once/big_')) readCounts.set(key, (readCounts.get(key) ?? 0) + 1);
      return origRead.call(this, p, ...rest);
    };
    syncBuiltinESMExports();
    try {
      const { summary: summaryFn, stamp: stampFn } = await import('../tools/summary.js');
      const sOut = await summaryFn(join(dirPerf, 'scene.json'));
      assert.ok(sOut.length <= 2000);
      assert.equal(readCounts.size, 40, 'all 40 assets must be hashed');
      const maxReads = Math.max(...readCounts.values());
      assert.equal(maxReads, 1, `each asset must be read AT MOST ONCE per summary() call, got max=${maxReads}`);
      const st = await stampFn(join(dirPerf, 'scene.json'));
      assert.ok(sOut.includes(`stamp ${st}`), 'summary() stamp must match stamp()');
    } finally {
      fsMod.default.readFileSync = origRead;
      syncBuiltinESMExports();
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
