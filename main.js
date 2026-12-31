import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
const scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.1,60)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
document.body.append(renderer.domElement)
camera.position.set(0,3.55,8.7)
camera.lookAt(0,.67,0)
onresize=()=>{
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 renderer.setSize(innerWidth,innerHeight)
 camera.aspect=innerWidth/innerHeight
 camera.updateProjectionMatrix()
}
onresize()
scene.add(new T.HemisphereLight(0xfff5df,0x654537,1.6))
const key=new T.DirectionalLight(0xffe4c4,3)
key.position.set(-3,5,3)
scene.add(key)
function mesh(geometry,color){
 const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.66}))
 scene.add(m)
 return m
}
const wheel=mesh(new T.CylinderGeometry(1.78,1.72,.24,96),0xb78557)
wheel.position.y=-.12
const mark=mesh(new T.BoxGeometry(.05,.07,.025),0xffdfae)
wheel.add(mark)
mark.position.set(0,0,1.77)
const pot=mesh(new T.BufferGeometry(),0xb96340)
pot.material.side=T.DoubleSide
const guide=mesh(new T.TorusGeometry(1,.009,8,96),0xffdc86)
guide.material.emissive.set(0xbd7922)
guide.rotation.x=Math.PI/2
if(location.search.includes('studio'))new GLTFLoader().load('/studio.glb',g=>scene.add(g.scene))
let radius,h=24
function rebuild(){
 const p=[new T.Vector2(0,0)]
 radius.forEach((r,i)=>p.push(new T.Vector2(r,i/24)))
 for(let i=48;i>=4;i--)p.push(new T.Vector2(radius[i]-.095,i/24))
 p.push(new T.Vector2(0,4/24))
 pot.geometry.dispose()
 pot.geometry=new T.LatheGeometry(p,96)
}
function reset(){
 radius=Array.from({length:49},(_,i)=>.67+.29*Math.sin(i*Math.PI/41)-.12*Math.sin(i*Math.PI/21))
 rebuild()
}
reset()
const keys=new Set()
onkeydown=e=>{keys.add(e.code);if(e.code==='KeyR'&&!e.repeat)restart()}
onkeyup=e=>keys.delete(e.code)
const statusLine=document.querySelector('#status')
let hid,busy=false,last=-1
async function resistance(force){
 if(!hid?.opened||busy||force===last)return
 busy=true
 try{
  const bytes=new Uint8Array(47)
  bytes[0]=12
  for(const offset of [10,21]){
   bytes[offset]=force?1:5
   bytes[offset+1]=40
   bytes[offset+2]=force
  }
  await hid.sendReport(2,bytes)
  last=force
 }catch{statusLine.textContent='USB output failed · unplug controller to reset';hid=null}
 finally{busy=false}
}
document.querySelector('#usb').onclick=async()=>{
 try{
  if(hid?.opened){await resistance(0);await hid.close();hid=null;statusLine.textContent='Resistance off';return}
  const [d]=await navigator.hid.requestDevice({filters:[{vendorId:0x054c,productId:0x0ce6}]})
  if(!d)return
  if(!d.collections.some(c=>c.outputReports.some(r=>r.reportId===2)))throw Error()
  await d.open()
  hid=d
  last=-1
  statusLine.textContent='USB enabled · click again to turn off'
 }catch{statusLine.textContent='Use Chrome or Edge with a wired standard DualSense'}
}
onblur=()=>{keys.clear();resistance(0)}
onpagehide=()=>resistance(0)
let prev=0,pulse=0,held=false
const clamp=T.MathUtils.clamp
renderer.setAnimationLoop(t=>{
 const dt=Math.min(.05,(t-prev)/1000)
 prev=t
 const pad=document.hasFocus()&&Array.from(navigator.getGamepads?.()||[]).find(p=>p?.mapping==='standard')
 const axis=pad?.axes?.[1]||0
 h=clamp(h+dt*25*(Number(keys.has('KeyW'))-Number(keys.has('KeyS'))-(Math.abs(axis)>.13?axis:0)),1,48)
 const down=pad?.buttons?.[3]?.pressed
 if(down&&!held)restart()
 held=down
 if(drag) h=drag.h
 const pressure=drag?drag.force:Math.max(+keys.has('KeyD'),pad?.buttons?.[7]?.value||0)-Math.max(+keys.has('KeyA'),pad?.buttons?.[6]?.value||0)
 const a=Math.abs(pressure)
 if(a>.04&&!pressing) remember()
 pressing=a>.04
 if(a>.04){
  for(let i=1;i<=48;i++)radius[i]=clamp(radius[i]+pressure*dt*.53*Math.exp(-((i-h)**2)/28),.27,1.46)
  rebuild()
  if(t>pulse&&pad?.vibrationActuator?.playEffect){
   pulse=t+95
   pad.vibrationActuator.playEffect('dual-rumble',{duration:100,strongMagnitude:.18*a,weakMagnitude:.45*a}).catch(()=>{})
  }
 }
 resistance(document.hasFocus()&&a>.04?Math.round(45+70*a):0)
 guide.position.y=h/24
 const r=radius[Math.round(h)]
 guide.scale.setScalar(r+.02)
 wheel.rotation.y+=dt*2
 info.textContent=pad?'DualSense / Gamepad':'Mouse & keyboard'
 meter.textContent=Math.round(h/48*100)+'%'
 bar.style.width=Math.round(a*100)+'%'
 renderer.render(scene,camera)
})

let drag=null,pressing=false
const strokes=[]
function remember(){strokes.push(radius.slice());if(strokes.length>60)strokes.shift()}
function restart(){remember();reset()}
function undoStroke(){if(strokes.length){radius=strokes.pop();rebuild()}}
document.querySelector('#undo').onclick=undoStroke
document.querySelector('#reset').onclick=restart
addEventListener('keydown',e=>{if(e.code==='KeyZ')undoStroke()})
const canvas=renderer.domElement, ray=new T.Raycaster()
canvas.onpointerdown=e=>{
 ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera)
 const hit=ray.intersectObject(pot)[0]
 if(!hit)return
 canvas.setPointerCapture(e.pointerId)
 drag={x:e.clientX,h:clamp(hit.point.y*24,1,48),force:0,side:hit.point.x<0?-1:1}
}
canvas.onpointermove=e=>{if(drag)drag.force=clamp((e.clientX-drag.x)*drag.side/60,-1,1)}
canvas.onlostpointercapture=canvas.onpointerup=()=>drag=null
addEventListener('blur',()=>drag=null)
for(const [name,color] of Object.entries({Terracotta:'#b96340',Porcelain:'#ebdeca',Celadon:'#749888',Basalt:'#433d3b'})){
 const btn=document.createElement('button')
 btn.title=name
 btn.style.background=color
 colors.append(btn)
 btn.onclick=()=>{
 colors.querySelector('.selected')?.classList.remove('selected')
 btn.className='selected'
 material.textContent=name
 pot.material.color.set(color)
 }
 if(name==='Terracotta')btn.click()
}
for(let i=1;i<=8;i++){
 const line=mesh(new T.TorusGeometry(.65+i*.135,.006,6,96),0x84502e)
 line.rotation.x=Math.PI/2
 line.position.y=.002
 wheel.add(line)
 line.position.y=.122
}
const base=mesh(new T.CylinderGeometry(1.56,1.62,.32,96),0x493e36)
base.position.y=-.4
const tex=document.createElement('canvas')
tex.width=tex.height=256
const ctx=tex.getContext('2d'),grad=ctx.createRadialGradient(128,128,0,128,128,128)
grad.addColorStop(0,'#371d10cc')
grad.addColorStop(.58,'#371d1088')
grad.addColorStop(1,'#371d1000')
ctx.fillStyle=grad
ctx.fillRect(0,0,256,256)
for(const [size,y] of [[5,-.56],[2.1,.01]]){
 const shadow=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({map:new T.CanvasTexture(tex),transparent:true,depthWrite:false}))
 shadow.rotation.x=-Math.PI/2
 shadow.position.y=y
 scene.add(shadow)
}
