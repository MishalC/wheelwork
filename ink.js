// Material-space brush segments. x is in turns, y in wall bands. Preserve
// sub-cell positions and the short arc across the seam for every stroke.
export function recordInk(c,side,from,to,travel,pattern,pressure,color) {
  const tau=Math.PI*2
  const x=((from.angle/tau)%1+1)%1
  const segment=[side,x,from.band,x+travel/tau,to.band,pattern,pressure,color]
  c.ink=(c.ink ?? []).concat([segment])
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
      const append=last && ink.length>=last.length && last.every((s,i)=>ink[i]===s)
      if(!append) pen.clearRect(0,0,segments,count)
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
