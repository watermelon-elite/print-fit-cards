import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Archive,
  ArrowLeft,
  BookOpen,
  BookOpenText,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardPenLine,
  Copy,
  Database,
  Download,
  FileText,
  FlaskConical,
  GitFork,
  Grid2X2,
  LayoutDashboard,
  Layers3,
  LockKeyhole,
  Plus,
  RotateCcw,
  Table2,
  X,
} from 'lucide-react'
import {
  blank,
  check,
  derive,
  example,
  message,
  mm,
  names,
  newJob,
  today,
  uid,
  validDay,
  validate,
  type Recipe,
  type Job,
} from './recipe'
import { empty, library, lock, saveJob, type Library, type Pictures } from './records'
import { decode, type Card } from './card'
import { download, kit, solid } from './kit'
import { threeMF } from './threeMF'
import type { Paper } from './paper'
import { Preview } from './Preview'
import { Setup, Alert } from './Setup'
import { Recorder, measurements, measureText } from './Recorder'
import { Notebook, Result } from './Notebook'
import { finerSweep, pattern } from './results'
import { Guide, Storage, Export, type Output } from './Dialogs'
import '@fontsource-variable/dm-sans'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'

type Mode = 'work' | 'example' | 'scan' | 'history'
interface View {
  r: Recipe
  j?: Job
  mode: Mode
  sim?: boolean
}
function scan(): View {
  check(location.hash.startsWith('#fit1='), 'Unsupported link.')
  const data = decode(location.hash.slice(6))
  return { mode: 'scan', r: data.recipe, j: data.job, sim: data.simulated }
}
const start = (): View => ({ r: blank(), mode: 'work' })
function App() {
  const [view, setView] = useState<View>(start),
    [lib, setLib] = useState<Library>(empty)
  const { r, j, mode } = view,
    readonly = mode !== 'work',
    sim = mode === 'example' || !!view.sim
  const [book, setBook] = useState(false),
    [ready, setReady] = useState(false),
    [badScan, setBadScan] = useState(false)
  const [selected, select] = useState(2),
    [error, setError] = useState(''),
    [issue, setIssue] = useState('')
  const [menu, setMenu] = useState(false),
    [modal, show] = useState<'guide' | 'backup' | Output>()
  const [values, setValues] = useState(() => measureText()),
    [dirty, mark] = useState(false),
    [pending, busy] = useState(false),
    [finishing, setFinishing] = useState(false)
  const [fail, setFail] = useState(''),
    [notice, notify] = useState(''),
    [token, retry] = useState(0)
  const photos = useRef<Pictures>(new Map()),
    menuRef = useRef<HTMLDivElement>(null)
  const previous = useRef<View | undefined>(undefined)
  const locked = readonly || lib.recipes.some((a) => a.id === r.id),
    active = j && !readonly && j.state !== 'complete'

  const blocked = dirty || pending
  function remember(key: string, value: unknown) {
    try {
      sessionStorage.setItem(key, JSON.stringify(value))
    } catch {
      setIssue('This browser cannot remember your current tab. Save a backup before leaving.')
    }
  }
  function open(v: View) {
    if (v.mode !== 'scan' && location.hash)
      history.replaceState(null, '', location.pathname + location.search)
    setBook(false)
    setBadScan(false)
    setError('')
    setFail('')
    setIssue('')
    setView(v)
    mark(false)
    setValues(measureText(v.j))
    photos.current = new Map()
    const first =
      v.j?.state === 'complete'
        ? pattern(v.j).slide
        : (v.j?.observations.findLastIndex((o) => o.fit === 'untested') ?? -1)
    select(first < 0 ? 2 : first)
    if (v.mode === 'work') remember('current-fit', { recipe: v.r.id, job: v.j?.id })
    window.scrollTo(0, 0)
  }
  function openSaved(recipe: Recipe, job?: Job) {
    open({ mode: job && lib.history.includes(job) ? 'history' : 'work', r: recipe, j: job })
  }
  useEffect(() => {
    async function load() {
      let db = empty()
      try {
        db = await library()
        setLib(db)
      } catch (e) {
        setIssue('Local storage unavailable. ' + message(e))
      }
      try {
        if (location.hash) open(scan())
        else {
          const current = JSON.parse(sessionStorage.getItem('current-fit') ?? 'null')
          const job = db.jobs.find((x) => x.id === current?.job && x.recipeId === current?.recipe)
          const recipe = db.recipes.find((x) => x.id === current?.recipe)
          if (recipe) open({ r: recipe, j: job, mode: 'work' })
          else {
            const draft = sessionStorage.getItem('draft-fit')
            if (draft) {
              const r: Recipe = JSON.parse(draft)
              validate(r)
              if (!db.recipes.some((x) => x.id === r.id)) open({ r, mode: 'work' })
            }
          }
        }
      } catch {
        if (location.hash) setBadScan(true)
      }
      setReady(true)
    }
    void load()
    const handle = () => location.reload()
    window.addEventListener('hashchange', handle)
    return () => window.removeEventListener('hashchange', handle)
  }, [])
  useEffect(() => {
    if (ready && !locked && mode === 'work') remember('draft-fit', r)
  }, [ready, r, locked, mode])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => notify(''), 4000)
    return () => clearTimeout(t)
  }, [notice])
  useEffect(() => {
    const close = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (blocked) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', unload)
    return () => window.removeEventListener('beforeunload', unload)
  }, [blocked])
  async function persist(next: Job, revise = false, creating = false) {
    busy(true)
    setFinishing(next.state === 'complete')
    setFail('')
    setIssue('')
    try {
      const attachments = new Map(photos.current)
      const db = await saveJob(r, next, creating ? 0 : next.revision, attachments, revise)
      for (const id of attachments.keys()) photos.current.delete(id)
      setLib(db)
      const stored = db.jobs.find((x) => x.id === next.id)!
      if (creating || revise) open({ r, j: stored, mode: 'work' })
      else {
        setView((current) => ({
          ...current,
          j: current.j === j ? stored : { ...current.j!, revision: stored.revision },
        }))
        if (editNumber.current === revisionAtSave.current) {
          mark(false)
          photos.current = new Map()
        }
        if (stored.state === 'complete') notify('Job completed and saved locally')
      }
    } catch (e) {
      const msg =
        e instanceof DOMException && e.name === 'QuotaExceededError'
          ? 'Storage is full. Your edits are still here.'
          : message(e)
      if (creating || revise) setIssue(msg)
      else {
        mark(true)
        setFail(msg)
      }
    } finally {
      busy(false)
      setFinishing(false)
    }
  }
  const editNumber = useRef(0),
    revisionAtSave = useRef(0)
  function edit(next: Job) {
    editNumber.current++
    setView({ ...view, j: { ...next, state: 'recording' } })
    mark(true)
    setFail('')
  }
  useEffect(() => {
    if (!dirty || pending || !j || fail || readonly) return
    const id = setTimeout(() => {
      try {
        check(validDay(j.printedAt) && j.printedAt <= today(), 'Enter a valid print date up to today.')
        const invalid = j.observations.find((o) => o.fit === 'invalid' && !o.note.trim())
        check(!invalid, 'Add a reason at station ' + (invalid ? 'ABCDEF'[invalid.station] : '') + '.')
        revisionAtSave.current = editNumber.current
        void persist(measurements(j, values))
      } catch (e) {
        setFail(message(e))
      }
    }, 220)
    return () => clearTimeout(id)
  }, [dirty, j, values, pending, fail, token])
  async function exportFile(c: Card | undefined, format: Paper) {
    const key = r.id.slice(0, 8)
    let name: string, data: Uint8Array
    if (modal === 'kit') {
      data = await kit(r, j, c!, format)
      name = 'print-fit-' + key + '-mm.zip'
    } else if (modal === 'card') {
      data = await (await import('./paper')).paper(r, j, c!, format)
      name =
        (sim ? 'simulated-' : '') + 'fit-' + key + (j ? '-r' + j.revision : '') + '-' + format + '.pdf'
    } else {
      const file = modal === '3mf' ? threeMF(r) : solid(r, modal === 'pin' ? 'pin' : 'plate')
      data = file.bytes
      name = file.name
    }
    if (!locked) {
      setLib(await lock(r))
      remember('current-fit', { recipe: r.id })
    }
    download(name, data)
    show(undefined)
    notify('Downloaded ' + name)
  }
  function fork() {
    const next = { ...r, id: uid(), parent: r.id }
    open({ r: next, mode: 'work' })
    notify('New editable recipe · Forked from ' + r.id.slice(0, 8))
  }
  async function saveCopy() {
    const recipe = { ...r, id: uid() }
    try {
      if (j) {
        const job: Job = { ...j, id: uid(), recipeId: recipe.id, revision: 1, state: 'recording' }
        const db = await saveJob(recipe, job, 0, new Map())
        setLib(db)
        open({ r: recipe, j: db.jobs.find((x) => x.id === job.id), mode: 'work' })
      } else {
        setLib(await lock(recipe))
        open({ r: recipe, mode: 'work' })
      }
      notify('Saved as a separate local copy')
    } catch (e) {
      setIssue(message(e))
    }
  }
  function pickStation(i: number) {
    select(i)
    if (
      j &&
      !readonly &&
      !document.querySelector('.preview.large') &&
      matchMedia('(max-width:780px)').matches
    )
      document.querySelector('.recording')?.scrollIntoView({ block: 'start' })
  }
  const stations = derive(r)
  const finer = j && !readonly ? finerSweep(r, j) : undefined
  function viewBook() {
    // Returning from the notebook mounts the last validated dimensions.
    setError('')
    setBook(true)
    setMenu(false)
    void library()
      .then(setLib)
      .catch((e) => setIssue(message(e)))
  }
  function back() {
    if (book) setBook(false)
    else open(previous.current ?? start())
  }
  const title = book
    ? 'Notebook'
    : mode === 'example'
      ? 'Simulated example'
      : mode === 'scan'
        ? 'Card snapshot'
        : mode === 'history'
          ? 'Earlier revision'
          : j
            ? 'Print job'
            : locked
              ? 'Fit recipe'
              : 'New fit test'
  const state = readonly
    ? 'Read only'
    : j
      ? j.state === 'complete'
        ? 'Complete'
        : 'Recording'
      : locked
        ? 'Locked'
        : 'Draft'
  const startJob = () => persist(newJob(r), false, true)
  if (!ready) return <div className="empty">Opening workspace…</div>
  if (badScan)
    return (
      <div className="empty">
        <h1>Invalid card link</h1>
        <p>This snapshot is malformed or uses an unsupported version.</p>
        <button onClick={() => open(start())}>Open workspace</button>
      </div>
    )
  return (
    <>
      <header>
        <div className="wrap head">
          <div className="brand">
            <img src={import.meta.env.BASE_URL + 'plate.svg'} alt="" />
            Print Fit Cards
          </div>
          <nav>
            <button aria-current={!book} onClick={() => setBook(false)}>
              <LayoutDashboard />
              Workspace
            </button>
            <button aria-label="Notebook" aria-current={book} disabled={blocked} onClick={viewBook}>
              <BookOpen />
              Notebook{lib.recipes.length > 0 && <small>{lib.recipes.length}</small>}
            </button>
          </nav>
          <div className="utilities">
            <button title="Notebook backup" disabled={blocked} onClick={() => show('backup')}>
              <Database />
              <span>Local data</span>
            </button>
            <i />
            <button title="Print guide" onClick={() => show('guide')}>
              <CircleHelp />
              <span>Print guide</span>
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="headline">
          <div className="title">
            {(book || readonly) && (
              <button className="icon" title="Back to workspace" onClick={back}>
                <ArrowLeft />
              </button>
            )}
            <h1>{title}</h1>
            {!book && (
              <span className={'badge ' + (state === 'Complete' ? 'done' : '')}>
                {locked && !active ? <LockKeyhole /> : <i />}
                {state}
              </span>
            )}
          </div>
          <div className="actions">
            {book ? (
              <>
                <button onClick={() => show('backup')}>
                  <Archive />
                  Backup & restore
                </button>
                <button className="primary" onClick={() => open(start())}>
                  <Plus />
                  New fit test
                </button>
              </>
            ) : (
              <>
                {mode === 'scan' && !sim && (
                  <button onClick={saveCopy}>
                    <Copy />
                    Save copy
                  </button>
                )}
                {!readonly && !locked && (
                  <button
                    className="example"
                    onClick={() => {
                      previous.current = view
                      const demo = example()
                      open({ r: demo.recipe, j: demo.job, mode: 'example', sim: true })
                    }}
                  >
                    <FlaskConical />
                    View example
                  </button>
                )}
                {!readonly && locked && (
                  <button disabled={blocked} onClick={() => open(start())}>
                    <Plus />
                    New fit test
                  </button>
                )}
                <div className="split" ref={menuRef}>
                  <button
                    disabled={blocked || !!error}
                    className="primary"
                    onClick={() => show(j ? 'card' : 'kit')}
                  >
                    <Download />
                    {j ? (readonly ? 'Download card' : 'Reprint updated card') : 'Download kit'}
                  </button>
                  <button
                    className="primary"
                    aria-label="More downloads"
                    disabled={blocked || !!error}
                    aria-expanded={menu}
                    onClick={() => setMenu(!menu)}
                  >
                    <ChevronDown />
                  </button>
                  {menu && (
                    <div className="menu">
                      {(
                        [
                          ['kit', 'Full kit ZIP', Archive],
                          ['3mf', 'Plate + pin 3MF', Layers3],
                          ['plate', 'Plate STL', Grid2X2],
                          ['pin', 'Pin STL', Box],
                          ['card', 'Printable card PDF', FileText],
                        ] as const
                      ).map(([o, name, Icon]) => (
                        <button
                          key={o}
                          onClick={() => {
                            show(o)
                            setMenu(false)
                          }}
                        >
                          <Icon />
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        {issue && (
          <Alert>
            {issue}
            <button className="ghost" onClick={() => setIssue('')}>
              <X />
            </button>
          </Alert>
        )}
        {book ? (
          <Notebook lib={lib} open={openSaved} changed={setLib} />
        ) : (
          <>
            {readonly && (
              <div className="info">
                {sim
                  ? 'Simulated results. This example is separate from your notebook.'
                  : mode === 'history'
                    ? 'A previous completed result.'
                    : 'Read-only QR snapshot. Save a separate copy to continue locally.'}{' '}
                {j && (
                  <strong>
                    {j.printedAt} · Revision {j.revision}
                  </strong>
                )}
              </div>
            )}
            {j && !readonly && (
              <div className="jobbar">
                <div>
                  <strong>
                    {r.printer || 'Unspecified printer'} · {r.filament || 'Unspecified material'}
                  </strong>{' '}
                  <span>
                    {j.printedAt} · {j.id.slice(0, 8)} · Rev {j.revision}
                  </span>
                </div>
                <div className="actions">
                  <button disabled={blocked} onClick={() => openSaved(r)}>
                    <BookOpenText />
                    Recipe
                  </button>
                  {!active && (
                    <>
                      <button
                        disabled={blocked}
                        onClick={() => persist({ ...j, state: 'recording' }, true)}
                      >
                        <RotateCcw />
                        Revise
                      </button>
                      <button className="dark" disabled={blocked} onClick={startJob}>
                        <Plus />
                        New print job
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            <div className={'workspace' + (locked ? ' fixed-recipe' : '')}>
              {j && (!readonly || mode === 'history') ? (
                <Recorder
                  key={j.id}
                  r={r}
                  j={j}
                  i={selected}
                  select={select}
                  update={edit}
                  photos={photos.current}
                  values={values}
                  measure={(v) => {
                    setValues(v)
                    edit(j)
                  }}
                  finish={() => void persist({ ...j, state: 'complete' })}
                  locked={!active || finishing}
                  status={
                    fail ? 'Unsaved changes' : blocked ? 'Saving…' : 'Saved locally · Rev ' + j.revision
                  }
                  issue={fail}
                  retry={() => {
                    setFail('')
                    retry((n) => n + 1)
                  }}
                  discard={async () => {
                    const db = await library()
                    setLib(db)
                    openSaved(
                      r,
                      db.jobs.find((a) => a.id === j.id),
                    )
                  }}
                  working={blocked}
                />
              ) : (
                <Setup
                  key={r.id}
                  r={r}
                  locked={locked}
                  readOnly={readonly}
                  error={error}
                  fork={fork}
                  onChange={(r, error) => {
                    setView({ ...view, r })
                    setError(error)
                  }}
                />
              )}
              <div className="stage">
                <Preview r={r} selected={selected} select={pickStation} />
                <section className="panel tablepanel">
                  <div className="sectiontitle">
                    <h2>
                      <Table2 />
                      Station map
                    </h2>
                    {!j && !readonly ? (
                      <button className="dark" disabled={pending || !!error} onClick={startJob}>
                        <ClipboardPenLine />
                        Record results
                      </button>
                    ) : (
                      <span className="muted">
                        {j ? j.observations.filter((o) => o.fit !== 'untested').length : 0} / 6 tested
                      </span>
                    )}
                  </div>
                  <table className="stations">
                    <thead>
                      <tr>
                        <th>Station</th>
                        <th>
                          Hole Ø <span>mm</span>
                        </th>
                        <th>
                          Clearance <span>mm</span>
                        </th>
                        <th>
                          Gap / side <span>mm</span>
                        </th>
                        <th>Result</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {stations.map((s) => (
                        <tr aria-selected={selected === s.i} key={s.i} onClick={() => pickStation(s.i)}>
                          <td>
                            <button className="letter" aria-label={'Station ' + s.letter}>
                              {s.letter}
                            </button>
                          </td>
                          <td>{mm(s.hole)}</td>
                          <td>{mm(s.clearance)}</td>
                          <td>{mm(s.gap)}</td>
                          <td>
                            <Result fit={j?.observations[s.i].fit ?? 'untested'} />
                          </td>
                          <td>
                            <ChevronRight />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="formula">
                    <svg
                      width="21"
                      height="15"
                      viewBox="0 0 21 15"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    >
                      <path d="M1 5L5 1H20V14H1Z" />
                      <circle cx="7" cy="8" r="2" />
                      <circle cx="14" cy="8" r="2" />
                    </svg>
                    <span>Clipped corner at upper left</span>
                    <span>Hole diameter = pin diameter + diametral clearance</span>
                  </div>
                </section>
                {j && (
                  <div className="panel summary">
                    <h2>Observed fit</h2>
                    <p>
                      {pattern(j).slide >= 0
                        ? 'First observed slide at ' +
                          stations[pattern(j).slide].letter +
                          ' · ' +
                          mm(stations[pattern(j).slide].clearance) +
                          ' mm.'
                        : 'No slide observed.'}{' '}
                      {pattern(j).flags.join(' · ')}
                    </p>
                    <p>
                      {j.observations.map((o) => 'ABCDEF'[o.station] + ' ' + names[o.fit]).join(' · ')}
                    </p>
                    {!readonly && (
                      <div className="actions">
                        <button disabled={blocked} onClick={viewBook}>
                          Compare prints
                          <ChevronRight />
                        </button>
                        {finer && (
                          <button
                            className="dark"
                            disabled={blocked}
                            onClick={() => {
                              const { startUm, stepUm, index, anchor } = finer
                              open({
                                mode: 'work',
                                r: { ...r, id: uid(), parent: r.id, startUm, stepUm },
                              })
                              select(index)
                              notify(
                                'New recipe includes the original ' +
                                  mm(anchor.clearance) +
                                  ' mm clearance',
                              )
                            }}
                          >
                            <GitFork />
                            Refine to {mm(finer.stepUm)} mm steps
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {locked && !readonly && !j && (
                  <div className="jobbar">
                    Recipe {r.id.slice(0, 8)} {r.parent && ' · Fork of ' + r.parent.slice(0, 8)}
                    <button onClick={fork}>
                      <GitFork />
                      Fork recipe
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>
      {modal === 'guide' ? (
        <Guide close={() => show(undefined)} />
      ) : modal === 'backup' ? (
        <Storage
          close={() => show(undefined)}
          done={(db) => {
            setLib(db)
            show(undefined)
            setBook(true)
            notify('Notebook restored')
          }}
        />
      ) : modal ? (
        <Export
          kind={modal}
          close={() => show(undefined)}
          run={exportFile}
          r={r}
          j={j}
          simulated={sim}
        />
      ) : null}
      {notice && (
        <div role="status" className="toast">
          <Check />
          {notice}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
