// Hand a file to the iPad or phone share sheet, so it opens in any app there.
// Elsewhere, or if sharing is refused, download it.
export async function deliver(file,share,nav=globalThis.navigator) {
  if(share && nav?.canShare?.({files:[file]})) {
    try { await nav.share({files:[file]});return 'Shared' }
    catch(error) { if(error?.name==='AbortError') return '' }
  }
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download=file.name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  return 'Downloaded '+file.name
}
export const types={glb:'model/gltf-binary',usdz:'model/vnd.usdz+zip',stl:'model/stl',png:'image/png',json:'application/json'}
export const named=(name,kind,data)=>new File([data],name.replace(/[^a-zA-Z0-9 _-]+/g,' ').replace(/ +/g,' ').trim()+'.'+kind,{type:types[kind]})

// One chooser serves both the save window and the shelf.
export function exporter(ui,make,share) {
  let piece,busy=false
  for(const button of ui.exportKinds.children) button.onclick=async()=>{
    if(busy) return
    busy=true
    ui.exportStatus.textContent='Preparing…'
    try { ui.exportStatus.textContent=await deliver(await make(piece,button.dataset.kind),share()) }
    catch { ui.exportStatus.textContent='That format did not work. Try another one. Your pot is unchanged.' }
    busy=false
  }
  return {
    open(next) {
      piece=next
      ui.exportStatus.textContent=''
      ui.exporter.showModal()
    },
    shortcuts(tapped) {
      const items=[...ui.exportKinds.children], i=items.indexOf(document.activeElement)
      if(tapped(1)) ui.exporter.close()
      else if(tapped(0)) items[i]?.click()
      else if(tapped(12)||tapped(14)) items[(Math.max(i,0)+items.length-1)%items.length].focus()
      else if(tapped(13)||tapped(15)) items[(i+1)%items.length].focus()
    }
  }
}
