// Game-scale thermal model. Each band exchanges heat with the kiln at a
// rate set by its wall thickness. Thick bands dry and change temperature
// slowly. Stress concentrations at a groove amplify thermal differences.
export const programs = {
  Slow: {dry:34, heat:36, cool:42},
  Standard: {dry:12, heat:22, cool:24},
  Fast: {dry:3, heat:12, cool:10}
}

export function firingProfile(clay, recipe) {
  const {dry,heat,cool} = programs[recipe.program]
  const bands = clay.mean.map((_,i) => {
    const [r,y] = clay.section[6+i]
    const bore = clay.section[154-i][0]
    const mm = (r-bore)*100*clay.scale
    const cut = (clay.innerCut[i]+clay.outerCut[i])*100*clay.scale
    const coats = y >= clay.height*(1-recipe.depth) ? recipe.coats : 0
    return {mm, cut, y, coats, temp:20, water:clay.water+.025*coats}
  })
  const frames = []
  let peak = {stress:0}
  function phase(label, start, end, duration) {
    for (let tick=1; tick<=duration; tick++) {
      const kiln = start + (end-start)*tick/duration
      for (const b of bands) {
        const lag = .65+(b.mm/19)**2
        b.temp += (kiln-b.temp)*(1-Math.exp(-1/lag))
        b.water *= Math.exp(-Math.min(1,Math.max(0,(b.temp-20)/70)) * 5/(b.mm+2))
      }
      for (let i=1; i<bands.length; i++) {
        const b = bands[i]
        const low = bands[Math.max(0,i-4)]
        const high = bands[Math.min(64,i+4)]
        const delta = Math.max(Math.abs(low.temp-b.temp),Math.abs(high.temp-b.temp))
        const uneven = Math.max(Math.abs(low.mm-b.mm),Math.abs(high.mm-b.mm))
        const steam = b.temp>100 && b.temp<260 ? b.water*2.7 : 0
        const thermal = delta/365 + Math.abs(kiln-b.temp)/1060
        const contraction = label==='Cooling' ? b.coats*.042 + Math.abs(low.coats-high.coats)*.035 : 0
        const notch = b.cut/Math.max(b.mm,1)
        const strain = .35*clay.lean[i] + .09*Math.max(0,clay.strain[i])
        const stress = (thermal+steam+contraction+strain)*(1+.78*notch) + .29*notch + Math.max(0,6-b.mm)*.085
        if (stress <= peak.stress) continue
        const cause = notch>.36 ? 'Deep carving' : steam>thermal ? 'Trapped moisture' :
          uneven>6 ? 'Uneven wall thickness' : 'Thermal shock'
        peak = {stress,band:i,phase:label,cause,mm:b.mm,at:b.y*clay.scale*10}
      }
      frames.push({label,temp:Math.round(kiln),stress:peak.stress})
    }
  }
  phase('Drying',20,95,dry)
  phase('Heating',95,1180,heat)
  phase('Soaking',1180,1180,5)
  phase('Cooling',1180,20,cool)
  return {frames,peak,crack:peak.stress>=1 ? peak.band : null}
}
