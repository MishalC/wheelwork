import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Clay, volume } from './clay.js'
import { controls } from './controller.js'
import { Throwing } from './throwing.js'

const initialVolume = volume(new Clay().section)
const neutral = { left: 0, right: 0, lift: 0 }
const open = { ...neutral, right: 1 }
const pull = { left: 1, right: 1, lift: 1 }

function hold(game, input, seconds, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) game.step(1/fps, input)
}
function lumpToCup() {
  const game = new Throwing()
  hold(game, open, 2)
  game.step(1/60, neutral)
  return game
}
function checkVolume(clay) {
  assert.ok(Math.abs(volume(clay.section) - initialVolume) < 1e-10)
}

test('a solid dome opens continuously, with a protected floor and no loss of clay', () => {
  const game = new Throwing()
  const clay = game.clay
  assert.equal(clay.open, 0)
  assert.equal(clay.height, clay.section.at(-1)[1])
  let last = clay.height
  for (let i = 0; i < 100; i++) {
    game.step(1/60, open)
    checkVolume(game.clay)
    const floor = game.clay.section.at(-1)[1]
    assert.ok(floor <= last && floor >= .16)
    last = floor
  }
  assert.equal(game.clay.open, 1)
  assert.equal(last, .16)
  const section = game.clay.section
  hold(game, open, 2)
  assert.equal(game.clay.section, section)
  assert.equal(game.strokes.length, 1)
})

test('pinching only draws clay on the upstroke, with force proportional to trigger travel', () => {
  const game = lumpToCup()
  const before = game.clay.height
  hold(game, { ...pull, lift: 0 }, 1)
  assert.equal(game.clay.height, before)
  assert.equal(game.strokes.length, 1)
  hold(game, pull, 3)
  const tall = game.clay.height
  assert.ok(tall > before * 1.5)
  assert.ok(game.clay.contact.gauge < .25)
  checkVolume(game.clay)
  hold(game, { ...pull, lift: -1 }, 3)
  assert.equal(game.clay.height, tall)
  assert.equal(game.clay.hand, 0)
  const light = lumpToCup()
  hold(light, { ...pull, left: .4, right: .4 }, 3)
  assert.ok(light.clay.height > before && light.clay.height < tall)
})

test('inside pressure widens and thins the contacted wall, outside pressure narrows it', () => {
  const game = lumpToCup()
  hold(game, { ...neutral, lift: 1 }, .8)
  const initial = game.clay.contact
  hold(game, open, .5)
  assert.ok(game.clay.contact.r > initial.r)
  assert.ok(game.clay.contact.gauge < initial.gauge)
  checkVolume(game.clay)
  game.step(1/60, neutral)
  game.undo()
  assert.deepEqual(game.clay.contact, initial)
  hold(game, { ...neutral, left: 1 }, .5)
  assert.ok(game.clay.contact.r < initial.r)
  checkVolume(game.clay)
})

test('a continuous throw separates opening from pulling for undo', () => {
  const game = new Throwing()
  hold(game, open, 2)
  hold(game, pull, 2)
  assert.equal(game.strokes.length, 2)
  game.undo()
  const opened = game.clay.section
  hold(game, pull, .5)
  assert.equal(game.clay.section, opened)
  game.step(1/60, neutral)
  game.undo()
  assert.equal(game.clay.open, 0)
})

test('repeated pulls and long presses stay bounded with a positive wall and stable floor', () => {
  const game = lumpToCup()
  for (let pass = 0; pass < 5; pass++) {
    hold(game, pull, 3)
    hold(game, { ...neutral, lift: -1 }, 1.5)
    hold(game, pass % 2 ? open : { ...neutral, left: 1 }, 5)
    hold(game, { ...neutral, lift: -1 }, 3)
    const clay = game.clay
    checkVolume(clay)
    assert.ok(clay.height < 3.5)
    for (let i = 0; i <= 128; i++) {
      clay.hand = i / 128
      const { r, gauge } = clay.contact
      assert.ok(r <= 1.461 && gauge >= .059 && r - gauge >= .099)
    }
  }
  const tall = game.clay.height
  game.reset()
  assert.equal(game.clay.open, 0)
  game.undo()
  assert.equal(game.clay.height, tall)
})

test('moving the stick without pressure is reversible and independent of frame rate', () => {
  const results = [20, 60, 144].map(fps => {
    const game = lumpToCup()
    hold(game, { ...neutral, lift: 1 }, 1, fps)
    hold(game, { ...neutral, lift: -1 }, 1, fps)
    assert.ok(game.clay.hand < 1e-10)
    assert.equal(game.strokes.length, 1)
    hold(game, pull, 3, fps)
    return game.clay.height
  })
  assert.ok(Math.max(...results) - Math.min(...results) < .005)
})

test('standard DualSense input maps analog triggers, dead zones, and face buttons', () => {
  const pad = { buttons: Array.from({length: 8}, () => ({value: 0})), axes: [0, -.12] }
  const read = () => controls(pad, new Set())
  pad.buttons[6].value = .04
  assert.equal(read().left, 0)
  assert.equal(read().lift, 0)
  pad.buttons[6].value = .55
  pad.buttons[7].value = 1
  pad.axes[1] = -1
  assert.ok(read().left > .5 && read().left < .55)
  assert.equal(read().right, 1)
  assert.equal(read().lift, 1)
  pad.buttons[2].value = 1
  assert.ok(read().undo && !read().reset)
  pad.buttons[3].value = 1
  assert.ok(read().reset)
  const keys = controls(null, new Set(['KeyA', 'KeyD', 'KeyW']))
  assert.deepEqual(keys, { ...pull, undo: false, reset: false })
})
