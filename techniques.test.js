import test from 'node:test'
import assert from 'node:assert/strict'
import {Throwing} from './throwing.js'
import {thicknessAt,stroke,tau,sectors} from './surface.js'
import {pack,restore} from './updates.js'
import {balance,reclaim,reuse,salvage} from './recovery.js'
import {lidFit,mouth,lidProfile} from './lid.js'
import {splitBody} from './split.js'
import {firingProfile} from './kiln.js'

function wheel(tool='Hands',rpm=0) {
  const game=new Throwing()
  game.reset('Cup')
  game.tool=tool
  game.wheel.target=game.wheel.rpm=rpm
  game.clay.hand=.5
  game.azimuth=0
  return game
}
function work(g,n,left=0,right=1,lift=0,across=0) {
  for(let i=0;i<n;i++) g.step(1/60,{left,right,lift,across})
}
const copy=c=>restore(JSON.parse(JSON.stringify(pack(c))))
const memory=()=>({getItem(){return this.value},setItem(k,v){this.value=v}})

test('A stopped hand deforms one patch, follows a half turn and preserves mass',()=>{
  const g=wheel(), c=g.clay, grams=c.grams
  const mm=a=>thicknessAt(c,32,a)
  const before=mm(28)
  work(g,20)
  assert.ok(mm(28)<before)
  assert.equal(mm(84),before)
  assert.equal(c.grams,grams)
  work(g,1,0,0)
  g.wheel.angle=Math.PI
  work(g,10,1,0)
  assert.ok(mm(84)>before)
  assert.deepEqual(copy(c).marks,c.marks)
  g.undo()
  assert.equal(thicknessAt(g.clay,32,84),before)
})
test('Arc grows with real wheel travel and a sudden force displaces the rim',()=>{
  const count=rpm=>{
    const g=wheel('Hands',rpm)
    g.clay.hand=1
    work(g,15)
    return g.clay.marks[64].filter(x=>x?.[4]).length
  }
  assert.ok(count(45)>count(0))
  assert.ok(count(0)<sectors/4)
})
test('Repeated stretching and rib compression change the next pull in opposite directions',()=>{
  const pull=tool=>{
    const c=wheel().clay
    const hit={angle:Math.PI/2,band:32}
    if(tool) stroke(c,tool,false,null,null,tool==='Rib'?1:0,tool==='Rib'?0:1,.6,hit,hit)
    const next=copy(c)
    const start=next.strain[32]
    next.step(.015,1,1,1)
    return next.strain[32]-start
  }
  assert.ok(pull('Hands')>pull(null))
  assert.ok(pull('Rib')<pull(null))
})
test('Damage survives reload. Undo restores the tear, offcuts can be banked only once',()=>{
  const g=wheel('Carve'), store=memory()
  work(g,80)
  const torn=copy(g.clay)
  assert.deepEqual(torn.damage,{band:32,sector:0})
  assert.equal(torn.marks[32][56],null)
  const lower=salvage(torn)
  assert.equal(lower.failure,'')
  assert.equal(lower.grams+lower.scraps,torn.grams)
  g.remember(torn)
  g.clay=lower
  g.undo()
  assert.equal(g.clay.scraps,undefined)
  assert.equal(g.clay.failure,'Cut through')
  g.clay=copy(lower)
  const grams=g.clay.scraps
  assert.ok(reclaim(g,false,store))
  assert.equal(reclaim(g,false,store),false)
  g.undo()
  assert.equal(g.clay.grams+balance(store),torn.grams)
  assert.equal(balance(store),grams)
})
test('Water adds no reclaim mass. A fired or already consumed pot cannot enter the bin',()=>{
  const g=wheel(), store=memory()
  g.clay.failure='Slumped'
  g.clay.water=1
  g.clay.finish={crack:32}
  assert.equal(reclaim(g,true,store),false)
  delete g.clay.finish
  const total=g.clay.grams
  assert.ok(reclaim(g,true,store))
  assert.equal(reclaim(g,true,store),false)
  assert.equal(balance(store),total)
  assert.ok(reuse(g,store))
  assert.equal(g.clay.grams+balance(store),total)
})
test('Pinching opens an unpowered lump and selectively thins one side',()=>{
  const g=wheel('Pinch')
  g.reset('Lump')
  work(g,160,1,1)
  assert.equal(g.clay.open,1)
  assert.equal(g.wheel.rpm,0)
  work(g,1,0,0)
  g.clay.hand=.5
  work(g,25,1,1)
  assert.ok(thicknessAt(g.clay,32,0)<thicknessAt(g.clay,32,56))
})
test('One stamp per press, chatter spacing depends on trigger and RPM',()=>{
  const g=wheel('Stamp',45)
  work(g,1)
  const first=g.clay.marks
  work(g,90)
  assert.equal(first,g.clay.marks)
  assert.deepEqual(copy(g.clay).marks,first)
  const count=(rpm,left)=>{
    const h=wheel('Chatter',rpm)
    work(h,45,left)
    return h.clay.marks[32].filter(Boolean).length
  }
  assert.ok(count(45,1)>count(45,0))
  assert.ok(count(0,1)<count(45,1))
})
test('Sgraffito separates slip from a deep cut. Firing sees the saved local cut',()=>{
  const g=wheel('Sgraffito')
  const cell=()=>g.clay.marks[32][0]
  work(g,1,1,0)
  assert.equal(cell()[0],g.pigment)
  work(g,1,0,.4)
  assert.equal(cell()[0],null)
  assert.equal(cell()[2],0)
  work(g,12)
  assert.ok(cell()[2]>0)
  const recipe={program:'Standard',glaze:'Clear',coats:1,depth:.9}
  assert.deepEqual(firingProfile(copy(g.clay),recipe),firingProfile(g.clay,recipe))
})
test('Fine strokes keep fractional coordinates across the seam, survive trimming and undo',()=>{
  const g=wheel('Brush')
  g.pattern='Fine'
  const path={}
  for(const [angle,band] of [[tau-.02,20.35],[.01,33.04]])
    g.paintSample(path,{angle,band,inside:false},.42,false)
  const c=copy(g.clay)
  assert.deepEqual(c.ink,g.clay.ink)
  assert.equal(c.ink[1][2],20.35)
  assert.ok(c.ink[1][3]>1)
  const [lo,hi]=splitBody(c,c.section[38][1])
  assert.equal(copy(lo).ink.at(-1)[4],64)
  assert.equal(copy(hi).ink[0][2],0)
  g.undo()
  assert.equal(g.clay.ink,undefined)
})
test('Jar collar profiles change geometry and binding after firing',()=>{
  const c=wheel().clay
  c.lid={width:mouth(c,10)-2,depth:10,rise:15,knob:8,collar:'Straight'}
  const straight=lidProfile(c.lid)
  assert.equal(lidFit(c,{coats:2}).label,'Seated')
  c.lid.collar='Bead'
  assert.notDeepEqual(straight,lidProfile(c.lid))
  assert.equal(lidFit(copy(c),{coats:2}).label,'Too tight')
})
