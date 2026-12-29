// Where the programs are that this package starts: the Chromium installed by Playwright, and Blender.
import { existsSync, readdirSync } from 'node:fs'; import { homedir } from 'node:os'; import { delimiter, join } from 'node:path';
const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';

/** Every browser that could be used, best first: CHROME_EXE, the newest Chromium that "npx playwright-core install chromium" put here, then an installed Chrome or Edge. [{ kind, path }] */
export function browsers() {
  const out = [], add = (kind, path) => { if (path && existsSync(path) && !out.some((b) => b.path === path)) out.push({ kind, path }); }; if (process.env.CHROME_EXE) add('CHROME_EXE', process.env.CHROME_EXE);
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || (WIN ? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright') : MAC ? join(homedir(), 'Library/Caches/ms-playwright') : join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'ms-playwright'));
  const inside = WIN ? ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe'] : MAC ? ['chrome-mac-arm64', 'chrome-mac-x64', 'chrome-mac'].flatMap((d) => [`${d}/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`, `${d}/Chromium.app/Contents/MacOS/Chromium`]) : ['chrome-linux64/chrome', 'chrome-linux/chrome'];
  for (const p of (existsSync(root) ? readdirSync(root) : []).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]).flatMap((d) => inside.map((p) => join(root, d, p)))) add('Playwright Chromium', p);
  if (WIN) for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]) if (base) { add('Chrome', join(base, 'Google/Chrome/Application/chrome.exe')); add('Edge', join(base, 'Microsoft/Edge/Application/msedge.exe')); }
  if (MAC) { add('Chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'); add('Edge', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'); }
  if (!WIN && !MAC) for (const d of (process.env.PATH ?? '').split(delimiter).filter(Boolean)) for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) add(/edge/.test(n) ? 'Edge' : /chromium/.test(n) ? 'Chromium' : 'Chrome', join(d, n));
  return out;
}
/** The browser to use: see browsers(). CHROME_EXE counts even when it is wrong, so that its mistake is seen. */
export function chromium() {
  if (process.env.CHROME_EXE) return process.env.CHROME_EXE; const found = browsers()[0]?.path;
  if (!found) throw new Error('no Chromium found. Run once: npx playwright-core install chromium   (or set CHROME_EXE to a Chrome or Edge)'); return found;
}
/** Switches that give a page without a window the real graphics card. */
export const FLAGS = [...(WIN ? ['--use-angle=d3d11'] : MAC ? ['--use-angle=metal'] : ['--use-angle=vulkan', '--enable-features=Vulkan']), '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'];

/** Every Blender that is there, best first: BLENDER_EXE, the newest in Blender Foundation (5.10 before 5.9), the Mac app, then PATH. Only looks: doctor asks this. */
export function blenders() {
  const name = WIN ? 'blender.exe' : 'blender', near = [process.env.BLENDER_EXE];
  if (WIN) for (const p of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) { const d = p && join(p, 'Blender Foundation'); if (d && existsSync(d)) near.push(...readdirSync(d).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map((v) => join(d, v, name))); }
  if (MAC) near.push('/Applications/Blender.app/Contents/MacOS/Blender'); near.push(...(process.env.PATH ?? '').split(delimiter).filter(Boolean).map((d) => join(d, name)));
  return [...new Set(near.filter((p) => p && existsSync(p)))];
}
/** The Blender to start: see blenders(). BLENDER_EXE counts even when it is wrong, so that its mistake is seen. */
export function blender() {
  if (process.env.BLENDER_EXE) return process.env.BLENDER_EXE; const found = blenders()[0];
  if (!found) throw new Error('Blender not found. Install it, or set BLENDER_EXE to its program file.'); return found;
}
