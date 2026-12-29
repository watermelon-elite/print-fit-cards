import { mkdir, writeFile } from 'node:fs/promises'
import { blank, example } from '../src/recipe'
import { kit, solid } from '../src/kit'
import { cardData } from '../src/card'
import { paper } from '../src/paper'
import { threeMF } from '../src/threeMF'
const base = process.env.VITE_CARD_BASE ?? 'http://localhost:4173/'
const recipe = { ...blank(), id: '00000001-0000-4000-8000-000000000001' }
const sample = example()
await mkdir('output/pdf', { recursive: true })
for (const part of ['plate', 'pin'] as const) {
  const { name, bytes, measurements: m } = solid(recipe, part)
  console.log(name, m.bounds.size, m.volume, m.euler, m.loops.length)
  await writeFile('output/' + name, bytes)
}
await writeFile('output/default-kit-mm.zip', await kit(recipe, undefined, cardData(base, recipe), 'A4'))
await writeFile(
  'output/pdf/simulated-completed.pdf',
  await paper(
    sample.recipe,
    sample.job,
    cardData(base, sample.recipe, sample.job, undefined, true),
    'Letter',
  ),
)

const model = threeMF(recipe)
await writeFile('output/' + model.name, model.bytes)
