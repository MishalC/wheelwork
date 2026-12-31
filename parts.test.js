import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Clay } from './clay.js'
import { fitting,bore } from './fittings.js'
import { blankPart, layout, fields } from './parts.js'
import { pack,restore } from './updates.js'
import { firingProfile } from './kiln.js'
import { sectors } from './surface.js'
import { Bond } from './join.js'

for (const kind of ['Handle','Spout']) test(kind+' has independently adjustable geometry and receives glaze',()=>{
  const c=Clay.blank('Cup')
  const part=blankPart(kind)
  for (const f of fields) assert.notDeepEqual(layout(c,part),layout(c,{...part,[f]:.9}))
  const mesh=fitting(c,part,'#b96140')
  const fired=fitting(c,part,'#b96140',{coats:2,depth:1},'#135587')
  const attr=mesh.geometry.attributes
  assert.ok(attr.position.array.every(Number.isFinite))
  assert.ok(attr.normal.array.every(Number.isFinite))
  assert.notDeepEqual(attr.color.array,fired.geometry.attributes.color.array)
  if(kind==='Spout') assert.equal(attr.position.count,2*49*24)
})
test('Spout opens both sides of the vessel wall',()=>{
  const c=Clay.blank('Cup')
  const g=new T.LatheGeometry(c.profile.map(([x,y])=>new T.Vector2(x,y)),sectors)
  const orig=g.index.clone()
  bore(c,blankPart('Spout'),g,orig)
  const removed=Array.from(orig.array).filter((i,k)=>g.index.array[k]!==i)
  assert.ok(removed.some(i=>i%c.profile.length<109))
  assert.ok(removed.some(i=>i%c.profile.length>129))
})
test('Independent attachment copies persist, invalid controls rejected and weak joints raise kiln stress',()=>{
  const source=Clay.blank('Cup')
  source.parts=[blankPart('Handle'),blankPart('Spout')]
  const c=restore(JSON.parse(JSON.stringify(pack(source))))
  assert.deepEqual(c.parts,source.parts)
  c.parts[0].strength=.1
  const recipe={program:'Standard',coats:1,depth:1}
  const bad=firingProfile(c,recipe)
  assert.equal(bad.peak.cause,'Weak handle joint')
  assert.ok(bad.peak.stress>firingProfile(source,recipe).peak.stress)
  assert.equal(source.parts[0].strength,1)
  c.parts[1].reach=40
  assert.throws(()=>restore(pack(c)))
})
test('Attachment work requires each scoring pass, slip, balanced seating and smoothing',()=>{
  const b=new Bond()
  for(let i=0;i<5;i++){
    b.step(.1,0,0,0)
    for(let n=0;n<60;n++) b.step(.1,0,.6,0)
    if(i===3) {
      assert.equal(b.stage,3)
      for(let n=0;n<20;n++) b.step(.1,.6,.6,-1)
    }
    assert.equal(b.stage,i+1)
  }
  assert.ok(b.strength>.99)
})
