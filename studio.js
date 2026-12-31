import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { bandIndex } from './clay.js'

const tau = 2 * Math.PI

// The lathe topology is constant, so only update vertex buffers while throwing.
function clayMesh(section) {
  const segments = 112
  const count = section.length
  const geometry = new T.LatheGeometry(section.map(([x,y]) => new T.Vector2(x,y)), segments)
  const { position, normal } = geometry.attributes
  const color = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  geometry.setAttribute('color', color)
  // Fine grains turn with the surface and stretch with the material rings.
  const grain = texture(768, (ctx, size) => {
    const pixels = ctx.createImageData(size, size)
    for (let k = 0; k < pixels.data.length; k += 4) {
      const value = Math.random() < .005 ? 182 : 240 + Math.random() * 15
      pixels.data[k] = pixels.data[k+1] = pixels.data[k+2] = value
      pixels.data[k+3] = 255
    }
    ctx.putImageData(pixels, 0, 0)
  })
  const material = new T.MeshStandardMaterial({ map: grain, roughness: .43, vertexColors: true })
  const mesh = new T.Mesh(geometry, material)
  const directions = Array.from({ length: segments+1 }, (_, i) => {
    const a = tau * i / segments
    return [Math.sin(a), Math.cos(a), Math.sin(3*a), Math.cos(5*a)]
  })

  const tint = new T.Color()
  function update(section, paint = [], body = '#b96140', lean = []) {
    let inside = false
    for (let j = 0; j < count; j++) {
      const [r, y] = section[j]
      tint.set(paint[bandIndex(j)] ?? body)
      const [r0, y0] = section[Math.max(0, j-1)]
      const [r1, y1] = section[Math.min(count-1, j+1)]
      const offset = lean[bandIndex(j)] ?? 0
      const slope = (lean[bandIndex(j-1)] ?? 0) - (lean[bandIndex(j+1)] ?? 0)
      const angle = Math.atan2(r0-r1, y1-y0)
      if (y1 < y0) inside = true
      const shade = (inside ? .64 : 1) * (.72 + .28 * Math.min(1, y * 6))
      for (let i = 0; i <= segments; i++) {
        const [sin, cos, wave, ripple] = directions[i]
        const k = i * count + j
        // A slight unevenness and fine throwing marks break up specular reflections.
        const wobble = (wave * .006 + ripple * .003) * Math.min(1, y * 4)
        const radius = r * (1 + wobble)
        const ridges = Math.sin(y * 101 + r * 43 + wave * .4)
        const tilt = (slope ? Math.atan2(r0-r1 + slope*sin, y1-y0) : angle) + .032 * ridges * r + wobble
        position.setXYZ(k, sin * radius + offset, y + wobble * r * .65, cos * radius)
        normal.setXYZ(k, sin * Math.cos(tilt), Math.sin(tilt), cos * Math.cos(tilt))
        const intensity = shade * (1 + .019 * ridges)
        color.setXYZ(k, intensity*tint.r, intensity*tint.g, intensity*tint.b)
      }
    }
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = true
    geometry.computeBoundingSphere()
  }
  update(section)
  return { mesh, update }
}

function texture(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d'), size)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function wood(ctx, size) {
  const half = size / 2
  ctx.fillStyle = '#bc8861'
  ctx.fillRect(0,0,size,size)
  ctx.translate(half, half)
  for (let i = 0; i < 1800; i++) {
    const r = Math.random() * half
    const start = Math.random() * tau
    ctx.strokeStyle = i % 2 ? '#50260f14' : '#ffdb991c'
    ctx.lineWidth = Math.random() * 2
    ctx.beginPath()
    ctx.arc(0, 0, r, start, start + Math.random() * Math.PI)
    ctx.stroke()
  }
  for (const fraction of [.36, .55, .73, .88, .965]) {
    for (const offset of [0, 3]) {
      ctx.strokeStyle = offset ? '#ffdaa999' : '#5e351fcc'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, half * fraction + offset, 0, tau)
      ctx.stroke()
    }
  }
  for (let i = 0; i < 60; i++) {
    ctx.rotate(tau / 60)
    ctx.fillStyle = '#613e26aa'
    ctx.fillRect(half*.92, 0, i % 5 ? 6 : 15, 2)
  }
  // A single inlaid marker makes speed changes legible on the circular bat.
  ctx.fillStyle = '#522d1d'
  ctx.fillRect(half*.89, -9, half*.105, 18)
  ctx.fillStyle = '#ffe2a3'
  ctx.fillRect(half*.90, -5, half*.09, 10)
}

function makeWheel(scene) {
  const group = new T.Group()
  scene.add(group)
  function disk(r, bottom, height, y, color) {
    const mesh = new T.Mesh(
      new T.CylinderGeometry(r, bottom, height, 128),
      new T.MeshStandardMaterial({ color, roughness: .6 })
    )
    mesh.position.y = y
    group.add(mesh)
    return mesh
  }
  disk(1.78, 1.78, .16, -.08, '#a47250')
  disk(1.78, 1.73, .06, -.19, '#8a5737')
  disk(1.56, 1.56, .11, -.275, '#44352c')
  disk(1.62, 1.67, .21, -.435, '#6c5c4e')
  disk(1.67, 1.65, .04, -.56, '#3b312c')
  const face = new T.Mesh(
    new T.CircleGeometry(1.78, 128),
    new T.MeshStandardMaterial({ map: texture(1024, wood), roughness: .72 })
  )
  face.position.y = .001
  face.rotation.x = -Math.PI / 2
  group.add(face)
  const map = texture(256, (ctx, size) => {
    const h = size/2
    const g = ctx.createRadialGradient(h,h,0,h,h,h)
    g.addColorStop(0,'#321809e6')
    g.addColorStop(.58,'#321809a6')
    g.addColorStop(.75,'#32180936')
    g.addColorStop(1,'#32180900')
    ctx.fillStyle = g
    ctx.fillRect(0,0,size,size)
  })
  let contactShadow
  for (const [size, y] of [[5.1, -.58], [2.65, .006]]) {
    const shadow = new T.Mesh(new T.PlaneGeometry(size,size),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
    shadow.position.y = y
    shadow.rotation.x = -Math.PI / 2
    scene.add(shadow)
    if (y > 0) contactShadow = shadow
  }
  group.userData.contactShadow = contactShadow
  return group
}

// Export just the painted vessel, with the Z-up conversion left to the
// importing program. GLB uses meters, whereas one wheel unit is 10 cm.
export async function exportPot(clay, color, name) {
  const pot = clayMesh(clay.section)
  const mesh = pot.mesh
  mesh.name = name
  pot.update(clay.section, clay.paint, color, clay.lean)
  mesh.scale.setScalar(.1 * clay.scale)
  mesh.updateMatrixWorld()
  try {
    return await new GLTFExporter().parseAsync(mesh, { binary:true })
  } finally {
    mesh.geometry.dispose()
    mesh.material.map.dispose()
    mesh.material.dispose()
  }
}

function cuttingWire() {
  const wire = new T.Group()
  const cable = new T.Mesh(new T.CylinderGeometry(.009,.009,3.28,10),
    new T.MeshStandardMaterial({color:'#3b3733',roughness:.28,metalness:.55}))
  cable.rotation.z = Math.PI / 2
  wire.add(cable)
  for (const side of [-1,1]) {
    const handle = new T.Mesh(new T.CapsuleGeometry(.075,.32,6,12),
      new T.MeshStandardMaterial({color:'#713a22',roughness:.6}))
    handle.rotation.x = Math.PI / 2
    handle.position.set(1.64*side,.065,0)
    wire.add(handle)
    const collar = new T.Mesh(new T.CylinderGeometry(.08,.08,.09,20),
      new T.MeshStandardMaterial({color:'#e7b665',metalness:.36,roughness:.4}))
    collar.rotation.x = Math.PI/2
    collar.position.copy(handle.position)
    wire.add(collar)
  }
  return wire
}

export function studio(clay) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(30, 1, .1, 60)
  const renderer = new T.WebGLRenderer({ antialias:true, alpha:true })
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label','Pottery wheel')
  document.body.append(canvas)
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7))
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  resize()
  scene.add(new T.HemisphereLight(0xfff5eb, 0x9e7864, 1.30))
  const key = new T.DirectionalLight(0xffefe1, 2.35)
  key.position.set(-4, 6, 3)
  const rim = new T.DirectionalLight(0xffdfbb, 2.15)
  rim.position.set(3, 3, -4)
  scene.add(key, rim)
  const wheel = makeWheel(scene)
  const wire = cuttingWire()
  scene.add(wire)
  const pot = clayMesh(clay.section)
  const guide = new T.Mesh(new T.TorusGeometry(1, .006, 8, 128),
    new T.MeshBasicMaterial({ color: '#ffda8f' }))
  guide.rotation.x = -Math.PI/2
  const tips = [-1,1].map(() => new T.Mesh(new T.SphereGeometry(.025,16,12), guide.material))
  const insideGuide = guide.clone()
  scene.add(pot.mesh, guide, insideGuide, ...tips)
  if (new URLSearchParams(location.search).has('studio')) {
    new GLTFLoader().load('/studio.glb', gltf => scene.add(gltf.scene))
  }
  const ray = new T.Raycaster()
  let section, body, bands
  let elevation = 35
  let height = clay.height
  return {
    canvas,
    animate: fn => renderer.setAnimationLoop(fn),
    color: value => { body = value; section = null },
    hit(x, y) {
      ray.setFromCamera(new T.Vector2(2*x/innerWidth-1, 1-2*y/innerHeight), camera)
      return ray.intersectObject(pot.mesh)[0]?.point.divideScalar(pot.mesh.scale.x)
    },
    draw(clay, dt, pressure, angleDegrees, moisture, rotation, warning, cut) {
      if (clay.section !== section || clay.paint.some((color, i) => color !== bands[i])) {
        bands = clay.paint.slice()
        section = clay.section
        pot.update(section, bands, body, clay.lean)
      }
      const scale = clay.scale
      pot.mesh.scale.setScalar(scale)
      wheel.userData.contactShadow.scale.setScalar(scale)
      height = T.MathUtils.damp(height, clay.height * scale, 9, dt)
      pot.mesh.material.roughness = .61 - .3 * moisture - .16 * (clay.water - .4)
      const t = T.MathUtils.clamp((height - 1) / 1.8, 0, 1)
      elevation = T.MathUtils.damp(elevation, angleDegrees, 10, dt)
      const angle = T.MathUtils.degToRad(elevation)
      const distance = (8.6 + 2.65*t + Math.max(0, Math.sin(angle)-.55)*2.6) * Math.max(1, 1.68 / camera.aspect)
      const target = .56 * Math.max(height, 1) - .58
      camera.position.set(0, target + Math.sin(angle)*distance, Math.cos(angle)*distance)
      camera.lookAt(0, target, 0)
      const {r, y, gauge, offset = 0} = clay.contact
      const opening = clay.open < 1
      const ring = scale * (opening ? r : r * 1.014)
      const dx = scale * offset * Math.cos(rotation)
      const dz = -scale * offset * Math.sin(rotation)
      guide.position.set(dx, scale * (opening ? y + .009 : y), dz)
      guide.scale.set(ring, ring, 1)
      insideGuide.visible = !opening && (clay.form === 'Bowl' || clay.form === 'Plate' || elevation > 45)
      const inner = (r - gauge) * scale * .985
      insideGuide.position.set(dx, (y + .009) * scale, dz)
      insideGuide.scale.set(inner, inner, 1)
      guide.material.color.set(warning ? '#ff6847' : pressure ? '#fff5d6' : '#ffcf78')
      tips[0].position.set(dx-ring,guide.position.y,dz)
      tips[1].position.set(dx+ring,guide.position.y,dz)
      wheel.rotation.y = rotation
      pot.mesh.rotation.y = wheel.rotation.y
      wire.visible = !!cut && cut.progress < 1
      if (cut) {
        wire.position.set(0, .016, (cut.progress * 2 - 1) * (scale + .16))
        insideGuide.visible = false
      }
      guide.visible = tips[0].visible = tips[1].visible = !cut
      pot.mesh.position.y = cut ? .11 * cut.lift : 0
      renderer.render(scene,camera)
      return wheel.rotation.y
    }
  }
}
