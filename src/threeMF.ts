import { strToU8, zipSync } from 'fflate'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { plateSize } from './geometry'
import { solid, type Part } from './kit'
import { mm, type Recipe } from './recipe'

const xml = (body: string) => strToU8('<?xml version="1.0" encoding="UTF-8"?>\n' + body)

const types = xml(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`)
const relationships =
  xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rel0" Target="/3D/3dmodel.model" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`)

// Reuse the inspected STL facets. Nine significant digits round-trip float32
// positions, preserving the winding and the narrowest triangles between holes.
function mesh(r: Recipe, part: Part) {
  const { bytes } = solid(r, part)
  const geometry = new STLLoader().parse(bytes.slice().buffer)
  try {
    const positions = geometry.getAttribute('position')
    const vertices = new Map<string, number>()
    const triangles: string[] = []
    function index(i: number) {
      const x = Number(positions.getX(i).toPrecision(9))
      const y = Number(positions.getY(i).toPrecision(9))
      const z = Number(positions.getZ(i).toPrecision(9))
      const vertex = `<vertex x="${x}" y="${y}" z="${z}"/>`
      if (!vertices.has(vertex)) vertices.set(vertex, vertices.size)
      return vertices.get(vertex)!
    }
    for (let i = 0; i < positions.count; i += 3) {
      triangles.push(`<triangle v1="${index(i)}" v2="${index(i + 1)}" v3="${index(i + 2)}"/>`)
    }
    return `<mesh><vertices>${[...vertices.keys()].join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh>`
  } finally {
    geometry.dispose()
  }
}

export function threeMF(r: Recipe): { name: string; bytes: Uint8Array } {
  const [width, height] = plateSize
  // Keep both bases on Z=0. A 10 mm offset leaves at least 6 mm around the pin.
  const model =
    xml(`<model unit="millimeter" xml:lang="en" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <metadata name="Application">Print Fit Cards</metadata>
  <resources>
    <object id="1" type="model" name="Clearance plate">${mesh(r, 'plate')}</object>
    <object id="2" type="model" name="Test pin">${mesh(r, 'pin')}</object>
  </resources>
  <build>
    <item objectid="1"/>
    <item objectid="2" transform="1 0 0 0 1 0 0 0 1 ${width + 10} ${height / 2} 0"/>
  </build>
</model>`)
  return {
    name: `print-fit-${mm(r.pinUm)}mm-start-${mm(r.startUm)}-step-${mm(r.stepUm)}.model.3mf`,
    bytes: zipSync(
      { '[Content_Types].xml': types, '_rels/.rels': relationships, '3D/3dmodel.model': model },
      // The same geometry always produces the same bytes, regardless of export time.
      { mtime: new Date(1980, 0, 1) },
    ),
  }
}
