import test from 'node:test'
import assert from 'node:assert/strict'
import { crc32 } from 'node:zlib'
import { Clay, volume } from './clay.js'
import { Throwing } from './throwing.js'
import { Wheel } from './wheel.js'
import { Wire } from './finish.js'
import { mixRumble } from './rumble.js'
import { pack, restore } from './updates.js'
import { rightStick } from './controller.js'
import { usbReport, bluetoothReport, directMotor, transport } from './dualsense.js'

const idle = { left:0, right:0, lift:0 }
function run(game, seconds, input = idle) {
  for (let i = 0; i < seconds * 30; i++) game.step(1/30, input)
}
function vase() {
  const game = new Throwing()
  game.reset('Vase')
  return game
}

test('Right stick selects one axis and ignores drift', () => {
  const stick = (x,y) => rightStick({ axes:[0,0,x,y] })
  assert.deepEqual(stick(.1,.1), {speed:0,rise:0})
  assert.deepEqual(stick(.2,-1), {speed:0,rise:1})
  assert.deepEqual(stick(-1,.2), {speed:-1,rise:0})
})

test('Wheel coasts, stops work and vibration, and resumes the selected speed', () => {
  const game = new Throwing()
  const wheel = game.wheel
  wheel.set(200)
  assert.equal(wheel.target,150)
  wheel.advance(.1,3.5)
  assert.ok(wheel.rpm > 45 && wheel.rpm < 150)
  wheel.set(87)
  wheel.toggle()
  run(game,1)
  const stopped = wheel.angle
  run(game,2,{...idle,right:1})
  assert.equal(game.clay.open,0)
  assert.equal(wheel.angle,stopped)
  const feedback = rpm => mixRumble({rpm, angle:0, pressure:0, gauge:.3, moisture:.5}, .7, .5)
  assert.deepEqual(feedback(wheel.rpm), {strongMagnitude:0,weakMagnitude:0})
  wheel.toggle()
  run(game,1)
  assert.equal(wheel.rpm,87)
  assert.ok(feedback(87).strongMagnitude > feedback(45).strongMagnitude)
})

test('Motor acceleration depends on mass and rotation integrates across ramp and coast', () => {
  const light = new Wheel(), heavy = new Wheel()
  for(const wheel of [light,heavy]) wheel.set(120)
  light.advance(.1,1)
  heavy.advance(.1,5)
  assert.ok(light.rpm > heavy.rpm)
  light.advance(.9,1)
  const other = new Wheel()
  other.set(120)
  other.advance(1,1)
  assert.ok(Math.abs(light.angle-other.angle)<1e-9)
})

test('Waterlogged walls collapse off power without losing clay and can be rescued with undo', () => {
  const g = vase()
  const height = g.clay.height, material = volume(g.clay.section)
  g.wheel.set(0)
  for (let i=0;i<4;i++) g.wet()
  const before = g.strokes.length
  run(g,.5)
  assert.equal(g.condition,'Unstable')
  assert.equal(g.clay.height,height)
  run(g,4.5)
  assert.equal(g.condition,'Collapsing')
  assert.ok(g.clay.height < height * .8 && g.clay.lean.at(-1)>0)
  assert.ok(Math.abs(volume(g.clay.section)-material)<1e-9)
  assert.equal(g.strokes.length, before+1)
  const restored = restore(JSON.parse(JSON.stringify(pack(g.clay))))
  assert.deepEqual(restored.section, g.clay.section)
  assert.deepEqual(restored.lean,g.clay.lean)
  assert.equal(restored.water,g.clay.water)
  g.undo()
  run(g,3)
  assert.equal(g.clay.height,height)
  assert.equal(g.clay.lean.at(-1),0)
})

test('Thin walls can sag when dry and wheel speed increases the load', () => {
  const g = vase()
  assert.ok(g.clay.stability(0).peak < 1 && g.clay.stability(150).peak > 1)
  const height = g.clay.height
  run(g,2,{...idle,right:1})
  run(g,3)
  assert.equal(g.clay.water,.4)
  assert.equal(g.condition,'Sagging')
  assert.ok(g.clay.height < height && g.clay.lean.at(-1)>0)
})

test('A single splash is safe and the rib sheds surplus water', () => {
  const g = vase()
  g.wet()
  run(g,3)
  assert.equal(g.condition,'Stable')
  g.wet()
  g.wet()
  assert.ok(g.clay.stability(45).peak > 1)
  g.tool = 'Rib'
  run(g,2,{...idle,right:1})
  assert.equal(g.condition,'Stable')
  assert.equal(g.clay.lean.at(-1),0)
  assert.ok(g.clay.water < .5)
})

test('Open tabs can migrate clay saved before water and sag were introduced', () => {
  const old = pack(Clay.blank('Cup'))
  delete old.lean
  delete old.water
  const c = restore(old)
  assert.equal(c.water,.4)
  assert.ok(c.lean.every(x=>!x))
  assert.throws(()=>restore({...old,water:2}))
})

test('Wire needs a stopped wheel, both triggers and a downward stroke, then lifts', () => {
  const wire = new Wire()
  const pull = {left:1,right:1,lift:-1}
  wire.advance(1,10,pull,false)
  wire.lock(0)
  wire.advance(1,0,{...pull,right:0},false)
  wire.advance(1,0,{...pull,lift:1},false)
  assert.equal(wire.progress,0)
  wire.advance(1,0,{...pull,left:.5},false)
  assert.equal(wire.progress,.325)
  wire.advance(2,0,idle,true)
  wire.advance(.5,0,idle,false)
  assert.equal(wire.progress,1)
  assert.equal(wire.lift,1)
  assert.equal(wire.tension,0)
})

function fakeDevice(reportId) {
  const log = []
  return { log, collections:[{children:[{outputReports:[{reportId}]}]}],
    async sendReport(id, bytes) { log.push({id,bytes}) } }
}
test('DualSense transports use the advertised output ID and correct packet layout', () => {
  assert.equal(transport(fakeDevice(2)),'USB')
  assert.equal(transport(fakeDevice(49)),'Bluetooth')
  assert.equal(transport(fakeDevice(42)),null)
  const common=usbReport(.8,.6,85)
  assert.equal(common.length,47)
  assert.deepEqual([...common.slice(0,4)],[15,0,153,204])
  for (const offset of [10,21]) assert.deepEqual([...common.slice(offset,offset+3)],[1,40,85])
  const bt=bluetoothReport(common,19)
  assert.equal(bt.length,77)
  assert.deepEqual([...bt.slice(0,2)],[48,16])
  assert.deepEqual(bt.slice(2,49),common)
  const checksum = crc32(Buffer.from([0xa2,0x31,...bt.slice(0,73)]))
  assert.equal(new DataView(bt.buffer).getUint32(73,true),checksum)
})

for (const id of [2,49]) test('Direct report '+id+' updates triggers and stops both motors without Gamepad rumble support', async () => {
  const device=fakeDevice(id)
  const motor=directMotor(device,assert.fail)
  const offset=id===2?0:2
  const common=()=>device.log.at(-1).bytes.slice(offset)
  await motor.resistance(40)
  await motor.playEffect('dual-rumble',{strongMagnitude:.8,weakMagnitude:.6,duration:10})
  assert.equal(device.log.at(-1).id,id)
  assert.equal(common()[3],204)
  assert.equal(common()[12],40)
  await new Promise(resolve=>setTimeout(resolve,25))
  assert.equal(common()[2]+common()[3],0)
  assert.equal(common()[12],40)
  await motor.reset()
  assert.equal(common()[10],5)
  assert.equal(common()[21],5)
  assert.equal(common()[12],0)
})

test('Hard stationary pressure warns, can be released and eventually ruins the throw', () => {
  const g = vase()
  const volumeBefore = volume(g.clay.section)
  const press = {...idle,right:1}
  run(g,1.6,press)
  assert.equal(g.condition,'Buckling')
  run(g,1)
  assert.equal(g.stress,0)
  run(g,4,press)
  assert.equal(g.clay.failure,'Wall folded')
  assert.equal(g.wheel.target,0)
  assert.ok(Math.abs(volume(g.clay.section)-volumeBefore)<1e-8)
  g.undo()
  assert.equal(g.clay.failure,'')
  assert.ok(g.wheel.target>0)
})

test('Overwet vase can slump past recovery and stop', () => {
  const g = vase()
  for(let i=0;i<4;i++) g.wet()
  run(g,9)
  assert.equal(g.clay.failure,'Slumped')
  assert.equal(g.wheel.rpm,0)
})

test('Interior carving removes material, cuts through and undoes independently of painted sides', () => {
  const g = vase()
  const press = {...idle,right:1}
  g.tool = 'Brush'
  run(g,.1,press)
  run(g,.1)
  g.inside = true
  g.pattern = 'Diamonds'
  run(g,.1,press)
  run(g,.1)
  const prev = restore(JSON.parse(JSON.stringify(pack(g.clay))))
  assert.ok(prev.marks.some(row=>row?.some(cell=>cell?.[1])))
  assert.ok(prev.marks[35].some(cell=>cell?.[0]))
  g.tool = 'Carve'
  run(g,.3,press)
  assert.equal(g.clay.contact.r,prev.contact.r)
  assert.ok(g.clay.grams<prev.grams)
  assert.ok(g.clay.marks[35].some(cell=>cell?.[3]>0 && !cell[1]))
  assert.ok(g.clay.marks[35].some(cell=>cell?.[0]))
  run(g,25,press)
  assert.equal(g.clay.failure,'Cut through')
  g.undo()
  assert.deepEqual(g.clay,prev)
})

test('Rib pressure shapes from the active face', () => {
  const shape = inside => {
    const g = vase()
    g.tool = 'Rib'
    g.inside = inside
    run(g,.5,{...idle,right:1})
    const displacement=g.clay.marks[35].map(cell=>cell?.[4] ?? 0)
    assert.ok(displacement.includes(0))
    return inside ? Math.max(...displacement) : Math.min(...displacement)
  }
  assert.ok(shape(true)-shape(false)>.04)
})

test('Centering needs a spinning wheel and balanced triggers, and can be undone', () => {
  const g = new Throwing()
  const initial = g.clay.eccentricity
  const squeeze = {...idle,left:1,right:1}
  assert.ok(initial>0)
  g.wheel.rpm = 0
  g.wheel.set(0)
  run(g,3,squeeze)
  assert.equal(g.clay.eccentricity,initial)
  g.wheel.toggle()
  run(g,.1,{...idle,right:1})
  run(g,4,{...squeeze,left:.5})
  const partial = g.clay.eccentricity
  assert.ok(partial>0 && partial<initial)
  run(g,.1)
  run(g,3,squeeze)
  assert.equal(g.clay.open,0)
  assert.equal(g.clay.eccentricity,0)
  g.undo()
  assert.equal(g.clay.eccentricity,partial)
})

test('Opening early preserves uneven walls through pulling, shelf reload and firing', () => {
  const shape = centered => {
    const g = new Throwing()
    if (centered) run(g,3,{...idle,left:1,right:1})
    run(g,.1)
    run(g,2,{...idle,right:1})
    run(g,2,{left:1,right:1,lift:1})
    return restore(JSON.parse(JSON.stringify(pack(g.clay))))
  }
  const good = shape(true), uneven = shape(false)
  assert.equal(good.ringOffset(32),good.ringOffset(32,true))
  assert.ok(uneven.ringOffset(32)>uneven.ringOffset(32,true))
  assert.ok(uneven.ringOffset(64)>uneven.ringOffset(0))
  assert.ok(uneven.stability(45).peak>good.stability(45).peak)
  assert.ok(Math.abs(volume(good.section)-volume(uneven.section))<1e-8)
  const old = pack(uneven)
  delete old.eccentricity
  assert.equal(restore(old).eccentricity,0)
  assert.equal(Clay.blank('Vase').eccentricity,0)
})

test('A stopped brush makes one mark. A revolution fills the circumference',()=>{
  const g=vase()
  g.tool='Brush'
  g.wheel.set(0)
  g.wheel.rpm=0
  run(g,.5,{...idle,right:1})
  const count=()=>g.clay.marks[35].filter(cell=>cell?.[0]).length
  assert.ok(count()>0 && count()<6)
  g.wheel.set(45)
  run(g,2,{...idle,right:1})
  assert.equal(count(),112)
})

test('Stopped carving is local and a stationary point can pierce the wall',()=>{
  const g=vase()
  g.tool='Carve'
  g.wheel.rpm=0
  g.wheel.set(0)
  run(g,.1,{...idle,right:1})
  const row=g.clay.marks[35]
  assert.ok(row.some(cell=>cell?.[2]>0))
  assert.ok(row.filter(Boolean).length<5)
  run(g,4,{...idle,right:1})
  assert.equal(g.clay.failure,'Cut through')
})

test('Paired hands lift together, separate heights bend, and volume is conserved',()=>{
  const g=vase()
  const h=g.clay.height
  const v=volume(g.clay.section)
  run(g,.4,{left:.7,right:.7,lift:1,pair:{inside:1,outside:1}})
  assert.ok(g.clay.height>h)
  assert.ok(Math.abs(volume(g.clay.section)-v)<1e-6)
  const prev=g.clay.mean.slice()
  run(g,.5,{left:.6,right:.6,lift:0,pair:{inside:1,outside:-1}})
  assert.ok(g.hands.inside>g.hands.outside)
  assert.notDeepEqual(g.clay.mean,prev)
  assert.ok(Math.abs(volume(g.clay.section)-v)<1e-6)
})
