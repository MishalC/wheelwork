// Original procedural workshop sounds. No samples or network requests.
export function resonance(height,radius,cracked) {
  const hz=Math.min(1400,Math.max(220,850/Math.sqrt(height*radius)))
  return {hz:cracked?hz*.74:hz,decay:cracked?.085:1.35}
}

export function workshopAudio(ui) {
  let ctx,master,noise,hum,left,right,scrape,air,nextTick=0,away=false
  const channels={}
  const settings=[ui.muted,ui.motorSound,ui.touchSound,ui.roomSound]
  function mix() {
    if(!ctx) return
    master.gain.value=ui.muted.checked || away ? 0 : .78
    for(const [id,node] of Object.entries(channels)) node.gain.value=+ui[id].value/100
  }
  for(const el of settings) {
    const key='bhoomi.audio.'+el.id
    try {
      const saved=localStorage.getItem(key)
      if(saved!=null) {
        if(el===ui.muted) el.checked=saved==='true'
        else el.value=saved
      }
    } catch {}
    el.addEventListener('input',()=>{
      mix()
      try {localStorage.setItem(key,el===ui.muted?el.checked:el.value)} catch {}
    })
  }
  function source(type,channel,pan=0) {
    const gain=ctx.createGain(),panner=ctx.createStereoPanner()
    const node=type==='noise'?ctx.createBufferSource():ctx.createOscillator()
    const filter=ctx.createBiquadFilter()
    if(type==='noise') {
      node.buffer=noise
      node.loop=true
      filter.type='bandpass'
      filter.Q.value=.85
    } else {node.type=type;filter.frequency.value=6000}
    panner.pan.value=pan
    gain.gain.value=0
    node.connect(filter).connect(gain).connect(panner).connect(channels[channel])
    node.start(0,type==='noise'?Math.random():0)
    return {node,gain:gain.gain,freq:type==='noise'?filter.frequency:node.frequency}
  }
  function start() {
    if(!window.AudioContext) return
    if(!ctx) {
      ctx=new AudioContext()
      master=ctx.createGain()
      master.connect(ctx.destination)
      for(const el of settings.slice(1)) {
        channels[el.id]=ctx.createGain()
        channels[el.id].connect(master)
      }
      mix()
      noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
      const data=noise.getChannelData(0)
      for(let i=0;i<data.length;i++) data[i]=2*Math.random()-1
      hum=source('triangle','motorSound')
      left=source('noise','touchSound',-.65)
      right=source('noise','touchSound',.65)
      scrape=source('noise','touchSound')
      air=source('noise','roomSound')
    }
    if(ctx.state==='suspended') ctx.resume().catch(()=>{})
  }
  for(const event of ['pointerdown','keydown','touchend']) addEventListener(event,start)
  function silence() {
    if(!ctx) return
    for(const voice of [hum,left,right,scrape,air]) {
      voice.gain.cancelScheduledValues(ctx.currentTime)
      voice.gain.value=0
    }
  }
  addEventListener('blur',()=>{away=true;silence();mix()})
  addEventListener('focus',()=>{away=false;mix()})
  addEventListener('gamepaddisconnected',silence)
  document.addEventListener('visibilitychange',()=>{
    away=document.hidden || !document.hasFocus()
    if(away) silence()
    mix()
  })
  function hit(type,hz,level,decay,pan=0,channel='touchSound',end=hz) {
    if(!ctx || ctx.state!=='running' || away || ui.muted.checked) return
    const v=source(type,channel,pan),t=ctx.currentTime
    v.freq.setValueAtTime(hz,t)
    v.freq.exponentialRampToValueAtTime(end,t+decay*.55)
    v.gain.setValueAtTime(0,t)
    v.gain.linearRampToValueAtTime(level,t+.006)
    v.gain.exponentialRampToValueAtTime(.0001,t+decay)
    v.node.stop(t+decay+.01)
  }
  function play(v,hz,volume) {
    const t=ctx.currentTime
    v.freq.setTargetAtTime(hz,t,.035)
    v.gain.setTargetAtTime(volume,t,.025)
  }
  return {
    splash(pan=0) {
      hit('noise',1300,.28,.36,pan,'touchSound',380)
      hit('sine',410,.12,.18,pan,'touchSound',930)
    },
    tap(c,finish) {
      const {hz,decay}=resonance(c.actualHeight*c.scale,c.section[70][0]*c.scale,finish.crack!=null)
      hit('noise',3100,.13,.045)
      hit('sine',hz,.24,decay)
      hit('sine',hz*2.62,.08,decay*.65)
      hit('sine',hz*4.13,.035,decay*.34)
    },
    frame({rpm,contacts,tool,pressure,phase,motion,water}) {
      if(!ctx || ctx.state!=='running' || away) return
      const t=ctx.currentTime,spin=Math.sqrt(rpm/45)
      play(hum,44+rpm*.84,.064*Math.min(1.3,spin))
      for(const [voice,hand] of [[left,contacts?.left],[right,contacts?.right]]) {
        const wet=hand?.moisture ?? 0,p=hand?.pressure ?? 0
        const wobble=.5+.5*Math.sin(t*(14+6*spin)+voice.freq.value*.001)
        play(voice,240+180*spin+wet*230*wobble+1900*(1-wet)**2,
          p*(.19+.14*wet)*(.65+.35*wobble)*Math.min(1.35,spin+.35*motion))
      }
      const trim=tool==='Trim'
      play(scrape,water?650:trim?1650:2550,water?.16:trim||['Carve','Chatter','Sgraffito'].includes(tool)?pressure*(.11+.06*spin):0)
      const cooling=phase==='Cooling'
      play(air,310,phase&&!cooling?.12:0)
      if(t>nextTick && (phase || trim&&pressure)) {
        nextTick=t+(phase?(cooling?.7:.2):.09)*(.5+Math.random())
        if(cooling) hit('sine',1200+400*Math.random(),.05,.14,0,'roomSound')
        else hit('noise',phase?2200:950,phase?.17:.15*pressure,.065,0,phase?'roomSound':'touchSound')
      }
    }
  }
}
