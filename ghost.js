import { Vector3 } from 'three'
import { target } from './target.js'

// Project circular cross sections through the wheel camera. The union of
// their horizontal spans gives the silhouette, even looking down into a bowl.
export function ghost(camera) {
  const canvas=document.createElement('canvas')
  canvas.id='ghost'
  canvas.setAttribute('aria-hidden','true')
  document.body.prepend(canvas)
  const ctx=canvas.getContext('2d')
  const point=new Vector3()
  let last
  return (c,lesson)=>{
    if (!lesson) {
      canvas.hidden=true
      last=null
      return
    }
    const {type,match}=lesson
    const w=innerWidth,h=innerHeight,scale=c.scale
    const stamp=[type,w,h,scale,camera.position.y.toFixed(3),camera.position.z.toFixed(3),
      match?.band,match?.action,match?.worst.toFixed(2),match?.rise.toFixed(2)].join()
    if (stamp===last) return
    last=stamp
    canvas.hidden=false
    const dpr=Math.min(2,devicePixelRatio)
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr)
      canvas.height=Math.round(h*dpr)
    }
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,w,h)
    const project=(x,y,z=0)=>{
      point.set(x*scale,y*scale,z*scale).project(camera)
      return [(1+point.x)*w/2,(1-point.y)*h/2]
    }
    const {height,radius}=target(type)
    const rings=[[.78,0],[.86,.03],[.9,.16]]
    for(let i=1;i<=32;i++) rings.push([radius(i/32),.16+(height-.16)*i/32])
    const spans=new Float32Array(h)
    const rim=new Path2D()
    let prior
    for(const [r,y] of rings) {
      const row=[]
      for(let i=0;i<=48;i++) {
        const a=Math.PI*i/48
        const p=project(r*Math.sin(a),y,r*Math.cos(a))
        row.push(p)
        if(i) edge(row[i-1],p)
        if(prior) edge(prior[i],p)
      }
      prior=row
    }
    function edge([x,y],[u,v]) {
      if(y>v) return edge([u,v],[x,y])
      for(let j=Math.max(0,Math.ceil(y));j<=Math.min(h-1,v);j++)
        spans[j]=Math.max(spans[j],x-w/2+(u-x)*(j-y)/(v-y||1))
    }
    for(let i=0;i<=96;i++){
      const a=Math.PI*i/48
      rim.lineTo(...project(radius(1)*Math.sin(a),height,radius(1)*Math.cos(a)))
    }
    const contour=new Path2D()
    for(let j=0;j<h;j++) if(spans[j]) contour.lineTo(w/2+spans[j],j)
    for(let j=h-1;j>=0;j--) if(spans[j]) contour.lineTo(w/2-spans[j],j)
    contour.closePath()
    ctx.fillStyle='rgba(40,165,152,.08)'
    ctx.fill(contour)
    ctx.lineJoin=ctx.lineCap='round'
    ctx.setLineDash([7,5])
    for(const path of [contour,rim]) {
      ctx.strokeStyle='#fafff4cf'
      ctx.lineWidth=4
      ctx.stroke(path)
      ctx.strokeStyle='#126c68'
      ctx.lineWidth=2
      ctx.stroke(path)
    }
    if(!match || match.action==='Close fit' || match.action==='Above target') return
    ctx.setLineDash([])
    const lift=match.action==='Pull up'
    const [r,y]=c.section[6+(lift?64:match.band)]
    const [x,v]=project(r,y)
    const sign=Math.sign(match.worst)
    const length=lift?Math.max(24,v-project(r,height)[1]):Math.max(24,Math.abs(project(r+match.worst,y)[0]-x))
    ctx.translate(x,v)
    ctx.rotate(lift?-Math.PI/2:sign<0?Math.PI:0)
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(length,0)
    ctx.moveTo(length-8,-6)
    ctx.lineTo(length,0)
    ctx.lineTo(length-8,6)
    ctx.lineWidth=7
    ctx.strokeStyle='#fff9eb'
    ctx.stroke()
    ctx.lineWidth=3.5
    ctx.strokeStyle='#aa4820'
    ctx.stroke()
  }
}
