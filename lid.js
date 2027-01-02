// All dimensions are wet millimetres. The collar must clear the narrowest
// part of the neck it reaches, including any offset below the rim.
export function mouth(c,depth=0) {
  const unit=c.scale*100, axis=c.ringOffset(64,true)
  let radius=c.section[90][0]
  for(let i=63;i>=0;i--) {
    const [r,y]=c.section[154-i]
    if ((c.height-y)*unit>depth) break
    radius=Math.min(radius,r-Math.abs(c.ringOffset(i,true)-axis))
  }
  return Math.max(1,2*unit*radius)
}

export const validLid=l=>l && (l.collar===undefined || ['Straight','Taper','Bead'].includes(l.collar)) && [['width',1,400],['depth',2,20],['rise',2,40],['knob',3,30]].every(
  ([k,a,b])=>Number.isFinite(l[k]) && l[k]>=a && l[k]<=b)

// Use the same seating diameter for the wet sizing guide and fired fit.
function seating(c,l) {
  const rim=mouth(c), neck=mouth(c,l.depth)
  const bead=l.collar==='Bead' ? 1.6 : 0
  const relief=l.collar==='Taper' ? Math.min(2,rim-neck) : 0
  return {rim,available:neck+relief-bead}
}

export function lidGuide(c,l) {
  const {rim,available}=seating(c,l)
  // Reserve 2–3 mm of wet clearance and enough overlap to support the lid.
  // Even three glaze coats then leave space after the 10% shrink.
  const min=Math.ceil(Math.max(4,rim*.35,available-3,rim-20+2/.45)*10)/10
  const max=Math.floor((available-2)*10)/10
  const width=Math.round(l.width*10)/10
  if(max<min) return {rim,advice:'Neck too narrow here. Reduce collar depth or try a taper.'}
  const target=Math.round((min+max)*5)/10
  const delta=target-width
  const sized=width>=min && width<=max
  const advice=!sized ? (delta>0?'R2 · Widen':'L2 · Narrow')+' by '+Math.abs(delta).toFixed(1)+' mm' :
    l.depth<6 ? 'Width on target. Push the right stick up for at least 6 mm of depth.' :
    'Good fit · Collar width and depth are on target.'
  return {rim,target,delta,advice,ready:sized && l.depth>=6}
}

export function lidFit(c,recipe) {
  const l=c.lid
  const coats=recipe?.coats ?? 0
  const {rim,available}=seating(c,l)
  const bead=l.collar==='Bead' ? 1.6 : 0
  const gap=(available-l.width)*.9-.4*coats
  const overlap=(l.width+20-rim)*.45
  const label=gap<0 ? 'Too tight' : overlap<=0 ? 'Too small' :
    gap>3 || l.depth<6 || overlap<2 ? 'Loose' : 'Seated'
  const limit=label==='Too tight' ? 17 : label==='Too small' ? 0 :
    Math.min(89,Math.atan2(l.depth*.9+bead,1+gap*.9)*180/Math.PI *
      Math.min(1,overlap/3) * (1-.0025*(l.rise+l.knob)))
  return {gap,limit,label,text:label+' · '+Math.abs(gap).toFixed(1)+' mm '+(gap<0?'interference':'clearance')}
}

// Cross section from the underside, around the locating ring, to the knob.
export function lidProfile(l) {
  const r=l.width/2, h=l.rise, k=Math.min(r*.44,11)
  const edge=Math.max(.45,r+(l.collar==='Bead' ? .8 : l.collar==='Taper' ? -1 : 0))
  return [[0,h],[r*.45,h*.8],[r*.8,h*.3],[Math.max(.1,r-4),0],
    [Math.max(.1,r-4),-l.depth+1],[edge-.3,-l.depth],[edge,-l.depth+1],[r,-l.depth*.55],[r,0],
    [r+8,0],[r+10,2],[r+9,5],[r+3,6],[r*.8,6+h*.38],[r*.5,6+h*.8],
    [k*.7,h+6],[k*.6,h+6+l.knob*.55],[k,h+6+l.knob*.8],[k*.94,h+6+l.knob],[0,h+7+l.knob]]
}

export function lidWheel(ui,view,save) {
  let clay,body,l,model,offset,spin,held=false
  const fields=['width','depth','rise','knob']
  const sliders=fields.map(f=>ui['lid_'+f])
  function reset() {
    const d=mouth(clay)
    l={width:Math.max(6,d*.68),depth:5,rise:15,knob:6}
    l.collar='Straight'
    ui.collar.textContent='↕ Straight collar'
    sliders[0].min=Math.max(4,d*.35)
    sliders[0].max=Math.min(400,d+24)
    offset=1
    spin=0
    held=false
    ui.lidError.textContent=''
  }
  function center() { held=true }
  ui.centerLid.onpointerdown=e=>{center();ui.centerLid.setPointerCapture(e.pointerId)}
  ui.centerLid.onlostpointercapture=()=>held=false
  ui.centerLid.onclick=e=>{if(!e.detail) offset=0}
  ui.collar.onclick=()=>{
    l.collar={Straight:'Taper',Taper:'Bead',Bead:'Straight'}[l.collar]
    ui.collar.textContent='↕ '+l.collar+' collar'
  }
  ui.restartLid.onclick=reset
  ui.lidWheel.onclose=()=>{model.dispose();held=false}
  sliders.forEach((el,i)=>el.oninput=()=>l[fields[i]]=+el.value)
  let saving=false
  ui.saveLid.onclick=async()=>{
    if(saving) return
    saving=true
    try {
      await save(clay,body,{...l})
      ui.lidWheel.close()
    } catch { ui.lidError.textContent='Could not save. Check browser storage.' }
    saving=false
  }
  return {
    open(piece,color,material) {
      clay=piece
      body=material
      reset()
      model=view.lidModel(color,ui.lidPreview,mouth(clay))
      ui.lidWheel.showModal()
      this.tick(0,{left:0,right:0,lift:0,across:0},0)
    },
    tick(dt,{left,right,lift,across},depth) {
      spin+=dt*3.8
      const grip=held ? 1 : Math.min(left,right)
      if (offset) offset=Math.max(0,offset-dt*grip*.84)
      else {
        const speed=Math.abs(right-left)
        const distance=Math.abs(lidGuide(clay,l).delta ?? Infinity)
        const fine=Math.min(1,.15+distance/9)
        l.width+=(right-left)*(5+32*speed)*dt*fine
        l.rise+=lift*14*dt
        l.knob+=across*14*dt
        l.depth+=depth*9*dt
      }
      sliders.forEach((el,i)=>{
        const f=fields[i]
        l[f]=Math.max(+el.min,Math.min(+el.max,l[f]))
        el.value=l[f]
        el.disabled=!!offset
        el.nextElementSibling.textContent=l[f].toFixed(1)
      })
      const guide=lidGuide(clay,l)
      ui.lidMouth.textContent=guide.rim.toFixed(1)+' mm'
      ui.lidRadius.textContent='Radius '+(guide.rim/2).toFixed(1)+' mm'
      ui.lidTarget.textContent=guide.target ? guide.target.toFixed(1)+' mm' : '—'
      ui.lidCurrent.textContent=l.width.toFixed(1)+' mm'
      ui.lidRead.classList.toggle('seated',!offset && !!guide.ready)
      ui.centerLid.hidden=!offset
      ui.saveLid.disabled=!!offset
      ui.lidRead.textContent=offset ? 'Match L2 + R2 or hold Center · '+Math.round(100-100*offset)+'%' :
        guide.advice
      model.draw(l,offset,spin)
      return .6*Math.max(grip,left,right,Math.abs(depth),Math.abs(lift),Math.abs(across))
    }
  }
}
