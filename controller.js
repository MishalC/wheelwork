import { directMotor, transport } from './dualsense.js'
import { Rumble, handCue } from './rumble.js'
// Standard Gamepad mapping uses button 6 for L2, 7 for R2 and axis 1 for left Y.
export function analog(value, deadzone = .055) {
  return Math.sign(value) * Math.max(0, Math.abs(value) - deadzone) / (1 - deadzone)
}

export function controllerName(pad) {
  if (!pad) return 'Mouse & keyboard'
  if (/dualsense|054c.*0(?:ce6|df2)/i.test(pad.id)) return 'DualSense'
  if (/dualshock\s*4|054c.*(?:05c4|09cc|0ba0)/i.test(pad.id)) return 'DualShock 4'
  return 'Gamepad'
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

// Choose the stronger right-stick axis to avoid rotating the view when
// adjusting wheel speed. Both axes remain analog after the dead zone.
export function rightStick(pad) {
  const x = analog(pad?.axes[2] ?? 0, .18)
  const y = analog(pad?.axes[3] ?? 0, .18)
  return Math.abs(x) > Math.abs(y) ? { speed:x, rise:0 } : { speed:0, rise:y ? -y : 0 }
}

export function feedback(ui, getPad) {
  const { direct: toggle, status } = ui
  let direct = null, hid
  // An embedded view or a managed browser can restrict HID independently
  // from the Gamepad API. Continue to support normal gamepad input there.
  try {
    const policy = document.permissionsPolicy ?? document.featurePolicy
    if (!policy?.features?.().includes('hid') || policy.allowsFeature('hid')) hid = navigator.hid
  } catch {}
  function resistance(left, right = left) {
    if (ui.triggers.checked) direct?.resistance(left,right)
    else direct?.resistance(0)
  }
  function clearDirect(message) {
    direct = null
    ui.triggers.disabled = true
    toggle.textContent = 'Connect DualSense'
    status.textContent = message
    rumble.failed = false
  }
  ui.triggers.onchange = () => resistance(0)
  hid?.addEventListener('disconnect', event => {
    if (event.device === direct?.device) {
      stop()
      clearDirect('Controller disconnected.')
    }
  })
  toggle.onclick = async () => {
    toggle.disabled = true
    try {
      if (direct) {
        const motor = direct
        stop()
        await motor.reset()
        await motor.device.close()
        clearDirect('Direct feedback off.')
        return
      }
      if (!hid) {
        status.textContent = 'Open the game in its own tab in desktop Chrome or Edge for controller access.'
        return
      }
      const [device] = await hid.requestDevice({ filters: [{ vendorId: 0x054c, productId: 0x0ce6 }] })
      if (!device) {
        status.textContent = 'No device selected. Pair the controller first or connect a USB data cable.'
        return
      }
      if (!transport(device)) {
        status.textContent = 'No compatible output report. Try a USB data cable.'
        return
      }
      if (!device.opened) await device.open()
      stop()
      rumble.failed = false
      direct = directMotor(device, () => {
        clearDirect('Output failed. Close other controller software and reconnect.')
        device.close().catch(() => {})
      })
      toggle.textContent = 'Disconnect ' + direct.connection
      ui.triggers.disabled = false
      status.textContent = direct.connection + ' connected. Try Test rumble.'
      await direct.reset()
    } catch (error) {
      status.textContent = error.name === 'SecurityError' ?
        'HID access is blocked. Open the game in its own desktop Chrome tab and allow HID devices in site settings.' :
        error.name === 'NotAllowedError' ? 'Allow access to the DualSense in Chrome.' :
        'Controller unavailable. Close Steam or DS4Windows and reconnect with a data cable.'
    } finally { toggle.disabled = false }
  }
  const rumble = new Rumble()
  let testUntil = 0, testTimer, cues
  function stop() {
    clearTimeout(testTimer)
    testUntil = 0
    cues = null
    const active = rumble.last
    rumble.stop()
    if (active !== direct) direct?.reset()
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
  function test(left,right) {
    const motor = direct ?? getPad()?.vibrationActuator
    if (!motor?.playEffect) return
    rumble.failed = false
    const duration = left && right ? 400 : 850
    clearTimeout(testTimer)
    testUntil = performance.now() + duration
    resistance(left && !right ? 85 : 0, right && !left ? 85 : 0)
    rumble.play(motor, { strongMagnitude:left ? .8 : 0, weakMagnitude:right ? .6 : 0 }, duration)
    testTimer = setTimeout(stop, duration)
  }
  ui.testRumble.onclick = () => test(true,true)
  ui.testLeft.onclick = () => test(true,false)
  ui.testRight.onclick = () => test(false,true)
  ui.controls.addEventListener('close',stop)
  return (pad, time, state) => {
    const motor = direct ?? pad?.vibrationActuator
    const canPlay = !!motor?.playEffect
    const message = time < testUntil ? 'Testing…' : direct ? direct.connection + ' rumble' :
      !pad ? 'Press a controller button to connect.' :
      !canPlay || rumble.failed ? (controllerName(pad)==='DualShock 4' ? 'PS4 rumble unavailable in this browser.' : 'Connect your DualSense below.') : 'Browser rumble available'
    if (ui.rumbleStatus.textContent !== message) ui.rumbleStatus.textContent = message
    ui.testRumble.disabled = ui.testLeft.disabled = ui.testRight.disabled = !canPlay
    if (time < testUntil && canPlay) return
    if (state.paused) {
      cues = null
      if (rumble.last) stop()
      else resistance(0)
      return
    }
    const previous=cues
    cues = state.contacts && {
      left:handCue(state.contacts.left,time,previous?.left,state.angle),
      right:handCue(state.contacts.right,time,previous?.right,state.angle)
    }
    if (!cues && state.tool==='Hands' && state.pressure && state.gauge<.05) {
      const warning=handCue({pressure:state.pressure,mm:100*state.gauge,thin:true},time,previous?.left)
      cues={left:warning,right:warning}
    }
    rumble.update(motor, time, {...state,cues}, ui.wheelMix.value / 100, ui.clayMix.value / 100)
    if (cues) resistance(cues.left.force,cues.right.force)
    else {
      const load = state.pressure * (.3 + .7 * Math.min(1, state.gauge / .42))
      resistance(state.pressure ? 30 + 5 * Math.round(load * 18) : 0)
    }
  }
}
