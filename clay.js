import { sectors, radiusAt, thicknessAt } from './surface.js'
// One scene unit is 10 cm. Work in a radial section of the spinning vessel.
export const initialOffset = .21
const N = 64
export const footSteps = 40
export const footRadius = .78
export const floorHeight = .16
const FLOOR = floorHeight
const FOOT = .90
const LIP_STEPS = 20
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const mix = (a, b, f) => a + (b - a) * f
const smooth = x => x * x * (3 - 2 * x)
const indices = Array.from({ length: N + 1 }, (_, i) => i)
const base = [[0, 0], [footRadius, 0], [.825, .007], [.852, .023], [.87, .05], [.885, .095], [FOOT, FLOOR]]
const start = base.length - 1
const top = start + N

// Signed frustum integral. Travelling back down the inside subtracts the cavity.
function area(a, b) {
  return Math.PI * (a * a + a * b + b * b) / 3
}

export function volume(section) {
  let sum = 0
  for (let i = 1; i < section.length; i++) {
    const [r, y] = section[i]
    const [s, z] = section[i - 1]
    sum += area(r, s) * (y - z)
  }
  return sum
}

function lip(outer, inner) {
  const middle = (outer + inner) / 2
  const half = (outer - inner) / 2
  return Array.from({ length: LIP_STEPS + 1 }, (_, i) => {
    const theta = Math.PI * i / LIP_STEPS
    return [middle + half * Math.cos(theta), .8 * half * Math.sin(theta)]
  })
}

function bezier(a, b, c, d, t) {
  const s = 1 - t
  return a*s*s*s + 3*b*s*s*t + 3*c*s*t*t + d*t*t*t
}

// The solid dome and the opened section share a fixed foot. The inner
// portion of the dome rolls down to the floor as the thumb displaces clay.
function mound() {
  const curve = [...base]
  for (let i = 1; i <= N; i++) {
    const t = i / N
    curve.push([bezier(FOOT, .982, .856, .58, t), bezier(FLOOR, .45, .67, .81, t)])
  }
  for (let i = 1; i <= LIP_STEPS; i++) {
    const t = i / LIP_STEPS
    curve.push([bezier(.58, .48, .35, .28, t), bezier(.81, .861, .91, .925, t)])
  }
  for (let i = N - 1; i >= 0; i--) {
    const r = .04 + .24 * i / N
    curve.push([r, .96 - .035 * (r / .28) ** 2])
  }
  curve.push([0, .96])
  return curve
}

const solid = mound()
const wallVolume = volume(solid) - volume(base)
const outside = indices.map(i => FOOT + .043 * Math.sin(1.35 * Math.PI * i / N) - .028 * i / N)
const inside = indices.map(i => .48 - .095 * Math.exp(-20 * i / N))
const originalArea = indices.map(i => outside[i] ** 2 - inside[i] ** 2)
const originalMean = indices.map(i => (outside[i] + inside[i]) / 2)
const wallArea = (out, inn, i) => area(out[i-1], out[i]) - area(inn[i-1], inn[i])
const weights = indices.slice(1).map(i => wallArea(outside, inside, i))
const total = weights.reduce((a, b) => a + b)
const fractions = weights.map(w => w / total)
const above = indices.map(i => fractions.slice(i).reduce((a, b) => a + b, 0))

// Each ring keeps its fraction of the wall material. A pinch reduces its
// annular area, so it has to grow vertically. Account for the rounded lip
// separately, returning any clay released there to the wall.
function wall(mean, strain, scale = 1) {
  const out = [], inn = []
  for (const i of indices) {
    const half = originalArea[i] * Math.exp(-strain[i]) / (4 * mean[i])
    out.push(mean[i] + half)
    inn.push(mean[i] - half)
  }
  const cap = lip(out[N], inn[N])
  const body = wallVolume * scale - volume(cap)
  const ys = [FLOOR]
  for (let i = 1; i <= N; i++) {
    ys.push(ys[i-1] + body * fractions[i-1] / wallArea(out, inn, i))
  }
  return [
    ...base,
    ...indices.slice(1).map(i => [out[i], ys[i]]),
    ...cap.slice(1).map(([r, y]) => [r, ys[N] + y]),
    ...indices.slice(0, N).reverse().map(i => [inn[i], ys[i]]),
    [0, FLOOR],
  ]
}

const opened = wall(originalMean, indices.map(() => 0))

function opening(amount) {
  if (!amount) return solid
  const section = solid.map(([r, y], i) => [
    mix(r, opened[i][0], amount),
    mix(y, opened[i][1], amount)
  ])
  const scale = wallVolume / volume(section.slice(start))
  for (let i = start; i < section.length; i++) {
    section[i][1] = FLOOR + (section[i][1] - FLOOR) * scale
  }
  return section
}

// Blanks use different amounts of clay. Once selected, each blank keeps
// its own material volume and the same protected foot as free throwing.
const forms = {
  Lump: { scale: 1 },
  Cup: { scale: .59, strain: .78, radius: u => .56 + .10*u },
  Bowl: { scale: .79, strain: .35, radius: u => .65 + .60*Math.sin(1.42*u) },
  Vase: { scale: 1, strain: 1.04, radius: u => .46 + .46*Math.exp(-((u-.36)**2)/.095) + .10*u**14 },
  Plate: { scale: .44, strain: -.12, radius: u => .65 + .68*(1 - (1-u)**1.75) }
}
// 1 scene unit = 1 dm. Approximate wet clay density in kg per liter.
const density = 1.8
export const referenceMass = form => density * (volume(base) + wallVolume * forms[form].scale)
export const maxMass = form => Math.min(5, Math.floor(referenceMass(form) * (1.68 / 1.46) ** 3 * 4) / 4)
export const shapes = Object.keys(forms)
export const patterns = ['Band', 'Fine', 'Wash', 'Wave', 'Diamonds', 'Checks']
export const pigments = {
  Cobalt: '#254d95', Chalk: '#fff5d6', Jade: '#20796c', Ochre: '#e7a23e', Plum: '#833952', Ink: '#292732'
}

export function bandIndex(j) {
  return clamp(Math.min(j - start, top + N + LIP_STEPS - j), 0, N)
}

const losses = new WeakMap()
function wallLoss(c) {
  const prior=losses.get(c)
  if (prior?.marks===c.marks && prior.section===c.section) return prior.value
  let value=0
  if (c.marks.some(row=>row?.some(cell=>cell && (cell[2] || cell[3])))) {
    const section=c.section.map(point=>point.slice())
    const original=volume(section)
    for (let a=0;a<sectors;a++) {
      for (let b=1;b<64;b++) {
        section[6+b][0]=radiusAt(c,b,a,false)
        section[154-b][0]=radiusAt(c,b,a,true)
      }
      value+=(original-volume(section))/sectors
    }
  }
  losses.set(c,{marks:c.marks,section:c.section,value})
  return value
}

export class Clay {
  static blank(form) {
    const clay = new Clay()
    const profile = forms[form]
    if (!profile?.radius) return clay
    clay.eccentricity = 0
    clay.form = form
    clay.mass = Math.round(referenceMass(form) * 4) / 4
    clay.open = 1
    clay.hand = .55
    for (const i of indices) {
      const u = i / N
      const blend = smooth(Math.min(1, u / .18))
      clay.mean[i] = mix(originalMean[i], profile.radius(u), blend)
      clay.strain[i] = profile.strain * blend
    }
    clay.rebuild()
    return clay
  }

  constructor(state) {
    this.eccentricity = state?.eccentricity ?? initialOffset
    this.marks = state?.marks ?? indices.map(()=>null)
    this.maxCuts = state?.maxCuts ?? indices.map(()=>0)
    this.underside = state?.underside ?? Array(footSteps+1).fill(null)
    this.foot = state?.foot.slice() ?? Array(footSteps+1).fill(0)
    this.water = state?.water ?? .4
    this.form = state?.form ?? 'Lump'
    this.mass = state?.mass ?? 3.5
    this.lean = state?.lean.slice() ?? indices.map(() => 0)
    this.paint = state?.paint.slice() ?? indices.map(() => null)
    this.innerPaint = state?.innerPaint.slice() ?? indices.map(() => null)
    this.outerPattern = state?.outerPattern.slice() ?? indices.map(() => 'Band')
    this.innerPattern = state?.innerPattern.slice() ?? indices.map(() => 'Band')
    this.outerCut = state?.outerCut.slice() ?? indices.map(() => 0)
    this.innerCut = state?.innerCut.slice() ?? indices.map(() => 0)
    if (state?.ink) this.ink=state.ink
    if (state?.veins) this.veins=state.veins
    if (state?.damage) this.damage={...state.damage}
    if (state?.scraps) this.scraps=state.scraps
    this.failure = state?.failure ?? ''
    this.open = state?.open ?? 0
    this.hand = state?.hand ?? 0
    this.mean = state?.mean.slice() ?? originalMean.slice()
    this.strain = state?.strain.slice() ?? indices.map(() => 0)
    // Section data is immutable between rebuilds. Undo copies only the
    // material variables, without recalculating or cloning the surface.
    if (state) {
      if (state.fixedSection) { this.fixedSection=state.fixedSection; this.splitStrain=this.strain.slice() }
      if (state.lid) this.lid={...state.lid}
      if (state.parts) this.parts=state.parts.map(p=>({...p}))
      if (state.coils) this.coils=state.coils
      if (state.seam) this.seam={...state.seam}
      if (state.pieceName) this.pieceName=state.pieceName
      if (state.mountOffset) this.mountOffset=state.mountOffset
      this.section = state.section
      this.height = state.height
    } else this.rebuild()
  }

  rebuild() {
    if (this.fixedSection) {
      this.section=this.fixedSection
      this.height=Math.max(...this.section.map(p=>p[1]))
      this.checkCuts()
      return
    }
    this.section = this.open < 1 ? opening(this.open) : wall(this.mean, this.strain, forms[this.form].scale)
    // Cuts remove material from the rebuilt wall. Keep the floor and lip
    // intact and keep a sliver of mesh at a breakthrough for rendering.
    if (this.open === 1) {
      for (let i=1; i<N; i++) {
        const outer = this.section[start+i]
        const inner = this.section[top+LIP_STEPS+N-i]
        const depth = this.outerCut[i] + this.innerCut[i]
        if (!depth) continue
        const remaining = outer[0] - inner[0] - depth
        if (remaining-this.wallVariation(Math.max(0,remaining)) < .006) this.failure = 'Cut through'
        const fraction = Math.min(1, (outer[0]-inner[0]-.002)/depth)
        outer[0] -= this.outerCut[i]*fraction
        inner[0] += this.innerCut[i]*fraction
      }
    }
    this.height = Math.max(...this.section.map(p => p[1]))
    this.checkCuts()
  }

  checkCuts() {
    this.maxCuts = this.marks.map((row,b)=>{
      if (!row) return 0
      const nominal=this.section[6+b][0]-this.section[154-b][0]
      let worst=0
      for (let a=0;a<sectors;a++) {
        const cell=row[a]
        if (!cell || !(cell[2]+cell[3] || cell[4])) continue
        const gauge=thicknessAt(this,b,a)
        if (gauge<.006 && !this.failure) {
          this.failure=cell[2]+cell[3] ? 'Cut through' : 'Wall torn'
          this.damage={band:b,sector:a}
        }
        worst=Math.max(worst,nominal-this.wallVariation(nominal)-gauge)
      }
      return worst
    })
  }

  get bottom() {
    return Math.min(...this.foot.map((v,i)=>this.underside[i] ? Math.min(...this.underside[i]) : v))
  }

  get actualHeight() { return this.height-this.bottom }

  // Subdivide the flat underside, then blend the last cut into the heel.
  // Keep the original wall profile indexed independently of the foot.
  get profile() {
    const profile = this.foot.map((depth,i)=>[this.section[1][0]*i/footSteps,depth])
    for (let j=2;j<start;j++) {
      const [r,y] = this.section[j]
      profile.push([r,y+this.foot[footSteps]*(1-y/FLOOR)])
    }
    return profile.concat(this.section.slice(start))
  }

  get grams() {
    // The foot integral is linear in height, so use its angular mean.
    // Evaluate wall losses per sector, caching them between trimming passes.
    return Math.round((volume(this.profile)-wallLoss(this))*density*this.scale**3*1000)
  }

  get scale() {
    return Math.cbrt(this.mass / referenceMass(this.form))
  }

  // The foot grips the wheel while the rim carries the original displacement.
  // The opening follows the wheel axis more closely than the outside, so
  // the bore and outer wall have different centers. Translating circles
  // preserves their area and the volume of each horizontal slice.
  wallVariation(gauge) {
    return this.open * this.eccentricity * Math.min(.66, 1.6*gauge)
  }

  ringOffset(band, inside = false) {
    const axis = this.lean[band] + this.eccentricity*(1-.78*this.open*(1-band/N))
    if (!inside) return axis
    const gauge = this.section[start+band][0]-this.section[top+LIP_STEPS+N-band][0]
    return axis-this.wallVariation(gauge)
  }

  sectionOffset(j) {
    const i = bandIndex(j)
    return mix(this.ringOffset(i),this.ringOffset(i,true),clamp((j-top)/LIP_STEPS,0,1))
  }

  get contact() {
    if (this.open < 1) {
      const [r, y] = this.section[top + LIP_STEPS - Math.round(this.open * LIP_STEPS / 2)]
      return { r, y, gauge: 0, offset:this.eccentricity*(1-this.open) }
    }
    const index = this.hand * N
    const i = Math.min(N - 1, Math.floor(index))
    const sample = (k, dir, axis) => mix(this.section[k][axis], this.section[k+dir][axis], index-i)
    const outer = sample(start + i, 1, 0)
    const inner = sample(top + LIP_STEPS + N - i, -1, 0)
    return { r: outer, offset: mix(this.ringOffset(i), this.ringOffset(i+1), index-i), y: sample(start + i, 1, 1), gauge: outer - inner }
  }

  wallMM(i,local=true) {
    const gauge=this.section[start+i][0]-this.section[154-i][0]
    return (gauge-this.wallVariation(gauge)-(local ? this.maxCuts[i] : 0))*100*this.scale
  }

  // Estimate vertical compression from the volume carried above each ring
  // divided by its supporting area. A thin shell also buckles more easily
  // and spinning pushes wide walls outward. These are game-scale yield
  // ratios, not measured material constants. A ratio above 1 can flow.
  stability(rpm) {
    if (this.open < 1) return { peak: 0, index: 0 }
    const scale = this.scale
    const soft = smooth(clamp((this.water - .58) / .42, 0, 1))
    const strength = 1 - .77 * soft
    const spin = (rpm / 150) ** 2
    const capacity = this.fixedSection ? volume(this.section.slice(start)) : wallVolume * forms[this.form].scale
    let peak = 0, index = 0
    const load = [0]
    for (let i = 1; i <= N; i++) {
      const radius = this.mean[i]
      const area = this.fixedSection ? this.section[start+i][0]**2-this.section[154-i][0]**2 :
        originalArea[i] * Math.exp(-this.strain[i])
      const head = scale * capacity * above[i] / (Math.PI * area)
      const thin = (13 / Math.max(.2,this.wallMM(i,false))) ** 1.5
      const centrifugal = spin * (radius * scale) ** 2
      // Narrow cylinders resist buckling better than broad unsupported walls.
      const span = mix(clamp((radius/.89)**3,.075,1),1,soft)
      load[i] = (.18 + span*(.18 * head + .4 * thin) + .5 * centrifugal) / strength
      if (load[i] > peak) {
        peak = load[i]
        index = i
      }
    }
    return { peak, index, load, spin }
  }

  // Shorten overstressed bands and let clay spread near the weakest ring.
  // Rebuilding from fixed band volumes thickens the compressed wall and
  // drops everything it carries, including the painted rings above it.
  slump(dt, { load, spin }, buckle) {
    const next = this.mean.slice()
    let moved = false
    const old = this.section
    for (let i = 1; i <= N; i++) {
      const support = smooth(Math.min(1, i / 10))
      const excess = clamp(load[i] - 1, 0, 2)
      const fold = Math.exp(-.5 * ((i - buckle) / 6) ** 2)
      const flow = dt * excess * support * (.21 + .23 * fold)
      if (flow <= 0 || this.strain[i] <= -.2) continue
      const compression = Math.min(flow, this.strain[i] + .2)
      this.strain[i] -= compression
      next[i] += compression * (.16 + .24 * spin + .37 * fold)
      moved = true
    }
    if (!moved) return false
    this.applyRadius(next, dt)
    // A buckling band deflects the stack above it. Move the inner and outer
    // circles together so this lateral shear doesn't change volume.
    let shift = 0
    for (let i = 1; i <= N; i++) {
      const j = start + i
      const lost = (old[j][1] - old[j-1][1]) - (this.section[j][1] - this.section[j-1][1])
      shift += Math.max(0, lost) * (.18 + .22 * spin)
      this.lean[i] = Math.min(.16, this.lean[i] + shift)
    }
    return true
  }

  // Inputs are normalized analog pressures and signed upward stick travel.
  step(dt, left, right, lift, tool = 'Hands', pigment, moisture = .6, hands, pair, contactSector=28) {
    if (this.failure) return false
    const drag=tool==='Hands' ? .35*clamp(1-moisture/.25,0,1)**2 : 0
    const slip = (.7 + .5 * moisture-drag) / Math.sqrt(this.scale)
    if (this.open < 1) {
      if (!right) return false
      this.open = Math.min(1, this.open + dt * right * .82 * slip)
      this.rebuild()
      return true
    }

    const before = this.hand
    const travel=dt*.62/Math.sqrt(this.height)
    let together=1
    if (hands) {
      hands.inside=clamp(hands.inside+travel*pair.inside,0,1)
      hands.outside=clamp(hands.outside+travel*pair.outside,0,1)
      together=Math.exp(-((hands.inside-hands.outside)**2)/.009)
      this.hand=(hands.inside+hands.outside)/2
    } else this.hand = clamp(before + travel*lift, 0, 1)
    const pressure = Math.max(left, right)
    if (pressure && tool === 'Rib') {
      // Lay a straight edge across a wide span, interpolating by physical
      // height. R2 presses toward the opposite face, L2 only smooths.
      const next = this.mean.slice()
      const center = Math.round(this.hand*N)
      const lo = Math.max(0,center-15), hi = Math.min(N,center+15)
      const y = i => this.section[start+i][1]
      for (let i=lo+1; i<hi; i++) {
        const weight = Math.sin(Math.PI*(i-lo)/(hi-lo)) ** 2
        const chord = mix(this.mean[lo],this.mean[hi],(y(i)-y(lo))/(y(hi)-y(lo)))
        const bend = (chord-this.mean[i])*pressure*4
        const press = -right*.19
        next[i] += dt*slip*weight*(bend+press)
      }
      this.applyRadius(next, dt)
      return true
    }
    const pinch = Math.min(left, right)
    const rise=hands ? Math.min(Math.max(0,this.hand-before),travel*Math.max(0,Math.min(pair.inside,pair.outside))) : Math.max(0,this.hand-before)
    const pull = rise*pinch*slip*together
    // Give both fingers a little tolerance for uneven trigger travel.
    const bias = right - left
    const shape = Math.sign(bias) * Math.max(0, Math.abs(bias) - .25 * pinch)
    if (!pull && !shape && !(pressure && together<1)) return false

    const hand = (before + this.hand) / 2
    const width = clamp(.17 / (this.height - FLOOR), .078, .21)
    const next = this.mean.slice()
    for (let i = 1; i <= N; i++) {
      const u = i / N
      const anchor = smooth(Math.min(1, u / .18))
      const brush = Math.exp(-.5 * ((u - hand) / width) ** 2) * anchor
      // Logarithmic strain accumulates with distance travelled, not time
      // spent holding the triggers. Roll off as the wall becomes fragile.
      const mm=thicknessAt(this,i,contactSector)*100*this.scale
      const give=.16+.84*smooth(clamp((mm-1.5)/6.5,0,1))
      const history=this.marks[i]?.[contactSector]?.[5] ?? 0
      const stretch=.32*pull*brush*give*(1+.4*history)/width
      this.strain[i]+=stretch
      if (mm<3) this.lean[i]=Math.min(.16,this.lean[i]+stretch*(3-mm)*.12)
      let force=shape*brush
      if (hands) {
        const contact=h=>anchor*Math.exp(-.5*((u-h)/width)**2)
        force=together*force+(1-together)*(right*contact(hands.inside)-left*contact(hands.outside))
      }
      next[i] += force*dt*.39*slip
    }
    this.applyRadius(next, dt)
    const tear=1.25+.25*pressure+.8*(this.water-.4)
    for (let i=1;i<=N && !this.failure;i++) {
      if (Math.abs(i/N-hand)>=2*width) continue
      const a=contactSector
      const mm=thicknessAt(this,i,a)*100*this.scale
      const fatigue=Math.max(0,(this.marks[i]?.[a]?.[5] ?? 0))
      if (mm<tear*(1+.4*fatigue)) {
        this.damage={band:i,sector:a}
        this.failure='Wall torn'
        this.hand=i/N
      }
    }
    return true
  }

  // Keep the cut wall's own ring volumes, surviving lip and attached base.
  // A full blank's material distribution would regrow the discarded half.
  reshapeSplit(next,dt) {
    const old=this.section
    const section=old.map(p=>p.slice())
    const before=this.splitStrain ?? this.strain
    const bandArea=(points,i)=>area(points[start+i-1][0],points[start+i][0])-
      area(points[155-i][0],points[154-i][0])
    for (let i=1;i<=N;i++) {
      const [outer,y]=old[start+i], inner=old[154-i][0]
      const a=(outer**2-inner**2)*Math.exp(before[i]-this.strain[i])
      const avg=(next[i-1]+(next[i+1] ?? next[i]))/2
      const mean=clamp(mix(next[i],avg,Math.min(.48,dt*10)),
        Math.max(.2,(.08+Math.sqrt(.08**2+a))/2),1.46)
      this.mean[i]=mean
      section[start+i][0]=mean+a/(4*mean)
      section[154-i][0]=mean-a/(4*mean)
      const dy=(y-old[start+i-1][1])*bandArea(old,i)/bandArea(section,i)
      section[start+i][1]=section[154-i][1]=section[start+i-1][1]+dy
    }
    // Map the original lip onto its new width and preserve its volume.
    const end=top+LIP_STEPS
    for (let j=top+1;j<end;j++) {
      const f=(old[j][0]-old[end][0])/(old[top][0]-old[end][0])
      section[j]=[mix(section[end][0],section[top][0],f),old[j][1]-old[top][1]]
    }
    const cap=section.slice(top,end+1)
    const v=volume([[cap[0][0],0],...cap.slice(1,-1),[cap.at(-1)[0],0]])
    const ratio=v>1e-10 ? volume(old.slice(top,end+1))/v : 1
    for (let j=top+1;j<end;j++) section[j][1]=section[top][1]+section[j][1]*ratio
    this.fixedSection=section
    this.splitStrain=this.strain.slice()
    this.rebuild()
  }

  applyRadius(next, dt) {
    if (this.fixedSection) return this.reshapeSplit(next,dt)
    for (let i = 1; i <= N; i++) {
      // Nearby clay shares a little of the load. Limit the inside bore,
      // outside diameter and radial thickness without discarding material.
      const a = originalArea[i] * Math.exp(-this.strain[i])
      const low = Math.max(.2, a / 1.20, (.10 + Math.sqrt(.10 ** 2 + a)) / 2)
      const high = (1.46 + Math.sqrt(1.46 ** 2 - a)) / 2
      const avg = (next[i-1] + (next[i+1] ?? next[i])) / 2
      this.mean[i] = clamp(mix(next[i], avg, Math.min(.48, dt * 10)), low, high)
    }
    this.rebuild()
  }
}
