import test from 'node:test'
import assert from 'node:assert/strict'
import { Clay, volume } from './clay.js'
import { Throwing } from './throwing.js'
import { Trim } from './trim.js'
import { splitBody, slab } from './split.js'
import { pack, restore } from './updates.js'
import { Wire } from './finish.js'

for (const form of ['Cup','Vase','Plate','Bowl']) test('Split '+form+' at actual height and restore both sections',()=>{
  const source=Clay.blank(form)
  const wire=new Wire()
  wire.original=source
  wire.split=true
  for (const level of [0,.5,1]) {
    wire.level=level
    const [lower,upper]=splitBody(source,wire.height)
    assert.ok(Math.abs(lower.height-wire.height)<1e-6)
    assert.ok(Math.abs(upper.actualHeight+lower.actualHeight-source.actualHeight-slab)<1e-6)
    assert.equal(lower.section[70][0],upper.section[6][0])
    for (const piece of [lower,upper]) {
      const copy=restore(JSON.parse(JSON.stringify(pack(piece))))
      assert.deepEqual(copy.profile,piece.profile)
      assert.ok(copy.grams>0)
      assert.equal(copy.grams,piece.grams)
    }
  }
})

test('a locked split holds its height and keeps paint on the correct halves',()=>{
  const source=Clay.blank('Vase')
  source.paint[4]='#254d95'
  source.innerPaint[60]='#254d95'
  const wire=new Wire()
  wire.original=source
  wire.split=true
  wire.lock(0)
  const height=wire.height
  wire.advance(2,0,{left:1,right:1,lift:-1},false)
  assert.equal(wire.progress,1)
  assert.equal(wire.height,height)
  const [bottom,top]=splitBody(source,height)
  assert.ok(bottom.paint.includes('#254d95') && !top.paint.includes('#254d95'))
  assert.ok(top.innerPaint.includes('#254d95') && !bottom.innerPaint.includes('#254d95'))
})

for (const form of ['Cup','Vase','Bowl','Plate']) test('Independently remount, pull and trim both halves of a '+form,()=>{
  const source=Clay.blank(form)
  const halves=splitBody(source,(source.section[6][1]+source.section[70][1])/2)
  const original=JSON.stringify(halves.map(pack))
  for (const piece of halves) {
    const game=new Throwing()
    game.mountSplit(restore(JSON.parse(JSON.stringify(pack(piece)))))
    const step=(left,right,lift=0)=>game.step(1/60,{left,right,lift})
    const c=game.clay
    const initial=volume(c.profile)
    for(let i=0;i<90;i++) step(.1,1)
    assert.ok(c.mountOffset>0)
    for(let i=0;i<180;i++) step(1,1)
    assert.ok(!c.mountOffset)
    assert.deepEqual(c.profile,piece.profile)
    step(0,0)
    for(let i=0;i<36;i++) step(.8,.8,.7)
    assert.ok(c.height>piece.height)
    assert.ok(Math.abs(volume(c.profile)-initial)<1e-7)
    assert.deepEqual(c.foot,piece.foot)
    step(0,0)
    const pulled=c.section
    for(let i=0;i<10;i++) step(0,.5)
    assert.notDeepEqual(c.section,pulled)
    game.undo()
    assert.deepEqual(game.clay.section,pulled)
    const trim=new Trim(game.clay)
    assert.equal(trim.limit,piece.section[1][0])
    for(let i=0;i<200;i++) trim.advance(1/60,45,1,1,0)
    assert.ok(trim.ready)
    trim.advance(.02,45,0,0,0)
    for(let i=0;i<83;i++) trim.advance(1/60,45,0,.48,0)
    assert.ok(trim.clay.grams<trim.startGrams)
    assert.ok(!trim.through)
    const copy=restore(JSON.parse(JSON.stringify(pack(trim.clay))))
    assert.deepEqual(copy.profile,trim.clay.profile)
    assert.equal(original,JSON.stringify(halves.map(pack)))
  }
})
