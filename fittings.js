import * as T from 'three'
import { layout } from './parts.js'
import { coatsAt } from './kiln.js'

// Sweep a circular profile in the curve plane. Reverse the second skin
// for the bore and bridge both rims so the spout has a visible clay wall.
export function fitting(c,p,body,finish,glaze) {
  const {r,points}=layout(c,p)
  const spout=p.kind==='Spout'
  const curve=new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(x,y,0)))
  const pos=[],colors=[],indices=[],n=48,m=24
  const base=new T.Color(body), enamel=new T.Color(glaze ?? body)
  const at=(s,i,j)=>((n+1)*s+i)*m+j%m
  const quad=(a,b,d,e)=>indices.push(a,b,d,a,d,e)
  for(let s=0;s<=(spout?1:0);s++) for(let i=0;i<=n;i++){
    const t=i/n, v=curve.getPoint(t), tangent=curve.getTangent(t)
    const radius=spout ? r*(1-.42*Math.max(0,(t-.25)/.75))*(s ? .62 : 1) :
      r*(1+.35*Math.exp(-12*Math.min(t,1-t)))
    for(let j=0;j<m;j++){
      const theta=2*Math.PI*j/m
      const u=radius*Math.cos(theta), y=v.y+tangent.x*u
      pos.push(v.x-tangent.y*u,y,radius*Math.sin(theta))
      const coats=finish && glaze ? coatsAt(finish,(y-c.bottom)/c.actualHeight) : 0
      const color=base.clone().lerp(enamel,coats ? Math.min(.97,.22+coats*.21) : 0).multiplyScalar(s ? .54 : 1)
      colors.push(color.r,color.g,color.b)
      if(i) {
        const a=at(s,i-1,j),b=at(s,i-1,j+1),d=at(s,i,j+1),e=at(s,i,j)
        if(s) quad(e,d,b,a)
        else quad(a,b,d,e)
      }
    }
  }
  for(let j=0;j<m;j++){
    if(spout) {
      quad(at(0,n,j),at(0,n,j+1),at(1,n,j+1),at(1,n,j))
      quad(at(1,0,j),at(1,0,j+1),at(0,0,j+1),at(0,0,j))
    } else if(j>0 && j<m-1) {
      indices.push(at(0,0,0),at(0,0,j+1),at(0,0,j),at(0,n,0),at(0,n,j),at(0,n,j+1))
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:finish ? .32 : .56}))
  mesh.name=p.kind
  return mesh
}

// Open both skins of the vessel inside the socket, preserving all other triangles.
export function bore(c,p,g,original) {
  const {r,points}=layout(c,p)
  const [x,y]=points[0], a=g.attributes.position, ids=original.array, output=g.index.array
  for(let k=0;k<ids.length;k+=3) {
    const i=ids[k],j=ids[k+1],l=ids[k+2]
    const z=(a.getZ(i)+a.getZ(j)+a.getZ(l))/3
    const dy=(a.getY(i)+a.getY(j)+a.getY(l))/3-y
    if (a.getX(i)>x-.1 && z*z+dy*dy<(r*.73)**2) output[k+1]=output[k+2]=i
  }
  g.index.needsUpdate=true
}
