import { test, expect } from 'vitest'
import { decodePdf } from '../scripts/decode'
import { cardData } from '../src/card'
import { paper } from '../src/paper'
import { blank, example } from '../src/recipe'

for (const format of ['Letter', 'A4'] as const) {
  test(format + ' QR survives 300 dpi PDF.js rendering', async () => {
    const { recipe, job } = example()
    const simulated = format === 'Letter'
    const r = simulated ? recipe : blank(),
      j = simulated ? job : undefined
    const data = cardData('http://localhost:4173/', r, j, undefined, simulated)
    const pdf = await paper(r, j, data, format)
    expect((await decodePdf(pdf)).url).toEqual(data.url)
    expect(data.pitch).toBeGreaterThanOrEqual(0.4)
  })
}
