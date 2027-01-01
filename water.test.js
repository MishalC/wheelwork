import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Throwing} from './throwing.js'
import {transfer,capacity} from './water.js'
import {resonance} from './sound.js'

test('A partial left or right dip changes just that hand without soaking the pot',()=>{
  const g=new Throwing()
  g.handMoisture={left:.1,right:.7}
  transfer(g,'left',.25)
  assert.deepEqual(g.handMoisture,{left:.35,right:.7})
  transfer(g,'right',2)
  assert.deepEqual(g.handMoisture,{left:.35,right:1})
  assert.equal(transfer(g,'right',1),0)
  assert.equal(g.clay.water,.4)
})

test('Sponge conserves transferred water and must be wrung out at capacity',()=>{
  const g=new Throwing()
  g.clay.water=.96
  const total=()=>g.clay.water+capacity*g.sponge
  transfer(g,'absorb',2)
  assert.equal(g.sponge,1)
  assert.equal(transfer(g,'absorb',2),0)
  assert.equal(total(),.96)
  transfer(g,'wring',.5)
  assert.equal(g.sponge,.5)
  const after=total()
  transfer(g,'absorb',.25)
  assert.equal(g.sponge,.75)
  transfer(g,'dampen',.6)
  assert.ok(Math.abs(after-total())<1e-9)
})

test('Dry clay, saturated clay and empty sponge have hard transfer limits',()=>{
  const g=new Throwing()
  assert.equal(transfer(g,'absorb',1),0)
  assert.equal(transfer(g,'dampen',1),0)
  transfer(g,'soak',1)
  g.clay.water=.98
  transfer(g,'dampen',1)
  assert.equal(g.clay.water,1)
  assert.ok(g.sponge>.9)
  transfer(g,'wring',1)
  assert.equal(g.sponge,0)
  assert.equal(g.clay.water,1)
})

test('Sponge application is frame-rate independent',()=>{
  const run=fps=>{
    const g=new Throwing()
    g.clay.water=.75
    for(let i=0;i<fps;i++) transfer(g,'absorb',.55/fps)
    return g.clay.water
  }
  assert.ok(Math.abs(run(30)-run(120))<1e-9)
})

test('A small vessel rings higher and cracks shorten resonance',()=>{
  const cup=resonance(1,.5,false),large=resonance(2,1,false),cracked=resonance(1,.5,true)
  assert.ok(cup.hz>large.hz)
  assert.ok(cracked.decay<cup.decay/5 && cracked.hz<cup.hz)
})

test('Undo restores the sponge and clay together, including an empty sponge',()=>{
  const g=new Throwing()
  g.clay.water=.7
  g.remember(new g.clay.constructor(g.clay),g.sponge)
  transfer(g,'absorb',1)
  assert.equal(g.sponge,1)
  g.undo()
  assert.equal(g.sponge,0)
  assert.equal(g.clay.water,.7)
})
