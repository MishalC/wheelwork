import { Clay } from './clay.js'

// A full sponge holds 24 percentage points of body moisture. Hand dips
// refill lubrication only. A quick splash still adds runoff to the clay.
export const capacity=.24
export function transfer(game,action,dose) {
  const c=game.clay
  if (c.failure || !(dose>0)) return 0
  if (action==='left' || action==='right') {
    const amount=Math.min(1-game.handMoisture[action],dose)
    game.handMoisture[action]+=amount
    return amount
  }
  const previous=game.sponge
  if (action==='soak') game.sponge=Math.min(1,previous+dose)
  if (action==='wring') game.sponge=Math.max(0,previous-dose)
  if (action==='absorb' || action==='dampen') {
    const amount=action==='absorb' ? Math.min(1-previous,dose,(c.water-.4)/capacity) :
      -Math.min(previous,dose,(1-c.water)/capacity)
    game.sponge=Math.min(1,Math.max(0,previous+amount))
    c.water=Math.min(1,Math.max(.4,c.water-amount*capacity))
  }
  return Math.abs(game.sponge-previous)
}

export function waterStation(ui,game,sound) {
  const actions=['left','right','soak','wring','absorb','dampen']
  const codes=['KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
  const pointers=new Map(),keys=new Set()
  let ready=false,last='',snapshot,spongeBefore,changed=false
  const percent=v=>Math.round(v*100)+'%'
  const reset=()=>{pointers.clear();keys.clear();ready=false;last=''}
  for(const el of ui.bowl.querySelectorAll('[data-water]')) {
    el.onpointerdown=e=>{
      el.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,el.dataset.water)
    }
    el.onpointerup=el.onlostpointercapture=e=>pointers.delete(e.pointerId)
    el.onpointercancel=e=>pointers.delete(e.pointerId)
    el.onkeydown=e=>{
      if(e.code==='Space'||e.code==='Enter') {e.preventDefault();keys.add(el.dataset.water)}
    }
    el.onkeyup=e=>keys.delete(el.dataset.water)
    el.onblur=()=>keys.delete(el.dataset.water)
  }
  ui.bowl.onkeydown=e=>{
    const action=actions[codes.indexOf(e.code)]
    if(action){e.preventDefault();keys.add(action)}
  }
  ui.bowl.onkeyup=e=>keys.delete(actions[codes.indexOf(e.code)])
  addEventListener('blur',reset)
  addEventListener('gamepaddisconnected',reset)
  ui.bowl.onclose=()=>{
    reset()
    game.stop()
    game.waitForRelease=true
    if(changed && game.clay.water!==snapshot.water) game.remember(snapshot,spongeBefore)
  }
  function update(action,flow) {
    const {left,right}=game.handMoisture
    const level=game.sponge
    ui.leftWet.textContent=percent(left)
    ui.rightWet.textContent=percent(right)
    ui.spongeLevel.textContent=percent(level)
    ui.bodyWater.textContent=percent(game.clay.water)
    ui.bowl.style.setProperty('--soaked',String(level))
    const full=level>=.9999,empty=level<.0001
    const hint=action==='absorb' ? full?'Sponge full · Wring it out over the bowl.':flow?'Lifting water from the clay…':'No excess water left.' :
      action==='dampen' ? empty?'Sponge empty · Soak it first.':flow?'Wetting the clay…':'Clay saturated.' :
      action==='soak' ? full?'Sponge full.':'Soaking…' : action==='wring' ? empty?'Sponge empty.':'Squeezing water out…' :
      action ? (action==='both'?'Both hands':action==='left'?'Left hand':'Right hand')+(flow?' dipping…':' fully wet.') :
      full?'Sponge full · Wring before absorbing more.':'Hold to apply. Release to stop.'
    if(ui.waterHint.textContent!==hint) ui.waterHint.textContent=hint
    if(action!==last) {
      ui.bowl.dataset.action=action
      for(const el of ui.bowl.querySelectorAll('[data-water]'))
        el.classList.toggle('working',el.dataset.water===action || action==='both' && ['left','right'].includes(el.dataset.water))
      if(action) sound.splash(action==='left'?-.75:action==='right'?.75:0)
      last=action
    }
  }
  return {
    open() {
      if(game.clay.failure || ui.bowl.open) return
      snapshot=new Clay(game.clay)
      spongeBefore=game.sponge
      changed=false
      reset()
      ui.bowl.dataset.action=''
      for(const el of ui.bowl.querySelectorAll('.working')) el.classList.remove('working')
      update('',0)
      ui.bowl.showModal()
    },
    tick(dt,pad) {
      const button=i=>pad?.buttons[i]?.value ?? 0
      const forces=[6,7,12,13,14,15].map(button)
      if(!ready && forces.every(v=>v<.08)) ready=true
      const active=new Set([...keys,...pointers.values()])
      const amounts=actions.map((a,i)=>active.has(a)?1:ready && forces[i]>.08?forces[i]:0)
      const index=amounts.findIndex(v=>v>0)
      const action=amounts[0] && amounts[1]?'both':actions[index] ?? ''
      const apply=i=>transfer(game,actions[i],dt*amounts[i]*(i<2?1.2:i<4?1:.55))
      const flow=action==='both'?apply(0)+apply(1):index<0?0:apply(index)
      const touching=action==='absorb'||action==='dampen'
      if(touching && flow) changed=true
      update(action,flow)
      if (!ready && !action) ui.waterHint.textContent="Release triggers and D-pad to begin."
      return {action,touching,flow}
    }
  }
}
