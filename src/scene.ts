import * as T from 'three'
import { build, outline, pinHeight, plateSize, segments } from './geometry'
import type { Recipe, Stations } from './recipe'

const pinX = 94,
  pinY = 5
const [width, height, depth] = plateSize
function bed(ss: Stations) {
  const c = document.createElement('canvas')
  c.width = c.height = 2048
  const ctx = c.getContext('2d')!
  const scale = 10
  ctx.translate(1024 - 46 * scale, 1024 + 10 * scale)
  ctx.scale(scale, -scale)
  ctx.fillStyle = '#242e39'
  ctx.fillRect(-60, -95, 210, 210)
  for (let i = -100; i < 170; i += 5) {
    ctx.lineWidth = i % 20 === 0 ? 0.13 : 0.075
    ctx.strokeStyle = i % 20 === 0 ? '#414d5a' : '#35414d'
    ctx.beginPath()
    ctx.moveTo(i, -95)
    ctx.lineTo(i, 115)
    ctx.moveTo(-60, i)
    ctx.lineTo(150, i)
    ctx.stroke()
  }
  for (const [blur, offset, alpha] of [
    [35, 2, 0.55],
    [12, 0.6, 0.65],
    [3, 0.1, 0.7],
  ]) {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,' + alpha + ')'
    ctx.shadowBlur = blur
    ctx.shadowOffsetX = offset * scale
    ctx.shadowOffsetY = offset * scale * 0.7
    ctx.fillStyle = '#12181d'
    ctx.beginPath()
    for (const [x, y] of outline(ss)) ctx.lineTo(x, y)
    ctx.closePath()
    for (const s of ss) {
      ctx.moveTo(s.x + s.hole / 2000, s.y)
      ctx.arc(s.x, s.y, s.hole / 2000, 0, Math.PI * 2)
    }
    ctx.fill('evenodd')
    ctx.restore()
  }
  const texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(new T.PlaneGeometry(204.8, 204.8), new T.MeshBasicMaterial({ map: texture }))
  mesh.position.set(46, 10, -0.015)
  return mesh
}
// A preview-only material. Surface lines suggest the layers without modifying STL coordinates.
function polymer(pin: boolean, layer: number) {
  return new T.ShaderMaterial({
    uniforms: { shaft: { value: pin }, layer: { value: layer } },
    vertexShader: `varying vec3 pos; varying vec3 n;
      void main(){ pos=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 pos; varying vec3 n; uniform bool shaft; uniform float layer;
      void main(){
        vec3 normal=normalize(n);
        bool side=abs(normal.z)<0.5;
        bool inner=!shaft && side && pos.y>4. && pos.y<16. && pos.x>2. && pos.x<82.;
        float f=0.27+0.66*max(dot(normal,normalize(vec3(-.48,.12,1.))),0.);
        if(shaft && side){
          vec3 sn=normalize(vec3(pos.xy,0.));
          float light = max(dot(sn,normalize(vec3(-.72,-.64,0.))),0.);
          f=.24+.52*light+.29*pow(light,6.)+.26*max(sn.x,0.);
        }
        if(inner) f=(.06+.24*pos.z/4.)*(1.+normal.y*.36+normal.x*.48);
        if(side) f*=.66+.34*smoothstep(0.,1.45,pos.z);
        if(!side) f+=.035*sin(pos.x*.055)+.022*(pos.y/20.);
        vec3 col=vec3(.98,.995,1.)*f+vec3(0.,.009,.018);
        if(shaft) {
          col=vec3(.50,.93,.066)*f;
          if(!side) col+=vec3(.12,.08,.10);
          if(side) col+=vec3(.24,.12,.18)*pow(max(f-.3,0.),10.);
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
        float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        gl_FragColor.rgb+=.026*(grain-.5);
        float track=side ? pos.z/layer : (pos.x + pos.y)*1.77;
        float fade=1.-smoothstep(.32,.75,fwidth(track));
        gl_FragColor.rgb+=(side ? .028 : .012)*sin(track*6.283185)*fade;
      }`,
  })
}

export function mount(
  canvas: HTMLCanvasElement,
  r: Recipe,
  buttons: HTMLButtonElement[],
  axis: SVGSVGElement,
  onSelect: (i: number) => void,
) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (!gl) return
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setClearColor(0x242e39)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 600)
  camera.up.set(0, 0, 1)
  const g = build(r),
    ground = bed(g.stations)
  const pin = new T.Mesh(g.pin, polymer(true, r.layerUm / 1000)),
    plate = new T.Mesh(g.plate, polymer(false, r.layerUm / 1000))
  pin.position.set(pinX, pinY, 0)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(28, 28),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { radius: { value: r.pinUm / 2000 }, lift: { value: 0 } },
      vertexShader: `varying vec2 p;
        void main(){p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p; uniform float radius, lift;
        void main(){
          float contact=1.-smoothstep(radius-.2,radius+1.3+lift,length(p));
          float falloff=1.-smoothstep(radius-1.,radius+6.+lift,length(p-vec2(2.2,-1.6)));
          gl_FragColor=vec4(.01,.018,.024,(.5*contact+.56*falloff)/(1.+lift*.5));
        }`,
    }),
  )
  const rim = (geo: T.ExtrudeGeometry) => {
    const edges = new T.LineSegments(
      new T.EdgesGeometry(geo, 25),
      new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32 }),
    )
    return edges
  }
  plate.add(rim(g.plate))
  pin.add(rim(g.pin))
  const selected = new T.Mesh(
    new T.RingGeometry(1, 1.16, segments),
    new T.MeshBasicMaterial({ color: 0x9eea18 }),
  )
  scene.add(ground, shadow, plate, pin, selected)
  let yaw = 0,
    elevation = 0,
    zoom = 1,
    W = 0,
    H = 0
  const project = (x: number, y: number, z: number) => {
    const v = new T.Vector3(x, y, z).project(camera)
    return [((1 + v.x) * W) / 2, ((1 - v.y) * H) / 2]
  }
  function render() {
    if (!W || !H) return
    const sn = Math.sin(yaw),
      cs = Math.cos(yaw),
      S = Math.sin(elevation),
      C = Math.cos(elevation)
    const center = new T.Vector3(47, 10, 2.5)
    camera.position
      .set(sn * C, -cs * C, S)
      .multiplyScalar(200)
      .add(center)
    camera.lookAt(center)
    const spanX = Math.abs(cs) * 98 + Math.abs(sn) * height,
      spanY = (Math.abs(sn) * 98 + Math.abs(cs) * height) * S + pinHeight * C
    const scale = zoom * Math.min((W * 0.91) / spanX, (H - (W < 550 ? 43 : 56)) / spanY)
    const x = W / (2 * scale),
      y = H / (2 * scale)
    Object.assign(camera, { left: -x, right: x, top: y, bottom: -y })
    camera.updateProjectionMatrix()
    shadow.position.set(pin.position.x, pin.position.y, -0.005)
    shadow.material.uniforms.lift.value = pin.position.z
    renderer.render(scene, camera)
    g.stations.forEach((s, i) => {
      const [x, y] = project(s.x, cs > 0 ? 0 : height, 0),
        b = buttons[i]
      b.style.transform =
        'translate(' +
        Math.round(x) +
        'px,' +
        Math.round(y + Math.min(31, H * 0.075)) +
        'px) translate(-50%,-50%)'
      b.style.visibility =
        Math.abs(cs) * scale * 13.2 < 26 || y > H - 36 || y < 27 || x < 14 || x > W - 14
          ? 'hidden'
          : 'visible'
    })
    const axes = [
      [cs, -sn * S],
      [sn * 1.22, cs * S * 0.78],
      [0, 1.02],
    ]
    Array.from(axis.children).forEach((group, i) => {
      const [u, v] = axes[i]
      group.children[0].setAttribute('x2', String(23 * u))
      group.children[0].setAttribute('y2', String(-23 * v))
      group.children[1].setAttribute('x', String(32 * u))
      group.children[1].setAttribute('y', String(-32 * v))
    })
  }
  let frame = 0
  // Clear the top face before translating the shaft. Re-target from its
  // current pose if someone selects another station during the transition.
  function movePin(x: number, y: number) {
    cancelAnimationFrame(frame)
    const from = pin.position.clone()
    const start = performance.now()
    const instant = matchMedia('(prefers-reduced-motion: reduce)').matches || !W
    const height = depth + 1.3
    const interpolate = T.MathUtils.lerp
    const ease = T.MathUtils.smoothstep
    function advance(now: number) {
      const t = instant ? 1 : Math.min(1, (now - start) / 720)
      const travel = ease(t, 0.24, 0.71)
      const z =
        t < 0.24 ? interpolate(from.z, height, ease(t, 0, 0.24)) : height * (1 - ease(t, 0.71, 1))
      pin.position.set(interpolate(from.x, x, travel), interpolate(from.y, y, travel), z)
      render()
      if (t < 1) frame = requestAnimationFrame(advance)
    }
    if (from.x === x && from.y === y && !from.z) render()
    else advance(start)
  }
  const reset = (top = false) => {
    yaw = top ? 0 : -0.265
    elevation = top ? Math.PI / 2 - 0.001 : 0.84
    zoom = 1
    render()
  }
  const resize = new ResizeObserver(() => {
    W = canvas.clientWidth
    H = canvas.clientHeight
    renderer.setSize(W, H, false)
    render()
  })
  resize.observe(canvas)
  reset()
  let drag: { x: number; y: number; a: number; b: number } | null = null
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, a: yaw, b: elevation }
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    yaw = drag.a + (e.clientX - drag.x) * 0.009
    elevation = T.MathUtils.clamp(drag.b + (e.clientY - drag.y) * 0.009, 0.18, Math.PI / 2 - 0.001)
    render()
  }
  canvas.onpointercancel = () => {
    drag = null
  }
  canvas.onpointerup = (e) => {
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) {
      const rect = canvas.getBoundingClientRect()
      const hits = g.stations.map((s) => {
        const [x, y] = project(s.x, s.y, depth)
        return Math.hypot(x - e.clientX + rect.left, y - e.clientY + rect.top)
      })
      if (Math.min(...hits) < Math.max(24, W / 18)) onSelect(hits.indexOf(Math.min(...hits)))
    }
    drag = null
  }
  return {
    reset,
    zoomBy: (k: number) => {
      zoom = T.MathUtils.clamp(zoom * k, 0.65, 2.5)
      render()
    },
    select: (i: number, inserted: boolean) => {
      const s = g.stations[i]
      selected.position.set(s.x, s.y, depth + 0.025)
      selected.scale.setScalar(s.hole / 2000)
      movePin(inserted ? s.x : pinX, inserted ? s.y : pinY)
    },
    dispose: () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
      ground.material.map?.dispose()
      renderer.dispose()
    },
  }
}
export const dimensions = width + ' × ' + height + ' × ' + depth + ' mm'
