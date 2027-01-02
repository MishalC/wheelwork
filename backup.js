import {pack,restore} from './updates.js'
import {glazeNotes,programs} from './kiln.js'

const within=(x,a,b)=>Number.isFinite(x) && x>=a && x<=b
const image=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/

// A file can come from anywhere, so rebuild each pot from checked values only.
function firing(f) {
  const depths=f.depths
  if(!Object.hasOwn(glazeNotes,f.glaze) || !Object.hasOwn(programs,f.program) || ![1,2,3].includes(f.coats) ||
    !within(f.depth,0,1) || depths!==undefined && (!Array.isArray(depths) || depths.length!==f.coats || !depths.every(d=>within(d,0,1))) ||
    f.crack!=null && !(Number.isInteger(f.crack) && within(f.crack,0,64))) throw Error('Invalid firing')
  const {stress,band,at,mm,cause,phase}=f.peak
  if(![stress,band,at,mm].every(Number.isFinite) || ![cause,phase].every(s=>typeof s==='string' && s.length<60)) throw Error('Invalid firing')
  return {glaze:f.glaze,...(depths && {depths}),depth:f.depth,coats:f.coats,program:f.program,
    peak:{...f.peak,stress,band,at,mm,cause,phase},crack:f.crack ?? null}
}
function checked(item,bodies) {
  const {name,body}=item
  if(typeof name!=='string' || !name.trim() || !Object.hasOwn(bodies,body) || !image.test(item.image)) throw Error('Invalid pot')
  return {name:name.slice(0,120),body,...(item.finish && {finish:firing(item.finish)}),image:item.image,clay:pack(restore(item.clay))}
}
const same=({name,body,finish,clay})=>JSON.stringify([name,body,finish?.glaze,finish?.coats,finish?.crack,clay.mean,clay.mass,clay.foot,clay.marks,clay.ink,clay.parts,clay.lid])

export function writeBackup(items) { return JSON.stringify({bhoomi:1,pots:items}) }

// Accept a whole shelf or a single pot. Skip the ones already on the shelf.
export function readBackup(text,bodies,shelf=[]) {
  const data=JSON.parse(text)
  const list=Array.isArray(data?.pots) ? data.pots : [data]
  const seen=new Set()
  for(const item of shelf) try { seen.add(same(checked(item,bodies))) } catch {}
  const pots=[]
  let known=0,broken=0
  for(const item of list) {
    try {
      const pot=checked(item,bodies), key=same(pot)
      if(seen.has(key)) known++
      else { seen.add(key);pots.push(pot) }
    } catch { broken++ }
  }
  return {pots,known,broken}
}
