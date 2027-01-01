import { recordInk } from './ink.js'

// Angles follow the lathe, measured from +Z towards +X in material space.
export const sectors = 112
export const tau = Math.PI*2
export const sector = angle => (Math.round(angle*sectors/tau)%sectors+sectors)%sectors
export const wrap = angle => Math.atan2(Math.sin(angle),Math.cos(angle))

export function motif(pattern, i, band) {
  const across = Math.abs(i%14-7)
  const up = Math.abs(band%10-5)
  switch (pattern) {
    case 'Wave': return Math.abs(band%10 - 5 - 2.5*Math.sin(tau*i/14)) < 1.8
    case 'Diamonds': return across/7 + up/5 <= .92
    case 'Checks': return (i%14 < 7) === (band%10 < 5)
    default: return true
  }
}

// Each touched cell stores outside and inside pigment, both carving depths,
// radial displacement, signed work history and a bit per vector-painted
// face. Older saves have only the first five entries. Copy touched rows only.
export function stroke(c, tool, inside, pigment, pattern, left, right, dt, from, to) {
  const pressure = Math.max(left,right)
  const side = Number(inside)
  const brush = tool==='Brush', rib = tool==='Rib'
  const hand=tool==='Hands' || tool==='Pinch', stamp=tool==='Stamp'
  const free=brush && ['Band','Fine','Wash'].includes(pattern)
  const width = hand ? 8 : stamp ? 6 : rib ? 14 : brush ? (free ? .7+1.7*pressure : 6) : right>left ? 2 : 5
  const span = hand ? 5 : stamp ? 5 : rib ? 6 : brush ? .8+pressure : right>left ? 1.55 : 3
  const travel = wrap(to.angle-from.angle)
  if(free && c.ink && !travel && from.band===to.band) {
    const last=c.ink.at(-1)
    if(last && last[0]===side && Math.abs(wrap(last[3]*tau-to.angle))<1e-7 &&
      last[4]===to.band && last[5]===pattern && last[6]===pressure &&
      last[7]===(right>=left?pigment:null)) return
  }
  if(free || c.ink && ['Carve','Chatter','Sgraffito'].includes(tool))
    recordInk(c,side,from,to,travel,free?pattern:'Band',pressure,
      free && right>=left || tool==='Sgraffito' && left>right ? pigment : null)
  const steps = Math.max(1,Math.ceil(Math.max(Math.abs(travel)*sectors/tau,Math.abs(to.band-from.band))))
  const marks = c.marks.slice()
  const top=hand ? 64 : 63
  for (let step=1;step<=steps;step++) {
    const f = step/steps
    const center = from.band+(to.band-from.band)*f
    const x = (from.angle+travel*f)*sectors/tau
    const lo = Math.max(0,Math.floor(center-14)), hi = Math.min(64,Math.ceil(center+14))
    for (let b=Math.max(brush?0:1,Math.ceil(center-width)); b<=Math.min(brush?64:top,center+width); b++) {
      const dy = (b-center)/width
      for (let j=Math.ceil(x-span); j<=x+span; j++) {
        const skew=tool==='Chatter' ? left*dy : 0
        const d = dy*dy+((j-x)/span+skew)**2
        if (d>=1) continue
        const a = (j%sectors+sectors)%sectors
        if (brush && right>=left && !motif(pattern,a,b)) continue
        if (marks[b]===c.marks[b]) marks[b]=marks[b]?.slice() ?? Array(sectors).fill(null)
        const cell = marks[b][a]?.slice() ?? [
          motif(c.outerPattern[b],a,b) ? c.paint[b] : null,
          motif(c.innerPattern[b],a,b) ? c.innerPaint[b] : null,0,0,0]
        const dose = dt*(1-d)/steps/c.scale
        if (brush) {
          cell[side] = left>right ? null : pigment
          // The coarse grid remains available for sampling and older saves.
          if(free || cell.length>6) {
            cell[5] ??= 0
            cell[6]=free ? (cell[6] ?? 0) | (1<<side) : cell[6] & ~(1<<side)
          }
        } else if (hand) {
          // Signed work memory. Stretch softens a patch, compression firms it.
          const history=cell[5] ?? 0
          const squeeze=Math.min(left,right)
          const change=(right-left)*.42+squeeze*.23
          cell[4]=Math.max(-.12,Math.min(.12,cell[4]+dose*change*(1+.45*history)))
          cell[5]=Math.max(-1,Math.min(1,history+dose*(right-left+squeeze)))
        } else if (stamp) {
          const u=(j-x)/span
          const line=left>right ? Math.abs(Math.abs(u)+Math.abs(dy)-.68) : Math.abs(Math.sqrt(d)-.55)
          if(line<.14 || d<.036) cell[4]=(inside?1:-1)*Math.max(Math.abs(cell[4]),pressure*.055)
        } else if (tool==='Sgraffito') {
          if(left>right) cell[side]=pigment
          else {
            cell[side]=null
            cell[2+side]=Math.min(1,cell[2+side]+dose*Math.max(0,right-.55)*.22)
          }
        } else if (rib) {
          cell[5]=Math.max(-1,(cell[5] ?? 0)-dose*pressure*2)
          const chord = c.mean[lo]+(c.mean[hi]-c.mean[lo])*(b-lo)/(hi-lo)
          const bend = (chord-c.mean[b]-cell[4])*pressure*10+(inside?1:-1)*right*.48
          cell[4] = Math.max(-.12,Math.min(.12,cell[4]+dose*bend))
        } else {
          cell[2+side] = Math.min(1,cell[2+side]+dose*pressure*(right>left ? .32 : .16))
          cell[side] = null
        }
        marks[b][a]=cell
      }
    }
  }
  c.marks=marks
  c.checkCuts()
}

// The rib shifts both faces, preserving cross-sectional clay area.
export function radiusAt(c,b,i,inside) {
  const outer=c.section[6+b][0], inner=c.section[154-b][0]
  const cell=c.marks[b]?.[i]
  if (!cell) return inside ? inner : outer
  const shift=Math.max(.08-inner,cell[4])
  const bore=inner+shift
  const rim=Math.sqrt(outer*outer-inner*inner+bore*bore)
  const ratio=Math.min(1,(rim-bore-.002)/Math.max(.0001,cell[2]+cell[3]))
  return inside ? bore+cell[3]*ratio : rim-cell[2]*ratio
}

export function thicknessAt(c,b,a) {
  return radiusAt(c,b,a,false)-radiusAt(c,b,a,true)
    +(c.ringOffset(b)-c.ringOffset(b,true))*Math.sin(a*tau/sectors)
}

// Both fingertips oppose each other at the +X side of the wheel. The
// material rotates beneath them. Include surface cuts and bore eccentricity.
export function handContacts(clay, hands, angle, input, active) {
  const a = sector(Math.PI/2-angle)

  function thickness(b) {
    return thicknessAt(clay,b,a)
  }
  function sample(height, pressure) {
    const band = height*64
    const i = Math.min(63, Math.floor(band))
    const low = thickness(i)
    const mm = Math.max(0, low+(thickness(i+1)-low)*(band-i))*clay.scale*100
    return { pressure:active ? pressure : 0, mm, thin:mm<5 }
  }
  return { left:sample(hands.inside,input.left), right:sample(hands.outside,input.right) }
}
