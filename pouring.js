import { Pour } from './pour.js'

export function pourStation(ui,view) {
  const ctx=ui.pourView.getContext('2d')
  let pot,model,drops,bead
  function reset() {
    pot.refill()
    ui.tilt.value=0
    drops=[]
    bead=0
  }
  ui.refill.onclick=reset
  ui.pouring.onclose=()=>{
    model.dispose()
    model=pot=null
  }

  function tick(dt,{across}) {
    const degrees=Math.min(105,Math.max(0,+ui.tilt.value+across*dt*48))
    ui.tilt.value=degrees
    const seated=!pot.fall
    const {spill,ml,drip,speed,direction,angle}=pot.step(degrees,dt)
    const k=205/model.radius
    const [x,y]=pot.tip, dy=y-pot.pivot
    const px=262+k*(x*Math.cos(angle)+dy*Math.sin(angle))
    const py=210-k*(dy*Math.cos(angle)-x*Math.sin(angle))
    const scale=k/pot.unit
    const velocity=speed*scale, gravity=9.81*scale
    ctx.clearRect(0,0,840,500)
    ctx.fillStyle='#94bdbc'
    ctx.fillRect(0,469,840,31)
    ctx.fillStyle='#407a7d'
    ctx.fillRect(0,469,840,4)
    if (spill) {
      const [rx,ry]=pot.rim
      const u=262+k*(rx*Math.cos(angle)+(ry-pot.pivot)*Math.sin(angle))
      const v=210-k*((ry-pot.pivot)*Math.cos(angle)-rx*Math.sin(angle))
      ctx.strokeStyle='#5cabbc'
      ctx.lineWidth=10
      ctx.beginPath()
      ctx.moveTo(u,v)
      ctx.quadraticCurveTo(u+130,v+20,u+145,469)
      ctx.stroke()
    }
    ctx.drawImage(model.render(angle,pot.fall),57,5,410,410)

    // Carry packets in world space after release, even as the pot moves.
    if (drip) bead+=ml
    if (ml && (!drip || bead>.48)) {
      const n=drip ? 1 : Math.ceil(dt*240)
      for (let i=0;i<n;i++) drops.push({
        x:px-(drip ? k*pot.bore : 0),y:py+(drip ? k*pot.bore : 0),
        vx:drip ? -12 : velocity*Math.cos(direction),
        vy:drip ? 22 : velocity*Math.sin(direction),
        age:-dt*i/n,drip
      })
      bead=0
    }
    ctx.lineCap='round'
    ctx.lineWidth=Math.max(4,k*pot.bore*1.55)
    ctx.strokeStyle='#348b9f'
    ctx.fillStyle='#348b9f'
    ctx.beginPath()
    for (const d of drops) {
      const t=d.age+=dt
      const u=d.x+t*d.vx,v=d.y+t*(d.vy+.5*t*gravity)
      d.done=v>469
      if (d.done) continue
      if (d.drip) {
        ctx.moveTo(u+4,v)
        ctx.ellipse(u,v,4,6,0,0,Math.PI*2)
      } else {
        const end=t+1/220
        ctx.moveTo(u,v)
        ctx.lineTo(d.x+end*d.vx,Math.min(469,d.y+end*(d.vy+.5*end*gravity)))
      }
    }
    ctx.stroke()
    drops=drops.filter(d=>!d.done)
    ui.pourDegrees.textContent='Tilt '+Math.round(degrees)+'°'
    ui.pourStats.textContent=Math.round(pot.left)+' ml left · '+Math.round(pot.clean)+' ml clean · '+Math.round(pot.drips)+' ml dribbled'
    ui.lidState.textContent=pot.fit ? pot.fit.text+(pot.fall?' · Lid fell off':' · Lid on') : 'Vented test lid · ¾ full at refill'
    if (pot.spill) ui.pourStats.textContent+=' · '+Math.round(pot.spill)+' ml spilled'
    if (pot.fall) {
      ui.pourHint.textContent=pot.fit.label==='Too small' ? 'The lid dropped inside. Throw a wider collar on the unfired copy.' :
        pot.fit.label==='Too tight' ? 'The collar could not enter. Try a narrower collar.' :
        'Lid off · Refill to reseat it. Try a deeper collar with 1–3 mm clearance.'
      if (seated || pot.fall<.15) return .9
    } else {
      ui.pourHint.textContent=pot.left<.1 ? 'Empty · Refill to try another angle.' :
        !ml ? degrees>=104 ? 'Below the inlet · A lower mount drains more water.' : 'Tip right until water reaches the spout.' :
        drip ? 'Dribbling · Tilt further. A wider bore or gentler bend helps the stream break free.' :
        'Clean stream · Tilt back slowly to find the cutoff.'
    }
    return ml ? drip ? .15 : Math.min(.55,speed*.35) : 0
  }
  return {tick,open(clay,color,finish) {
    pot=new Pour(clay,finish)
    model=view.pourModel(clay,color,finish)
    reset()
    ui.pouring.showModal()
    tick(0,{across:0})
  }}
}
