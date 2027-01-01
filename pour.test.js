import test from 'node:test'
import assert from 'node:assert/strict'
import { Clay, volume } from './clay.js'
import { Throwing } from './throwing.js'
import { pack,restore } from './updates.js'
import { blankPart } from './parts.js'
import { Pour } from './pour.js'

function pot(shape={}) {
  const c=Clay.blank('Cup')
  c.parts=[{...blankPart('Spout'),...shape}]
  return new Pour(c)
}

test('Tilt clears the crest, produces drops then a stream, and stops upright',()=>{
  const p=pot()
  assert.equal(p.step(0,1).ml,0)
  const first=p.step(20,.1)
  assert.ok(first.ml>0 && first.drip)
  const flow=p.step(40,.1)
  assert.ok(flow.ml>first.ml && !flow.drip)
  assert.equal(p.step(0,1).ml,0)
  assert.ok(p.drips>0 && p.clean>0)
})

test('At the same angle the shaped spout changes separation and flow',()=>{
  const short=pot({size:0,reach:0}).step(25,.1)
  const long=pot({size:1,reach:1}).step(25,.1)
  assert.ok(short.ml>0 && short.drip && !long.drip && long.ml>short.ml)
  assert.equal(pot({rise:1}).step(10,.1).ml,0)
})

test('Water is conserved through draining, cutoff and refill',()=>{
  const p=pot()
  for(let i=0;i<600;i++) p.step(95,.05)
  assert.ok(p.left>=0 && p.left<p.full*.3)
  assert.ok(Math.abs(p.full-p.left-p.clean-p.drips)<1e-8)
  p.refill()
  assert.equal(p.left,p.full)
  assert.equal(p.drips+p.clean,0)
})

test('Repeated strokes stretch a centered lump past the old cap and survive saving',()=>{
  const game=new Throwing()
  const c=game.clay, initial=volume(c.section)
  function move(left,right,lift,n) {
    for(let i=0;i<n;i++) game.step(1/60,{left,right,lift})
  }
  move(1,1,0,160)
  move(0,0,0,2)
  move(0,1,0,120)
  move(0,0,0,2)
  move(1,1,1,150)
  const height=c.height
  move(0,0,-1,160)
  move(1,1,1,190)
  assert.ok(!c.failure && c.height>height && Math.max(...c.strain)>1.16)
  assert.ok(Math.abs(volume(c.section)-initial)<1e-9)
  assert.deepEqual(restore(pack(c)).section,c.section)
})

test('A fragile band tears under tension, collapses and can be undone',()=>{
  const game=new Throwing()
  game.reset('Cup')
  const c=game.clay
  c.hand=.5
  c.strain[32]+=Math.log(c.wallMM(32)/1.501)
  c.rebuild()
  const initial=volume(c.section)
  game.step(1/30,{left:1,right:1,lift:1})
  assert.equal(c.failure,'Wall torn')
  assert.ok(Math.abs(volume(c.section)-initial)<1e-9)
  assert.equal(restore(pack(c)).failure,c.failure)
  assert.equal(game.wheel.target,0)
  game.undo()
  assert.equal(game.clay.failure,'')
})
