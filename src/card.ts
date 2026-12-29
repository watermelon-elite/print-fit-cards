import QRCode from 'qrcode'
import { blank, check, fits, inRange, newJob, validDay, validate, type Job, type Recipe } from './recipe'
export type Labels = Pick<Recipe, 'printer' | 'filament' | 'profile' | 'slicer'>
export const publicKeys = ['printer', 'filament', 'profile', 'slicer'] as const
export function labels(r: Recipe): Labels {
  const { printer, filament, profile, slicer } = r
  return { printer, filament, profile, slicer }
}
export function baseURL() {
  const base = import.meta.env?.VITE_CARD_BASE || import.meta.env?.BASE_URL || './'
  const url = new URL(base, location.href)
  check(
    ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password,
    'Invalid card base.',
  )
  return url.origin + url.pathname.replace(/\/?$/, '/')
}
export function localURL(url: string) {
  return /^(localhost|127\..*|\[::1\]|0\.0\.0\.0)$/.test(new URL(url).hostname)
}
const status = '-BSLI'
export function snapshot(r: Recipe, j?: Job, publicLabels = labels(r), simulated = false) {
  validate(r)
  if (j) {
    check(j.recipeId === r.id, 'This print job belongs to a different recipe.')
    check(validDay(j.printedAt) && inRange(j.revision, 1, 1e9), 'Invalid job date or revision.')
    check(
      j.observations.length === 6 &&
        j.observations.every((o, i) => o.station === i && fits.includes(o.fit)),
      'Expected six results in station order A–F.',
    )
  }
  const tuple = [
    1,
    1,
    ...publicKeys.map((k) => publicLabels[k]),
    r.pinUm,
    r.startUm,
    r.stepUm,
    r.nozzleUm,
    r.layerUm,
    r.xyCompUm,
    r.elephantFootUm,
    j?.printedAt ?? null,
    j?.revision ?? 0,
    j ? j.observations.map((o) => status[fits.indexOf(o.fit)]).join('') : '------',
    simulated ? 1 : 0,
  ]
  const bytes = new TextEncoder().encode(JSON.stringify(tuple))
  check(bytes.length <= 768, 'Shorten the public labels to fit the QR.')
  const payload = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  decode(payload)
  return payload
}
export function decode(payload: string) {
  check(payload.length <= 1024 && /^[\w-]+$/.test(payload), 'Malformed or oversized card.')
  const raw = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
  const tuple = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))),
  )
  check(
    Array.isArray(tuple) && tuple.length === 17 && tuple[0] === 1 && tuple[1] === 1,
    'Unknown card format.',
  )
  const [
    ,
    ,
    printer,
    filament,
    profile,
    slicer,
    pinUm,
    startUm,
    stepUm,
    nozzleUm,
    layerUm,
    xyCompUm,
    elephantFootUm,
    date,
    revision,
    codes,
    flag,
  ] = tuple
  const recipe: Recipe = {
    ...blank(),
    printer,
    filament,
    profile,
    slicer,
    pinUm,
    startUm,
    stepUm,
    nozzleUm,
    layerUm,
    xyCompUm,
    elephantFootUm,
  }
  validate(recipe)
  check(
    typeof codes === 'string' && /^[-BSLI]{6}$/.test(codes) && [0, 1].includes(flag),
    'Invalid station codes.',
  )
  check(
    date === null ? revision === 0 && codes === '------' : validDay(date) && inRange(revision, 1, 1e9),
    'Invalid job date or revision.',
  )
  const job = date === null ? undefined : newJob(recipe)
  if (job) {
    job.printedAt = date
    job.revision = revision
    job.observations.forEach((o, i) => {
      o.fit = fits[status.indexOf(codes[i])]
      if (o.fit === 'invalid') o.note = 'Marked invalid on original card. Reason kept private.'
    })
  }
  return { recipe, job, simulated: flag === 1 }
}
export function cardData(base: string, r: Recipe, j?: Job, publicLabels = labels(r), simulated = false) {
  const url = base + '#fit1=' + snapshot(r, j, publicLabels, simulated)
  const error = 'QR too dense for 45 mm. Shorten the public labels or base URL.'
  let modules
  try {
    modules = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules
  } catch {
    throw new Error(error)
  }
  const pitch = 45 / (modules.size + 8)
  check(pitch >= 0.4, error)
  return { url, modules, pitch, publicLabels, simulated }
}
export type Card = ReturnType<typeof cardData>
