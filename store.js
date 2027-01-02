// Saved pots and the pot in progress live in IndexedDB. Browsers cap
// localStorage at about 5 MB a site, which one heavily painted pot could fill.
export const prefix='wheelwork.piece.v1.'

const result=request=>new Promise((resolve,reject)=>{
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
})

const tables=['pots','wheel','cloud']

function database(factory) {
  let opening
  function open() {
    opening ??= new Promise((resolve,reject)=>{
      const request=factory.open('bhoomi',2)
      request.onupgradeneeded=()=>{
        const db=request.result
        // `cloud` notes which account holds each pot, and removals still to send.
        for(const name of tables) if(!db.objectStoreNames.contains(name)) db.createObjectStore(name)
      }
      request.onerror=()=>reject(request.error)
      request.onsuccess=()=>{
        const db=request.result
        db.onclose=()=>{ opening=null }
        db.onversionchange=()=>{ db.close();opening=null }
        resolve(db)
      }
    }).catch(error=>{ opening=null;throw error })
    return opening
  }
  async function attempt(names,mode,work) {
    const db=await open()
    const tx=db.transaction(names,mode,{durability:'strict'})
    const finished=new Promise((resolve,reject)=>{
      tx.oncomplete=resolve
      tx.onabort=tx.onerror=()=>reject(tx.error ?? Error('Storage stopped'))
    })
    finished.catch(()=>{})
    const value=await work(...[names].flat().map(name=>tx.objectStore(name)))
    // A pot counts as saved only once the whole transaction is on disk.
    await finished
    return value
  }
  return async (...job)=>{
    try { return await attempt(...job) }
    catch(error) {
      // Safari drops the connection when an iPad app sleeps. Reopen once.
      if(!['InvalidStateError','UnknownError'].includes(error?.name)) throw error
      opening=null
      return attempt(...job)
    }
  }
}

export function potStore(factory=globalThis.indexedDB,local=globalThis.localStorage) {
  const run=factory && database(factory)
  let last=0,asked=false
  const older=()=>Object.keys(local).filter(id=>id.startsWith(prefix))

  // Earlier versions kept pots in localStorage. Let go of each old copy only
  // after reading the identical pot back from its new place.
  async function move() {
    let ids=[]
    try { ids=older() } catch { return }
    for(const id of ids) {
      try {
        const text=local.getItem(id)
        await run('pots','readwrite',async pots=>{
          if(await result(pots.getKey(id))===undefined) await result(pots.add(text,id))
        })
        if(await run('pots','readonly',pots=>result(pots.get(id)))===text) local.removeItem(id)
      } catch { /* The old copy stays where it is and is still listed below. */ }
    }
  }

  // With an account, leave out pots that belong to someone else's.
  async function all(account) {
    const found=new Map()
    let failed
    if(run) {
      await move()
      try {
        const [ids,texts,owners]=await run(['pots','cloud'],'readonly',(pots,cloud)=>
          Promise.all([result(pots.getAllKeys()),result(pots.getAll()),notes(cloud)]))
        ids.forEach((id,i)=>{
          const owner=owners.get(id)?.owner
          if(!account || !owner || owner===account) found.set(id,texts[i])
        })
      } catch(error) { failed=error }
    }
    try { for(const id of older()) if(!found.has(id)) found.set(id,local.getItem(id)) }
    catch(error) { if(!run) throw error }
    if(failed && !found.size) throw failed
    return [...found].sort(([a],[b])=>a<b ? 1 : -1)
  }
  const notes=async cloud=>{
    const [ids,values]=await Promise.all([result(cloud.getAllKeys()),result(cloud.getAll())])
    return new Map(ids.map((id,i)=>[id,values[i]]))
  }

  // Every item in one call is saved, or none of them is.
  async function add(items) {
    last=Math.max(Date.now(),last+1)
    const rows=items.map((item,i)=>[prefix+last+(items.length>1 ? '-'+String(i).padStart(3,'0') : ''),JSON.stringify(item)])
    if(run) await run('pots','readwrite',pots=>Promise.all(rows.map(([id,text])=>result(pots.add(text,id)))))
    else {
      const written=[]
      try { for(const [id,text] of rows) { local.setItem(id,text);written.push(id) } }
      catch(error) { for(const id of written) local.removeItem(id);throw error }
    }
    // Ask the browser not to clear this site when the device runs low on space.
    if(!asked) { asked=true;globalThis.navigator?.storage?.persist?.().catch(()=>{}) }
    return rows.map(([id])=>id)
  }

  // Signed in, a removal also goes to the account, now or once back online.
  // Signed out, it only clears this device.
  async function remove(id,account) {
    if(run) await run(['pots','cloud'],'readwrite',async(pots,cloud)=>{
      const owner=(await result(cloud.get(id)))?.owner
      await result(pots.delete(id))
      if(account && (!owner || owner===account)) await result(cloud.put({owner:account,gone:true},id))
      else await result(cloud.delete(id))
    })
    try { local.removeItem(id) } catch {}
  }

  const change=work=>run(['pots','cloud'],'readwrite',work)
  // What syncing needs. Each step checks again inside its own transaction,
  // because the player can remove a pot while a copy is on its way.
  const sync=run && {
    async state() {
      await move()
      return run(['pots','cloud'],'readonly',async(pots,cloud)=>{
        const [ids,known]=await Promise.all([result(pots.getAllKeys()),notes(cloud)])
        return {ids,known}
      })
    },
    text:id=>run('pots','readonly',pots=>result(pots.get(id))),
    claim:(id,owner)=>change(async(pots,cloud)=>{
      if(await result(pots.getKey(id))!==undefined) await result(cloud.put({owner},id))
    }),
    receive:(id,text,owner)=>change(async(pots,cloud)=>{
      if((await result(cloud.get(id)))?.gone || await result(pots.getKey(id))!==undefined) return false
      await result(pots.add(text,id))
      await result(cloud.put({owner},id))
      return true
    }),
    drop:id=>change(async(pots,cloud)=>{ await result(pots.delete(id));await result(cloud.delete(id)) }),
    settled:id=>change(async(pots,cloud)=>{ if((await result(cloud.get(id)))?.gone) await result(cloud.delete(id)) }),
    release:owner=>change(async(pots,cloud)=>{
      for(const [id,note] of await notes(cloud)) if(note.owner===owner) await result(cloud.delete(id))
    })
  }

  return {
    all,add,remove,sync,
    wheel:async()=>run ? run('wheel','readonly',t=>result(t.get('current'))) : undefined,
    keepWheel:async text=>{ if(run) await run('wheel','readwrite',t=>result(t.put(text,'current'))) }
  }
}
