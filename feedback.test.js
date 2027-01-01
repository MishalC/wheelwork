import test from 'node:test'
import assert from 'node:assert/strict'
import { Clay } from './clay.js'
import { handContacts, sectors, sector } from './surface.js'
import { handCue, Rumble, mixRumble } from './rumble.js'
import { directMotor } from './dualsense.js'

const cue = (pressure,mm=14,time=0,previous) => handCue({pressure,mm,thin:mm<5},time,previous)
const state = (left,right) => ({rpm:45,pressure:1,moisture:.6,angle:0,cues:{left,right}})

test('Hand samples follow the rotating groove, height and clay scale',()=>{
  const clay=Clay.blank('Cup')
  const b=35, a=sector(Math.PI/2)
  const groove=clay.section[6+b][0]-clay.section[154-b][0]-.04/clay.scale
  clay.marks[b]=Array(sectors).fill(null)
  clay.marks[b][a]=[null,null,groove,0,0]
  const sample=(angle,active=true)=>handContacts(clay,{inside:b/64,outside:.3},angle,{left:.35,right:.7},active)
  assert.ok(Math.abs(sample(0).left.mm-4)<1e-8)
  assert.ok(sample(0).left.thin && !sample(0).right.thin)
  assert.ok(!sample(Math.PI).left.thin)
  assert.equal(sample(0).right.pressure,.7)
  assert.equal(sample(0,false).left.pressure,0)
})

test('Each hand has its own pressure, resistance and thin-wall pulse clock',()=>{
  const light=cue(.25), heavy=cue(.9), thin=cue(.9,4,217)
  assert.ok(heavy.force>light.force && heavy.vibration>light.vibration)
  assert.ok(thin.pulse)
  const gap=cue(.9,4,397,thin)
  assert.ok(!gap.pulse && gap.force<thin.force && gap.vibration<thin.vibration)
  assert.ok(cue(.9,2,397,thin).pulse)
  assert.ok(!cue(.9,5).pulse)
  const released=cue(0,2,397,thin)
  assert.equal(released.force+released.vibration,0)
  assert.ok(cue(.9,4,398,released).pulse)
  const mix=left=>mixRumble(state(left,light),.4,.7)
  assert.equal(mix(thin).weakMagnitude,mix(gap).weakMagnitude)
  assert.ok(mix(thin).strongMagnitude>mix(gap).strongMagnitude)
  assert.deepEqual(mixRumble(state(heavy,light),0,0),{strongMagnitude:0,weakMagnitude:0})
})

test('Hand changes interrupt the previous pulse without waiting for a refresh',()=>{
  const rumble=new Rumble()
  const log=[]
  const motor={playEffect:(mode,e)=>{ log.push(e) }}
  rumble.update(motor,0,state(cue(1),cue(0)),0,1)
  rumble.update(motor,1,state(cue(0),cue(1)),0,1)
  assert.equal(log.length,2)
  assert.ok(log[0].strongMagnitude>0 && !log[0].weakMagnitude)
  assert.ok(log[1].weakMagnitude>0 && !log[1].strongMagnitude)
})

for (const reportId of [2,49]) test('Independent trigger and motor channels on report '+reportId,async()=>{
  const log=[]
  const motor=directMotor({
    collections:[{outputReports:[{reportId}]}],
    async sendReport(id,data){ log.push(data.slice(id===2 ? 0 : 2)) }
  },assert.fail)
  const play=(strongMagnitude,weakMagnitude)=>motor.playEffect('dual-rumble',{strongMagnitude,weakMagnitude,duration:100})
  await Promise.all([play(.8,0),motor.resistance(96,0)])
  assert.equal(log.length,1)
  const read=()=>[3,2,21,23,10,12].map(i=>log.at(-1)[i])
  assert.deepEqual(read(),[204,0,1,96,5,0])
  await Promise.all([play(0,.6),motor.resistance(0,44)])
  assert.deepEqual(read(),[0,153,5,0,1,44])
  await motor.resistance(80,35)
  assert.deepEqual(read(),[0,153,1,80,1,35])
  await motor.reset()
  assert.deepEqual(read(),[0,0,5,0,5,0])
})

test('Dry friction is progressive, per hand and independent of the wheel bed',()=>{
  const grip=moisture=>handCue({pressure:.75,mm:12,thin:false,moisture},100,null,.25)
  const wet=grip(1), tacky=grip(.3), dry=grip(.02)
  for(const key of ['force','vibration']) assert.ok(dry[key]>tacky[key] && tacky[key]>wet[key])
  const output=(l,r)=>mixRumble(state(l,r),.5,.7)
  assert.equal(output(dry,wet).weakMagnitude,output(wet,wet).weakMagnitude)
  assert.equal(output(wet,dry).strongMagnitude,output(wet,wet).strongMagnitude)
  assert.ok(output(dry,wet).strongMagnitude>output(wet,wet).strongMagnitude)
  assert.ok(output(wet,dry).weakMagnitude>output(wet,wet).weakMagnitude)
  const off=handCue({pressure:0,moisture:0,mm:4,thin:true},100)
  assert.equal(off.force+off.vibration,0)
})

test('Dry drag leaves room for thin-wall pulses and rewetting preserves their timing',()=>{
  const sample={pressure:1,mm:4,thin:true,moisture:0}
  const tap=handCue(sample,200)
  const gap=handCue(sample,300,tap)
  const wet=handCue({...sample,moisture:1},310,gap)
  assert.ok(tap.force>gap.force && gap.force>wet.force)
  assert.ok(tap.vibration>gap.vibration && gap.vibration>wet.vibration)
  assert.equal(wet.start,200)
  assert.ok(!wet.pulse)
})
