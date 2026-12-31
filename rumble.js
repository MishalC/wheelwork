// Trigger load and the clay component of rumble share the same sample.
// A thinning wall gives way, then taps the hand that is still pressing.
export function handCue({pressure, mm, thin}, time, previous) {
  // Start immediately on entry so a passing groove gets a warning too.
  const start = pressure && thin ? (previous?.start ?? time) : null
  const pulse = start !== null && (time-start) % (mm<3 ? 180 : 340) < 85
  const load = pressure * (.36 + .64 * Math.min(1,mm/18))
  return {
    start, pulse,
    force: pressure ? 24 + 4*Math.round(24*load) + (pulse ? 28 : 0) : 0,
    vibration: .78*load + (pulse ? .46 : 0)
  }
}

// Short overlapping effects keep the motor running without leaving long
// commands on the controller if a tab stops producing frames.
export function mixRumble({ angle, pressure, gauge, tool, lifting, moisture, rpm = 45, wobble = 0, cues }, wheel, clay) {
  const motor = Math.sqrt(rpm / 45) * wheel * (.35 + .046 * Math.sin(angle) + .018 * Math.sin(angle * 8))
  if (cues) {
    // DualSense compatible rumble maps strong to left and weak to right.
    // Keep the wheel bed independent of either hand's contact.
    const texture = (.96-.16*moisture) * (1+.08*Math.sin(angle*15))
    return {
      strongMagnitude: Math.min(1, motor + clay*texture*cues.left.vibration),
      weakMagnitude: Math.min(1, motor*.34 + clay*texture*cues.right.vibration)
    }
  }
  const resistance = .42 + .58 * Math.min(1, gauge / .42)
  const texture = .9 + .1 * Math.sin(angle * 15)
  const force = clay * pressure * resistance * (1 + .48*wobble*Math.cos(angle))
  const grip = tool === 'Brush' ? .23 : tool === 'Rib' ? .76 : lifting ? 1 : .83
  const friction = tool === 'Brush' ? .49 : tool === 'Rib' ? .95 : .78 - .29 * moisture
  return {
    strongMagnitude: Math.min(1, motor + force * grip * .66),
    weakMagnitude: Math.min(1, motor * .34 + force * friction * texture)
  }
}

export class Rumble {
  last = null
  next = 0
  contact = false
  failed = false

  stop() {
    const motor = this.last
    this.last = null
    this.next = 0
    this.contact = false
    if (motor?.reset) {
      try { Promise.resolve(motor.reset()).catch(() => {}) } catch { /* unplugged */ }
    }
  }

  play(motor, effect, duration) {
    this.last = motor
    const fail = () => { if (this.last === motor) this.failed = true }
    try {
      Promise.resolve(motor.playEffect('dual-rumble', { duration, ...effect }))
        .then(result => { if (result === 'error' || result === 'invalid-parameter') fail() }, fail)
    } catch { fail() }
  }

  update(motor, time, input, wheel, clay) {
    if (this.last && motor !== this.last) this.stop()
    if (!motor?.playEffect || this.failed || ((!wheel || input.rpm === 0) && (!clay || !input.pressure))) {
      if (this.last) this.stop()
      return
    }
    // Send contact and warning edges immediately, even on a handoff
    // where the higher pressure stays constant.
    const side = cue => cue.pulse ? 2 : cue.vibration ? 1 : 0
    const contact = input.cues && clay ? side(input.cues.left) + 4*side(input.cues.right) :
      input.pressure > 0 && clay > 0
    if (this.contact === contact && time < this.next) return
    this.contact = contact
    this.next = time + (contact ? (input.cues ? 40 : 75) : 180)
    const effect = mixRumble(input, wheel, clay)
    if (!effect.strongMagnitude && !effect.weakMagnitude) {
      if (this.last) this.stop()
      return
    }
    this.play(motor, effect, contact ? 130 : 250)
  }
}

export function frameMeter() {
  let start, frames = 0
  return time => {
    if (start == null || time < start) {
      start = time
      frames = 0
      return
    }
    frames++
    if (time - start < 600) return
    const fps = Math.round(frames * 1000 / (time - start))
    frames = 0
    start = time
    return fps
  }
}
