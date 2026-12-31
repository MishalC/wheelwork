import test from 'node:test'
import assert from 'node:assert/strict'
import { Clay, floorHeight } from './clay.js'
import { Wire } from './finish.js'
import { Trim } from './trim.js'
import { pack, restore } from './updates.js'

test('Wire must stop and lock. Timing changes the floor and the remaining mass', () => {
  const clay = Clay.blank('Bowl')
  const wire = new Wire()
  wire.lock(8)
  assert.equal(wire.locked,false)
  const high = wire.slice(clay)
  wire.advance(Math.PI/2.6,0,{},true)
  assert.equal(wire.progress,0)
  wire.lock(0)
  const height = wire.height
  wire.advance(1,0,{},true)
  assert.equal(wire.height,height)
  const low = wire.slice(clay)
  assert.ok(high.grams < low.grams && low.grams < clay.grams)
  assert.ok(high.foot[0]>low.foot[0])
  assert.equal(clay.foot[0],0)
})

function mounted() {
  const t = new Trim(Clay.blank('Bowl'))
  t.advance(1,0,0,0,0)
  t.advance(2,45,1,1,0)
  return t
}

test('Remounting needs rotation and even pressure, then a release to arm the loop',()=>{
  const t = new Trim(Clay.blank('Vase'))
  t.advance(1,0,0,0,0)
  t.advance(3,0,1,1,0)
  assert.equal(t.offset,.155)
  t.advance(5,45,.45,1,0)
  assert.ok(t.offset>0)
  t.advance(2,45,1,1,0)
  assert.ok(t.ready)
  t.advance(1,45,1,1,0)
  assert.equal(t.depth,0)
  assert.equal(t.startGrams,t.clay.grams)
})

test('Radial cuts leave a standing ring. Each undo restores geometry and weight',()=>{
  const t = mounted()
  t.advance(1,45,0,0,-1)
  for (let i=0;i<12;i++) t.advance(.1,45,1,.7,1)
  const grams = t.clay.grams
  assert.ok(grams<t.startGrams)
  assert.ok(t.clay.foot[0]>0)
  assert.equal(t.clay.foot[33],0)
  t.advance(1,45,0,0,1)
  t.advance(.4,45,0,1,0)
  assert.ok(t.clay.grams<grams)
  assert.equal(t.clay.foot[33],0)
  t.undo()
  assert.equal(t.clay.grams,grams)
  t.undo()
  assert.equal(t.clay.grams,t.startGrams)
})

test('Cutting through stops the loop until undo. New and old shelf pieces load',()=>{
  const t = mounted()
  t.advance(.1,45,0,0,0)
  t.advance(.5,45,0,1,0)
  t.advance(.1,45,0,0,0)
  const saved = JSON.parse(JSON.stringify(pack(t.clay)))
  for (let i=0;i<300 && !t.through;i++) t.advance(1/30,45,0,1,0)
  assert.ok(t.through)
  t.undo()
  assert.deepEqual(restore(saved).profile,t.clay.profile)
  assert.equal(restore(saved).grams,t.clay.grams)
  saved.foot[0]=floorHeight+1
  assert.throws(()=>restore(saved))
  delete saved.foot
  delete saved.underside
  assert.equal(restore(saved).grams,t.startGrams)
})

test('The stopped loop cuts a single patch and saves it',()=>{
  const t=mounted()
  t.advance(.1,0,0,0,0)
  t.advance(.1,0,0,.6,0)
  const row=t.clay.underside[11]
  assert.ok(row.some(y=>y>0))
  assert.ok(row.filter(y=>y===0).length>80)
  assert.deepEqual(restore(pack(t.clay)).underside,t.clay.underside)
  t.undo()
  assert.equal(t.clay.underside[11],null)
})
