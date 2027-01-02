import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fakeDatabase} from './store-fake.js'
import {potStore,prefix} from './store.js'
import {remotePots,syncPots} from './sync.js'
import {summary} from './account.js'

// The account's side, kept by player like the real table.
function account() {
  const rows=new Map()
  return {rows,
    list:async()=>[...rows].map(([id,data])=>({id,deleted_at:data===null ? 'now' : null})),
    text:async id=>rows.get(id),add:async(id,data)=>{ rows.set(id,data) },
    remove:async id=>{ if(rows.has(id)) rows.set(id,null) }}
}
const device=()=>potStore(fakeDatabase(),{})
const names=async(store,who)=>(await store.all(who)).map(([,text])=>JSON.parse(text).name).sort()

test('pots reach a second device, and a removal follows them',async()=>{
  const cloud=account(), ipad=device(), laptop=device()
  const [first]=await ipad.add([{name:'Vase'}])
  await laptop.add([{name:'Bowl'}])
  assert.equal((await syncPots(ipad.sync,cloud,'me')).sent,1)
  const met=await syncPots(laptop.sync,cloud,'me')
  assert.deepEqual([met.sent,met.received],[1,1])
  await syncPots(ipad.sync,cloud,'me')
  assert.deepEqual(await names(ipad),['Bowl','Vase'])
  await ipad.remove(first,'me')
  await syncPots(ipad.sync,cloud,'me')
  assert.equal(cloud.rows.get(first),null)
  assert.equal((await syncPots(laptop.sync,cloud,'me')).removed,1)
  assert.deepEqual(await names(laptop),['Bowl'])
  assert.deepEqual(await syncPots(ipad.sync,cloud,'me'),{sent:0,received:0,removed:0,tooBig:0,full:false})
})
test('two people sharing one iPad keep separate shelves',async()=>{
  const hers=account(), his=account(), ipad=device()
  const [id]=await ipad.add([{name:'Hers'}])
  await syncPots(ipad.sync,hers,'her')
  await syncPots(ipad.sync,his,'him')
  assert.equal(his.rows.size,0)
  assert.deepEqual(await names(ipad,'him'),[])
  assert.deepEqual(await names(ipad,'her'),['Hers'])
  assert.deepEqual(await names(ipad),['Hers'])
  // Clearing it from the device while signed out leaves it in her account.
  await ipad.remove(id)
  await syncPots(ipad.sync,hers,'her')
  assert.deepEqual(await names(ipad,'her'),['Hers'])
})
test('a lost connection loses nothing and the next sync finishes the job',async()=>{
  const cloud=account(), ipad=device()
  const ids=await ipad.add([{name:'A'},{name:'B'},{name:'C'}])
  let left=1
  const flaky={...cloud,add:async(...row)=>{ if(!left--) throw Error('offline');await cloud.add(...row) }}
  await assert.rejects(syncPots(ipad.sync,flaky,'me'),/offline/)
  assert.deepEqual(await names(ipad),['A','B','C'])
  await ipad.remove(ids[0],'me')
  await syncPots(ipad.sync,cloud,'me')
  assert.deepEqual([...cloud.rows.values()].filter(Boolean).length,2)
  assert.deepEqual(await names(ipad,'me'),['B','C'])
})
test('a pot removed while it downloads or uploads stays removed',async()=>{
  const cloud=account(), ipad=device(), laptop=device()
  const [id]=await laptop.add([{name:'Vase'}])
  await syncPots(laptop.sync,cloud,'me')
  await syncPots(ipad.sync,cloud,'me')
  await ipad.remove(id,'me')
  assert.equal(await ipad.sync.receive(id,'{"name":"Vase"}','me'),false)
  const [next]=await ipad.add([{name:'Cup'}])
  const slow={...cloud,add:async(...row)=>{ await cloud.add(...row);await ipad.remove(row[0],'me') }}
  await syncPots(ipad.sync,slow,'me')
  await syncPots(ipad.sync,cloud,'me')
  assert.equal(cloud.rows.get(next),null)
  assert.deepEqual(await names(ipad,'me'),[])
})
test('a full account or an oversized pot stays safe on the device',async()=>{
  const cloud=account(), ipad=device()
  await ipad.add([{name:'Huge',clay:{},note:'x'.repeat(3.1e6)},{name:'Small'}])
  const done=await syncPots(ipad.sync,cloud,'me')
  assert.deepEqual([done.sent,done.tooBig],[1,1])
  await ipad.add([{name:'More'}])
  const full=await syncPots(ipad.sync,{...cloud,add:async()=>{ throw Error('shelf_full') }},'me')
  assert.ok(full.full)
  assert.deepEqual(await names(ipad,'me'),['Huge','More','Small'])
  assert.match(summary(full,3),/^ ?Your account is full/)
})
test('an old, heavily painted pot is joined up so it fits',async()=>{
  const cloud=account(), ipad=device(), ink=[]
  for(let i=0,a=.3;i<20000;i++,a+=.0125) { const x=a-Math.floor(a);ink.push([0,x,30,x+.0125,30,'Band',.6180339887,'#e7a23e']) }
  const [id]=await ipad.add([{name:'Bands',clay:{ink}}])
  await syncPots(ipad.sync,cloud,'me')
  assert.ok(cloud.rows.get(id).length<30000)
})
test('deleting the account leaves its pots on the device, free to go to the next one',async()=>{
  const cloud=account(), ipad=device()
  await ipad.add([{name:'Vase'}])
  await syncPots(ipad.sync,cloud,'me')
  await ipad.sync.release('me')
  const next=account()
  assert.equal((await syncPots(ipad.sync,next,'new me')).sent,1)
})
test('requests carry the player’s token, name the pot exactly, and pass errors on',async()=>{
  const seen=[]
  const reply=(body,status=200)=>new Response(body===undefined ? null : JSON.stringify(body),{status})
  const answers=[reply(Array.from({length:1000},(_,i)=>({id:i,deleted_at:null}))),reply([{id:'x',deleted_at:null}]),reply([]),reply(undefined,201),reply({message:'shelf_full'},400)]
  const remote=remotePots('https://db.test','public-key',async()=>'token',async(url,options)=>{ seen.push([url,options]);return answers.shift() })
  assert.equal((await remote.list()).length,1001)
  assert.match(seen[1][0],/offset=1000$/)
  await remote.add(prefix+'1','{}')
  assert.equal(seen[3][1].headers.Authorization,'Bearer token')
  assert.deepEqual(JSON.parse(seen[3][1].body),{id:prefix+'1',data:'{}',deleted_at:null})
  await assert.rejects(remote.add(prefix+'2','{}'),{message:'shelf_full',status:400})
})
