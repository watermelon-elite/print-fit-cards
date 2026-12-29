import { useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  ChevronDown,
  Download,
  Plus,
  Ruler,
  Search,
  Table2,
} from 'lucide-react'
import { derive, fits, mm, names, today, uid, message, type Fit, type Job, type Recipe } from './recipe'
import { saveTransfer, type Library, type Transfer } from './records'
import { pattern, summary } from './results'
import { Alert } from './Setup'
import { Modal } from './Dialogs'
import { measuredClearance, resultsCsv } from './comparison'
import { download } from './kit'
import './notebook.css'

export function Result({ fit }: { fit: Fit }) {
  return (
    <span className={'result ' + fit}>
      <i />
      {names[fit]}
    </span>
  )
}
function Axes({ x, y }: { x?: number; y?: number }) {
  return (
    <div className="axis-pair">
      <span>X</span>
      {x === undefined ? '—' : mm(x)}
      <span>Y</span>
      {y === undefined ? '—' : mm(y)}
    </div>
  )
}

function Matrix({
  r,
  jobs,
  open,
  historical = false,
}: {
  r: Recipe
  jobs: Job[]
  open: (j: Job) => void
  historical?: boolean
}) {
  const [measured, setMeasured] = useState(false)
  const ss = derive(r),
    stats = summary(historical ? [] : jobs)
  const first = ss[stats.first]
  return (
    <>
      {!historical && (
        <div className={'comparison-summary' + (first ? ' confirmed' : '')}>
          <div>
            <strong>
              {first
                ? 'First repeatable slide at ' + first.letter + ' · ' + mm(first.clearance) + ' mm'
                : 'No repeatable slide yet'}
            </strong>
            <p>
              At least two completed prints must slide at the same station, with no valid conflicting
              result.
            </p>
          </div>
          <b>
            {stats.total} of {jobs.length} complete
          </b>
        </div>
      )}
      <div className="comparison-tools">
        <div className="segment" role="group" aria-label="Compare prints">
          <button aria-pressed={!measured} onClick={() => setMeasured(false)}>
            <Table2 /> Outcomes
          </button>
          <button aria-pressed={measured} onClick={() => setMeasured(true)}>
            <Ruler /> Measured clearance
          </button>
        </div>
        {!historical && (
          <button
            className="small"
            title="Download all current jobs for this recipe, including unfinished prints"
            onClick={() =>
              download('print-fit-' + r.id.slice(0, 8) + '-results.csv', resultsCsv(r, jobs))
            }
          >
            <Download />
            Export CSV
          </button>
        )}
      </div>
      <div className="scroll comparison-grid">
        <table
          className="matrix"
          aria-label={measured ? 'Measured clearances in millimeters' : 'Fit outcomes by print job'}
        >
          <thead>
            <tr>
              <th scope="col">Print job</th>
              {ss.map((s) => (
                <th key={s.i} scope="col">
                  {s.letter} · {mm(s.clearance)}
                </th>
              ))}
              <th scope="col">{measured ? 'Pin Ø' : 'First slide'}</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => {
              const { slide, flags } = pattern(j)
              return (
                <tr key={j.id}>
                  <th scope="row">
                    <button
                      className="ghost"
                      title={'Open print ' + j.id.slice(0, 6) + ' · Revision ' + j.revision}
                      onClick={() => open(j)}
                    >
                      {j.printedAt}
                      <ArrowUpRight />
                    </button>
                    <small>
                      {j.state} · {j.id.slice(0, 6)} · r{j.revision}
                    </small>
                  </th>
                  {j.observations.map((o) => (
                    <td key={o.station}>
                      {measured && <Axes {...measuredClearance(j, o)} />}
                      <Result fit={o.fit} />
                    </td>
                  ))}
                  {measured ? (
                    <td>
                      <Axes x={j.pinXUm} y={j.pinYUm} />
                      <small>Resolution {j.resolutionUm === undefined ? '—' : mm(j.resolutionUm)}</small>
                    </td>
                  ) : (
                    <td>
                      {slide < 0 ? 'None' : ss[slide].letter + ' · ' + mm(ss[slide].clearance) + ' mm'}
                      {flags.map((flag) => (
                        <small key={flag}>{flag}</small>
                      ))}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
          {!historical && !measured && (
            <tfoot>
              <tr>
                <th scope="row">Slides / valid</th>
                {stats.rows.map((row) => (
                  <td key={row.letter}>
                    {row.counts.slides} / {row.valid}
                    <div className="outcome-bar" aria-hidden="true">
                      {row.valid > 0 && (
                        <i style={{ width: (100 * row.counts.slides) / row.valid + '%' }} />
                      )}
                    </div>
                    {row.repeatable && <strong className="good"> Repeatable</strong>}
                    {row.conflict && <strong className="bad"> Conflict</strong>}
                  </td>
                ))}
                <td rowSpan={3}>Completed prints only</td>
              </tr>
              <tr>
                <th scope="row">Binds / loose</th>
                {stats.rows.map((row) => (
                  <td key={row.letter}>
                    {row.counts.binds} / {row.counts.loose}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Untested / invalid</th>
                {stats.rows.map((row) => (
                  <td key={row.letter}>
                    {row.counts.untested} / {row.counts.invalid}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="comparison-key">
        Station headings show designed clearances in mm.{' '}
        {measured
          ? 'X and Y show measured hole diameter minus pin diameter on each axis. A dash means a reading is missing.'
          : 'Open a print date to see its measurements and notes.'}
      </p>
    </>
  )
}
function TransferForm({
  r,
  original,
  close,
  done,
}: {
  r: Recipe
  original?: Transfer
  close: () => void
  done: (l: Library) => void
}) {
  const [t, set] = useState<Transfer>(() =>
    original
      ? { ...original, tested: today(), outcomes: ['untested', 'untested'] }
      : {
          id: uid(),
          recipeId: r.id,
          part: '',
          planned: today(),
          profile: r.profile,
          notes: '',
          stations: [2, 3],
        },
  )
  const [issue, setIssue] = useState('')
  return (
    <Modal title={original ? 'Record transfer' : 'Plan a transfer'} close={close}>
      <p>
        Choose two clearances before making a different part. Print it on a later day and record both
        results. Conclusions apply only to that part and profile.
      </p>
      <label className="field">
        Part geometry
        <input
          value={t.part}
          readOnly={!!original}
          onChange={(e) => set({ ...t, part: e.target.value })}
        />
      </label>
      <label className="field">
        Print profile
        <input
          value={t.profile}
          readOnly={!!original}
          onChange={(e) => set({ ...t, profile: e.target.value })}
        />
      </label>
      <div className="pair">
        {['Selected', 'Comparison'].map((name, k) => (
          <div key={k}>
            <label className="field">
              {name}
              <select
                disabled={!!original}
                value={t.stations[k]}
                onChange={(e) => {
                  const stations: [number, number] = [...t.stations]
                  stations[k] = Number(e.target.value)
                  set({ ...t, stations })
                }}
              >
                {derive(r).map((s) => (
                  <option key={s.i} value={s.i}>
                    {s.letter} · {mm(s.clearance)} mm
                  </option>
                ))}
              </select>
            </label>
            {t.outcomes && (
              <label className="field">
                Actual outcome
                <select
                  value={t.outcomes[k]}
                  onChange={(e) => {
                    const outcomes: [Fit, Fit] = [...t.outcomes!]
                    outcomes[k] = e.target.value as Fit
                    set({ ...t, outcomes })
                  }}
                >
                  {fits.map((f) => (
                    <option key={f} value={f}>
                      {names[f]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ))}
      </div>
      {original && (
        <label className="field">
          Test date
          <input
            type="date"
            max={today()}
            value={t.tested}
            onChange={(e) => set({ ...t, tested: e.target.value })}
          />
        </label>
      )}
      <label className="field">
        Notes
        <textarea value={t.notes} onChange={(e) => set({ ...t, notes: e.target.value })} />
      </label>
      {issue && <Alert>{issue}</Alert>}
      <button
        className="dark wide"
        onClick={async () => {
          try {
            if (t.tested && t.tested > today()) throw new Error('Test date must be today or earlier.')
            done(await saveTransfer(t))
          } catch (e) {
            setIssue(message(e))
          }
        }}
      >
        {original ? 'Save outcomes' : 'Save plan'}
      </button>
    </Modal>
  )
}
export function Notebook({
  lib,
  open,
  changed,
}: {
  lib: Library
  open: (r: Recipe, j?: Job) => void
  changed: (l: Library) => void
}) {
  const [transfer, plan] = useState<{ r: Recipe; t?: Transfer }>()
  const [query, setQuery] = useState('')
  const terms = query.toLowerCase().trim().split(/\s+/)
  const recipes = lib.recipes
    .filter((r) => {
      const text = [r.printer, r.filament, r.profile, r.slicer, r.spool, r.id].join(' ').toLowerCase()
      return terms.every((term) => text.includes(term))
    })
    .reverse()
  return (
    <div className="notebook">
      {lib.recipes.length > 1 && (
        <div className="notebook-search">
          <Search />
          <input
            aria-label="Search recipes"
            type="search"
            placeholder="Search by printer, material, profile, slicer, spool or ID"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span role="status">
            {recipes.length} of {lib.recipes.length}
          </span>
        </div>
      )}
      {!recipes.length && lib.recipes.length > 0 && (
        <div className="panel empty">
          <h2>No matching recipes</h2>
          <button onClick={() => setQuery('')}>Clear search</button>
        </div>
      )}
      {!lib.recipes.length && (
        <div className="panel empty">
          <BookOpen />
          <h2>No saved recipes yet</h2>
          <p>Download a kit or start a print job to save your first recipe.</p>
        </div>
      )}
      {recipes.map((r) => {
        const jobs = lib.jobs.filter((j) => j.recipeId === r.id)
        return (
          <section key={r.id} className="panel">
            <div className="sectiontitle">
              <div className="recipe-heading">
                <h2>
                  {r.printer || 'Unnamed printer'} · {r.filament || 'Unspecified material'}
                </h2>
                <p>
                  {r.profile || 'No profile'} · Ø {mm(r.pinUm)} mm · {r.id.slice(0, 8)}
                  {r.parent ? ' · Fork of ' + r.parent.slice(0, 8) : ''}
                </p>
              </div>
              <button onClick={() => open(r)}>
                Open recipe
                <ChevronRight />
              </button>
            </div>
            {jobs.length > 0 ? (
              <Matrix r={r} jobs={jobs} open={(j) => open(r, j)} />
            ) : (
              <p>Worksheet only. Open the recipe to start recording.</p>
            )}
            {lib.history
              .filter((j) => j.recipeId === r.id)
              .map((j) => (
                <details key={j.id + j.revision}>
                  <summary>
                    Previous result · {j.id.slice(0, 6)} · r{j.revision}
                    <ChevronDown />
                  </summary>
                  <Matrix r={r} jobs={[j]} open={(j) => open(r, j)} historical />
                </details>
              ))}
            <div className="sectiontitle">
              <h3>Transfer tests</h3>
              <button className="small" onClick={() => plan({ r })}>
                <Plus />
                Plan transfer
              </button>
            </div>
            {lib.transfers
              .filter((t) => t.recipeId === r.id)
              .map((t) => (
                <div key={t.id} className="info">
                  <strong>
                    {t.part} · {t.profile}
                  </strong>{' '}
                  Planned {t.planned}
                  {t.tested ? ' · Tested ' + t.tested : ''}
                  <br />
                  {t.stations
                    .map(
                      (i, k) =>
                        (k ? 'Comparison ' : 'Selected ') +
                        mm(derive(r)[i].clearance) +
                        ' mm' +
                        (t.outcomes ? ' — ' + names[t.outcomes[k]] : ''),
                    )
                    .join(' · ')}
                  <p>{t.notes}</p>
                  {!t.outcomes && <button onClick={() => plan({ r, t })}>Record transfer</button>}
                </div>
              ))}
          </section>
        )
      })}
      {transfer && (
        <TransferForm
          r={transfer.r}
          original={transfer.t}
          close={() => plan(undefined)}
          done={(l) => {
            changed(l)
            plan(undefined)
          }}
        />
      )}
    </div>
  )
}
