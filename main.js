import { Throwing } from './throwing.js'
import { studio } from './studio.js'
import { controls, feedback } from './controller.js'

const game = new Throwing()
const view = studio(game.clay)
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]))
const dialog = document.querySelector('dialog')
const vibrate = feedback(ui.usb, ui.status)
const keys = new Set()
let drag = null

ui.undo.onclick = () => game.undo()
ui.reset.onclick = () => game.reset()
ui.settings.onclick = () => {
  keys.clear()
  dialog.showModal()
}
addEventListener('keydown', e => {
  if (dialog.open || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
  if (e.code === 'KeyZ') game.undo()
  else if (e.code === 'KeyR') game.reset()
  else keys.add(e.code)
})
addEventListener('keyup', e => keys.delete(e.code))
addEventListener('blur', () => {
  keys.clear()
  drag = null
  game.stop()
})

const { canvas } = view
canvas.onpointerdown = e => {
  if (drag || e.button !== 0) return
  const hit = view.hit(e.clientX, e.clientY)
  if (!hit) return
  canvas.setPointerCapture(e.pointerId)
  const clay = game.clay
  if (clay.open === 1) {
    // Choose the ring nearest the pointer in world height, accounting for stretch.
    let lo = 0, hi = 1
    for (let i = 0; i < 10; i++) {
      clay.hand = (lo + hi) / 2
      if (clay.contact.y < hit.y) lo = clay.hand
      else hi = clay.hand
    }
  }
  drag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, side: hit.x < 0 ? -1 : 1, opening: clay.open < 1 }
}
canvas.onpointermove = e => {
  if (!drag) return
  drag.dx = (e.clientX - drag.x) * drag.side
  drag.dy = drag.y - e.clientY
}
canvas.onlostpointercapture = canvas.onpointerup = () => { drag = null }

function mouseInput() {
  if (drag.opening) return { left: 0, right: 1, lift: 0 }
  if (drag.dy > Math.max(6, Math.abs(drag.dx))) {
    return { left: 1, right: 1, lift: Math.min(1, drag.dy / 70) }
  }
  const force = Math.max(-1, Math.min(1, drag.dx / 70))
  return { left: Math.max(0, -force), right: Math.max(0, force), lift: 0 }
}

const colors = { Terracotta: '#b96140', Porcelain: '#eddfc9', Celadon: '#749888', Basalt: '#494341' }
for (const [name, color] of Object.entries(colors)) {
  const btn = document.createElement('button')
  btn.title = name
  btn.setAttribute('aria-label', name)
  btn.style.backgroundColor = color
  ui.colors.append(btn)
  btn.onclick = () => {
    for (const swatch of ui.colors.children) swatch.setAttribute('aria-pressed', swatch === btn)
    ui.material.textContent = name
    view.color(color)
  }
  if (name === 'Terracotta') btn.click()
}

function label(el, value) {
  if (el.textContent !== value) el.textContent = value
}

// A preview embedded without gamepad permission should still be playable.
const isDualSense = pad => /dualsense|054c.*0ce6/i.test(pad.id)
function getPad() {
  try {
    const pads = Array.from(navigator.getGamepads?.() ?? []).filter(p => p?.mapping === 'standard')
    return pads.find(isDualSense) ?? pads[0]
  } catch (error) {
    if (error.name !== 'SecurityError') throw error
    ui.info.title = 'Open the game in a separate browser tab for gamepad access.'
  }
}

let lastDevice
function showControls(pad) {
  const name = !pad ? 'Mouse & keyboard' : isDualSense(pad) ? 'DualSense' : 'Gamepad'
  if (name === lastDevice) return
  lastDevice = name
  label(ui.info, name)
  ui.info.classList.toggle('connected', !!pad)
  const labels = pad
    ? ['L2','R2','Stick ↕','L2','R2','L2 + R2 + ↑','□','△']
    : ['A','D','W S','A','D','A + D + W','Z','R']
  const fields = ['leftLabel','rightLabel','moveKey','innerKey','outerKey','pullKey','undoKey','resetKey']
  fields.forEach((id, i) => label(ui[id], labels[i]))
}

function showState(pad, input) {
  const clay = game.clay
  const opening = clay.open < 1
  const stage = opening ? 1 : clay.height < 1.55 ? 2 : 3
  const { gauge } = clay.contact
  const up = pad ? 'push the left stick up' : 'press W'
  const down = pad ? 'move the left stick down' : 'hold S'
  const both = pad ? 'L2 and R2' : 'A and D'
  let hint
  if (opening) {
    hint = pad ? 'Hold R2 to press into the center and make a well.' : 'Hold D or press and hold on the lump to make a well.'
  } else if (game.openedWithRight) {
    hint = pad ? 'Keep R2 held, squeeze L2 and push the left stick up.' : 'Keep holding D, then hold A and W to pull. Or release and drag upwards.'
  } else if (clay.hand > .96) {
    const shape = pad ? 'L2 or R2' : 'A or D'
    hint = 'Shape the rim with ' + shape + '. Release pressure and ' + down + ' to start another pass.'
  } else if (stage === 2) {
    hint = 'Hold ' + both + ' together and ' + up + ' to pull the wall taller.'
  } else {
    hint = pad ? 'Squeeze L2 to narrow or R2 to widen. Use the left stick to move along the wall.' : 'Press A to narrow or D to widen. Move with W and S, or drag sideways.'
  }
  label(ui.stage, 'Throwing · 0' + stage + ' / 03')
  label(ui.title, ['','Open the center','Pull the walls','Shape the pot'][stage])
  label(ui.hint, hint)
  label(ui.height, (clay.height * 10).toFixed(1))
  label(ui.detail, opening ? 'Opening' : 'Wall thickness')
  label(ui.value, opening ? String(Math.floor(clay.open * 100)) : (gauge * 100).toFixed(1))
  label(ui.unit, opening ? '%' : 'mm')
  label(ui.outerAction, opening ? 'Open' : 'Widen')
  ui.undo.disabled = !game.strokes.length
  ui.left.style.width = input.left * 100 + '%'
  ui.right.style.width = input.right * 100 + '%'
}

let prev = 0, last = {}
view.animate(time => {
  const dt = Math.min(.10, (time - prev) / 1000)
  prev = time
  const pad = getPad()
  const paused = !document.hasFocus() || dialog.open
  const buttons = controls(pad, keys)
  const input = paused ? {left: 0, right: 0, lift: 0} : drag ? mouseInput() : buttons
  if (!paused) {
    if (buttons.reset && !last.reset) game.reset()
    else if (buttons.undo && !last.undo) game.undo()
  }
  last = buttons
  const changed = game.step(dt, input)
  const pressure = Math.max(input.left, input.right)
  vibrate(pad, time, changed && !drag ? pressure : 0, game.clay.contact.gauge || .48)
  showControls(pad)
  showState(pad, input)
  view.draw(game.clay, dt, pressure)
})
