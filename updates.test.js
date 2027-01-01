import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Throwing } from './throwing.js'
import { watchRelease } from './updates.js'

const site = 'https://pages.test/wheelwork/'
const oldBuild = 'a'.repeat(16)
const newBuild = 'b'.repeat(16)

// Just enough of a browser tab to run the release check outside one.
function tab(t, build) {
  const stored = new Map(), requests = [], opened = [], note = {}
  const globals = {
    location: { protocol:'https:', href:site, replace:url => opened.push(new URL(url, site).href) },
    document: {
      hidden:false, addEventListener() {}, getElementById:() => note,
      querySelector:() => ({ content:build.current })
    },
    sessionStorage: {
      getItem:key => stored.get(key) ?? null,
      setItem:(key, value) => stored.set(key, value),
      removeItem:key => stored.delete(key)
    },
    fetch: async url => {
      const { href } = new URL(url, site)
      requests.push(href)
      if (href === site + 'version.json') return Response.json({ version:newBuild })
      if (href === site + '?build=' + newBuild) {
        return new Response('<meta name="wheelwork-build" content="' + newBuild + '">')
      }
      return new Response('', { status:404 })
    }
  }
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable:true, writable:true })
    t.after(() => before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name])
  }
  return { requests, opened }
}

test('a release under a subfolder is found there and carries the piece across', async t => {
  t.mock.timers.enable({ apis:['setInterval'] })
  const build = { current:oldBuild }
  const { requests, opened } = tab(t, build)
  const game = new Throwing()
  game.reset('Vase')
  game.wet()
  game.handMoisture.left=.24
  game.sponge=.52
  watchRelease(game, () => ({ angle:50, body:'Basalt' }), () => true)
  t.mock.timers.tick(30000)
  for (let i = 0; i < 5; i++) await new Promise(setImmediate)
  t.mock.timers.tick(1000)
  assert.ok(requests.every(url => url.startsWith(site)), 'asked ' + requests.join(' '))
  assert.deepEqual(opened, [site + '?build=' + newBuild])

  build.current = newBuild
  const next = new Throwing()
  const saved = watchRelease(next, () => ({}), () => false)
  assert.equal(saved.body, 'Basalt')
  assert.deepEqual(next.clay, game.clay)
  assert.deepEqual(next.handMoisture,game.handMoisture)
  assert.equal(next.sponge,.52)
  assert.equal(next.strokes.length, game.strokes.length)
})
