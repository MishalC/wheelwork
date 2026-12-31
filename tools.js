import * as T from 'three'

const material = (color,roughness=.5,metalness=0) => new T.MeshStandardMaterial({color,roughness,metalness})
function add(parent,geometry,surface,x=0,y=0,z=0) {
  const part = new T.Mesh(geometry,surface)
  part.position.set(x,y,z)
  parent.add(part)
  return part
}
function oval(parent,surface,x,y,z,a,b,c) {
  const mesh = add(parent,new T.SphereGeometry(1,24,16),surface,x,y,z)
  mesh.scale.set(a,b,c)
  return mesh
}
function shaft(parent,surface,start,end,a,b=a) {
  const mesh = add(parent,new T.CylinderGeometry(b,a,end-start,24),surface,(start+end)/2)
  mesh.rotation.z = -Math.PI/2
  return mesh
}

function hand() {
  const group = new T.Group()
  const skin = material('#bd7854',.62)
  const nails = material('#de9b79',.48)
  const cotton = material('#365956',.95)
  // Dorsal side faces up. The fingertips are the local origin.
  oval(group,skin,.81,.06,0,.46,.166,.36)
  oval(group,skin,1.14,.055,0,.32,.144,.24)
  shaft(group,cotton,1.15,1.48,.225,.254).scale.z = 1.17
  shaft(group,material('#5a7a72'),1.14,1.23,.244,.244).scale.z = 1.16
  const lengths = [.08,.01,.06,.17]
  for (let f=0; f<4; f++) {
    const end = lengths[f]
    const z = (f-1.5)*.155
    const width = f===3 ? .066 : .078
    const path = [[end+width,0,z*1.05],[.28+end*.6,.078,z],[.53,.10,z],[.73,.083,z*.85]]
    const curve = new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)))
    add(group,new T.TubeGeometry(curve,16,width,12),skin)
    oval(group,skin,end+width,0,z*1.05,width,width,width)
    oval(group,skin,.54,.10,z,width*1.5,width*1.12,width*1.08)
    oval(group,nails,end+.108,width*.98,z*1.05,.068,.012,width*.67).rotation.z = .32
  }
  const thumb = new T.CatmullRomCurve3([[.94,.025,-.13],[.76,.01,-.32],[.56,-.02,-.413],[.368,-.068,-.395]].map(p=>new T.Vector3(...p)))
  add(group,new T.TubeGeometry(thumb,20,.102,16),skin)
  oval(group,skin,.368,-.068,-.395,.102,.102,.102)
  oval(group,nails,.387,.022,-.409,.07,.015,.064).rotation.z = .22
  return group
}

function woodenRib() {
  const group = new T.Group()
  const shape = new T.Shape()
  shape.moveTo(0,-.28)
  shape.bezierCurveTo(.04,-.45,.38,-.36,.46,-.15)
  shape.bezierCurveTo(.62,.22,.29,.50,.035,.37)
  shape.quadraticCurveTo(-.03,.34,0,-.28)
  const thumbHole = new T.Path()
  thumbHole.absarc(.26,.065,.078,0,2*Math.PI)
  shape.holes.push(thumbHole)
  add(group,new T.ExtrudeGeometry(shape,{depth:.055,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),
    material('#d29a55',.56),0,0,-.03)
  group.rotation.y = -.35
  return group
}

function brush() {
  const group = new T.Group()
  shaft(group,material('#244a49'),.38,1.33,.056,.032)
  shaft(group,material('#bd9652',.25,.54),.21,.45,.072,.06)
  const hair = material('#773f28')
  shaft(group,hair,.046,.21,.035,.074)
  group.tip = material('#254d95',.28)
  oval(group,group.tip,.059,0,0,.079,.054,.054)
  return group
}

function loop() {
  const group = new T.Group()
  shaft(group,material('#93532e'),.37,1.22,.079,.068)
  const steel = material('#dad6c5',.23,.7)
  shaft(group,steel,.26,.42,.054,.079)
  const wire = new T.CatmullRomCurve3([[.32,-.028],[.10,-.105],[0,-.06],[0,.06],[.10,.105],[.32,.028]].map(([x,y])=>new T.Vector3(x,y,0)))
  add(group,new T.TubeGeometry(wire,36,.014,10),steel)
  return group
}

export function modelingTools(scene) {
  const outside = hand(), inside = hand()
  const implementsByName = {Rib:woodenRib(),Brush:brush(),Carve:loop()}
  const holder = new T.Group()
  holder.add(...Object.values(implementsByName))
  scene.add(outside,inside,holder)
  return function place(clay,rotation,cut,tool,input,pigment,side,elevation) {
    const {r,y,gauge,offset} = clay.contact
    const scale = clay.scale
    const opening = clay.open<1
    const centered = clay.open===0 && clay.eccentricity===0
    const visible = !cut && !clay.failure
    const hands = opening || tool==='Hands'
    outside.visible = inside.visible = visible && hands
    holder.visible = visible && !hands
    if (!visible) return
    const cosine = Math.cos(rotation), sine = Math.sin(rotation)
    const inner = offset-clay.wallVariation(gauge)
    const size = Math.min(1,scale)*.77
    if (hands) {
      const brace = clay.open===0
      const radius = brace ? .91 : opening ? .93 : r
      const axis = opening ? clay.eccentricity*(1-.6*clay.open) : offset
      const height = opening ? .49 : y
      const gap = .18*(1-input.left)
      outside.scale.set(-size,size,size)
      const lateral = Math.cos(.72), forward = Math.sin(.72)
      outside.position.set((axis*cosine-radius*lateral)*scale-gap,height*scale,(radius*forward-axis*sine)*scale)
      outside.rotation.set(.28,.86,-.29,'YXZ')
      if (brace && (!centered || input.left)) {
        inside.scale.setScalar(size)
        inside.rotation.set(.28,-.86,.29,'YXZ')
        inside.position.set((axis*cosine+radius*lateral)*scale+.18*(1-input.right),height*scale,(radius*forward-axis*sine)*scale)
      } else {
        // Reach down through the opening with the index finger.
        const reach = Math.min(size*.78,Math.max(.36,(r-gauge)*scale*1.55))
        inside.scale.setScalar(reach)
        inside.rotation.set(-.32,-.12,1.20)
        const contact = opening ? 0 : inner*cosine-(r-gauge)*lateral+.085*reach/scale
        inside.position.set(contact*scale,y*scale+.19*(1-input.right),(opening ? 0 : (r-gauge)*forward-inner*sine)*scale)
      }
      return
    }
    for (const [name,object] of Object.entries(implementsByName)) object.visible = name===tool
    implementsByName.Brush.tip.color.set(pigment)
    const internal = side==='Inside'
    const center = internal ? inner : offset
    const radius = internal ? r-gauge : r
    const pressure = Math.max(input.left,input.right)
    const gap = .12*(1-pressure)*(internal ? -1 : 1)
    const cutaway = internal && elevation<65
    const theta = internal ? (cutaway ? -.95 : -.32) : .69
    const distance = scale*radius + gap
    holder.position.set(center*scale*cosine+Math.cos(theta)*distance,
      y*scale,-center*scale*sine+Math.sin(theta)*distance)
    holder.scale.setScalar(size*(internal ? .96 : 1.06))
    // Point the handle out of the cavity and toward the viewer.
    const pitch = tool==='Rib' ? .12 : .46-.18*pressure
    holder.rotation.set(0,internal ? Math.PI-theta : -theta,internal && !cutaway ? 1.02 : pitch,'YXZ')
  }
}
