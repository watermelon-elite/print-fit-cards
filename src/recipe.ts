export const letters = ['A', 'B', 'C', 'D', 'E', 'F'] as const
export const fits = ['untested', 'binds', 'slides', 'loose', 'invalid'] as const
export type Fit = (typeof fits)[number]
export const names = {
  untested: 'Untested',
  binds: 'Binds',
  slides: 'Slides',
  loose: 'Loose',
  invalid: 'Invalid',
}
export interface Recipe {
  id: string
  version: 1
  geometry: 'vertical-six-v1'
  parent?: string
  pinUm: number
  startUm: number
  stepUm: number
  nozzleUm: number
  layerUm: number
  xyCompUm: number | null
  elephantFootUm: number | null
  printer: string
  filament: string
  profile: string
  slicer: string
  spool: string
  notes: string
}
export interface Observation {
  station: number
  fit: Fit
  note: string
  photoIds: string[]
  holeXUm?: number
  holeYUm?: number
}
export interface Job {
  id: string
  recipeId: string
  revision: number
  printedAt: string
  state: 'draft' | 'recording' | 'complete'
  pinXUm?: number
  pinYUm?: number
  resolutionUm?: number
  observations: Observation[]
  notes: string
}
export function uid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // A phone opening a LAN preview over HTTP may lack the secure-context UUID API.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join(
    '-',
  )
}
export const today = () => {
  const d = new Date()
  return new Date(d.getTime() - 60000 * d.getTimezoneOffset()).toISOString().slice(0, 10)
}
export function validDay(s: string) {
  return (
    typeof s === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  )
}
export function blank(): Recipe {
  return {
    id: uid(),
    version: 1,
    geometry: 'vertical-six-v1',
    pinUm: 6000,
    startUm: 0,
    stepUm: 100,
    nozzleUm: 400,
    layerUm: 200,
    xyCompUm: null,
    elephantFootUm: null,
    printer: '',
    filament: '',
    profile: '',
    slicer: '',
    spool: '',
    notes: '',
  }
}
export function newJob(recipe: Recipe): Job {
  return {
    id: uid(),
    recipeId: recipe.id,
    revision: 1,
    printedAt: today(),
    state: 'draft',
    notes: '',
    observations: letters.map((_, station) => ({ station, fit: 'untested', note: '', photoIds: [] })),
  }
}
export function example() {
  const recipe: Recipe = {
    ...blank(),
    id: 'simulated',
    printer: 'Workshop MK4',
    filament: 'PLA',
    spool: 'DEMO-01',
    profile: '0.20 Quality',
    slicer: 'PrusaSlicer 2.9',
    elephantFootUm: 150,
    xyCompUm: 0,
  }
  const job: Job = { ...newJob(recipe), id: 'example', printedAt: '2026-04-18', state: 'complete' }
  const sample: Fit[] = ['binds', 'binds', 'slides', 'slides', 'loose', 'loose']
  job.observations.forEach((o, i) => (o.fit = sample[i]))
  return { recipe, job }
}
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
export function parseMm(value: string) {
  const m = /^(-?)(\d+)(?:\.(\d{1,3}))?$/.exec(value.trim().replace(/^(-?)\./, '$10.'))
  check(m, 'Enter millimeters with up to three decimal places.')
  const um = Number(m[2]) * 1000 + Number((m[3] || '').padEnd(3, '0'))
  check(Number.isSafeInteger(um), 'Value is too large.')
  return m[1] ? -um : um
}
// The only fractional micrometers are half-gaps.
export function mm(um: number) {
  return (um / 1000)
    .toFixed(4)
    .replace(/(\.\d\d\d?)0$/, '$1')
    .replace(/(\.\d\d)0$/, '$1')
}
export const inRange = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
export function validate(r: Recipe) {
  check(r.version === 1 && r.geometry === 'vertical-six-v1', 'Unsupported recipe version.')
  check(inRange(r.pinUm, 5000, 8000), 'Pin diameter must be 5–8 mm.')
  check(inRange(r.startUm, 0, 300), 'Starting clearance must be 0–0.30 mm.')
  check(inRange(r.stepUm, 50, 200), 'Step must be 0.05–0.20 mm.')
  check(r.startUm + r.stepUm * 5 <= 1000, 'Clearance at F exceeds 1.00 mm. Reduce start or step.')
  check(
    inRange(r.nozzleUm, 1, 5000) && inRange(r.layerUm, 1, 5000),
    'Nozzle and layer height must be positive and at most 5 mm.',
  )
  for (const v of [r.xyCompUm, r.elephantFootUm])
    check(v === null || inRange(v, -5000, 5000), 'Compensation must be within ±5 mm or blank.')
  for (const v of [r.printer, r.filament, r.profile, r.slicer, r.spool])
    check(typeof v === 'string' && v.length <= 100 && !/[\x00-\x1f]/.test(v), 'Invalid print label.')
  check(typeof r.notes === 'string' && r.notes.length <= 4000, 'Recipe notes are too long.')
}
export function derive(r: Recipe) {
  validate(r)
  return Object.freeze(
    letters.map((letter, i) => {
      const clearance = r.startUm + i * r.stepUm
      return Object.freeze({
        letter,
        i,
        clearance,
        gap: clearance / 2,
        hole: r.pinUm + clearance,
        x: (9000 + 13200 * i) / 1000,
        y: 10,
      })
    }),
  )
}
export type Stations = ReturnType<typeof derive>
export const protocol = [
  'Print both files together at 100% in mm with the recorded profile. Keep the plate flat and pin upright. Inspect dimensions, first layers and holes. Note any supports, brim or cleanup.',
  'Cool both pieces. Inspect before sanding or drilling. Orient the clipped corner at upper left. Insert the non-bed end from the top. Use the same pin for all six holes.',
  'Work from F to A. Apply gentle, consistent pressure through the full thickness. Stop if force is needed. Leave skipped stations untested and explain any invalid test.',
  'Record outcomes, optional X and Y diameters, tool resolution, notes and photos. Keep failed trials. Start a separate job for each new print.',
]
