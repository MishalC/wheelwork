import * as T from 'three'

export function moveOnShelf(index,count,columns,dx,dy) {
  if (!count) return 0
  if (dx || count<=columns) return (index+(dx || dy)+count)%count
  const column=index%columns
  const bottom=column+Math.floor((count-1-column)/columns)*columns
  const next=index+dy*columns
  return next<0 ? bottom : next>=count ? column : next
}

function grain() {
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#5d4e3d'
  ctx.fillRect(0,0,1024,256)
  for(let j=0;j<1700;j++) {
    const y=Math.random()*266-5,x=Math.random()*1300-300
    ctx.beginPath()
    ctx.strokeStyle=j%2 ? '#382b1d22':'#cbbba91e'
    ctx.lineWidth=.3+Math.random()*1.6
    ctx.moveTo(x,y)
    for(let i=1;i<=32;i++) ctx.lineTo(x+i*12,y+2*Math.sin((x+i*12)/95+y/17)+Math.sin(i*.31))
    ctx.stroke()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

// One shared WebGL scene per visible pair of shelves. The HTML controls
// use the same cell coordinates and leave the rendered pottery unobstructed.
export function cabinet(output,entries,columns,makePot,render) {
  const scene=new T.Scene(),camera=new T.OrthographicCamera()
  const wood=grain(), pieces=[]
  const key=new T.DirectionalLight(0xffefd5,2.15)
  key.position.set(-4,7,4)
  const fill=new T.DirectionalLight(0xfff7ed,1.15)
  fill.position.set(4,4,-3)
  scene.add(key,fill,new T.HemisphereLight(0xfff7e9,0xb68a70,1.45))
  const w=output.clientWidth,h=output.clientHeight
  const width=columns*3.6, height=width*h/w, row=height/2
  const rail=Math.min(row*.18,38*width/w)
  const angle=.19
  camera.position.set(0,30*Math.sin(angle),30*Math.cos(angle))
  camera.lookAt(0,0,0)
  function board(x,y,z,a,b,d,color=0xffffff) {
    const mesh=new T.Mesh(new T.BoxGeometry(a,b,d),new T.MeshStandardMaterial({map:wood,color}))
    mesh.position.set(x,y,z)
    scene.add(mesh)
  }
  const shade=shadowTexture()
  function shadow(x,y,z,a,b,opacity,flat) {
    const mesh=new T.Mesh(new T.PlaneGeometry(a,b),new T.MeshBasicMaterial({
      map:shade,transparent:true,depthWrite:false,opacity
    }))
    mesh.position.set(x,y,z)
    if(flat) mesh.rotation.x=-Math.PI/2
    scene.add(mesh)
  }
  const deck=i=>((1-i)*row+rail+1.34*Math.sin(angle))/Math.cos(angle)
  for(let i=0;i<2;i++) {
    const y=deck(i+1)
    board(0,y-rail/2,0,width,rail,2.68)
    board(0,y-.027,1.35,width,.055,.035,0xf3e9d2)
    board(0,y-rail+.02,1.35,width,.04,.04,0x9a8a78)
    shadow(0,y+row/Math.cos(angle)-.3,-1.38,width*2,row*.9,.52,false)
    shadow(0,y,-1.38,width*2,row*.46,.34,false)
  }
  for(const side of [-1,1]) {
    board(side*(width/2-.09),0,-.02,.18,height*1.2,2.64,0xcbbba9)
    shadow(side*width/2,0,-1.39,1.6,height*2,.55,false)
  }
  for(const [i,entry] of entries.entries()) {
    const sample=makePot(entry.clay)
    pieces.push(sample)
    sample.update(entry.clay.profile,entry.clay,entry.color,entry.finish)
    sample.fitParts(entry.clay,entry.color,entry.finish)
    const mesh=sample.mesh
    const box=new T.Box3().setFromObject(mesh,true)
    const radius=Math.max(-box.min.x,box.max.x,-box.min.z,box.max.z)
    const size=Math.min(1.32/radius,(row-rail)*.79/(box.max.y-box.min.y+.21*radius),
      entry.clay.scale*(entry.finish?.coats ? .9 : 1))
    const x=(i%columns+.5)*3.6-width/2,y=deck(1+Math.floor(i/columns))
    mesh.scale.setScalar(size)
    mesh.position.set(x,y-box.min.y*size,0)
    mesh.rotation.y=entry.turn
    scene.add(mesh)
    const foot=entry.clay.section[1][0]*size
    shadow(x+.12,y+.003,-.08,foot*3.7,foot*2.8,.56,true)
    shadow(x,y+.006,0,foot*2.6,foot*2.5,.91,true)
    shadow(x+.26,y+.34*(box.max.y-box.min.y)*size,-1.36,radius*size*3.3,
      (box.max.y-box.min.y)*size*1.6,.32,false)
  }
  return {
    draw() {
      pieces.forEach((p,i)=>p.mesh.rotation.y=entries[i].turn)
      render(scene,camera,width,height,output)
    },
    dispose() {
      for(const p of pieces) {scene.remove(p.mesh);p.dispose()}
      scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
      wood.dispose()
      shade.dispose()
    }
  }
}

function shadowTexture() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')
  const g=ctx.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'#382b1d')
  g.addColorStop(.55,'#382b1d88')
  g.addColorStop(1,'#382b1d00')
  ctx.fillStyle=g
  ctx.fillRect(0,0,128,128)
  return new T.CanvasTexture(canvas)
}

export function shelves(ui,view) {
  let list=[],current=0,columns=3,start=-1,display,drag,width,height
  const slots=ui.shelfSlots
  const selected=()=>list[current]
  function clear() {
    display?.dispose()
    display=null
    start=-1
    drag=null
  }
  function select(i,focus=false) {
    if(!ui.gallery.open) return
    if(selected()) selected().row.hidden=true
    current=i
    if(selected()) selected().row.hidden=false
    const count=columns*2
    const offset=Math.floor(i/count)*count
    if(start!==offset) {
      clear()
      start=offset
      const page=list.slice(start,start+count)
      slots.replaceChildren(...page.map(({name},j)=>{
        const button=document.createElement('button')
        button.type='button'
        button.title=name
        const tag=document.createElement('span')
        tag.textContent=name
        button.append(tag)
        button.onclick=()=>select(offset+j)
        button.onpointerdown=e=>{
          select(offset+j)
          drag=e.clientX
          button.setPointerCapture(e.pointerId)
        }
        button.onpointermove=e=>{
          if(drag==null || !button.hasPointerCapture(e.pointerId)) return
          turn((e.clientX-drag)*.02)
          drag=e.clientX
        }
        button.onlostpointercapture=()=>{drag=null;resize()}
        return button
      }))
      slots.style.setProperty('--columns',columns)
      width=slots.clientWidth
      height=slots.clientHeight
      display=view.cabinet(ui.shelfView,page,columns)
      display.draw()
      ui.prevShelf.disabled=!start
      ui.nextShelf.disabled=start+count>=list.length
      ui.pageNumber.textContent=(1+start/count)+' / '+Math.max(1,Math.ceil(list.length/count))
    }
    for(const [j,button] of [...slots.children].entries()) button.setAttribute('aria-pressed',j===i-start)
    if(focus) slots.children[i-start]?.focus({preventScroll:true})
  }
  function turn(amount) {
    if (!selected() || !amount || !display) return
    selected().turn+=amount
    display.draw()
  }
  function resize() {
    if(!ui.gallery.open || !slots.clientWidth || drag!=null) return
    if(display && width===slots.clientWidth && height===slots.clientHeight) return
    clear()
    columns=slots.clientWidth/slots.clientHeight>1.32?3:2
    select(current)
  }
  new ResizeObserver(resize).observe(slots)
  ui.gallery.addEventListener('close',()=>{clear();list=[];current=0;slots.replaceChildren();ui.pieces.replaceChildren()})
  ui.prevShelf.onclick=()=>select(Math.max(0,start-columns*2))
  ui.nextShelf.onclick=()=>select(Math.min(list.length-1,start+columns*2))
  function move(dx,dy) {
    select(moveOnShelf(current,list.length,columns,dx,dy),true)
  }
  ui.gallery.onkeydown=e=>{
    if(!e.key.startsWith('Arrow')) return
    e.preventDefault()
    move((e.key==='ArrowRight')-(e.key==='ArrowLeft'),(e.key==='ArrowDown')-(e.key==='ArrowUp'))
  }
  return {
    load(entries) {
      clear()
      list=entries
      current=0
      if(selected()) selected().row.hidden=false
      ui.collectionSize.textContent=entries.length+(entries.length===1?' piece':' pieces')
      ui.emptyShelf.hidden=!!entries.length
      resize()
    },
    move,turn,
    action:()=>selected()?.row.querySelector('.actions button')
  }
}
