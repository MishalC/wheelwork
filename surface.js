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
// and radial rib displacement. Copy touched rows only, for cheap stroke undo.
export function stroke(c, tool, inside, pigment, pattern, left, right, dt, from, to) {
  const pressure = Math.max(left,right)
  const side = Number(inside)
  const brush = tool==='Brush', rib = tool==='Rib'
  const width = rib ? 14 : brush ? (pattern==='Band' ? .7+1.7*pressure : 6) : right>left ? 2 : 5
  const span = rib ? 6 : brush ? .8+pressure : right>left ? 1.55 : 3
  const travel = wrap(to.angle-from.angle)
  const steps = Math.max(1,Math.ceil(Math.max(Math.abs(travel)*sectors/tau,Math.abs(to.band-from.band))))
  const marks = c.marks.slice()
  for (let step=1;step<=steps;step++) {
    const f = step/steps
    const center = from.band+(to.band-from.band)*f
    const x = (from.angle+travel*f)*sectors/tau
    const lo = Math.max(0,Math.floor(center-14)), hi = Math.min(64,Math.ceil(center+14))
    for (let b=Math.max(brush?0:1,Math.ceil(center-width)); b<=Math.min(brush?64:63,center+width); b++) {
      const dy = (b-center)/width
      for (let j=Math.ceil(x-span); j<=x+span; j++) {
        const d = dy*dy+((j-x)/span)**2
        if (d>=1) continue
        const a = (j%sectors+sectors)%sectors
        if (brush && right>=left && !motif(pattern,a,b)) continue
        if (marks[b]===c.marks[b]) marks[b]=marks[b]?.slice() ?? Array(sectors).fill(null)
        const cell = marks[b][a]?.slice() ?? [
          motif(c.outerPattern[b],a,b) ? c.paint[b] : null,
          motif(c.innerPattern[b],a,b) ? c.innerPaint[b] : null,0,0,0]
        const dose = dt*(1-d)/steps/c.scale
        if (brush) cell[side] = left>right ? null : pigment
        else if (rib) {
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

// Both fingertips oppose each other at the +X side of the wheel. The
// material rotates beneath them. Include surface cuts and bore eccentricity.
export function handContacts(clay, hands, angle, input, active) {
  const a = sector(Math.PI/2-angle)
  const projection = Math.cos(angle)
  function thickness(b) {
    const wall = radiusAt(clay,b,a,false) - radiusAt(clay,b,a,true)
    return wall + (clay.ringOffset(b)-clay.ringOffset(b,true))*projection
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
