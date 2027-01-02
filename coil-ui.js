import {CoilBuild,coilClay,limit,stages,strength,validRows,layerShape} from './coils.js'
import {coilView} from './coil-view.js'

const hints={
  Roll:'Squeeze both triggers. Rock the left stick ↕ to roll faster. Light pressure leaves a thicker rope.',
  Score:'Scratch the joining surfaces with L2 so the next coil grips.',
  Slip:'Hold R2 to spread liquid clay along the scored seam.',
  Stack:'Hold R2. Steer left to narrow, right to flare. Keep the stick centered for straight walls.',
  Blend:'Squeeze both triggers to smooth the seam. Stop early with × to keep a ridge.',
  Ready:'The wall is complete. Take your pot to the wheel for decoration.'
}
export function studioMenu(ui,complete,clear,onWheel) {
  const key='bhoomi.coil.draft.v1'
  let rows=[]
  try {
    const data=JSON.parse(localStorage.getItem(key))
    if(validRows(data)) rows=data
  } catch {}
  const build=new CoilBuild(rows)
  const home=ui.startStudio,bench=ui.coilBench
  let draw,angle=0,last='',dirty=true
  const held=new Set()
  home.onkeydown=e=>{
    if(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.key)) {
      e.preventDefault()
      const target=['ArrowLeft','ArrowUp'].includes(e.key)?ui.chooseWheel:ui.chooseCoils
      target.focus()
    }
  }
  function release(){held.clear();clear();build.wait=true}
  function save(){
    try { localStorage.setItem(key,JSON.stringify(build.rows)) }
    catch { ui.coilStatus.textContent='Storage unavailable · keep this tab open' }
  }
  function menu(){
    release()
    if(bench.open) bench.close()
    ui.wheelChoice.textContent=onWheel() ? 'Continue your pot' : 'Wheel throwing'
    ui.coilChoice.textContent=build.rows.length || !build.idle?'Continue coils':'Coil building'
    home.showModal()
    const choice=build.rows.length || !build.idle ? ui.chooseCoils : ui.chooseWheel
    choice.focus()
  }
  ui.homeButton.onclick=menu
  ui.chooseWheel.onclick=()=>{home.close();release()}
  ui.chooseCoils.onclick=()=>{
    home.close()
    release()
    bench.showModal()
    draw ??=coilView(ui.coilCanvas)
    dirty=true
    refresh()
  }
  ui.coilBack.onclick=menu
  bench.oncancel=e=>{e.preventDefault();menu()}
  ui.coilUndo.onclick=()=>{build.undo();save();refresh()}
  ui.coilNext.onclick=()=>{build.advance();save();refresh()}
  ui.coilDone.onclick=()=>{
    if(!build.idle || !build.rows.length) return
    complete(coilClay(build.rows))
    build.rows=[]
    build.begin()
    save()
    bench.close()
    release()
  }
  for(const button of [ui.coilWork,ui.coilIn,ui.coilOut]){
    button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);held.add(button)}
    button.onlostpointercapture=button.onpointerup=button.onpointercancel=()=>held.delete(button)
  }
  const map={KeyA:ui.coilIn,KeyD:ui.coilOut,Space:ui.coilWork}
  bench.onkeydown=e=>{
    if(map[e.code]) {e.preventDefault();held.add(map[e.code])}
    if(e.repeat) return
    if(e.code==='KeyZ') ui.coilUndo.click()
    if(e.code==='KeyF') ui.coilDone.click()
    if(e.code==='Enter'){e.preventDefault();ui.coilNext.click()}
  }
  addEventListener('keyup',e=>held.delete(map[e.code]))
  addEventListener('blur',release)
  function refresh(){
    const {stage,progress,rows}=build
    const ready=stage==='Ready'
    const n=rows.length
    ui.coilCount.textContent=ready?'10 layers':'Layer '+(n+1)+' of '+limit
    ui.coilTitle.textContent=stage
    ui.coilHint.textContent=hints[stage]
    ui.coilMeter.value=ready?1:progress
    ui.coilWork.disabled=ready
    ui.coilWork.textContent=stage==='Score'?'L2 · Score':['Slip','Stack'].includes(stage)?'R2 · '+stage:'L2 + R2 · '+stage
    ui.coilUndo.disabled=!n && build.idle
    ui.coilNext.disabled=!['Score','Slip','Blend'].includes(stage)
    ui.coilNext.textContent=stage==='Blend'?'× Keep ridge':'× Skip · weaker'
    ui.coilDone.disabled=!build.idle || !n
    ui.coilIn.disabled=ui.coilOut.disabled=stage!=='Stack'
    ui.coilRead.textContent=n ? n+' stacked · weakest join '+Math.round(Math.min(...rows.map(strength))*100)+'%' : 'Start on the clay base'
    const active=stage==='Stack' || stage==='Blend'
    ui.coilShape.textContent=layerShape(rows,active?build.current:null)
    ui.coilStatus.textContent=n && build.idle?'△ Finish now or roll another coil':''
    for(const [i,item] of [...ui.coilSteps.children].entries())
      item.className=stages[i]===stage?'active':i<build.index || ready?'done':''
    dirty=true
  }
  return {
    menu,
    shortcuts(tapped){
      if(home.open){
        if(tapped(14)||tapped(12)) ui.chooseWheel.focus()
        if(tapped(15)||tapped(13)) ui.chooseCoils.focus()
        if(tapped(0)) document.activeElement?.click()
        if(tapped(1)) ui.chooseWheel.click()
      } else if(tapped(1)) menu()
      else if(tapped(2)) ui.coilUndo.click()
      else if(tapped(3)) ui.coilDone.click()
      else if(tapped(0)) ui.coilNext.click()
    },
    tick(dt,input,rotate){
      const work=held.has(ui.coilWork)
      const steer=held.has(ui.coilIn)?-1:held.has(ui.coilOut)?1:input.across
      const count=build.rows.length
      const force=build.tick(dt,work?1:input.left,work?1:input.right,steer,input.lift)
      if(count!==build.rows.length) save()
      if(force) refresh()
      angle+=dt*rotate*2
      const msg=build.wait?'Release triggers to begin':build.stage==='Ready'?'Complete':
        Math.round(build.progress*100)+'% · '+Math.round(build.current.width*100)+' mm rope'
      if(last!==msg) ui.coilProgress.textContent=last=msg
      if(dirty || rotate){draw(build,angle);dirty=false}
      return force
    }
  }
}
