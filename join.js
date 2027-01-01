import { remapInk } from './ink.js'
import { Clay, floorHeight } from './clay.js'
import { tau } from './surface.js'

// The cut rim is flat. The upper half retains the original rounded lip.
// Recognize old shelf records too, even if the player renamed the halves.
export function edge(c) {
  if (c.coils || !c.fixedSection || c.failure || c.seam) return null
  return c.section[80][1]-c.section[70][1]<1e-6 ? 'Lower' : 'Upper'
}

export function fit(lower,upper) {
  if (edge(lower)!=='Lower' || edge(upper)!=='Upper') return 'Choose one lower and one upper half.'
  if (Math.abs(lower.scale-upper.scale)>.00001) return 'Choose pieces from the same size blank.'
  const diff=Math.abs(lower.section[70][0]-upper.section[6][0])
  if (diff>.28) return 'Rework the lower rim to match the upper opening more closely.'
  if (lower.height+upper.height-floorHeight>49) return 'These pieces are too tall to join.'
  return ''
}

const count=72
const clamp=x=>Math.max(0,Math.min(1,x))
export class Bond {
  gap=0
  stage=0
  turn=0
  seated=0
  release=false
  damage=0
  rows=Array.from({length:5},()=>new Float32Array(count))
  get progress() {
    if (this.stage===5) return 1
    if (this.stage===3) return this.seated
    return this.rows[this.stage].reduce((s,v)=>s+Math.min(1,v),0)/count
  }
  get strength() {
    const quality=this.rows.reduce((sum,row,i)=>i===3 ? sum :
      sum+row.reduce((s,v)=>s+clamp(v),0)/count,0)/4
    return clamp(quality-this.damage-.65*this.gap)
  }
  step(dt,left,right,lift) {
    if (this.stage===5) return 0
    if (this.release) {
      if (left<.05 && right<.05) this.release=false
      return 0
    }
    let force=right
    if (this.stage===3) {
      force=Math.min(left,right)*Math.max(0,-lift)*clamp(1-2*Math.abs(left-right))
      this.seated=clamp(this.seated+dt*force*.95)
    } else {
      // Integrate every sector crossed, even at low FPS. A medium squeeze
      // fills the edge in one revolution. Heavy pressure overworks the clay.
      const end=this.turn+dt*count*.38
      const row=this.rows[this.stage]
      for (let x=this.turn;x<end;) {
        const next=Math.min(end,Math.floor(x)+1)
        const k=Math.floor(x)%count
        // Extra light passes can fill missed spots without damaging finished ones.
        if (row[k]<1) {
          const dose=Math.min((next-x)*force*1.8,1-row[k])
          row[k]+=dose
          this.damage+=dose*Math.max(0,force-.68)*2/(4*count)
        }
        x=next
      }
      this.turn=end%count
    }
    if (this.progress>=.99999) {
      this.stage++
      this.release=true
    }
    return force
  }
}

export class Join extends Bond {
  constructor(lower,upper) {
    super()
    const error=fit(lower,upper)
    if (error) throw Error(error)
    this.lower=lower
    this.upper=upper
    this.gap=Math.abs(lower.section[70][0]-upper.section[6][0])
  }
  finish() {
    if (this.stage!==5) throw Error('Finish smoothing the seam first.')
    const a=this.lower,b=this.upper,c=new Clay(a)
    const shift=a.height-floorHeight
    // Keep the lower foot and upper lip. Discard the temporary slab and
    // resample the two open runs onto the editable 65-ring wall.
    const mid=Math.max(8,Math.min(56,Math.round(64*shift/(shift+b.section[70][1]-floorHeight))))
    const bands=Array.from({length:65},(_,i)=>i<=mid ?
      [a,64*i/mid,0] : [b,64*(i-mid)/(64-mid),shift])
    const wall=(start,dir)=>{
      const points=bands.map(([piece,t,dy])=>{
        const p=piece.section[start+dir*Math.floor(t)],q=piece.section[start+dir*Math.ceil(t)]
        return [p[0]+(q[0]-p[0])*(t%1),p[1]+(q[1]-p[1])*(t%1)+dy]
      })
      points[mid][0]=(points[mid][0]+b.section[start][0])/2
      for(let pass=0;pass<3;pass++) {
        const radii=points.map(p=>p[0])
        for(let i=mid-2;i<=mid+2;i++) {
          const blend=(1-Math.abs(i-mid)/3)*this.strength
          points[i][0]+=blend*((radii[i-1]+radii[i+1])/2-radii[i])
        }
      }
      return points
    }
    const outside=wall(6,1),inside=wall(154,-1)
    for (const key of ['lean','strain','marks','paint','innerPaint','innerPattern','outerPattern','innerCut','outerCut']) {
      c[key]=bands.map(([piece,t])=>piece[key][Math.round(t)])
    }
    if(a.ink || b.ink) c.ink=[...remapInk(a,0,64,0,mid),...remapInk(b,0,64,mid,64)]
    c.mean=outside.map(([r],i)=>(r+inside[i][0])/2)
    c.fixedSection=[...a.section.slice(0,6),...outside,...b.section.slice(71,90).map(([r,y])=>[r,y+shift]),...inside.reverse(),[0,floorHeight]]
    c.water=Math.min(1,(a.water+b.water)/2+.025)
    c.seam={band:mid,strength:this.strength}
    c.splitStrain=c.strain.slice()
    c.rebuild()
    return c
  }
}

// Front elevation of the two actual profiles with a rotating work surface.
export function drawJoin(canvas,j,color,force) {
  const ctx=canvas.getContext('2d'), a=j.lower,b=j.upper
  const scale=Math.min(105,216/(a.actualHeight+b.height-floorHeight))
  const y=148+(b.height-floorHeight-a.actualHeight)*scale/2
  const gap=56*(1-j.seated)
  ctx.save()
  ctx.scale(2,2)
  ctx.clearRect(0,0,480,300)
  ctx.translate(240,y)
  const gradient=ctx.createLinearGradient(-108,0,108,0)
  gradient.addColorStop(0,'#321b1377')
  gradient.addColorStop(.34,'#fff2cd44')
  gradient.addColorStop(.6,'#ffffff00')
  gradient.addColorStop(1,'#27140da8')
  for (const upper of [false,true]) {
    const c=upper ? b : a
    const top=upper ? floorHeight : a.height
    const dy=(upper ? -1 : 1)*gap/2
    const rimY=dy-(c.section[70][1]-top)*scale
    const rimR=c.section[70][0]*scale
    const rows=upper ? c.section.slice(6,71) : c.section.slice(1,71)
    ctx.beginPath()
    for(const side of [-1,1]) for (const [r,h] of side<0 ? rows : rows.slice().reverse())
      ctx.lineTo(side*r*scale,dy-(h-top)*scale)
    ctx.closePath()
    ctx.fillStyle=color
    ctx.fill()
    ctx.fillStyle=gradient
    ctx.fill()
    if (upper || gap>3) {
      ctx.save()
      ctx.globalAlpha=upper ? 1 : Math.min(1,gap/22)
      ctx.fillStyle=color
      ctx.beginPath()
      ctx.ellipse(0,rimY,rimR,rimR*.14,0,0,tau)
      ctx.fill()
      ctx.strokeStyle='#fff1cd88'
      ctx.stroke()
      ctx.fillStyle='#492b20'
      ctx.beginPath()
      ctx.ellipse(0,rimY,c.section[90][0]*scale,c.section[90][0]*scale*.14,0,0,tau)
      ctx.fill()
      ctx.restore()
    }
    const r=c.section[upper?6:70][0]*scale
    const score=j.rows[upper?1:0]
    for(let i=0;i<count;i++) {
      const angle=tau*(i+.5-j.turn)/count
      if(Math.cos(angle)<0) continue
      const x=Math.sin(angle)*r
      const smooth=clamp(j.rows[4][i])
      ctx.globalAlpha=1-smooth
      ctx.strokeStyle=j.rows[2][i]>.1 ? '#edbc86' : score[i]>.1 ? '#562d1b' : '#ffdc93'
      ctx.lineWidth=j.rows[2][i]>.1 ? 5 : 2
      ctx.beginPath()
      ctx.moveTo(x,dy)
      ctx.lineTo(x+(score[i]>.1?3:0),dy+(upper?-1:1)*(score[i]>.1?7:2))
      ctx.stroke()
    }
    ctx.globalAlpha=1
  }
  if (j.stage<5 && j.stage!==3) {
    ctx.translate(0,(j.stage===0?1:j.stage===1?-1:j.stage===2?Math.cos(j.turn*.35):0)*gap/2)
    ctx.rotate(j.stage===1 ? .45 : -.45)
    ctx.translate(0,12*(1-force))
    ctx.fillStyle='#693a21'
    ctx.fillRect(16,-5,98,10)
    ctx.fillStyle=j.stage===4?'#d7a154':j.stage===2?'#edbc86':'#bcc8c9'
    ctx.beginPath()
    ctx.roundRect(0,j.stage===4?-23:-7,42,j.stage===4?46:14,6)
    ctx.fill()
    if(j.stage<2) for(let i=-6;i<=6;i+=4) ctx.fillRect(-9,i,12,2)
  }
  ctx.restore()
}
