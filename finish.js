import { pack, restore } from './updates.js'
import { exportPot } from './studio.js'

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
function dimensions(c) {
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
    if (wire || game.clay.open !== 1) return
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
          details.textContent = dimensions(clay) + ' · ' + item.body
          const actions = document.createElement('div')
          actions.className = 'actions'
          function button(text, action) {
            const btn = document.createElement('button')
            btn.textContent = text
            btn.onclick = action
            actions.append(btn)
          }
          button('Open copy', () => {
            openCopy(restore(item.clay), item.body)
            ui.gallery.close()
          })
          button('Export GLB', async () => {
            try {
              const data = await exportPot(clay, colors[item.body], item.name)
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
