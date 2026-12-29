import { strFromU8, unzipSync } from 'fflate'
import { expect, test } from 'vitest'
import { build } from '../src/geometry'
import { blank, example } from '../src/recipe'
import { threeMF } from '../src/threeMF'

test('3MF model is self-contained and independent of printer settings and private records', () => {
  const plain = threeMF(blank())
  const labeled = threeMF({ ...example().recipe, notes: 'Private & <notes>', nozzleUm: 600 })
  expect(plain.name).toBe('print-fit-6.00mm-start-0.00-step-0.10.model.3mf')
  expect(labeled.name).toBe(plain.name)
  expect(Buffer.compare(labeled.bytes, plain.bytes)).toBe(0)

  const files = unzipSync(plain.bytes)
  expect(Object.keys(files).sort()).toEqual(['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels'])
  const types = strFromU8(files['[Content_Types].xml'])
  expect(types).toContain('http://schemas.openxmlformats.org/package/2006/content-types')
  expect(types).toContain(
    'Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"',
  )
  expect(types).toContain(
    'Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"',
  )
  const rels = strFromU8(files['_rels/.rels'])
  expect(rels).toContain('http://schemas.openxmlformats.org/package/2006/relationships')
  expect(rels).toContain('Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"')
  expect(rels).toContain('Target="/3D/3dmodel.model"')
})

test.each([
  [5000, 0, 50],
  [6000, 0, 100],
  [6147, 15, 125],
  [8000, 300, 140],
])('3MF round-trip preserves indexed meshes and placement for %i/%i/%i µm', (pinUm, startUm, stepUm) => {
  const r = { ...blank(), pinUm, startUm, stepUm }
  const model = strFromU8(unzipSync(threeMF(r).bytes)['3D/3dmodel.model'])
  expect(model).toContain('unit="millimeter"')
  expect(model).toContain('xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"')
  const objects = [
    ...model.matchAll(/<object id="(\d+)" type="model" name="[^"]+">([\s\S]*?)<\/object>/g),
  ]
  const items = [...model.matchAll(/<item objectid="(\d+)"(?: transform="([^"]+)")?\/>/g)]
  expect(objects.map((m) => m[1])).toEqual(['1', '2'])
  expect(items.map((m) => m[1])).toEqual(['1', '2'])
  expect(items[0][2]).toBeUndefined()
  const transform = items[1][2].split(' ').map(Number)
  expect(transform).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 94, 10, 0])

  const source = build(r)
  try {
    let plateRight = 0
    for (const [i, part] of (['plate', 'pin'] as const).entries()) {
      const mesh = objects[i][2]
      const vertices = [...mesh.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g)].map((m) =>
        m.slice(1).map(Number),
      )
      const indices = [...mesh.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"\/>/g)].flatMap((m) =>
        m.slice(1).map(Number),
      )
      expect(new Set(vertices.map((v) => v.join(','))).size).toBe(vertices.length)
      expect(new Set(indices).size).toBe(vertices.length)
      expect(indices.every((n) => n < vertices.length)).toBe(true)
      // Re-expand the indexed mesh and compare every position in triangle order.
      const positions = new Float32Array(indices.flatMap((n) => vertices[n]))
      expect(positions).toEqual(source[part].getAttribute('position').array)
      expect(Math.min(...vertices.map((v) => v[2]))).toBe(0)
      const xs = vertices.map((v) => v[0])
      if (part === 'plate') plateRight = Math.max(...xs)
      else expect(Math.min(...xs) + transform[9] - plateRight).toBeGreaterThanOrEqual(6)
    }
  } finally {
    source.plate.dispose()
    source.pin.dispose()
  }
})

test('3MF cannot bypass recipe validation', () => {
  expect(() => threeMF({ ...blank(), stepUm: 201 })).toThrow(/Step/)
})
