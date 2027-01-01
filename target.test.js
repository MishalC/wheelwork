import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Clay } from './clay.js'
import { target,compare } from './target.js'
import { lessons } from './lessons.js'

function matched(type) {
  const c=new Clay()
  c.open=1
  c.rebuild()
  const {height,radius}=target(type)
  for(let i=0;i<=64;i++) c.section[6+i]=[radius(i/64),.16+(height-.16)*i/64]
  return c
}

test('Five lesson silhouettes fit the fixed foot and scale with clay weight',()=>{
  for(const type of Object.keys(lessons)) {
    const c=matched(type)
    assert.equal(c.section[6][0],.9)
    assert.equal(compare(c,type).score,100)
    c.mass=.5
    assert.equal(compare(c,type).action,'Close fit')
    assert.equal(compare(c,type).score,100)
  }
})

test('Arrow picks the largest deviation and correct radial direction',()=>{
  const c=matched('Cup')
  c.section[38][0]-=.2
  c.section[62][0]+=.12
  assert.equal(compare(c,'Cup').action,'Widen middle')
  assert.equal(compare(c,'Cup').band,32)
  const score=compare(c,'Cup').score
  c.section[38][0]+=.2
  assert.equal(compare(c,'Cup').action,'Narrow shoulder')
  assert.ok(compare(c,'Cup').score>score)
})

test('Fresh open clay needs lifting except for a plate, and an overshoot stops lift advice',()=>{
  const c=new Clay()
  c.open=1
  c.rebuild()
  for(const type of Object.keys(lessons)) {
    const {action}=compare(c,type)
    if(type==='Plate') assert.match(action,/Widen/)
    else assert.equal(action,'Pull up')
  }
  c.section[70][1]=3
  assert.equal(compare(c,'Vase').action,'Above target')
})
