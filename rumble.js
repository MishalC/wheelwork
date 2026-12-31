// Short overlapping effects keep the motor running without leaving long
// commands on the controller if a tab stops producing frames.
export function mixRumble({ angle, pressure, gauge, tool, lifting, moisture, rpm = 45, wobble = 0 }, wheel, clay) {
  const motor = Math.sqrt(rpm / 45) * wheel * (.35 + .046 * Math.sin(angle) + .018 * Math.sin(angle * 8))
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
    const contact = input.pressure > 0 && clay > 0
    if (this.contact === contact && time < this.next) return
    this.contact = contact
    this.next = time + (contact ? 75 : 180)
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
