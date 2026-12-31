import { Rumble } from './rumble.js'
// Standard Gamepad mapping uses button 6 for L2, 7 for R2 and axis 1 for left Y.
export function analog(value, deadzone = .055) {
  return Math.sign(value) * Math.max(0, Math.abs(value) - deadzone) / (1 - deadzone)
}

export function controls(pad, keys) {
  const button = i => pad?.buttons[i]?.value ?? 0
  const up = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
  return {
    left: keys.has('KeyA') ? 1 : analog(button(6)),
    right: keys.has('KeyD') ? 1 : analog(button(7)),
    lift: up || analog(-(pad?.axes[1] ?? 0), .15),
    undo: button(2) > .5,
    reset: button(3) > .5
  }
}

export function feedback(ui, getPad) {
  const { usb: toggle, status } = ui
  let hid, writing = false, target = 0, sent = -1

  // Queue the latest force, including release if focus changes during a write.
  async function resistance(force) {
    target = force
    if (!hid?.opened || writing) return
    writing = true
    try {
      while (target !== sent) {
        const next = target
        const bytes = new Uint8Array(47)
        bytes[0] = 12
        for (const offset of [10, 21]) {
          bytes[offset] = next ? 1 : 5
          bytes[offset+1] = 40
          bytes[offset+2] = next
        }
        await hid.sendReport(2, bytes)
        sent = next
      }
    } catch {
      status.textContent = 'USB output failed · unplug controller to reset'
      hid = null
    } finally { writing = false }
  }
  toggle.onclick = async () => {
    toggle.disabled = true
    try {
      if (hid?.opened) {
        await resistance(0)
        await hid.close()
        hid = null
        status.textContent = 'Resistance off'
        return
      }
      const [device] = await navigator.hid.requestDevice({ filters: [{ vendorId: 0x054c, productId: 0x0ce6 }] })
      if (!device) return
      if (!device.collections.some(c => c.outputReports.some(r => r.reportId === 2))) throw Error()
      await device.open()
      hid = device
      sent = -1
      status.textContent = 'USB resistance on'
    } catch {
      status.textContent = 'Use Chrome or Edge with a wired standard DualSense'
    } finally { toggle.disabled = false }
  }
  const rumble = new Rumble()
  let testUntil = 0
  function stop() {
    testUntil = 0
    rumble.stop()
    resistance(0)
  }
  for (const event of ['blur', 'pagehide', 'gamepaddisconnected']) addEventListener(event, stop)
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
  addEventListener('gamepadconnected', () => { rumble.failed = false })
  for (const name of ['wheel', 'clay']) {
    const slider = ui[name + 'Mix']
    const key = 'wheelwork.' + name
    try { slider.value = localStorage.getItem(key) ?? slider.value } catch {}
    slider.oninput = () => {
      ui[name + 'Level'].value = slider.value + '%'
      try { localStorage.setItem(key, slider.value) } catch {}
    }
    slider.oninput()
  }
  ui.testRumble.onclick = () => {
    const motor = getPad()?.vibrationActuator
    if (!motor?.playEffect) return
    rumble.failed = false
    testUntil = performance.now() + 400
    rumble.play(motor, { strongMagnitude: .58, weakMagnitude: .38 }, 400)
  }
  return (pad, time, state) => {
    const motor = pad?.vibrationActuator
    const canPlay = !!motor?.playEffect
    const message = !pad ? 'Press a controller button to connect.' : !canPlay ? 'No rumble support in this browser.'
      : rumble.failed ? 'Rumble unavailable. Reconnect and test.' : time < testUntil ? 'Testing…' : 'Rumble available'
    if (ui.rumbleStatus.textContent !== message) ui.rumbleStatus.textContent = message
    ui.testRumble.disabled = !canPlay
    if (time < testUntil && canPlay) return
    if (state.paused) {
      if (rumble.last || target) stop()
      return
    }
    const load = state.pressure * (.3 + .7 * Math.min(1, state.gauge / .42))
    resistance(pad && state.pressure ? 30 + 5 * Math.round(load * 18) : 0)
    rumble.update(motor, time, state, ui.wheelMix.value / 100, ui.clayMix.value / 100)
  }
}
