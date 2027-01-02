import {fullscreenControls} from './fullscreen.js'
import { studioMenu } from './coil-ui.js'
import { detailMode, detailInput } from './detail.js'
import { workbench } from './recovery.js'
import { workshopAudio } from './sound.js'
import { waterStation } from './water.js'
import { lessonBook } from './lessons.js'
import { tablet, thumb } from './tablet.js'
import { sector, thicknessAt, handContacts } from './surface.js'
import { finishing } from './finish.js'
import { Throwing } from './throwing.js'
import { studio } from './studio.js'
import { initialOffset, Clay, shapes, patterns, pigments, maxMass } from './clay.js'
import { frameMeter } from './rumble.js'
import { watchRelease, pack, restore } from './updates.js'
import { potStore } from './store.js'
import { account } from './account.js'
import { autosave, resume, snapshot, untouched } from './autosave.js'
import { analog, controls, controllerName, feedback, rightStick } from './controller.js'

fullscreenControls(document)
const game = new Throwing()
const view = studio(game.clay)
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]))
const sound=workshopAudio(ui)
const bowl=waterStation(ui,game,sound)
const touch=tablet(ui,game)
const book=lessonBook(ui,()=>{
  keys.clear()
  game.reset('Lump')
  chooseTool('Hands')
  game.wheel.set(45)
  game.moisture=.6
})
const dialog = ui.controls
const modal = () => document.querySelector('dialog[open]')
const vibrate = feedback(ui, getPad)
const keys = new Set()
try { ui.twoHands.checked = localStorage.getItem('wheelwork.twoHands')==='yes' } catch {}
ui.twoHands.onchange = () => {
  try { localStorage.setItem('wheelwork.twoHands',ui.twoHands.checked ? 'yes' : 'no') } catch {}
  game.stop()
}
const dual = () => !game.clay.mountOffset && ui.twoHands.checked && game.tool==='Hands' && game.clay.open===1
let drag = null
let angle = 35
let zoom=1, manualTurn=0, touchTurn=0
ui.paintZoom.oninput=()=>{ zoom=ui.paintZoom.valueAsNumber }
ui.fitPot.onclick=()=>{ zoom=1 }
for(const button of [ui.turnLeft,ui.turnRight]) {
  button.onpointerdown=e=>{
    button.setPointerCapture(e.pointerId)
    touchTurn=button===ui.turnLeft ? -1 : 1
  }
  button.onlostpointercapture=button.onpointercancel=button.onpointerup=()=>{touchTurn=0}
}
const tools = ['Hands', 'Rib', 'Brush', 'Carve']
const methods=workbench(ui,game,chooseTool)
function openMethods() {
  keys.clear()
  drag=null
  ui.moreTools.click()
}
const meter = frameMeter()
const cycle = (list, current, delta = 1) => list[(list.indexOf(current) + list.length + delta) % list.length]
for (const shape of shapes) ui.form.add(new Option(shape, shape))
ui.form.onchange = () => {
  game.reset(ui.form.value)
  chooseTool('Hands')
  ui.form.blur()
}
ui.mass.onchange = () => {
  game.remember(new Clay(game.clay))
  game.clay.mass = Number(ui.mass.value)
  ui.mass.blur()
}
function wet() {
  if (!game.clay.failure) { game.wet(); sound.splash() }
}
let dipButton=null, dipTime=0
function openWater() {
  keys.clear()
  drag=null
  dipButton=null
  bowl.open()
}
ui.waterBowl.onclick=openWater
addEventListener('gamepaddisconnected',()=>{dipButton=null})
ui.speed.oninput = () => game.wheel.set(Number(ui.speed.value))
ui.power.onclick = () => game.wheel.toggle()
ui.wet.onclick = wet
ui.camera.oninput = () => { angle = Number(ui.camera.value) }
for (const pattern of patterns) ui.pattern.add(new Option(pattern==='Band'?'Round':pattern,pattern))
ui.pattern.onchange = () => {
  game.pattern = ui.pattern.value
  ui.pattern.blur()
}
function nextPattern() {
  if (game.tool !== 'Brush') return
  game.pattern = cycle(patterns,game.pattern)
  ui.pattern.value = game.pattern
}
let outsideAngle = 35
function switchSide() {
  if (game.tool === 'Hands' || game.tool==='Pinch') return
  game.stop()
  game.inside = !game.inside
  if (game.inside) outsideAngle = angle
  angle = game.inside ? (game.clay.form === 'Vase' ? 30 : 83) : outsideAngle
  ui.side.textContent = game.inside ? 'Inside' : 'Outside'
}
ui.side.onclick = switchSide
function chooseTool(tool) {
  if (game.clay.mountOffset && tool!=='Hands') return
  if(tool==='Pinch') game.wheel.set(0)
  if ((tool === 'Hands' || tool==='Pinch') && game.inside) switchSide()
  touch.clear()
  drag=null
  ui.altTool.setAttribute('aria-pressed','false')
  ui.surface.hidden = tool === 'Hands' || tool==='Pinch'
  ui.pattern.hidden = tool !== 'Brush'
  ui.pattern.value = game.pattern
  ui.side.textContent = game.inside ? 'Inside' : 'Outside'
  game.stop()
  game.tool = tool
  for (const btn of ui.tools.children) btn.setAttribute('aria-pressed', btn===ui.moreTools ? !tools.includes(tool) : btn.textContent === tool)
  palette()
  // New lumps, opened copies and reclaimed clay all end here. Keep them at once.
  setTimeout(()=>keep(true))
}
for (const btn of ui.tools.children) if(btn!==ui.moreTools) btn.onclick = () => chooseTool(btn.textContent)


ui.undo.onclick = () => game.undo()
ui.reset.onclick = () => game.reset()
ui.settings.onclick = () => {
  keys.clear()
  dialog.showModal()
}
addEventListener('keydown', e => {
  if (ui.startStudio.open || ui.coilBench.open) return
  if (ui.pouring.open && ['KeyQ','KeyE'].includes(e.code)) {
    keys.add(e.code)
    return
  }
  if (!e.repeat && ui.kiln.open && !ui.manual.hidden && ['KeyA','KeyD','KeyS','KeyW'].includes(e.code)) {
    keys.add(e.code)
    return
  }
  if (modal() || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
  if (e.target.tagName === 'SELECT' || (e.target.tagName === 'INPUT' && e.code.startsWith('Arrow'))) return
  if (finish.wire?.trim) {
    if (e.code === 'KeyX' && !ui.spinTrim.hidden) ui.spinTrim.click()
    if (e.code === 'KeyZ') ui.undoTrim.click()
    if (e.code === 'KeyF') ui.endTrim.click()
    if (e.code === 'Escape') ui.discardTrim.click()
    keys.add(e.code)
    return
  }
  if (finish.wire) {
    if (e.code === 'Escape' || e.code === 'KeyF') finish.cancel()
    if (e.code === 'Space') { e.preventDefault(); ui.lockHeight.click() }
    if (e.code==='KeyB') ui.cutMode.click()
    if (['KeyS','ArrowUp','ArrowDown'].includes(e.code)) keys.add(e.code)
    return
  }
  if(e.code==='KeyH') return studios.menu()
  if (e.code === 'KeyM' || e.code==='KeyF' && game.clay.failure) openMethods()
  else if (e.code === 'KeyF') { keys.clear(); finish.begin() }
  else if (e.code === 'KeyB') openWater()
  else if (e.code === 'Space') { e.preventDefault(); wet() }
  else if (e.code === 'KeyX' && !game.clay.failure) game.wheel.toggle()
  else if (e.code === 'KeyI') switchSide()
  else if (e.code === 'KeyP') nextPattern()
  else if (e.code === 'KeyT') chooseTool(cycle(tools,game.tool))
  else if (e.code === 'KeyZ') game.undo()
  else if (e.code === 'KeyR') game.reset()
  else keys.add(e.code)
})
ui.kiln.addEventListener('close', () => keys.clear())
addEventListener('keyup', e => keys.delete(e.code))
addEventListener('blur', () => {
  keys.clear()
  drag = null
  game.stop()
})

const { canvas } = view
function traceBrush(e,hit=view.hit(e.clientX,e.clientY)) {
  const pressure=e.pointerType==='pen' ? e.pressure || drag.pressure || .5 : touch.enabled ? touch.power() : 1
  drag.pressure=pressure
  game.paintSample(drag.path,hit?.surface,pressure,touch.enabled && touch.alt())
}
canvas.onpointerdown = e => {
  if (e.button!==0 || touch.active) return
  if (touch.enabled && drag?.mode==='hands' && !drag.second && drag.id!==e.pointerId) {
    canvas.setPointerCapture(e.pointerId)
    drag.second={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0}
    return
  }
  if (drag) return
  if (finish.wire) {
    if (!touch.enabled) return
    const w=finish.wire
    if (!w.locked && !game.wheel.rpm) { ui.lockHeight.click(); return }
    if (w.progress===1 && !w.trim) return
    const mode=w.trim ? w.trim.ready ? 'loop' : 'center' : 'wire'
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,mode,x:e.clientX,y:e.clientY,dx:0,dy:0,side:1}
    return
  }
  if(game.clay.failure) {
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,mode:'inspect',x:e.clientX}
    return
  }
  const hit = view.hit(e.clientX, e.clientY)
  if (!hit) return
  canvas.setPointerCapture(e.pointerId)
  const clay = game.clay
  if (clay.mountOffset) {
    drag={id:e.pointerId,mode:'center',x:e.clientX,y:e.clientY,side:1}
    return
  }
  if (clay.open===1 && game.tool==='Brush' && !game.wheel.rpm && !game.wheel.target && !clay.failure) {
    drag={id:e.pointerId,mode:'paint',path:{}}
    traceBrush(e,hit)
    return
  }
  if (clay.open === 1) {
    // Choose the ring nearest the pointer in world height, accounting for stretch.
    let lo = 0, hi = 1
    for (let i = 0; i < 10; i++) {
      clay.hand = (lo + hi) / 2
      if (clay.contact.y < hit.y) lo = clay.hand
      else hi = clay.hand
    }
  }
  const mode=clay.open<1 ? 'lump' : game.tool==='Hands' ? 'hands' : 'tool'
  drag = { id:e.pointerId,mode,center:clay.open===0 && clay.eccentricity>0, hand: clay.hand, x: e.clientX, y: e.clientY, dx: 0, dy: 0, side: hit.x < 0 ? -1 : 1, opening: clay.open < 1 }
}
canvas.onpointermove = e => {
  if(drag?.mode==='inspect') {
    game.wheel.angle+=(e.clientX-drag.x)*.012
    drag.x=e.clientX
    return
  }
  if (!drag) return
  if (drag.second?.id===e.pointerId) {
    drag.second.dx=e.clientX-drag.second.x
    drag.second.dy=e.clientY-drag.second.y
    return
  }
  if (drag.id!==e.pointerId) return
  if (drag.mode==='paint') {
    const samples=e.getCoalescedEvents?.()
    for (const sample of samples?.length ? samples : [e]) traceBrush(sample)
    return
  }
  drag.dx = (e.clientX - drag.x) * drag.side
  drag.dy = drag.y - e.clientY
}
canvas.onlostpointercapture = canvas.onpointercancel = canvas.onpointerup = e => {
  if (e.type==='pointerup' && drag?.id===e.pointerId && drag.mode==='paint') traceBrush(e)
  if (drag?.id===e.pointerId || drag?.second?.id===e.pointerId) drag=null
}
addEventListener('resize',()=>{ drag=null })
document.addEventListener('visibilitychange',()=>{ if (document.hidden) drag=null })
document.addEventListener('click',e=>{
  if (e.target.closest('button,select')) { drag=null; touch.clear() }
},true)

function mouseInput() {
  if(drag.mode==='inspect') return {left:0,right:0,lift:0}
  if (drag.mode==='paint') return {left:0,right:0,lift:0}
  if (drag.mode==='wire') {
    return {left:1,right:1,lift:Math.max(-1,drag.dy/90)}
  }
  if (drag.mode==='center') return {left:1,right:1,lift:0}
  if (drag.mode==='loop') {
    const hit=view.hit(drag.x+drag.dx,drag.y-drag.dy)
    if (hit && Math.hypot(hit.x,hit.z)<finish.wire.trim.limit+.1) {
      return {left:ui.loopWidth.valueAsNumber/100,right:ui.loopForce.valueAsNumber/100,lift:0,
        loop:{radius:Math.min(finish.wire.trim.limit,Math.hypot(hit.x,hit.z)),angle:Math.atan2(hit.z,hit.x)}}
    }
    return {left:0,right:0,lift:0}
  }
  if (drag.second) {
    const first={x:drag.x,dx:drag.dx*drag.side,dy:-drag.dy}
    const [a,b]=first.x<drag.second.x ? [first,drag.second] : [drag.second,first]
    const l=thumb(true,a.dx,a.dy), r=thumb(false,b.dx,b.dy)
    return {left:l.force,right:r.force,lift:(l.lift+r.lift)/2,pair:{inside:l.lift,outside:r.lift}}
  }
  if (drag.center) return { left:1, right:1, lift:0 }
  if (drag.opening) return { left: game.tool==='Pinch'?1:0, right: 1, lift: 0 }
  if (game.tool !== 'Hands') {
    const clay = game.clay
    const hit=view.hit(drag.x+drag.dx*drag.side,drag.y-drag.dy)
    if (!hit) return { left:0,right:0,lift:0 }
    let lo=0, hi=64
    while (hi-lo>1) {
      const mid=(hi+lo)>>1
      if (clay.section[6+mid][1]<hit.y) lo=mid
      else hi=mid
    }
    const y=clay.section[6+lo][1]
    const hand=Math.min(1,Math.max(0,(lo+(hit.y-y)/(clay.section[6+hi][1]-y))/64))
    const offset=clay.ringOffset(lo,game.inside)
    const x=hit.x-offset*Math.cos(game.wheel.angle)
    const z=hit.z+offset*Math.sin(game.wheel.angle)
    const angle=Math.atan2(x,Math.abs(z))
    const pressure=touch.enabled ? touch.power() : 1
    const secondary=touch.enabled && touch.alt()
    return {left:secondary ? pressure : 0,right:secondary ? 0 : pressure,lift:0,point:{hand,angle}}
  }
  if (drag.dy > Math.max(6, Math.abs(drag.dx))) {
    return { left: 1, right: 1, lift: Math.min(1, drag.dy / 70) }
  }
  const force = Math.max(-1, Math.min(1, drag.dx / 70))
  return { left: Math.max(0, -force), right: Math.max(0, force), lift: 0 }
}

const colors = { Terracotta: '#d2644b', Porcelain: '#f3e9d2', Celadon: '#8e9775', Basalt: '#382b1d' }
let body = 'Terracotta'
// The shelf saves on this device first. The account, if any, follows.
const store = potStore()
const player = account(ui, store, { leaving:() => keep(true), changed:() => finish.refresh() })
const shelf = {
  all:() => store.all(player.id()),
  add:async items => { const ids = await store.add(items); player.soon(); return ids },
  remove:async id => { await store.remove(id, player.id()); player.soon() },
  place:() => player.id() ? 'your account and all your devices' : 'this device'
}
const finish = finishing(ui, game, view, touch, sound, colors, () => body, (clay, material, name) => {
  game.remember(game.clay)
  if (clay.fixedSection) {
    game.mountSplit(clay)
    game.clay.pieceName=name
  } else {
    if(game.clay.scraps) clay.scraps=game.clay.scraps
    game.clay = clay
    game.clearFailure()
    game.grace = 4
    game.wheel.set(0)
    game.wheel.rpm = 0
  }
  body = material
  chooseTool('Hands')
}, () => {
  game.reset('Lump')
  chooseTool('Hands')
}, shelf)
for (const element of [ui.shelf, ui.finish, ui.newLump]) {
  element.addEventListener('click', () => { keys.clear(); drag = null })
}

function palette() {
  const brush = game.tool === 'Brush' || game.tool==='Sgraffito'
  ui.paletteLabel.textContent = brush ? 'Paint' : 'Clay body'
  ui.colors.replaceChildren()
  for (const [name, color] of Object.entries(brush ? pigments : colors)) {
    const btn = document.createElement('button')
    btn.title = name
    btn.setAttribute('aria-label', name)
    btn.style.backgroundColor = color
    ui.colors.append(btn)
    btn.onclick = () => {
      for (const swatch of ui.colors.children) swatch.setAttribute('aria-pressed', swatch === btn)
      ui.material.textContent = name
      if (brush) game.pigment = color
      else { body = name; view.color(color) }
    }
    if (brush ? color === game.pigment : name === body) btn.click()
  }
}
chooseTool('Hands')

function label(el, value) {
  if (el.textContent !== value) el.textContent = value
}

// A preview embedded without gamepad permission should still be playable.
const isDualSense = pad => controllerName(pad)==='DualSense'
function getPad() {
  try {
    const pads = Array.from(navigator.getGamepads?.() ?? []).filter(p => p?.mapping === 'standard')
    return pads.find(isDualSense) ?? pads.find(p=>controllerName(p)==='DualShock 4') ?? pads[0]
  } catch (error) {
    if (error.name !== 'SecurityError') throw error
    ui.info.title = 'Open the game in a separate browser tab for gamepad access.'
  }
}

let lastDevice
function showControls(pad) {
  const name = !pad && touch.enabled ? 'Touch' : controllerName(pad)
  const detail=detailMode(game) && !finish.wire
  ui.detailBar.hidden=!detail
  document.body.classList.toggle("detailZoom",detail && zoom>1.25)
  if(detail) {
    label(ui.fitPot,zoom.toFixed(1)+'×')
    if(Math.abs(ui.paintZoom.valueAsNumber-zoom)>.005) ui.paintZoom.value=zoom
  }
  label(ui.speedKeys, detail ? (pad?'R stick · Turn':'J / L') : pad ? 'R stick ↔' : '← →')
  if (name === lastDevice) return
  lastDevice = name
  ui.shelfPad.hidden = ui.kilnPad.hidden = !pad
  label(ui.info, name)
  label(ui.powerKey, pad ? '×' : 'X')
  label(ui.finishKey, pad ? '○' : 'F')
  label(ui.saveKey, pad ? '×' : 'Enter')
  label(ui.lumpKey, pad ? '×' : '')
  ui.info.classList.toggle('connected', !!pad)
  const labels = pad
    ? ['L2','R2','Stick ↕','L2','R2','L2 + R2 + ↑','□','△']
    : ['A','D','W S','A','D','A + D + W','Z','R']
  const fields = ['leftLabel','rightLabel','moveKey','innerKey','outerKey','pullKey','undoKey','resetKey']
  fields.forEach((id, i) => label(ui[id], labels[i]))
}

function localGauge() {
  const c=game.clay
  if(c.open<1) return .48
  const angle=game.tool==='Hands' ? Math.PI/2 : game.inside ? Math.PI-game.azimuth : game.azimuth
  return thicknessAt(c,Math.round(c.hand*64),sector(angle-game.wheel.angle))
}

function showState(pad, input, contacts) {
  const clay = game.clay
  const centering = clay.open === 0 && clay.eccentricity > 0
  const opening = clay.open < 1
  const stage = opening ? 1 : clay.height < 1.55 ? 2 : 3
  const gauge=localGauge()
  const up = pad ? 'push the left stick up' : 'press W'
  const down = pad ? 'move the left stick down' : 'hold S'
  const both = pad ? 'L2 and R2' : 'A and D'
  let hint
  if (opening) {
    hint = pad ? 'Hold R2 to press into the center and make a well.' : 'Hold D or press and hold on the lump to make a well.'
  } else if (game.openedWithRight) {
    hint = pad ? 'Keep R2 held, squeeze L2 and push the left stick up.' : 'Keep holding D, then hold A and W to pull. Or release and drag upwards.'
  } else if (clay.hand > .96) {
    const shape = pad ? 'L2 or R2' : 'A or D'
    hint = 'Shape the rim with ' + shape + '. Release pressure and ' + down + ' to start another pass.'
  } else if (stage === 2) {
    hint = 'Hold ' + both + ' together and ' + up + ' to pull the wall taller.'
  } else {
    hint = pad ? 'Squeeze L2 to narrow or R2 to widen. Use the left stick to move along the wall.' : 'Press A to narrow or D to widen. Move with W and S, or drag sideways.'
  }
  const brush = game.tool === 'Brush'
  const rib = game.tool === 'Rib'
  const carve = game.tool === 'Carve'
  if (!opening && brush) {
    hint = pad ? 'Hold R2 to paint, L2 to erase. Move with the left stick and change color with the D-pad.' :
      'Drag on the wall or hold D to paint. Hold A to erase. Move with W and S.'
  } else if (!opening && rib) {
    hint = pad ? 'L2 straightens ridges. R2 also presses the wall. Options switches sides.' :
      'A straightens ridges. D also presses the wall. Press I to switch sides.'
  } else if (!opening && carve) {
    hint = pad ? 'R2 cuts a groove, L2 a wide channel. Options switches sides. Watch the thickness.' :
      'Hold D for a groove or A for a wide channel. Press I to switch sides.'
  } else if (!opening && clay.form !== 'Lump' && clay.hand <= .96) {
    hint = pad ? 'L2 narrows and R2 widens. Squeeze both and lift to pull.' : 'Drag up to pull or sideways to shape. Press T to change tools.'
  }
  if (!opening && game.inside && game.tool !== 'Hands') {
    const technique = brush ? (pad ? 'R2 paints. Create cycles patterns.' : 'D paints. P cycles patterns.') :
      rib ? (pad ? 'R2 pushes out. L2 smooths.' : 'D pushes out. A smooths.') :
      (pad ? 'R2 cuts grooves. L2 cuts channels.' : 'D cuts grooves. A cuts channels.')
    hint = technique + (angle < 65 ? ' Raise the camera to 65° to see the whole pot.' : ' Lower the camera below 65° for a cutaway.')
  }
  if (!opening && (brush || rib || carve || clay.form !== 'Lump')) {
    label(ui.stage, clay.form === 'Lump' ? 'Free throw' : clay.form)
    label(ui.title, brush ? 'Paint patterns' : carve ? 'Carve the wall' : rib ? 'Shape with rib' : 'Shape the ' + clay.form.toLowerCase())
  } else {
    label(ui.stage, 'Throwing · 0' + stage + ' / 03')
    label(ui.title, ['','Open the center','Pull the walls','Shape the pot'][stage])
  }
  if (centering) {
    label(ui.stage,'Wheel preparation')
    label(ui.title,'Center the clay')
    hint = pad ? 'Squeeze L2 + R2 evenly until the wobble stops. R2 alone opens early and leaves uneven walls.' :
      'Hold A + D together or hold the lump to center it. D alone opens early with uneven walls.'
    if (input.left && input.right && Math.abs(input.left-input.right) > .08)
      hint = (input.left > input.right ? 'Increase R2' : 'Increase L2') + ' to match the pressure on both sides.'
  } else if (clay.open === 0) {
    label(ui.stage,'Centered')
    hint = pad ? 'Release both triggers. Hold R2 alone to open the well.' : 'Release, then hold D or press the lump again to open it.'
  }
  const { rpm, target } = game.wheel
  const stopped = !target
  const danger = game.risk > 1
  const toggle = pad ? '×' : 'X'
  const undo = pad ? 'Square' : 'Z'
  if (stopped && !opening && game.tool!=='Hands') hint=pad ?
    'Freehand · Steer with the left stick. R2 works the surface. × resumes spinning.' :
    'Freehand · Drag on the pot or use Q/E and W/S to move, D to apply.'
  else if (stopped) hint = 'Press ' + toggle + ' to spin again. Gravity still acts on the clay.'
  if (danger) {
    if (game.buckle) hint = 'The wall is giving way. Press ' + undo + ' to undo.'
    else if (stopped) hint = 'Gravity is pulling the wall down. Press ' + undo + ' to undo or restart at low speed.'
    else if (clay.water > .66) hint = 'Slow down and use the rib to remove excess water.'
    else hint = 'Slow the wheel and narrow the thin area, or press ' + undo + ' to undo.'
  } else if (game.condition === 'Too wet' && !stopped) {
    hint = 'The clay is too wet. Use the rib to remove water before pulling again.'
  }
  if (game.stress > .5 && game.tool === 'Hands') hint = 'Ease off the pressure and move along the wall before it folds.'
  if (carve && !opening && gauge*clay.scale < .05) hint = 'Thin wall. Release the tool now to avoid cutting through.'
  if (input.pair && !stopped && !danger && game.hands) {
    label(ui.stage,'Two-hand throwing')
    hint=Math.abs(game.hands.inside-game.hands.outside)>.12 ?
      'Hands apart · align the blue and gold guides to pull. L3 wets, R3 changes tools.' :
      'Hold L1 + R1. Squeeze both triggers and raise both sticks together. L3 wets, R3 changes tools.'
  }
  if (!opening && game.tool==='Hands' && gauge*clay.scale<.05)
    hint=gauge*clay.scale<.03 ? 'Tear risk · Release the clay now.' : 'Thin wall · Move to thicker clay before pulling again.'
  if (contacts && (contacts.left.thin || contacts.right.thin)) {
    const side = contacts.left.thin && contacts.right.thin ? 'both triggers' : contacts.left.thin ? 'L2' : 'R2'
    hint = 'Thin wall · Ease off ' + side + ' and move to thicker clay.'
  }
  if (clay.failure) {
    label(ui.stage, clay.damage ? 'Inspect damage' : 'Throw lost')
    label(ui.title, clay.failure)
    const reason = clay.failure === 'Slumped' ? 'The wall could no longer support its weight.' :
      clay.failure === 'Wall torn' ? 'The clay stretched too thin and tore.' :
      clay.failure === 'Cut through' ? 'The tool pierced the wall.' : 'Pressure stayed in one spot too long.'
    hint = reason + (pad ? ' Square to undo or Triangle to reset.' : ' Z to undo or R to reset.')
  }
  if (clay.mountOffset) {
    label(ui.stage,'Rework · '+(clay.pieceName || 'Split piece'))
    label(ui.title,'Center again')
    hint=stopped ? 'Start the wheel to center this piece.' : pad ? 'Match L2 and R2 until steady, then release.' : 'Hold the piece or press A + D evenly. Release when steady.'
  } else if (clay.fixedSection && !clay.failure && game.tool==='Hands') {
    label(ui.stage,clay.coils?'Coil building · Decoration':'Rework · '+(clay.pieceName || 'Split piece'))
    label(ui.title,'Shape the wall')
    if (game.waitForRelease) hint='Centered. Release both hands before shaping.'
    else if (!stopped && !danger && game.stress<.5 && !contacts?.left.thin && !contacts?.right.thin)
      hint=pad ? 'Shape the wall, then press ○ to save or flip for trimming.' : 'Drag to shape. Choose Trim & save to finish.'
  }
  if (game.moisture<.25 && game.tool==='Hands' && !danger && !clay.failure && !stopped &&
      !clay.mountOffset && game.stress<.5 && clay.water<.67 && (opening || gauge*clay.scale>=.05) &&
      !contacts?.left.thin && !contacts?.right.thin)
    hint='Dry hands leave pale drag marks. '+(pad ? (dual()?'Press L3':'Press L1') : 'Press Space')+' to wet them.'
  const method={
    Pinch:['Pinch pot','Squeeze both to open. Turn by hand with ← → on the left stick or Q/E. Pinch to thin.','Press','Expand'],
    Stamp:['Stamp','Press once for each mark. L2 / A for diamond, R2 / D for circle.','Diamond','Circle'],
    Chatter:['Chatter','R2 / D cuts. L2 / A speeds the bounce. Raise RPM to spread cuts apart.','Bounce','Cut'],
    Sgraffito:['Sgraffito','L2 / A lays colored slip. R2 scratches through it. Press harder to cut clay.','Slip','Scratch']
  }[game.tool]
  if(!opening && stopped && game.tool==='Hands' && !danger && gauge*clay.scale>=.05 && !clay.mountOffset)
    hint='Press to dent one spot. Turn the pot with the left stick or Q/E.'
  if(method && !clay.failure && !danger && (!opening || game.tool==='Pinch')) {
    label(ui.title,method[0])
    hint=method[1]
  }
  if(brush && !opening && !danger) hint=pad ?
    'Create changes brush. R2 paints, L2 erases. Steer with the left stick.' :
    'Drag to paint. P changes brush. Hold A to erase at the brush tip.'
  if(detailMode(game)) hint=pad ? 'Right stick ↕ zoom, ↔ turn. R3 resets zoom. Left stick guides the brush. R2 paints.' :
    'Drag to paint. Use + / − to zoom, J / L to turn and 0 to reset zoom.'
  if(!opening && gauge*clay.scale<.03 && game.tool!=='Brush') hint='Tear risk · Release pressure here.'
  if(clay.failure) hint='Turn with the left stick or Q/E to inspect. '+(pad?'○ Recover · □ Undo':'Recover to trim or reclaim · Z to undo')
  if (!touch.enabled) label(ui.hint, hint)
  label(ui.saturation, Math.round(clay.water * 100) + '%')
  const uneven = clay.eccentricity > 0 && game.condition === 'Stable'
  label(ui.condition, uneven ? (centering ? 'Off center' : 'Uneven wall') : game.condition)
  ui.condition.dataset.level = danger || clay.failure || game.stress > .5 ? 'danger' : game.condition === 'Stable' && !uneven ? 'ok' : 'warn'
  label(ui.rpm, Math.round(rpm) + ' RPM')
  if (+ui.speed.value !== Math.round(target)) ui.speed.value = Math.round(target)
  label(ui.powerAction, stopped ? 'Start' : 'Stop')
  label(ui.bowlKey,pad ? (dual()?'Hold L3':'Hold L1') : touch.enabled?'Bowl':'B · Bowl')
  const dry=game.moisture<.25
  const fill=Math.round(game.moisture*100)+'%'
  if (ui.wet.dataset.dry!==String(dry)) ui.wet.dataset.dry=String(dry)
  if (ui.water.textContent!==fill) ui.wet.style.setProperty('--fill',fill)
  const drySide=game.handMoisture.left<.25 && game.handMoisture.right<.25 ? 'Dry' :
    game.handMoisture.left<.25 ? 'Left dry' : 'Right dry'
  label(ui.wetLabel,dry ? drySide+' · Rewet' : 'Wet hands')
  label(ui.water,fill)
  label(ui.degrees, Math.round(angle) + '°')
  if (+ui.camera.value !== Math.round(angle)) ui.camera.value = Math.round(angle)
  if (ui.form.value !== clay.form) ui.form.value = clay.form
  if (ui.mass.dataset.form !== clay.form) {
    ui.mass.dataset.form = clay.form
    ui.mass.replaceChildren()
    for (let kg = .5; kg <= maxMass(clay.form); kg += .25) ui.mass.add(new Option(kg + ' kg', kg))
  }
  if (+ui.mass.value !== clay.mass) ui.mass.value = clay.mass
  ui.pullBinding.hidden = opening || brush || rib || carve
  label(ui.innerKey,clay.open===0 ? (pad ? 'L2 + R2' : 'A + D') : pad ? 'L2' : 'A')
  label(ui.innerAction, clay.open===0 ? 'Center' : opening ? 'Narrow' : brush ? 'Erase' : carve ? 'Channel' : rib ? 'Smooth' : 'Narrow')
  label(ui.height, (clay.actualHeight * clay.scale * 10).toFixed(1))
  const thickness = gauge
  label(ui.detail, contacts ? 'Min. wall at hands' : centering ? 'Axis offset' : opening ? 'Opening' : 'Wall thickness')
  label(ui.value, contacts ? Math.min(contacts.left.mm,contacts.right.mm).toFixed(1) : centering ? (clay.eccentricity*clay.scale*100).toFixed(1) : opening ? String(Math.floor(clay.open * 100)) : (thickness * clay.scale * 100).toFixed(1))
  label(ui.unit, opening && !centering ? '%' : 'mm')
  label(ui.outerAction, opening ? 'Open' : brush ? 'Paint' : carve ? 'Groove' : rib ? 'Press' : 'Widen')
  label(ui.moveKey,input.pair ? 'Sticks ↕' : pad ? 'Stick ↕' : 'W S')
  label(ui.pullKey,input.pair ? 'Both ↑' : pad ? 'L2 + R2 + ↑' : 'A + D + W')
  label(ui.outerKey,input.pair ? 'R1 + R2' : pad ? 'R2' : 'D')
  if (input.pair) {
    label(ui.innerKey,'L1 + L2')
    label(ui.innerAction,'Widen')
    label(ui.outerAction,'Narrow')
  }
  if(method) {
    label(ui.innerAction,method[2])
    label(ui.outerAction,method[3])
    ui.pullBinding.hidden=true
  }
  ui.undo.disabled = !game.strokes.length
  if (clay.mountOffset) {
    label(ui.detail,'Mount offset')
    label(ui.value,(clay.mountOffset*clay.scale*100).toFixed(1))
  }
  for (const btn of ui.tools.children) btn.disabled=!!clay.mountOffset
  label(ui.finishAction,clay.failure ? 'Recover' : clay.fixedSection ? 'Trim & save' : 'Cut & save')
  ui.finish.disabled = opening || !!clay.mountOffset
  ui.power.disabled = ui.speed.disabled = ui.waterBowl.disabled = ui.wet.disabled = !!clay.failure
  ui.mass.disabled=!!clay.failure || !!clay.fixedSection
  ui.mass.parentElement.hidden=!!clay.fixedSection
  for (const side of ['left','right']) {
    const meter = ui[side+'Gauge']
    meter.hidden = !contacts
    if (contacts) {
      const hand = contacts[side]
      label(meter,Math.round(hand.moisture*100)+'% · '+hand.mm.toFixed(1)+' mm')
      meter.classList.toggle('dry',hand.moisture<.25)
      meter.classList.toggle('thin',hand.thin)
    }
  }
  ui.left.style.width = input.left * 100 + '%'
  ui.right.style.width = input.right * 100 + '%'
}

let prev = 0, last = {}, held = [], lastInput = 0
function shortcuts(pad, dt, paused) {
  manualTurn=0
  if(!detailMode(game) || finish.wire) zoom=1
  if(paused) touchTurn=0
  const down = pad?.buttons.map(button => button.pressed || button.value > .5) ?? []
  const tapped = i => down[i] && !held[i]
  if (paused || !pad || finish.wire) dipButton=null
  if(document.hasFocus() && ui.account.open) { if (tapped(1)) ui.account.close() }
  else if(document.hasFocus() && (ui.startStudio.open || ui.coilBench.open)) studios.shortcuts(tapped)
  else if(!paused && !finish.wire && down[4] && tapped(9)) {dipButton=null;studios.menu()}
  else if(document.hasFocus() && ui.methods.open) methods(tapped)
  else if (document.hasFocus() && ui.bowl.open) {
    if (tapped(1)) ui.bowl.close()
  } else if (document.hasFocus() && ui.book.open) {
    book.shortcuts(tapped)
  } else if (document.hasFocus() && ui.lidWheel.open) {
    if (tapped(1)) ui.lidWheel.close()
    else if(tapped(12)||tapped(13)) ui.collar.click()
    else if (tapped(2)) ui.restartLid.click()
    else if (tapped(0)) ui.saveLid.click()
  } else if (document.hasFocus() && ui.pouring.open) {
    if (tapped(1)) ui.pouring.close()
    else if (tapped(0)) ui.refill.click()
  } else if (document.hasFocus() && ui.bench.open) {
    finish.bench.shortcuts(tapped)
  } else if (document.hasFocus() && ui.joining.open) {
    if (tapped(1)) ui.joining.close()
    else if (tapped(2)) ui.joinReset.click()
    else if (tapped(0) && !ui.joinSave.hidden) ui.joinSave.click()
  } else if (document.hasFocus() && ui.kiln.open) {
    if (tapped(1)) ui.kiln.close()
    else if (!ui.recipes.hidden) {
      const change = (select,back,forward) => {
        if (select.disabled || (!tapped(back) && !tapped(forward))) return
        const count = select.options.length
        select.selectedIndex = (select.selectedIndex + (tapped(back) ? -1 : 1) + count) % count
        select.onchange?.()
      }
      change(ui.glaze,14,15)
      change(ui.depth,4,5)
      change(ui.program,12,13)
      if (tapped(7)) ui.tryCoat.click()
      else if (tapped(0)) ui.dip.click()
      else if (tapped(2)) ui.fire.click()
      else if (tapped(3)) ui.rinse.click()
    }
  } else if (document.hasFocus() && ui.exporter.open) {
    finish.exports.shortcuts(tapped)
  } else if (document.hasFocus() && ui.saveDialog.open) {
    if (tapped(3)) ui.flipPot.click()
    else if (tapped(2) && !ui.exportPiece.hidden) ui.exportPiece.click()
    else if (tapped(0)) ui.savePiece.requestSubmit()
    else if (tapped(1)) ui.saveDialog.close()
  } else if (document.hasFocus() && ui.gallery.open) {
    if (tapped(8)) finish.rack.action()?.parentElement.querySelector('[data-ring]')?.click()
    finish.rack.turn(analog(pad?.axes[2] ?? 0,.15)*dt*2.6)
    if (tapped(1)) ui.gallery.close()
    else if (tapped(0)) ui.newLump.click()
    else if (tapped(12)||tapped(13)||tapped(14)||tapped(15))
      finish.rack.move(Number(tapped(15))-Number(tapped(14)),Number(tapped(13))-Number(tapped(12)))
    else if (tapped(6) || tapped(7) || tapped(2) || tapped(3) || tapped(4) || tapped(5)) {
      const selected=finish.rack.action()
      if (tapped(6)) {
        const lid=selected?.parentElement.querySelector('[data-lid]')
        if (lid) lid.click()
        else ui.pairHint.textContent='Choose an unfired pot to throw a lid.'
      } else if (tapped(7)) {
        const test=selected?.parentElement.querySelector('[data-pour]')
        if (test) test.click()
        else ui.pairHint.textContent='Choose a fired, uncracked pot with a spout.'
      } else if (tapped(4)) {
        const edit=selected?.parentElement.querySelector('[data-bench]')
        if (edit) edit.click()
        else ui.pairHint.textContent='Choose an unfired piece to add attachments.'
      } else if (tapped(5)) {
        const join=selected?.parentElement.querySelector('[data-join]')
        if (join) join.click()
        else ui.pairHint.textContent='Choose an unfired split piece to join.'
      } else if (tapped(3)) selected?.parentElement.querySelector('[data-rework]')?.click()
      else if (tapped(2)) selected?.click()

    }
  } else if (!paused && finish.wire?.trim) {
    if (tapped(11) && !ui.spinTrim.hidden) ui.spinTrim.click()
    if (tapped(2)) ui.undoTrim.click()
    else if (tapped(0)) ui.endTrim.click()
    else if (tapped(1)) ui.discardTrim.click()
  } else if (!paused && finish.wire && tapped(2)) {
    ui.cutMode.click()
  } else if (!paused && finish.wire && tapped(0)) {
    ui.lockHeight.click()
  } else if (!paused && tapped(1)) {
    keys.clear()
    drag = null
    if (finish.wire) finish.cancel()
    else if(game.clay.failure) openMethods()
    else finish.begin()
  } else if (!paused && !finish.wire) {
    if((tapped(8) && down[4]) || (tapped(4) && down[8])) { dipButton=null; openMethods() }
    else if (tapped(8) && game.tool==='Hands') ui.learn.click()
    else if (tapped(8)) nextPattern()
    if ((tapped(9) && game.tool==='Hands') || tapped(17)) ui.shelf.click()
    else if (tapped(9)) switchSide()
    if (tapped(0) && !game.clay.failure) game.wheel.toggle()
    const paired=dual()
    const dip=paired ? 10 : 4
    if (!ui.methods.open && tapped(dip)) { dipButton=dip; dipTime=0 }
    if (dipButton!==null) {
      if (!down[dipButton]) { dipButton=null; wet() }
      else if ((dipTime+=dt)>=.35) openWater()
    }
    if (tapped(paired ? 11 : 5)) chooseTool(cycle(tools, game.tool))
    if (!paired && !game.clay.fixedSection && !game.clay.failure && !detailMode(game) && (tapped(10) || tapped(11))) {
      const mass = game.clay.mass + (tapped(10) ? -.25 : .25)
      if (mass >= .5 && mass <= maxMass(game.clay.form)) {
        ui.mass.value = mass
        ui.mass.onchange()
      }
    }
    if (tapped(12) || tapped(13)) {
      ui.form.value = cycle(shapes, game.clay.form, tapped(12) ? -1 : 1)
      ui.form.onchange()
    }
    if (tapped(14) || tapped(15)) {
      const buttons = [...ui.colors.children]
      cycle(buttons, ui.colors.querySelector('[aria-pressed=true]'), tapped(14) ? -1 : 1).click()
    }
    const stick = paired && (down[4] || down[5]) ? {speed:0,rise:0} : rightStick(pad)
    if(detailMode(game)) {
      const motion=detailInput(zoom,stick,keys,dt,tapped(11)||keys.has('Digit0'))
      zoom=motion.zoom
      manualTurn=touchTurn ? touchTurn*1.6/zoom : motion.turn
      if(stick.rise || manualTurn) lastInput=performance.now()
      stick.speed=stick.rise=0
    }
    const speed = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')) || stick.speed
    if (speed && !game.clay.failure) game.wheel.set(game.wheel.target + speed * 75 * dt)
    const rise = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown')) || stick.rise
    angle = Math.min(88, Math.max(10, angle + rise * 35 * dt))
    if (speed || rise || down.some(Boolean)) lastInput = performance.now()
  }
  held = down
}

const saved = watchRelease(game, () => ({ angle, body }), () =>
  !modal() && !finish.wire && !drag && !touch.active && !keys.size && performance.now() - lastInput > 2500)
if (saved) {
  angle = saved.angle
  body = saved.body
  view.color(colors[body])
  chooseTool(game.tool)
}
// A damaged piece can be inspected after a tab reload. Consume the
// checkpoint on load so a kneaded batch cannot be restored a second time.
const damageKey='bhoomi.damage.v1'
try {
  const checkpoint=sessionStorage.getItem(damageKey)
  sessionStorage.removeItem(damageKey)
  if(!saved && checkpoint) {
    const state=JSON.parse(checkpoint)
    const piece=restore(state.clay)
    if(piece.failure && Object.hasOwn(colors,state.body)) {
      game.clay=piece
      game.wheel.rpm=game.wheel.target=0
      game.wheel.angle=state.angle
      if(state.before) game.remember(restore(state.before))
      body=state.body
      chooseTool('Hands')
    }
  }
} catch { /* Storage is optional. */ }
addEventListener('pagehide',e=>{
  if(e.persisted || !game.clay.failure || finish.wire) return
  try {
    const before=game.strokes.at(-1)
    sessionStorage.setItem(damageKey,JSON.stringify({clay:pack(game.clay),
      angle:game.wheel.angle,body,before:before && pack(before)}))
  } catch { /* Keep the wheel usable in private browsing. */ }
})
for (const action of ['pointerdown','keydown','input']) {
  addEventListener(action, () => { lastInput = performance.now() })
}

const studios=studioMenu(ui,piece=>{
  game.remember(game.clay)
  if(game.clay.scraps) piece.scraps=game.clay.scraps
  game.clay=piece
  game.clearFailure()
  game.grace=4
  game.wheel.target=game.wheel.rpm=game.wheel.angle=0
  chooseTool('Brush')
  game.waitForRelease=true
},()=>{keys.clear();drag=null;touch.clear();game.stop()},
()=>game.clay.open>0 || game.clay.eccentricity<initialOffset || !!game.clay.fixedSection)
ui.homeButton.onkeydown=e=>{
  if(e.key==='Enter' || e.key===' ') {e.preventDefault();e.stopPropagation();studios.menu()}
}
// Put back whatever was on the wheel when this page was last open.
let ready=false, checked=0
const keep=autosave(store,()=>ready ? snapshot(game,finish.wire,{angle,body}) : '',()=>{
  const fresh=lastInput>checked
  checked=performance.now()
  return fresh
})
if(saved || game.clay.failure) ready=true
else {
  studios.menu()
  store.wheel().then(text=>{
    const back=untouched(game) && resume(game,text,colors)
    if(!back) return
    body=back.body
    angle=back.angle
    view.color(colors[body])
    chooseTool(game.clay.mountOffset ? 'Hands' : back.tool)
    if(back.started) ui.wheelChoice.textContent='Continue your pot'
  }).catch(()=>{}).finally(()=>{ ready=true })
}

view.animate(time => {
  const dt = Math.min(.10, (time - prev) / 1000)
  prev = time
  const pad = getPad()
  const focused=document.hasFocus() && !document.hidden
  const blocked=!focused || !!modal()
  shortcuts(pad, dt, blocked)
  const paused=blocked || !!modal()
  const waterAction=focused && ui.bowl.open ? bowl.tick(dt,pad) : null
  const buttons = controls(pad, keys)
  buttons.across=Number(keys.has('KeyE'))-Number(keys.has('KeyQ')) || analog(pad?.axes[0] ?? 0,.15)
  if(!paused && detailMode(game) && !finish.wire) {
    buttons.lift/=zoom
    buttons.across/=zoom
    buttons.turn=manualTurn
  }
  if (pad && dual() && !paused && !finish.wire && !keys.size) {
    const inside=pad.buttons[4]?.value>.5, outside=pad.buttons[5]?.value>.5
    buttons.pair={inside:inside ? buttons.lift : 0,outside:outside ? analog(-pad.axes[3] || 0,.15) : 0}
    if (!inside) buttons.left=0
    if (!outside) buttons.right=0
    buttons.lift=(buttons.pair.inside+buttons.pair.outside)/2
  }
  if (ui.kiln.open && keys.has('KeyD')) buttons.right = .55
  const kilnForce = document.hasFocus() && !document.hidden ?
    ui.coilBench.open ? studios.tick(dt,buttons,analog(pad?.axes[2] ?? 0,.15)) :
    ui.lidWheel.open ? finish.lids.tick(dt,buttons,analog(-(pad?.axes[3] ?? 0),.15)) :
    ui.pouring.open ? finish.pour.tick(dt,buttons) : ui.bench.open ? finish.bench.tick(dt,buttons,pad) : ui.joining.open ? finish.joinControl(dt,buttons) : ui.kiln.open ? finish.control(dt,buttons) : 0 : 0
  const thumbs=touch.enabled && !paused && !finish.wire ? touch.input() : null
  const input = paused ? {left: 0, right: 0, lift: 0} : drag ? mouseInput() : thumbs ?? buttons
  if (!paused && !finish.wire) {
    if (buttons.reset && !last.reset) game.reset()
    else if (buttons.undo && !last.undo) game.undo()
  }
  last = buttons
  if (!paused) {
    if (finish.wire) finish.advance(dt, input, keys, pad)
    else game.step(dt, input)
  }
  const pressure = game.clay.failure ? 0 : finish.wire ? finish.wire.tension : game.wheel.rpm > 0 || game.clay.open===1 ? Math.max(input.left, input.right) : 0
  if (pressure || input.lift) lastInput = performance.now()
  showControls(pad)
  const contacts = input.pair && game.hands && !game.clay.failure && !finish.wire ?
    handContacts(game.clay,game.hands,game.wheel.angle,input,
      !game.waitForRelease && !game.openedWithRight) : null
  // Paired hands sample separate wall heights. Classic mode shares the
  // wall measurement but each trigger still has its own pressure and drag.
  let feedbackHands=contacts
  if (!contacts && !paused && !finish.wire && !game.clay.failure && !game.clay.mountOffset &&
      (game.tool==='Hands' || game.clay.open<1)) {
    const active=pressure && !game.waitForRelease && !game.openedWithRight
    const mm=game.clay.open<1 ? 48 : localGauge()*game.clay.scale*100
    const sample=p=>({pressure:active ? p : 0,mm,thin:mm<5})
    feedbackHands={left:sample(input.left),right:sample(input.right)}
  }
  if (feedbackHands) {
    feedbackHands.left.moisture=game.handMoisture.left
    feedbackHands.right.moisture=game.handMoisture.right
  }
  showState(pad, input, contacts)
  touch.update(contacts,finish.wire,paused)
  const overlay=finish.wire ? null : book.overlay(game.clay)
  if (!finish.wire) book.update(game,pad,touch.enabled,dual(),overlay)
  // Resizing clears the WebGL buffer. Adapt before drawing so the wheel stays visible.
  const fps = meter(time)
  if (fps != null && !paused) {
    label(ui.fps, fps + ' FPS')
    view.adapt(fps)
  }
  const rotation = view.draw(game.clay, dt, pressure, angle, game.moisture, game.wheel.angle, game.risk > 1 || game.stress > .5, finish.wire,
    game.tool === 'Hands' || game.tool==='Pinch' ? null : game.inside ? 'Inside' : 'Outside',game.tool,input,game.pigment,paused,game.azimuth,game.hands,contacts,overlay?.height,waterAction,detailMode(game) && !finish.wire ? zoom : 1)
  const trim=finish.wire?.trim
  sound.frame({
    rpm:paused ? 0 : game.wheel.rpm,
    contacts:paused ? null : feedbackHands,
    tool:trim?.cutting ? 'Trim' : finish.wire ? 'Wire' : game.tool,
    pressure:paused ? 0 : pressure,
    motion:Math.max(Math.abs(input.lift),Math.abs(input.pair?.inside ?? 0),Math.abs(input.pair?.outside ?? 0)),
    phase:focused && ui.kiln.open && ui.kiln.dataset.phase,
    water:waterAction?.touching && waterAction.flow>0
  })
  view.ghost(game.clay,overlay)
  finish.afterRender()
  vibrate(pad, time, {
    contacts:feedbackHands,
    wobble:(game.clay.mountOffset || game.clay.eccentricity)/initialOffset, angle: rotation, rpm: ui.coilBench.open || ui.lidWheel.open || ui.pouring.open || ui.bench.open || ui.kiln.open || ui.joining.open ? 0 : game.wheel.rpm, paused:paused && !kilnForce, pressure:kilnForce || pressure, gauge: finish.wire ? .44 : localGauge() * game.clay.scale,
    tool: ui.coilBench.open || ui.lidWheel.open || ui.pouring.open || ui.bench.open || ui.joining.open || finish.wire ? 'Rib' : game.clay.open < 1 ? 'Hands' : game.tool, moisture: game.moisture,
    lifting: input.lift > 0 && input.left && input.right
  })
})
