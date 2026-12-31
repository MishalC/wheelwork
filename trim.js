import { sector, sectors, tau } from './surface.js'
import { floorHeight, footSteps } from './clay.js'

// Distances are decimeters in the unscaled clay model. The chuck offset
// belongs to the new mounting, independent of any wobble from throwing.
export class Trim {
  flip = 0
  returning = false
  offset = .155
  radius = .22
  angle = 0
  rotation = 0
  pressure = 0
  released = false
  cutting = false
  passes = []
  through = false

  constructor(clay) {
    this.clay = clay
    this.limit=clay.section[1][0]
    this.radius=Math.min(this.radius,this.limit*.5)
    this.startGrams = clay.grams
  }

  get ready() { return this.flip === 1 && !this.returning && !this.offset }
  get depth() {
    const index = this.radius/this.limit*footSteps
    const i = Math.min(footSteps-1,Math.floor(index))
    const a=sector(Math.PI/2+this.angle+this.rotation)
    const depth=k=>this.clay.underside[k]?.[a] ?? this.clay.foot[k]
    return depth(i)+(depth(i+1)-depth(i))*(index-i)
  }
  get floorMM() { return (floorHeight-this.depth)*this.clay.scale*100 }

  undo() {
    if (!this.passes.length || this.returning) return
    Object.assign(this.clay,this.passes.pop())
    this.through = false
    this.cutting = false
    this.released = false
    this.pressure = 0
  }

  snapshot() { return {foot:this.clay.foot,underside:this.clay.underside} }

  advance(dt, rpm, left, right, move, turn=0, rotation=this.rotation+rpm*tau*dt/60) {
    this.rotation=rotation
    this.pressure = 0
    if (this.returning) {
      if (!rpm) this.flip = Math.max(0,this.flip-dt*1.15)
      return
    }
    if (this.flip<1) {
      this.flip = Math.min(1,this.flip+dt*1.15)
      return
    }
    const speed = Math.min(1.5,rpm/45)
    if (this.offset) {
      this.pressure = Math.min(left,right)
      const limit = .155*Math.max(0,Math.abs(left-right)-.08)
      const change = dt*.105*this.pressure*speed/Math.sqrt(this.clay.scale)
      this.offset = Math.min(this.offset,Math.max(limit,this.offset-change))
      if (this.offset < .001) this.offset = 0
      return
    }
    if (!left && !right) this.released = true
    if (!this.released || this.through) return
    this.radius = Math.max(0,Math.min(this.limit,this.radius+move*dt*.38))
    this.angle+=turn*dt*2
    if (!right) {
      this.cutting = false
      return
    }
    if (!this.cutting) {
      this.passes.push(this.snapshot())
      if (this.passes.length>40) this.passes.shift()
      this.cutting = true
    }
    this.pressure = right
    const width = .067+.072*left
    const cut = this.clay.foot.slice()
    const rows=this.clay.underside.slice()
    const sweep=(rpm*tau/60+turn*2)*dt
    const steps=Math.max(1,Math.ceil(Math.abs(sweep)*sectors/tau))
    for (let i=0;i<=footSteps;i++) {
      const radius=i*this.limit/footSteps
      const distance = (radius-this.radius)/width
      if (Math.abs(distance)>=1) continue
      const row=rows[i]?.slice() ?? Array(sectors).fill(cut[i])
      const span=Math.min(sectors/2,Math.max(1.6,width*sectors/tau/radius))
      const rate=Math.min(.31,.052*sectors/(span*1.33))
      const removal=dt*rate*right*(1-distance**2)**2/steps/this.clay.scale
      for (let k=1;k<=steps;k++) {
        const x=(Math.PI/2+this.angle+rotation-sweep*(1-k/steps))*sectors/tau
        for (let j=Math.ceil(x-span);j<x+span;j++) {
          const a=(j%sectors+sectors)%sectors
          const dose=removal*(i ? 1-((j-x)/span)**2 : 1)
          row[a]=Math.min(floorHeight-.002,row[a]+dose)
          if (row[a]>=floorHeight-.002) this.through=true
        }
      }
      rows[i]=row
      cut[i]=Math.min(floorHeight-.002,row.reduce((sum,v)=>sum+v,0)/sectors)
    }
    this.clay.underside=rows
    this.clay.foot = cut
    if (this.through) this.cutting = false
  }
}
