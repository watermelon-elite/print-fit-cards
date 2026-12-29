import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Box,
  Grid2X2,
  Maximize2,
  Minimize2,
  MousePointer2,
  RotateCcw,
  Scan,
  ScanSearch,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { dimensions, mount } from './scene'
import { outline } from './geometry'
import { derive, mm, type Recipe } from './recipe'
import { FitDetail } from './FitDetail'
import './preview.css'

interface Props {
  r: Recipe
  selected: number
  select: (i: number) => void
}
function Plan({ r, selected, select }: Props) {
  const ss = derive(r)
  return (
    <svg
      className="plan"
      viewBox="-11 -11 112 42"
      role="img"
      aria-label="Dimensioned plan with upper left clip"
    >
      <g transform="translate(0 20) scale(1 -1)">
        <polygon
          stroke="#fff"
          strokeWidth=".14"
          fill="#e5eaec"
          points={outline(ss)
            .map((p) => p.join(','))
            .join(' ')}
        />
        {ss.map((s) => (
          <circle
            key={s.i}
            cx={s.x}
            cy={s.y}
            r={s.hole / 2000}
            fill="#192028"
            stroke={s.i === selected ? '#9add24' : '#192028'}
            strokeWidth=".46"
            onClick={() => select(s.i)}
          />
        ))}
        <circle cx="93" cy="10" r={r.pinUm / 2000} fill="#baf451" />
      </g>
      <path
        d="M0 -1V-6 M84 -1V-6 M0 -4H84 M-1 0H-6 M-1 20H-6 M-4 0V20 M-1 -5L1 -3 M83 -5L85 -3 M-5 -1L-3 1 M-5 19L-3 21"
        fill="none"
        stroke="#b4c6cf"
        strokeWidth=".18"
      />
      <text x="42" y="-5.7">
        84 mm
      </text>
      <text transform="translate(-6,10) rotate(-90)">20 mm</text>
      {ss.map((s) => (
        <g key={s.letter} onClick={() => select(s.i)} fill={s.i === selected ? '#c0f457' : 'white'}>
          <text x={s.x} y="11">
            {s.letter}
          </text>
          <text x={s.x} y="25">
            Ø{mm(s.hole)}
          </text>
        </g>
      ))}
      <text x="93" y="11" fill="#172119">
        P
      </text>
      <text x="93" y="25" fill="#c0f457">
        Ø{mm(r.pinUm)}
      </text>
    </svg>
  )
}
type Mode = '3d' | 'plan' | 'detail'
export function Preview(props: Props) {
  const { r, selected, select } = props
  const [mode, setMode] = useState<Mode>('3d'),
    [flat, setFlat] = useState(false),
    [large, setLarge] = useState(false),
    [inserted, setInserted] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null),
    keys = useRef<HTMLDivElement>(null),
    axis = useRef<SVGSVGElement>(null),
    root = useRef<HTMLElement>(null)
  const scene = useRef<ReturnType<typeof mount>>(undefined)
  const callback = useRef(select)
  callback.current = select
  const stations = derive(r),
    current = stations[selected]
  const in3d = mode === '3d'
  useEffect(() => {
    if (!in3d) return
    const el = canvas.current!
    const fallback = () => {
      setFlat(true)
      setMode('plan')
    }
    el.addEventListener('webglcontextlost', fallback)
    try {
      scene.current = mount(
        el,
        r,
        Array.from(keys.current!.querySelectorAll('button')),
        axis.current!,
        (i) => callback.current(i),
      )
      if (!scene.current) fallback()
    } catch {
      fallback()
    }
    return () => {
      el.removeEventListener('webglcontextlost', fallback)
      scene.current?.dispose()
      scene.current = undefined
    }
  }, [r.pinUm, r.startUm, r.stepUm, r.layerUm, in3d])
  useEffect(() => {
    scene.current?.select(selected, inserted)
  }, [r.pinUm, r.startUm, r.stepUm, r.layerUm, selected, inserted, in3d])
  useEffect(() => {
    if (!large) return
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLarge(false)
    }
    const siblings: HTMLElement[] = []
    let branch = root.current
    while (branch?.parentElement && branch !== document.body) {
      for (const el of branch.parentElement.children) {
        if (el instanceof HTMLElement && el !== branch && !el.inert) {
          el.inert = true
          siblings.push(el)
        }
      }
      branch = branch.parentElement
    }
    window.addEventListener('keydown', close)
    return () => {
      siblings.forEach((el) => {
        el.inert = false
      })
      window.removeEventListener('keydown', close)
    }
  }, [large])
  return (
    <section
      ref={root}
      className={'preview' + (large ? ' large' : '')}
      aria-label="Model preview"
      onKeyDown={(e) => {
        if (e.altKey || e.metaKey || e.ctrlKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
        e.preventDefault()
        select((selected + (e.key === 'ArrowLeft' ? 5 : 1)) % 6)
      }}
    >
      <div className={'viewport ' + mode}>
        {mode === 'plan' ? (
          <Plan {...props} />
        ) : mode === 'detail' ? (
          <FitDetail station={current} />
        ) : (
          <>
            <canvas
              ref={canvas}
              aria-label="3D model. Drag to orbit. Use left and right arrows to select a station."
            />
            <svg className="axis" viewBox="-37 -37 74 74" ref={axis} aria-hidden="true">
              {['#fa8980', '#adef88', '#83bbff'].map((color, i) => (
                <g key={i}>
                  <line stroke={color} strokeWidth="1.6" />
                  <text fill={color} textAnchor="middle" dominantBaseline="central">
                    {'XYZ'[i]}
                  </text>
                </g>
              ))}
            </svg>
          </>
        )}
        <div className={'keybuttons' + (in3d ? '' : ' linear')} ref={keys}>
          {stations.map((s) => (
            <button
              key={mode + s.letter}
              aria-label={'Select ' + s.letter}
              aria-pressed={selected === s.i}
              onClick={() => select(s.i)}
            >
              {s.letter}
            </button>
          ))}
        </div>
        <div className="viewbar">
          <div className="switch">
            {!flat && (
              <button aria-label="3D view" aria-pressed={in3d} onClick={() => setMode('3d')}>
                <Box />
                3D<span> view</span>
              </button>
            )}
            <button
              aria-label="Plan view"
              aria-pressed={mode === 'plan'}
              onClick={() => setMode('plan')}
            >
              <Grid2X2 />
              Plan<span> view</span>
            </button>
            <button
              aria-label="Fit detail"
              aria-pressed={mode === 'detail'}
              onClick={() => setMode('detail')}
            >
              <ScanSearch />
              Fit<span> detail</span>
            </button>
          </div>
          <div className="tools">
            {in3d && (
              <>
                <button title="Zoom out" onClick={() => scene.current?.zoomBy(0.85)}>
                  <ZoomOut />
                </button>
                <button title="Zoom in" onClick={() => scene.current?.zoomBy(1.18)}>
                  <ZoomIn />
                </button>
                <button title="Top view" onClick={() => scene.current?.reset(true)}>
                  <Scan />
                </button>
                <button title="Reset view" onClick={() => scene.current?.reset()}>
                  <RotateCcw />
                </button>
              </>
            )}
            <button title={large ? 'Exit full screen' : 'Full screen'} onClick={() => setLarge(!large)}>
              {large ? <Minimize2 /> : <Maximize2 />}
            </button>
          </div>
        </div>
        {in3d && (
          <>
            <span className="orbit">
              <MousePointer2 /> Drag to orbit
            </span>
            <span className="dimensions">{dimensions}</span>
          </>
        )}
      </div>
      <div className="inspector">
        <div className="nominals" aria-live="polite" aria-atomic="true">
          <strong>{current.letter}</strong>
          <div>
            <span>Hole Ø</span>
            {mm(current.hole)} <small>mm</small>
          </div>
          <div>
            <span>Clearance</span>
            {mm(current.clearance)} <small>mm</small>
          </div>
          <div>
            <span>Gap / side</span>
            {mm(current.gap)} <small>mm</small>
          </div>
        </div>
        {in3d && (
          <button
            className="insert"
            aria-pressed={inserted}
            onClick={() => setInserted(!inserted)}
            title="Preview nominal geometry only. Test the printed parts for actual fit."
          >
            {inserted ? <ArrowUpFromLine /> : <ArrowDownToLine />}
            {inserted ? 'Remove' : 'Insert'}
            <span> pin</span>
          </button>
        )}
        {!in3d && <span className="nominal-pin">Pin Ø {mm(r.pinUm)} mm</span>}
      </div>
    </section>
  )
}
