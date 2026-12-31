import { Clay } from './clay.js'
import { Wheel, NORMAL_RPM } from './wheel.js'

export class Throwing {
  clay = new Clay()
  wheel = new Wheel()
  strokes = []
  tool = 'Hands'
  pigment = '#254d95'
  moisture = .6
  pressing = false
  waitForRelease = false
  openedWithRight = false
  risk = 0
  strainTime = 0
  buckle = null
  grace = 0

  remember(state) {
    this.strokes.push(state)
    if (this.strokes.length > 60) this.strokes.shift()
  }

  wet() {
    this.moisture = 1
    // The first splash lubricates the hands. Repeated additions can
    // saturate the clay even when the player isn't applying pressure.
    if (this.clay.water < 1) {
      this.remember(new Clay(this.clay))
      this.clay.water = Math.min(1, this.clay.water + .14)
    }
  }

  undo() {
    if (!this.strokes.length) return
    this.clay = this.strokes.pop()
    this.stop()
    this.clearFailure()
    // Give the player a chance to slow down, sponge off water or undo
    // another stroke before a restored, still-weak wall yields again.
    this.grace = this.clay.stability(this.wheel.rpm).peak > 1 ? 4 : 0
  }

  reset(form = this.clay.form) {
    this.remember(this.clay)
    const previous = this.clay
    this.clay = Clay.blank(form)
    if (previous.form === form) this.clay.mass = previous.mass
    this.stop()
    this.clearFailure()
  }

  clearFailure() {
    this.buckle = null
    this.strainTime = 0
    this.grace = 0
    this.risk = 0
  }

  stop() {
    this.waitForRelease = this.pressing || this.openedWithRight
    this.pressing = false
    this.openedWithRight = false
  }

  get condition() {
    if (this.buckle) return this.clay.height < this.buckle.height * .88 ? 'Collapsing' : 'Sagging'
    if (this.risk > 1) return 'Unstable'
    if (this.clay.water >= .74) return 'Too wet'
    if (this.risk >= .94) return 'Near limit'
    return 'Stable'
  }

  settle(dt) {
    const state = this.clay.stability(this.wheel.rpm)
    this.risk = state.peak
    this.grace = Math.max(0, this.grace - dt)
    if (state.peak <= 1 || this.grace) {
      this.strainTime = 0
      this.buckle = null
      return false
    }
    this.strainTime += dt * Math.min(2, state.peak)
    if (this.strainTime < 1.4) return false
    const before = !this.buckle && !this.pressing ? new Clay(this.clay) : null
    const height = this.clay.height
    if (!this.clay.slump(dt, state, this.buckle?.index ?? state.index)) {
      this.buckle = null
      return false
    }
    if (before) this.remember(before)
    this.buckle ??= { index: state.index, height }
    return true
  }

  step(dt, { left, right, lift }) {
    if (dt <= 0) return false
    this.wheel.advance(dt, this.clay.mass)
    if (!left && !right) {
      this.waitForRelease = false
      this.openedWithRight = false
      this.pressing = false
    }
    // Continuing to hold R2 after opening shouldn't flare the foot.
    if (left) this.openedWithRight = false
    const blocked = this.waitForRelease || this.openedWithRight
    const speed = this.wheel.rpm / NORMAL_RPM
    const work = blocked ? 0 : Math.min(1.35, Math.sqrt(speed))
    const opening = this.clay.open < 1
    const tool = opening ? 'Hands' : this.tool
    const pressure = work * (opening ? right : Math.max(left, right))
    const previous = pressure && !this.pressing ? new Clay(this.clay) : null
    const transfer = tool === 'Hands' ? .09 * Math.max(0, this.moisture - .75) * pressure : 0
    const drying = .009 + (tool === 'Rib' ? .20 * pressure : 0)
    this.clay.water = Math.max(.4, Math.min(1, this.clay.water + dt * (transfer - drying)))
    this.moisture = Math.max(0, this.moisture - dt * (.002 + (tool === 'Hands' ? .026 * pressure : 0)))

    let changed = false
    const steps = Math.ceil(dt * 90)
    for (let i = 0; i < steps; i++) {
      changed = this.clay.step(dt / steps, left * work, right * work, blocked ? 0 : lift,
        tool, this.pigment, this.moisture) || changed
      if (opening && this.clay.open === 1) break
    }
    if (changed && previous) this.remember(previous)
    if (opening && this.clay.open === 1) {
      this.openedWithRight = !left
      this.pressing = false
    } else if (changed) this.pressing = true

    // Gravity continues between strokes, including with the motor off.
    let moved = false
    const ticks = Math.ceil(dt * 30)
    for (let i = 0; i < ticks; i++) moved = this.settle(dt / ticks) || moved
    return changed || moved
  }
}
