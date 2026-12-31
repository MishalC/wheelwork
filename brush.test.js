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
