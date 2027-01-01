import {Clay,floorHeight} from './clay.js'

export const stages=['Roll','Score','Slip','Stack','Blend']
const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n))
export const limit=10
// The saved vessel uses the bowl blank's physical scale. Label the rope
// centreline separately from the open space inside the finished rim.
const scale=Clay.blank('Bowl').scale
export function layerShape(rows,current) {
  const row=current ?? rows.at(-1)
  if(!row) return ''
  const previous=rows.at(current?-1:-2)?.radius ?? .79
  const diameter=r=>(r*20*scale).toFixed(1)
  const before=diameter(previous),after=diameter(row.radius)
  const shape=before===after?'Straight':row.radius<previous?'Narrowing':'Flaring'
  return shape+' · Coil Ø '+before+' → '+after+' cm'
}
export const strength=row=>.32*row.score+.28*row.slip+.40*row.blend
export function validRows(rows) {
  return Array.isArray(rows) && rows.length<=limit && rows.every((r,i)=>r &&
    ['score','slip','blend'].every(k=>Number.isFinite(r[k]) && clamp(r[k])===r[k]) &&
    Number.isFinite(r.radius) && r.radius>=.47 && r.radius<=1.32 &&
    Math.abs(r.radius-(rows[i-1]?.radius ?? .79))<=.101 &&
    Number.isFinite(r.width) && r.width>=.16 && r.width<=.24)
}

export class CoilBuild {
  constructor(rows=[]) {
    this.rows=validRows(rows)?rows.slice():[]
    this.begin()
  }
  begin() {
    this.rollPosition=0
    this.index=0
    this.progress=0
    this.wait=true
    this.current={radius:this.rows.at(-1)?.radius ?? .79,width:.2,score:0,slip:0,blend:0}
  }
  get stage(){return this.rows.length===limit?'Ready':stages[this.index]}
  get idle(){return !this.index && !this.progress}
  undo() {
    if(this.idle) this.rows.pop()
    this.begin()
  }
  advance() {
    if(this.stage==='Ready' || this.stage==='Roll' || this.stage==='Stack') return
    if(this.stage==='Blend') {
      this.rows.push(this.current)
      this.begin()
    } else {
      this.index++
      this.progress=0
      this.wait=true
    }
  }
  tick(dt,left,right,steer=0,roll=0) {
    if(this.stage==='Ready') return 0
    if(this.wait) {
      if(Math.max(left,right)<.08) this.wait=false
      return 0
    }
    const row=this.current,stage=this.stage
    const force=stage==='Roll'||stage==='Blend'?Math.min(left,right):stage==='Score'?left:right
    // Count stick travel, so rocking back and forth helps roll the rope.
    // Holding a deflected stick still earns only the guided rolling rate.
    const sweep=stage==='Roll'?Math.min(dt*6,Math.abs(roll-this.rollPosition)):0
    this.rollPosition=roll
    const travel=Math.min(1-this.progress,(dt+sweep*.15)*force/[1.55,1,1,1.6,1.25][this.index])
    if(!travel) return 0
    if(stage==='Roll') row.width=clamp(row.width+(.65-force)*travel*.11,.16,.24)
    if(stage==='Stack') {
      const r=this.rows.at(-1)?.radius ?? .79
      row.radius=clamp(row.radius+steer*travel*.10,Math.max(.47,r-.10),Math.min(1.32,r+.10))
    }
    this.progress=Math.min(1,this.progress+travel)
    if(['Score','Slip','Blend'].includes(stage)) row[stage.toLowerCase()]=this.progress
    if(this.progress>=1) {
      if(stage==='Blend') this.advance()
      else {this.index++;this.progress=0;this.wait=true}
    }
    return force
  }
}

// Resample the stacked ropes into the same wall topology as a thrown pot.
// A blended joint fills the valley between coils. Keep the lip rounded.
export function coilClay(rows) {
  if(!validRows(rows)||!rows.length) throw Error('Incomplete coil build')
  const c=Clay.blank('Bowl')
  const heights=[floorHeight]
  for(const row of rows) heights.push(heights.at(-1)+row.width*.84)
  const out=[],inside=[]
  for(let b=0;b<=64;b++){
    const u=b*rows.length/64,i=Math.min(rows.length-1,Math.floor(u)),t=u-i
    const r=rows[i],previous=rows[i-1] ?? {radius:.79,width:r.width}
    const mix=t*t*(3-2*t)
    const radius=previous.radius+(r.radius-previous.radius)*mix
    const blend=t<.5?r.blend:rows[i+1]?.blend ?? 1
    const width=previous.width+(r.width-previous.width)*mix
    const half=width*(.5-.137*(1-blend)*Math.cos(Math.PI*t)**4)
    const y=heights[i]+(heights[i+1]-heights[i])*t
    out.push([radius+half,y])
    inside.push([radius-half,y])
    c.mean[b]=radius
    c.strain[b]=0
  }
  const top=rows.at(-1)
  const lip=Array.from({length:19},(_,i)=>{
    const a=Math.PI*(i+1)/20
    return [top.radius+top.width*.5*Math.cos(a),heights.at(-1)+top.width*.42*Math.sin(a)]
  })
  c.fixedSection=[...c.section.slice(0,6),...out,...lip,...inside.reverse(),[0,floorHeight]]
  c.coils=rows.map((row,i)=>({band:Math.max(1,Math.round(64*i/rows.length)),strength:strength(row)}))
  c.splitStrain=c.strain.slice()
  c.pieceName='Coil pot'
  c.rebuild()
  return c
}
