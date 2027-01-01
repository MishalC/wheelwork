import { radiusAt, sector } from './surface.js'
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
    material('#c8af36',.56),0,0,-.03)
  group.rotation.y = -.35
  return group
}

function brush() {
  const group = new T.Group()
  shaft(group,material('#264653'),.38,1.33,.056,.032)
  shaft(group,material('#bd9652',.25,.54),.21,.45,.072,.06)
  const hair = material('#382b1d')
  shaft(group,hair,.046,.21,.035,.074)
  group.tip = material('#254d95',.28)
  oval(group,group.tip,.059,0,0,.079,.054,.054)
  return group
}

export function loop() {
  const group = new T.Group()
  shaft(group,material('#5d4e3d'),.37,1.22,.079,.068)
  const steel = material('#dad6c5',.23,.7)
  shaft(group,steel,.26,.42,.054,.079)
  const wire = new T.CatmullRomCurve3([[.32,-.028],[.10,-.105],[0,-.06],[0,.06],[.10,.105],[.32,.028]].map(([x,y])=>new T.Vector3(x,y,0)))
  add(group,new T.TubeGeometry(wire,36,.014,10),steel)
  return group
}

export function modelingTools(scene) {
  const implementsByName = {Rib:woodenRib(),Brush:brush(),Carve:loop()}
  const holder = new T.Group()
  holder.add(...Object.values(implementsByName))
  scene.add(holder)
  return function place(clay,rotation,cut,tool,input,pigment,side,elevation,azimuth,zoom=1) {
    holder.visible = !cut && !clay.failure && clay.open===1 && tool!=='Hands'
    if (!holder.visible) return
    if(tool==='Pinch') holder.visible=false
    if(!(tool in implementsByName)) tool='Carve'
    const {r,y,gauge,offset} = clay.contact
    const scale = clay.scale
    const cosine = Math.cos(rotation), sine = Math.sin(rotation)
    const inner = offset-clay.wallVariation(gauge)
    const size = Math.min(1,scale)*.77/Math.sqrt(zoom)
    for (const [name,object] of Object.entries(implementsByName)) object.visible = name===tool
    implementsByName.Brush.tip.color.set(pigment)
    const internal = side==='Inside'
    const center = internal ? inner : offset
    const world=internal ? Math.PI-azimuth : azimuth
    const radius=radiusAt(clay,Math.round(clay.hand*64),sector(world-rotation),internal)
    const pressure = Math.max(input.left,input.right)
    const gap = .12/zoom*(1-pressure)*(internal ? -1 : 1)
    const cutaway = internal && elevation<65
    const theta = Math.PI/2-world
    const distance = scale*radius + gap
    holder.position.set(center*scale*cosine+Math.cos(theta)*distance,
      y*scale,-center*scale*sine+Math.sin(theta)*distance)
    holder.scale.setScalar(size*(internal ? .96 : 1.06))
    // Point the handle out of the cavity and toward the viewer.
    const pitch = tool==='Rib' ? .12 : .46-.18*pressure
    holder.rotation.set(0,internal ? Math.PI-theta : -theta,internal && !cutaway ? 1.02 : pitch,'YXZ')
  }
}
