import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Clay, shapes, volume, maxMass, pigments } from './clay.js'
import { Throwing } from './throwing.js'
import { restore } from './updates.js'
import { mixRumble, Rumble, frameMeter } from './rumble.js'

const idle = { left:0, right:0, lift:0 }
const input = { angle:1, pressure:0, gauge:.3, tool:'Hands', moisture:.6 }

test('weight scales every form to the specified wet mass while throwing and smoothing', () => {
  for (const form of shapes) {
    const clay = Clay.blank(form)
    clay.mass = maxMass(form)
    const check = () => {
      assert.ok(Math.abs(volume(clay.section)*clay.scale**3*1.8 - clay.mass) < 1e-8, form)
      assert.ok(Math.max(...clay.section.map(([r])=>r*clay.scale)) < 1.78,form)
    }
    check()
    for (let i = 0; i < 180; i++) clay.step(1/60,1,1,1)
    check()
    for (let i = 0; i < 100; i++) clay.step(1/60,0,1,0,'Rib')
    check()
  }
})

test('heavier clay takes longer to open, wet hands reduce friction and rib flattens ridges', () => {
  function open(mass,wet) {
    const c = new Clay()
    c.mass = mass
    c.step(.25,0,1,0,'Hands',null,wet)
    return c.open
  }
  assert.ok(open(.5,1) > open(5,1))
  assert.ok(open(2,1) > open(2,0))
  const cup = Clay.blank('Cup')
  cup.mean[35] += .16
  cup.rebuild()
  const radius = cup.contact.r
  cup.step(.04,0,1,0,'Rib')
  assert.ok(cup.contact.r < radius)
})

test('local paint stays on the wall during reshaping, undo, update and reset', () => {
  const game = new Throwing()
  game.reset('Bowl')
  game.wheel.rpm=0
  game.wheel.set(0)
  game.clay.mass = 1
  game.tool = 'Brush'
  game.pigment = pigments.Jade
  game.step(.03,{...idle,right:1})
  game.step(.03,idle)
  const painted = game.clay.marks.slice()
  assert.ok(painted[35].some(cell=>cell?.[0]===pigments.Jade))
  game.tool = 'Hands'
  game.step(.04,{...idle,left:1})
  game.step(.03,idle)
  const dented=game.clay.marks.slice()
  assert.notDeepEqual(dented,painted)
  assert.ok(dented[35].some(cell=>cell?.[0]===pigments.Jade))
  assert.deepEqual(restore(JSON.parse(JSON.stringify(game.clay))),game.clay)
  game.tool = 'Brush'
  game.step(.02,{...idle,left:1})
  assert.ok(game.clay.marks.every(row=>!row || row.every(cell=>!cell?.[0])))
  game.undo()
  assert.deepEqual(game.clay.marks,dented)
  game.undo()
  assert.deepEqual(game.clay.marks,painted)
  game.reset()
  assert.equal(game.clay.mass,1)
  assert.ok(game.clay.marks.every(row=>!row || row.every(cell=>!cell?.[0])))
})

test('wheel pulses are continuous and touch reacts to material, tool and pressure', () => {
  const mix = state => mixRumble({...input,...state},.35,.7)
  const wheel = mix({})
  assert.ok(wheel.strongMagnitude > 0)
  assert.notEqual(mix({angle:0}).strongMagnitude,wheel.strongMagnitude)
  const press = mix({pressure:1})
  assert.ok(press.strongMagnitude > mix({pressure:.4}).strongMagnitude)
  assert.ok(press.strongMagnitude > mix({pressure:1,gauge:.1}).strongMagnitude)
  assert.ok(press.strongMagnitude > mix({pressure:1,tool:'Brush'}).strongMagnitude)
  assert.ok(press.weakMagnitude < mix({pressure:1,tool:'Rib'}).weakMagnitude)
  const log = []
  const motor = {playEffect:(mode,data)=>{log.push({mode,...data})},reset:()=>log.push('stop')}
  const rumble = new Rumble()
  for (let i=0;i<200;i++) rumble.update(motor,i,input,.35,.7)
  assert.equal(log.length,2)
  assert.ok(log[0].duration>180)
  rumble.update(motor,201,{...input,pressure:1},.35,.7)
  assert.equal(log[2].strongMagnitude,press.strongMagnitude)
  rumble.update(motor,202,input,0,0)
  assert.equal(log.at(-1),'stop')
})

test('frame meter uses render timestamps and includes slow frames', () => {
  const fps = frameMeter()
  for (let i=0;i<36;i++) assert.equal(fps(i*1000/60),undefined)
  assert.equal(fps(600),60)
  assert.equal(fps(1600),1)
})
