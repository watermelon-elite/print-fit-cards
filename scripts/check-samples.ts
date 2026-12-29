import { readFile } from 'node:fs/promises'
import { deepStrictEqual, strictEqual } from 'node:assert'
import { unzipSync, strFromU8 } from 'fflate'
import { cardData } from '../src/card'
import { example } from '../src/recipe'
import { expected } from '../src/geometry'
import { verify } from '../src/inspect'
import { decodePdf } from './decode'

import { threeMF } from '../src/threeMF'
const base = process.env.VITE_CARD_BASE ?? 'http://localhost:4173/'
const files = unzipSync(await readFile('output/default-kit-mm.zip'))
const recipe = JSON.parse(strFromU8(files['recipe.json']))
const demo = example()
for (const part of ['plate', 'pin'] as const) {
  const name = Object.keys(files).find((n) => n.startsWith(part))!
  const stl = files[name]
  strictEqual(Buffer.compare(stl, await readFile('output/' + name)), 0)
  const report = verify(stl, expected(recipe, part))
  deepStrictEqual(report.issues, [])
  console.log(part, report.measurements)
}
const a4 = await decodePdf(files['card-A4.pdf'])
const letter = await decodePdf(await readFile('output/pdf/simulated-completed.pdf'))
strictEqual(a4.url, cardData(base, recipe).url)
strictEqual(letter.url, cardData(base, demo.recipe, demo.job, undefined, true).url)
console.log('300 dpi QR checks passed for the default kit and the simulated card.')

const model = threeMF(recipe)
strictEqual(Buffer.compare(model.bytes, await readFile('output/' + model.name)), 0)
console.log('Default two-object 3MF matches the inspected geometry.')
