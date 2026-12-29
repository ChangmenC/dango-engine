// Run from a checkout with node docs/verify-evidence.mjs. No network or GPU needed.
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { decode } from '../tools/png.js'

const read = file => readFileSync(new URL(file, import.meta.url))
const usage = JSON.parse(read('../showcase/usage.json'))
const games = ['blocks', 'platform', 'island', 'arena']
function compare(names, key) {
  const sum = side => names.reduce((total, name) => total + usage[name][side][key], 0)
  const a = sum('bare'), b = sum('ours')
  assert(Number.isFinite(a) && a > 0 && Number.isFinite(b) && b >= 0)
  return [a, b, Math.round(100 * (a - b) / a)]
}
for (const names of [...games.map(name => [name]), games.slice(0, 3), games]) {
  console.log(names.join('+'), 'direct / Dango / % saved', 'tokens', compare(names, 'tokens'), 'seconds', compare(names, 'seconds'))
}
assert.deepEqual(compare(['platform'], 'tokens'), [113084, 66039, 42])
assert.deepEqual(compare(['platform'], 'seconds'), [714, 135, 81])
assert.deepEqual(compare(games, 'tokens'), [452520, 317930, 30])
assert.deepEqual(compare(games, 'seconds'), [3026, 1375, 55])
const [a, b] = ['each', 'dango'].map(name => decode(read('./media/market-' + name + '.png')))
for (const img of [a, b]) assert.deepEqual([img.w, img.h, img.d.length], [1280, 720, 1280 * 720 * 4])
let changed = 0
for (let i = 0; i < a.d.length; i += 4) {
  if (a.d[i] !== b.d[i] || a.d[i+1] !== b.d[i+1] || a.d[i+2] !== b.d[i+2]) changed++
}
console.log('Pixels with any RGB change', changed, '/', a.w * a.h)
assert.equal(changed, 95)
