import { contacts } from './parts.js'
// Game-scale thermal model. Each band exchanges heat with the kiln at a
// rate set by its wall thickness. Thick bands dry and change temperature
// slowly. Stress concentrations at a groove amplify thermal differences.
export const programs = {
  Slow: {dry:34, heat:36, cool:42},
  Standard: {dry:12, heat:22, cool:24},
  Fast: {dry:3, heat:12, cool:10}
}

export function coatsAt(recipe,height) {
  if (recipe.depths) return recipe.depths.filter(d=>height>=1-d).length
  return height>=1-recipe.depth ? recipe.coats : 0
}

function thermalModel(clay, recipe) {
  const bottom=clay.bottom
  const joints=(clay.parts ?? []).flatMap(p=>contacts(p).map(i=>({i,p})))
  const bands = clay.mean.map((_,i) => {
    const [r,y] = clay.section[6+i]
    const bore = clay.section[154-i][0]
    const mm = Math.max(.2*clay.scale,clay.wallMM(i))
    const cut = (clay.innerCut[i]+clay.outerCut[i]+clay.maxCuts[i])*100*clay.scale
    const coats = coatsAt(recipe,(y-bottom)/(clay.height-bottom))
    const part=joints.find(j=>j.i===i)?.p
    const coil=clay.coils?.find(j=>j.band===i)
    return {coil,part,mm, cut, y, coats, temp:20, water:clay.water+.025*coats}
  })
  let peak = {stress:0}
  return function sample(label,kiln) {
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
      const seam=clay.seam?.band===i ? (1-clay.seam.strength)*1.12 : 0
      const socket=b.part ? (1-b.part.strength)*1.25+.04*b.part.reach : 0
      const weakness=b.coil ? (1-b.coil.strength)*1.15 : 0
      const stress = weakness + socket + seam + (thermal+steam+contraction+strain)*(1+.78*notch) + .29*notch + Math.max(0,6-b.mm)*.085
      if (stress <= peak.stress) continue
      const cause = weakness>.25 ? 'Weak coil seam' : socket>.25 ? 'Weak '+b.part.kind.toLowerCase()+' joint' : seam>.25 ? 'Weak join' : notch>.36 ? 'Deep carving' : steam>thermal ? 'Trapped moisture' :
        uneven>6 ? 'Uneven wall thickness' : 'Thermal shock'
      peak = {stress,band:i,phase:label,cause,mm:b.mm,at:b.y*clay.scale*10}
    }
    return peak
  }
}

export function firingProfile(clay, recipe) {
  const {dry,heat,cool} = programs[recipe.program]
  const sample = thermalModel(clay,recipe)
  const frames = []
  let peak
  function phase(label,start,end,duration) {
    for (let tick=1; tick<=duration; tick++) {
      const kiln = start + (end-start)*tick/duration
      peak = sample(label,kiln)
      frames.push({label,temp:Math.round(kiln),stress:peak.stress})
    }
  }
  phase('Drying',20,95,dry)
  phase('Heating',95,1180,heat)
  phase('Soaking',1180,1180,5)
  phase('Cooling',1180,20,cool)
  return {frames,peak,crack:peak.stress>=1 ? peak.band : null}
}

// One thermal sample per 180 ms. The selected program sizes the burner
// and vent, while trigger travel controls the actual heating/cooling rates.
export class Kiln {
  temp = 20
  phase = 'Drying'
  elapsed = 0
  soak = 0
  peak = {stress:0}
  constructor(clay,recipe) {
    this.sample = thermalModel(clay,recipe)
    this.rates = programs[recipe.program]
  }
  advance(dt,heat,vent) {
    this.elapsed += dt
    while (this.elapsed >= .18 && this.phase !== 'Done') {
      this.elapsed -= .18
      const {dry,cool,heat:ramp} = this.rates
      const power = 1.8*heat
      const exhaust = 1.6*vent
      const phase = this.phase
      if (phase === 'Cooling') {
        this.temp = Math.max(20,this.temp - 1160/cool*(.55+exhaust-.48*heat))
        if (this.temp<=20) this.phase = 'Done'
      } else if (phase === 'Soaking') {
        this.temp = Math.min(1260,Math.max(1000,this.temp + 38*heat-42*vent))
        if (Math.abs(this.temp-1180)<=35) this.soak++
        if (this.soak>=10) this.phase = 'Cooling'
      } else {
        const drying = phase==='Drying'
        const speed = drying ? 75/dry : 1085/ramp
        this.temp = Math.max(drying ? 20 : 95,this.temp+speed*(power-exhaust))
        if (drying && this.temp>=95) {
          this.temp = 95
          this.phase = 'Heating'
        } else if (this.temp>=1180) {
          this.temp = 1180
          this.phase = 'Soaking'
        }
      }
      this.peak = this.sample(phase,this.temp)
    }
  }
}

// Describe the next useful action from the same state that drives firing.
// The marker shows the variable the player can control in this phase.
export function kilnGuide({phase,temp,soak},heat,vent,pad) {
  const hot = pad ? 'R2' : 'Heat'
  const cold = pad ? 'L2' : 'Vent'
  const release = pad ? 'Release both triggers' : 'Release both controls'
  if (phase==='Cooling') {
    return {
      goal:'Cool to 20 °C', meter:'Cooling progress', position:(1180-temp)/1160,
      action:'rest', prompt:heat || vent ? release : 'Let the kiln cool',
      note:'Cooling is automatic. Venting too fast can crack the pot.'
    }
  }
  if (phase==='Soaking') {
    const low=temp<1145, high=temp>1215
    const action=low ? 'heat' : high ? 'vent' : 'rest'
    const prompt=low ? 'Tap '+hot+' to warm up' : high ? 'Tap '+cold+' to cool down' :
      heat || vent ? release : 'Stay in the green zone'
    return {
      goal:'Hold 1145–1215 °C', meter:'Temperature', position:.5+(temp-1180)/200,
      action, prompt, note:low || high ? 'Return to the green zone to continue.' :
        'The kiln holds its temperature when you let go.',
      count:soak
    }
  }
  const dry = phase==='Drying'
  const goal = dry ? 'Dry to 95 °C' : 'Heat to 1180 °C'
  const near = !dry && temp>=980
  const prompt = vent ? 'Release '+cold : heat>.65 ? 'Ease off '+hot :
    heat<.35 ? (pad ? 'Squeeze R2 halfway' : 'Hold Heat') :
    near ? 'Get ready to release' : 'Keep it steady'
  const note = near ? 'Release '+hot+' at 1180 °C.' :
    dry ? 'Gentle heat lets moisture escape.' : 'Keep the marker in the green zone.'
  return {goal, meter:'Heat pressure', position:heat, action:vent ? 'rest' : 'heat', prompt,note}
}

// Preview and actual dipping use the same coat history. A preview never
// mutates the recipe used for firing or adds water to the piece.
export function addCoat(recipe,glaze,depth) {
  if (recipe?.coats>=3 || depth<=.005) return recipe
  const depths = [...(recipe?.depths ?? []),depth]
  return {glaze,depths,depth:Math.max(...depths),coats:depths.length}
}

export const glazeNotes = {
  Clear:'A transparent, glossy layer keeps the clay color and your brushwork visible.',
  Seafoam:'A blue-green wash lets the clay show through. Overlapping coats deepen the color.',
  Indigo:'Deep blue collects in carved lines. Try a single coat to keep the pattern light.',
  Honey:'A warm amber finish. Try a second, shallower dip to give the rim a richer band.',
  'Chalk white':'A pale glaze softens the color beneath it. More coats give a whiter, denser finish.'
}
