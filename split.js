import { remapInk } from './ink.js'
import { Clay, floorHeight } from './clay.js'

// Cut the actual deformed profile. Resample the two wall runs independently
// so the mesh, paint grid and kiln keep their usual 65-band topology.
export const slab = .08
export function splitBody(source, height) {
  const section=source.section
  const next=section.slice(6,71).findIndex(([,y])=>y>=height)
  if (next<1 || height>=section[70][1]) throw RangeError('Cut must cross the wall')
  const y=section[5+next][1]
  const split=next-1+(height-y)/(section[6+next][1]-y)
  function part(upper) {
    const c=new Clay(source)
    const offset=upper ? height-floorHeight : 0
    const bands=Array.from({length:65},(_,i)=>upper ? split+(64-split)*i/64 : split*i/64)
    const sample=(i,dir)=>bands.map(b=>{
      const a=Math.floor(b), t=b-a
      const p=section[i+dir*a], q=section[i+dir*Math.ceil(b)]
      return [p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])-offset]
    })
    const outside=sample(6,1), inside=sample(154,-1)
    const base=section.slice(0,6).map(([r,h])=>[r,h])
    if (upper) {
      // Join a fresh slab sized to the cut rather than reusing the original foot.
      c.foot.fill(floorHeight-slab)
      c.underside=c.underside.map(()=>null)
      for (const p of base) p[0]*=outside[0][0]/section[6][0]
    }
    const lip=section.slice(71,90).map(([r,h],i)=>upper ? [r,h-offset] :
      [outside[64][0]+(inside[64][0]-outside[64][0])*(i+1)/20,height])
    for (const key of ['lean','mean','strain','marks','paint','innerPaint','innerPattern','outerPattern','innerCut','outerCut']) {
      c[key]=bands.map(b=>source[key][Math.round(b)])
    }
    if(source.ink) c.ink=remapInk(source,upper?split:0,upper?64:split,0,64)
    delete c.scraps
    c.section=[...base,...outside,...lip,...inside.reverse(),[0,floorHeight]]
    c.fixedSection=c.section
    c.height=Math.max(...c.section.map(p=>p[1]))
    c.checkCuts()
    return c
  }
  return [part(false),part(true)]
}
