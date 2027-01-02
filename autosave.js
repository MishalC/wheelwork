import {pack,restore} from './updates.js'
import {initialOffset,patterns,pigments} from './clay.js'

const sides=['left','right']
const share=x=>Number.isFinite(x) && x>=0 && x<=1

// An uncut pot, even while the wire or trimming loop is out. Nothing on the
// wheel is lost if the tab closes halfway through cutting.
export function snapshot(game,wire,choices) {
  const clay=wire?.original ?? game.clay
  const before=clay.failure && game.strokes.at(-1)
  return JSON.stringify({clay:pack(clay),before:before ? pack(before) : undefined,...choices,
    tool:game.tool,pigment:game.pigment,pattern:game.pattern,inside:game.inside,
    moisture:game.moisture,handMoisture:game.handMoisture,sponge:game.sponge})
}

export const untouched=game=>!game.strokes.length && game.clay.open===0 && game.clay.eccentricity===initialOffset &&
  !game.clay.scraps

// Returns the saved screen choices, or nothing when there is no usable pot.
export function resume(game,text,bodies) {
  if(!text) return
  try {
    const data=JSON.parse(text)
    const clay=restore(data.clay)
    const before=data.before && restore(data.before)
    if(!Object.hasOwn(bodies,data.body)) return
    game.clay=clay
    game.strokes=before ? [before] : []
    game.clearFailure()
    game.grace=4
    game.wheel.set(0)
    game.wheel.rpm=0
    if(Object.values(pigments).includes(data.pigment)) game.pigment=data.pigment
    if(patterns.includes(data.pattern)) game.pattern=data.pattern
    game.inside=!!data.inside
    for(const key of ['moisture','sponge']) if(share(data[key])) game[key]=data[key]
    if(sides.every(side=>share(data.handMoisture?.[side]))) game.handMoisture={...data.handMoisture}
    return {body:data.body,angle:Number.isFinite(data.angle) ? Math.min(88,Math.max(10,data.angle)) : 35,
      tool:['Hands','Rib','Brush','Carve'].includes(data.tool) ? data.tool : 'Hands',
      started:clay.open>0 || clay.eccentricity<initialOffset || !!clay.fixedSection}
  } catch { /* A newer or damaged copy. Leave a fresh lump on the wheel. */ }
}

// Save whenever something changed, and at once when the tab is hidden.
export function autosave(store,read,changed) {
  let kept='',busy=false,again=false
  async function keep(now) {
    if(!now && !changed()) return
    if(busy) { again=true;return }
    busy=true
    try {
      const text=read()
      if(text!==kept) { await store.keepWheel(text);kept=text }
    } catch { /* Try again on the next change. */ }
    busy=false
    if(again) { again=false;keep(true) }
  }
  setInterval(()=>keep(),4000)
  addEventListener('pointerup',()=>setTimeout(keep,250))
  addEventListener('pagehide',()=>keep(true))
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) keep(true) })
  return keep
}
