import { shelves } from './shelves.js'
import { lidWheel,lidFit } from './lid.js'
import { pourStation } from './pouring.js'
import { workbench } from './workbench.js'
import { Join, edge, fit, drawJoin } from './join.js'
import { splitBody, slab } from './split.js'
import { Trim } from './trim.js'
import { Clay } from './clay.js'
import { analog } from './controller.js'
import { Kiln, kilnGuide, addCoat, glazeNotes } from './kiln.js'
import { pack, restore } from './updates.js'
import { exportPot, glazes } from './studio.js'
import { deliver, exporter, named } from './export.js'
import { readBackup, writeBackup } from './backup.js'

export class Wire {
  phase = 0
  locked = false
  split=false
  level=.5
  get height() {
    if (this.split) {
      const c=this.original
      const low=c.section[6][1], high=c.section[70][1]
      return low+(high-low)*(.10+.80*this.level)
    }
    return .066 + .056*Math.cos(this.phase) }

  lock(rpm) {
    if (!rpm) this.locked = true
  }

  slice(clay) {
    const cut = new Clay(clay)
    cut.underside=cut.underside.map(row=>row?.map(y=>Math.max(y,this.height)) ?? null)
    cut.foot=cut.foot.map((y,i)=>cut.underside[i] ?
      cut.underside[i].reduce((sum,v)=>sum+v,0)/cut.underside[i].length : Math.max(y,this.height))
    return cut
  }

  progress = 0
  lift = 0
  tension = 0
  advance(dt, rpm, input, pull) {
    if (rpm > 0) return
    if (!this.locked) {
      if (this.split) return
      this.phase = (this.phase + dt*2.6) % (2*Math.PI)
      return
    }
    if (this.progress === 1) {
      this.tension = 0
      this.lift = Math.min(1, this.lift + dt * 2.5)
      return
    }
    this.tension = pull ? 1 : Math.min(input.left, input.right) * Math.max(0, -input.lift)
    this.progress = Math.min(1, this.progress + dt * this.tension * .65)
  }
}

const unsaved = error => (error?.name==='QuotaExceededError' ? 'This device is out of room.' : 'This browser would not save it.')+
  ' Your pot is safe here. Export it to keep a copy.'
function dimensions(c, finish) {
  if (finish) return (c.actualHeight*c.scale*9).toFixed(1) + ' cm tall · ' + finish.glaze + ' · ' + finish.coats + (finish.coats === 1 ? ' coat' : ' coats')
  if (c.parts?.length) return (c.actualHeight*c.scale*10).toFixed(1)+' cm body · '+c.parts.map(p=>p.kind+' '+Math.round(p.strength*100)+'% bond').join(' · ')
  return (c.actualHeight * c.scale * 10).toFixed(1) + ' cm tall · ' + c.grams + ' g'
}

function thumbnail(canvas) {
  const result = document.createElement('canvas')
  result.width = result.height = 256
  const size = Math.min(canvas.width, canvas.height)
  const context = result.getContext('2d')
  context.fillStyle = '#f3e9d2'
  context.fillRect(0,0,256,256)
  context.drawImage(canvas,(canvas.width-size)/2,(canvas.height-size)/2,size,size,0,0,256,256)
  return result.toDataURL('image/jpeg',.82)
}

export function finishing(ui, game, view, touch, sound, colors, getBody, openCopy, newLump, store) {
  let wire = null, pulling = false, previousSpeed = 0
  const setMode = active => {
    document.body.classList.toggle('cutting', active)
    ui.cutPanel.hidden = !active
    document.querySelector('main').inert = active
    pulling = false
    game.stop()
  }
  function cancel() {
    if (!wire) return
    if (wire.original) game.clay = wire.original
    wire = null
    setMode(false)
    game.wheel.set(previousSpeed)
  }
  function begin() {
    if (wire || game.clay.mountOffset || game.clay.failure || game.clay.open !== 1) return
    previousSpeed = game.wheel.target
    game.wheel.set(0)
    wire = new Wire()
    wire.original = game.clay
    ui.potHeight.textContent='Pot height · '+(game.clay.actualHeight*game.clay.scale*10).toFixed(1)+' cm'
    updateMode()
    ui.lockHeight.hidden = false
    ui.pullWire.hidden = ui.cutProgress.hidden = true
    setMode(true)
    // A remounted half is already detached. Go straight to save or flip.
    if (game.clay.fixedSection) {
      wire.locked=true
      wire.progress=wire.lift=1
      ui.cutPanel.hidden=true
    }
  }
  function updateMode() {
    ui.cutTitle.textContent=wire.split ? 'Split the body' : 'Cut the foot'
    ui.cutMode.firstChild.textContent=wire.split ? 'Cut foot instead ' : 'Split body '
    ui.cutMode.hidden=wire.locked
    ui.splitControls.hidden=!wire.split
    ui.splitLevel.disabled=wire.locked
    ui.splitLevel.value=Math.round(wire.level*100)
    ui.footGauge.hidden=wire.split
  }
  ui.cutMode.onclick=()=>{
    if (!wire || wire.locked) return
    wire.split=!wire.split
    updateMode()
  }
  ui.splitLevel.oninput=()=>{ if (!wire.locked) wire.level=ui.splitLevel.valueAsNumber/100 }
  ui.lockHeight.onclick = () => wire.lock(game.wheel.rpm)
  ui.finish.onclick = () => game.clay.failure ? ui.moreTools.click() : begin()
  ui.cancelCut.onclick = cancel
  ui.pullWire.onpointerdown = e => {
    ui.pullWire.setPointerCapture(e.pointerId)
    pulling = true
  }
  ui.pullWire.onpointerup = ui.pullWire.onlostpointercapture = () => { pulling = false }
  addEventListener('blur', () => { pulling = false })
  let saving = false
  ui.back.onclick = () => ui.saveDialog.close()
  ui.saveDialog.oncancel = e => { if (saving) e.preventDefault() }
  ui.saveDialog.onclose = () => { if (!wire?.trim) cancel() }
  let holding = false
  function trimMode(active) {
    holding = false
    ui.trimPanel.hidden = ui.trimStats.hidden = !active
    document.body.classList.toggle('trimming',active)
  }
  ui.flipPot.onclick = () => {
    if (wire.split || saving) return
    wire.trimmed = true
    game.clay = new Clay(game.clay)
    wire.trim = new Trim(game.clay)
    ui.loopPosition.max=Math.floor(wire.trim.limit*1000)
    wire.trim.original = wire.trim.snapshot()
    ui.saveDialog.close()
    ui.cutPanel.hidden = true
    trimMode(true)
    game.wheel.set(45)
  }
  ui.holdLoop.onpointerdown = e => {
    ui.holdLoop.setPointerCapture(e.pointerId)
    holding = true
  }
  ui.holdLoop.onlostpointercapture = () => { holding = false }
  addEventListener('blur',()=>{ holding = false })
  ui.loopAngle.oninput = () => { wire.trim.angle=ui.loopAngle.valueAsNumber*Math.PI/180 }
  ui.loopPosition.oninput = () => { wire.trim.radius = ui.loopPosition.valueAsNumber/1000 }
  ui.spinTrim.onclick = () => game.wheel.toggle()
  ui.undoTrim.onclick = () => wire.trim.undo()
  ui.endTrim.onclick = ui.discardTrim.onclick = e => {
    const trim = wire.trim
    if (e.currentTarget === ui.discardTrim) Object.assign(game.clay,trim.original)
    trim.returning = true
    game.wheel.set(0)
  }
  function trimming(dt,input,keys,pad) {
    const t = wire.trim
    const move = Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')) || analog(pad?.axes[0] ?? 0,.15)
    const tablet=touch.enabled
    if (input.loop && t.ready && !t.through) {
      t.radius=Math.min(t.limit,input.loop.radius)
      t.angle=input.loop.angle
    }
    const wide=tablet ? ui.loopWidth.valueAsNumber/100 : 0
    const power=tablet ? ui.loopForce.valueAsNumber/100 : 1
    t.advance(dt,game.wheel.rpm,holding ? (t.ready ? wide : 1) : input.left,
      holding ? (t.ready ? power : 1) : input.right,move,input.lift,game.wheel.angle)
    ui.trimTouch.hidden=!tablet || !t.ready
    ui.loopAngle.value=Math.round(Math.atan2(Math.sin(t.angle),Math.cos(t.angle))*180/Math.PI)
    wire.tension = t.pressure
    if (t.returning && !t.flip) {
      wire.shown = false
      wire.trim = null
      trimMode(false)
      keys.clear()
      return
    }
    const grams = game.clay.grams
    const label = (el,value) => { if (el.textContent!==value) el.textContent=value }
    label(ui.weight,grams+' g')
    label(ui.shavings,(t.startGrams-grams)+' g')
    label(ui.trimMeasure,t.offset ? 'Off center' : 'Loop radius')
    label(ui.distance,((t.offset || t.radius)*100*game.clay.scale).toFixed(1)+' mm')
    label(ui.floorGauge,t.through ? 'Cut through' : t.floorMM.toFixed(1)+' mm')
    ui.floorGauge.classList.toggle('danger',t.through || t.floorMM<3)
    label(ui.trimStage,t.returning ? 'Turning upright' : t.flip<1 ? 'Flip the pot' : t.offset ? 'Center again' : t.through ? 'Cut through' : 'Trim the foot')
    label(ui.trimHint,t.returning ? 'Lifting the pot off the wheel…' :
      tablet && !t.ready ? 'Hold the inverted pot until the wobble stops.' :
      !t.ready ? 'Hold '+(pad ? 'L2 + R2' : 'A + D')+' evenly until the wobble stops.' :
      t.through ? 'Undo the last pass to restore the floor.' :
      tablet && !t.released ? 'Lift your finger before carving.' :
      !t.released ? 'Release both triggers or keys before cutting.' :
      t.floorMM<3 ? 'Thin floor! Ease off and move the loop.' :
      tablet ? 'Drag over the base to trim. Leave a raised ring.' :
      (pad ? 'Stick ↔ radius, ↕ angle. R2 cuts, L2 widens.' : '← → radius, W/S angle. D cuts, A widens.')+' Leave a raised ring.')
    ui.loopPosition.hidden = !t.ready
    ui.loopPosition.disabled = t.through
    ui.loopPosition.value = Math.round(t.radius*1000)
    label(ui.holdLoop,t.ready ? 'Hold to carve' : 'Hold to center')
    ui.holdLoop.disabled = t.returning || t.through
    ui.spinTrim.hidden=!t.ready
    label(ui.spinTrim,(game.wheel.target ? 'Stop wheel' : 'Spin wheel')+(tablet ? '' : ' · R3'))
    ui.undoTrim.disabled = !t.passes.length || t.returning
    ui.endTrim.disabled = !t.ready || t.through
    ui.discardTrim.disabled = t.returning
  }


  function showSave() {
    ui.saveTitle.textContent=wire.split ? 'Save both pieces' : 'Save your piece'
    ui.saveAction.textContent=wire.split ? 'Save both' : 'Save to shelf'
    ui.upperPreview.hidden=!wire.split
    ui.flipPot.hidden=ui.exportPiece.hidden=wire.split
    ui.flipPot.disabled=wire.split
    if (wire.split) {
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=256
      wire.pair.forEach((piece,i)=>{
        view.previewGlaze(piece,colors[getBody()],null,32,canvas)
        ;[ui.preview,ui.upperPreview][i].src=thumbnail(canvas)
      })
    } else ui.preview.src = thumbnail(view.canvas)
    if (!wire.trimmed) ui.pieceName.value = (game.clay.form === 'Lump' ? 'Pot' : game.clay.form) + ' · ' + getBody()
    if (game.clay.fixedSection && !wire.trimmed) ui.pieceName.value=(game.clay.pieceName || (game.clay.coils?'Coil pot':'Split piece')).slice(0,39)+' · Reworked'
    ui.dimensions.textContent = wire.split ?
      'Lower · '+dimensions(wire.pair[0])+' / Upper · '+dimensions(wire.pair[1])+' including a new clay base. Glaze or export each separately.' : dimensions(game.clay)
    const offcuts=wire.split ? 0 : Math.max(0,wire.original.grams-game.clay.grams)
    if(offcuts) ui.dimensions.textContent+=' · '+offcuts+' g offcuts for reclaim'
    ui.saveError.textContent = ''
    ui.saveDialog.showModal()
    if (touch.enabled) (wire.split ? ui.saveAction.parentElement : ui.flipPot).focus()
    else ui.pieceName.select()
  }

  for (const [name,color] of Object.entries(glazes)) {
    ui.glaze.add(new Option(name,name))
    const tile=document.createElement('button')
    tile.textContent=name
    tile.style.setProperty('--glaze',color ?? '#d9e2df')
    tile.onclick=()=>{
      ui.glaze.value=name
      ui.glaze.onchange()
    }
    ui.glazeTiles.append(tile)
  }
  let controlKiln, heldControl = 0
  for (const [button,value] of [[ui.decrease,-1],[ui.increase,1]]) {
    let startY, pointer
    button.onpointerdown = e => {
      startY=e.clientY
      pointer=e.pointerId
      button.setPointerCapture(e.pointerId)
      heldControl = value*.55
    }
    button.onpointermove=e=>{
      if (touch.enabled && heldControl && e.pointerId===pointer)
        heldControl=value*Math.max(.05,Math.min(1,.55+(startY-e.clientY)/155))
    }
    button.onpointerup=button.onpointercancel=button.onlostpointercapture = e => {
      if (e.pointerId===pointer && Math.sign(heldControl)===value) heldControl = 0
      pointer=null
    }
  }
  addEventListener('blur',()=>{ heldControl = 0 })
  function kiln(item, clay) {
    ui.kilnTitle.textContent = item.name
    ui.kilnError.textContent = ''
    ui.recipes.hidden = ui.fire.hidden = !!item.finish
    ui.elevation.value = item.finish?.crack != null ? 12 : clay.form === 'Bowl' || clay.form === 'Plate' ? 58 : 25
    ui.heat.hidden = true
    ui.kilnStage.textContent = item.finish ? 'Kiln result' : 'Glaze studio'
    let recipe = item.finish
    let testing = false
    ui.kiln.classList.toggle('choosing',!item.finish)
    ui.manual.hidden = true
    ui.viewAngle.hidden = false
    function preview() {
      const trial=testing ? addCoat(recipe,ui.glaze.value,Number(ui.depth.value)) : recipe
      view.previewGlaze(clay,colors[item.body],trial,+ui.elevation.value,ui.sample)
    }
    function result() {
      const peak = recipe.peak
      ui.kilnStage.textContent = recipe.crack != null ? 'Cracked · '+peak.phase : 'Survived firing'
      ui.firing.textContent = dimensions(clay,recipe) + ' · ' + recipe.program + '. ' +
        (recipe.crack == null ? 'The piece survived heating and cooling.' :
          peak.cause+' at '+peak.at.toFixed(1)+' cm above the original foot. Wall thickness was '+peak.mm.toFixed(1)+' mm. '+
          (peak.cause==='Deep carving' ? 'Try a shallower cut.' : 'Try a slower firing or a more even wall.'))
      if (clay.lid) ui.firing.textContent+=' Lid · '+lidFit(clay,recipe).text+'.'
    }
    function prepare() {
      const coats = recipe?.coats ?? 0
      ui.glaze.disabled = coats>0
      ui.depth.disabled = coats>=3
      ui.tryCoat.disabled = coats>=3
      ui.tryCoat.textContent = testing ? 'Back to my pot' : coats>=3 ? 'All coats applied' : 'Preview coat '+(coats+1)
      ui.tryCoat.setAttribute('aria-pressed',String(testing))
      ui.coatStatus.textContent = testing ? 'Preview only · Coat '+(coats+1) : coats ? coats+' of 3 coats' : 'Bare clay'
      ui.glazeName.textContent = ui.glaze.value
      ui.glazeHint.textContent = glazeNotes[ui.glaze.value]
      for (const tile of ui.glazeTiles.children) {
        tile.disabled=coats>0
        tile.setAttribute('aria-pressed', String(tile.textContent===ui.glaze.value))
      }
      ui.rinse.disabled = ui.fire.disabled = !coats
      ui.dip.disabled = coats>=3
      ui.dip.textContent = coats ? 'Dip again · '+coats+'/3' : 'Dip pot'
      const depth=Math.round(Number(ui.depth.value)*100)
      const range=coats>=3 ? 'Rinse to remove all coats.' :
        'Dip up to '+depth+'% from the rim.'+(coats ? ' Rinse to change glaze.' : '')
      const program={
        Slow:'Slow gives thick or damp clay more time to dry.',
        Standard:'Standard suits an even, dry wall.',
        Fast:'Fast heats quickly and increases crack risk.'
      }[ui.program.value]
      ui.recipeHelp.textContent = range+' '+program
      ui.firing.textContent = coats ?
        'Each dip adds a coat. Thicker glaze increases stress as the pot cools.' :
        'Glaze melts into a glassy surface in the kiln. Preview a coat or dip to apply it.'
      preview()
    }
    ui.elevation.onchange = preview
    ui.glaze.onchange = ui.depth.onchange = () => { testing=true; prepare() }
    ui.program.onchange = prepare
    ui.tryCoat.onclick = () => { testing=!testing; prepare() }
    ui.rinse.onclick = () => { testing=false; recipe = null; prepare() }
    function manual(active) {
      ui.kiln.classList.toggle('choosing',!active)
      if (testing) {
        testing=false
        preview()
      }
      ui.decrease.classList.remove('suggested')
      ui.increase.classList.remove('suggested')
      ui.manual.hidden = !active
      ui.viewAngle.hidden = active
      ui.recipes.hidden = ui.fire.hidden = active
      ui.heat.hidden = !active
      ui.heat.value = 0
      heldControl = 0
      controlKiln = null
    }
    ui.dip.onclick = () => {
      manual(true)
      const limit = Number(ui.depth.value)
      const glaze = ui.glaze.value
      let depth = 0, deepest = 0
      ui.kilnStage.textContent = 'Dip rim first'
      ui.decrease.textContent = touch.enabled ? '↑ Lift' : 'Lift · W'
      ui.increase.textContent = touch.enabled ? '↓ Lower' : 'Lower · S'
      const fraction=view.previewGlaze(clay,colors[item.body],recipe,0,ui.sample,true)
      view.previewGlaze(clay,colors[item.body],addCoat(recipe,glaze,1),0,ui.wetCoat,true)
      ui.bath.style.setProperty('--liquid',glazes[glaze] ?? '#c5d9da')
      ui.bath.classList.add('dipping')
      ui.heat.max=limit
      // Move the pot one physical pot-height per matching finger travel.
      let grip, withdrawn=false
      ui.bath.onpointerdown=e=>{
        if (!touch.enabled || !ui.bath.classList.contains('dipping') || grip) return
        ui.bath.setPointerCapture(e.pointerId)
        grip={id:e.pointerId,y:e.clientY,depth,span:Math.max(80,ui.bath.clientHeight*fraction)}
      }
      ui.bath.onpointermove=e=>{
        if (grip?.id!==e.pointerId) return
        depth=Math.max(0,Math.min(limit,grip.depth+(e.clientY-grip.y)/grip.span))
        deepest=Math.max(depth,deepest)
        withdrawn=depth===0 && deepest>.005
        immersion()
      }
      ui.bath.onpointerup=ui.bath.onlostpointercapture=ui.bath.onpointercancel=e=>{
        if (grip?.id===e.pointerId) grip=null
      }
      function immersion() {
        const lift=depth>=limit || (deepest>0 && depth<deepest)
        const pad=!ui.kilnPad.hidden
        ui.bath.style.setProperty('--offset',((depth-.5)*fraction*100)+'%')
        ui.wetCoat.style.clipPath='inset(0 0 '+(50+(.5-deepest)*fraction*100)+'% 0)'
        ui.decrease.classList.toggle('suggested',lift)
        ui.increase.classList.toggle('suggested',!lift)
        ui.guidance.textContent=touch.enabled ?
          (lift ? 'Drag up until the rim clears the bath.' : 'Drag the pot down to dip, then back up to lift.') :
          lift ? (pad ? '↑ Lift the left stick' : 'Hold Lift')+' until the rim clears the glaze.' :
          (pad ? '↓ Push the left stick down' : 'Hold Lower')+' to dip. Lift early for a narrower band.'
        ui.heat.value=depth
        ui.firing.textContent=glaze+' · '+Math.round(depth*100)+'% submerged · Coat reaches '+Math.round(deepest*100)+'%'
      }
      immersion()
      controlKiln = (dt,input)=>{
        const motion = grip ? 0 : Math.sign(heldControl) || -input.lift
        depth = Math.max(0,Math.min(limit,depth+motion*dt*.68))
        deepest = Math.max(deepest,depth)
        immersion()
        if (!depth && (motion<0 || withdrawn)) {
          recipe=addCoat(recipe,glaze,deepest)
          ui.heat.max=1
          ui.bath.classList.remove('dipping')
          ui.kilnStage.textContent = 'Glaze studio'
          manual(false)
          prepare()
        }
        return depth*.48
      }
    }
    ui.fire.onclick = () => {
      if (item.finish || !recipe) return
      manual(true)
      recipe.program = ui.program.value
      const firing = new Kiln(clay,recipe)
      ui.kiln.classList.add('running')
      ui.heat.hidden = true
      const phases = ['Drying','Heating','Soaking','Cooling']
      const label = (el,value) => { if (el.textContent!==value) el.textContent=value }
      function display(heat,vent) {
        const {phase,temp,peak} = firing
        const pad = !touch.enabled && !ui.kilnPad.hidden
        const guide = kilnGuide(firing,heat,vent,pad)
        const step = phases.indexOf(phase)
        if (ui.kiln.dataset.phase!==phase) {
          ui.kiln.dataset.phase=phase
          ui.kilnStage.textContent = phase+' · '+recipe.program
          Array.from(ui.kilnSteps.children).forEach((el,i)=>{
            el.classList.toggle('done',i<step)
            if (i===step) el.setAttribute('aria-current','step')
            else el.removeAttribute('aria-current')
          })
        }
        label(ui.kilnTemp,Math.round(temp)+' °C')
        label(ui.kilnGoal,guide.goal)
        const risk=peak.stress>=1 ? 'Crack risk reached' : peak.stress>=.8 ? 'High stress' : 'Peak stress'
        label(ui.kilnRisk,risk+' · '+Math.round(peak.stress*100)+'%')
        ui.kilnRisk.classList.toggle('danger',peak.stress>=.8)
        ui.bath.style.setProperty('--glow',temp/1260)
        ui.sample.style.filter = 'sepia('+temp/1700+') saturate('+(1+temp/700)+')'
        label(ui.nextAction,guide.prompt)
        label(ui.actionNote,guide.note)
        label(ui.meterTitle,guide.meter)
        const pos=Math.max(0,Math.min(1,guide.position))
        label(ui.meterValue,guide.count!=null ? 'Hold · '+guide.count+' / 10' : Math.round(pos*100)+'%')
        ui.kilnTrack.style.setProperty('--position',pos*100+'%')
        label(ui.decrease,touch.enabled ? 'Vent' : pad ? 'L2 · Vent' : 'A · Vent')
        label(ui.increase,touch.enabled ? 'Heat' : pad ? 'R2 · Heat' : 'D · Heat')
        ui.decrease.classList.toggle('suggested',guide.action==='vent')
        ui.increase.classList.toggle('suggested',guide.action==='heat')
      }
      display(0,0)
      controlKiln = (dt,input)=>{
        const heat = heldControl>0 ? heldControl : input.right
        const vent = heldControl<0 ? -heldControl : input.left
        firing.advance(dt,heat,vent)
        if (firing.phase!=='Done') {
          display(heat,vent)
          return .45*Math.max(heat,vent)
        }
        ui.kiln.classList.remove('running')
        delete ui.kiln.dataset.phase
        const {peak}=firing
        const crack = peak.stress>=1 ? peak.band : null
        recipe = {...recipe,peak,crack}
        controlKiln = null
        ui.manual.hidden = true
        ui.viewAngle.hidden = false
        ui.heat.hidden = true
        ui.sample.style.filter = ''
        ui.bath.style.background = ''
        if (crack != null) ui.elevation.value = 12
        preview()
        result()
        const fired = {...item, name:item.name+' · '+recipe.glaze, finish:recipe, image:thumbnail(ui.sample)}
        store.add([fired]).then(()=>showShelf(),()=>{
          ui.kilnError.textContent = 'Could not save the fired piece. Check browser storage.'
        })
        return 0
      }
    }
    ui.kiln.onclose = () => {
      ui.kiln.classList.remove('running','choosing')
      delete ui.kiln.dataset.phase
      controlKiln = null
      ui.bath.classList.remove('dipping')
      ui.sample.style.filter = ''
      ui.bath.style.background = ''
    }
    if (item.finish) {
      result()
      preview()
    } else prepare()
    ui.kiln.showModal()
  }
  let first, joint, holdingJoin=false
  const stages=['Score the lower rim','Score the upper edge','Brush on slip','Seat the upper half','Smooth with the rib','Inspect your join']
  const tips=['Scratch grooves so the slip can grip. The temporary upper base is removed.',
    'Roughen the underside of the upper wall.', 'Coat both edges with liquid clay.',
    'Match the triggers as you lower the upper wall.', 'Compress the rotating seam with a light touch.',
    'Save a new piece or retry. Both originals stay on the shelf.']
  function clearPair() {
    first?.button.setAttribute('aria-pressed','false')
    first=null
    ui.pairHint.textContent=''
  }
  ui.gallery.addEventListener('close',clearPair)
  function selectHalf(clay,item,button) {
    if (first?.button===button) return clearPair()
    const side=edge(clay)
    if (!first || edge(first.clay)===side) {
      clearPair()
      first={clay,item,button}
      button.setAttribute('aria-pressed','true')
      ui.pairHint.textContent=item.name+' selected. Choose '+(side==='Lower'?'an upper':'a lower')+' half with R1 or Join.'
      return
    }
    const [lower,upper]=side==='Upper' ? [first,{clay,item}] : [{clay,item},first]
    const error=item.body!==first.item.body ? 'Choose the same clay body.' : fit(lower.clay,upper.clay)
    if (error) {
      ui.pairHint.textContent=error
      return
    }
    joint=new Join(lower.clay,upper.clay)
    jointBody=item.body
    ui.joinNames.textContent=lower.item.name+' + '+upper.item.name
    clearPair()
    ui.joinError.textContent=''
    ui.joining.showModal()
    joinControl(0,{left:0,right:0,lift:0})
  }
  let jointBody
  ui.joinHold.onpointerdown=e=>{
    ui.joinHold.setPointerCapture(e.pointerId)
    holdingJoin=true
  }
  ui.joinHold.onlostpointercapture=ui.joinHold.onpointercancel=ui.joinHold.onpointerup=()=>{holdingJoin=false}
  addEventListener('blur',()=>{holdingJoin=false})
  ui.joining.onclose=()=>{holdingJoin=false; joint=null}
  ui.joinReset.onclick=()=>{
    joint=new Join(joint.lower,joint.upper)
    joint.release=true
    ui.joinError.textContent=''
  }
  ui.joinSave.onclick=async()=>{
    if (!joint || joint.stage!==5 || saving) return
    saving=true
    try {
      const clay=joint.result ?? joint.finish()
      if (clay.failure) {
        ui.joinError.textContent='The carved wall broke through. Repair the edges before joining.'
        return
      }
      const preview=document.createElement('canvas')
      preview.width=preview.height=256
      view.previewGlaze(clay,colors[jointBody],null,28,preview)
      await store.add([{
        name:'Joined pot · '+jointBody,body:jointBody,clay:pack(clay),image:thumbnail(preview)
      }])
    } catch {
      ui.joinError.textContent='Unable to save. Check available browser storage.'
      return
    } finally { saving=false }
    ui.joining.close()
    showShelf('Joined pot saved. Both original halves are still here.')
  }
  function joinControl(dt,input) {
    const j=joint
    const seat=j.stage===3
    const force=holdingJoin ? j.step(dt,.6,.6,-1) : j.step(dt,input.left,input.right,input.lift)
    const done=j.stage===5
    const label=(el,text)=>{if (el.textContent!==text) el.textContent=text}
    label(ui.joinStep,'Joining studio · '+Math.min(j.stage+1,5)+' / 5')
    label(ui.joinTitle,stages[j.stage])
    label(ui.joinHelp,done ? tips[5] : j.release ? 'Release the controls to begin the next step.' :
      tips[j.stage]+' '+(seat ? 'L2 + R2 and left stick ↓' : 'Hold R2 around 60%. Heavy pressure weakens the seam.'))
    label(ui.joinHold,['Hold to score','Hold to score','Hold to coat','Hold to seat','Hold to smooth',''][j.stage])
    ui.joinSave.hidden=!done
    ui.joinHold.hidden=done
    ui.joinMeter.value=j.progress
    label(ui.joinReading,done ? 'Bond strength · '+Math.round(j.strength*100)+'%'+(j.strength<.75 ? ' · Crack risk' : '') :
      Math.floor(j.progress*100)+'% complete · '+Math.round(force*100)+'% pressure')
    if (done && !j.result) {
      j.result=j.finish()
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=512
      view.previewGlaze(j.result,colors[jointBody],null,23,canvas)
      const ctx=ui.joinView.getContext('2d')
      ctx.fillStyle='#f3e9d2'
      ctx.fillRect(0,0,960,600)
      ctx.drawImage(canvas,180,0,600,600)
    } else if (!done) drawJoin(ui.joinView,j,colors[jointBody],force)
    ui.joinReading.classList.toggle('over',done ? j.strength<.75 : !seat && force>.68)
    return force*(seat ? .75 : .5+.2*Math.cos(j.turn*2))
  }
  const pour=pourStation(ui,view)
  const lids=lidWheel(ui,view,async(source,body,lid)=>{
    const piece=restore(pack(source))
    piece.lid=lid
    const preview=document.createElement('canvas')
    preview.width=preview.height=320
    view.previewGlaze(piece,colors[body],null,20,preview)
    await store.add([{
      name:(piece.parts?.some(p=>p.kind==='Spout')?'Lidded teapot':'Lidded jar')+' · '+body,body,clay:pack(piece),image:thumbnail(preview)
    }])
    showShelf('Lid saved on a new copy. Glaze and fire it to check the fit.')
  })
  const bench=workbench(ui,view,colors,async(piece,body,name)=>{
    const preview=document.createElement('canvas')
    preview.width=preview.height=320
    view.previewGlaze(piece,colors[body],null,20,preview)
    await store.add([{
      name:name+' · '+body,body,clay:pack(piece),image:thumbnail(preview)
    }])
    showShelf('New copy saved. Choose Handle / spout to edit or add the other part.')
  })
  const rack=shelves(ui,view)
  const exports=exporter(ui,async({item,clay},kind)=>{
    if (kind==='json') return named(item.name,kind,writeBackup([item]))
    if (kind!=='png') return named(item.name,kind,await exportPot(clay,colors[item.body],item.name,item.finish,kind))
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=1200
    view.previewGlaze(clay,colors[item.body],item.finish,22,canvas)
    return named(item.name,kind,await new Promise((resolve,reject)=>canvas.toBlob(b=>b ? resolve(b) : reject(Error('No picture')))))
  },()=>touch.enabled)
  ui.exportPiece.onclick=()=>{
    const clay=restore(pack({...game.clay,scraps:0}))
    exports.open({clay,item:{name:ui.pieceName.value.trim() || 'Pot',body:getBody(),image:ui.preview.src,clay:pack(clay)}})
  }
  ui.backupPots.onclick=async()=>{
    try {
      const items=(await store.all()).flatMap(([,text])=>{ try { return [JSON.parse(text)] } catch { return [] } })
      if (!items.length) { ui.shelfStatus.textContent='Save a pot first, then back it up.';return }
      const day=new Date().toLocaleDateString('en-CA')
      ui.shelfStatus.textContent=await deliver(named('Bhumi pots '+day,'json',writeBackup(items)),touch.enabled)
    } catch { ui.shelfStatus.textContent='The backup did not work. Your pots are still here.' }
  }
  ui.loadPots.onclick=()=>ui.potFile.click()
  ui.potFile.onchange=async()=>{
    const [file]=ui.potFile.files
    if (!file) return
    try {
      const shelf=(await store.all()).flatMap(([,text])=>{ try { return [JSON.parse(text)] } catch { return [] } })
      const {pots,known,broken}=readBackup(await file.text(),colors,shelf)
      if (pots.length) await store.add(pots)
      const note=pots.length ? 'Loaded '+pots.length+(pots.length===1 ? ' pot.' : ' pots.') : known ? 'Those pots are already on your shelf.' : 'No pots found in that file.'
      showShelf(note+(pots.length && known ? ' '+known+' already here.' : '')+(broken && (pots.length || known) ? ' '+broken+' could not be read.' : ''))
    } catch(error) {
      ui.shelfStatus.textContent=error?.name==='SyntaxError' ? 'That is not a Bhūmi backup file.' : 'The pots could not be loaded. Nothing was changed.'
    }
    ui.potFile.value=''
  }
  let listing=0
  async function showShelf(message='') {
    const turn=++listing
    if (!ui.gallery.open) ui.gallery.showModal()
    let rows=[]
    try { rows=await store.all() }
    catch { message='Allow storage in this browser to use the shelf.' }
    // A newer request or a closed shelf makes this one out of date.
    if (turn!==listing || !ui.gallery.open) return
    const entries=[]
    clearPair()
    ui.pieces.replaceChildren()
    ui.shelfStatus.textContent = message
    for (const [id,text] of rows) {
      try {
        const item = JSON.parse(text)
        if (!Object.hasOwn(colors, item.body) || !item.image.startsWith('data:image/jpeg;base64,')) continue
        const clay = restore(item.clay)
        const row = document.createElement('article')
        const info = document.createElement('div')
        const title = document.createElement('h3')
        title.textContent = item.name
        const details = document.createElement('p')
        details.textContent = dimensions(clay,item.finish) + ' · ' + item.body + (item.finish ? item.finish.crack != null ? ' · Cracked' : ' · Fired' : '')
        if (clay.lid) details.textContent+=item.finish ? ' · Lid '+lidFit(clay,item.finish).text : ' · Handmade lid'
        const actions = document.createElement('div')
        actions.className = 'actions'
        function button(text, action) {
          const btn = document.createElement('button')
          btn.textContent = text
          btn.onclick = action
          actions.append(btn)
          return btn
        }
        button(item.finish ? 'Inspect' : 'Glaze & fire', () => kiln(item, clay))
        if (item.finish) button('Tap to ring',()=>sound.tap(clay,item.finish)).dataset.ring='yes'
        if (item.finish && item.finish.crack==null && clay.parts?.some(p=>p.kind==='Spout'))
          button('Pour test',()=>pour.open(clay,colors[item.body],item.finish)).dataset.pour='yes'
        if (!item.finish) {
          if (!clay.failure)
            button(clay.lid?'Rethrow lid':'Throw lid',()=>lids.open(clay,colors[item.body],item.body)).dataset.lid='yes'
          const edit=button('Handle / spout',()=>bench.open(clay,item.body))
          edit.dataset.bench='yes'
        }
        if (!item.finish && !clay.parts?.length) {
          const rework=button(clay.fixedSection ? 'Rework on wheel' : 'Open copy', () => {
            openCopy(restore(item.clay), item.body, item.name)
            ui.gallery.close()
          })
          rework.dataset.rework='yes'
        }
        if (!item.finish && !clay.parts?.length && edge(clay)) {
          const join=button('Join · '+edge(clay),()=>selectHalf(clay,item,join))
          join.dataset.join='yes'
        }
        button('Export', () => exports.open({item,clay}))
        button('Remove', async () => {
          if (!confirm('Remove “' + item.name + '” from ' + store.place() + '?')) return
          try { await store.remove(id);showShelf() }
          catch { ui.shelfStatus.textContent='That piece could not be removed.' }
        })
        info.append(title, details, actions)
        row.hidden=true
        row.append(info)
        entries.push({row,clay,color:colors[item.body],finish:item.finish,name:item.name,turn:0})
        ui.pieces.append(row)
      } catch { ui.shelfStatus.textContent = 'A saved piece could not be opened.' }
    }
    rack.load(entries)
  }
  ui.savePiece.onsubmit = async event => {
    event.preventDefault()
    if (saving || !wire) return
    const name = ui.pieceName.value.trim()
    if (!name) {
      ui.saveError.textContent = 'Enter a name for this piece.'
      return
    }
    const cut=wire
    saving=ui.savePiece.ariaBusy=true
    try {
      await store.add((cut.pair ?? [game.clay]).map((piece,i)=>({
        name:cut.split ? name+(i ? ' · Upper' : ' · Lower') : name,
        body:getBody(),image:i ? ui.upperPreview.src : ui.preview.src,clay:pack({...piece,scraps:0})
      })))
    } catch(error) {
      ui.saveError.textContent = unsaved(error)
      return
    } finally { saving=ui.savePiece.ariaBusy=false }
    // Going back during the save leaves the uncut pot on the wheel as well.
    if (wire!==cut) return
    if (!wire.split) {
      const lost=Math.max(0,wire.original.grams-game.clay.grams)
      if (lost) game.clay.scraps=(game.clay.scraps ?? 0)+lost
    }
    wire = null
    setMode(false)
    ui.saveDialog.close()
    showShelf('Saved “' + name + '”')
  }
  ui.shelf.onclick = () => showShelf()
  ui.newLump.onclick = () => {
    newLump()
    if (!game.wheel.target) game.wheel.toggle()
    ui.gallery.close()
  }
  return {
    rack, lids, pour, bench, joinControl, exports,
    // Show pots that arrived from the account, unless a piece is being worked on.
    refresh() {
      const open=[...document.querySelectorAll('dialog[open]')]
      if (ui.gallery.open && open.every(d=>d===ui.gallery || d===ui.account)) showShelf(ui.shelfStatus.textContent)
    },
    control(dt,input) { return controlKiln?.(dt,input) ?? 0 },
    get wire() { return wire },
    begin, cancel,
    advance(dt, input, keys, pad) {
      game.wheel.advance(dt,game.clay.mass)
      if (wire.trim) return trimming(dt,input,keys,pad)
      if (wire.split && !wire.locked) {
        const move=analog(-(pad?.axes[1] ?? 0),.15) || Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown'))
        if (move) {
          wire.level=Math.max(0,Math.min(1,wire.level+dt*move*.46))
          ui.splitLevel.value=Math.round(wire.level*100)
        }
      }
      const before = wire.progress
      wire.advance(dt,game.wheel.rpm,input,pulling || keys.has('KeyS'))
      if (before<1 && wire.progress===1) {
        if (wire.split) wire.pair=splitBody(game.clay,wire.height)
        else game.clay = wire.slice(game.clay)
      }
      ui.cutMode.hidden=wire.locked
      ui.splitLevel.disabled=wire.locked
      if (wire.split) {
        const cm=y=>(y*game.clay.scale*10).toFixed(1)+' cm'
        const sizes='Lower · '+cm(wire.height-game.clay.bottom)+'\nUpper · '+cm(game.clay.height-wire.height+slab)+'\nIncludes '+cm(slab)+' new base'
        if (ui.splitSizes.textContent!==sizes) ui.splitSizes.textContent=sizes
      }
      ui.lockHeight.disabled = !!game.wheel.rpm
      ui.lockHeight.hidden = wire.locked
      ui.pullWire.hidden = ui.cutProgress.hidden = !wire.locked
      ui.heightMark.style.bottom = (wire.height/.132*100)+'%'
      const reading = (wire.height*game.clay.scale*100).toFixed(1)+' mm'
      ui.wireReading.textContent = (wire.locked ? 'Locked · ' : 'Cut height · ')+reading
      ui.cutProgress.value = wire.progress
      const message = game.wheel.rpm ? 'Waiting for the wheel to stop…' :
        wire.split && !wire.locked ? (pad ? 'Left stick ↕ to set height. Press × to lock.' : 'Slide to choose the cut, then lock height.') :
        touch.enabled ? (wire.locked ? 'Drag down on the wheel to pull the wire through.' : 'Tap Lock height in the green zone to leave more clay for trimming.') :
        !wire.locked ? 'Press '+(pad ? '×' : 'Space')+' in the green zone. A high cut leaves less clay for trimming.' :
        pad ? 'Hold L2 and R2 to tension the wire. Pull the left stick down toward you.' :
        'Hold S or the button below to pull the wire.'
      if (ui.cutHint.textContent !== message) ui.cutHint.textContent = message
    },
    afterRender() {
      if (wire?.lift === 1 && !wire.shown) {
        wire.shown = true
        showSave()
      }
    }
  }
}
