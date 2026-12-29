import { Shape, Path, ExtrudeGeometry, Mesh, Vector2 } from 'three'
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js'
import { check, derive, type Recipe, type Stations } from './recipe'

export type Point = [number, number]
export const plateSize = [84, 20, 4] as const
export const pinHeight = 18
export const segments = 128
export function circle(x: number, y: number, d: number): Point[] {
  return Array.from({ length: segments }, (_, i) => {
    const a = (i * 2 * Math.PI) / segments
    return [x + (Math.cos(a) * d) / 2, y + (Math.sin(a) * d) / 2]
  })
}
// Clockwise boundary starting at the bottom left, with a clipped corner.
export function outline(stations: Stations): Point[] {
  const [w, h] = plateSize
  const p: Point[] = [
    [0, 0],
    [0, h - 4],
    [4, h],
  ]
  for (const { i, x } of stations)
    for (let j = 0; j <= i; j++) {
      const c = x - i + 2 * j
      check(c - 0.6 > p[p.length - 1][0] && c + 0.6 < w, 'Overlapping notch mouths.')
      p.push([c - 0.6, h], [c, h - 1], [c + 0.6, h])
    }
  p.push([w, h], [w, 0])
  return p
}
export function profiles(recipe: Recipe) {
  const stations = derive(recipe)
  return {
    stations,
    outer: outline(stations),
    holes: stations.map((s) => circle(s.x, s.y, s.hole / 1000)),
    shaft: circle(0, 0, recipe.pinUm / 1000).reverse(),
  }
}
function path<T extends Path>(p: T, points: Point[]) {
  // Triangulate at STL precision. Rounding only after triangulation can collapse
  // tiny faces between nearly collinear tangent points on neighboring holes.
  p.setFromPoints(points.map(([x, y]) => new Vector2(Math.fround(x), Math.fround(y))))
  p.closePath()
  return p
}
export function build(recipe: Recipe) {
  const { outer, holes, shaft, stations } = profiles(recipe)
  const plate = path(new Shape(), outer)
  plate.holes = holes.map((h) => path(new Path(), h))
  const extrude = (s: Shape, depth: number) =>
    new ExtrudeGeometry(s, { depth, steps: 1, bevelEnabled: false })
  return {
    plate: extrude(plate, plateSize[2]),
    pin: extrude(path(new Shape(), shaft), pinHeight),
    stations,
  }
}
export function binary(g: ExtrudeGeometry) {
  const mesh = new Mesh(g)
  const data = new STLExporter().parse(mesh, { binary: true })
  if (!Array.isArray(mesh.material)) mesh.material.dispose()
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
}
export function area(p: Point[]) {
  return (
    Math.abs(
      p.reduce((a, [x, y], i) => {
        const [u, v] = p[(i + 1) % p.length]
        return a + x * v - y * u
      }, 0),
    ) / 2
  )
}
export function expected(recipe: Recipe, part: 'plate' | 'pin') {
  const { outer, holes, shaft, stations } = profiles(recipe)
  const d = recipe.pinUm / 1000
  return part === 'plate'
    ? {
        part,
        min: [0, 0, 0],
        max: [...plateSize],
        volume: (area(outer) - holes.reduce((v, h) => v + area(h), 0)) * plateSize[2],
        circles: stations.map((s) => [s.x, s.y, s.hole / 1000]),
        euler: -10,
      }
    : {
        part,
        min: [-d / 2, -d / 2, 0],
        max: [d / 2, d / 2, pinHeight],
        volume: area(shaft) * pinHeight,
        circles: [[0, 0, d]],
        euler: 2,
      }
}
