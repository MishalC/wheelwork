import test from 'node:test'
import assert from 'node:assert/strict'
import { thumb } from './tablet.js'
import { Throwing } from './throwing.js'
import { volume } from './clay.js'
import { controllerName, controls } from './controller.js'
import { Rumble } from './rumble.js'

test('Opposing thumb pads match pressure and allow independent finger travel',()=>{
  assert.deepEqual(thumb(true,22,-42),thumb(false,-22,-42))
  assert.deepEqual(thumb(true,-120,5),{force:0,lift:0})
  assert.deepEqual(thumb(false,-100,100),{force:1,lift:-1})
  assert.ok(thumb(true,8,-34).lift>0)
  assert.ok(thumb(true,12,0).force>thumb(true,0,0).force)
})

test('Raising two thumbs pulls a wall and preserves the wet clay volume',()=>{
  const game=new Throwing()
  game.reset('Cup')
  const {height,section}=game.clay
  const inside=thumb(true,10,-50), outside=thumb(false,-10,-50)
  for (let i=0;i<30;i++) game.step(1/60,{
    left:inside.force,right:outside.force,lift:inside.lift,
    pair:{inside:inside.lift,outside:outside.lift}
  })
  assert.ok(game.clay.height>height)
  assert.ok(Math.abs(volume(section)-volume(game.clay.section))<1e-6)
})

test('PS4 standard mapping reads pressure, movement, undo and reset and accepts browser rumble',()=>{
  const sent=[]
  const pad={
    id:'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)',
    mapping:'standard',axes:[0,-.6,0,0],
    buttons:Array.from({length:17},()=>({value:0})),
    vibrationActuator:{playEffect:(mode,options)=>{sent.push({mode,options})}}
  }
  assert.equal(controllerName(pad),'DualShock 4')
  assert.equal(controllerName({id:'054c-05c4-Wireless Controller'}),'DualShock 4')
  assert.equal(controllerName({id:'DUALSHOCK 4 Wireless Controller'}),'DualShock 4')
  assert.equal(controllerName({id:'054c-0ce6-Wireless Controller'}),'DualSense')
  assert.equal(controllerName({id:'Wireless Controller'}),'Gamepad')
  pad.buttons[2].value=1
  pad.buttons[6].value=.4
  pad.buttons[7].value=.8
  const input=controls(pad,new Set())
  assert.ok(input.left>0 && input.left<input.right && input.right<1 && input.lift>0)
  assert.ok(input.undo && !input.reset)
  pad.buttons[3].value=1
  assert.ok(controls(pad,new Set()).reset)
  new Rumble().update(pad.vibrationActuator,1,{angle:0,rpm:45,moisture:.6,pressure:input.right,gauge:.25},.4,.7)
  assert.equal(sent[0].mode,'dual-rumble')
  assert.ok(sent[0].options.strongMagnitude>0 && sent[0].options.weakMagnitude>0)
})
