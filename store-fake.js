// For tests: the small part of IndexedDB the store uses. Changes land only when
// the transaction completes, and `full` makes every write run out of room.
export function fakeDatabase(rule={}) {
  const tables={}
  const factory={tables,opened:0,open() {
    const request={}
    queueMicrotask(()=>{
      factory.opened++
      const db=request.result={close() {},objectStoreNames:{contains:name=>name in tables},
        createObjectStore(name) { tables[name]=new Map() },transaction(names) {
        if(rule.dropped) { rule.dropped=false;throw new DOMException('closing','InvalidStateError') }
        const drafts=Object.fromEntries([names].flat().map(name=>[name,new Map(tables[name])])), tx={}
        let waiting=0,failed=null
        const settle=()=>setImmediate(()=>{
          if(waiting || tx.over) return
          tx.over=true
          if(failed) { tx.error=failed;tx.onabort?.() } else { Object.assign(tables,drafts);tx.oncomplete?.() }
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
        tx.objectStore=name=>{
          const draft=drafts[name]
          const write=(value,id)=>{ if(rule.full) throw new DOMException('full','QuotaExceededError');draft.set(id,structuredClone(value));return id }
          return {
            get:id=>job(()=>draft.get(id)),getKey:id=>job(()=>draft.has(id) ? id : undefined),
            getAll:()=>job(()=>[...draft.values()]),getAllKeys:()=>job(()=>[...draft.keys()]),
            put:(value,id)=>job(()=>write(value,id)),delete:id=>job(()=>{ draft.delete(id) }),
            add:(value,id)=>job(()=>{ if(draft.has(id)) throw new DOMException('taken','ConstraintError');return write(value,id) })
          }
        }
        return tx
      }}
      if(!('cloud' in tables)) request.onupgradeneeded()
      request.onsuccess()
    })
    return request
  }}
  return factory
}
