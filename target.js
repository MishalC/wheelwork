// Radius by fraction of wall height, from the protected foot to the lip.
// Dimensions use the same unscaled decimetres as the clay solver.
const profiles={
  Pot:[1.48,.9,.92,.99,1.05,1.07,1.04,.96,.84,.76],
  Vase:[2.04,.9,.96,1.01,1,.91,.78,.64,.55,.59],
  Plate:[.93,.9,.92,.96,1.02,1.09,1.16,1.23,1.29,1.32],
  Teapot:[1.39,.9,.97,1.06,1.11,1.12,1.08,.98,.81,.68],
  Cup:[1.36,.9,.86,.83,.82,.82,.82,.82,.83,.84]
}
export function target(type) {
  const [height,...radii]=profiles[type]
  const radius=u=>{
    const f=Math.min(8,Math.max(0,u*8))
    const i=Math.min(7,Math.floor(f)),t=f-i
    return radii[i]+(radii[i+1]-radii[i])*t
  }
  return {height,radius}
}

export function compare(c,type) {
  const {height,radius}=target(type)
  const rim=c.section[70][1]
  const rise=height-rim
  let worst=0, band=0, total=0
  for (let i=8;i<=64;i+=2) {
    const [r,y]=c.section[6+i]
    const gap=radius((y-.16)/(height-.16))-r
    total+=Math.abs(gap)
    if (Math.abs(gap)>Math.abs(worst)) { worst=gap; band=i }
  }
  const score=Math.round(100*Math.max(0,1-.45*Math.abs(rise)/(height-.16)-(.42*total/29+.13*Math.abs(worst))/.45))
  const zone=band>56?'rim':band>40?'shoulder':band>23?'middle':'lower wall'
  const action=rise>.09?'Pull up':rise<-.16?'Above target':Math.abs(worst)<.08?'Close fit':
    (worst>0?'Widen ':'Narrow ')+zone
  return {score,band,action,rise,worst,height,radius}
}
