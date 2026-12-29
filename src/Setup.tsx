import { useState, type ReactNode } from 'react'
import {
  ChevronDown,
  Info,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  GitFork,
} from 'lucide-react'
import { mm, parseMm, validate, message, type Recipe } from './recipe'

type Dim = 'pinUm' | 'startUm' | 'stepUm' | 'nozzleUm' | 'layerUm' | 'xyCompUm' | 'elephantFootUm'
const dims: Dim[] = ['pinUm', 'startUm', 'stepUm', 'nozzleUm', 'layerUm', 'xyCompUm', 'elephantFootUm']
const presets = [
  ['Fine', 50],
  ['Standard', 100],
  ['Wide', 200],
] as const
const asText = (r: Recipe) => Object.fromEntries(dims.map((k) => [k, r[k] === null ? '' : mm(r[k])]))
export function Setup({
  r,
  onChange,
  locked,
  fork,
  error,
  readOnly,
}: {
  r: Recipe
  onChange: (r: Recipe, error: string) => void
  locked: boolean
  fork: () => void
  error: string
  readOnly: boolean
}) {
  const [raw, setRaw] = useState(() => asText(r))
  function update(values: Record<string, string>, other: Partial<Recipe> = {}) {
    setRaw(values)
    const next = { ...r, ...other }
    try {
      for (const k of dims) {
        const v = values[k].trim()
        if ((k === 'xyCompUm' || k === 'elephantFootUm') && !v) next[k] = null
        else next[k] = parseMm(v)
      }
      validate(next)
      onChange(next, '')
    } catch (e) {
      onChange({ ...r, ...other }, message(e))
    }
  }
  const field = (key: Dim, name: string, step?: number, info?: string) => {
    const [min, max] =
      key === 'pinUm'
        ? [5000, 8000]
        : key === 'startUm'
          ? [0, Math.min(300, 1000 - 5 * r.stepUm)]
          : [50, Math.min(200, Math.floor((1000 - r.startUm) / 5))]
    function adjust(delta: number) {
      let n = r[key] ?? 0
      try {
        n = parseMm(raw[key])
      } catch {
        /* use previous valid setting */
      }
      update({ ...raw, [key]: mm(Math.max(min, Math.min(max, n + delta))) })
    }
    return (
      <div className="field">
        <div className="fieldname">
          <label htmlFor={key}>{name}</label>
          {info && (
            <span title={info} tabIndex={0} className="hint">
              <Info />
              <span>{info}</span>
            </span>
          )}
        </div>
        <div className={'control' + (step ? ' stepped' : '')}>
          {step && !locked && (
            <button
              disabled={!error && r[key] === min}
              title={'Decrease ' + name}
              onClick={() => adjust(-step)}
            >
              <Minus />
            </button>
          )}
          <div className="unit">
            <input
              id={key}
              inputMode="decimal"
              readOnly={locked}
              placeholder="Unknown"
              onKeyDown={(e) => {
                if (!step || locked || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
                e.preventDefault()
                adjust(e.key === 'ArrowUp' ? step : -step)
              }}
              value={raw[key]}
              onChange={(e) => update({ ...raw, [key]: e.target.value })}
              onBlur={() => {
                if (!error) setRaw(asText(r))
              }}
            />
            <span>mm</span>
          </div>
          {step && !locked && (
            <button
              disabled={!error && r[key] === max}
              title={'Increase ' + name}
              onClick={() => adjust(step)}
            >
              <Plus />
            </button>
          )}
        </div>
      </div>
    )
  }
  function label(
    k: 'printer' | 'filament' | 'spool' | 'profile' | 'slicer',
    name: string,
    placeholder: string,
    list?: string,
  ) {
    return (
      <label className="field">
        {name}
        <input
          value={r[k]}
          maxLength={100}
          list={list}
          readOnly={locked}
          placeholder={locked ? 'Unspecified' : placeholder}
          onChange={(e) => update(raw, { [k]: e.target.value })}
        />
      </label>
    )
  }
  return (
    <aside className="setup panel">
      <section>
        <div className="sectiontitle">
          <h2>
            <SlidersHorizontal />
            Test geometry
          </h2>
          {!locked ? (
            <button
              className="ghost icon"
              title="Reset geometry"
              onClick={() => update({ ...raw, pinUm: '6.00', startUm: '0.00', stepUm: '0.10' })}
            >
              <RotateCcw />
            </button>
          ) : (
            !readOnly && (
              <button className="small" onClick={fork}>
                <GitFork />
                Fork to edit
              </button>
            )
          )}
        </div>
        {!locked && (
          <div className="presets" role="group" aria-label="Clearance range">
            {presets.map(([name, step]) => (
              <button
                key={name}
                aria-pressed={!error && r.startUm === 0 && r.stepUm === step}
                title={`0.00 to ${mm(5 * step)} mm in ${mm(step)} mm steps`}
                onClick={() => update({ ...raw, startUm: '0.00', stepUm: mm(step) })}
              >
                {name}
                <span>0–{mm(5 * step)}</span>
              </button>
            ))}
          </div>
        )}
        {field('pinUm', 'Pin diameter', 100, 'Straight vertical shaft, 5–8 mm in diameter.')}
        {field('startUm', 'Starting clearance', 50, 'Added to the pin diameter at A. Range 0–0.30 mm.')}
        {field(
          'stepUm',
          'Clearance step',
          25,
          'Added at each station. Range 0.05–0.20 mm. Maximum clearance at F is 1.00 mm.',
        )}
        {error && (
          <p role="alert" className="error">
            {error} Showing last valid geometry.
          </p>
        )}
      </section>
      <section>
        <h2>
          <Printer />
          Print setup
        </h2>
        {label('printer', 'Printer', 'e.g. Prusa MK4')}
        <div className="pair">
          {label('filament', 'Filament', 'e.g. PLA', 'materials')}
          {label('spool', 'Spool ID', 'Optional')}
        </div>
        <datalist id="materials">
          {['PLA', 'PETG', 'ABS', 'ASA', 'TPU', 'Nylon'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </datalist>
        <div className="pair">
          {field('nozzleUm', 'Nozzle')}
          {field('layerUm', 'Layer height')}
        </div>
        {label('slicer', 'Slicer & version', 'e.g. PrusaSlicer 2.9')}
        {label('profile', 'Profile', 'e.g. 0.20 Quality')}
        <details open={locked || undefined}>
          <summary>
            Compensation & notes
            <ChevronDown />
          </summary>
          <div className="pair">
            {field('xyCompUm', 'XY compensation')}
            {field('elephantFootUm', 'Elephant foot')}
          </div>
          <label className="field">
            Setup notes
            <textarea
              readOnly={locked}
              value={r.notes}
              maxLength={4000}
              placeholder="Temperatures, walls, flow, cleanup…"
              onChange={(e) => update(raw, { notes: e.target.value })}
            />
          </label>
        </details>
      </section>
    </aside>
  )
}
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div className="error" role="alert">
      {children}
    </div>
  )
}
