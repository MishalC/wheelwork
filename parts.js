import { radiusAt, sector } from './surface.js'

export const kinds=['Handle','Spout']
export const fields=['reach','rise','bend','mount','size']
export const blankPart=kind=>({kind,reach:.5,rise:.5,bend:.5,mount:.5,size:.5,strength:1})
export function validParts(parts) {
  return Array.isArray(parts) && parts.length<=2 && new Set(parts.map(p=>p?.kind)).size===parts.length &&
    parts.every(p=>kinds.includes(p?.kind) && [...fields,'strength'].every(k=>Number.isFinite(p[k]) && p[k]>=0 && p[k]<=1))
}
export function contacts(p) {
  const center=Math.round(24+16*p.mount)
  const span=Math.round(10+12*p.rise)
  return p.kind==='Handle' ? [center+span,center-span] : [center]
}

export function layout(c,p) {
  const handle=p.kind==='Handle', side=handle ? -1 : 1
  const a=sector(side*Math.PI/2)
  const anchor=(band,inner=false)=>[
    c.ringOffset(band,inner)+side*radiusAt(c,band,a,inner),c.section[6+band][1]]
  const [i,j]=contacts(p)
  const [x,y]=anchor(i)
  const r=handle ? .048+.073*p.size : .104+.07*p.size
  const reach=handle ? .39+.75*p.reach : .66+1.12*p.reach
  if(handle) {
    const [u,v]=anchor(j)
    const edge=Math.min(...Array.from({length:i-j+1},(_,k)=>anchor(j+k)[0]))
    const tip=edge-reach, mid=v+(y-v)*(.25+.5*p.bend)
    const inset=b=>Math.min(.065,Math.abs(anchor(b)[0]-anchor(b,true)[0])*.48)
    return {r:Math.min(r,(y-v)*.29),points:[[x+inset(i),y],[edge-reach*.56,y+.065],
      [tip,mid],[edge-reach*.56,v-.065],[u+inset(j),v]]}
  }
  const inner=anchor(i,true)[0]
  const h=.18+1.29*p.rise
  return {r,points:[[inner-.015,y],[x+.09,y],[x+reach*.52,y+h*(.08+.64*p.bend)],
    [x+reach*.85,y+h*.72],[x+reach,y+h]]}
}
