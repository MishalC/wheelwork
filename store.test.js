import {test} from 'node:test'
import assert from 'node:assert/strict'
import {potStore,prefix} from './store.js'
import {readBackup,writeBackup} from './backup.js'
import {resume,snapshot,untouched} from './autosave.js'
import {Throwing} from './throwing.js'
import {Clay} from './clay.js'
import {Kiln} from './kiln.js'
import {pack} from './updates.js'
import {splitBody} from './split.js'
import {deliver,named} from './export.js'

// The small part of IndexedDB the store uses. Changes land only when the
// transaction completes, and `full` makes every write run out of room.
function fakeDatabase(rule={}) {
  const tables={pots:new Map(),wheel:new Map()}
  const factory={tables,opened:0,open() {
    const request={}
    queueMicrotask(()=>{
      factory.opened++
      request.result={close() {},transaction(name) {
        if(rule.dropped) { rule.dropped=false;throw new DOMException('closing','InvalidStateError') }
        const draft=new Map(tables[name]), tx={}
        let waiting=0,failed=null
        const settle=()=>setImmediate(()=>{
          if(waiting || tx.over) return
          tx.over=true
          if(failed) { tx.error=failed;tx.onabort?.() } else { tables[name]=draft;tx.oncomplete?.() }
        })
        const job=work=>{
          const r={}
          waiting++
          queueMicrotask(()=>{
            try { r.result=work();r.onsuccess?.() } catch(error) { failed=r.error=error;r.onerror?.() }
            waiting--
            settle()
          })
          return r
        }
        const write=(text,id)=>{ if(rule.full) throw new DOMException('full','QuotaExceededError');draft.set(id,text);return id }
        tx.objectStore=()=>({
          get:id=>job(()=>draft.get(id)),getKey:id=>job(()=>draft.has(id) ? id : undefined),
          getAll:()=>job(()=>[...draft.values()]),getAllKeys:()=>job(()=>[...draft.keys()]),
          put:(text,id)=>job(()=>write(text,id)),delete:id=>job(()=>{ draft.delete(id) }),
          add:(text,id)=>job(()=>{ if(draft.has(id)) throw new DOMException('taken','ConstraintError');return write(text,id) })
        })
        return tx
      }}
      request.onsuccess()
    })
    return request
  }}
  return factory
}
function fakeLocal(limit=Infinity) {
  const values={}
  return Object.defineProperties(values,Object.fromEntries(Object.entries({
    getItem:id=>values[id] ?? null,
    setItem(id,text) { if(text.length>limit) throw new DOMException('full','QuotaExceededError');values[id]=text },
    removeItem(id) { delete values[id] }
  }).map(([k,value])=>[k,{value}])))
}
const picture='data:image/jpeg;base64,AAAA'
const bodies={Basalt:'#382b1d',Terracotta:'#d2644b'}
const pot=(name='Pot')=>({name,body:'Basalt',image:picture,clay:pack(Clay.blank('Vase'))})

test('pots from the old storage move across once, byte for byte',async()=>{
  const local=fakeLocal(), db=fakeDatabase()
  local.setItem(prefix+'1000',JSON.stringify(pot('First')))
  local.setItem(prefix+'1001-0',JSON.stringify(pot('Lower')))
  local.setItem('wheelwork.clay','55')
  const before={...local}
  const store=potStore(db,local)
  const rows=await store.all()
  assert.deepEqual(rows.map(([id])=>id),[prefix+'1001-0',prefix+'1000'])
  for(const [id,text] of rows) assert.equal(text,before[id])
  assert.deepEqual({...local},{'wheelwork.clay':'55'})
  await store.remove(prefix+'1000')
  assert.equal((await store.all()).length,1)
})
test('a failed move leaves every old pot in place and on the shelf',async()=>{
  const local=fakeLocal()
  local.setItem(prefix+'1000',JSON.stringify(pot()))
  const store=potStore(fakeDatabase({full:true}),local)
  assert.equal((await store.all()).length,1)
  assert.ok(local.getItem(prefix+'1000'))
})
test('a split pot saves both halves or neither',async()=>{
  const rule={}, db=fakeDatabase(rule), store=potStore(db,fakeLocal())
  assert.equal((await store.add([pot('Lower'),pot('Upper')])).length,2)
  rule.full=true
  await assert.rejects(store.add([pot(),pot()]),{name:'QuotaExceededError'})
  assert.equal(db.tables.pots.size,2)
  const plain=fakeLocal(10), small=potStore(null,plain)
  await assert.rejects(small.add([pot()]),{name:'QuotaExceededError'})
  assert.deepEqual(Object.keys(plain),[])
})
test('a connection dropped while the tablet slept is reopened',async()=>{
  const rule={}, db=fakeDatabase(rule), store=potStore(db,fakeLocal())
  await store.add([pot()])
  rule.dropped=true
  await store.add([pot()])
  assert.equal(db.opened,2)
  assert.equal(db.tables.pots.size,2)
})
test('the pot on the wheel comes back after a refresh, uncut',()=>{
  const game=new Throwing()
  assert.ok(untouched(game))
  game.reset('Vase')
  Object.assign(game,{tool:'Brush',pattern:'Fine',pigment:'#e7a23e',sponge:.4})
  game.paintSample({},{angle:1,band:30,inside:false},.5,false)
  const original=game.clay
  game.clay=new Clay(original)
  game.clay.foot=game.clay.foot.map(()=>.05)
  const text=snapshot(game,{original},{body:'Basalt',angle:42})
  const next=new Throwing()
  const back=resume(next,text,bodies)
  assert.deepEqual(back,{body:'Basalt',angle:42,tool:'Brush',started:true})
  assert.deepEqual(pack(next.clay),JSON.parse(JSON.stringify(pack(original))))
  assert.equal(next.pattern,'Fine')
  assert.equal(next.sponge,.4)
})
test('a broken draft leaves a fresh lump',()=>{
  const game=new Throwing()
  for(const text of ['','{','{"clay":{}}',undefined]) assert.equal(resume(game,text,bodies),undefined)
  assert.ok(untouched(game))
})
test('a backup loads back exactly, skips pots already here, and reads a single rescued pot',()=>{
  const clay=Clay.blank('Vase'), kiln=new Kiln(clay,{program:'Standard',glaze:'Honey',coats:1,depth:.6,depths:[.6]})
  for(let i=0;i<400 && kiln.phase!=='Done';i++) kiln.advance(.18,['Drying','Heating'].includes(kiln.phase) ? .5 : 0,0)
  assert.equal(kiln.phase,'Done')
  const finish={program:'Standard',glaze:'Honey',coats:1,depth:.6,depths:[.6],peak:kiln.peak,crack:null}
  const fired=JSON.parse(JSON.stringify({...pot('Fired'),finish}))
  const plain=JSON.parse(JSON.stringify(pot()))
  const text=writeBackup([plain,fired])
  const read=readBackup(text,bodies)
  assert.deepEqual(JSON.parse(JSON.stringify(read.pots)),[plain,fired])
  assert.deepEqual(readBackup(text,bodies,[plain]),{pots:[read.pots[1]],known:1,broken:0})
  assert.equal(readBackup(JSON.stringify(plain),bodies).pots.length,1)
})
test('a backup file cannot bring in anything but checked pots',()=>{
  const bad=[{...pot(),image:'https://x.test/a.png'},{...pot(),body:'__proto__'},{...pot(),clay:{}},null,
    {...pot(),finish:{glaze:'constructor'}}]
  assert.deepEqual(readBackup(writeBackup(bad),bodies),{pots:[],known:0,broken:5})
  const extra=readBackup(writeBackup([{...pot(),script:'x'}]),bodies).pots[0]
  assert.equal(extra.script,undefined)
})
test('a half mounted on the wheel comes back still off center',()=>{
  const game=new Throwing(), whole=Clay.blank('Vase')
  game.mountSplit(splitBody(whole,whole.section[38][1])[0])
  const next=new Throwing()
  assert.ok(resume(next,snapshot(game,null,{body:'Basalt',angle:30}),bodies).started)
  assert.equal(next.clay.mountOffset,game.clay.mountOffset)
  assert.deepEqual(pack(next.clay),JSON.parse(JSON.stringify(pack(game.clay))))
})
test('export opens the share sheet, respects cancel, and downloads when sharing is refused',async t=>{
  const file=named('Pot · Basalt','usdz','x'), links=[]
  assert.equal(file.name,'Pot Basalt.usdz')
  const nav=fail=>({canShare:()=>true,share:async()=>{ if(fail) throw new DOMException('no',fail) }})
  globalThis.document={createElement:()=>{ const link={click() { links.push(link.download) }};return link }}
  t.after(()=>delete globalThis.document)
  t.mock.method(URL,'createObjectURL',()=>'blob:x')
  t.mock.timers.enable({apis:['setTimeout']})
  assert.equal(await deliver(file,true,nav()),'Shared')
  assert.equal(await deliver(file,true,nav('AbortError')),'')
  assert.deepEqual(links,[])
  await deliver(file,true,nav('NotAllowedError'))
  await deliver(file,false,nav())
  assert.deepEqual(links,['Pot Basalt.usdz','Pot Basalt.usdz'])
})
