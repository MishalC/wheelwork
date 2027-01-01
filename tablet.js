const clamp = v=>Math.max(0,Math.min(1,v))
const label = (el,text)=>{ if (el.textContent!==text) el.textContent=text }

// Fingers have no reliable pressure reading on iPad. Slide inwards to
// squeeze, outwards to let go. Vertical travel controls independent lifts.
export function thumb(inside,dx,dy) {
  const lift=Math.max(0,Math.abs(dy)-6)/54
  return { force:clamp(.56+(inside?dx:-dx)/85), lift:lift ? -Math.sign(dy)*clamp(lift) : 0 }
}

export function tablet(ui,game) {
  const query=new URLSearchParams(location.search).get('touch')
  const automatic=matchMedia('(pointer:coarse)').matches || /iPad/.test(navigator.userAgent) ||
    (navigator.maxTouchPoints>1 && navigator.platform==='MacIntel')
  let enabled=automatic
  try {
    const saved=localStorage.getItem('wheelwork.touch')
    if (saved!=null) enabled=saved==='yes'
  } catch {}
  if (query!=null) enabled=query==='1'
  let openingGrip=false
  const fingers=new Map()
  const pads=[ui.insidePad,ui.outsidePad]
  function clear() {
    openingGrip=false
    fingers.clear()
    for (const pad of pads) pad.classList.remove('down')
  }
  function layout() {
    document.body.classList.toggle('tablet',enabled)
    ui.touchMode.checked=enabled
    clear()
  }
  layout()
  ui.touchMode.onchange=()=>{
    enabled=ui.touchMode.checked
    try { localStorage.setItem('wheelwork.touch',enabled?'yes':'no') } catch {}
    game.stop()
    layout()
  }
  for (const event of ['blur','resize','pagehide']) addEventListener(event,clear)
  document.addEventListener('visibilitychange',clear)
  for (const pad of pads) {
    pad.onpointerdown=e=>{
      if (fingers.has(pad)) return
      pad.setPointerCapture(e.pointerId)
      fingers.set(pad,{id:e.pointerId,x:e.clientX,y:e.clientY,...thumb(true,0,0)})
      pad.classList.add('down')
      pad.onpointermove(e)
    }
    pad.onpointermove=e=>{
      const f=fingers.get(pad)
      if (f?.id!==e.pointerId) return
      const dx=e.clientX-f.x, dy=e.clientY-f.y
      Object.assign(f,thumb(pad===pads[0],dx,dy))
      pad.style.setProperty('--dx',Math.max(-48,Math.min(48,dx))+'px')
      pad.style.setProperty('--dy',Math.max(-36,Math.min(36,dy))+'px')
    }
    pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
      if (fingers.get(pad)?.id===e.pointerId) {
        fingers.delete(pad)
        if (!fingers.size) openingGrip=false
        pad.classList.remove('down')
      }
    }
  }
  ui.altTool.onclick=()=>ui.altTool.setAttribute('aria-pressed',ui.altTool.getAttribute('aria-pressed')!=='true')
  const alt=()=>ui.altTool.getAttribute('aria-pressed')==='true'
  const power=()=>ui.strength.valueAsNumber/100
  const idle={left:0,right:0,lift:0}
  function input() {
    const a=fingers.get(pads[0]), b=fingers.get(pads[1])
    if (!a && !b) { openingGrip=false; return null }
    if (game.clay.open<1) {
      openingGrip=true
      if (a && b) return {left:clamp(a.force*1.7),right:clamp(b.force*1.7),lift:0}
      if (game.clay.eccentricity && a) return idle
      if (b) return {left:0,right:b.force,lift:0}
      return idle
    }
    if (openingGrip) return idle
    const inside=a?.lift ?? 0, outside=b?.lift ?? 0
    return {left:a?.force ?? 0,right:b?.force ?? 0,lift:(inside+outside)/2,pair:{inside,outside}}
  }

  function hint() {
    const c=game.clay
    if (c.mountOffset) return 'Hold the pot or both pads evenly until centered. Lift to begin shaping.'
    if (c.failure) return 'Drag to inspect. Tap Recover to trim or reclaim, or Undo to restore.'
    if (game.tool==='Pinch') return c.open<1 ? 'Use both thumb pads together to open the clay.' : 'Drag to press the wall. Use the pressure slider for gentle pinches.'
    if(game.tool==='Brush' && !game.wheel.rpm) return 'Slide to zoom. Hold a curved arrow to turn. Tap the magnification to reset.'
    if (game.tool==='Stamp') return 'Tap once per stamp. Choose Diamond or leave it off for a circle.'
    if (game.tool==='Sgraffito') return 'Turn Slip on to coat the pot. Turn it off to scratch through.'
    if (game.tool==='Chatter') return 'Spin the pot and hold to cut. Adjust RPM to vary the spacing.'
    if (game.buckle || game.stress>.5) return 'Ease off and tap Undo if the wall starts to fold.'
    if (game.risk>1) return 'Slow the wheel. Use the rib to remove excess water.'
    if (!game.wheel.target && c.open<1 && game.tool!=='Pinch') return 'Tap Start to spin the wheel and work the clay.'
    if (!c.open && c.eccentricity) return 'Hold the lump or both pads to steady it. Match the pressure on each side.'
    if (c.open<1) return 'Lift your fingers, then hold the center of the lump to open a well.'
    if (game.tool==='Hands' && !game.wheel.rpm) return 'Use a thumb pad to dent the stopped wall. Start the wheel to pull.'
    if (game.tool!=='Hands') {
      const action=game.tool==='Brush' ? 'paint' : game.tool==='Carve' ? 'carve' : 'shape'
      return 'Trace the clay to '+action+'. '+(game.wheel.target ? 'Stop the wheel for freehand work.' : 'Tap Start for a continuous band.')
    }
    if (game.moisture<.25) return 'Dry hands leave pale drag marks. Tap Rewet.'
    if (game.hands && Math.abs(game.hands.inside-game.hands.outside)>.12) return 'Slide one thumb up or down to align the rings. Lift both together.'
    return 'Drag up on the wall to pull. Slide sideways to shape, or use both thumb pads.'
  }

  function update(contacts,wire,paused) {
    if (!enabled) return
    const hands=game.tool==='Hands' || game.clay.open<1
    const hidePads=!hands || !!wire || !!game.clay.failure
    if (ui.thumbPads.hidden!==hidePads) ui.thumbPads.hidden=hidePads
    if ((paused || hidePads) && fingers.size) clear()
    if (ui.touchTools.hidden!==hands) ui.touchTools.hidden=hands
    if (wire) return
    label(ui.altTool,({Brush:'Erase',Rib:'Smooth',Carve:'Wide cut',Sgraffito:'Slip',Chatter:'Bounce',Stamp:'Diamond',Pinch:'Press'})[game.tool] ?? '')
    label(ui.insideAction, game.clay.open<1 ? 'Steady' : 'Widen')
    label(ui.outsideAction,game.clay.open<1 ? 'Open' : 'Narrow')
    label(ui.leftLabel,'L')
    label(ui.rightLabel,'R')
    for (const [i,hand] of [contacts?.left,contacts?.right].entries()) {
      pads[i].classList.toggle('thin',!!hand?.thin)
    }
    if (contacts && (contacts.left.thin || contacts.right.thin)) {
      const side=contacts.left.thin && contacts.right.thin ? 'both thumbs' : contacts.left.thin ? 'your left thumb' : 'your right thumb'
      label(ui.hint,'Thin wall. Lift '+side+' and move to thicker clay.')
    } else label(ui.hint,hint())
  }
  return {get enabled(){return enabled}, get active(){return fingers.size>0},input,update,clear,power,alt}
}
