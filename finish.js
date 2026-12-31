import { firingProfile } from './kiln.js'
import { pack, restore } from './updates.js'
import { exportPot, glazes } from './studio.js'

export class Wire {
  progress = 0
  lift = 0
  tension = 0
  advance(dt, rpm, input, pull) {
    if (rpm > 0) return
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
  if (finish) return (c.height*c.scale*9).toFixed(1) + ' cm tall · ' + finish.glaze + ' · ' + finish.coats + (finish.coats === 1 ? ' coat' : ' coats')
  return (c.height * c.scale * 10).toFixed(1) + ' cm tall · ' + c.mass + ' kg'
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
    wire = null
    setMode(false)
    game.wheel.set(previousSpeed)
  }
  function begin() {
    if (wire || game.clay.failure || game.clay.open !== 1) return
    previousSpeed = game.wheel.target
    game.wheel.set(0)
    wire = new Wire()
    setMode(true)
  }
  ui.finish.onclick = begin
  ui.cancelCut.onclick = cancel
  ui.pullWire.onpointerdown = e => {
    ui.pullWire.setPointerCapture(e.pointerId)
    pulling = true
  }
  ui.pullWire.onpointerup = ui.pullWire.onlostpointercapture = () => { pulling = false }
  addEventListener('blur', () => { pulling = false })
  ui.back.onclick = () => ui.saveDialog.close()
  ui.saveDialog.onclose = cancel

  function showSave() {
    ui.preview.src = thumbnail(view.canvas)
    ui.pieceName.value = (game.clay.form === 'Lump' ? 'Pot' : game.clay.form) + ' · ' + getBody()
    ui.dimensions.textContent = dimensions(game.clay)
    ui.saveError.textContent = ''
    ui.saveDialog.showModal()
    ui.pieceName.select()
  }

  for (const name of Object.keys(glazes)) ui.glaze.add(new Option(name,name))
  function kiln(item, clay) {
    ui.kilnTitle.textContent = item.name
    ui.kilnError.textContent = ''
    ui.recipes.hidden = ui.fire.hidden = !!item.finish
    ui.elevation.value = item.finish?.crack != null ? 12 : clay.form === 'Bowl' || clay.form === 'Plate' ? 58 : 25
    ui.heat.hidden = true
    ui.kilnStage.textContent = item.finish ? 'Kiln result' : 'Glaze studio'
    let recipe = item.finish
    let timer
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
    ui.dip.onclick = () => {
      const depth = Number(ui.depth.value)
      const glaze = ui.glaze.value
      ui.dip.disabled = ui.fire.disabled = ui.rinse.disabled = ui.depth.disabled = ui.glaze.disabled = true
      ui.bath.style.setProperty('--liquid',glazes[glaze] ?? '#c5d9da')
      ui.bath.style.setProperty('--line',(1-depth)*100+'%')
      ui.bath.classList.add('dipping')
      timer = setTimeout(()=>{
        ui.bath.classList.remove('dipping')
        recipe = {glaze,depth,coats:(recipe?.coats ?? 0)+1}
        prepare()
      },1100)
    }
    ui.fire.onclick = () => {
      if (item.finish || !recipe) return
      recipe.program = ui.program.value
      const {frames,peak,crack} = firingProfile(clay,recipe)
      ui.recipes.hidden = ui.fire.hidden = true
      ui.heat.hidden = false
      ui.heat.value = 0
      ui.kilnStage.textContent = 'Kiln · '+recipe.program
      const start = performance.now()
      timer = setInterval(()=>{
        const i = Math.min(frames.length,1+Math.floor((performance.now()-start)/90))
        const frame = frames[i-1]
        ui.heat.value = i/frames.length
        ui.firing.textContent = frame.label+' · '+frame.temp+' °C · Peak stress '+Math.round(frame.stress*100)+'% of limit'
        if (i<frames.length) return
        clearInterval(timer)
        recipe = {...recipe,peak,crack}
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
      },70)
    }
    ui.kiln.onclose = () => {
      clearInterval(timer)
      ui.bath.classList.remove('dipping')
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
    get wire() { return wire },
    begin, cancel,
    advance(dt, input, keys, pad) {
      game.wheel.advance(dt,game.clay.mass)
      wire.advance(dt,game.wheel.rpm,input,pulling || keys.has('KeyS'))
      ui.cutProgress.value = wire.progress
      const message = game.wheel.rpm ? 'Waiting for the wheel to stop…' :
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
