import test from 'node:test'
import assert from 'node:assert/strict'
import { Throwing } from './throwing.js'
import { sectors, tau } from './surface.js'

function studio() {
  const game=new Throwing()
  game.reset('Cup')
  game.tool='Brush'
  game.wheel.rpm=game.wheel.target=0
  game.wheel.angle=1.2
  return game
}

test('a stopped-wheel stroke keeps its bend across the seam between frames and undoes once',()=>{
  const game=studio(), path={}
  for (const [i,band] of [[-8,20],[0,36],[8,20]]) {
    game.paintSample(path,{angle:i*tau/sectors,band,inside:false},.65,false)
  }
  for (const [i,b] of [[sectors-8,20],[sectors-4,28],[0,36],[4,28],[8,20]]) {
    assert.equal(game.clay.marks[b][i][0],game.pigment)
  }
  assert.ok(!game.clay.marks[20][0])
  game.undo()
  assert.ok(!game.clay.marks.some(Boolean))
})

test('inside taps, misses and erasing stay local on a stationary wheel',()=>{
  const game=studio(), path={}
  game.inside=true
  const hit={angle:0,band:25,inside:true}
  game.paintSample(path,hit,1,false)
  game.paintSample(path,null,1,false)
  game.paintSample(path,{...hit,angle:Math.PI},1,false)
  const row=game.clay.marks[25]
  assert.equal(row[0][1],game.pigment)
  assert.equal(row[0][0],null)
  assert.equal(row[sectors/4],null)
  game.paintSample({},hit,1,true)
  assert.equal(game.clay.marks[25][0][1],null)
  assert.equal(game.clay.marks[25][sectors/2][1],game.pigment)
})

import {detailMode,detailInput} from './detail.js'

test('Brush detail waits for coast-down and preserves weight and motor settings',()=>{
  const g=studio()
  assert.ok(detailMode(g))
  g.wheel.rpm=1
  assert.ok(!detailMode(g))
  g.wheel.rpm=0
  g.wheel.target=45
  assert.ok(!detailMode(g))
  g.wheel.target=0
  const spin=turn=>g.step(.1,{turn,left:0,right:0,lift:0})
  const angle=g.wheel.angle
  spin(1)
  assert.ok(g.wheel.angle>angle)
  assert.ok(!g.clay.marks.some(Boolean))
  spin(-1)
  assert.equal(g.wheel.angle,angle)
  assert.equal(g.wheel.target,0)
  g.tool='Hands'
  assert.ok(!detailMode(g))
  spin(1)
  assert.equal(g.wheel.angle,angle)
})
test('Manual turning paints only the traversed arc and undoes as one stroke',()=>{
  const g=studio()
  g.wheel.angle=g.azimuth
  for(let i=0;i<5;i++) g.step(.1,{turn:2,left:0,right:1,lift:0})
  const row=g.clay.marks[35]
  for(let i=1;i<=17;i++) assert.equal(row[112-i][0],g.pigment)
  assert.equal(row[56],null)
  assert.equal(g.wheel.rpm,0)
  g.undo()
  assert.ok(!g.clay.marks.some(Boolean))
})
test('Zoom limits, precision turn and reset',()=>{
  const motion=(zoom,rise,speed,reset=false)=>detailInput(zoom,{rise,speed},new Set(),2,reset)
  assert.equal(motion(1,1,0).zoom,4)
  assert.equal(motion(4,-1,0).zoom,1)
  assert.equal(motion(3,1,0,true).zoom,1)
  assert.equal(motion(1,0,1).turn,4*motion(4,0,1).turn)
})
