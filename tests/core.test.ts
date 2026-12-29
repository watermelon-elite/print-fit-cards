import { describe, test, expect } from 'vitest'
import { blank, derive, example, mm, newJob, parseMm, uid, type Fit } from '../src/recipe'
import { area, build, expected, outline } from '../src/geometry'
import { verify } from '../src/inspect'
import { solid } from '../src/kit'
import { pattern, summary } from '../src/results'
import { cardData, decode, snapshot } from '../src/card'
import { stage, restore, saveJob, backup, library, saveTransfer } from '../src/records'
import { strToU8, zipSync } from 'fflate'
import 'fake-indexeddb/auto'

describe('integer recipe', () => {
  test('dimension table and odd steps', () => {
    expect(derive(blank()).map((s) => [s.letter, mm(s.hole), mm(s.clearance), mm(s.gap)])).toEqual([
      ['A', '6.00', '0.00', '0.00'],
      ['B', '6.10', '0.10', '0.05'],
      ['C', '6.20', '0.20', '0.10'],
      ['D', '6.30', '0.30', '0.15'],
      ['E', '6.40', '0.40', '0.20'],
      ['F', '6.50', '0.50', '0.25'],
    ])
    const r = { ...blank(), stepUm: parseMm('.125') }
    expect(mm(derive(r)[1].gap)).toBe('0.0625')
    expect(derive(r)[5].hole).toBe(6625)
    expect(parseMm('-.025')).toBe(-25)
    for (const s of ['', '1.0000', '1e3', '1.', 'five', 'NaN', '-']) expect(() => parseMm(s)).toThrow()
    expect(newJob(r).observations.map((o) => o.fit)).toEqual(Array(6).fill('untested'))
  })
  test('invalid recipe never builds', () => {
    for (const patch of [
      { pinUm: 4999 },
      { pinUm: 8001 },
      { startUm: -1 },
      { stepUm: 49 },
      { stepUm: 201 },
      { startUm: 301 },
      { stepUm: 200, startUm: 1 },
      { layerUm: 0 },
      { xyCompUm: 1.5 },
    ])
      expect(() => build({ ...blank(), ...patch })).toThrow()
  })
})
describe('STL bytes', () => {
  for (const pinUm of [5000, 6000, 8000])
    for (const [startUm, stepUm] of [
      [0, 50],
      [0, 100],
      [0, 200],
      [300, 50],
      [300, 140],
      [5, 199],
      [0, 125],
    ]) {
      test([pinUm, startUm, stepUm].join('/'), () => {
        const r = { ...blank(), pinUm, startUm, stepUm }
        const p = outline(derive(r))
        expect(area(p)).toBeCloseTo(84 * 20 - 8 - 21 * 0.6, 7)
        expect(p).toHaveLength(68)
        expect(p[65][0] - p[48][0]).toBeCloseTo(11.2)
        for (const name of ['plate', 'pin'] as const) {
          const { measurements: m, target: t } = solid(r, name)
          expect(m.loops).toHaveLength(name === 'plate' ? 7 : 1)
          expect(m.bounds.min[2]).toBe(0)
          expect(m.euler).toBe(t.euler)
          expect(Math.abs(m.volume - t.volume)).toBeLessThan(0.01)
        }
      })
    }
  test('reject truncation, nonfinite and wrong sizes', () => {
    const r = blank(),
      { bytes, target } = solid(r, 'pin')
    expect(verify(bytes.slice(0, -2), target).issues.length).toBeTruthy()
    expect(verify(bytes, expected({ ...r, pinUm: 8000 }, 'pin')).issues.join()).toMatch(/diameter/)
    new DataView(bytes.buffer).setFloat32(96, NaN, true)
    expect(verify(bytes, target).issues.join()).toMatch(/Nonfinite/)
  })
})
test('repeatability excludes missing, conflicts, invalid and incomplete prints', () => {
  const { job: a } = example()
  const b = structuredClone(a)
  b.id = uid()
  b.observations[2].fit = 'binds'
  expect(pattern(a).slide).toBe(2)
  expect(summary([a, b]).first).toBe(3)
  expect(summary([a, b]).rows[2].conflict).toBe(true)
  b.observations[3].fit = 'invalid'
  expect(summary([a, b]).first).toBe(-1)
  expect(summary([a, b]).rows[3].valid).toBe(1)
  expect(pattern(b).flags).toContain('Gap in valid trials')
  b.state = 'recording'
  expect(summary([a, b]).total).toBe(1)
  for (const fit of ['loose', 'binds'] as Fit[]) {
    b.observations.forEach((o) => (o.fit = fit))
    expect(pattern(b).flags[0]).toMatch(/^All/)
  }
  b.observations[0].fit = 'slides'
  expect(pattern(b).flags).toContain('Binds after a slide')
})
test('bounded Unicode snapshots contain no private fields or storage keys', () => {
  const r = {
    ...blank(),
    printer: 'Tōkyō 東京',
    slicer: 'v2',
    profile: '<b>x</b>',
    xyCompUm: 0,
    spool: 'secret',
    notes: 'hidden',
  }
  const j = newJob(r)
  j.observations[3].fit = 'loose'
  const payload = snapshot(r, j),
    d = decode(payload)
  expect(d.recipe).toMatchObject({ ...r, id: d.recipe.id, spool: '', notes: '' })
  expect(d.job?.observations[3].fit).toBe('loose')
  const raw = Buffer.from(payload, 'base64url').toString()
  for (const s of [r.id, j.id, 'secret', 'hidden']) expect(raw).not.toContain(s)
  const tuple = JSON.parse(raw)
  for (const [index, value] of [
    [0, 2],
    [1, 99],
    [2, 5],
    [6, 9],
    [7, 0.125],
    [10, null],
    [11, false],
    [13, '2025-02-29'],
    [14, -1],
    [15, 'SSSSS'],
    [15, '-BSLIZ'],
    [16, 3],
  ]) {
    const bad = [...tuple]
    bad[Number(index)] = value
    expect(() => decode(Buffer.from(JSON.stringify(bad)).toString('base64url'))).toThrow()
  }
  for (const s of ['', '%x', 'a', '_'.repeat(1025)]) expect(() => decode(s)).toThrow()
  expect(() => cardData('https://example.org/' + 'a'.repeat(750), r)).toThrow(/dense/)
  expect(decode(snapshot(r)).job).toBeUndefined()
})
test('atomic optimistic writes, history, staged restore and conflicting backups', async () => {
  const r = blank(),
    j = newJob(r)
  j.state = 'complete'
  await saveJob(r, j, 0, new Map())
  await expect(saveJob(r, j, 0, new Map())).rejects.toThrow(/newer/)
  await expect(saveJob(r, j, 1, new Map())).rejects.toThrow(/Revise/)
  const lib = await saveJob(r, { ...j, state: 'recording' }, 1, new Map(), true)
  expect(lib.history[0].state).toBe('complete')
  expect(lib.jobs[0].revision).toBe(2)
  const bytes = await backup()
  expect(await restore(await stage(bytes))).toEqual(lib)
  const copy = structuredClone(lib)
  copy.recipes.unshift(blank())
  copy.jobs[0].notes = 'conflict'
  const archive = (obj: unknown) => zipSync({ 'records.json': strToU8(JSON.stringify(obj)) })
  await expect(restore(await stage(archive(copy)))).rejects.toThrow(/Conflicting/)
  expect(await library()).toEqual(lib)
  await expect(stage(archive({ ...lib, version: 4 }))).rejects.toThrow(/schema/)
  await expect(stage(archive({ ...lib, jobs: [j, j] }))).rejects.toThrow(/Duplicate/)
  await expect(stage(zipSync({ '../outside': strToU8('bad') }))).rejects.toThrow(/Unsafe/)
  const plan = {
    id: uid(),
    recipeId: r.id,
    part: 'Lid',
    profile: 'Standard',
    planned: '2026-01-01',
    stations: [1, 3] as [number, number],
    notes: '',
  }
  await saveTransfer(plan)
  await expect(
    saveTransfer({ ...plan, outcomes: ['slides', 'loose'], tested: plan.planned }),
  ).rejects.toThrow(/later/)
  const db = await saveTransfer({ ...plan, outcomes: ['slides', 'loose'], tested: '2026-01-02' })
  expect(db.transfers[0].outcomes).toEqual(['slides', 'loose'])
})
