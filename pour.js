import { lidFit } from './lid.js'
import { layout } from './parts.js'

// A vented test lid keeps the rim sealed. Slice the cavity into circular
// disks and solve for the horizontal free surface at the current tilt.
function submerged(q) {
  if (q<=-1) return 0
  if (q>=1) return 1
  return .5+(Math.asin(q)+q*Math.sqrt(1-q*q))/Math.PI
}

export class Pour {
  constructor(c,recipe) {
    this.fit=c.lid ? lidFit(c,recipe) : null
    this.rim=[c.section[90][0]+c.ringOffset(64,true),c.height]
    const part=c.parts.find(p=>p.kind==='Spout')
    const {r,points}=layout(c,part)
    this.points=points
    this.tip=points.at(-1)
    this.pivot=(c.height+c.bottom)/2
    this.unit=.09*c.scale // metres after firing
    this.bore=r*.58*.62
    const [x,y]=points.at(-2)
    this.slope=Math.atan2(this.tip[1]-y,this.tip[0]-x)
    this.loss=.82-.21*Math.abs(2*part.bend-1)-.12*part.reach
    this.disks=Array.from({length:64},(_,i)=>{
      const [a,h]=c.section[154-i], [b,k]=c.section[153-i]
      const ml=Math.PI*(a*a+a*b+b*b)/3*(k-h)*this.unit**3*1e6
      return {ml,r:(a+b)/2,y:(h+k)/2,x:c.ringOffset(i,true)}
    })
    this.full=.75*this.disks.reduce((sum,d)=>sum+d.ml,0)
    this.refill()
  }

  refill() {
    this.fall=this.spill=0
    this.left=this.full
    this.clean=this.drips=0
  }

  step(degrees,dt) {
    const angle=degrees*Math.PI/180, s=Math.sin(angle), c=Math.cos(angle)
    const level=([x,y])=>y*c-x*s
    let lo=Infinity,hi=-Infinity
    for (const d of this.disks) {
      d.h=d.y*c-d.x*s
      d.width=Math.max(.00001,d.r*s)
      lo=Math.min(lo,d.h-d.width)
      hi=Math.max(hi,d.h+d.width)
    }
    for (let i=0;i<16;i++) {
      const mid=(lo+hi)/2
      let ml=0
      for (const d of this.disks) ml+=d.ml*submerged((mid-d.h)/d.width)
      if (ml<this.left) lo=mid
      else hi=mid
    }
    let spill=0
    if (this.fit && (this.fall || degrees>=this.fit.limit)) {
      this.fall=Math.min(1,this.fall+dt)
      // Once uncovered, the tilted rim acts as a weir.
      const depth=Math.max(0,hi-level(this.rim))*this.unit
      spill=Math.min(this.left,1.7*this.unit*Math.max(.05,this.rim[0])*depth**1.5*dt*1e6)
      this.left-=spill
      this.spill+=spill
    }
    const crest=Math.max(...this.points.map(level))
    const wet=Math.min(1,Math.max(0,(hi-crest+this.bore)/(2*this.bore)))
    const head=Math.max(0,hi-level(this.tip)+this.bore)*this.unit
    const speed=this.loss*Math.sqrt(2*9.81*head)*wet
    const radius=this.bore*this.unit
    const ml=Math.min(this.left,Math.PI*radius**2*speed*dt*1e6)
    // Weber number approximates when inertia overcomes adhesion at the lip.
    const direction=angle-this.slope
    const weber=1000*speed**2*2*radius/.072
    const drip=weber<22+26*Math.max(0,-Math.sin(direction))
    this.left-=ml
    if (drip) this.drips+=ml
    else this.clean+=ml
    return {spill,ml,drip,speed,direction,angle}
  }
}
