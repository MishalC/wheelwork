// Material-space brush segments. x is in turns, y in wall bands. Preserve
// sub-cell positions and the short arc across the seam for every stroke.
export function recordInk(c,side,from,to,travel,pattern,pressure,color) {
  const tau=Math.PI*2
  const x=((from.angle/tau)%1+1)%1
  c.ink=addInk(c.ink ?? [],[side,x,from.band,x+travel/tau,to.band,pattern,pressure,color])
}

// A turning wheel adds a segment every frame. Lengthen the last one while the
// brush keeps going the same way. Wash stays separate because it is see-through.
function longerInk(last,[side,x,y,u,v,tip,pressure,color]) {
  if(!last || tip==='Wash' || last[0]!==side || last[5]!==tip || last[7]!==color ||
    Math.abs(last[6]-pressure)>=.03 || Math.abs(last[4]-y)>=.02 || Math.abs(last[2]-v)>=.15) return
  const turns=Math.round(last[3]-x), end=u+turns
  if(Math.abs(last[3]-x-turns)<.001 && (u-x)*(last[3]-last[1])>=0 && end>-.5 && end<1.5)
    return [side,last[1],last[2],end,v,tip,last[6],color]
}
function addInk(ink,segment) {
  const grown=longerInk(ink.at(-1),segment)
  return grown ? [...ink.slice(0,-1),grown] : [...ink,segment]
}
// Pots painted before strokes were joined can hold tens of thousands of pieces.
export function joinInk(ink) {
  const out=[]
  for(const segment of ink) {
    const grown=longerInk(out.at(-1),segment)
    if(grown) out[out.length-1]=grown
    else out.push(segment)
  }
  return out
}

export function remapInk(piece,low,high,start,end) {
  const map=y=>start+(y-low)*(end-start)/(high-low)
  return (piece.ink ?? []).flatMap(([side,x,y,u,v,...rest])=>{
    if(Math.min(y,v)>high || Math.max(y,v)<low) return []
    const limit=t=>Math.max(low,Math.min(high,t))
    const at=t=>y===v ? 0 : (limit(t)-t)*(u-x)/(v-y)
    return [[side,x+at(y),map(limit(y)),u+at(v),map(limit(v)),...rest]]
  })
}

// Bake the lit clay's vertex tints and the smooth strokes into a standard
// sRGB map. The shelf and GLB exporter use exactly the same texture.
export function inkMap(THREE,grain,count,extra,segments) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const ctx=canvas.getContext('2d')
  const layer=canvas.cloneNode(), pen=layer.getContext('2d')
  const grid=document.createElement('canvas')
  grid.width=segments+1
  grid.height=count
  const base=grid.getContext('2d'), pixels=base.createImageData(grid.width,count)
  const rgb=new THREE.Color()
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  const dx=1024/segments,dy=1024/(count-1)
  let last
  // Undo can bring back a shorter version, which needs a full redraw.
  const longer=(a,b)=>[0,1,2,5,6,7].every(i=>a[i]===b[i]) && Math.abs(b[3]-b[1])>Math.abs(a[3]-a[1]) &&
    (b[3]-b[1])*(a[3]-a[1])>=0
  function line([side,x,y,u,v,tip,pressure,ink]) {
    const row=b=>count-1-extra-(side?154-b:6+b)
    const width=tip==='Fine' ? .42+.65*pressure : tip==='Wash' ? 3+4*pressure : 1+2.8*pressure
    pen.lineWidth=width
    pen.lineCap='round'
    pen.strokeStyle=ink || '#000'
    pen.globalCompositeOperation=ink?'source-over':'destination-out'
    pen.globalAlpha=tip==='Wash' && ink ? .20+.22*pressure : 1
    for(const turn of [0,-1,1]) {
      if(Math.max(x,u)+turn<-.05 || Math.min(x,u)+turn>1.05) continue
      pen.beginPath()
      pen.moveTo((x+turn)*segments,row(y))
      pen.lineTo((u+turn)*segments+.00001,row(v))
      pen.stroke()
    }
  }
  return {map,update(colors,ink,coats) {
    for(let i=0;i<=segments;i++) for(let j=0;j<count;j++) {
      const k=i*count+j
      const p=((count-j-1)*(segments+1)+i)*4
      rgb.fromBufferAttribute(colors,k).convertLinearToSRGB()
      pixels.data[p]=rgb.r*255
      pixels.data[p+1]=rgb.g*255
      pixels.data[p+2]=rgb.b*255
      pixels.data[p+3]=255
      colors.setXYZ(k,1,1,1)
    }
    base.putImageData(pixels,0,0)
    ctx.drawImage(grid,-dx/2,-dy/2,1024+dx,1024+dy)
    if(last!==ink) {
      pen.setTransform(dx,0,0,dy,0,0)
      const end=last?.length-1, grown=ink[end], tail=last?.[end]
      const append=last && ink.length>=last.length && last.every((s,i)=>i===end || ink[i]===s) &&
        (!tail || grown===tail || longer(tail,grown))
      if(!append) pen.clearRect(0,0,segments,count)
      // Draw only the new part of a lengthened stroke, not its whole path again.
      else if(tail && grown!==tail) line([tail[0],tail[3],tail[4],...grown.slice(3)])
      for(let i=append?last.length:0;i<ink.length;i++) line(ink[i])
      last=ink
    }
    ctx.globalAlpha=1-Math.min(.4,coats*.12)
    ctx.drawImage(layer,0,0)
    ctx.globalAlpha=1
    ctx.globalCompositeOperation='multiply'
    ctx.drawImage(grain.image,0,0,1024,1024)
    ctx.globalCompositeOperation='source-over'
    map.needsUpdate=true
  }}
}
