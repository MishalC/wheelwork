import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Clay } from './clay.js'
import { firingProfile } from './kiln.js'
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
