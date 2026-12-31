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

export function feedback(toggle, status) {
  let hid, writing = false, target = 0, sent = -1, pulse = 0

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
  addEventListener('blur', () => resistance(0))
  addEventListener('pagehide', () => resistance(0))
  return (pad, time, pressure, gauge) => {
    const load = pressure * (.3 + .7 * Math.min(1, gauge / .42))
    resistance(pad && pressure ? 30 + 5 * Math.round(load * 18) : 0)
    if (pressure && time > pulse && pad?.vibrationActuator?.playEffect) {
      pulse = time + 100
      pad.vibrationActuator.playEffect('dual-rumble', {
        duration: 105, strongMagnitude: .21 * load, weakMagnitude: .36 * load
      }).catch(() => {})
    }
  }
}
