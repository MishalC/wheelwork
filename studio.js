import { inkMap } from './ink.js'
import { wheelFinish } from './moisture.js'
import { cabinet } from './shelves.js'
import { ghost } from './ghost.js'
import { lidProfile, lidFit } from './lid.js'
import { fitting, bore } from './fittings.js'
import { sectors, sector, motif, radiusAt } from './surface.js'
import { loop, modelingTools } from './tools.js'
import { coatsAt } from './kiln.js'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { bandIndex, footSteps } from './clay.js'

const tau = 2 * Math.PI

// The lathe topology is constant, so only update vertex buffers while throwing.
export const glazes = { Clear:null, Seafoam:'#409888', Indigo:'#284e99', Honey:'#cc7829', 'Chalk white':'#efe5d3' }

function lidGeometry(l) {
  return new T.LatheGeometry(lidProfile(l).map(([x,y])=>new T.Vector2(x,y)),80)
}

const extraRings = footSteps-1
function clayMesh(piece,bake=false) {
  const section = piece.profile
  const segments = sectors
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

  let painted
  const customVein=new T.Color(0xf5deb8)
  const custom = new T.Color()
  const tint = new T.Color()
  const base = new T.Color()
  function update(profile, clay, body = '#d2644b', finish, footOnly = false) {
    if (clay?.ink || painted) footOnly=false
    if (clay?.damage || torn) {
      original ??= geometry.index.clone()
      const idx=geometry.index.array
      idx.set(original.array)
      torn=!!clay?.damage
      if(torn) {
        const hit=clay.damage
        for(let a=0;a<segments;a++) {
          const d=Math.abs(a-hit.sector)
          const x=Math.min(d,segments-d)
          if(x>3) continue
          for(let row=extraRings+6;row<=extraRings+154;row++) {
            const b=bandIndex(row-extraRings)
            if(Math.abs(b-hit.band)+x*1.25>4+(a%2)) continue
            const k=6*(a*(count-1)+row)
            idx.fill(0,k,k+6)
          }
        }
      }
      geometry.index.needsUpdate=true
    }
    const glaze = finish && glazes[finish.glaze]
    const enamel = new T.Color(glaze ?? '#ffffff')
    const coats = finish?.coats ?? 0
    material.roughness = finish ? .34 - coats*.07 : .43
    const offsets = profile.map((_,i)=>clay?.open ? clay.sectionOffset(Math.max(0,i-extraRings)) : 0)
    base.set(body)
    let inside = false
    const bottom = finish ? clay.bottom : 0
    const rimIndex = 6 + 64 + 10 // foot, wall bands and half of the rounded lip
    for (let row = 0; row < (footOnly ? extraRings+7 : count); row++) {
      const j = Math.max(0,row-extraRings)
      const [r, y] = profile[row]
      const band = bandIndex(j)
      const inward = j > rimIndex && !!clay
      const paint = inward ? clay?.innerPaint : clay?.paint
      const pattern = inward ? clay?.innerPattern : clay?.outerPattern
      tint.set(paint?.[band] ?? body)
      const [r0, y0] = profile[Math.max(0, row-1)]
      const [r1, y1] = profile[Math.min(count-1, row+1)]
      // Glaze pools in carved channels and settles more heavily low on the pot.
      base.set(body)
      const layers = finish ? coatsAt(finish,(y-bottom)/(clay.height-bottom)) : 0
      if (glaze && layers && j >= 6) {
        const cut = (inward ? clay.innerCut : clay.outerCut)[band]
        const cover = Math.min(.97,.22 + .21*layers + .09*(1-band/64) + cut*4)
        base.lerp(enamel,cover)
        tint.lerp(enamel,paint[band] ? cover*.43 : cover)
      }
      const cells = j>=6 && j<=154 ? clay?.marks[band] : null
      const underside = clay?.underside[Math.min(row,footSteps)]
      const offset = offsets[row]
      const slope = (offsets[row-1] ?? offset) - (offsets[row+1] ?? offset)
      const angle = Math.atan2(r0-r1, y1-y0)
      if (inward) inside = true
      const shade = (inside ? .64 : 1) * (.72 + .28 * Math.min(1, y * 6))
      for (let i = 0; i <= segments; i++) {
        const [sin, cos, wave, ripple] = directions[i]
        const k = i * count + row
        // A slight unevenness and fine throwing marks break up specular reflections.
        const wobble = j < 6 ? 0 : (wave * .006 + ripple * .003) * Math.min(1, y * 4)
        const a=i%segments
        const cell=cells?.[a]
        const localRadius=cell && band===64 ?
          r+T.MathUtils.lerp(radiusAt(clay,64,a,false)-clay.section[70][0],
            radiusAt(clay,64,a,true)-clay.section[90][0],(j-70)/20) :
          cell && band>0 ? radiusAt(clay,band,a,inward) : r
        const radius = localRadius * (1 + wobble)
        const baseY = underside && row<extraRings+6 ?
          (row<=footSteps ? underside[a] : y+(underside[a]-clay.foot[footSteps])*(1-clay.section[j][1]/.16)) : y
        const ridges = Math.sin(y * 101 + r * 43 + wave * .4)
        const tilt = (slope ? Math.atan2(r0-r1 + slope*sin, y1-y0) : angle) + .032 * ridges * r + wobble
        position.setXYZ(k, sin * radius + offset, baseY + wobble * r * .65, cos * radius)
        normal.setXYZ(k, sin * Math.cos(tilt), Math.sin(tilt), cos * Math.cos(tilt))
        const intensity = shade * (1 + .019 * ridges)
        let ink = motif(pattern?.[band],i,band) ? tint : base
        if (clay?.veins && j>=6 && !cell?.[Number(inward)] && !paint?.[band]) {
          const theta=a*tau/segments
          const depth=(cell?.[inward?3:2] ?? 0)+(inward ? .07 : 0)
          const warp=clay.veins*Math.sin(3*theta+band*.12)+2*Math.cos(theta*5-band*.09)
          const vein=Math.sin(band*.54+warp+depth*30)
          if(vein>.48) ink=custom.copy(base).lerp(customVein,(vein-.48)*1.5/(1+layers))
        }
        if (cell && !(cell[6] & (1<<Number(inward)))) {
          const pigment=cell[Number(inward)]
          ink=pigment ? custom.set(pigment) : clay?.veins ? ink : base
          if (pigment && glaze && layers) ink.lerp(enamel,Math.min(.42,layers*.14))
        }
        color.setXYZ(k, intensity*ink.r, intensity*ink.g, intensity*ink.b)
      }
    }
    // Recompute normals along the two directions of the deformed mesh.
    if (clay) {
      const along=new T.Vector3(), across=new T.Vector3(), temp=new T.Vector3()
      for (let row=1;row<(footOnly ? extraRings+6 : count-1);row++) {
        const j=row-extraRings
        if (j<6 ? !clay.underside.some(Boolean) :
            ![j-1,j,j+1].some(k=>clay.marks[bandIndex(k)])) continue
        for (let i=0;i<=segments;i++) {
          const k=i*count+row
          along.fromBufferAttribute(position,k+1).sub(temp.fromBufferAttribute(position,k-1))
          across.fromBufferAttribute(position,((i+1)%segments)*count+row)
            .sub(temp.fromBufferAttribute(position,((i+segments-1)%segments)*count+row))
          across.cross(along).normalize()
          normal.setXYZ(k,across.x,across.y,across.z)
        }
      }
    }
    if (finish?.crack != null) {
      // Follow the outside vertices so the fissure stays on the actual
      // silhouette, including grooves, lean and throwing marks.
      const path = []
      const from = Math.max(1,finish.crack-10)
      const to = Math.min(64,finish.crack+13)
      for (let k=from;k<=to;k++) {
        const a = Math.sin(k*1.7)*.023 + (k-from)*.006
        const y = profile[extraRings+6+k][1]
        const r = radiusAt(clay,k,sector(a),false)
        const ripple = (.006*Math.sin(3*a)+.003*Math.cos(5*a))*Math.min(1,y*4)
        const radius = r*(1+ripple)
        path.push(new T.Vector3(radius*Math.sin(a)+offsets[extraRings+6+k],y+ripple*r*.65,radius*Math.cos(a)+.003))
      }
      const fissure = new T.TubeGeometry(new T.CatmullRomCurve3(path),path.length*3,.009,6,false)
      mesh.add(new T.Mesh(fissure,new T.MeshStandardMaterial({color:'#2b1917'})))
    }
    if(clay?.ink?.length || bake && clay) {
      painted ??= inkMap(T,grain,count,extraRings,segments)
      painted.update(color,clay.ink ?? [],coats)
      material.map=painted.map
    } else material.map=grain
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = true
    if (!footOnly) geometry.computeBoundingSphere()
  }
  let original, torn=false
  update(section)
  function fitParts(c,body,finish) {
    for(const child of [...mesh.children]) if (child.userData.fitting) {
      mesh.remove(child)
      child.geometry.dispose()
      child.material.dispose()
    }
    if(original && !torn) {
      geometry.index.array.set(original.array)
      geometry.index.needsUpdate=true
    }
    if (c.lid) {
      const lid=new T.Mesh(lidGeometry(c.lid),new T.MeshStandardMaterial({
        color:(finish && glazes[finish.glaze]) || body,roughness:finish?.coats ? .23 : .55,side:T.DoubleSide}))
      lid.name='Lid'
      lid.userData.fitting=true
      lid.scale.setScalar(1/(100*c.scale))
      const high=lidFit(c,finish).gap<0 ? c.lid.depth*lid.scale.x : 0
      lid.position.set(c.ringOffset(64,true),c.height+high,0)
      mesh.add(lid)
    }
    for(const p of c.parts ?? []) {
      if (p.kind==='Spout') {
        original ??= geometry.index.clone()
        bore(c,p,geometry,original)
      }
      const part=fitting(c,p,body,finish,finish && glazes[finish.glaze])
      part.userData.fitting=true
      mesh.add(part)
    }
  }
  function dispose() {
    if(painted && material.map!==painted.map) painted.map.dispose()
    if(material.map!==grain) grain.dispose()
    mesh.traverse(child=>{
      child.geometry.dispose()
      child.material.map?.dispose()
      child.material.dispose()
    })
  }
  return { mesh, update, dispose, fitParts }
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
  ctx.fillStyle = '#5d4e3d'
  ctx.fillRect(0,0,size,size)
  ctx.translate(half, half)
  for (let i = 0; i < 1800; i++) {
    const r = Math.random() * half
    const start = Math.random() * tau
    ctx.strokeStyle = i % 2 ? '#382b1d24' : '#cbbba91c'
    ctx.lineWidth = Math.random() * 2
    ctx.beginPath()
    ctx.arc(0, 0, r, start, start + Math.random() * Math.PI)
    ctx.stroke()
  }
  for (const fraction of [.36, .55, .73, .88, .965]) {
    for (const offset of [0, 3]) {
      ctx.strokeStyle = offset ? '#cbbba999' : '#382b1dcc'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, half * fraction + offset, 0, tau)
      ctx.stroke()
    }
  }
  for (let i = 0; i < 60; i++) {
    ctx.rotate(tau / 60)
    ctx.fillStyle = '#382b1daa'
    ctx.fillRect(half*.92, 0, i % 5 ? 6 : 15, 2)
  }
  // A single inlaid marker makes speed changes legible on the circular bat.
  ctx.fillStyle = '#382b1d'
  ctx.fillRect(half*.89, -9, half*.105, 18)
  ctx.fillStyle = '#c8af36'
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
  disk(1.78, 1.78, .16, -.08, '#5d4e3d')
  disk(1.78, 1.73, .06, -.19, '#382b1d')
  disk(1.56, 1.56, .11, -.275, '#382b1d')
  disk(1.62, 1.67, .21, -.435, '#5d4e3d')
  disk(1.67, 1.65, .04, -.56, '#382b1d')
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
    g.addColorStop(0,'#382b1de6')
    g.addColorStop(.58,'#382b1da6')
    g.addColorStop(.75,'#382b1d36')
    g.addColorStop(1,'#382b1d00')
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

// Export just the painted vessel. GLB and USDZ use meters with Y up, whereas
// one wheel unit is 10 cm. Printing programs expect millimeters with Z up.
export async function exportPot(clay, color, name, finish, format='glb') {
  const pot = clayMesh(clay,format==='usdz')
  const mesh = pot.mesh
  mesh.name = name
  pot.update(clay.profile, clay, color, finish)
  pot.fitParts(clay,color,finish)
  mesh.scale.setScalar(.1 * clay.scale * (finish ? .9 : 1))
  mesh.position.y=-clay.bottom*mesh.scale.y
  const scene=new T.Scene()
  scene.add(mesh)
  if(format==='stl') {
    scene.rotation.x=Math.PI/2
    scene.scale.setScalar(1000)
  }
  scene.updateMatrixWorld()
  try {
    if(format==='stl') return new STLExporter().parse(scene,{binary:true})
    if(format==='usdz') {
      // Quick Look ignores vertex colors, so give handles and spouts one color.
      for(const {geometry,material} of mesh.children) if(material.vertexColors) {
        const c=geometry.attributes.color,mean=[0,0,0]
        for(let i=0;i<c.count;i++) mean.forEach((_,k)=>{ mean[k]+=c.getComponent(i,k)/c.count })
        material.color.setRGB(...mean)
        material.vertexColors=false
      }
      return await new USDZExporter().parseAsync(scene,{quickLookCompatible:true})
    }
    return await new GLTFExporter().parseAsync(mesh, { binary:true })
  } finally {
    pot.dispose()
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
  renderer.localClippingEnabled = true
  const cutaway = [new T.Plane(new T.Vector3(0,0,-1),0)]
  let repaint = true
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label','Pottery wheel')
  document.body.append(canvas)
  let quality = 1, sustained = 0
  function resize() {
    repaint = true
    const budget = Math.sqrt(2300000/(innerWidth*innerHeight))
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.7,budget)*quality)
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
  const placeTools = modelingTools(scene)
  const wire = cuttingWire()
  scene.add(wire)
  const pot = clayMesh(clay)
  const sponge=new T.Mesh(new T.SphereGeometry(1,32,20),
    new T.MeshStandardMaterial({color:0xc8af36,roughness:.8,bumpMap:texture(128,(ctx,n)=>{
      ctx.fillStyle='#ddd'
      ctx.fillRect(0,0,n,n)
      ctx.fillStyle='#444'
      for(let i=0;i<860;i++) ctx.fillRect(Math.random()*n,Math.random()*n,2,2)
    }),bumpScale:.012}))
  scene.add(sponge)
  const cutter = loop()
  scene.add(cutter)
  // The cutaway follows the fixed section topology. Connect adjacent
  // wall bands once and stream only their positions during sculpting.
  const edges = new T.Group()
  const edgeMaterial = new T.MeshBasicMaterial({side:T.DoubleSide})
  const triangles = []
  const n = extraRings
  for (let i=0; i<n+6; i++) triangles.push(n+155,i,i+1)
  triangles.push(n+155,n+6,n+154)
  for (let i=6; i<70; i++) {
    const inner = 160-i
    triangles.push(n+i,n+i+1,n+inner, n+inner,n+i+1,n+inner-1)
  }
  for (let i=71;i<90;i++) triangles.push(n+70,n+i,n+i+1)
  for (const sign of [-1,1]) {
    const geometry = new T.BufferGeometry()
    geometry.setIndex(triangles)
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3*(clay.section.length+n)),3))
    const edge = new T.Mesh(geometry,edgeMaterial)
    edge.frustumCulled = false
    edge.scale.x = sign
    edges.add(edge)
  }
  scene.add(edges)
  const film=wheelFinish(pot.mesh,clay.profile.length)
  const guide = new T.Mesh(new T.TorusGeometry(1, .006, 8, 128),
    new T.MeshBasicMaterial({ color: '#ffda8f' }))
  guide.rotation.x = -Math.PI/2
  const tips = [-1,1].map(() => new T.Mesh(new T.SphereGeometry(.025,16,12), guide.material))
  const rests=[0x438ac4,0xffca57].map(color=>{
    const ring=new T.Mesh(new T.TorusGeometry(1,.009,6,96),new T.MeshBasicMaterial({color,depthTest:false,transparent:true,opacity:.85}))
    ring.rotation.x=-Math.PI/2
    ring.renderOrder=6
    scene.add(ring)
    return ring
  })
  const axis = new T.Mesh(new T.RingGeometry(.024,.037,36),new T.MeshBasicMaterial({color:0xfff7da,depthTest:false}))
  axis.rotation.x = -Math.PI/2
  axis.renderOrder = 5
  scene.add(axis)
  const insideGuide = guide.clone()
  scene.add(pot.mesh, guide, insideGuide, ...tips)
  if (new URLSearchParams(location.search).has('studio')) {
    new GLTFLoader().load('/studio.glb', gltf => scene.add(gltf.scene))
  }
  const ray = new T.Raycaster()
  let section, body, bands, foot, profile, marks
  let elevation = 35
  const focus=new T.Vector3()
  let workSample
  let halves
  let height = clay.height
  return {
    canvas,
    ghost:ghost(camera),
    cabinet(output,entries,columns) {
      return cabinet(output,entries,columns,clayMesh,(stage,cam,width,height,target)=>{
        const w=canvas.width,h=canvas.height
        const scale=Math.min(w/width,h/height)
        cam.left=-w/scale/2
        cam.right=-cam.left
        cam.top=h/scale/2
        cam.bottom=-cam.top
        cam.updateProjectionMatrix()
        renderer.render(stage,cam)
        repaint=true
        const a=Math.round(width*scale),b=Math.round(height*scale)
        if(target.width!==a || target.height!==b) {
          target.width=a
          target.height=b
        }
        const ctx=target.getContext('2d')
        ctx.clearRect(0,0,a,b)
        ctx.drawImage(canvas,(w-a)/2,(h-b)/2,a,b,0,0,a,b)
      })
    },
    lidModel(color,output,diameter) {
      const stage=new T.Scene(), wheel=makeWheel(stage)
      stage.add(key.clone(),rim.clone(),new T.HemisphereLight(0xfff5eb,0x9e7864,1.3))
      const clay=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({color,side:T.DoubleSide}))
      wheel.add(clay)
      const ctx=output.getContext('2d')
      const camera=new T.PerspectiveCamera(32,1,.01,60)
      camera.position.set(0,2.55,4.55)
      camera.lookAt(0,.15,0)
      let last
      return {draw(l,offset,spin) {
        const stamp=JSON.stringify(l)
        if (stamp!==last) {
          last=stamp
          clay.geometry.dispose()
          clay.geometry=lidGeometry(l)
        }
        const scale=Math.min(.017,2.8/(diameter+44))
        clay.scale.setScalar(scale)
        clay.position.set(offset*.28,l.depth*scale,0)
        wheel.rotation.y=spin
        const w=canvas.width,h=canvas.height,a=output.width/output.height
        const size=Math.min(w/a,h)
        camera.aspect=w/h
        camera.zoom=size/h
        camera.updateProjectionMatrix()
        renderer.render(stage,camera)
        repaint=true
        ctx.clearRect(0,0,output.width,output.height)
        ctx.drawImage(canvas,(w-size*a)/2,(h-size)/2,size*a,size,0,0,output.width,output.height)
      },dispose() {
        stage.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})
      }}
    },
    pourModel(piece,color,finish) {
      const model=clayMesh(piece)
      model.update(piece.profile,piece,color,finish)
      model.fitParts(piece,color,finish)
      const lid=model.mesh.getObjectByName('Lid') ?? new T.Mesh(new T.CylinderGeometry(piece.section[70][0],piece.section[70][0],.055,64),
        new T.MeshStandardMaterial({color:0x5d4e3d}))
      if (!piece.lid) {
        lid.position.set(piece.ringOffset(64),piece.height,0)
        model.mesh.add(lid)
      }
      const seat=lid.position.clone()
      const pivot=(piece.height+piece.bottom)/2
      model.mesh.position.y=-pivot
      const group=new T.Group()
      group.add(model.mesh)
      const preview=new T.Scene()
      preview.add(group,key.clone(),rim.clone(),new T.HemisphereLight(0xfff5eb,0x9e7864,1.3))
      const box=new T.Box3().setFromObject(group,true)
      const radius=1.04*Math.hypot(Math.max(-box.min.x,box.max.x),Math.max(-box.min.y,box.max.y))
      const image=document.createElement('canvas')
      image.width=image.height=640
      const ctx=image.getContext('2d')
      let last
      return {radius,dispose:model.dispose,render(angle,fall=0) {
        const frame=angle+':'+Math.min(1,fall)
        if (last===frame) return image
        last=frame
        lid.position.copy(seat)
        lid.visible=fall<1
        lid.rotation.z=-fall*4
        if (fall && lidFit(piece,finish).label==='Too small') {
          lid.position.y-=Math.min(piece.actualHeight*.55,fall*fall*30)
          lid.rotation.z=0
        } else if (fall) {
          // Gravity acts down in world space, independent of pot rotation.
          const down=4.905*fall*fall/(.09*piece.scale)
          lid.position.x+=down*Math.sin(angle)+fall*1.6
          lid.position.y+=fall*2-down*Math.cos(angle)
        }
        group.rotation.z=-angle
        const size=Math.min(canvas.width,canvas.height)
        const w=radius*canvas.width/size,h=radius*canvas.height/size
        const camera=new T.OrthographicCamera(-w,w,h,-h,.01,60)
        camera.position.z=10
        renderer.render(preview,camera)
        repaint=true
        ctx.clearRect(0,0,640,640)
        ctx.drawImage(canvas,(canvas.width-size)/2,(canvas.height-size)/2,size,size,0,0,640,640)
        return image
      }}
    },
    endWorkbench() {
      workSample?.dispose()
      workSample=null
    },
    previewGlaze(piece, color, finish, elevation, output, dipping=false, work=null) {
      const preview = new T.Scene()
      let camera = new T.PerspectiveCamera(32,canvas.width/canvas.height,.01,60)
      const sample = work && workSample || clayMesh(piece)
      try {
        if (!work || !workSample) sample.update(piece.profile,piece,color,finish)
        if (work) workSample=sample
        sample.fitParts(piece,color,finish)
        if (work) sample.mesh.getObjectByName(work.kind).position.x=work.shift
        sample.mesh.rotation.y=work?.angle ?? 0
        sample.mesh.updateMatrixWorld()
        preview.add(sample.mesh,key.clone(),rim.clone(),new T.HemisphereLight(0xfff5eb,0x9e7864,1.3))
        const sphere = piece.parts?.length ? new T.Box3().setFromObject(sample.mesh,true).getBoundingSphere(new T.Sphere()) : sample.mesh.geometry.boundingSphere
        const distance = sphere.radius*4.2*Math.max(1,1/camera.aspect)
        const theta = T.MathUtils.degToRad(elevation)
        camera.position.set(sphere.center.x,sphere.center.y+Math.sin(theta)*distance,sphere.center.z+Math.cos(theta)*distance)
        camera.lookAt(sphere.center)
        // A side-on orthographic view maps immersion directly to the
        // measured height of this pot, including the trimmed foot.
        let fraction
        if (dipping) {
          const span = Math.max(2.22*piece.actualHeight,2.12*(sphere.radius+Math.abs(sphere.center.x)))
          const half=span/2, aspect=canvas.width/canvas.height
          const w=half*Math.max(1,aspect), h=half*Math.max(1,1/aspect)
          camera=new T.OrthographicCamera(-w,w,h,-h,.01,60)
          camera.position.set(0,(piece.bottom+piece.height)/2,10)
          fraction=piece.actualHeight/span
        }
        repaint = true
        renderer.render(preview,camera)
        const ctx = output.getContext('2d')
        const size = Math.min(canvas.width,canvas.height)
        ctx.fillStyle = '#f3e9d2'
        if (dipping) ctx.clearRect(0,0,output.width,output.height)
        else ctx.fillRect(0,0,output.width,output.height)
        ctx.drawImage(canvas,(canvas.width-size)/2,(canvas.height-size)/2,size,size,0,0,output.width,output.height)
        if(work) return work.sites.map(([x,y])=>{
          const point=new T.Vector3(x,y,0).applyMatrix4(sample.mesh.matrixWorld).project(camera)
          return [(1+point.x*canvas.width/size)*output.width/2,(1-point.y*canvas.height/size)*output.height/2]
        })
        return fraction
      } finally {
        if (!work) sample.dispose()
      }
    },
    adapt(fps) {
      // Require several consecutive samples before resizing the drawing
      // buffer. CSS, controls and the exported geometry stay full resolution.
      if (fps < 43) sustained = Math.min(sustained,0)-1
      else if (fps >= 57) sustained = Math.max(sustained,0)+1
      else sustained = 0
      const next = sustained<=-3 ? Math.max(.7,quality-.15) :
        sustained>=10 ? Math.min(1,quality+.15) : quality
      if (quality === next) return
      quality = next
      sustained = 0
      resize()
    },
    animate: fn => renderer.setAnimationLoop(fn),
    color: value => { body = value; section = null },
    hit(x, y) {
      ray.setFromCamera(new T.Vector2(2*x/innerWidth-1, 1-2*y/innerHeight), camera)
      const hit=ray.intersectObject(pot.mesh).find(h=>!edges.visible || h.point.z<=0)
      if (!hit) return
      // Lathe UVs identify the actual material under the pointer, including
      // the near and far faces of the opening and the angular seam.
      const rows=pot.mesh.geometry.attributes.position.count/(sectors+1)
      const row=hit.uv.y*(rows-1)-extraRings
      hit.point.surface={angle:hit.uv.x*tau,band:bandIndex(row),inside:row>80}
      hit.point.y-=pot.mesh.position.y
      return hit.point.divideScalar(pot.mesh.scale.x)
    },
    draw(clay, dt, pressure, angleDegrees, moisture, rotation, warning, cut, surface, tool, input, pigment, paused, azimuth, hands, contacts, lessonHeight=0, waterAction, zoom=1) {
      if (paused && !repaint && !waterAction && !sponge.visible) return rotation
      repaint = !paused
      const decor = [clay.paint,clay.innerPaint,clay.outerPattern,clay.innerPattern]
      if (marks!==clay.marks || clay.section !== section || decor.some((row,j)=>row.some((v,i)=>v!==bands[j][i]))) {
        bands = decor.map(row=>row.slice())
        marks=clay.marks
        section = clay.section
        foot = clay.foot
        profile = clay.profile
        pot.update(profile, clay, body)
      } else if (foot !== clay.foot) {
        foot = clay.foot
        profile = clay.profile
        pot.update(profile, clay, body, null, true)
      }
      const slice = surface === 'Inside' && angleDegrees < 65 && !cut && !clay.failure && clay.open === 1
      edges.visible = slice
      // Intersect each displaced ring with the front clipping plane.
      if (slice) {
        edgeMaterial.color.set(body)
        for (const edge of edges.children) {
          const vertices = edge.geometry.attributes.position
          for (let j=0; j<vertices.count; j++) {
            const offset = clay.sectionOffset(Math.max(0,j-n))
            const band=bandIndex(j-n)
            const a=sector(edge.scale.x*Math.PI/2-rotation)
            const radius=band>0 && band<64 ? radiusAt(clay,band,a,j-n>80) : profile[j][0]
            const half = Math.sqrt(Math.max(0,radius**2-(offset*Math.sin(rotation))**2))
            vertices.setXYZ(j,half + edge.scale.x*offset*Math.cos(rotation),clay.underside[j]?.[a] ?? profile[j][1],0)
          }
          vertices.needsUpdate = true
        }
      }
      edges.scale.setScalar(clay.scale)
      edges.position.y=-clay.bottom*clay.scale
      pot.mesh.material.clippingPlanes = guide.material.clippingPlanes = slice ? cutaway : null
      const scale = clay.scale
      pot.mesh.scale.setScalar(scale)
      const orbit = clay.open===0 ? scale*clay.eccentricity : scale*(clay.mountOffset || 0)
      pot.mesh.position.x = orbit*Math.cos(rotation)
      pot.mesh.position.z = -orbit*Math.sin(rotation)
      wheel.userData.contactShadow.scale.setScalar(scale)
      wheel.userData.contactShadow.position.x = scale*clay.ringOffset(0)
      height = T.MathUtils.damp(height, clay.height * scale, 9, dt)
      film(clay,paused?0:dt,moisture,cut?0:pressure,cut?null:hands,contacts,clay.open<1?'Hands':tool)
      const framing=Math.max(height,lessonHeight)
      const t = T.MathUtils.clamp((framing - 1) / 1.8, 0, 1)
      const trim = cut?.trim
      const turn = trim ? T.MathUtils.smoothstep(trim.flip,0,1) : 0
      elevation = T.MathUtils.damp(elevation, T.MathUtils.lerp(angleDegrees,62,turn), 10, dt)
      const angle = T.MathUtils.degToRad(elevation)
      const normalDistance = (8.6 + 2.65*t + 2.6*Math.max(0,height-2.8) + Math.max(0, Math.sin(angle)-.55)*2.6) * Math.max(1, (cut ? 1.68 : 1.85) / camera.aspect)
      const distance = T.MathUtils.lerp(normalDistance,6.4*Math.max(.75,scale)*Math.max(1,1.68/camera.aspect),turn)
      const target = T.MathUtils.lerp(.56*Math.max(framing,1)-.58,height-.42*scale,turn)
      // Keep pointer painting stable. Only reframe when zooming or
      // steering the brush, never while a pen traces the surface.
      if(zoom>1 && (camera.zoom!==zoom || input.across || input.lift)) {
        const inside=surface==='Inside'
        const theta=inside ? Math.PI-azimuth : azimuth
        const b=Math.round(clay.hand*64)
        const radius=radiusAt(clay,b,sector(theta-rotation),inside)
        const offset=clay.ringOffset(b,inside)
        focus.set(radius*Math.sin(theta)+offset*Math.cos(rotation),
          clay.contact.y-clay.bottom,radius*Math.cos(theta)-offset*Math.sin(rotation)).multiplyScalar(scale)
      }
      if(camera.zoom!==zoom) {
        camera.zoom=zoom
        camera.updateProjectionMatrix()
      }
      const blend=1-1/zoom
      const x=blend*focus.x, z=blend*focus.z
      const aim=T.MathUtils.lerp(target,focus.y,blend)
      camera.position.set(x,aim+Math.sin(angle)*distance,z+Math.cos(angle)*distance)
      camera.lookAt(x,aim,z)
      const {r, y, gauge, offset = 0} = clay.contact
      const opening = clay.open < 1
      const ring = scale * (opening ? r : surface === 'Inside' ? (r-gauge)*.985 : r*1.014)
      const innerOffset = offset-clay.wallVariation(gauge)
      const guideOffset = surface === 'Inside' ? innerOffset : offset
      const dx = scale * guideOffset * Math.cos(rotation)
      const dz = -scale * guideOffset * Math.sin(rotation)
      guide.position.set(dx, scale * (opening ? y + .009 : y), dz)
      guide.scale.set(ring, ring, 1)
      insideGuide.visible = !surface && !opening && (clay.form === 'Bowl' || clay.form === 'Plate' || elevation > 45)
      const inner = (r - gauge) * scale * .985
      insideGuide.position.set(scale*innerOffset*Math.cos(rotation), (y + .009) * scale, -scale*innerOffset*Math.sin(rotation))
      insideGuide.scale.set(inner, inner, 1)
      axis.visible = clay.open === 0 || !!clay.mountOffset
      axis.position.y = (clay.height+.02)*scale
      guide.material.color.set(clay.open===0 && !clay.eccentricity ? '#8dffb3' : warning ? '#ff6847' : moisture<.25 ? '#ff942d' : moisture>.74 ? '#82e9f6' : pressure ? '#fffcea' : '#c8af36')
      const hover = clay.open===0 ? .12*scale : .035*scale
      tips[0].position.set(dx-ring-hover*(1-input.left),guide.position.y,dz)
      tips[1].position.set(dx+ring+hover*(1-input.right),guide.position.y,dz)
      tips[0].scale.setScalar(1+.65*input.left)
      tips[1].scale.setScalar(1+.65*input.right)
      wheel.rotation.y = rotation
      pot.mesh.rotation.set(turn*Math.PI, rotation, 0, 'YXZ')
      if (!cut?.pair && halves) {
        for (const part of halves) {
          scene.remove(part.mesh)
          part.dispose()
        }
        halves=null
      }
      pot.mesh.visible=!cut?.pair
      if (cut?.pair) {
        halves ??= cut.pair.map(piece=>{
          const part=clayMesh(piece)
          part.update(piece.profile,piece,body)
          part.mesh.scale.setScalar(scale)
          part.mesh.rotation.y=rotation
          scene.add(part.mesh)
          return part
        })
        halves[0].mesh.position.y=-clay.bottom*scale
        halves[1].mesh.position.y=(cut.height-clay.bottom-.16+.46*cut.lift)*scale
      }
      wire.visible = !!cut && cut.progress < 1
      if (cut) {
        const reach=cut.split ? Math.max(1.05,...clay.section.map(([r])=>r+.24))*scale : scale+.16
        wire.scale.x=Math.max(1,reach/1.5)
        wire.position.set(0,(cut.height-clay.bottom)*scale,(cut.progress*2-1)*reach)
        insideGuide.visible = false
      }
      guide.visible = tips[0].visible = tips[1].visible = !cut && !clay.failure
      pot.mesh.position.y = (cut ? .11 * cut.lift : 0)-clay.bottom*scale
      placeTools(clay,rotation,cut,tool,input,pigment,surface,angleDegrees,azimuth,zoom)
      if (!cut && tool!=='Hands' && !opening) guide.visible=tips[0].visible=tips[1].visible=false
      rests.forEach((ring,i)=>{
        ring.visible=!!hands && !cut && !clay.failure
        if (!ring.visible) return
        guide.visible=tips[0].visible=tips[1].visible=false
        const b=Math.round(64*(i ? hands.outside : hands.inside))
        const [r,y]=clay.section[i ? 6+b : 154-b]
        const shift=scale*clay.ringOffset(b,!i)
        ring.position.set(shift*Math.cos(rotation),y*scale,-shift*Math.sin(rotation))
        ring.scale.setScalar(scale*r)
        const hand=i ? contacts?.right : contacts?.left
        ring.material.color.setHex(hand?.thin ? 0xef4528 : i ? 0xffca57 : 0x438ac4)
        ring.material.opacity=.48+.52*(i ? input.right : input.left)
      })
      if (cut?.split && !cut.pair) {
        const i=clay.section.findIndex((p,j)=>j>6 && p[1]>=cut.height)
        const [r,y]=clay.section[i-1], [s,z]=clay.section[i]
        const f=(cut.height-y)/(z-y)
        const radius=(r+(s-r)*f+.012)*scale
        const shift=clay.ringOffset(i-6)*scale
        guide.visible=true
        guide.scale.set(radius,radius,1.8)
        guide.position.set(shift*Math.cos(rotation),wire.position.y,-shift*Math.sin(rotation))
        guide.material.color.set(cut.locked ? '#8dffb3' : '#fff2ac')
      }
      cutter.visible = !!trim?.ready
      if (trim) {
        // Lift above the wheel while rotating about the vessel midpoint.
        const h = scale*clay.height
        const arc = Math.sin(turn*Math.PI)
        const shift = turn*scale*(trim.offset-clay.ringOffset(0))
        pot.mesh.position.y = (.11-clay.bottom*scale)*(1-turn)+h*(1-Math.cos(turn*Math.PI))/2+1.52*scale*arc
        pot.mesh.position.x = shift*Math.cos(rotation)-h*arc*Math.sin(rotation)/2
        pot.mesh.position.z = -shift*Math.sin(rotation)-h*arc*Math.cos(rotation)/2
        if (turn===1) {
          const x = trim.offset*scale*Math.cos(rotation)
          const z = -trim.offset*scale*Math.sin(rotation)
          const y = h-trim.depth*scale
          const radius = (trim.offset ? trim.limit : Math.max(.012,trim.radius))*scale
          axis.visible = !trim.ready
          axis.position.y = h+.015
          guide.visible = !trim.ready
          guide.scale.set(radius,radius,1)
          guide.position.set(x,trim.offset ? h+.012 : y+.012,z)
          guide.material.color.set(trim.floorMM<3 ? '#ff522c' : '#ffdd8d')
          cutter.position.set(radius*Math.cos(trim.angle),y+.025+.12*(1-trim.pressure),radius*Math.sin(trim.angle))
          cutter.rotation.set(Math.PI/2,-trim.angle,.70,'YZX')
          cutter.scale.setScalar(.78*scale)
        }
      }
      sponge.visible=!!waterAction?.touching
      if (sponge.visible) {
        const t=performance.now()*.005
        const b=Math.round(32+25*Math.sin(t))
        const [radius,y]=clay.section[6+b]
        const a=.68+.25*Math.cos(t)
        const orbit=clay.open===0?clay.eccentricity:clay.ringOffset(b)
        sponge.position.set(scale*(orbit*Math.cos(rotation)+(radius+.065)*Math.sin(a)),scale*y,
          scale*((radius+.065)*Math.cos(a)-orbit*Math.sin(rotation)))
        sponge.scale.set(.21*scale,.18*scale,.115*scale)
        sponge.rotation.y=a
        sponge.material.color.set(waterAction.action==='absorb'?0xffbf4c:0xce8e32)
      }
      renderer.render(scene,camera)
      return wheel.rotation.y
    }
  }
}
