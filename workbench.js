import { blankPart, fields, kinds, layout } from './parts.js'
import { Bond } from './join.js'
import { Clay } from './clay.js'
import { analog } from './controller.js'

const steps=['Score the vessel','Score the attachment','Apply slip','Press into place','Blend with the rib','Inspect the bond']
const clamp=v=>Math.max(0,Math.min(1,v))
const label=(el,value)=>{if(el.textContent!==value) el.textContent=value}

export function workbench(ui,view,colors,save) {
  let source,clay,body,part,bond,dirty,sites,held=false,angle=0,saving=false
  const sliders=fields.map(field=>ui['part'+field])
  function select(kind) {
    if (bond) return
    part={...(source.parts?.find(p=>p.kind===kind) ?? blankPart(kind))}
    clay.parts=[...(source.parts ?? []).filter(p=>p.kind!==kind),part]
    angle=kind==='Spout'?-.22:.22
    dirty=true
    ui.handleType.setAttribute('aria-pressed',kind==='Handle')
    ui.spoutType.setAttribute('aria-pressed',kind==='Spout')
    fields.forEach((f,i)=>sliders[i].value=Math.round(part[f]*100))
  }
  function open(piece,material) {
    source=piece
    clay=new Clay(piece)
    body=material
    bond=null
    ui.partError.textContent=''
    select(source.parts?.some(p=>p.kind==='Handle')?'Spout':'Handle')
    ui.bench.showModal()
    tick(0,{left:0,right:0,lift:0,across:0})
  }
  function reset() {
    bond=null
    held=false
    ui.partError.textContent=''
    dirty=true
  }
  async function next() {
    if (!bond) {
      bond=new Bond()
      bond.release=true
      angle=0
      dirty=true
    } else if (bond.stage===5) {
      if(saving) return
      saving=true
      part.strength=bond.strength
      try {
        await save(clay,body,clay.parts.length===2?'Teapot':part.kind==='Handle'?'Handled pot':'Spouted pot')
        ui.bench.close()
      } catch { ui.partError.textContent='Could not save. Check available browser storage.' }
      saving=false
    }
  }
  ui.handleType.onclick=()=>select('Handle')
  ui.spoutType.onclick=()=>select('Spout')
  ui.partReset.onclick=reset
  ui.partNext.onclick=next
  ui.partHold.onpointerdown=e=>{
    ui.partHold.setPointerCapture(e.pointerId)
    held=true
  }
  ui.partHold.onlostpointercapture=ui.partHold.onpointercancel=ui.partHold.onpointerup=()=>{held=false}
  addEventListener('blur',()=>{held=false})
  ui.bench.onclose=()=>{held=false;view.endWorkbench()}
  sliders.forEach((slider,i)=>slider.oninput=()=>{
    part[fields[i]]=slider.valueAsNumber/100
    dirty=true
  })
  function shortcuts(tapped) {
    if(tapped(1)) ui.bench.close()
    else if(tapped(2)) reset()
    else if(tapped(0)) next()
    else if(tapped(5)||tapped(4)) select(kinds.find(k=>k!==part.kind))
  }
  function tick(dt,input,pad) {
    let force=0
    if(!bond) {
      const controls=[input.across,input.lift,analog(pad?.axes[2]??0,.16),-analog(pad?.axes[3]??0,.16),input.right-input.left]
      fields.forEach((key,i)=>{
        const v=clamp(part[key]+dt*.55*controls[i])
        if(v===part[key]) return
        part[key]=v
        sliders[i].value=Math.round(v*100)
        dirty=true
      })
    } else {
      const previous=bond.stage
      force=held ? bond.step(dt,.6,.6,-1) : bond.step(dt,input.left,input.right,input.lift)
      if(previous!==bond.stage || (previous===3 && force)) dirty=true
    }
    const done=bond?.stage===5
    const seat=bond?.stage===3
    const handle=part.kind==='Handle'
    ui.partShape.hidden=!!bond
    ui.partWork.hidden=!bond
    ui.partHold.hidden=done
    ui.partNext.hidden=!!bond && !done
    ui.partReset.hidden=!bond
    label(ui.partTitle,bond ? steps[bond.stage] : 'Shape the '+part.kind.toLowerCase())
    label(ui.partNext,done?'Save copy · ×':'Score & attach · ×')
    label(ui.partGuide,!bond ? 'L1 / R1 switch · Left stick adjusts reach and rise. Right stick bends and positions. L2 thins and R2 thickens.' :
      done ? 'Inspect the joint. Square returns to shaping. Saving keeps the original on the shelf.' :
      bond.release ? 'Release both triggers before the next step.' :
      seat ? 'Match L2 and R2 and pull the left stick down to seat the clay.' :
      ['Scratch the wall at the marked contacts. ',handle?'Roughen both ends of the loop. ':'Roughen the spout collar. ','Coat the scratches with liquid clay. ','','Smooth the joint with the rib. '][bond.stage]+'Hold R2 near 60%.')
    if (bond) {
      ui.partProgress.value=bond.progress
      label(ui.partReadout,done ? 'Bond strength · '+Math.round(100*bond.strength)+'%' :
        Math.floor(100*bond.progress)+'% covered · '+Math.round(100*force)+'% pressure')
      label(ui.partHold,seat?'Hold to press':'Hold to work')
    }
    if(dirty) {
      const points=layout(clay,part).points
      const gap=handle ? -.37 : points[1][0]-points[0][0]+.28
      const shift=bond ? gap*(1-bond.seated) : 0
      const ends=handle ? [points[0],points.at(-1)] : [points[1]]
      const loose=(handle ? ends : [points[0]]).map(([x,y])=>[x+shift,y])
      const sites3D=bond?.stage===1 ? loose : bond?.stage===2 ? [...ends,...loose] : ends
      sites=view.previewGlaze(clay,colors[body],null,14,ui.partView,false,{angle,sites:sites3D,kind:part.kind,shift})
      dirty=false
    }
    const ctx=ui.partOverlay.getContext('2d')
    ctx.clearRect(0,0,600,600)
    if (bond && !done) for (const [x,y] of sites) {
      ctx.save()
      ctx.translate(x,y)
      ctx.lineWidth=7
      ctx.strokeStyle='#522918aa'
      ctx.beginPath();ctx.arc(0,0,22,0,2*Math.PI);ctx.stroke()
      ctx.strokeStyle=seat?'#ffce73':'#fff0bb'
      ctx.beginPath();ctx.arc(0,0,22,0,2*Math.PI*bond.progress);ctx.stroke()
      ctx.rotate(bond.turn*Math.PI/36)
      ctx.fillStyle=bond.stage===2?'#f0bb80':bond.stage===4?'#d8a658':'#f2ede1'
      if (!seat) {
        ctx.fillRect(21,-4,39,8)
        if (bond.stage<2) for(let i=-6;i<=6;i+=4) ctx.fillRect(16,i,13,2)
        else ctx.fillRect(16,-13,20,26)
      }
      ctx.restore()
    }
    return force*(.52+.16*Math.cos(bond?.turn??0))
  }
  return {open,tick,shortcuts}
}
