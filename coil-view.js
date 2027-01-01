import * as T from 'three'
import {coilClay} from './coils.js'

// The preview shares its profile with the saved pot. Only the loose rope,
// guide, scoring marks and wet slip are temporary workshop geometry.
export function coilView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
  renderer.setSize(840,520,false)
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-2.45,2.45,1.52,-1.52,.01,30)
  const key=new T.DirectionalLight(0xffedd5,2.45)
  key.position.set(-4,6,3)
  scene.add(key,new T.HemisphereLight(0xfffafa,0xc79e86,1.65))
  const clay=new T.MeshStandardMaterial({color:0xb85d3a,roughness:.7,side:T.DoubleSide})
  const slip=new T.MeshStandardMaterial({color:0xf0b083,roughness:.24})
  const dark=new T.MeshStandardMaterial({color:0x72371e})
  const wood=new T.MeshStandardMaterial({color:0xd99b63})
  const group=new T.Group()
  scene.add(group)
  function add(shape,mat,y) {
    const m=new T.Mesh(shape,mat)
    m.position.y=y
    group.add(m)
    return m
  }
  function ring(radius,width,y,fraction,mat) {
    if(!fraction) return
    const m=add(new T.TorusGeometry(radius,width,16,96,Math.PI*2*fraction),mat,y)
    m.rotation.set(Math.PI/2,0,Math.PI/2)
  }
  let last=''
  return (build,angle)=>{
    const {stage,progress,current,rows}=build
    const stamp=JSON.stringify([rows,stage,progress,current])
    if(stamp!==last) {
      last=stamp
      for(const mesh of group.children) {
        mesh.geometry.dispose()
        if(mesh.isInstancedMesh) mesh.dispose()
      }
      group.clear()
      add(new T.CylinderGeometry(1.79,1.73,.13,96),wood,-.07)
      ring(1.62,.008,.001,1,dark)
      const stack=stage==='Blend'?[...rows,current]:rows
      const body=stack.length?coilClay(stack):null
      if(body) add(new T.LatheGeometry(body.section.map(p=>new T.Vector2(...p)),96),clay,0)
      else add(new T.CylinderGeometry(.9,.87,.16,96),clay,.08)
      const y=body?.height ?? .16
      const radius=rows.at(-1)?.radius ?? .79
      if(stage==='Score'||stage==='Slip'||stage==='Stack') {
        const lines=new T.InstancedMesh(new T.BoxGeometry(.014,.012,.10),dark,64)
        lines.count=Math.round(64*current.score)
        const line=new T.Object3D()
        for(let i=0;i<lines.count;i++){
          const a=i*Math.PI/32
          line.position.set(radius*Math.sin(a),y,radius*Math.cos(a))
          line.rotation.y=a+.45
          line.updateMatrix()
          lines.setMatrixAt(i,line.matrix)
        }
        group.add(lines)
        ring(radius,.028,y+.01,current.slip,slip)
      }
      if(stage==='Stack') ring(current.radius,current.width/2,y+current.width*.32,progress,clay)
      if(!['Blend','Ready'].includes(stage)){
        const f=stage==='Roll'?progress:1
        const length=(.46+1.94*f)*(stage==='Stack'?1-progress:1)
        const r=current.width/2+.10*(1-f)
        const rope=add(new T.CapsuleGeometry(r,length,12,24),clay,r)
        rope.rotation.z=Math.PI/2
        rope.position.z=1.31+(stage==='Roll' ? .11*Math.sin(f*Math.PI*6)+build.rollPosition*.10:0)
        if(stage==='Score' && current.score) {
          const teeth=new T.InstancedMesh(new T.BoxGeometry(.013,.013,.08),dark,32)
          teeth.count=Math.floor(32*current.score)
          const marker=new T.Object3D()
          for(let i=0;i<teeth.count;i++) {
            marker.position.set((i/32-.5)*length,2*r,rope.position.z)
            marker.rotation.y=.45
            marker.updateMatrix()
            teeth.setMatrixAt(i,marker.matrix)
          }
          group.add(teeth)
        }
      }
      camera.position.set(0,4.6+y*.45,6.5)
      camera.lookAt(0,.22+y*.42,0)
    }
    group.rotation.y=angle
    renderer.render(scene,camera)
  }
}
