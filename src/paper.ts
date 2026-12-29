import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { derive, mm, names, protocol, today, type Job, type Recipe } from './recipe'
import { outline, plateSize, pinHeight } from './geometry'
import { localURL, type Card } from './card'

export type Paper = 'A4' | 'Letter'
const pt = 72 / 25.4
const ink = rgb(0.095, 0.125, 0.14),
  muted = rgb(0.29, 0.34, 0.36),
  rule = rgb(0.72, 0.75, 0.76),
  wash = rgb(0.94, 0.95, 0.95)
export async function paper(r: Recipe, j: Job | undefined, card: Card, format: Paper) {
  const doc = await PDFDocument.create()
  const [w, h] = format === 'A4' ? [210, 297] : [215.9, 279.4]
  const p = doc.addPage([w * pt, h * pt])
  const regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const chars = new Set(regular.getCharacterSet())
  const right = w - 14
  function box(x: number, y: number, width: number, height: number, color = ink) {
    p.drawRectangle({
      x: x * pt,
      y: (h - y - height) * pt,
      width: width * pt,
      height: height * pt,
      color,
    })
  }
  function line(x: number, y: number, u: number, v: number, thickness = 0.3, color = ink) {
    p.drawLine({
      start: { x: x * pt, y: (h - y) * pt },
      end: { x: u * pt, y: (h - v) * pt },
      thickness: thickness * pt,
      color,
    })
  }
  function text(s: string, x: number, y: number, size = 9, strong = false, color = ink, max = 185) {
    const font = strong ? bold : regular
    const scale = Math.min(size, (max * pt) / font.widthOfTextAtSize(s, 1))
    p.drawText(s, { x: x * pt, y: (h - y) * pt, size: scale, font, color })
  }
  async function label(s: string, x: number, y: number, max: number) {
    if (!s) return text('Unspecified', x, y, 9, false, muted)
    if ([...s].every((ch) => chars.has(ch.codePointAt(0)!))) return text(s, x, y, 10, true, ink, max)
    // Preserve Unicode in printed labels using the browser's local glyph fallback.
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d')!
    ctx.font = 'bold 60px sans-serif'
    c.width = Math.ceil(ctx.measureText(s).width) + 10
    c.height = 90
    ctx.font = 'bold 60px sans-serif'
    ctx.fillText(s, 5, 65)
    const png = await doc.embedPng(c.toDataURL('image/png'))
    const k = Math.min(1 / 6, (max * pt) / c.width)
    p.drawImage(png, { x: x * pt, y: (h - y) * pt - 25 * k, width: c.width * k, height: c.height * k })
  }
  const { publicLabels: l, modules, pitch } = card
  text('Print Fit Cards', 14, 18, 21, true)
  text(
    card.simulated
      ? 'SIMULATED  /  REV ' + (j?.revision ?? 0)
      : j
        ? 'PRINT RECORD  /  REV ' + j.revision
        : 'BLANK WORKSHEET',
    right - 54,
    17,
    10,
    true,
    ink,
    54,
  )
  line(14, 22, right, 22, 0.6)
  text(
    'Recipe ' +
      (card.simulated ? 'demo' : r.id.slice(0, 8)) +
      '   /   ' +
      (j ? 'Job ' + j.id.slice(0, 8) + '   /   ' + j.printedAt : 'Vertical six v1') +
      '   /   Card ' +
      today(),
    14,
    28,
    8.5,
    false,
    muted,
  )
  for (const [i, [title, value]] of [
    ['PRINTER', l.printer],
    ['FILAMENT', l.filament],
    ['PROFILE', l.profile],
    ['SLICER', l.slicer],
  ].entries()) {
    const x = 14 + (i % 2) * 64,
      y = 36 + Math.floor(i / 2) * 13
    text(title, x, y, 7, true, muted)
    await label(value, x, y + 5, 60)
  }
  const comp = (n: number | null) => (n === null ? 'unknown' : mm(n) + ' mm')
  text(
    'Pin Ø ' + mm(r.pinUm) + ' mm     Start ' + mm(r.startUm) + ' mm     Step ' + mm(r.stepUm) + ' mm',
    14,
    63,
    10,
    true,
  )
  text('Nozzle ' + mm(r.nozzleUm) + ' mm    /    Layer ' + mm(r.layerUm) + ' mm', 14, 69)
  text(
    'XY compensation ' + comp(r.xyCompUm) + '    /    Elephant foot ' + comp(r.elephantFootUm),
    14,
    75,
    9,
    false,
    ink,
    126,
  )
  const qx = right - 45,
    qy = 26
  box(qx, qy, 45, 45, rgb(1, 1, 1))
  for (let y = 0; y < modules.size; y++)
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(y, x)) {
        let n = 1
        while (x + n < modules.size && modules.get(y, x + n)) n++
        box(qx + (x + 4) * pitch, qy + (y + 4) * pitch, n * pitch, pitch, rgb(0, 0, 0))
        x += n - 1
      }
    }
  text(localURL(card.url) ? 'LOCAL PREVIEW ONLY' : 'SCAN FOR SNAPSHOT', qx + 5, 75, 8, true)
  line(14, 80, right, 80, 0.3, rule)
  const stations = derive(r)
  const points = outline(stations)
  const x0 = 14,
    y0 = 109
  text('TOP VIEW   /   CLIP AT UPPER LEFT', 14, 86, 7.5, true, muted)
  points.forEach(([x, y], i) => {
    const [a, b] = points[(i + 1) % points.length]
    line(x0 + x, y0 - y, x0 + a, y0 - b)
  })
  for (const s of stations) {
    p.drawCircle({
      x: (x0 + s.x) * pt,
      y: (h - y0 + s.y) * pt,
      size: (s.hole / 2000) * pt,
      borderColor: ink,
      borderWidth: 0.75,
    })
    text(s.letter, x0 + s.x - 1.1, y0 - s.y + 1, 8, true)
  }
  text(plateSize.join(' × ') + ' mm', 14, 114, 8, false, muted)
  const d = r.pinUm / 1000
  box(111, 109 - pinHeight, d, pinHeight, wash)
  line(111, 109, 111, 91)
  line(111 + d, 109, 111 + d, 91)
  line(111, 91, 111 + d, 91)
  line(109, 109, 113 + d, 109, 0.85)
  text('Insert this end first', 122, 93, 9, true)
  text('Upright pin  /  18 mm', 122, 100, 8)
  text('Bed end', 122, 109, 8, true)
  const columns = [16, 38, 65, 94, 120, 151]
  box(14, 118, w - 28, 8, ink)
  ;['Station', 'Hole Ø', 'Clearance', 'Gap / side', 'Result', 'X / Y or notes'].forEach((s, i) =>
    text(s, columns[i], 123.5, 9, true, rgb(1, 1, 1)),
  )
  for (const s of stations) {
    const y = 126 + s.i * 8
    if (s.i % 2) box(14, y, w - 28, 8, wash)
    const fit = j?.observations[s.i].fit
    ;[s.letter, mm(s.hole), mm(s.clearance), mm(s.gap), fit ? names[fit] : ''].forEach((v, i) =>
      text(v, columns[i], y + 5.5, 9.5, i === 0 || i === 4),
    )
    line(14, y + 8, right, y + 8, 0.15, rule)
  }
  text(
    'All dimensions in mm. Hole diameter = pin diameter + diametral clearance. Gap per side = clearance / 2.',
    14,
    180,
    8.5,
    false,
    muted,
    w - 28,
  )
  text('Binds', 14, 188, 9, true)
  text('Fails to pass freely', 30, 188)
  text('Slides', 92, 188, 9, true)
  text('Light guidance, little play', 108, 188)
  text('Loose', 14, 194, 9, true)
  text('Noticeable side play', 30, 194)
  text('Invalid', 92, 194, 9, true)
  text('Damage, obstruction or protocol error', 108, 194)
  line(14, 199, right, 199, 0.3, rule)
  text('Test procedure', 14, 207, 12, true)
  let y = 214
  for (const [i, step] of protocol.entries()) {
    text(String(i + 1) + '.', 14, y, 9, true)
    let row = ''
    for (const word of step.split(' ')) {
      if (regular.widthOfTextAtSize(row + ' ' + word, 9) > (w - 36) * pt) {
        text(row, 21, y)
        row = ''
        y += 4.3
      }
      row += (row ? ' ' : '') + word
    }
    text(row, 21, y)
    y += 6.8
  }
  line(14, h - 15, 64, h - 15, 0.5)
  for (const x of [14, 64]) line(x, h - 17, x, h - 13, 0.5)
  text('50 mm   /   Print at actual size (100%)', 70, h - 14, 8.5, true)
  text('Vertical six v1   /   ' + format, right - 32, h - 14, 8, false, muted, 32)
  return doc.save()
}
