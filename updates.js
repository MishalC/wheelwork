import { validLid } from './lid.js'
import { validParts } from './parts.js'
import { sectors } from './surface.js'
import { footSteps, floorHeight, initialOffset, Clay, shapes, maxMass, pigments, patterns } from './clay.js'

const key = 'wheelwork.handoff.v1'

export function pack(clay) {
  const {form,mass,marks=Array(65).fill(null),underside=Array(footSteps+1).fill(null),foot=Array(footSteps+1).fill(0),open,eccentricity=open===0 ? initialOffset : 0,hand,mean,strain,paint,water=.4,lean=Array(65).fill(0),
    innerPaint=paint.slice(),outerPattern=Array(65).fill('Band'),innerPattern=Array(65).fill('Band'),
    innerCut=Array(65).fill(0),outerCut=Array(65).fill(0),failure=''} = clay
  const state={form,mass,marks,underside,foot,open,eccentricity,hand,mean,strain,paint,water,lean,
    innerPaint,outerPattern,innerPattern,innerCut,outerCut,failure}
  for(const key of ['coils','ink','veins','damage','scraps','parts','mountOffset','fixedSection'])
    if(clay[key]) state[key]=clay[key]
  if(clay.lid) state.lid={...clay.lid}
  if(clay.seam) state.seam={...clay.seam}
  return state
}

export function restore(data) {
  const clay = new Clay()
  const valid = (x, a, b) => Number.isFinite(x) && x >= a && x <= b
  if (!shapes.includes(data.form) || !valid(data.mass, .5, maxMass(data.form)) ||
    !valid(data.open, 0, 1) || !valid(data.hand, 0, 1) ||
    ![data.mean, data.strain, data.paint].every(a => Array.isArray(a) && a.length === clay.mean.length) ||
    !valid(data.water ?? .4, .4, 1) ||
    (data.lean !== undefined && (!Array.isArray(data.lean) || data.lean.length !== clay.mean.length ||
      !data.lean.every(x => valid(x,0,.16)))) ||
    !data.mean.every(x => valid(x,.2,1.46)) || !data.strain.every(x => valid(x,-.2,6)) ||
    !data.paint.every(x => x === null || Object.values(pigments).includes(x))) throw Error('Incompatible clay state')
  const state = pack(data)
  if (state.veins && (!Number.isInteger(state.veins) || !valid(state.veins,1,5))) throw Error("Invalid marble")
  if (state.damage && (!state.failure || !Number.isInteger(state.damage.band) || !valid(state.damage.band,0,64) ||
      !Number.isInteger(state.damage.sector) || !valid(state.damage.sector,0,sectors-1))) throw Error('Invalid tear')
  if (state.scraps && (!Number.isInteger(state.scraps) || !valid(state.scraps,0,5000))) throw Error('Invalid scraps')
  if (state.lid && !validLid(state.lid)) throw Error('Invalid lid')
  if (state.parts && !validParts(state.parts)) throw Error('Invalid attachments')
  const rings = (a,check) => Array.isArray(a) && a.length === clay.mean.length && a.every(check)
  if (!Array.isArray(state.foot) || state.foot.length!==footSteps+1 ||
      !state.foot.every(y=>valid(y,0,floorHeight-.002)) ||
      !valid(state.eccentricity,0,initialOffset) ||
      ![state.innerCut,state.outerCut].every(a=>rings(a,x=>valid(x,0,1))) ||
      ![state.innerPattern,state.outerPattern].every(a=>rings(a,x=>patterns.includes(x))) ||
      !rings(state.innerPaint,x=>x===null || Object.values(pigments).includes(x)) ||
      !['','Wall folded','Slumped','Wall torn','Cut through'].includes(state.failure)) throw Error('Invalid surface')
  const grid=(rows,n,check)=>Array.isArray(rows) && rows.length===n && rows.every(row=>
    row===null || (Array.isArray(row) && row.length===sectors && row.every(check)))
  const ink=v=>v===null || Object.values(pigments).includes(v)
  if(state.ink && (!Array.isArray(state.ink) || !state.ink.every(s=>Array.isArray(s) && s.length===8 &&
      [0,1].includes(s[0]) && valid(s[1],-.51,1.51) && valid(s[3],-.51,1.51) &&
      valid(s[2],0,64) && valid(s[4],0,64) && patterns.includes(s[5]) && valid(s[6],0,1) && ink(s[7]))))
    throw Error('Invalid brush strokes')
  if (!grid(state.marks,65,x=>x===null || (Array.isArray(x) && (x.length===5 || (x.length===6 || x.length===7 && Number.isInteger(x[6]) && valid(x[6],0,3)) && valid(x[5],-1,1)) &&
      ink(x[0]) && ink(x[1]) && valid(x[2],0,1) && valid(x[3],0,1) && valid(x[4],-.12,.12))) ||
      !grid(state.underside,footSteps+1,x=>valid(x,0,floorHeight-.002))) throw Error('Invalid tool marks')
  Object.assign(clay, state)
  if (state.coils && (!state.fixedSection || !Array.isArray(state.coils) ||
      !state.coils.length || state.coils.length>10 || !state.coils.every(j=>j &&
        Number.isInteger(j.band) && valid(j.band,1,63) && valid(j.strength,0,1))))
    throw Error('Invalid coil seams')
  if (state.fixedSection) {
    if (state.seam && (!Number.isInteger(state.seam.band) || !valid(state.seam.band,1,63) ||
        !valid(state.seam.strength,0,1))) throw Error('Invalid seam')
    const section=state.fixedSection
    if (!Array.isArray(section) || section.length!==clay.section.length ||
        !section.every(p=>Array.isArray(p) && p.length===2 && valid(p[0],0,5) && valid(p[1],0,50)))
      throw Error('Invalid cut profile')
    if (state.mountOffset && !valid(state.mountOffset,0,.16)) throw Error('Invalid mounting')
    clay.splitStrain=clay.strain.slice()
    clay.section=section
    clay.height=Math.max(...section.map(p=>p[1]))
    clay.checkCuts()
  } else clay.rebuild()
  return clay
}

// The release builder stamps only hosted copies. Offline and dev builds never poll.
export function watchRelease(game, choices, idle) {
  const base = new URL('./',location.href)
  const current = document.querySelector('meta[name="wheelwork-build"]')?.content
  if (!current || location.protocol !== 'https:') return
  let saved
  try {
    const data = JSON.parse(sessionStorage.getItem(key))
    sessionStorage.removeItem(key)
    if (data?.to === current) {
      const clay = restore(data.clay)
      const strokes = data.strokes.map(restore)
      Object.assign(game, { clay, strokes, moisture:data.moisture, pigment:data.pigment, tool:data.tool, inside:!!data.inside, pattern:data.pattern ?? 'Band' })
      if (['left','right'].every(side=>{
        const value=data.handMoisture?.[side]
        return Number.isFinite(value) && value>=0 && value<=1
      })) game.handMoisture={...data.handMoisture}
      if (Number.isFinite(data.sponge) && data.sponge>=0 && data.sponge<=1) game.sponge=data.sponge
      if (Number.isFinite(data.speed)) {
        game.wheel.set(data.resume)
        game.wheel.set(data.speed)
        game.wheel.rpm = game.wheel.target
      }
      saved = data
    }
  } catch { /* Storage may be disabled or the geometry format may have changed. */ }

  let checking = false, pending = false
  async function check() {
    if (checking || pending || document.hidden) return
    checking = true
    try {
      const response = await fetch(new URL('version.json',base), { cache:'no-store' })
      if (!response.ok) return
      const { version } = await response.json()
      if (!/^[a-f0-9]{16}$/.test(version) || version === current) return
      // Confirm both resources have switched before reloading a live session.
      const page = await fetch(new URL('?build=' + version,base), { cache:'no-store' })
      if (!page.ok || !(await page.text()).includes('name="wheelwork-build" content="' + version + '"')) return
      pending = true
      const note = document.getElementById('update')
      note.hidden = false
      note.textContent = 'New build ready · updating when idle'
      const apply = setInterval(() => {
        if (!idle() || document.hidden) return
        clearInterval(apply)
        try {
          // A decorated pot with its full undo history can exceed the limit.
          // Carry fewer undo steps rather than hold the update back.
          for (const steps of [60,8,0]) try {
            sessionStorage.setItem(key, JSON.stringify({
              to:version, clay:pack(game.clay), strokes:game.strokes.slice(game.strokes.length-Math.min(steps,game.strokes.length)).map(pack), ...choices(),
              speed:game.wheel.target, resume:game.wheel.resume,
              moisture:game.moisture, handMoisture:game.handMoisture, sponge:game.sponge, pigment:game.pigment, tool:game.tool, inside:game.inside, pattern:game.pattern
            }))
            break
          } catch (error) { if (!steps) throw error }
          location.replace(new URL('?build=' + version,base))
        } catch { note.textContent = 'New build ready · refresh when finished' }
      }, 1000)
    } catch { /* Try again after a transient network error. */ }
    finally { checking = false }
  }
  setInterval(check, 30000)
  document.addEventListener('visibilitychange', check)
  return saved
}
