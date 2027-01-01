import { Clay, maxMass } from './clay.js'
import { splitBody } from './split.js'

export function salvage(c) {
  if (!c.damage || !c.failure || c.parts?.length || c.lid) return
  const band=c.damage.band-6
  if (band<6) return
  const source=new Clay(c)
  delete source.damage
  source.failure=''
  const [base]=splitBody(source,c.section[6+band][1])
  if (base.failure || base.grams>=c.grams || base.grams<100) return
  base.scraps=(c.scraps ?? 0)+c.grams-base.grams
  base.hand=.88
  delete base.seam
  return base
}

// Only the active wheel piece owns loose scraps. A committed batch clears
// its undo chain, so no state can restore material already in the bin.
export function reclaim(game,whole,storage) {
  const c=game.clay
  if (c.finish || whole && !c.failure) return false
  const grams=(c.scraps ?? 0)+(whole ? c.grams : 0)
  if (!grams) return false
  storage.setItem(bin,String(balance(storage)+grams))
  if (whole) game.clay=new Clay()
  else delete c.scraps
  game.strokes=[]
  game.clearFailure()
  game.stop()
  return true
}

const bin='bhoomi.reclaim.grams'
export function balance(storage) {
  const n=Number(storage.getItem(bin))
  return Number.isSafeInteger(n) && n>0 ? n : 0
}
export function reuse(game,storage) {
  const available=balance(storage)
  const grams=Math.min(1000*maxMass('Lump'),Math.floor(available/250)*250)
  if (grams<500 || game.clay.failure || game.clay.scraps) return false
  storage.setItem(bin,String(available-grams))
  game.reset('Lump')
  game.clay.mass=grams/1000
  game.strokes=[]
  return true
}

export function workbench(ui,game,choose) {
  const panel=ui.methods
  let base,stage=0
  const options=()=>[...panel.querySelectorAll('button:not([disabled]):not([hidden])')]
  function refresh() {
    const c=game.clay
    base=salvage(c)
    const amount=(c.scraps ?? 0)+(c.failure ? c.grams : 0)
    ui.recoverCut.hidden=!base
    ui.recoverCut.textContent=base ? 'Trim below tear · keep '+base.grams+' g · collect '+base.scraps+' g' : ''
    ui.processClay.hidden=!amount
    ui.processClay.textContent=['Crush','Soak','Knead & bank'][stage]+' · '+amount+' g'
    ui.recoverNote.textContent=amount ? (c.failure?'Includes the failed pot. ':'Loose offcuts only. ')+
      ['Crush into chips.','Soak until soft. Water adds no clay.','Kneading commits the batch and clears wheel undo.'][stage] :
      'Trim a damaged rim to collect offcuts. Fired pieces stay out of the bin.'
    ui.techniques.hidden=!!c.failure
    ui.methodTitle.textContent=c.failure ? 'Recover your clay' : 'Techniques & recovery'
    try {
      const grams=balance(localStorage)
      ui.stock.textContent=grams+' g ready'
      ui.reuseClay.disabled=grams<500 || !!amount
    } catch { ui.stock.textContent='Storage unavailable'; ui.reuseClay.disabled=true }
  }
  ui.moreTools.onclick=()=>{
    if(game.clay.mountOffset) return
    game.stop()
    stage=0
    refresh()
    panel.showModal()
    options().find(b=>b.offsetWidth && !b.closest('[hidden]') && b.id!=='leaveMethods')?.focus()
  }
  for (const el of ui.techniques.children) el.onclick=()=>{
    const tool=el.dataset.method
    if (tool==='Marble') {
      game.remember(new Clay(game.clay))
      game.clay.veins=(game.clay.veins ?? 0)%5+1
      game.clay.marks=game.clay.marks.slice()
    }
    if (tool==='Pinch') {
      game.wheel.set(0)
      game.wheel.rpm=0
    }
    choose(tool==='Marble'?'Hands':tool)
    panel.close()
  }
  ui.recoverCut.onclick=()=>{
    if (!base) return
    game.remember(game.clay)
    game.clay=base
    game.clearFailure()
    game.grace=4
    choose('Hands')
    panel.close()
  }
  ui.processClay.onclick=()=>{
    if(stage<2) { stage++;refresh();return }
    try {
      if(reclaim(game,!!game.clay.failure,localStorage)) {
        stage=0
        choose('Hands')
        refresh()
      }
    } catch { ui.recoverNote.textContent='Unable to store reclaim. Your clay is still on the wheel.' }
  }
  ui.reuseClay.onclick=()=>{
    try {
      if(reuse(game,localStorage)) {
        choose('Hands')
        game.wheel.set(45)
        panel.close()
      }
    } catch { ui.recoverNote.textContent='Unable to read reclaim storage.' }
  }
  return tapped=>{
    const items=options().filter(b=>b.offsetWidth)
    const index=items.indexOf(document.activeElement)
    if(tapped(1)) panel.close()
    else if(tapped(0)) items[index]?.click()
    else if(tapped(12)||tapped(14)) items[(index+items.length-1)%items.length]?.focus()
    else if(tapped(13)||tapped(15)) items[(index+1)%items.length]?.focus()
  }
}
