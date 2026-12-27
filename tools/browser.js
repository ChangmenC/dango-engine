// Where the programs are that this package starts: the Chromium installed by Playwright, and Blender.
import { existsSync, readdirSync } from 'node:fs'; import { homedir } from 'node:os'; import { delimiter, join } from 'node:path';
const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';

/** CHROME_EXE, or the newest Chromium that "npx playwright-core install chromium" has put on this computer. */
export function chromium() {
  if (process.env.CHROME_EXE) return process.env.CHROME_EXE;
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || (WIN ? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright') : MAC ? join(homedir(), 'Library/Caches/ms-playwright') : join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'ms-playwright'));
  const inside = WIN ? ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe'] : MAC ? ['chrome-mac-arm64', 'chrome-mac-x64', 'chrome-mac'].flatMap((d) => [`${d}/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`, `${d}/Chromium.app/Contents/MacOS/Chromium`]) : ['chrome-linux64/chrome', 'chrome-linux/chrome'];
  const found = (existsSync(root) ? readdirSync(root) : []).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]).flatMap((d) => inside.map((p) => join(root, d, p))).find(existsSync);
  if (!found) throw new Error('no Chromium found. Run once: npx playwright-core install chromium   (or set CHROME_EXE)'); return found;
}
/** Switches that give a page without a window the real graphics card. */
export const FLAGS = [...(WIN ? ['--use-angle=d3d11'] : MAC ? ['--use-angle=metal'] : ['--use-angle=vulkan', '--enable-features=Vulkan']), '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'];

export function blender() {
  if (process.env.BLENDER_EXE) return process.env.BLENDER_EXE; const name = WIN ? 'blender.exe' : 'blender', near = [];
  if (WIN) for (const p of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) { const d = p && join(p, 'Blender Foundation'); if (d && existsSync(d)) near.push(...readdirSync(d).sort().reverse().map((v) => join(d, v, name))); }
  if (MAC) near.push('/Applications/Blender.app/Contents/MacOS/Blender'); near.push(...(process.env.PATH ?? '').split(delimiter).filter(Boolean).map((d) => join(d, name)));
  const found = near.find(existsSync); if (!found) throw new Error('Blender not found. Install it, or set BLENDER_EXE to its program file.'); return found;
}
