import { derive, fits, letters, type Fit, type Job, type Recipe } from './recipe'
export function summary(jobs: Job[]) {
  const done = jobs.filter((j) => j.state === 'complete')
  const rows = letters.map((letter, i) => {
    const counts = Object.fromEntries(fits.map((f) => [f, 0])) as Record<Fit, number>
    for (const j of done) counts[j.observations[i].fit]++
    const valid = counts.binds + counts.slides + counts.loose
    const repeatable = counts.slides >= 2 && counts.slides === valid
    return {
      letter,
      counts,
      valid,
      repeatable,
      conflict: [counts.binds, counts.slides, counts.loose].filter(Boolean).length > 1,
    }
  })
  return { rows, total: done.length, first: rows.findIndex((row) => row.repeatable) }
}
export function pattern(j: Job) {
  const statuses = j.observations.map((o) => o.fit)
  const slide = statuses.indexOf('slides')
  const flags: string[] = []
  if (statuses.every((f) => f === 'binds')) flags.push('All bind')
  if (statuses.every((f) => f === 'loose')) flags.push('All loose')
  if (slide !== -1 && statuses.slice(slide).includes('binds')) flags.push('Binds after a slide')
  const attempted = statuses
    .map((f, i) => (f === 'untested' || f === 'invalid' ? -1 : i))
    .filter((i) => i >= 0)
  if (attempted.length && attempted.at(-1)! - attempted[0] + 1 > attempted.length)
    flags.push('Gap in valid trials')
  return { slide, flags }
}

// Use the first observed slide as a reference point, never as a prediction.
// Reproduce its exact clearance in the next sweep, even with odd µm steps.
export function finerSweep(recipe: Recipe, job: Job) {
  if (job.state !== 'complete' || job.recipeId !== recipe.id || recipe.stepUm <= 50) return
  const anchor = derive(recipe)[pattern(job).slide]
  if (!anchor) return
  // A can be at most 300 µm. At high clearances we may need the reference at F.
  const stepUm = Math.max(50, Math.ceil(recipe.stepUm / 2), Math.ceil((anchor.clearance - 300) / 5))
  if (stepUm >= recipe.stepUm) return
  for (const i of [2, 3, 4, 5, 1, 0]) {
    const startUm = anchor.clearance - stepUm * i
    if (startUm >= 0 && startUm <= 300 && startUm + 5 * stepUm <= 1000)
      return { startUm, stepUm, index: i, anchor }
  }
}
