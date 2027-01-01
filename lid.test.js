import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Clay } from './clay.js'
import { mouth,lidFit,lidProfile } from './lid.js'
import { blankPart } from './parts.js'
import { pack,restore } from './updates.js'
import { Pour } from './pour.js'
import { guide,lessons } from './lessons.js'

const fired={coats:1}
function teapot(clearance=2.5,depth=11) {
  const c=Clay.blank('Cup')
  c.parts=[blankPart('Spout')]
  c.lid={width:mouth(c,depth)-clearance,depth,rise:10,knob:14}
  return c
}

test('Lid collar follows the neck and survives shelf storage independently',()=>{
  const c=teapot()
  const copy=restore(JSON.parse(JSON.stringify(pack(c))))
  assert.deepEqual(copy.lid,c.lid)
  assert.equal(lidFit(copy,fired).label,'Seated')
  assert.equal(Math.min(...lidProfile(copy.lid).map(p=>p[1])),-11)
  copy.lid.width=Infinity
  assert.throws(()=>restore(pack(copy)),/Invalid lid/)
  assert.ok(Number.isFinite(c.lid.width))
})

test('Extra glaze can bind a close fit, shallow and wide gaps lose retention',()=>{
  const c=teapot(1)
  assert.equal(lidFit(c,fired).label,'Seated')
  assert.equal(lidFit(c,{coats:3}).label,'Too tight')
  assert.equal(lidFit(teapot(25),fired).label,'Too small')
  const good=lidFit(teapot(),fired)
  for(const weak of [teapot(8),teapot(2.5,3)]) {
    assert.equal(lidFit(weak,fired).label,'Loose')
    assert.ok(lidFit(weak,fired).limit<good.limit)
  }
})

test('A seated lid survives a moderate pour, falls at high tilt and stays off until refill',()=>{
  const p=new Pour(teapot(),fired)
  p.step(50,.1)
  assert.equal(p.fall,0)
  assert.equal(p.spill,0)
  p.step(91,.1)
  p.step(0,.1)
  assert.ok(p.fall>0 && p.spill>0)
  assert.ok(Math.abs(p.left+p.spill+p.clean+p.drips-p.full)<1e-8)
  p.refill()
  assert.equal(p.left,p.full)
  assert.equal(p.spill+p.fall,0)
  const loose=new Pour(teapot(9),fired)
  loose.step(50,.1)
  assert.ok(loose.fall>0)
})

test('All five lessons respond to centering, opening and form without changing clay',()=>{
  const c=new Clay()
  assert.equal(Object.keys(lessons).length,5)
  for(const type in lessons) assert.equal(guide(c,type)[0],'Center the lump')
  c.eccentricity=0
  assert.equal(guide(c,'Teapot')[0],'Open the well')
  c.open=1
  c.rebuild()
  const before=JSON.stringify(pack(c))
  for(const type in lessons) assert.equal(guide(c,type)[0],type==='Plate'?'Spread outward':'Lift the wall')
  assert.equal(JSON.stringify(pack(c)),before)
})
