import { strToU8, unzipSync, zipSync } from 'fflate'
import { check, fits, inRange, uid, validDay, validate, type Fit, type Job, type Recipe } from './recipe'

export interface Transfer {
  id: string
  recipeId: string
  part: string
  profile: string
  planned: string
  stations: [number, number]
  tested?: string
  outcomes?: [Fit, Fit]
  notes: string
}
export interface Library {
  version: 1
  recipes: Recipe[]
  jobs: Job[]
  history: Job[]
  transfers: Transfer[]
}
export const empty = (): Library => ({ version: 1, recipes: [], jobs: [], history: [], transfers: [] })
export type Pictures = Map<string, Blob>
const limit = 350 * 1024
const validId = (id: string) =>
  typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
const short = (s: string) => typeof s === 'string' && s.length <= 4000
function unique(ids: string[]) {
  check(new Set(ids).size === ids.length, 'Duplicate record ID.')
}
const signature = (j: Job) => j.id + '@' + j.revision
function photoIds(lib: Library) {
  return new Set([...lib.jobs, ...lib.history].flatMap((j) => j.observations.flatMap((o) => o.photoIds)))
}
function validateRecords(lib: Library) {
  check(
    lib?.version === 1 && [lib.recipes, lib.jobs, lib.history, lib.transfers].every(Array.isArray),
    'Unsupported backup schema.',
  )
  const recipes = new Map(lib.recipes.map((r) => [r.id, r]))
  unique([...lib.recipes, ...lib.jobs, ...lib.transfers].map((r) => r.id))
  // Check each fork chain once, independent of the order in records.json.
  const verified = new Set<string>()
  for (const r of lib.recipes) {
    validate(r)
    check(validId(r.id), 'Invalid recipe identity.')
    if (r.parent === undefined || verified.has(r.id)) continue
    const path = new Set<string>()
    let current = r
    while (current.parent !== undefined && !verified.has(current.id)) {
      check(!path.has(current.id), 'Cycle in recipe history.')
      path.add(current.id)
      const parent = recipes.get(current.parent)
      check(parent, 'Missing parent recipe.')
      current = parent
    }
    for (const id of path) verified.add(id)
  }
  unique([...lib.jobs, ...lib.history].map(signature))
  for (const j of [...lib.jobs, ...lib.history]) {
    check(
      validId(j.id) &&
        recipes.has(j.recipeId) &&
        validDay(j.printedAt) &&
        inRange(j.revision, 1, 1e9) &&
        ['complete', 'draft', 'recording'].includes(j.state) &&
        short(j.notes),
      'Invalid print job.',
    )
    check(Array.isArray(j.observations) && j.observations.length === 6, 'Expected six results.')
    const measures = [j.pinXUm, j.pinYUm, j.resolutionUm]
    j.observations.forEach((o, i) => {
      check(
        o.station === i &&
          fits.includes(o.fit) &&
          short(o.note) &&
          (o.fit !== 'invalid' || o.note.trim()),
        'Each invalid result needs a reason.',
      )
      check(
        Array.isArray(o.photoIds) && o.photoIds.length <= 1 && o.photoIds.every(validId),
        'Invalid photo reference.',
      )
      measures.push(o.holeXUm, o.holeYUm)
    })
    check(
      measures.every((x) => x === undefined || inRange(x, 1, 100000)),
      'Measurements must be positive and at most 100 mm.',
    )
  }
  for (const j of lib.history)
    check(
      j.state === 'complete' &&
        lib.jobs.some((x) => x.id === j.id && x.recipeId === j.recipeId && x.revision > j.revision),
      'Invalid job history.',
    )
  for (const t of lib.transfers) {
    check(
      validId(t.id) &&
        recipes.has(t.recipeId) &&
        short(t.part) &&
        t.part.trim() &&
        short(t.profile) &&
        t.profile.trim() &&
        validDay(t.planned) &&
        short(t.notes) &&
        Array.isArray(t.stations) &&
        t.stations.length === 2 &&
        t.stations[0] !== t.stations[1] &&
        t.stations.every((i) => inRange(i, 0, 5)),
      'Choose two different stations and describe the part and profile.',
    )
    if (t.tested !== undefined || t.outcomes !== undefined)
      check(
        t.tested &&
          validDay(t.tested) &&
          t.tested > t.planned &&
          t.outcomes?.length === 2 &&
          t.outcomes.every((f) => fits.includes(f) && f !== 'untested') &&
          (!t.outcomes.includes('invalid') || t.notes.trim()),
        'Record both outcomes on a later day. Explain invalid results.',
      )
  }
}
let connection: Promise<IDBDatabase> | undefined
function connect() {
  if (connection) return connection
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('print-fit-cards', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('records')
      req.result.createObjectStore('photos')
    }
    req.onsuccess = () => {
      const db = req.result
      db.onclose = () => {
        connection = undefined
      }
      db.onversionchange = () => {
        db.close()
        connection = undefined
      }
      resolve(db)
    }
    req.onerror = () => reject(req.error)
  }).catch((error) => {
    connection = undefined
    throw error
  })
  return connection
}
function read<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export async function library(): Promise<Library> {
  return (
    (await read((await connect()).transaction('records').objectStore('records').get('data'))) ?? empty()
  )
}
export async function picture(id: string): Promise<Blob> {
  return read((await connect()).transaction('photos').objectStore('photos').get(id))
}
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const x = a as Record<string, unknown>,
    y = b as Record<string, unknown>
  return (
    Object.keys(x).length === Object.keys(y).length &&
    Object.keys(x).every((k) => Object.hasOwn(y, k) && equal(x[k], y[k]))
  )
}
// Read the latest revision inside the write transaction. Completion is the only success signal.
async function write(change: (lib: Library) => void, photos: Pictures = new Map(), restoring = false) {
  const db = await connect()
  return new Promise<Library>((resolve, reject) => {
    const tx = db.transaction(['records', 'photos'], 'readwrite')
    const store = tx.objectStore('records'),
      images = tx.objectStore('photos')
    let lib: Library, failure: unknown
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Storage transaction aborted.'))
    tx.oncomplete = () => resolve(lib)
    const req = store.get('data')
    req.onsuccess = () => {
      try {
        lib = req.result ?? empty()
        const old = photoIds(lib)
        change(lib)
        validateRecords(lib)
        const wanted = photoIds(lib)
        for (const id of wanted) {
          if (!old.has(id)) {
            const blob = photos.get(id)
            check(
              blob && blob.type === 'image/jpeg' && blob.size <= limit,
              'Missing or oversized photo.',
            )
            images.add(blob, id)
          } else if (!restoring && photos.has(id)) throw new Error('Duplicate photo ID.')
        }
        for (const id of old) if (!wanted.has(id)) images.delete(id)
        store.put(lib, 'data')
      } catch (e) {
        failure = e
        tx.abort()
      }
    }
  })
}
function insertRecipe(lib: Library, r: Recipe) {
  const old = lib.recipes.find((x) => x.id === r.id)
  if (old) check(equal(old, r), 'This recipe is locked. Fork to edit it.')
  else lib.recipes.push(r)
}
export const lock = (r: Recipe) => write((lib) => insertRecipe(lib, r))
export function saveJob(r: Recipe, job: Job, base: number, photos: Pictures, revise = false) {
  return write((lib) => {
    insertRecipe(lib, r)
    const i = lib.jobs.findIndex((x) => x.id === job.id)
    const old = lib.jobs[i]
    check(
      (old?.revision ?? 0) === base && (!old || old.recipeId === r.id) && job.recipeId === r.id,
      'A newer revision exists in another tab. Your changes are still here. Reopen the job to use the saved revision.',
    )
    if (old?.state === 'complete') {
      check(revise, 'Choose Revise before changing a completed job.')
      lib.history.push(old)
    }
    // Canonicalize absent optional measurements exactly as the JSON archive does.
    const next: Job = JSON.parse(JSON.stringify({ ...job, revision: base + 1 }))
    if (i >= 0) lib.jobs[i] = next
    else lib.jobs.push(next)
  }, photos)
}
export function saveTransfer(t: Transfer) {
  return write((lib) => {
    const i = lib.transfers.findIndex((x) => x.id === t.id)
    if (i < 0) {
      check(!t.outcomes, 'Plan this transfer first.')
      lib.transfers.push(t)
    } else {
      const old = lib.transfers[i]
      check(
        !old.outcomes &&
          t.outcomes &&
          equal({ ...old, notes: t.notes, tested: t.tested, outcomes: t.outcomes }, t),
        'Transfer plan has changed.',
      )
      lib.transfers[i] = t
    }
  })
}
export async function thumbnail(file: File) {
  check(file.size <= 25 * 1024 * 1024, 'Select an image under 25 MB.')
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const c = document.createElement('canvas')
    const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height))
    c.width = Math.max(1, Math.round(bmp.width * k))
    c.height = Math.max(1, Math.round(bmp.height * k))
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    for (const q of [0.84, 0.65, 0.45, 0.3]) {
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q))
      if (blob && blob.size <= limit) return { id: uid(), blob }
    }
    throw new Error('Could not fit photo in 350 KiB.')
  } finally {
    bmp.close()
  }
}
const archiveLimit = 128 * 1024 * 1024
export async function backup() {
  // Keep the library and attachment reads in one transaction, including when another tab writes.
  const tx = (await connect()).transaction(['records', 'photos'])
  const lib: Library = (await read(tx.objectStore('records').get('data'))) ?? empty()
  const images = await Promise.all(
    Array.from(photoIds(lib), async (id) => ({
      id,
      blob: (await read(tx.objectStore('photos').get(id))) as Blob,
    })),
  )
  const files: Record<string, Uint8Array> = { 'records.json': strToU8(JSON.stringify(lib)) }
  let size = files['records.json'].length
  check(size <= archiveLimit, 'Archive exceeds 128 MiB.')
  for (const { id, blob } of images) {
    size += blob.size
    check(size <= archiveLimit, 'Archive exceeds 128 MiB.')
    files['photos/' + id + '.jpg'] = new Uint8Array(await blob.arrayBuffer())
  }
  return zipSync(files, { level: 0 })
}
export async function stage(source: Uint8Array | Blob) {
  const length = source instanceof Uint8Array ? source.byteLength : source.size
  check(length <= archiveLimit + 1024 * 1024, 'Backup exceeds size limit.')
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(await source.arrayBuffer())
  const paths = new Map<string, number>()
  let size = 0
  const files = unzipSync(bytes, {
    filter: (f) => {
      check(
        !paths.has(f.name) && (f.name === 'records.json' || /^photos\/[a-f0-9-]{36}\.jpg$/.test(f.name)),
        'Unsafe or duplicate archive path.',
      )
      check(f.compression !== 0 || f.originalSize === f.size, 'Invalid archive entry size.')
      paths.set(f.name, f.originalSize)
      size += f.originalSize
      check(
        size <= archiveLimit && (f.name === 'records.json' || f.originalSize <= limit),
        'Archive is too large.',
      )
      return true
    },
  })
  for (const [name, expected] of paths)
    check(files[name]?.length === expected, 'Incomplete backup entry.')
  check(files['records.json'], 'Missing records.json.')
  let lib: Library
  try {
    lib = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(files['records.json']))
  } catch {
    throw new Error('Backup records must contain valid UTF-8 JSON.')
  }
  validateRecords(lib)
  const photos: Pictures = new Map()
  const existing = photoIds(await library())
  for (const id of photoIds(lib)) {
    const data = files['photos/' + id + '.jpg']
    check(data && data[0] === 255 && data[1] === 216 && data.length <= limit, 'Missing or invalid JPEG.')
    const blob = new Blob([data.slice().buffer], { type: 'image/jpeg' })
    const bmp = await createImageBitmap(blob)
    const bounded = bmp.width <= 1000 && bmp.height <= 1000
    bmp.close()
    check(bounded, 'Oversized photo.')
    if (existing.has(id)) {
      const old = new Uint8Array(await (await picture(id)).arrayBuffer())
      check(old.length === data.length && old.every((v, i) => v === data[i]), 'Conflicting photo ID.')
    }
    photos.set(id, blob)
  }
  check(paths.size === 1 + photos.size, 'Unreferenced photo in archive.')
  return { lib, photos, existing }
}
export async function restore(staged: Awaited<ReturnType<typeof stage>>) {
  return write(
    (lib) => {
      const current = photoIds(lib)
      for (const id of staged.photos.keys())
        check(current.has(id) === staged.existing.has(id), 'Photos changed. Retry restore.')
      function merge<T extends { id: string }>(
        dest: T[],
        src: T[],
        key: (x: T) => string = (x) => x.id,
      ) {
        for (const x of src) {
          const old = dest.find((y) => key(y) === key(x))
          if (old) check(equal(x, old), 'Conflicting ID ' + x.id + '. Nothing imported.')
          else dest.push(x)
        }
      }
      merge(lib.recipes, staged.lib.recipes)
      merge(lib.jobs, staged.lib.jobs)
      merge(lib.history, staged.lib.history, signature)
      merge(lib.transfers, staged.lib.transfers)
    },
    staged.photos,
    true,
  )
}
