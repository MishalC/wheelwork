// Saved pots and the pot in progress live in IndexedDB. Browsers cap
// localStorage at about 5 MB a site, which one heavily painted pot could fill.
export const prefix='wheelwork.piece.v1.'

const result=request=>new Promise((resolve,reject)=>{
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
})

function database(factory) {
  let opening
  function open() {
    opening ??= new Promise((resolve,reject)=>{
      const request=factory.open('bhoomi',1)
      request.onupgradeneeded=()=>{
        request.result.createObjectStore('pots')
        request.result.createObjectStore('wheel')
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
  async function attempt(table,mode,work) {
    const db=await open()
    const tx=db.transaction(table,mode,{durability:'strict'})
    const finished=new Promise((resolve,reject)=>{
      tx.oncomplete=resolve
      tx.onabort=tx.onerror=()=>reject(tx.error ?? Error('Storage stopped'))
    })
    finished.catch(()=>{})
    const value=await work(tx.objectStore(table))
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

  async function all() {
    const found=new Map()
    let failed
    if(run) {
      await move()
      try {
        const [ids,texts]=await run('pots','readonly',pots=>Promise.all([result(pots.getAllKeys()),result(pots.getAll())]))
        ids.forEach((id,i)=>found.set(id,texts[i]))
      } catch(error) { failed=error }
    }
    try { for(const id of older()) if(!found.has(id)) found.set(id,local.getItem(id)) }
    catch(error) { if(!run) throw error }
    if(failed && !found.size) throw failed
    return [...found].sort(([a],[b])=>a<b ? 1 : -1)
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

  async function remove(id) {
    if(run) await run('pots','readwrite',pots=>result(pots.delete(id)))
    try { local.removeItem(id) } catch {}
  }

  return {
    all,add,remove,
    wheel:async()=>run ? run('wheel','readonly',t=>result(t.get('current'))) : undefined,
    keepWheel:async text=>{ if(run) await run('wheel','readwrite',t=>result(t.put(text,'current'))) }
  }
}
