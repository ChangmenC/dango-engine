#!/usr/bin/env node
// Zero-dependency local acceptance summary tool for dango-engine (G09, test-only under test/lab/).
// Parses real Node.js `node --test --test-reporter=tap` streams (including nested subtests, suites,
// YAML diagnostics, skips, todos, and timeout/cancelled tests) as well as structured JSON reports.
// Strictly refuses to report ok=true on corrupt, truncated, contradictory, duplicate-numbered,
// empty-metric benchmark, or top-level-failed inputs.
// Usage:
//   node test/lab/report-summary.mjs <input1> [input2 ...] [--format both|text|json] [--out <file>]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function unquoteYaml(raw) {
  const s = raw.trim();
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1);
  }
  return s;
}

function validateScope(scope, source, errors, isRoot) {
  if (scope.plan === null) {
    errors.push(`${source}: truncated TAP ${isRoot ? 'stream' : `subtest at indent ${scope.indent}`} (missing plan 1..N)`);
  } else {
    if (scope.tests.length !== scope.plan) {
      errors.push(`${source}: incomplete TAP ${isRoot ? 'run' : `subtest at indent ${scope.indent}`} (plan expected ${scope.plan}, parsed ${scope.tests.length})`);
    }
    for (let k = 1; k <= scope.plan; k++) {
      if (!scope.seenNums.has(k)) {
        errors.push(`${source}: missing TAP test number ${k} in plan 1..${scope.plan} at indent ${scope.indent}`);
      }
    }
    for (const num of scope.seenNums) {
      if (num > scope.plan) {
        errors.push(`${source}: TAP test number ${num} exceeds plan 1..${scope.plan} at indent ${scope.indent}`);
      }
    }
  }
  if (scope.pendingChild) {
    errors.push(`${source}: orphaned subtest block at indent ${scope.pendingChild.indent} without parent test result`);
    scope.pendingChild = null;
  }
}

function hasFailingDescendant(scope) {
  if (!scope) return false;
  for (const t of scope.tests) {
    if (t.status === 'fail' || t.status === 'cancelled') return true;
    if (t.childScope && hasFailingDescendant(t.childScope)) return true;
  }
  return false;
}

function flattenScope(scope, nonSuiteItems, suiteItems, source, errors) {
  for (const t of scope.tests) {
    if (t.childScope) {
      flattenScope(t.childScope, nonSuiteItems, suiteItems, source, errors);
      if (t.ok && !t.directive && hasFailingDescendant(t.childScope)) {
        errors.push(`${source}: TAP hierarchy contradiction ("${t.name}" reported ok despite failing/cancelled subtest)`);
      }
    }
    if (t.isSuite) {
      suiteItems.push(t);
      // If a describe() suite itself failed (e.g. before/after hook error) with no failed child tests, keep the failure visible.
      if ((t.status === 'fail' || t.status === 'cancelled') && !hasFailingDescendant(t.childScope)) {
        nonSuiteItems.push({ source, name: t.name, status: t.status, reason: t.reason ?? 'suite hook failure', isTodo: false });
      }
    } else {
      nonSuiteItems.push(t);
    }
  }
}

/** Parses a TAP-13 / node:test stream strictly across arbitrary nesting depths. */
export function parseTap(text, source = 'tap') {
  const lines = String(text ?? '').split(/\r?\n/);
  const errors = [];
  const declared = {
    tests: null,
    suites: null,
    pass: null,
    fail: null,
    skipped: null,
    cancelled: null,
    todo: null,
  };
  let sawTapVersion = false;
  let bailedOut = false;

  const makeScope = (indent) => ({
    indent,
    tests: [],
    seenNums: new Set(),
    plan: null,
    planSeenCount: 0,
    pendingChild: null,
  });

  const root = makeScope(0);
  const stack = [root];

  let yamlState = null; // { indent, target }
  let lastTest = null;

  const finalizeYaml = () => {
    if (!yamlState) return;
    const { target } = yamlState;
    yamlState = null;
    if (!target) return;
    if (target.yaml.type === 'suite') {
      target.isSuite = true;
    }
    const ft = String(target.yaml.failureType ?? '');
    if (!target.ok && !target.directive && /^(testTimeoutFailure|cancelledByParent|cancelled)$/i.test(ft)) {
      target.status = 'cancelled';
      target.reason = target.yaml.error || ft;
    } else if (!target.ok && !target.reason && target.yaml.error) {
      target.reason = target.yaml.error;
    }
  };

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const raw = lines[lineIdx];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const indent = raw.length - raw.trimStart().length;

    // Inside a YAML diagnostic block following a test point
    if (yamlState) {
      if (indent === yamlState.indent && trimmed === '...') {
        finalizeYaml();
        continue;
      }
      if (indent === yamlState.indent) {
        const kv = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(trimmed);
        if (kv && kv[2] !== '|-' && kv[2] !== '|') {
          yamlState.target.yaml[kv[1]] = unquoteYaml(kv[2]);
        }
      }
      continue;
    }

    // Detect start of YAML diagnostic block for the immediately preceding test point
    if (trimmed === '---' && lastTest && indent > lastTest.indent) {
      yamlState = { indent, target: lastTest };
      continue;
    }

    if (/^TAP version \d+$/.test(trimmed) && indent === 0) {
      sawTapVersion = true;
      continue;
    }

    if (/^Bail out!(?:\s|$)/i.test(trimmed)) {
      bailedOut = true;
      errors.push(`${source}: TAP Bail out (${trimmed})`);
      continue;
    }

    // Root-level Node TAP summary comments
    if (indent === 0) {
      const sumM = /^#\s*(tests|suites|pass|fail|skipped|cancelled|todo)\s+(\d+)$/.exec(trimmed);
      if (sumM) {
        const key = sumM[1];
        const val = Number(sumM[2]);
        if (declared[key] !== null && declared[key] !== val) {
          errors.push(`${source}: conflicting TAP summary # ${key} (${declared[key]} vs ${val})`);
        }
        declared[key] = val;
        continue;
      }
    }

    // Ignore other comments (e.g. `# Subtest: ...`, `# duration_ms ...`, diagnostic lines)
    if (trimmed.startsWith('#')) continue;

    // Plan line: 1..N (optional # SKIP comment)
    const planM = /^1\.\.(\d+)(?:\s+#\s*(.*))?$/.exec(trimmed);
    const testM = !planM ? /^(ok|not ok)\s+(\d+)(?:\s*-\s*|\s+|$)(.*)$/.exec(trimmed) : null;
    if (!planM && !testM) {
      // Unnumbered test point or malformed TAP directive
      if (/^(ok|not ok)\b/.test(trimmed)) {
        errors.push(`${source}: malformed TAP test line without valid number at line ${lineIdx + 1}: "${trimmed}"`);
      }
      continue;
    }

    // Adjust scope stack based on indentation
    let top = stack.at(-1);
    if (indent > top.indent) {
      const child = makeScope(indent);
      stack.push(child);
      top = child;
    } else if (indent < top.indent) {
      while (stack.length > 1 && stack.at(-1).indent > indent) {
        const closed = stack.pop();
        validateScope(closed, source, errors, false);
        const parent = stack.at(-1);
        if (parent.pendingChild) {
          errors.push(`${source}: orphaned subtest block at indent ${parent.pendingChild.indent} before line ${lineIdx + 1}`);
        }
        parent.pendingChild = closed;
      }
      top = stack.at(-1);
      if (top.indent !== indent) {
        errors.push(`${source}: inconsistent TAP indentation at line ${lineIdx + 1} (got ${indent}, expected ${top.indent})`);
      }
    }

    if (planM) {
      top.planSeenCount++;
      const n = Number(planM[1]);
      if (top.planSeenCount > 1) {
        errors.push(`${source}: duplicate TAP plan 1..${n} at indent ${top.indent}`);
      }
      top.plan = n;
      lastTest = null;
      continue;
    }

    // Test point line
    const okFlag = testM[1] === 'ok';
    const num = Number(testM[2]);
    let title = (testM[3] ?? '').trim();
    let status = okFlag ? 'pass' : 'fail';
    let reason = null;
    let directive = null;
    let isTodo = false;

    const dirM = /^(.*?)\s+#\s*(SKIP|TODO|CANCELLED)\b\s*(.*)$/i.exec(title);
    if (dirM) {
      title = dirM[1].trim() || `test-${num}`;
      directive = dirM[2].toUpperCase();
      reason = dirM[3].trim() || directive.toLowerCase();
      if (directive === 'SKIP') status = 'skip';
      else if (directive === 'CANCELLED') status = 'cancelled';
      else {
        status = 'untested';
        isTodo = true;
      }
    } else if (!title) {
      title = `test-${num}`;
    }

    if (num < 1) {
      errors.push(`${source}: invalid TAP test number ${num} at indent ${top.indent}`);
    } else if (top.seenNums.has(num)) {
      errors.push(`${source}: duplicate TAP test number ${num} at indent ${top.indent}`);
    } else {
      top.seenNums.add(num);
    }

    const childScope = top.pendingChild;
    top.pendingChild = null;

    const entry = {
      source,
      num,
      indent,
      name: title,
      ok: okFlag,
      status,
      reason,
      directive,
      isTodo,
      isSuite: false,
      yaml: {},
      childScope,
    };
    top.tests.push(entry);
    lastTest = entry;
  }

  if (yamlState) {
    errors.push(`${source}: unclosed YAML diagnostic block (truncated TAP stream)`);
    finalizeYaml();
  }

  // Close any unclosed nested scopes left at EOF (truncated before parent result!)
  while (stack.length > 1) {
    const unclosed = stack.pop();
    validateScope(unclosed, source, errors, false);
    errors.push(`${source}: truncated TAP stream (subtest at indent ${unclosed.indent} never reported to parent)`);
    const parent = stack.at(-1);
    if (!parent.pendingChild) parent.pendingChild = unclosed;
  }

  validateScope(root, source, errors, true);

  const items = [];
  const suites = [];
  flattenScope(root, items, suites, source, errors);

  if (!items.length && !suites.length && !sawTapVersion && !bailedOut) {
    errors.push(`${source}: unrecognized or empty TAP output`);
  }

  // Cross-check ALL declared TAP summary counters against actual parsed items
  const actual = {
    tests: items.length,
    suites: suites.length,
    pass: items.filter((i) => i.status === 'pass').length,
    fail: items.filter((i) => i.status === 'fail').length,
    skipped: items.filter((i) => i.status === 'skip').length,
    cancelled: items.filter((i) => i.status === 'cancelled').length,
    todo: items.filter((i) => i.isTodo).length,
  };

  for (const key of ['tests', 'suites', 'pass', 'fail', 'skipped', 'cancelled', 'todo']) {
    if (declared[key] !== null && declared[key] !== actual[key]) {
      errors.push(`${source}: TAP summary contradiction (# ${key} declared ${declared[key]} != parsed ${actual[key]})`);
    }
  }

  return {
    source,
    kind: 'tap',
    items: items.map((i) => ({ source: i.source, name: i.name, status: i.status, reason: i.reason })),
    errors,
  };
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function validateBenchSide(side, label, source, errors) {
  if (!isPlainObject(side)) {
    errors.push(`${source}: benchmark ${label} is not an object`);
    return false;
  }
  const keys = Object.keys(side);
  if (!keys.length) {
    errors.push(`${source}: benchmark ${label} is an empty object (missing measurements)`);
    return false;
  }
  const hasCalls = typeof side.calls === 'number' && Number.isFinite(side.calls) && side.calls >= 0;
  const hasCpu = typeof side.cpuP50 === 'number' && Number.isFinite(side.cpuP50) && side.cpuP50 >= 0;
  const hasP50 = typeof side.p50 === 'number' && Number.isFinite(side.p50) && side.p50 >= 0;
  const hasSamples = typeof side.samples === 'number' && Number.isFinite(side.samples) && side.samples > 0;
  if (!hasCalls || !(hasCpu || hasP50) || !hasSamples) {
    errors.push(`${source}: benchmark ${label} missing required finite numeric metrics (calls, samples>0, cpuP50/p50)`);
    return false;
  }
  for (const k of ['calls', 'triangles', 'samples', 'cpuP50', 'cpuP95', 'rafP50', 'rafP95', 'p50', 'p95', 'p99']) {
    if (k in side && (typeof side[k] !== 'number' || !Number.isFinite(side[k]) || side[k] < 0)) {
      errors.push(`${source}: benchmark ${label}.${k} has invalid numeric value`);
      return false;
    }
  }
  return true;
}

function hasNonEmptyErrorValue(v) {
  if (v === null || v === undefined || v === false) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

/** Parses structured JSON acceptance input strictly; rejects malformed, incomplete, ambiguous, or contradictory reports. */
export function parseJsonReport(text, source = 'json') {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch (e) {
    return { source, kind: 'json', items: [], errors: [`${source}: invalid JSON (${e.message})`] };
  }
  if (!isPlainObject(obj)) {
    return { source, kind: 'json', items: [], errors: [`${source}: root must be a JSON object`] };
  }

  const items = [];
  const errors = [];
  const ALLOWED = new Set(['pass', 'fail', 'skip', 'cancelled', 'untested']);

  // Strict top-level type & integrity checks apply to EVERY JSON schema (cases, tests, results)
  if ('complete' in obj) {
    if (typeof obj.complete !== 'boolean') errors.push(`${source}: report top-level "complete" must be a boolean, got ${typeof obj.complete}`);
    else if (obj.complete === false) errors.push(`${source}: report explicitly marked incomplete (complete=false)`);
  }
  if ('truncated' in obj) {
    if (typeof obj.truncated !== 'boolean') errors.push(`${source}: report top-level "truncated" must be a boolean, got ${typeof obj.truncated}`);
    else if (obj.truncated === true) errors.push(`${source}: report explicitly marked truncated (truncated=true)`);
  }
  if ('ok' in obj) {
    if (typeof obj.ok !== 'boolean') errors.push(`${source}: report top-level "ok" must be a boolean, got ${typeof obj.ok} (${JSON.stringify(obj.ok)})`);
    else if (obj.ok === false) errors.push(`${source}: report top-level ok=false`);
  }
  if ('errors' in obj) {
    if (!Array.isArray(obj.errors)) {
      errors.push(`${source}: report top-level "errors" must be an array`);
    } else if (obj.errors.length > 0) {
      const sample = obj.errors.slice(0, 3).map((e) => String(e)).join('; ');
      errors.push(`${source}: report recorded ${obj.errors.length} top-level error(s): ${sample}`);
    }
  }
  if ('error' in obj && hasNonEmptyErrorValue(obj.error)) {
    errors.push(`${source}: report top-level error: ${typeof obj.error === 'string' ? obj.error.trim() : JSON.stringify(obj.error)}`);
  }
  if ('inputErrors' in obj) {
    if (!Array.isArray(obj.inputErrors)) errors.push(`${source}: report top-level "inputErrors" must be an array`);
    else if (obj.inputErrors.length > 0) errors.push(`${source}: report recorded ${obj.inputErrors.length} inputError(s)`);
  }
  if ('exitCode' in obj) {
    if (typeof obj.exitCode !== 'number' || !Number.isInteger(obj.exitCode)) {
      errors.push(`${source}: report top-level "exitCode" must be an integer, got ${JSON.stringify(obj.exitCode)}`);
    } else if (obj.exitCode !== 0) {
      errors.push(`${source}: report recorded non-zero exitCode (${obj.exitCode})`);
    }
  }
  if ('verdict' in obj) {
    if (typeof obj.verdict !== 'string' || !obj.verdict.trim()) {
      errors.push(`${source}: report top-level "verdict" must be a non-empty string`);
    } else if (!/^(PASS|PASS_WITH_SKIPS|OK)$/i.test(obj.verdict.trim())) {
      errors.push(`${source}: report recorded non-passing verdict (${obj.verdict})`);
    }
  }
  if ('failures' in obj && hasNonEmptyErrorValue(obj.failures) && obj.failures !== 0) {
    errors.push(`${source}: report recorded non-empty top-level "failures"`);
  }

  // Exclusive collection check: a report must declare exactly ONE supported collection ("cases", "tests", or "results")
  const presentCols = ['cases', 'tests', 'results'].filter((k) => k in obj);
  if (presentCols.length > 1) {
    errors.push(`${source}: conflicting test collections (${presentCols.join(', ')}); report must contain only one collection`);
  } else if (presentCols.length === 0) {
    errors.push(`${source}: unsupported JSON schema (expected exactly one of "cases", "tests", or "results")`);
  } else {
    const colKey = presentCols[0];
    const arr = obj[colKey];
    if (!Array.isArray(arr)) {
      errors.push(`${source}: "${colKey}" must be an array`);
    } else if (!arr.length) {
      errors.push(`${source}: empty "${colKey}" array`);
    } else if (colKey === 'cases' || colKey === 'tests') {
      for (const [idx, c] of arr.entries()) {
        if (!isPlainObject(c) || typeof c.name !== 'string' || !c.name.trim() || typeof c.status !== 'string' || !ALLOWED.has(c.status)) {
          errors.push(`${source}: invalid case entry at ${colKey}[${idx}]`);
          continue;
        }
        const label = `${colKey}[${idx}] "${c.name.trim()}"`;
        let caseBad = false;
        if ('ok' in c) {
          if (typeof c.ok !== 'boolean') {
            errors.push(`${source}: ${label} has non-boolean ok (${JSON.stringify(c.ok)})`);
            caseBad = true;
          } else if (c.status === 'pass' && c.ok === false) {
            errors.push(`${source}: ${label} contradicts itself (status="pass" with ok=false)`);
            caseBad = true;
          } else if ((c.status === 'fail' || c.status === 'cancelled') && c.ok === true) {
            errors.push(`${source}: ${label} contradicts itself (status="${c.status}" with ok=true)`);
            caseBad = true;
          }
        }
        if ('passed' in c) {
          if (typeof c.passed !== 'boolean') {
            errors.push(`${source}: ${label} has non-boolean passed (${JSON.stringify(c.passed)})`);
            caseBad = true;
          } else if ((c.status === 'pass' && c.passed === false) || (c.status === 'fail' && c.passed === true)) {
            errors.push(`${source}: ${label} contradicts itself (status="${c.status}" with passed=${c.passed})`);
            caseBad = true;
          }
        }
        if ('exitCode' in c) {
          if (typeof c.exitCode !== 'number' || !Number.isInteger(c.exitCode)) {
            errors.push(`${source}: ${label} has non-integer exitCode (${JSON.stringify(c.exitCode)})`);
            caseBad = true;
          } else if (c.status === 'pass' && c.exitCode !== 0) {
            errors.push(`${source}: ${label} contradicts itself (status="pass" with exitCode=${c.exitCode})`);
            caseBad = true;
          }
        }
        const caseHasErr = ('error' in c && hasNonEmptyErrorValue(c.error))
          || ('failure' in c && hasNonEmptyErrorValue(c.failure))
          || ('errors' in c && (!Array.isArray(c.errors) || c.errors.length > 0));
        if (c.status === 'pass' && caseHasErr) {
          errors.push(`${source}: ${label} contradicts itself (status="pass" with non-empty error/failure)`);
          caseBad = true;
        }
        items.push({ source, name: c.name.trim(), status: caseBad ? 'fail' : c.status, reason: c.reason ?? (typeof c.error === 'string' ? c.error : null), area: c.area ?? null });
      }
    } else if (colKey === 'results') {
      // Compatible with test/lab/batch-bench.mjs report.json
      for (const [idx, r] of arr.entries()) {
        if (!isPlainObject(r) || typeof r.id !== 'string' || !r.id.trim()) {
          errors.push(`${source}: invalid benchmark entry at results[${idx}]`);
          continue;
        }
        if ('ok' in r && typeof r.ok !== 'boolean') {
          errors.push(`${source}: results[${idx}] "${r.id}" has non-boolean ok (${JSON.stringify(r.ok)})`);
          continue;
        }
        if ('status' in r && (typeof r.status !== 'string' || !ALLOWED.has(r.status))) {
          errors.push(`${source}: results[${idx}] "${r.id}" has invalid status (${JSON.stringify(r.status)})`);
          continue;
        }
        const benchHasErr = ('error' in r && hasNonEmptyErrorValue(r.error)) || ('errors' in r && (!Array.isArray(r.errors) || r.errors.length > 0));
        if (r.status === 'pass' && (r.ok === false || benchHasErr)) {
          errors.push(`${source}: results[${idx}] "${r.id}" contradicts itself (status="pass" with ok=false or error)`);
          continue;
        }
        if (r.status === 'fail' && r.ok === true) {
          errors.push(`${source}: results[${idx}] "${r.id}" contradicts itself (status="fail" with ok=true)`);
          continue;
        }
        const okPlain = validateBenchSide(r.plain, `${r.id}.plain`, source, errors);
        const okBatched = validateBenchSide(r.batched, `${r.id}.batched`, source, errors);
        if (!okPlain || !okBatched) continue;
        const failed = r.ok === false || r.status === 'fail' || benchHasErr;
        items.push({
          source,
          name: `${r.id}: ${r.label ?? r.id}`,
          status: failed ? 'fail' : 'pass',
          reason: (typeof r.error === 'string' ? r.error : null) ?? r.verdict ?? null,
          area: 'benchmark',
        });
      }
    }
  }

  // Cross-check declared top-level summary fields against parsed items
  const parsedCounts = { pass: 0, fail: 0, skip: 0, cancelled: 0, untested: 0 };
  for (const it of items) if (it.status in parsedCounts) parsedCounts[it.status]++;
  if ('counts' in obj) {
    if (!isPlainObject(obj.counts)) {
      errors.push(`${source}: top-level "counts" must be an object`);
    } else {
      for (const k of ['pass', 'fail', 'skip', 'cancelled', 'untested']) {
        if (!(k in obj.counts)) continue;
        if (typeof obj.counts[k] !== 'number' || !Number.isInteger(obj.counts[k]) || obj.counts[k] < 0) {
          errors.push(`${source}: top-level counts.${k} must be a non-negative integer`);
        } else if (obj.counts[k] !== parsedCounts[k]) {
          errors.push(`${source}: top-level counts.${k} (${obj.counts[k]}) disagrees with parsed items (${parsedCounts[k]})`);
        }
      }
    }
  }
  if ('total' in obj) {
    if (typeof obj.total !== 'number' || !Number.isInteger(obj.total) || obj.total < 0) {
      errors.push(`${source}: top-level "total" must be a non-negative integer`);
    } else if (obj.total !== items.length) {
      errors.push(`${source}: top-level total (${obj.total}) disagrees with parsed item count (${items.length})`);
    }
  }
  if ('failed' in obj) {
    if (typeof obj.failed === 'number' && Number.isInteger(obj.failed) && obj.failed >= 0) {
      if (obj.failed !== parsedCounts.fail) errors.push(`${source}: top-level failed (${obj.failed}) disagrees with parsed fail count (${parsedCounts.fail})`);
    } else if (Array.isArray(obj.failed)) {
      if (obj.failed.length !== parsedCounts.fail && obj.failed.length > 0) errors.push(`${source}: top-level failed array (${obj.failed.length}) disagrees with parsed fail count (${parsedCounts.fail})`);
    } else {
      errors.push(`${source}: top-level "failed" must be a non-negative integer or array`);
    }
  }
  if (obj.ok === true && (items.some((i) => i.status === 'fail' || i.status === 'cancelled' || i.status === 'untested') || parsedCounts.pass === 0)) {
    errors.push(`${source}: contradictory top-level ok=true with failing/incomplete/zero-pass cases`);
  }

  return { source, kind: 'json', items, errors };
}

/** Aggregates parsed inputs into one strict acceptance summary with coverage gaps & Top 3 ROI recommendations. */
export function summarizeInputs(entries) {
  const counts = { pass: 0, fail: 0, skip: 0, cancelled: 0, untested: 0 };
  const items = [];
  const inputErrors = [];

  if (!entries || !entries.length) {
    inputErrors.push('no input files provided');
  }
  for (const e of entries ?? []) {
    inputErrors.push(...(e.errors ?? []));
    for (const it of e.items ?? []) {
      if (it.status in counts) counts[it.status]++;
      else counts.untested++;
      items.push(it);
    }
  }

  const total = counts.pass + counts.fail + counts.skip + counts.cancelled + counts.untested;
  const coverageGaps = [];
  if (counts.skip > 0) {
    const reasons = [...new Set(items.filter((i) => i.status === 'skip').map((i) => i.reason || i.name))].slice(0, 5);
    coverageGaps.push(`${counts.skip} skipped item(s) not counted as pass: ${reasons.join('; ')}`);
  }
  if (counts.untested > 0) {
    coverageGaps.push(`${counts.untested} untested item(s) remain unverified`);
  }
  if (counts.cancelled > 0) {
    coverageGaps.push(`${counts.cancelled} cancelled item(s) did not complete`);
  }
  if (inputErrors.length > 0) {
    coverageGaps.push(`${inputErrors.length} corrupt/incomplete/contradictory input error(s) blocked clean verdict`);
  }
  if (!coverageGaps.length) {
    coverageGaps.push('No skipped/untested entries in provided inputs (verify real mobile hardware & long-soak separately if outside input scope).');
  }

  // Strictly determine verdict: NEVER report ok=true if any fail, cancelled, inputError, untested, or zero passed tests!
  const ok = inputErrors.length === 0 && counts.fail === 0 && counts.cancelled === 0 && counts.pass > 0 && counts.untested === 0;
  const verdict = inputErrors.length > 0
    ? 'INVALID_INPUT'
    : counts.fail > 0
      ? 'FAIL'
      : counts.cancelled > 0
        ? 'CANCELLED'
        : counts.pass === 0
          ? 'NO_PASSED_TESTS'
          : counts.untested > 0
            ? 'INCOMPLETE'
            : counts.skip > 0
              ? 'PASS_WITH_SKIPS'
              : 'PASS';

  // Top 3 highest-ROI recommendations grounded in actual gaps
  const recommendations = [];
  if (inputErrors.length > 0) {
    recommendations.push({
      priority: 1,
      title: 'Fix corrupt/contradictory test outputs before gating release',
      why: `Detected ${inputErrors.length} malformed/incomplete/contradictory input(s); re-run affected suites completely so no silent failures slip through.`,
    });
  }
  if (counts.fail > 0) {
    const topFails = items.filter((i) => i.status === 'fail').slice(0, 3).map((i) => i.name).join(', ');
    recommendations.push({
      priority: recommendations.length + 1,
      title: `Resolve ${counts.fail} failing test(s) first`,
      why: `Failing cases (${topFails}) directly block release confidence and must pass before merging.`,
    });
  }
  if (counts.cancelled > 0) {
    recommendations.push({
      priority: recommendations.length + 1,
      title: `Investigate ${counts.cancelled} cancelled / timed-out test(s)`,
      why: 'Cancelled tests often indicate hung timers, unclosed servers, or GPU contention; isolate and re-run with single concurrency.',
    });
  }
  if (counts.skip > 0 && recommendations.length < 3) {
    recommendations.push({
      priority: recommendations.length + 1,
      title: `Run ${counts.skip} skipped GPU/optional-tool check(s) on capable hardware`,
      why: 'Skipped tests are NOT passes; verify browser WebGPU/WebGL2 and optional Blender paths before final release sign-off.',
    });
  }
  const fallbackRecs = [
    { title: 'Verify clean-copy offline tarball install & entry self-check', why: 'Ensures both lean and debug tarballs unpack and run dango CLI cleanly with zero repo-only files.' },
    { title: 'Spot-check real mobile touch devices alongside desktop emulation', why: 'Desktop viewport emulation cannot guarantee iOS Safari / Android Chrome gesture and safe-area behavior.' },
    { title: 'Keep regression suites fast and split pure-Node from GPU checks', why: 'Preserves rapid test:light feedback while gating releases on full single-concurrency GPU verification.' },
  ];
  for (const fb of fallbackRecs) {
    if (recommendations.length >= 3) break;
    recommendations.push({ priority: recommendations.length + 1, ...fb });
  }

  return {
    ok,
    verdict,
    total,
    counts,
    inputErrors,
    coverageGaps,
    recommendations: recommendations.slice(0, 3),
    failedItems: items.filter((i) => i.status === 'fail').map((i) => ({ source: i.source, name: i.name, reason: i.reason })),
    skippedItems: items.filter((i) => i.status === 'skip').map((i) => ({ source: i.source, name: i.name, reason: i.reason })),
  };
}

export function formatText(summary) {
  const lines = [
    `Acceptance Verdict: ${summary.verdict} (ok=${summary.ok})`,
    `Counts: total=${summary.total} | pass=${summary.counts.pass} | fail=${summary.counts.fail} | skip=${summary.counts.skip} | cancelled=${summary.counts.cancelled} | untested=${summary.counts.untested}`,
  ];
  if (summary.inputErrors.length) {
    lines.push('Input Errors:');
    for (const e of summary.inputErrors) lines.push(`  - ${e}`);
  }
  if (summary.failedItems.length) {
    lines.push('Failures:');
    for (const f of summary.failedItems.slice(0, 10)) lines.push(`  - [${f.source}] ${f.name}${f.reason ? ` (${f.reason})` : ''}`);
  }
  lines.push('Coverage Gaps:');
  for (const g of summary.coverageGaps) lines.push(`  - ${g}`);
  lines.push('Top 3 ROI Next Actions:');
  for (const r of summary.recommendations) lines.push(`  ${r.priority}. ${r.title} — ${r.why}`);
  return lines.join('\n') + '\n';
}

export function summarizeFiles(paths) {
  const entries = [];
  for (const p of paths) {
    const abs = resolve(p);
    const name = basename(abs);
    if (!existsSync(abs)) {
      entries.push({ source: name, kind: 'missing', items: [], errors: [`${name}: file does not exist`] });
      continue;
    }
    const text = readFileSync(abs, 'utf8');
    if (!text.trim()) {
      entries.push({ source: name, kind: 'empty', items: [], errors: [`${name}: file is empty`] });
      continue;
    }
    if (name.endsWith('.json') || text.trimStart().startsWith('{') || text.trimStart().startsWith('[')) {
      entries.push(parseJsonReport(text, name));
    } else {
      entries.push(parseTap(text, name));
    }
  }
  return summarizeInputs(entries);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node test/lab/report-summary.mjs <file1> [file2 ...] [--format both|text|json] [--out <path>]');
    process.exit(args.length ? 0 : 1);
  }
  let format = 'both';
  let outPath = null;
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--format' && args[i + 1]) { format = args[++i]; continue; }
    if (args[i] === '--out' && args[i + 1]) { outPath = args[++i]; continue; }
    files.push(args[i]);
  }
  const summary = summarizeFiles(files);
  const textOut = formatText(summary);
  const jsonOut = JSON.stringify(summary, null, 2) + '\n';
  if (format === 'json') process.stdout.write(jsonOut);
  else if (format === 'text') process.stdout.write(textOut);
  else process.stdout.write(`${textOut}\n${jsonOut}`);
  if (outPath) writeFileSync(resolve(outPath), format === 'text' ? textOut : jsonOut);
  if (!summary.ok) process.exitCode = 1;
}
