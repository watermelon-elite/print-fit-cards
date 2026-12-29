import { expect, test } from 'vitest'
import { measuredClearance, resultsCsv } from '../src/comparison'
import { blank, newJob } from '../src/recipe'

test('clearance uses both readings on the same axis, including zero and negative differences', () => {
  const job = newJob(blank())
  const hole = job.observations[0]
  job.pinXUm = 6061
  hole.holeYUm = 6021
  expect(measuredClearance(job, hole)).toStrictEqual({ x: undefined, y: undefined })
  hole.holeXUm = 6012
  expect(measuredClearance(job, hole)).toStrictEqual({ x: -49, y: undefined })
  job.pinYUm = 6021
  expect(measuredClearance(job, hole)).toStrictEqual({ x: -49, y: 0 })
})

test('CSV keeps each station, revision, state and available measurement at full precision', () => {
  const recipe = { ...blank(), stepUm: 125, xyCompUm: 0, elephantFootUm: -200 }
  const first = newJob(recipe)
  const second = newJob(recipe)
  first.state = 'complete'
  first.revision = 4
  first.pinXUm = 6061
  first.resolutionUm = 5
  first.observations[1].holeXUm = 6012
  first.observations[1].fit = 'binds'
  const csv = new TextDecoder().decode(resultsCsv(recipe, [first, second, newJob(blank())]))
  const [header, ...rows] = csv.trimEnd().split('\r\n')
  expect(rows).toHaveLength(12)
  const columns = header.split(',')
  function row(index: number) {
    const values = rows[index].split(',')
    expect(values).toHaveLength(columns.length)
    return Object.fromEntries(columns.map((key, i) => [key, values[i]]))
  }
  expect(row(1)).toMatchObject({
    recipe_id: recipe.id,
    job_id: first.id,
    revision: '4',
    state: 'complete',
    station: 'B',
    fit: 'binds',
    nominal_clearance_mm: '0.125',
    nominal_gap_per_side_mm: '0.0625',
    measured_pin_x_mm: '6.061',
    measured_hole_x_mm: '6.012',
    measured_clearance_x_mm: '-0.049',
    measured_clearance_y_mm: '',
    tool_resolution_mm: '0.005',
    xy_compensation_mm: '0.00',
    elephant_foot_mm: '-0.20',
  })
  expect(row(11)).toMatchObject({
    job_id: second.id,
    state: 'draft',
    station: 'F',
    fit: 'untested',
    measured_clearance_x_mm: '',
  })
})

test('CSV quotes labels, neutralizes formula prefixes and leaves out private material', () => {
  const recipe = {
    ...blank(),
    printer: '東京, "Mk4"',
    profile: ' =1+1',
    filament: '@PLA',
    slicer: '+v2',
    notes: 'private recipe',
    spool: 'private spool',
  }
  const job = newJob(recipe)
  job.notes = 'private job'
  job.observations[0].note = 'private station'
  job.observations[0].photoIds = ['private image']
  const csv = new TextDecoder().decode(resultsCsv(recipe, [job]))
  expect(csv).toContain('"東京, ""Mk4""","\'@PLA","\' =1+1","\'+v2"')
  expect(csv).not.toContain('private')
})
