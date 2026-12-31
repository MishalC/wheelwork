import test from 'node:test'
import assert from 'node:assert/strict'
import { Clay } from './clay.js'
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
