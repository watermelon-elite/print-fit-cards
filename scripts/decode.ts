import { createCanvas } from '@napi-rs/canvas'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import jsQR from 'jsqr'

const fonts =
  dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')) + '/standard_fonts/'
export async function decodePdf(bytes: Uint8Array) {
  const task = getDocument({
    data: new Uint8Array(bytes),
    standardFontDataUrl: fonts,
    useSystemFonts: false,
  })
  const doc = await task.promise
  try {
    const page = await doc.getPage(1)
    const viewport = page.getViewport({ scale: 300 / 72 })
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
    const ctx = canvas.getContext('2d')
    await page.render({
      canvas: null,
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise
    const size = Math.ceil((55 * 300) / 25.4)
    const image = ctx.getImageData(
      canvas.width - Math.round((64 * 300) / 25.4),
      Math.round((21 * 300) / 25.4),
      size,
      size,
    )
    const qr = jsQR(image.data, size, size)
    if (!qr) throw new Error('No QR recovered from rendered PDF.')
    return { url: qr.data, width: canvas.width, height: canvas.height }
  } finally {
    await task.destroy()
  }
}
