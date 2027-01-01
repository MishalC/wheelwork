import { stroke, sector, wrap, thicknessAt } from './surface.js'
import { Clay, initialOffset } from './clay.js'
import { Wheel, NORMAL_RPM } from './wheel.js'

export class Throwing {
  clay = new Clay()
  wheel = new Wheel()
  strokes = []
  azimuth = .45
  tool = 'Hands'
  inside = false
  pattern = 'Band'
  stress = 0
  stressBand = 0
  pigment = '#254d95'
  stamp = null
  bounce = 0
  lastForce = 0
  sponge = 0
  handMoisture = {left:.6,right:.6}
  // The refill button follows the hand that needs attention first.
  get moisture() { return Math.min(this.handMoisture.left,this.handMoisture.right) }
  set moisture(value) { this.handMoisture={left:value,right:value} }
  openingDelay = 0
  pressing = false
  waitForRelease = false
  openedWithRight = false
  risk = 0
  strainTime = 0
  buckle = null
  grace = 0

  spongeHistory = new WeakMap()
  remember(state,spongeBefore) {
    if (spongeBefore!==undefined) this.spongeHistory.set(state,spongeBefore)
    this.strokes.push(state)
    if (this.strokes.length > 60) this.strokes.shift()
  }

  // Stationary paint is spatial, so a complete stroke can fit between frames.
  paintSample(path, hit, pressure, erase) {
    if (!hit || hit.inside!==this.inside) {
      path.last=null
      return
    }
    if (!path.started) {
      this.remember(new Clay(this.clay))
      path.started=true
    }
    const world=hit.angle+this.wheel.angle
    const direction=this.inside ? Math.PI-world : world
    this.azimuth=Math.atan2(Math.sin(direction),Math.cos(direction))
    this.clay.hand=hit.band/64
    stroke(this.clay,'Brush',this.inside,this.pigment,this.pattern,
      erase ? pressure : 0,erase ? 0 : pressure,0,path.last ?? hit,hit)
    path.last=hit
  }

  mountSplit(piece) {
    this.stop()
    this.clearFailure()
    const scraps=this.clay.scraps
    this.clay=new Clay(piece)
    if(scraps) this.clay.scraps=scraps
    this.clay.mountOffset=.155
    this.clay.hand=.16
    this.clay.mean=this.clay.mean.map((_,i)=>(piece.section[6+i][0]+piece.section[154-i][0])/2)
    this.wheel.set(45)
    this.wheel.rpm=0
    this.grace=4
  }

  wet() {
    // Dry hands retain more of the splash. Repeated dips shed excess water.
    const runoff=.035+.105*Math.min(1,this.moisture/.6)
    this.moisture = 1
    if (this.clay.water < 1) {
      this.remember(new Clay(this.clay))
      this.clay.water = Math.min(1, this.clay.water + runoff)
    }
  }

  undo() {
    if (!this.strokes.length) return
    if (this.clay.failure && !this.wheel.target) this.wheel.toggle()
    this.clay = this.strokes.pop()
    this.sponge = this.spongeHistory.get(this.clay) ?? this.sponge
    this.spongeHistory.delete(this.clay)
    this.stop()
    this.clearFailure()
    // Give the player a chance to slow down, sponge off water or undo
    // another stroke before a restored, still-weak wall yields again.
    this.grace = this.clay.stability(this.wheel.rpm).peak > 1 ? 4 : 0
  }

  reset(form = this.clay.form) {
    this.remember(this.clay)
    const previous = this.clay
    if (previous.failure && !this.wheel.target) this.wheel.toggle()
    this.clay = Clay.blank(form)
    if(previous.scraps) this.clay.scraps=previous.scraps
    if (previous.form === form) this.clay.mass = previous.mass
    this.stop()
    this.clearFailure()
  }

  clearFailure() {
    this.buckle = null
    this.strainTime = 0
    this.grace = 0
    this.stress = 0
    this.risk = 0
  }

  stop() {
    this.hands=null
    this.stamp=null
    this.lastForce=0
    this.openingDelay = 0
    this.waitForRelease = this.pressing || this.openedWithRight
    this.pressing = false
    this.openedWithRight = false
  }

  get condition() {
    if (this.clay.failure) return this.clay.failure
    if (this.stress > .5) return 'Buckling'
    if (this.buckle) return this.clay.height < this.buckle.height * .88 ? 'Collapsing' : 'Sagging'
    if (this.risk > 1) return 'Unstable'
    if (this.clay.water >= .74) return 'Too wet'
    if (this.risk >= .94) return 'Near limit'
    return 'Stable'
  }

  // Hard pressure held on one band drives it off axis. Moving along
  // the wall distributes that load. Thin walls and high RPM amplify it.
  loadWall(dt, left, right, lift, work) {
    const c = this.clay
    const band = c.hand*64
    const force = Math.max(left,right)
    const moving = Math.abs(lift) > .12 && (lift > 0 ? band < 64 : band > 0)
    const hard = Math.max(0,(force-.58)/.42)
    const thin = Math.min(2,.15 / Math.max(.04,c.contact.gauge))
    const overload = hard*work*(.14+.16*thin)*(1+c.water-.4)
    if (Math.abs(band-this.stressBand)>5) this.stress = 0
    if (!this.stress) this.stressBand = band
    const stationary = this.tool === 'Hands' && !moving && band > 3 && !this.grace
    this.stress = Math.max(0,this.stress + dt*(stationary && overload ? overload : -.85))
    if (this.stress < .5 || !stationary || !overload) return
    if (!this.pressing) {
      this.remember(new Clay(c))
      this.pressing = true
    }
    for (let i=1; i<=64; i++) {
      const bend = Math.min(1, Math.max(0,(i-band+7)/12))
      c.lean[i] = Math.min(.16,c.lean[i]+dt*overload*bend*.3)
    }
    c.rebuild()
    if (this.stress >= 1) this.collapse('Wall folded',band)
  }

  collapse(reason,band) {
    const c = this.clay
    const next = c.mean.slice()
    for (let i=1; i<=64; i++) {
      const fold = Math.exp(-((i-band)**2)/130)*Math.min(1,i/8)
      c.strain[i] = Math.max(-.2,c.strain[i] - fold*.95)
      next[i] += .25*fold
      c.lean[i] = Math.min(.16,c.lean[i]+.14*fold)
    }
    c.applyRadius(next,.02)
    c.failure = reason
    this.wheel.set(0)
  }

  settle(dt) {
    if (this.clay.failure) return false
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
    if (this.clay.height < this.buckle.height*.50) this.collapse('Slumped',this.buckle.index)
    return true
  }

  step(dt, { left, right, lift, across=0, point, pair, turn=0 }) {
    if (dt <= 0) return false
    if (this.clay.mountOffset) {
      this.wheel.advance(dt,this.clay.mass)
      const floor=.155*Math.max(0,Math.abs(left-right)-.08)
      const travel=dt*.105*Math.min(left,right)*Math.min(1.5,this.wheel.rpm/45)/Math.sqrt(this.clay.scale)
      const offset=this.clay.mountOffset
      this.clay.mountOffset=Math.min(offset,Math.max(floor,offset-travel))
      if (this.clay.mountOffset<.001) {
        delete this.clay.mountOffset
        this.waitForRelease=true
      }
      return false
    }
    // Keep the physical trigger order before the paired solver swaps sides.
    const l2=left, r2=right
    if (pair && this.tool==='Hands' && this.clay.open===1) {
      this.hands ??= {inside:this.clay.hand,outside:this.clay.hand}
      // The original radial solver takes outside pressure first.
      const inside=left
      left=right
      right=inside
    } else this.hands=null
    const initial = this.wheel.angle
    this.wheel.advance(dt, this.clay.mass)
    // Integrate after sampling the initial angle so a held brush sweeps
    // the whole arc and a released brush leaves no connecting line.
    if(this.tool==='Brush' && !this.wheel.rpm && !this.wheel.target)
      this.wheel.angle+=turn*dt
    if (this.clay.failure) {
      this.wheel.angle+=across*dt*1.9
      this.wheel.set(0)
      return false
    }
    if (!right || left) this.openingDelay = 0
    if (!left && !right) {
      this.waitForRelease = false
      this.openedWithRight = false
      this.pressing = false
    }
    // Continuing to hold R2 after opening shouldn't flare the foot.
    if (left) this.openedWithRight = false
    const blocked = this.waitForRelease || this.openedWithRight
    const speed = this.wheel.rpm / NORMAL_RPM
    const stoppedHand=this.tool==='Hands' && !speed && this.clay.open===1
    const pinch=this.tool==='Pinch'
    const local = this.clay.open===1 && (this.tool!=='Hands' || stoppedHand)
    const work = blocked ? 0 : local || pinch ? 1 : Math.min(1.35, Math.sqrt(speed))
    if (pinch && this.clay.open<1) {
      right=Math.min(left,right)
      left=0
    }
    if (this.clay.open === 0 && !blocked) {
      if (left) {
        // A steady pair of hands draws the spinning mass inward. Unequal
        // pressure leaves a residual error proportional to the imbalance.
        const clay = this.clay
        const grip = Math.min(left,right)
        const imbalance = Math.abs(left-right)
        const target = initialOffset*Math.max(0,imbalance-.08)
        const travel = dt*work*grip*.095 / Math.sqrt(clay.scale)
        const next = Math.max(target,clay.eccentricity-travel)
        if (travel && next < clay.eccentricity) {
          if (!this.pressing) this.remember(new Clay(clay))
          this.pressing = true
          clay.eccentricity = next < .002 ? 0 : next
          return true
        }
        return false
      }
      if (right && work && !pinch) {
        // Allow for staggered trigger presses and releases.
        this.openingDelay += dt
        if (this.openingDelay <= .20) return false
        dt = this.openingDelay-.20
        this.openingDelay = 0
        this.pressing = false
      }
    }
    const opening = this.clay.open < 1
    const tool = opening ? 'Hands' : this.tool
    const pressure = work * (opening ? right : Math.max(left, right))
    const previous = pressure && !this.pressing ? new Clay(this.clay) : null
    if (pinch && opening && pressure) this.clay.eccentricity=0
    const wet=this.handMoisture
    const l=tool==='Hands' && !opening ? l2*work : 0
    const r=tool==='Hands' ? r2*work : 0
    const transfer=.09*Math.max(0,(wet.left-.75)*l,(wet.right-.75)*r)
    const drying = .009 + (tool === 'Rib' ? .20 * pressure : 0)
    this.clay.water = Math.max(.4, Math.min(1, this.clay.water + dt * (transfer - drying)))
    wet.left=Math.max(0,wet.left-dt*(.002+.026*l))
    wet.right=Math.max(0,wet.right-dt*(.002+.026*r))
    const gripMoisture=l+r ? (wet.left*l+wet.right*r)/(l+r) : this.moisture

    let changed = false
    if (stoppedHand && this.hands) {
      for (const side of ['inside','outside'])
        this.hands[side]=Math.min(1,Math.max(0,this.hands[side]+pair[side]*dt*.62))
      this.clay.hand=(this.hands.inside+this.hands.outside)/2
      lift=0
    }
    if (local) {
      const c=this.clay
      const location = rotation=>({angle:(stoppedHand ? Math.PI/2 : this.inside ? Math.PI-this.azimuth : this.azimuth)-rotation,band:c.hand*64})
      const from=location(initial)
      if (point) {
        this.azimuth=point.angle
        c.hand=point.hand
      } else if (!blocked) {
        if (pinch || stoppedHand) this.wheel.angle+=across*dt*1.9
        else if (across) this.azimuth=Math.max(-1.5,Math.min(1.5,this.azimuth+dt*across*1.6))
        c.hand=Math.max(0,Math.min(1,c.hand+dt*lift*.62/Math.sqrt(c.height)))
      }
      if (pressure) {
        const to=location(this.wheel.angle)
        const start=point && !this.pressing ? to : from
        const apply=(l,r,time,a,b)=>stroke(c,tool,this.inside,this.pigment,this.pattern,l,r,time,a,b)
        if (tool==='Chatter') {
          // Sample each bounce on its actual arc, even at low frame rates.
          const rate=5+left*10
          const end=this.bounce+dt*rate
          for(let n=Math.ceil(this.bounce);n<end;n++) {
            const t=(n-this.bounce)/(dt*rate)
            const hit={angle:start.angle+wrap(to.angle-start.angle)*t,band:start.band+(to.band-start.band)*t}
            if(right) apply(Math.min(left,right*.95),right,.07,hit,hit)
          }
          this.bounce=end
        } else if (tool==='Stamp') {
          // A real trigger ramps up from zero. Deepen the first impression
          // at the original contact point until the player releases it.
          if (!this.pressing || !this.stamp) this.stamp={hit:to,peak:0}
          if (pressure>this.stamp.peak) {
            this.stamp.peak=pressure
            apply(left,right,dt,this.stamp.hit,this.stamp.hit)
          }
        } else if (stoppedHand && this.hands) {
          for(const [h,l,r] of [[this.hands.inside,0,right],[this.hands.outside,left,0]])
            if(l || r) apply(l,r,dt,{...start,band:h*64},{...to,band:h*64})
        } else apply(left,right,dt,start,to)
        if (stoppedHand || pinch) {
          const b=Math.max(1,Math.round(c.hand*64)), a=sector(to.angle)
          if (thicknessAt(c,b,a)*100*c.scale < 1.2+pressure*.6) {
            c.failure='Wall torn'
            c.damage={band:b,sector:a}
          }
        }
        changed=true
      }
    }
    if (!local && !opening && pressure) {
      const c=this.clay, band=c.hand*64
      const jerk=Math.max(0,Math.abs(pressure-this.lastForce)-.55)
      const deflect=jerk*(band>48 ? 1 : 0)+Math.abs(across)*dt*3
      // The ring solver handles the average pull. A one-sided press also
      // leaves a material-space impression along the actual contact arc.
      const patch=dt*(right-left)*(.5+.5*Math.max(0,1-speed))
      if (deflect || patch || lift>0 && left && right) {
        const force=patch+Math.sign(right-left || across)*deflect
        const squeeze=Math.min(left,right)*Math.max(0,lift)*dt
        stroke(c,'Hands',false,null,null,squeeze+Math.max(0,-force),squeeze+Math.max(0,force),.10,
          {angle:Math.PI/2-initial,band},{angle:Math.PI/2-this.wheel.angle,band})
        changed=true
      }
    }
    this.lastForce=pressure
    const steps = local ? 0 : Math.ceil(dt * 90)
    for (let i = 0; i < steps; i++) {
      changed = this.clay.step(dt / steps, left * work, right * work, blocked ? 0 : lift,
        tool, this.pigment, gripMoisture, this.hands, pair,sector(Math.PI/2-initial-wrap(this.wheel.angle-initial)*(i+1)/steps)) || changed
      if (opening && this.clay.open === 1) break
    }
    if (changed && previous) this.remember(previous)
    if (opening && this.clay.open === 1) {
      this.openedWithRight = !left
      this.pressing = false
    } else if (changed) this.pressing = true

    if (this.clay.failure) this.wheel.set(0)
    else if (!opening && !local) this.loadWall(dt,left,right,lift,work)

    // Gravity continues between strokes, including with the motor off.
    let moved = false
    const ticks = Math.ceil(dt * 30)
    for (let i = 0; i < ticks; i++) moved = this.settle(dt / ticks) || moved
    return changed || moved
  }
}
