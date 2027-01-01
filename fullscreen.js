// The root includes the WebGL canvas, HUD and all studio dialogs.
// Browsers require a real click, tap or keyboard activation to enter.
export function fullscreenControls(doc) {
  const root=doc.documentElement
  const enter=root.requestFullscreen ?? root.webkitRequestFullscreen
  const leave=doc.exitFullscreen ?? doc.webkitExitFullscreen
  const available=!!(enter && leave && (doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled ?? true))
  const active=()=>!!(doc.fullscreenElement || doc.webkitFullscreenElement)
  const buttons=doc.querySelectorAll('[data-fullscreen]')
  function sync(error='') {
    for(const button of buttons) {
      button.disabled=!available
      button.textContent=active()?'Exit fullscreen':'Enter fullscreen'
      button.nextElementSibling.textContent=error || (!available ?
        'Fullscreen unavailable. On iPad, try Share → Add to Home Screen and open it there.' :
        active()?'Press Esc or choose Exit fullscreen to return.':'Hide browser tabs and the address bar.')
    }
  }
  for(const button of buttons) button.onclick=async()=>{
    try {
      if(active()) await leave.call(doc)
      else if(enter===root.requestFullscreen) await enter.call(root,{navigationUI:'hide'})
      else await enter.call(root)
      sync()
    } catch {
      sync(active()?'Use the browser’s exit fullscreen control.':'Fullscreen was blocked. Open the game directly in a browser tab and try again.')
    }
  }
  for(const name of ['fullscreenchange','webkitfullscreenchange']) doc.addEventListener(name,()=>sync())
  sync()
}
