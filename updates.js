import { Clay, shapes, maxMass, pigments } from './clay.js'

const key = 'wheelwork.handoff.v1'

function pack({ form, mass, open, hand, mean, strain, paint }) {
  return { form, mass, open, hand, mean, strain, paint }
}

export function restore(data) {
  const clay = new Clay()
  const valid = (x, a, b) => Number.isFinite(x) && x >= a && x <= b
  if (!shapes.includes(data.form) || !valid(data.mass, .5, maxMass(data.form)) ||
    !valid(data.open, 0, 1) || !valid(data.hand, 0, 1) ||
    ![data.mean, data.strain, data.paint].every(a => Array.isArray(a) && a.length === clay.mean.length) ||
    !data.mean.every(x => valid(x,.2,1.46)) || !data.strain.every(x => valid(x,-.2,1.16)) ||
    !data.paint.every(x => x === null || Object.values(pigments).includes(x))) throw Error('Incompatible clay state')
  Object.assign(clay, pack(data))
  clay.rebuild()
  return clay
}

// The release builder stamps only hosted copies. Offline and dev builds never poll.
export function watchRelease(game, choices, idle) {
  const current = document.querySelector('meta[name="wheelwork-build"]')?.content
  if (!current || location.protocol !== 'https:') return
  let saved
  try {
    const data = JSON.parse(sessionStorage.getItem(key))
    sessionStorage.removeItem(key)
    if (data?.to === current) {
      const clay = restore(data.clay)
      const strokes = data.strokes.map(restore)
      Object.assign(game, { clay, strokes, moisture:data.moisture, pigment:data.pigment, tool:data.tool })
      saved = data
    }
  } catch { /* Storage may be disabled or the geometry format may have changed. */ }

  let checking = false, pending = false
  async function check() {
    if (checking || pending || document.hidden) return
    checking = true
    try {
      const response = await fetch('/version.json', { cache:'no-store' })
      if (!response.ok) return
      const { version } = await response.json()
      if (!/^[a-f0-9]{16}$/.test(version) || version === current) return
      // Confirm both resources have switched before reloading a live session.
      const page = await fetch('/?build=' + version, { cache:'no-store' })
      if (!page.ok || !(await page.text()).includes('name="wheelwork-build" content="' + version + '"')) return
      pending = true
      const note = document.getElementById('update')
      note.hidden = false
      note.textContent = 'New build ready · updating when idle'
      const apply = setInterval(() => {
        if (!idle() || document.hidden) return
        clearInterval(apply)
        try {
          sessionStorage.setItem(key, JSON.stringify({
            to:version, clay:pack(game.clay), strokes:game.strokes.map(pack), ...choices(),
            moisture:game.moisture, pigment:game.pigment, tool:game.tool
          }))
          location.replace('/?build=' + version)
        } catch { note.textContent = 'New build ready · refresh when finished' }
      }, 1000)
    } catch { /* Try again after a transient network error. */ }
    finally { checking = false }
  }
  setInterval(check, 30000)
  document.addEventListener('visibilitychange', check)
  return saved
}
