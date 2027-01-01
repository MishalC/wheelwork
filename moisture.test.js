import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Clay,footSteps } from './clay.js'
import { Throwing } from './throwing.js'
import { pack } from './updates.js'
import { SlipFilm } from './moisture.js'

test('Dry hands retain more water and repeated dips still soak the clay',()=>{
  const game=new Throwing()
  game.moisture=0
  game.wet()
  assert.equal(game.moisture,1)
  assert.ok(Math.abs(game.clay.water-.435)<1e-9)
  game.wet()
  assert.ok(Math.abs(game.clay.water-.575)<1e-9)
  for(let i=0;i<5;i++) game.wet()
  assert.equal(game.clay.water,1)
})

test('Dry grip moves less clay than a lubricated grip with equal trigger pressure',()=>{
  const radius=moisture=>{
    const c=Clay.blank('Cup')
    c.hand=.5
    c.step(.08,0,.8,0,'Hands',null,moisture)
    return c.contact.r
  }
  assert.ok(radius(0)<radius(.25) && radius(.25)<radius(.9))
})

test('Dry tracks darken on rewetting and fade without changing the shelf piece',()=>{
  const c=Clay.blank('Cup')
  c.hand=.5
  const snapshot=JSON.stringify(pack(c))
  const film=new SlipFilm(c.profile.length)
  const index=footSteps-1+6+32
  const step=(dt,wet,p)=>film.step(c,dt,wet,p,null,null,'Hands')
  step(.25,0,1)
  assert.ok(film.values[index]<-.8)
  assert.equal(film.values[index+14],0)
  step(.25,1,1)
  assert.ok(film.values[index]>.8)
  step(16,1,0)
  assert.ok(film.values[index]<.01)
  assert.equal(JSON.stringify(pack(c)),snapshot)
})

test('Paired hands deposit slip only at each pressed face and height',()=>{
  const c=Clay.blank('Vase')
  const film=new SlipFilm(c.profile.length)
  const offset=footSteps-1
  film.step(c,.2,.9,1,{inside:.25,outside:.75},{left:{pressure:1},right:{pressure:0}},'Hands')
  assert.ok(film.values[offset+154-16]>.8)
  assert.equal(film.values[offset+6+16],0)
  assert.equal(film.values[offset+6+48],0)
})

test('The working trigger dries faster across both control modes and rewet restores both',()=>{
  for(const pair of [undefined,{inside:0,outside:0}]) {
    const game=new Throwing()
    game.reset('Cup')
    game.clay.hand=.45
    const press=(left,right)=>game.step(1/30,{left,right,lift:0,pair})
    for(let i=0;i<60;i++) press(.45,0)
    const {left,right}=game.handMoisture
    assert.ok(left<right && right>.59)
    for(let i=0;i<60;i++) press(0,.45)
    assert.ok(Math.abs(game.handMoisture.left-game.handMoisture.right)<1e-8)
    game.wet()
    assert.deepEqual(game.handMoisture,{left:1,right:1})
  }
})

test('Wet and dry fingers leave different tracks during the same pull',()=>{
  const c=Clay.blank('Cup')
  const film=new SlipFilm(c.profile.length)
  film.step(c,.25,.02,1,{inside:.5,outside:.5},
    {left:{pressure:1,moisture:.02},right:{pressure:1,moisture:.9}},'Hands')
  assert.ok(film.values[footSteps-1+154-32]<-.7)
  assert.ok(film.values[footSteps-1+6+32]>.8)
})
