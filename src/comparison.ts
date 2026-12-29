import { derive, mm, type Job, type Observation, type Recipe } from './recipe'

function difference(hole?: number, pin?: number) {
  return hole !== undefined && pin !== undefined ? hole - pin : undefined
}

export function measuredClearance(j: Job, o: Observation) {
  return { x: difference(o.holeXUm, j.pinXUm), y: difference(o.holeYUm, j.pinYUm) }
}

const measurement = (um?: number | null) => (um == null ? '' : mm(um))

// Quote label text and keep spreadsheet formula prefixes inert. Signed measurements are numeric.
function label(text: string) {
  const prefix = /^\s*[=+@＝＋＠－-]/u.test(text) ? "'" : ''
  return '"' + prefix + text.replaceAll('"', '""') + '"'
}

// The caller supplies current jobs only. Preserve unfinished and skipped trials explicitly.
export function resultsCsv(r: Recipe, jobs: Job[]) {
  const stations = derive(r)
  const lines: string[] = []
  for (const job of jobs) {
    if (job.recipeId !== r.id) continue
    for (const station of stations) {
      const obs = job.observations[station.i]
      const actual = measuredClearance(job, obs)
      const row = {
        recipe_id: r.id,
        job_id: job.id,
        revision: job.revision,
        printed_at: job.printedAt,
        state: job.state,
        station: station.letter,
        fit: obs.fit,
        nominal_pin_mm: mm(r.pinUm),
        nominal_hole_mm: mm(station.hole),
        nominal_clearance_mm: mm(station.clearance),
        nominal_gap_per_side_mm: mm(station.gap),
        measured_pin_x_mm: measurement(job.pinXUm),
        measured_pin_y_mm: measurement(job.pinYUm),
        measured_hole_x_mm: measurement(obs.holeXUm),
        measured_hole_y_mm: measurement(obs.holeYUm),
        measured_clearance_x_mm: measurement(actual.x),
        measured_clearance_y_mm: measurement(actual.y),
        tool_resolution_mm: measurement(job.resolutionUm),
        printer: label(r.printer),
        filament: label(r.filament),
        profile: label(r.profile),
        slicer: label(r.slicer),
        nozzle_mm: mm(r.nozzleUm),
        layer_height_mm: mm(r.layerUm),
        xy_compensation_mm: measurement(r.xyCompUm),
        elephant_foot_mm: measurement(r.elephantFootUm),
      }
      if (!lines.length) lines.push(Object.keys(row).join(','))
      lines.push(Object.values(row).join(','))
    }
  }
  return new TextEncoder().encode('\uFEFF' + lines.join('\r\n') + '\r\n')
}
