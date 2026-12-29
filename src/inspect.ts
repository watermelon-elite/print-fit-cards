import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { Vector3 } from 'three'
import { check, message } from './recipe'
import type { expected } from './geometry'

type Target = ReturnType<typeof expected>
const key = (p: Vector3) =>
  p
    .toArray()
    .map((n) => Math.round(n * 10000))
    .join(',')
function describe(points: Vector3[]) {
  const min = [Infinity, Infinity, Infinity],
    max = min.map((v) => -v)
  for (const p of points)
    p.toArray().forEach((v, i) => {
      min[i] = Math.min(v, min[i])
      max[i] = Math.max(v, max[i])
    })
  return { min, max, center: min.map((v, i) => (max[i] + v) / 2), size: min.map((v, i) => max[i] - v) }
}
function slice(faces: Vector3[][]) {
  const adj = new Map<string, string[]>(),
    points = new Map<string, Vector3>()
  for (const face of faces) {
    const cuts: Vector3[] = []
    face.forEach((a, i) => {
      const b = face[(i + 1) % 3]
      if (a.z < 2 !== b.z < 2) cuts.push(a.clone().lerp(b, (2 - a.z) / (b.z - a.z)))
    })
    if (cuts.length === 0) continue
    cuts.forEach((p, i) => {
      const k = key(p)
      points.set(k, p)
      adj.set(k, [...(adj.get(k) ?? []), key(cuts[1 - i])])
    })
  }
  const loops = []
  for (const start of points.keys()) {
    if (!adj.has(start)) continue
    const poly: Vector3[] = []
    let current = start,
      last = ''
    do {
      const neighbors = adj.get(current)
      check(neighbors?.length === 2, 'Open or branching section at ' + current)
      poly.push(points.get(current)!)
      adj.delete(current)
      const next = neighbors[0] === last ? neighbors[1] : neighbors[0]
      last = current
      current = next
    } while (current !== start)
    check(poly.length >= 3, 'Collapsed section loop.')
    loops.push(describe(poly))
  }
  return loops.sort((a, b) => a.min[0] - b.min[0])
}
export function verify(bytes: Uint8Array, target: Target) {
  const issues: string[] = []
  function near(label: string, actual: number, wanted: number, tol = 0.01) {
    if (!Number.isFinite(actual) || Math.abs(actual - wanted) > tol)
      issues.push(label + ' measured ' + actual + ' (expected ' + wanted + ' ± ' + tol + ').')
  }
  try {
    check(
      bytes.length >= 84 &&
        84 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(80, true) * 50 === bytes.length,
      'Incorrect binary STL length.',
    )
    const parsed = new STLLoader().parse(bytes.slice().buffer)
    const attr = parsed.getAttribute('position')
    parsed.dispose()
    const vertices = new Map<string, number>()
    const edges = new Map<string, { face: number; from: number; uses: number }>()
    const faces: Vector3[][] = [],
      links: number[][] = []
    let volume = 0
    for (let i = 0; i < attr.count; i += 3) {
      const f = i / 3
      const face = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(attr, i + j))
      faces.push(face)
      links.push([])
      const ids = face.map((p) => {
        check(p.toArray().every(Number.isFinite), 'Nonfinite position at face ' + f)
        const k = key(p)
        if (!vertices.has(k)) vertices.set(k, vertices.size)
        return vertices.get(k)!
      })
      const [a, b, c] = face
      check(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() > 0, 'Zero area at face ' + f)
      volume += a.dot(b.clone().cross(c)) / 6
      ids.forEach((from, j) => {
        const to = ids[(j + 1) % 3]
        check(from !== to, 'Collapsed edge at face ' + f)
        const k = from < to ? from + '-' + to : to + '-' + from
        const edge = edges.get(k)
        if (!edge) edges.set(k, { face: f, from, uses: 1 })
        else {
          check(
            edge.uses === 1 && edge.from === to,
            'Non-manifold or inconsistent edge ' + k + ' at face ' + f,
          )
          edge.uses++
          links[f].push(edge.face)
          links[edge.face].push(f)
        }
      })
    }
    const open = [...edges.values()].filter((e) => e.uses !== 2).length
    check(!open, open + ' boundary edges.')
    const seen = new Set<number>(),
      queue = [0]
    while (queue.length) {
      const i = queue.pop()!
      if (!seen.has(i)) {
        seen.add(i)
        queue.push(...links[i])
      }
    }
    near('Connected faces', seen.size, faces.length, 0)
    const euler = vertices.size - edges.size + faces.length
    near('Euler characteristic', euler, target.euler, 0)
    check(volume > 0, 'Signed volume ' + volume + ' mm³ is not positive.')
    near('Volume (mm³)', volume, target.volume, 0.01)
    const bounds = describe(faces.flat())
    for (const i of [0, 1, 2]) {
      near('Minimum ' + 'XYZ'[i], bounds.min[i], target.min[i])
      near('Maximum ' + 'XYZ'[i], bounds.max[i], target.max[i])
      near('Extent ' + 'XYZ'[i], bounds.size[i], target.max[i] - target.min[i])
    }
    const loops = slice(faces),
      outer = target.part === 'plate' ? 1 : 0
    near('Loops at z=2', loops.length, target.circles.length + outer, 0)
    if (outer && loops.length)
      for (const i of [0, 1]) {
        near('Outer section minimum', loops[0].min[i], target.min[i])
        near('Outer section maximum', loops[0].max[i], target.max[i])
      }
    target.circles.forEach((circle, j) => {
      const loop = loops[j + outer]
      if (!loop) return
      for (const i of [0, 1]) {
        near('Circle ' + (j + 1) + ' center ' + 'XY'[i], loop.center[i], circle[i])
        near('Circle ' + (j + 1) + ' diameter ' + 'XY'[i], loop.size[i], circle[2])
      }
    })
    return { measurements: { bounds, volume, euler, loops, triangles: faces.length }, issues }
  } catch (e) {
    issues.push(message(e))
    return { measurements: null, issues }
  }
}
