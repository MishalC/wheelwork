import { Trim } from './trim.js'
import { Clay } from './clay.js'
import { analog } from './controller.js'
import { Kiln } from './kiln.js'
import { pack, restore } from './updates.js'
import { exportPot, glazes } from './studio.js'

export class Wire {
  phase = 0
  locked = false
  get height() { return .066 + .056*Math.cos(this.phase) }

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

const prefix = 'wheelwork.piece.v1.'
function dimensions(c, finish) {
  if (finish) return (c.actualHeight*c.scale*9).toFixed(1) + ' cm tall · ' + finish.glaze + ' · ' + finish.coats + (finish.coats === 1 ? ' coat' : ' coats')
  return (c.actualHeight * c.scale * 10).toFixed(1) + ' cm tall · ' + c.grams + ' g'
}

function thumbnail(canvas) {
  const result = document.createElement('canvas')
  result.width = result.height = 256
  const size = Math.min(canvas.width, canvas.height)
  const context = result.getContext('2d')
  context.fillStyle = '#f5ead9'
  context.fillRect(0,0,256,256)
  context.drawImage(canvas,(canvas.width-size)/2,(canvas.height-size)/2,size,size,0,0,256,256)
  return result.toDataURL('image/jpeg',.82)
}

export function finishing(ui, game, view, colors, getBody, openCopy, newLump) {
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
    if (wire || game.clay.failure || game.clay.open !== 1) return
    previousSpeed = game.wheel.target
    game.wheel.set(0)
    wire = new Wire()
    wire.original = game.clay
    ui.lockHeight.hidden = false
    ui.pullWire.hidden = ui.cutProgress.hidden = true
    setMode(true)
  }
  ui.lockHeight.onclick = () => wire.lock(game.wheel.rpm)
  ui.finish.onclick = begin
  ui.cancelCut.onclick = cancel
  ui.pullWire.onpointerdown = e => {
    ui.pullWire.setPointerCapture(e.pointerId)
    pulling = true
  }
  ui.pullWire.onpointerup = ui.pullWire.onlostpointercapture = () => { pulling = false }
  addEventListener('blur', () => { pulling = false })
  ui.back.onclick = () => ui.saveDialog.close()
  ui.saveDialog.onclose = () => { if (!wire?.trim) cancel() }
  let holding = false
  function trimMode(active) {
    holding = false
    ui.trimPanel.hidden = ui.trimStats.hidden = !active
    document.body.classList.toggle('trimming',active)
  }
  ui.flipPot.onclick = () => {
    wire.trimmed = true
    game.clay = new Clay(game.clay)
    wire.trim = new Trim(game.clay)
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
    t.advance(dt,game.wheel.rpm,holding && !t.ready ? 1 : input.left,holding ? 1 : input.right,move,input.lift,game.wheel.angle)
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
      !t.ready ? 'Hold '+(pad ? 'L2 + R2' : 'A + D')+' evenly until the wobble stops.' :
      t.through ? 'Undo the last pass to restore the floor.' :
      !t.released ? 'Release both triggers or keys before cutting.' :
      t.floorMM<3 ? 'Thin floor! Ease off and move the loop.' :
      (pad ? 'Stick ↔ radius, ↕ angle. R2 cuts, L2 widens.' : '← → radius, W/S angle. D cuts, A widens.')+' Leave a raised ring.')
    ui.loopPosition.hidden = !t.ready
    ui.loopPosition.disabled = t.through
    ui.loopPosition.value = Math.round(t.radius*1000)
    label(ui.holdLoop,t.ready ? 'Hold to carve' : 'Hold to center')
    ui.holdLoop.disabled = t.returning || t.through
    ui.spinTrim.hidden=!t.ready
    label(ui.spinTrim,game.wheel.target ? 'Stop wheel · R3' : 'Spin wheel · R3')
    ui.undoTrim.disabled = !t.passes.length || t.returning
    ui.endTrim.disabled = !t.ready || t.through
    ui.discardTrim.disabled = t.returning
  }


  function showSave() {
    ui.preview.src = thumbnail(view.canvas)
    if (!wire.trimmed) ui.pieceName.value = (game.clay.form === 'Lump' ? 'Pot' : game.clay.form) + ' · ' + getBody()
    ui.dimensions.textContent = dimensions(game.clay)
    ui.saveError.textContent = ''
    ui.saveDialog.showModal()
    ui.pieceName.select()
  }

  for (const name of Object.keys(glazes)) ui.glaze.add(new Option(name,name))
  let controlKiln, heldControl = 0
  for (const [button,value] of [[ui.decrease,-1],[ui.increase,1]]) {
    button.onpointerdown = e => {
      button.setPointerCapture(e.pointerId)
      heldControl = value
    }
    button.onlostpointercapture = () => { heldControl = 0 }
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
    ui.manual.hidden = true
    ui.viewAngle.hidden = false
    function preview() {
      view.previewGlaze(clay,colors[item.body],recipe,+ui.elevation.value,ui.sample)
    }
    function result() {
      const peak = recipe.peak
      ui.kilnStage.textContent = recipe.crack != null ? 'Cracked · '+peak.phase : 'Survived firing'
      ui.firing.textContent = dimensions(clay,recipe) + ' · ' + recipe.program + '. ' +
        (recipe.crack == null ? 'The piece survived heating and cooling.' :
          peak.cause+' at '+peak.at.toFixed(1)+' cm above the original foot. Wall thickness was '+peak.mm.toFixed(1)+' mm. '+
          (peak.cause==='Deep carving' ? 'Try a shallower cut.' : 'Try a slower firing or a more even wall.'))
    }
    function prepare() {
      const coats = recipe?.coats ?? 0
      ui.glaze.disabled = ui.depth.disabled = coats>0
      ui.rinse.disabled = ui.fire.disabled = !coats
      ui.dip.disabled = coats>=3
      ui.dip.textContent = coats ? 'Dip again · '+coats+'/3' : 'Dip pot'
      const wetness = Math.round(clay.water*100)+'% wetness. '
      ui.firing.textContent = wetness + (coats ?
        'Preview of '+coats+(coats===1?' coat. ':' coats. ')+'Slow firing gives thick or wet clay more time to dry.' :
        'Choose a glaze and dip rim first. Rinse to start over.')
      preview()
    }
    ui.elevation.onchange = preview
    ui.rinse.onclick = () => { recipe = null; prepare() }
    function manual(active) {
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
      ui.decrease.textContent = 'Lift · W'
      ui.increase.textContent = 'Lower · S'
      ui.guidance.textContent = 'Left stick ↓ to dip, ↑ to withdraw. Lift clear to keep the coat.'
      ui.bath.style.setProperty('--liquid',glazes[glaze] ?? '#c5d9da')
      ui.bath.style.setProperty('--line','100%')
      ui.bath.classList.add('dipping')
      controlKiln = (dt,input)=>{
        const motion = heldControl || -input.lift
        depth = Math.max(0,Math.min(limit,depth+motion*dt*.68))
        deepest = Math.max(deepest,depth)
        ui.bath.style.setProperty('--line',(1-depth)*100+'%')
        ui.heat.value = depth
        ui.firing.textContent = 'Depth '+Math.round(depth*100)+'% · Deepest '+Math.round(deepest*100)+'%'
        if (!depth && motion<0) {
          if (deepest>.005) {
            const depths = [...(recipe?.depths ?? []),deepest]
            recipe = {glaze,depths,depth:Math.max(...depths),coats:depths.length}
          }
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
      ui.decrease.textContent = 'Vent · A'
      ui.increase.textContent = 'Heat · D'
      controlKiln = (dt,input)=>{
        const heat = heldControl>0 ? .55 : input.right
        const vent = heldControl<0 ? .55 : input.left
        firing.advance(dt,heat,vent)
        const {phase,temp,peak,soak} = firing
        ui.kilnStage.textContent = phase+' · '+Math.round(temp)+' °C'
        ui.bath.style.background = 'hsl(23 90% '+(91-temp*.04)+'%)'
        ui.sample.style.filter = 'sepia('+temp/1300+') saturate('+(1+temp/400)+')'
        ui.heat.value = temp/1260
        ui.guidance.textContent = phase==='Soaking' ? 'Release at 1180 °C. Keep 1145–1215 °C with R2 heat or L2 vent. '+soak+'/10' :
          phase==='Cooling' ? 'Let it cool. L2 vents faster and risks cracking. R2 slows cooling.' :
          'Squeeze R2 halfway toward '+(phase==='Drying' ? '95' : '1180')+' °C. L2 vents heat. Full pressure heats faster.'
        ui.firing.textContent = recipe.program+' · Peak stress '+Math.round(peak.stress*100)+'% of limit'
        if (phase!=='Done') return .45*Math.max(heat,vent)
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
        try {
          localStorage.setItem(prefix+Date.now(),JSON.stringify(fired))
          showShelf()
        } catch {
          ui.kilnError.textContent = 'Could not save the fired piece. Check browser storage.'
        }
        return 0
      }
    }
    ui.kiln.onclose = () => {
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
  function showShelf() {
    ui.pieces.replaceChildren()
    ui.shelfStatus.textContent = ''
    if (!ui.gallery.open) ui.gallery.showModal()
    try {
      const ids = Object.keys(localStorage).filter(id => id.startsWith(prefix)).sort().reverse()
      for (const id of ids) {
        try {
          const item = JSON.parse(localStorage.getItem(id))
          if (!Object.hasOwn(colors, item.body) || !item.image.startsWith('data:image/jpeg;base64,')) continue
          const clay = restore(item.clay)
          const row = document.createElement('article')
          const image = new Image()
          image.src = item.image
          image.alt = ''
          const info = document.createElement('div')
          const title = document.createElement('h3')
          title.textContent = item.name
          const details = document.createElement('p')
          details.textContent = dimensions(clay,item.finish) + ' · ' + item.body + (item.finish ? item.finish.crack != null ? ' · Cracked' : ' · Fired' : '')
          const actions = document.createElement('div')
          actions.className = 'actions'
          function button(text, action) {
            const btn = document.createElement('button')
            btn.textContent = text
            btn.onclick = action
            actions.append(btn)
          }
          button(item.finish ? 'Inspect' : 'Glaze & fire', () => kiln(item, clay))
          if (!item.finish) button('Open copy', () => {
            openCopy(restore(item.clay), item.body)
            ui.gallery.close()
          })
          button('Export GLB', async () => {
            try {
              const data = await exportPot(clay, colors[item.body], item.name, item.finish)
              const link = document.createElement('a')
              link.href = URL.createObjectURL(new Blob([data], { type:'model/gltf-binary' }))
              link.download = item.name.replace(/[^a-zA-Z0-9 _-]/g, '_') + '.glb'
              link.click()
              setTimeout(() => URL.revokeObjectURL(link.href), 30000)
            } catch { ui.shelfStatus.textContent = 'Export failed. The piece is still saved.' }
          })
          button('Remove', () => {
            if (confirm('Remove “' + item.name + '” from this browser?')) {
              localStorage.removeItem(id)
              showShelf()
            }
          })
          info.append(title, details, actions)
          row.append(image, info)
          ui.pieces.append(row)
        } catch { ui.shelfStatus.textContent = 'A saved piece could not be opened.' }
      }
      if (!ui.shelfPad.hidden && !ui.kiln.open) ui.pieces.querySelector('.actions button')?.focus()
      if (!ids.length) ui.shelfStatus.textContent = 'Use Cut & save after opening or shaping the clay.'
    } catch { ui.shelfStatus.textContent = 'Allow storage in this browser to use the shelf.' }
  }
  ui.savePiece.onsubmit = event => {
    event.preventDefault()
    const name = ui.pieceName.value.trim()
    if (!name) {
      ui.saveError.textContent = 'Enter a name for this piece.'
      return
    }
    try {
      localStorage.setItem(prefix + Date.now(), JSON.stringify({
        name, body:getBody(), image:ui.preview.src, clay:pack(game.clay)
      }))
    } catch {
      ui.saveError.textContent = 'Unable to save. Check available space and browser storage permissions.'
      return
    }
    wire = null
    setMode(false)
    ui.saveDialog.close()
    showShelf()
    ui.shelfStatus.textContent = 'Saved “' + name + '”'
  }
  ui.shelf.onclick = showShelf
  ui.newLump.onclick = () => {
    newLump()
    if (!game.wheel.target) game.wheel.toggle()
    ui.gallery.close()
  }
  return {
    control(dt,input) { return controlKiln?.(dt,input) ?? 0 },
    get wire() { return wire },
    begin, cancel,
    advance(dt, input, keys, pad) {
      game.wheel.advance(dt,game.clay.mass)
      if (wire.trim) return trimming(dt,input,keys,pad)
      const before = wire.progress
      wire.advance(dt,game.wheel.rpm,input,pulling || keys.has('KeyS'))
      if (before<1 && wire.progress===1) game.clay = wire.slice(game.clay)
      ui.lockHeight.disabled = !!game.wheel.rpm
      ui.lockHeight.hidden = wire.locked
      ui.pullWire.hidden = ui.cutProgress.hidden = !wire.locked
      ui.heightMark.style.bottom = (wire.height/.132*100)+'%'
      const reading = (wire.height*game.clay.scale*100).toFixed(1)+' mm'
      ui.wireReading.textContent = (wire.locked ? 'Locked · ' : 'Cut height · ')+reading
      ui.cutProgress.value = wire.progress
      const message = game.wheel.rpm ? 'Waiting for the wheel to stop…' :
        !wire.locked ? 'Press '+(pad ? '×' : 'Space')+' in the green zone. A high cut leaves less clay for trimming.' :
        pad ? 'Hold L2 and R2 to tension the wire. Pull the left stick down toward you.' :
        'Hold S or the button below to draw the wire under the foot.'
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
