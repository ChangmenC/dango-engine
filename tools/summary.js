// dango summary: one screen for whoever takes a game over: what it is, where its parts are, what is kept as tests and how to run them. It reads files; nothing of the game runs.
// A12 r3 candidate: keeps default output within ~2000 chars even across 300 assets or 24 broken levels by grouping repeated issues by type (with first actionable sample, affected level count, omitted count, and --full expansion), reading each project file once per summary call, and never letting errors swallow entry or recovery commands.
import { createHash } from 'node:crypto'; import { spawnSync } from 'node:child_process'; import { existsSync, readFileSync } from 'node:fs'; import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { normalize } from '../engine/schema.js'; import { parseJson } from './json.js'; import { reach } from './pack.js'; import { readTests, testFile } from './test.js';

const short = (s) => createHash('sha1').update(s).digest('hex').slice(0, 7);
const CORE_EXT = new Set(['.json', '.js', '.mjs', '.cjs', '.txt']);
const trimErr = (msg, max = 110) => {
  const one = String(msg ?? '').replace(/\s+/g, ' ').trim();
  return one.length <= max ? one : `${one.slice(0, max - 1)}…`;
};

/** The files a game is made of, in a fixed order: levels, the files they name, rules and views with their imports, kept tests. Does not load binary assets twice or blind the summary when one asset or later level is broken. */
async function parts(first) {
  const levels = [], files = new Set(), textCache = new Map();
  const readText = (f) => {
    if (textCache.has(f)) return textCache.get(f);
    const t = readFileSync(f, 'utf8');
    textCache.set(f, t);
    return t;
  };
  for (let f = resolve(first); f && !levels.some((l) => l.file === f);) {
    let text, raw, scene, loadError = null;
    try {
      text = readText(f);
      raw = parseJson(text);
      const res = normalize(raw);
      if (res.errors.length) throw new Error(res.errors[0]);
      scene = res.scene;
    } catch (e) {
      if (levels.length === 0) throw e;
      loadError = String(e?.message ?? e).split('\n')[0];
    }
    const d = dirname(f);
    levels.push({ file: f, scene: scene ?? null, loadError });
    files.add(f);
    if (scene) {
      for (const x of scene.files) files.add(resolve(d, x));
      for (const k of ['logic', 'view']) {
        if (!scene[k]) continue;
        const target = resolve(d, scene[k]);
        if (existsSync(target)) for (const g of reach(target)) files.add(g);
        else files.add(target);
      }
    }
    const t = testFile(f); if (existsSync(t)) files.add(t);
    f = scene?.next ? resolve(dirname(resolve(first)), scene.next) : null;
  }
  return { levels, files: [...files], textCache };
}

/** Single-pass file hashing: reads each asset/file at most ONCE while preserving exact stamp semantics (matching template `${buf}` utf8 conversion). */
function hashAllFiles(files, textCache = new Map()) {
  const fileHashes = new Map(), missingFiles = [];
  const whole = createHash('sha1');
  for (let idx = 0; idx < files.length; idx++) {
    const f = files[idx];
    if (idx > 0) whole.update('\n');
    whole.update(`${f}\n`);
    if (existsSync(f)) {
      let buf;
      if (textCache.has(f)) {
        const t = textCache.get(f);
        buf = Buffer.from(t, 'utf8');
        fileHashes.set(f, short(buf));
        whole.update(t);
      } else {
        buf = readFileSync(f);
        fileHashes.set(f, short(buf));
        const asUtf8 = buf.toString('utf8');
        whole.update(asUtf8);
        if (CORE_EXT.has(extname(f).toLowerCase())) textCache.set(f, asUtf8);
      }
    } else {
      fileHashes.set(f, 'MISSING');
      missingFiles.push(f);
    }
  }
  return { now: whole.digest('hex').slice(0, 7), fileHashes, missingFiles, textCache };
}

/** The stamp of a game as it is now: changes with ANY of its files (never truncated). */
export async function stamp(first) {
  const { files, textCache } = await parts(first);
  return hashAllFiles(files, textCache).now;
}

function summarizeList(items, limit, full) {
  if (full || items.length <= limit) return items.join(', ');
  return `${items.slice(0, limit).join(', ')}, +${items.length - limit}`;
}

export async function summary(first, { since, full = false, budget = 2000 } = {}) {
  const here = process.cwd(), rel = (f) => relative(here, f).replaceAll('\\', '/') || '.', out = [];
  let p;
  try { p = await parts(first); } catch (e) { return `${first} does not load: ${String(e?.message ?? e).split('\n')[0]}\nnext: dango check ${first}`; }

  // Single-pass hash of every file in p.files (including the 300th asset, without reading any file twice).
  const { now, fileHashes, missingFiles, textCache } = hashAllFiles(p.files, p.textCache);
  if (since) return since === now ? `nothing changed since ${since}: the summary still holds` : `changed since ${since} (now ${now}): dango summary ${first}`;

  const getCachedText = (f) => {
    if (textCache.has(f)) return textCache.get(f);
    if (!existsSync(f)) return '';
    const t = readFileSync(f, 'utf8');
    textCache.set(f, t);
    return t;
  };

  // Inspect each level upfront so issues (broken tests / missing files / broken later levels) are NEVER hidden behind long lists.
  const levelInfos = p.levels.map(({ file, scene, loadError }, idx) => {
    const by = new Map();
    if (scene) for (const t of scene.things) { const k = t.kind ?? 'solid'; by.set(k, [...(by.get(k) ?? []), t.id]); }
    const rulesInfo = [];
    if (scene) for (const k of ['logic', 'view']) {
      if (!scene[k]) continue;
      const f = resolve(dirname(file), scene[k]);
      const exists = existsSync(f);
      const code = exists ? getCachedText(f) : '';
      const names = [...code.matchAll(/^export\s+(?:async\s+)?(?:function\s*\*?\s*|const\s+|let\s+)([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
      const more = exists ? [...reach(f)].filter((g) => g !== f).map(rel) : [];
      rulesInfo.push({ k, f, exists, lines: code ? code.split('\n').length : 0, names, more });
    }
    const tf = testFile(file);
    let tests = null, testError = null;
    if (existsSync(tf)) {
      try { tests = readTests(getCachedText(tf)); }
      catch (e) { testError = String(e?.message ?? e).split('\n')[0]; }
    }
    const missingCode = rulesInfo.filter((r) => !r.exists);
    const hasIssue = Boolean(loadError || testError || missingCode.length);
    return { idx, file, scene, loadError, by, rulesInfo, tf, tests, testError, missingCode, hasIssue };
  });

  let collapsed = false;
  const folderHint = !full && here.length > 90 ? `…${here.slice(-86)}` : here;
  const header = `${rel(resolve(first))}: "${p.levels[0].scene.name}", ${p.levels.length} level${p.levels.length > 1 ? 's' : ''}; stamp ${now} (dango summary ${first} --since ${now}); folder ${folderHint}`;
  out.push(header);

  // Group critical issues by type so even 24 simultaneously broken levels stay concise, actionable, and never swallow entry/next commands.
  const loadErrs = levelInfos.filter((li) => li.loadError);
  const testErrs = levelInfos.filter((li) => li.testError);
  const missingRuleErrs = levelInfos.flatMap((li) => li.missingCode.map((r) => ({ li, r })));
  const issueLines = [];
  if (full) {
    const allNotes = [];
    if (missingFiles.length) allNotes.push(`missing ${missingFiles.length} file(s): ${missingFiles.map(rel).join(', ')}`);
    for (const li of loadErrs) allNotes.push(`${rel(li.file)} load error: ${li.loadError}`);
    for (const li of testErrs) allNotes.push(`${rel(li.tf)} test error: ${li.testError}`);
    for (const { li, r } of missingRuleErrs) allNotes.push(`${rel(li.file)} missing ${r.k}: ${rel(r.f)}`);
    if (allNotes.length) issueLines.push(`issues: ${allNotes.join(' | ')}`);
  } else {
    const groups = [];
    if (missingFiles.length) {
      if (missingFiles.length > 3) collapsed = true;
      groups.push(`missing files (${missingFiles.length}): ${summarizeList(missingFiles.map(rel), 3, false)}`);
    }
    if (loadErrs.length) {
      const sample = `${rel(loadErrs[0].file)}: ${trimErr(loadErrs[0].loadError, 90)}`;
      if (loadErrs.length <= 2) {
        groups.push(`scene load errors (${loadErrs.length} level${loadErrs.length > 1 ? 's' : ''}): ${loadErrs.map((li) => `${rel(li.file)}: ${trimErr(li.loadError, 80)}`).join('; ')}`);
      } else {
        collapsed = true;
        groups.push(`scene load errors (${loadErrs.length} levels): ${sample} (+${loadErrs.length - 1} more; --full)`);
      }
    }
    if (testErrs.length) {
      const sample = `${rel(testErrs[0].tf)}: ${trimErr(testErrs[0].testError, 90)}`;
      if (testErrs.length <= 2) {
        groups.push(`broken test file${testErrs.length > 1 ? 's' : ''} (${testErrs.length} level${testErrs.length > 1 ? 's' : ''}): ${testErrs.map((li) => `${rel(li.tf)}: ${trimErr(li.testError, 80)}`).join('; ')}`);
      } else {
        collapsed = true;
        groups.push(`broken test files (${testErrs.length} levels): ${sample} (+${testErrs.length - 1} more; --full)`);
      }
    }
    if (missingRuleErrs.length) {
      if (missingRuleErrs.length > 2) collapsed = true;
      groups.push(`missing scripts (${missingRuleErrs.length}): ${summarizeList(missingRuleErrs.map(({ r }) => rel(r.f)), 2, false)}`);
    }
    if (groups.length) issueLines.push(`issues: ${groups.join(' | ')}`);
  }
  out.push(...issueLines);

  // Decide which levels to render in detail when level chain is long:
  // Always keep entry (0); cap total detailed levels in brief mode to 3 so 24 broken levels cannot explode output,
  // while still naming a single/rare broken middle or last level directly.
  const showIdx = new Set();
  if (full || levelInfos.length <= 4) {
    levelInfos.forEach((_, i) => showIdx.add(i));
  } else {
    showIdx.add(0);
    const issueLevels = levelInfos.filter((li) => li.hasIssue && li.idx !== 0);
    if (issueLevels.length <= 2) {
      for (const li of issueLevels) showIdx.add(li.idx);
      showIdx.add(levelInfos.length - 1);
    } else {
      // Many broken levels: show entry + first other broken level (or last level if entry is only shown), summarize the rest.
      showIdx.add(levelInfos.length - 1);
      collapsed = true;
    }
  }

  const formatLevel = (li) => {
    const { file, scene, loadError, by, rulesInfo, tf, tests, testError } = li;
    const lines = [];
    if (loadError) {
      lines.push(`[${basename(file)}] ERROR: ${full ? loadError : trimErr(loadError, 120)}`);
      if (testError) lines.push(`  tests: ${rel(tf)} does not read: ${full ? testError : trimErr(testError, 100)}`);
      return lines;
    }
    const ids = (k, n = 4) => {
      const l = by.get(k) ?? [];
      return l.length ? `${k} ${l.length}${['goal', 'checkpoint', 'walker', 'car', 'trigger', 'hazard', 'spring'].includes(k) ? ` (${l.slice(0, n).join(', ')}${l.length > n ? ', ...' : ''})` : ''}` : null;
    };
    const modelStr = scene.models.length ? `; models ${summarizeList(scene.models.map((m) => `${m.id} (${m.file})`), 5, full)}` : '';
    const stripStr = scene.strips.length ? `; strips ${summarizeList(scene.strips.map((s) => s.id), 5, full)}` : '';
    if (!full && (scene.models.length > 5 || scene.strips.length > 5)) collapsed = true;
    lines.push(`${p.levels.length > 1 ? `[${basename(file)}] ` : ''}win: ${scene.win}${scene.online ? `, online ${scene.online.players}` : ''}; player at [${scene.player.at.join(', ')}]${scene.player.drive ? `, drives ${scene.player.drive}` : ''}; ${[...by.keys()].map((k) => ids(k)).filter(Boolean).join(', ')}${modelStr}${stripStr}`);
    if (!scene.logic && !scene.view) lines.push('  rules: none, picture: none (all of it is in the scene file)');
    else if (!scene.logic) lines.push('  rules: none (no logic file)');
    else if (!scene.view) lines.push('  picture: the engine\'s own (no view file)');
    for (const r of rulesInfo) {
      if (!r.exists) {
        lines.push(`  ${r.k === 'logic' ? 'rules' : 'picture'}: ${rel(r.f)} (MISSING)`);
        continue;
      }
      const impStr = r.more.length ? `; imports ${summarizeList(r.more, 4, full)}` : '';
      if (!full && r.more.length > 4) collapsed = true;
      lines.push(`  ${r.k === 'logic' ? 'rules' : 'picture'}: ${rel(r.f)} (${r.lines} lines; exports ${r.names.join(', ') || 'nothing'}${impStr})${r.k === 'view' ? ', runs in the browser only' : ''}`);
    }
    if (testError) {
      lines.push(`  tests: ${rel(tf)} does not read: ${full ? testError : trimErr(testError, 100)}`);
    } else if (tests) {
      const cap = full ? tests.length : 8;
      if (!full && tests.length > cap) collapsed = true;
      lines.push(`  tests: ${tests.length} kept in ${rel(tf)}: ${tests.slice(0, cap).map((x) => x.name).join(', ')}${tests.length > cap ? `, +${tests.length - cap}` : ''}; last result: unknown here (dango test ${rel(file)})`);
    } else {
      lines.push(`  tests: none kept${p.levels.length === 1 ? ` (dango test ${rel(file)} "name: steps => expectation" --keep)` : ''}`);
    }
    return lines;
  };

  let skippedRun = 0, skippedIssues = 0;
  const flushSkipped = (label) => {
    if (!skippedRun) return;
    const issueTag = skippedIssues ? `, ${skippedIssues} with issues` : '';
    out.push(`  ... +${skippedRun} ${label} level(s) omitted${issueTag} (use --full)`);
    collapsed = true;
    skippedRun = 0;
    skippedIssues = 0;
  };
  for (const li of levelInfos) {
    if (showIdx.has(li.idx)) {
      flushSkipped('middle');
      out.push(...formatLevel(li));
    } else {
      skippedRun++;
      if (li.hasIssue) skippedIssues++;
    }
  }
  flushSkipped('more');

  // Files & assets line: keep full listing when small or --full; otherwise group assets by extension with digest.
  const fullFilesLine = `files: ${p.files.map((f) => `${rel(f)} #${fileHashes.get(f)}`).join(', ')}`;
  if (full || (p.files.length <= 10 && fullFilesLine.length <= 360)) {
    out.push(fullFilesLine);
  } else {
    collapsed = true;
    const core = [], assets = [];
    for (const f of p.files) {
      const ext = extname(f).toLowerCase();
      if (CORE_EXT.has(ext)) core.push(f);
      else assets.push(f);
    }
    const segs = [];
    if (core.length) {
      const coreItems = core.map((f) => `${rel(f)} #${fileHashes.get(f)}`);
      segs.push(`core(${core.length}): ${summarizeList(coreItems, 5, false)}`);
    }
    if (assets.length) {
      const byExt = new Map();
      for (const f of assets) {
        const ext = extname(f).toLowerCase() || 'other';
        byExt.set(ext, (byExt.get(ext) ?? 0) + 1);
      }
      const counts = [...byExt.entries()].sort((a, b) => b[1] - a[1]).map(([e, n]) => `${n} ${e}`).join(', ');
      const assetDigest = short(assets.map((f) => `${rel(f)}:${fileHashes.get(f)}`).join('\n'));
      segs.push(`assets(${assets.length}): ${counts} [digest #${assetDigest}, all hashed in stamp]`);
    }
    out.push(`files: ${p.files.length} total — ${segs.join('; ')} (use --full)`);
  }

  // Git / patch changes
  const g = (...a) => spawnSync('git', a, { cwd: dirname(resolve(first)), encoding: 'utf8', windowsHide: true });
  const inside = g('rev-parse', '--show-toplevel');
  if (inside.status === 0) {
    const last = g('log', '-1', '--format=%h %cr: %s').stdout.trim();
    const dirty = g('status', '--porcelain', '--', ...p.files).stdout.trim().split('\n').filter(Boolean).map((l) => `${l.slice(3).replace(/^.*[\\/]/, '')} (${l.slice(0, 2).trim()})`);
    if (!full && dirty.length > 6) collapsed = true;
    out.push(`git: ${last ? `last commit ${last}` : 'no commit yet'}; ${dirty.length ? `changed since: ${summarizeList(dirty, 6, full)} (git diff shows how)` : 'nothing of the game changed since'}`);
  } else {
    const ps = join(dirname(resolve(first)), '.dango', 'patches');
    out.push(`changes: no git here, so earlier values are not kept${existsSync(ps) ? '; dango patch kept its own in .dango/patches' : ''}`);
  }

  out.push(`next: dango test ${first} (kept tests) | dango check ${first}`);
  out.push(`more: dango describe ${first} | dango patch ${first} <id>.<field> <val>${collapsed && !full ? ` | dango summary ${first} --full` : ''}`);

  // Hard budget guard for !full mode: ALWAYS keeps header, grouped issues banner, files, changes, next & more (with --full).
  let text = out.join('\n');
  if (!full && budget > 0 && text.length > budget && out.length > 6) {
    const headCount = 1 + issueLines.length;
    const keptHead = out.slice(0, headCount);
    const keptTail = out.slice(-4).map((l, idx) => (idx === 3 && !l.includes('--full') ? `${l} | dango summary ${first} --full` : l));
    const mid = out.slice(headCount, out.length - 4);
    const reserve = keptHead.join('\n').length + keptTail.join('\n').length + 90;
    const limit = Math.max(120, budget - reserve);
    const keptMid = [];
    let used = 0;
    let dropped = 0;
    for (const line of mid) {
      if (used + line.length + 1 <= limit) {
        keptMid.push(line);
        used += line.length + 1;
      } else {
        dropped++;
      }
    }
    if (dropped > 0) {
      keptMid.push(`  ... +${dropped} line(s) trimmed for ${budget}-char budget (dango summary ${first} --full)`);
    }
    text = [...keptHead, ...keptMid, ...keptTail].join('\n');
  }

  return text;
}
