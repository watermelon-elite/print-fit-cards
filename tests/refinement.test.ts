import { expect, test } from 'vitest'
import { blank, derive, newJob, uid } from '../src/recipe'
import { finerSweep } from '../src/results'

test('refinement retains the exact observed clearance on fine, odd and upper-bound sweeps', () => {
  for (const [startUm, stepUm] of [
    [0, 100],
    [0, 200],
    [1, 125],
    [300, 140],
    [300, 51],
    [125, 175],
  ]) {
    const r = { ...blank(), startUm, stepUm }
    for (const s of derive(r)) {
      const job = newJob(r)
      job.observations[s.i].fit = 'slides'
      job.state = 'complete'
      const draft = finerSweep(r, job)
      if (s.i === 5 && startUm === 300) {
        expect(draft).toBeUndefined()
        continue
      }
      expect(draft).toBeDefined()
      const sweep = derive({ ...r, startUm: draft!.startUm, stepUm: draft!.stepUm })
      expect(sweep[draft!.index].clearance).toBe(s.clearance)
      expect(draft!.stepUm).toBeLessThan(stepUm)
    }
  }
})
test('a finer test requires a completed matching job, an observed slide and room for a smaller step', () => {
  const r = blank()
  const j = newJob(r)
  j.observations[2].fit = 'slides'
  expect(finerSweep(r, j)).toBeUndefined()
  j.state = 'complete'
  expect(finerSweep({ ...r, id: uid() }, j)).toBeUndefined()
  expect(finerSweep({ ...r, stepUm: 50 }, j)).toBeUndefined()
  expect(finerSweep(r, j)).toMatchObject({ startUm: 100, stepUm: 50, index: 2 })
  j.observations[2].fit = 'binds'
  expect(finerSweep(r, j)).toBeUndefined()
})
