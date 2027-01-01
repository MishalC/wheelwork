import * as T from 'three'
import { bandIndex, footSteps } from './clay.js'

// Signed surface moisture fades back to the body's natural finish. The
// rotating wall carries a trace along each face at its own contact height.
export class SlipFilm {
  constructor(rows) {
    this.values=new Float32Array(rows)
  }
  step(c,dt,moisture,pressure,hands,contacts,tool) {
    const trace=value=>Math.max(-1,Math.min(1,(value-.36)/.37))
    const inner=trace(contacts?.left.moisture ?? moisture)
    const outer=trace(contacts?.right.moisture ?? moisture)
    const decay=Math.exp(-dt/3.2)
    for(let row=0;row<this.values.length;row++) {
      const j=row-footSteps+1
      if (j<6 || j>154) continue
      const inside=j>80
      const h=c.open<1 ? 64 : 64*(hands ? (inside?hands.inside:hands.outside) : c.hand)
      const force=hands ? ((inside?contacts?.left:contacts?.right)?.pressure ?? 0) : pressure
      const distance=(bandIndex(j)-h)/(c.open<1 ? 16 : 6)
      const contact=force*Math.max(0,1-distance*distance)
      const old=this.values[row]*decay
      const target=tool==='Hands' ? (inside ? inner : outer) : 0
      this.values[row]=old+(target-old)*(1-Math.exp(-dt*contact*14))
    }
  }
}

export function wheelFinish(mesh,rows) {
  const film=new SlipFilm(rows)
  const pixels=new Uint8Array(rows)
  const map=new T.DataTexture(pixels,1,rows,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  let previous
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.slipMap={value:map}
    shader.fragmentShader='uniform sampler2D slipMap;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float film=texture2D(slipMap,vec2(.5,vMapUv.y)).r*2.-1.;
        float chalk=max(-film,0.);
        float gloss=max(film,0.);
        float track=.5+.5*sin(540.*vMapUv.y+sin(vMapUv.x*18.85));
        diffuseColor.rgb*=1.-gloss*.37;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.66,.47),chalk*(.32+.13*track));
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.14,gloss);
        roughnessFactor=mix(roughnessFactor,.98,chalk);
      `)
  }
  return (clay,dt,moisture,pressure,hands,contacts,tool)=>{
    if(clay!==previous) {
      previous=clay
      film.values.fill(0)
    }
    mesh.material.roughness=.55-.55*(clay.water-.4)
    mesh.material.color.setScalar(1-.46*(clay.water-.4))
    film.step(clay,dt,moisture,pressure,hands,contacts,tool)
    let dirty=false
    for(let i=0;i<rows;i++) {
      const value=Math.round(127.5*(film.values[i]+1))
      if(value!==pixels[i]) {pixels[i]=value;dirty=true}
    }
    if(dirty) map.needsUpdate=true
  }
}
