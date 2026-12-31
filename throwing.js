import { Clay } from './clay.js'

export class Throwing {
  clay = new Clay()
  strokes = []
  tool = 'Hands'
  pigment = '#254d95'
  moisture = .6
  pressing = false
  waitForRelease = false
  openedWithRight = false

  remember(state) {
    this.strokes.push(state)
    if (this.strokes.length > 60) this.strokes.shift()
  }

  undo() {
    if (!this.strokes.length) return
    this.clay = this.strokes.pop()
    this.stop()
  }

  reset(form = this.clay.form) {
    this.remember(this.clay)
    const previous = this.clay
    this.clay = Clay.blank(form)
    if (previous.form === form) this.clay.mass = previous.mass
    this.stop()
  }

  stop() {
    this.waitForRelease = this.pressing || this.openedWithRight
    this.pressing = false
    this.openedWithRight = false
  }

  step(dt, { left, right, lift }) {
    if (!left && !right) {
      this.waitForRelease = false
      this.openedWithRight = false
      this.pressing = false
    }
    if (this.waitForRelease || !dt) return false
    // Don't accidentally flare the foot by continuing to hold R2 after opening.
    if (this.openedWithRight && !left) return false
    if (left) this.openedWithRight = false
    const opening = this.clay.open < 1
    const tool = opening ? 'Hands' : this.tool
    const pressure = Math.max(left, right)
    if (tool === 'Hands') {
      this.moisture = Math.max(0, this.moisture - dt * (.002 + .026 * pressure))
    }
    // Only commit a snapshot if contact actually deforms the pot.
    const contact = opening ? right : (left || right)
    const previous = contact && !this.pressing ? new Clay(this.clay) : null
    let changed = false
    // Substeps keep the finger footprint smooth even on slower GPUs.
    const steps = Math.ceil(dt * 90)
    for (let i = 0; i < steps; i++) {
      changed = this.clay.step(dt / steps, left, right, lift, tool, this.pigment, this.moisture) || changed
      if (opening && this.clay.open === 1) break
    }
    if (changed && previous) this.remember(previous)
    if (opening && this.clay.open === 1) {
      this.openedWithRight = !left
      this.pressing = false
    } else if (changed) this.pressing = true
    return changed
  }
}
