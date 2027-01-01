import { compare,target } from './target.js'
export const lessons={
  Pot:[
    'Pull a short, sturdy wall. Keep your fingers together so the base stays thick.',
    'Round the belly with R2 halfway up. Release before you reach the shoulder.',
    'Sweep L2 lightly around the top to tuck the rim inside the belly.'
  ],
  Vase:[
    'Lift a tall cylinder in light passes. Release at the rim and lower your hands before each new pull.',
    'Widen the lower third with R2. Keep the shoulder narrow so it supports the neck.',
    'Work L2 up the upper third to form a narrow neck. A tap of R2 at the lip gives a flare.'
  ],
  Plate:[
    'Skip the tall pull. Move up the open wall with gentle R2 pressure to spread it outward.',
    'Widen the upper half more than the base. Aim for a shallow slope and a broad rim.',
    'Use the rib lightly on the inside to smooth high spots. Leave a raised edge to hold food.'
  ],
  Teapot:[
    'Make a short wall with one gentle lift. Aim for a low center of gravity.',
    'At mid-height, widen with R2 for a round reservoir. Leave enough clay for the spout joint.',
    'Narrow the shoulder with L2. Keep the mouth level and wide enough for a lid.',
    'After saving, press L1 on the shelf. Shape a handle with the sticks and triggers. Press × and follow the scoring and slip prompts. Save the copy and repeat for a spout.',
    'Select the spouted copy and press L2. Center the lid, then widen its collar to 2–3 mm under the neck diameter. Give it about 10 mm depth. Save with ×.'
  ],
  Cup:[
    'Pull a short cylinder. Relax near the lip to keep it comfortable to drink from.',
    'Narrow with L2 or widen with R2 as you move. Match the rim width to the middle.',
    'Use a light rib pass to smooth the wall. For a mug, add a handle on the shelf with L1 before glazing.'
  ]
}

export function guide(c,type) {
  if (c.open<1) return [c.eccentricity && !c.open ? 'Center the lump':'Open the well',null]
  const diameter=i=>2*c.section[6+i][0]
  const mid=diameter(32),rim=diameter(64)
  if (type==='Plate') {
    if (mid<2.02) return ['Spread outward',lessons.Plate[0]]
    if (rim<2.42) return ['Flare the rim',lessons.Plate[1]]
  } else {
    const target={Cup:1.26,Pot:1.35,Teapot:1.32,Vase:1.86}[type]
    if (c.height<target) return ['Lift the wall',lessons[type][0]]
    if (type==='Cup') {
      if (Math.abs(mid-rim)>.1) return ['Straighten the cup',rim<mid?'Widen the rim gently with R2 to match the middle.':'Narrow the rim gently with L2 to match the middle.']
    } else {
      const belly=diameter(type==='Vase'?21:32)
      if (belly<1.94) return ['Round the belly',lessons[type][1]]
      if (rim>belly*(type==='Vase'?.66:.78)) return ['Shape the neck',lessons[type][2]]
    }
  }
  return ['Ready to finish',type==='Teapot'?'Cut and save. On the shelf add a handle and spout with L1, then throw the lid with L2.':'Smooth with the rib, then cut and save. On the shelf choose Glaze & fire.']
}

export function lessonBook(ui,start) {
  const names=Object.keys(lessons)
  let active,index=0
  const choose=i=>{
    index=(i+names.length)%names.length
    const name=names[index]
    ui.lessonType.value=name
    const steps=[
      'Center the spinning lump with equal L2 and R2 until it stops wobbling. Release both, then hold R2 to open a well.',
      name==='Plate' ? 'Keep the clay low. Move the left stick up or down to choose where to press.' :
        'Start low. Squeeze both triggers and lift the left stick together. Release, lower your hands and repeat only if needed.',
      ...lessons[name].slice(0,3),
      'Press ○ to cut. Lock the wire in the green zone with ×. Hold both triggers and pull down. Save the piece.',
      ...lessons[name].slice(3),
      'On the shelf press □. Choose a glaze, press ×, then move down into the bath and up to lift out. Press □ to fire. Follow the green zone and let it cool.',
      ...(name==='Teapot'?['Check the fired collar clearance. Press R2 on the fired copy and tip right slowly to see when the lid slips.']:[])
    ]
    ui.lessonSteps.replaceChildren(...steps.map(text=>Object.assign(document.createElement('li'),{textContent:text})))
    ui.lessonSteps.scrollTop=0
  }
  names.forEach(name=>ui.lessonType.add(new Option(name,name)))
  ui.lessonType.onchange=()=>choose(ui.lessonType.selectedIndex)
  ui.learn.onclick=()=>{
    choose(active?names.indexOf(active):index)
    ui.endLesson.hidden=!active
    ui.book.showModal()
  }
  ui.startLesson.onclick=()=>{
    active=names[index]
    start()
    ui.book.close()
  }
  ui.endLesson.onclick=()=>{active=null;ui.book.close()}
  return {
    shortcuts(tap) {
      if (tap(3)) ui.showTarget.click()
      else if (tap(1)) ui.book.close()
      else if (tap(2)) ui.endLesson.click()
      else if (tap(0)) ui.startLesson.click()
      else if (tap(14)||tap(15)) choose(index+(tap(14)?-1:1))
      else if (tap(12)||tap(13)) ui.lessonSteps.scrollBy(0,tap(12)?-120:120)
    },
    overlay(c) {
      if (!active || !ui.showTarget.checked || c.form!=='Lump' || c.fixedSection || c.failure) return null
      const match=c.open===1 ? compare(c,active) : null
      return {type:active,match,height:(match ?? target(active)).height*c.scale}
    },
    update(game,pad,touch,paired,overlay) {
      const c=game.clay
      if (!active || c.form!=='Lump' || c.fixedSection || c.failure || game.tool!=='Hands' ||
          game.risk>1 || game.stress>.5 || !game.wheel.target || c.water>.66 || game.moisture<.16 ||
          c.open===1 && c.contact.gauge*c.scale<.05) return
      let [title,hint]=guide(c,active)
      const match=overlay?.match
      if (match) {
        const {action,score}=match
        ui.stage.textContent=active+' · '+score+'% match'
        if (action==='Above target') {
          title='Above target'
          hint='You can keep this taller form or undo your last pull to get closer.'
        } else if (action==='Pull up') {
          title='Lift the wall'
          hint='Release at the rim. Start low for another gentle pass.'
        } else if (action!=='Close fit') {
          title=action
          const force=match.worst>0?'R2':'L2'
          hint=paired && pad ? 'Move both guides to the arrow. Hold '+(force==='R2'?'L1 + L2':'R1 + R2')+' gently while moving.' :
            'Move to the arrow without pressure. Shape gently with '+force+' while moving.'
        } else {
          title='Ready to finish'
          hint='The outline is close. Smooth with the rib, then cut and save.'
        }
      }
      if (!match) ui.stage.textContent=active+' lesson'
      ui.title.textContent=title
      if (!hint || paired && game.hands && Math.abs(game.hands.inside-game.hands.outside)>.12) return
      let line=hint
      if (title==='Lift the wall') line=paired && pad ? 'Hold L1 + R1 and squeeze both triggers. Lift both sticks together.' :
        touch ? 'Drag upward from low on the wall. Release at the rim. '+hint :
        'L2 + R2 and left stick ↑. '+hint
      if (!pad) line=line.replaceAll('L2 + R2 and left stick ↑','Hold A + D + W')
        .replaceAll('R2',touch?'an outward drag':'D').replaceAll('L2',touch?'an inward drag':'A').replaceAll('L1','Handle / spout')
      if(title==='Ready to finish' && active==='Teapot' && !pad) line='Cut and save. Add a handle and spout on the shelf, then choose Throw lid.'
      ui.hint.textContent=line
    }
  }
}
