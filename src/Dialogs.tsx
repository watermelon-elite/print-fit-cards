import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Archive, Check, Copy, Download, FileText, FolderArchive, Upload, X } from 'lucide-react'
import { type Job, type Recipe, mm, names, protocol, message, derive } from './recipe'
import { backup, restore, stage, type Library } from './records'
import { baseURL, cardData, labels, localURL, publicKeys, type Card } from './card'
import { type Paper } from './paper'
import { download } from './kit'
import { Alert } from './Setup'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="sectiontitle">
        <h2>{title}</h2>
        <button className="ghost icon" title="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Guide({ close }: { close: () => void }) {
  return (
    <Modal title="Print & test guide" close={close}>
      <p>
        Record the printer and material, then download a kit. For both models in one file, choose Plate +
        pin 3MF from the download menu. The first export or print job locks these settings. Fork a recipe
        to change them.
      </p>
      <ol>
        {protocol.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <div className="info">
        <strong>Binds</strong> means the pin fails to pass freely. <strong>Slides</strong> means light
        guidance with little play. <strong>Loose</strong> means noticeable side play. Use{' '}
        <strong>Invalid</strong> for a damaged sample, obstruction or protocol error.
      </div>
      <p>
        Hole diameter = pin diameter + diametral clearance. Nominal radial gap is half the clearance.
        Insert pin shows the design at nominal size. Use Fit detail to compare the gaps. Only a physical
        test can tell you how the parts feel.
      </p>
      <p>
        Print the card at actual size. Scan the QR to open a frozen snapshot. Save a copy to keep it on
        another device. Back up the notebook before clearing site data.
      </p>
      <button className="dark wide" onClick={close}>
        Got it
      </button>
    </Modal>
  )
}
export function Storage({ close, done }: { close: () => void; done: (lib: Library) => void }) {
  const [issue, setIssue] = useState(''),
    [staged, setStaged] = useState<Awaited<ReturnType<typeof stage>>>(),
    [busy, setBusy] = useState(false)
  async function perform(fn: () => Promise<void>) {
    setBusy(true)
    setIssue('')
    try {
      await fn()
    } catch (e) {
      setIssue(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Notebook backup" close={close}>
      <p>
        Everything stays in this browser. Backups include saved recipes, jobs, revisions, transfers,
        private notes, spool IDs and photos.
      </p>
      <button
        className="dark wide"
        disabled={busy}
        onClick={() => perform(async () => download('print-fit-backup.zip', await backup()))}
      >
        <Download />
        Download backup ZIP
      </button>
      <h3>Restore from a backup</h3>
      <p>Identical records are skipped. A conflicting ID stops the entire import.</p>
      <label className="file">
        <FolderArchive />
        Choose backup ZIP
        <input
          aria-label="Choose backup ZIP"
          type="file"
          accept=".zip"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            setStaged(undefined)
            if (file) void perform(async () => setStaged(await stage(file)))
          }}
        />
      </label>
      {staged && (
        <>
          <p>
            {staged.lib.recipes.length} recipes · {staged.lib.jobs.length} jobs · {staged.photos.size}{' '}
            photos
          </p>
          <button
            className="primary wide"
            disabled={busy}
            onClick={() => perform(async () => done(await restore(staged)))}
          >
            <Upload />
            Restore notebook
          </button>
        </>
      )}
      {issue && <Alert>{issue}</Alert>}
    </Modal>
  )
}
function LinkPreview({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const details = useRef<HTMLDetailsElement>(null)
  return (
    <div className="link-preview">
      <details ref={details}>
        <summary>Encoded URL</summary>
        <code>{url}</code>
        {manual && <p role="status">Select and copy the URL above.</p>}
      </details>
      <button
        className="small"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            setCopied(true)
            setManual(false)
          } catch {
            setManual(true)
            if (details.current) details.current.open = true
          }
        }}
      >
        {copied ? (
          <>
            <Check />
            Copied
          </>
        ) : (
          <>
            <Copy />
            Copy link
          </>
        )}
      </button>
    </div>
  )
}

export type Output = 'kit' | 'card' | 'pin' | 'plate' | '3mf'
export function Export({
  r,
  j,
  simulated,
  kind,
  run,
  close,
}: {
  r: Recipe
  j?: Job
  simulated: boolean
  kind: Output
  run: (c: Card | undefined, f: Paper) => Promise<void>
  close: () => void
}) {
  const [format, setFormat] = useState<Paper>('A4'),
    [publicLabels, setLabels] = useState(() => labels(r))
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const sheet = kind === 'kit' || kind === 'card',
    zip = kind === 'kit'
  let card: Card | undefined,
    issue = ''
  if (sheet)
    try {
      card = cardData(baseURL(), r, j, publicLabels, simulated)
    } catch (e) {
      issue = message(e)
    }
  const output = zip ? 'kit ZIP' : sheet ? 'card PDF' : kind === '3mf' ? '3MF' : kind + ' STL'
  const comp = (n: number | null) => (n === null ? 'unknown' : mm(n) + ' mm')
  return (
    <Modal
      title={'Download ' + output}
      close={() => {
        if (!busy) close()
      }}
    >
      {zip && (
        <div className="info">
          <Archive />
          Plate and pin STLs, recipe JSON, inspection report, card PDF and printing instructions. The ZIP
          includes private recipe fields.
        </div>
      )}
      {kind === '3mf' && (
        <>
          <p>
            Open both parts together in your slicer. The 3MF specifies millimeters and keeps the plate
            flat and the pin upright as separate objects.
          </p>
          <div className="info">
            Plate 84 × 20 × 4 mm · Pin Ø {mm(r.pinUm)} × 18 mm
            <br />
            Geometry only. Apply your own material and print profile.
          </div>
        </>
      )}
      {!sheet && kind !== '3mf' && (
        <p>
          Binary STL in millimeters.{' '}
          {kind === 'plate' ? '84 × 20 × 4 mm' : 'Ø ' + mm(r.pinUm) + ' × 18 mm'}. The file will be
          checked before download.
        </p>
      )}
      {sheet && (
        <>
          <div className="sectiontitle">
            <h3>
              <FileText />
              Paper size
            </h3>
            <div className="segment">
              {(['A4', 'Letter'] as const).map((f) => (
                <button key={f} aria-pressed={f === format} onClick={() => setFormat(f)}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          <h3>Public QR snapshot</h3>
          <p>
            These labels appear on paper and in the code. Notes, photos, spool ID and local IDs stay out
            of the QR.
          </p>
          <div className="pair">
            {publicKeys.map((k) => (
              <label className="field" key={k}>
                {k[0].toUpperCase() + k.slice(1)}
                <input
                  maxLength={100}
                  placeholder="Unspecified"
                  value={publicLabels[k]}
                  onChange={(e) => setLabels({ ...publicLabels, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="qrsummary">
            {card && (
              <svg
                viewBox={'-4 -4 ' + (card.modules.size + 8) + ' ' + (card.modules.size + 8)}
                shapeRendering="crispEdges"
                aria-label="QR preview"
              >
                <path
                  d={Array.from(card.modules.data, (b, i) =>
                    b
                      ? 'M' +
                        (i % card!.modules.size) +
                        ' ' +
                        Math.floor(i / card!.modules.size) +
                        'h1v1h-1Z'
                      : '',
                  ).join('')}
                />
              </svg>
            )}
            <div>
              Vertical six v1 · {simulated ? 'Simulated · ' : ''}
              {j ? j.printedAt + ' · Rev ' + j.revision : 'Blank worksheet'}
              <br />
              Pin Ø {mm(r.pinUm)} · Start {mm(r.startUm)} · Step {mm(r.stepUm)} mm
              <br />
              Nozzle {mm(r.nozzleUm)} · Layer {mm(r.layerUm)} mm
              <br />
              XY {comp(r.xyCompUm)} · Foot {comp(r.elephantFootUm)}
              <br />
              {derive(r)
                .map((s) => s.letter + ' ' + names[j?.observations[s.i].fit ?? 'untested'])
                .join(' · ')}
            </div>
          </div>
          {card && <LinkPreview key={card.url} url={card.url} />}
          {card && localURL(card.url) && (
            <div className="warn">
              Local preview only. A separate phone cannot reach this localhost link. The complete
              download is available.
            </div>
          )}
        </>
      )}
      {!simulated && <p>The first export locks the recipe. You can fork it to make changes.</p>}
      {(issue || error) && <Alert>{issue || error}</Alert>}
      <button
        className="primary wide"
        disabled={busy || !!issue}
        onClick={async () => {
          setBusy(true)
          setError('')
          try {
            await run(card, format)
          } catch (e) {
            setError(message(e))
            setBusy(false)
          }
        }}
      >
        <Download />
        {busy ? 'Checking files…' : 'Download ' + output}
      </button>
    </Modal>
  )
}
