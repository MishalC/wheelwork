import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recordInk} from './ink.js'
import {Clay} from './clay.js'
import {pack,restore} from './updates.js'

const tau=Math.PI*2
function paint(c,seconds,{pattern='Band',speed=.0125,from=.3,band=30,drift=0}={}) {
  let at=from
  for(let i=0;i<seconds*60;i++) {
    const y=band+drift*i
    recordInk(c,0,{angle:at*tau,band:y},{band:y+drift},speed*tau,pattern,.6,'#e7a23e')
    at+=speed
  }
  return at-from
}
test('a minute of banding stays small and covers the same path',()=>{
  const c={}
  const turns=paint(c,60)
  assert.ok(c.ink.length<50,c.ink.length+' marks')
  const covered=c.ink.reduce((sum,s)=>sum+s[3]-s[1],0)
  assert.ok(Math.abs(covered-turns)<1e-6)
  for(const s of c.ink) assert.ok(s[1]>-.5 && s[3]<1.5 && s[2]===30 && s[4]===30)
  const clay=Clay.blank('Vase')
  clay.ink=c.ink
  assert.deepEqual(restore(JSON.parse(JSON.stringify(pack(clay)))).ink,c.ink)
})
test('both directions join up, and a turn back starts a new mark',()=>{
  const c={}
  paint(c,1,{speed:-.0125})
  assert.ok(c.ink.length<=2)
  const n=c.ink.length, last=c.ink.at(-1)
  recordInk(c,0,{angle:last[3]*tau,band:30},{band:30},.2,'Band',.6,'#e7a23e')
  assert.equal(c.ink.length,n+1)
})
test('spirals keep their slope, and washes keep every layer',()=>{
  const spiral={}, wash={}
  paint(spiral,4,{drift:.01})
  for(const s of spiral.ink) assert.ok(Math.abs(s[4]-s[2])<.16)
  paint(wash,1,{pattern:'Wash'})
  assert.equal(wash.ink.length,60)
})
test('undo still has the shorter mark',()=>{
  const c={}
  paint(c,.2)
  const before=c.ink, copy=structuredClone(before)
  paint(c,.2,{from:before.at(-1)[3]})
  assert.notEqual(c.ink,before)
  assert.deepEqual(before,copy)
})
