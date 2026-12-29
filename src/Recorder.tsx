import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronsLeftRight,
  ChevronDown,
  CircleAlert,
  CircleSlash,
  MoveVertical,
  Trash2,
} from 'lucide-react'
import {
  derive,
  mm,
  parseMm,
  message,
  names,
  type Job,
  type Recipe,
  type Observation,
  type Fit,
} from './recipe'
import { thumbnail, picture, type Pictures } from './records'
import { Alert } from './Setup'
import { measuredClearance } from './comparison'

type Values = Record<string, string>
export function measurements(j: Job, values: Values) {
  function read(key: string) {
    const v = values[key]
    if (!v?.trim()) return undefined
    const n = parseMm(v)
    if (n <= 0 || n > 100000) throw new Error('Enter measurements above 0 and up to 100 mm.')
    return n
  }
  return {
    ...j,
    pinXUm: read('pinX'),
    pinYUm: read('pinY'),
    resolutionUm: read('resolution'),
    observations: j.observations.map((o, i) => ({
      ...o,
      holeXUm: read('x' + i),
      holeYUm: read('y' + i),
    })),
  }
}
export function measureText(j?: Job) {
  const v: Values = {}
  function set(k: string, n?: number) {
    if (n) v[k] = mm(n)
  }
  if (j) {
    set('pinX', j.pinXUm)
    set('pinY', j.pinYUm)
    set('resolution', j.resolutionUm)
    j.observations.forEach((o, i) => {
      set('x' + i, o.holeXUm)
      set('y' + i, o.holeYUm)
    })
  }
  return v
}
function MeasuredGap({ job, index, values }: { job: Job; index: number; values: Values }) {
  let measured
  try {
    const draft = measurements(job, values)
    measured = measuredClearance(draft, draft.observations[index])
  } catch {
    // Allow partial input while typing. Autosave reports validation errors.
    return null
  }
  if (measured.x === undefined && measured.y === undefined) return null
  const format = (n?: number) => (n === undefined ? '—' : mm(n) + ' mm')
  return (
    <div className="measured-gap" role="status">
      Measured clearance
      <div>
        <span>X {format(measured.x)}</span>
        <span>Y {format(measured.y)}</span>
      </div>
    </div>
  )
}

function Photo({ id, photos }: { id: string; photos: Pictures }) {
  const [url, setURL] = useState('')
  useEffect(() => {
    let active = true,
      src = ''
    Promise.resolve(photos.get(id) ?? picture(id)).then((blob) => {
      if (active && blob) {
        src = URL.createObjectURL(blob)
        setURL(src)
      }
    })
    return () => {
      active = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [id, photos])
  return url ? <img className="photo" src={url} alt="Station attachment" /> : null
}
const options = [
  ['binds', 'Bind', CircleSlash, 'Does not pass freely'],
  ['slides', 'Slide', MoveVertical, 'Light guidance, little play'],
  ['loose', 'Loose', ChevronsLeftRight, 'Noticeable side play'],
  ['invalid', 'Invalid', CircleAlert, 'Obstruction, damage or protocol error'],
] as const
export function Recorder({
  r,
  j,
  i,
  select,
  update,
  photos,
  values,
  measure,
  finish,
  locked,
  status,
  issue,
  retry,
  discard,
  working,
}: {
  r: Recipe
  j: Job
  i: number
  select: (i: number) => void
  update: (j: Job) => void
  photos: Pictures
  values: Values
  measure: (v: Values) => void
  finish: () => void
  locked: boolean
  status: string
  issue: string
  retry: () => void
  discard: () => void
  working: boolean
}) {
  const s = derive(r)[i],
    o = j.observations[i],
    count = j.observations.filter((v) => v.fit !== 'untested').length
  const [attaching, setAttaching] = useState(false),
    [fileError, setFileError] = useState('')
  const edit = (patch: Partial<Observation>) =>
    update({ ...j, observations: j.observations.map((v, k) => (k === i ? { ...v, ...patch } : v)) })
  const changeFit = (fit: Fit) => edit({ fit })
  const field = (key: string, name: string) => (
    <label className="field">
      {name}
      <div className="unit">
        <input
          inputMode="decimal"
          value={values[key] ?? ''}
          placeholder="—"
          readOnly={locked}
          onChange={(e) => measure({ ...values, [key]: e.target.value })}
        />
        <span>mm</span>
      </div>
    </label>
  )
  // Resizing is asynchronous. Attach to the original station on the latest
  // draft, so a concurrent note or a station change cannot be lost.
  const latest = useRef({ j, photos, update })
  latest.current = { j, photos, update }
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  async function attach(file: File) {
    setAttaching(true)
    setFileError('')
    try {
      const { id, blob } = await thumbnail(file)
      const current = latest.current
      if (!mounted.current || current.j.id !== j.id || current.j.state === 'complete') return
      current.photos.set(id, blob)
      current.update({
        ...current.j,
        observations: current.j.observations.map((v, k) => (k === i ? { ...v, photoIds: [id] } : v)),
      })
    } catch (e) {
      setFileError(message(e))
    } finally {
      setAttaching(false)
    }
  }
  return (
    <aside className="panel recording">
      <section>
        <div className="sectiontitle">
          <h2>Station {s.letter}</h2>
          <span className="muted">{count} of 6 tested</span>
        </div>
        <div className="readout">
          <b>Ø {mm(s.hole)} mm</b>
          <span>+{mm(s.clearance)} mm clearance</span>
        </div>
        <div className="track">
          {[5, 4, 3, 2, 1, 0].map((k) => (
            <button
              key={k}
              aria-current={k === i}
              className={j.observations[k].fit}
              onClick={() => select(k)}
            >
              {'ABCDEF'[k]}
              {j.observations[k].fit !== 'untested' && <Check />}
            </button>
          ))}
        </div>
        {locked ? (
          <h3>{names[o.fit]}</h3>
        ) : (
          <>
            <div className="options">
              {options.map(([fit, name, Icon, help]) => (
                <button
                  key={fit}
                  className={fit}
                  onClick={() => changeFit(fit)}
                  aria-pressed={o.fit === fit}
                  disabled={attaching}
                  title={help}
                >
                  <Icon />
                  {name}
                </button>
              ))}
            </div>
            <div className="sectiontitle">
              <span className="muted">
                {options.find((v) => v[0] === o.fit)?.[3] ?? 'Test gently from F to A.'}
              </span>
              {o.fit !== 'untested' && (
                <button className="ghost" onClick={() => changeFit('untested')}>
                  Clear
                </button>
              )}
            </div>
          </>
        )}
        <div className="pair nav">
          <button disabled={i === 5} onClick={() => select(i + 1)}>
            <ArrowLeft />
            Back
          </button>
          <button className="dark" disabled={i === 0} onClick={() => select(i - 1)}>
            Next
            <ArrowRight />
          </button>
        </div>
        <label className="field">
          {o.fit === 'invalid' ? 'Reason for invalid result (required)' : 'Station note'}
          <textarea
            aria-label={o.fit === 'invalid' ? 'Reason for invalid result (required)' : 'Station note'}
            maxLength={4000}
            value={o.note}
            placeholder="Record what you observed…"
            readOnly={locked}
            onChange={(e) => edit({ note: e.target.value })}
          />
        </label>
        {o.photoIds[0] && <Photo key={o.photoIds[0]} id={o.photoIds[0]} photos={photos} />}
        {!locked &&
          (o.photoIds.length ? (
            <button className="ghost" onClick={() => edit({ photoIds: [] })}>
              <Trash2 />
              Remove photo
            </button>
          ) : (
            <label className="file">
              <Camera />
              {attaching ? 'Preparing…' : 'Add photo'}
              <input
                aria-label="Add photo"
                type="file"
                disabled={attaching}
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void attach(f)
                  e.target.value = ''
                }}
              />
            </label>
          ))}
        {fileError && <Alert>{fileError}</Alert>}
        <details open={locked || undefined}>
          <summary>
            Measurements & job notes
            <ChevronDown />
          </summary>
          <div className="pair">
            {field('x' + i, 'Hole X')}
            {field('y' + i, 'Hole Y')}
          </div>
          <div className="pair">
            {field('pinX', 'Pin X')}
            {field('pinY', 'Pin Y')}
          </div>
          <MeasuredGap job={j} index={i} values={values} />
          {field('resolution', 'Tool resolution')}
          <label className="field">
            Print date
            <input
              type="date"
              value={j.printedAt}
              readOnly={locked}
              onChange={(e) => update({ ...j, printedAt: e.target.value })}
            />
          </label>
          <label className="field">
            Job notes
            <textarea
              readOnly={locked}
              maxLength={4000}
              value={j.notes}
              placeholder="Brim, supports, cleanup…"
              onChange={(e) => update({ ...j, notes: e.target.value })}
            />
          </label>
        </details>
        <div className="save" role="status">
          {status}
        </div>
        {issue && (
          <Alert>
            {issue}
            <div className="actions">
              <button onClick={retry}>Retry</button>
              {photos.size > 0 && (
                <button
                  onClick={() => {
                    update({
                      ...j,
                      observations: j.observations.map((a) => ({
                        ...a,
                        photoIds: a.photoIds.filter((id) => !photos.has(id)),
                      })),
                    })
                    photos.clear()
                  }}
                >
                  Retry without photo
                </button>
              )}
              <button onClick={discard}>Discard edits</button>
            </div>
          </Alert>
        )}
        {!locked && (
          <button className="primary wide" disabled={working || attaching || !!issue} onClick={finish}>
            <Check />
            {count === 6 ? 'Finish job' : 'Finish with untested stations'}
          </button>
        )}
      </section>
    </aside>
  )
}
