import { strToU8, zipSync } from 'fflate'
import { type Job, type Recipe, check, mm, protocol } from './recipe'
import { binary, build, expected } from './geometry'
import { verify } from './inspect'
import type { Paper } from './paper'
import type { Card } from './card'

export type Part = 'plate' | 'pin'
export function solid(r: Recipe, part: Part) {
  const g = build(r)
  try {
    const bytes = binary(g[part]),
      target = expected(r, part)
    const { measurements, issues } = verify(bytes, target)
    check(!issues.length && measurements, part + ' inspection failed. ' + issues.join(' '))
    return {
      bytes,
      measurements,
      target,
      name: part + '-' + mm(r.pinUm) + 'mm-' + r.id.slice(0, 8) + '.stl',
    }
  } finally {
    g.plate.dispose()
    g.pin.dispose()
  }
}
export async function kit(r: Recipe, j: Job | undefined, c: Card, format: Paper) {
  const plate = solid(r, 'plate'),
    pin = solid(r, 'pin')
  const sheet = await (await import('./paper')).paper(r, j, c, format)
  const json = (v: unknown) => strToU8(JSON.stringify(v, null, 2))
  const manifest = {
    version: 1,
    units: 'mm',
    recipeId: r.id,
    jobId: j?.id,
    revision: j?.revision,
    files: [plate, pin].map(({ name, target, measurements }) => ({
      name,
      expected: target,
      measurements,
    })),
  }
  return zipSync({
    [plate.name]: plate.bytes,
    [pin.name]: pin.bytes,
    'recipe.json': json(r),
    'manifest.json': json(manifest),
    ['card-' + format + '.pdf']: sheet,
    'instructions.txt': strToU8(
      [
        'Print Fit Cards / millimeters',
        'Plate 84 × 20 × 4 mm. Pin Ø ' + mm(r.pinUm) + ' × 18 mm.',
        ...protocol,
      ].join('\n\n'),
    ),
  })
}
export function download(name: string, bytes: Uint8Array) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([bytes.slice().buffer], {
      type: name.endsWith('.pdf')
        ? 'application/pdf'
        : name.endsWith('.3mf')
          ? 'model/3mf'
          : name.endsWith('.csv')
            ? 'text/csv;charset=utf-8'
            : 'application/octet-stream',
    }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
