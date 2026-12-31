// RPM is the actual speed. The motor approaches the pedal setting so a
// stop or speed change takes a little time, especially with a heavy piece.
export const MAX_RPM = 150
export const NORMAL_RPM = 45

export class Wheel {
  rpm = NORMAL_RPM
  target = NORMAL_RPM
  resume = NORMAL_RPM
  angle = 0

  set(value) {
    this.target = Math.min(MAX_RPM, Math.max(0, value))
    if (this.target >= 1) this.resume = this.target
  }

  toggle() {
    this.set(this.target ? 0 : this.resume)
  }

  advance(dt, mass) {
    const before = this.rpm
    const acceleration = (this.target < before ? 220 : 160) / (1 + mass * .1)
    const delta = this.target - before
    const ramp = Math.min(dt, Math.abs(delta) / acceleration)
    this.rpm = ramp < dt ? this.target : before + Math.sign(delta) * acceleration * ramp
    const turns = ((before + this.rpm) * .5 * ramp + this.rpm * (dt - ramp)) / 60
    this.angle = (this.angle + turns * 2 * Math.PI) % (2 * Math.PI)
  }
}
