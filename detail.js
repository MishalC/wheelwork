// Reassign the right stick only after coast-down, never during throwing.
export const detailMode = game => game.tool==='Brush' && game.clay.open===1 &&
  !game.clay.failure && !game.wheel.target && !game.wheel.rpm

export function detailInput(zoom,stick,keys,dt,reset=false) {
  const push=stick.rise || Number(keys.has('Equal'))-Number(keys.has('Minus'))
  const turn=stick.speed || Number(keys.has('KeyL'))-Number(keys.has('KeyJ'))
  const next=reset ? 1 : Math.min(4,Math.max(1,zoom*Math.exp(push*dt)))
  return {zoom:next, turn:Math.sign(turn)*turn*turn*2.4/next}
}
