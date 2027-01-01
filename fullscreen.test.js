import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fullscreenControls} from './fullscreen.js'

function page(){
  const buttons=[{},{}].map(()=>({nextElementSibling:{}}))
  const events={}
  const doc={documentElement:{},querySelectorAll:()=>buttons,
    addEventListener:(name,cb)=>{events[name]=cb}}
  return {buttons,events,doc}
}
test('Both fullscreen controls follow WebKit and browser-initiated exits',async()=>{
  const {doc,buttons,events}=page()
  doc.documentElement.webkitRequestFullscreen=()=>{doc.webkitFullscreenElement=doc.documentElement}
  doc.webkitExitFullscreen=()=>{doc.webkitFullscreenElement=null}
  fullscreenControls(doc)
  await buttons[0].onclick()
  assert.equal(buttons[1].textContent,'Exit fullscreen')
  doc.webkitExitFullscreen()
  events.webkitfullscreenchange()
  assert.equal(buttons[0].textContent,'Enter fullscreen')
})
test('Unavailable and blocked requests show a fallback, not an active toggle',async()=>{
  const {doc,buttons}=page()
  fullscreenControls(doc)
  assert.equal(buttons[1].disabled,true)
  doc.documentElement.requestFullscreen=async()=>{throw Error('denied')}
  doc.exitFullscreen=()=>{}
  fullscreenControls(doc)
  await buttons[1].onclick()
  assert.match(buttons[1].nextElementSibling.textContent,/blocked/)
  assert.equal(buttons[1].textContent,'Enter fullscreen')
})
