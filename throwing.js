import { Clay } from './clay.js'

export class Throwing {
  clay = new Clay()
  strokes = []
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

  reset() {
    this.remember(this.clay)
    this.clay = new Clay()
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
    // Only commit a snapshot if contact actually deforms the pot.
    const contact = opening ? right : (left || right)
    const previous = contact && !this.pressing ? new Clay(this.clay) : null
    let changed = false
    // Substeps keep the finger footprint smooth even on slower GPUs.
    const steps = Math.ceil(dt * 90)
    for (let i = 0; i < steps; i++) {
      changed = this.clay.step(dt / steps, left, right, lift) || changed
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
