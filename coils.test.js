import test from 'node:test'
import assert from 'node:assert/strict'
import {CoilBuild,coilClay,limit,validRows,layerShape} from './coils.js'
import {Clay} from './clay.js'
import {pack,restore} from './updates.js'
import {firingProfile} from './kiln.js'
import {edge} from './join.js'

function work(b,left,right,steer=0) {
  b.tick(.02,0,0,0)
  const stage=b.stage
  for(let i=0;i<600 && stage===b.stage;i++) b.tick(1/60,left,right,steer)
  assert.notEqual(stage,b.stage)
}
function layer(b,pressure=1,steer=0){
  work(b,pressure,pressure)
  work(b,1,0)
  work(b,0,1)
  work(b,0,1,steer)
  work(b,1,1)
}
test('Roll needs both hands. Release between actions prevents accidental work',()=>{
  const b=new CoilBuild()
  b.tick(.01,0,0,0)
  b.tick(.1,1,0,0)
  assert.equal(b.progress,0)
  b.advance()
  assert.equal(b.stage,'Roll')
  work(b,1,1)
  b.tick(.1,1,1,0)
  assert.equal(b.progress,0)
  b.tick(.01,0,0,0)
  b.tick(.1,0,1,0)
  assert.equal(b.progress,0)
  b.tick(.1,1,0,0)
  assert.ok(b.progress>0)
  b.advance()
  assert.ok(b.current.score>0 && b.current.score<1)
  assert.equal(b.stage,'Slip')
})
test('Pressure changes rope width, steering shapes the wall, Undo discards a pass before removing a layer',()=>{
  const b=new CoilBuild()
  layer(b,.35,1)
  layer(b,1,-1)
  assert.ok(b.rows[0].width>b.rows[1].width)
  assert.ok(b.rows[0].radius>b.rows[1].radius)
  work(b,1,1)
  b.undo()
  assert.equal(b.rows.length,2)
  b.undo()
  assert.equal(b.rows.length,1)
  const copy=new CoilBuild(JSON.parse(JSON.stringify(b.rows)))
  assert.deepEqual(copy.rows,b.rows)
  assert.equal(copy.stage,'Roll')
})
test('A full height pot stays editable and preserves all joins on reload',()=>{
  const b=new CoilBuild()
  for(let i=0;i<limit;i++) layer(b,.35,1)
  assert.equal(b.stage,'Ready')
  assert.equal(b.tick(.1,1,1,1),0)
  const c=coilClay(b.rows)
  assert.equal(c.section.length,156)
  assert.ok(c.grams>0)
  assert.equal(edge(c),null)
  const copy=restore(JSON.parse(JSON.stringify(pack(new Clay(c)))))
  assert.deepEqual(copy.coils,c.coils)
  assert.deepEqual(copy.section,c.section)
  assert.equal(copy.failure,'')
  assert.ok(copy.coils.every(j=>j.strength===1))
  assert.throws(()=>restore({...pack(c),coils:[{band:42,strength:1.1}]}))
  assert.ok(!validRows([{radius:Infinity}]))
})
test('Skipping preparation and blending leaves a ridge and a localized kiln crack',()=>{
  const b=new CoilBuild()
  layer(b)
  work(b,1,1)
  b.advance()
  b.advance()
  work(b,0,1)
  b.advance()
  layer(b)
  const weak=coilClay(b.rows)
  const good=coilClay(b.rows.map(row=>({...row,score:1,slip:1,blend:1})))
  const seam=weak.coils[1]
  assert.ok(weak.wallMM(seam.band)<good.wallMM(seam.band))
  const recipe={program:'Standard',depth:1,coats:1}
  assert.equal(firingProfile(good,recipe).crack,null)
  const fired=firingProfile(restore(pack(weak)),recipe)
  assert.equal(fired.crack,seam.band)
  assert.equal(fired.peak.cause,'Weak coil seam')
})

test('Rocking the stick adds work but holding it still does not repeat a sweep',()=>{
  const b=new CoilBuild()
  b.tick(.1,0,0)
  b.tick(.1,1,1,0,.6)
  const first=b.progress
  b.tick(.1,1,1,0,.6)
  assert.ok(b.progress-first<first)
})

test('The bench compares the current coil with its supporting layer',()=>{
  const b=new CoilBuild()
  assert.equal(layerShape(b.rows),'')
  layer(b,1,0)
  assert.match(layerShape(b.rows),/^Straight/)
  layer(b,1,1)
  assert.match(layerShape(b.rows),/^Flaring/)
  assert.match(layerShape(b.rows,{radius:.80}),/^Narrowing/)
  layer(b,1,-1)
  assert.match(layerShape(b.rows),/^Narrowing/)
})
