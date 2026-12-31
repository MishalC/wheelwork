import test from 'node:test'
import assert from 'node:assert/strict'
import { Clay } from './clay.js'
import { splitBody } from './split.js'
import { Join, edge } from './join.js'
import { Throwing } from './throwing.js'
import { pack, restore } from './updates.js'
import { firingProfile } from './kiln.js'

function halves(form='Cup') {
  const c=Clay.blank(form)
  return splitBody(c,(c.section[6][1]+c.section[70][1])/2)
}
function perform(parts,pressure=.6,dt=1/60) {
  const j=new Join(...parts)
  for(let i=0;i<5;i++){
    j.step(dt,0,0,0)
    for(let n=0;n<800 && j.stage===i;n++) j.step(dt,i===3 ? pressure : 0,pressure,-1)
    assert.equal(j.stage,i+1)
  }
  return j.finish()
}
test('Both edges need scoring, slip, a balanced downward press and a rib pass',()=>{
  const j=new Join(...halves())
  assert.throws(()=>j.finish())
  for(let i=0;i<3;i++) {
    for(let n=0;n<90;n++) j.step(.08,0,.6,0)
    assert.equal(j.stage,i+1)
    j.step(.08,0,0,0)
  }
  for(let n=0;n<90;n++) {
    j.step(.08,.6,.6,1)
    j.step(.08,0,.6,-1)
  }
  assert.equal(j.seated,0)
  assert.throws(()=>j.finish())
})
test('A bad fit and duplicate halves cannot be joined',()=>{
  const [lo,hi]=halves()
  assert.throws(()=>new Join(lo,lo))
  hi.section[6][0]+=.4
  assert.throws(()=>new Join(lo,hi))
})
for (const form of ['Cup','Bowl','Plate','Vase']) test('Join reworked '+form+' halves without their temporary floor',()=>{
  const parts=halves(form).map(part=>{
    const g=new Throwing()
    g.mountSplit(restore(pack(part)))
    for(let i=0;i<150;i++) g.step(.03,{left:1,right:1,lift:0})
    g.step(.03,{left:0,right:0,lift:0})
    for(let i=0;i<15;i++) g.step(.03,{left:.65,right:.65,lift:.8})
    return g.clay
  })
  const [lo,hi]=parts
  lo.paint[0]='#254d95'
  hi.innerPaint[64]='#254d95'
  const original=JSON.stringify(parts.map(pack))
  const c=perform(parts,.6,.097)
  assert.ok(c.seam.strength>.95)
  assert.equal(c.paint[0],lo.paint[0])
  assert.equal(c.innerPaint[64],hi.innerPaint[64])
  assert.deepEqual(c.foot,lo.foot)
  assert.ok(Math.abs(c.height-lo.height-hi.height+.16)<1e-6)
  assert.ok(c.grams<lo.grams+hi.grams)
  assert.ok(c.section.slice(90,155).every(([r])=>r>0))
  assert.equal(edge(c),null)
  const copy=restore(JSON.parse(JSON.stringify(pack(c))))
  assert.deepEqual(copy.profile,c.profile)
  assert.deepEqual(copy.seam,c.seam)
  assert.equal(original,JSON.stringify(parts.map(pack)))
})
test('Heavy pressure weakens a seam during firing',()=>{
  const pieces=halves()
  const gentle=perform(pieces),heavy=perform(pieces,1)
  const recipe={program:'Standard',coats:0}
  assert.ok(heavy.seam.strength<gentle.seam.strength)
  const bad=firingProfile(heavy,recipe)
  assert.ok(bad.peak.stress>firingProfile(gentle,recipe).peak.stress)
  assert.equal(bad.peak.band,heavy.seam.band)
})

test('Extra light passes fill gaps without penalties and pressure is frame-rate independent',()=>{
  const pieces=halves()
  const light=perform(pieces,.43)
  assert.ok(light.seam.strength>.99)
  const fast=perform(pieces,.85,1/90)
  const slow=perform(pieces,.85,.1)
  assert.ok(Math.abs(fast.seam.strength-slow.seam.strength)<.001)
})
