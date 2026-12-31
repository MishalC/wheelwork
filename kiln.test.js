import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Clay } from './clay.js'
import { firingProfile, Kiln, coatsAt, kilnGuide, addCoat } from './kiln.js'
import { pack, restore } from './updates.js'

const standard = {program:'Standard',coats:1,depth:1}

test('Heat cycle depends on moisture, speed, and deposited glaze', () => {
  const c = Clay.blank('Bowl')
  const normal = firingProfile(c,standard)
  assert.equal(normal.crack,null)
  assert.ok(firingProfile(c,{...standard,program:'Fast'}).crack)
  assert.ok(firingProfile(c,{...standard,coats:3}).peak.stress > normal.peak.stress)
  c.water = .9
  assert.ok(firingProfile(c,standard).crack)
  assert.equal(firingProfile(c,{...standard,program:'Slow'}).crack,null)
  assert.deepEqual([...new Set(normal.frames.map(f=>f.label))],['Drying','Heating','Soaking','Cooling'])
  assert.equal(normal.frames.at(-1).temp,20)
})

test('Carving locates the crack and survives a shelf round trip', () => {
  const c = Clay.blank('Cup')
  assert.equal(firingProfile(c,standard).crack,null)
  c.innerCut[35] = c.contact.gauge*.65
  c.rebuild()
  const result = firingProfile(c,standard)
  assert.equal(result.crack,35)
  assert.equal(result.peak.cause,'Deep carving')
  assert.deepEqual(firingProfile(restore(JSON.parse(JSON.stringify(pack(c)))),standard),result)
})

test('Each dip counts only on submerged bands',()=>{
  const recipe = {depths:[.8,.45,.2]}
  assert.deepEqual([.1,.3,.7,.95].map(h=>coatsAt(recipe,h)),[0,1,2,3])
})

test('Trigger pressure governs ramp, soak, cooling and thermal damage',()=>{
  function fire(power) {
    const k = new Kiln(Clay.blank('Bowl'),{program:'Standard',depths:[.7]})
    k.advance(1,0,0)
    assert.equal(k.temp,20)
    for (let i=0; i<150 && k.phase!=='Soaking'; i++) k.advance(.18,power,0)
    assert.equal(k.phase,'Soaking')
    k.advance(.54,1,0)
    assert.ok(k.temp>1215)
    k.advance(.36,0,1)
    k.advance(2,0,0)
    assert.equal(k.phase,'Cooling')
    k.advance(15,0,0)
    assert.equal(k.phase,'Done')
    return k.peak.stress
  }
  assert.ok(fire(.5)<1)
  assert.ok(fire(1)>1)
})

test('Firing cues match the current input, stage, and safe holding range',()=>{
  const guide=(phase,temp,heat=0,vent=0)=>kilnGuide({phase,temp,soak:4},heat,vent,true)
  assert.equal(guide('Drying',20).action,'heat')
  assert.equal(guide('Heating',800,.55).position,.55)
  assert.match(guide('Heating',800,.95).prompt,/Ease off/)
  assert.match(guide('Heating',1120,.5).prompt,/release/)
  assert.equal(guide('Soaking',1144).action,'heat')
  assert.equal(guide('Soaking',1216).action,'vent')
  assert.equal(guide('Soaking',1145).action,'rest')
  assert.equal(guide('Soaking',1215).action,'rest')
  assert.equal(guide('Soaking',1180).position,.5)
  assert.equal(guide('Soaking',1180).count,4)
  assert.equal(guide('Cooling',600).action,'rest')
  assert.match(guide('Cooling',600,0,.5).prompt,/Release/)
})

test('Preview leaves the fired recipe alone and only dipped regions pick up another coat',()=>{
  const first=addCoat(null,'Seafoam',.75)
  const preview=addCoat(first,'Seafoam',.5)
  assert.deepEqual(first.depths,[.75])
  assert.deepEqual([.1,.3,.8].map(y=>coatsAt(preview,y)),[0,1,2])
  assert.equal(addCoat(first,'Seafoam',0),first)
  const full=addCoat(preview,'Seafoam',.25)
  assert.equal(addCoat(full,'Seafoam',1),full)
})
