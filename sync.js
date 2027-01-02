import {joinInk} from './ink.js'

const most=3e6
const bytes=text=>new TextEncoder().encode(text).length
function smaller(text) {
  if(bytes(text)<1e6) return text
  const item=JSON.parse(text)
  if(item.clay?.ink) item.clay.ink=joinInk(item.clay.ink)
  return JSON.stringify(item)
}

// Make the account and this device hold the same pots. Pots never change once
// they are on a shelf, so this only adds and removes whole pots. Every step can
// stop halfway and carry on next time.
export async function syncPots(local,remote,account) {
  const done={sent:0,received:0,removed:0,tooBig:0,full:false}
  for(const [id,note] of (await local.state()).known) if(note.gone && note.owner===account) {
    await remote.remove(id)
    await local.settled(id)
  }
  const cloud=new Map((await remote.list()).map(({id,deleted_at})=>[id,!deleted_at]))
  const {ids,known}=await local.state()
  for(const id of ids) {
    const owner=known.get(id)?.owner
    if(owner && owner!==account) continue
    // Removed on another device.
    if(owner && cloud.get(id)===false) { await local.drop(id);done.removed++;continue }
    if(cloud.get(id)!==true) {
      if(done.full) continue
      const text=await local.text(id)
      if(text===undefined) continue
      const copy=smaller(text)
      if(bytes(copy)>most) { done.tooBig++;continue }
      try { await remote.add(id,copy) }
      catch(error) { if(error.message!=='shelf_full') throw error;done.full=true;continue }
      done.sent++
    }
    if(!owner) await local.claim(id,account)
  }
  const here=new Set(ids)
  for(const [id,live] of cloud) if(live && !here.has(id) && !known.get(id)?.gone) {
    const text=await remote.text(id)
    if(text!=null && await local.receive(id,text,account)) done.received++
  }
  return done
}

// The few calls the game makes to Supabase. Database rules, not this code,
// keep players out of each other's pots.
export function remotePots(url,key,token,request=(...args)=>fetch(...args)) {
  async function call(path,{method='GET',body,prefer}={}) {
    const headers={apikey:key,Authorization:'Bearer '+await token()}
    if(body) headers['Content-Type']='application/json'
    if(prefer) headers.Prefer=prefer
    const response=await request(url+'/rest/v1/'+path,{method,headers,body:body && JSON.stringify(body)})
    if(!response.ok) {
      const error=await response.json().catch(()=>({}))
      throw Object.assign(Error(error.message || 'Request failed'),{status:response.status})
    }
    return method==='GET' ? response.json() : undefined
  }
  const one=id=>'id=eq.'+encodeURIComponent(id)
  return {
    async list() {
      const rows=[]
      for(let page;page?.length!==0;rows.push(...page))
        page=await call('pots?select=id,deleted_at&order=id&limit=1000&offset='+rows.length)
      return rows
    },
    text:async id=>(await call('pots?select=data&'+one(id)))[0]?.data,
    add:(id,data)=>call('pots?on_conflict=user_id,id',{method:'POST',body:{id,data,deleted_at:null},prefer:'resolution=merge-duplicates,return=minimal'}),
    remove:id=>call('pots?'+one(id),{method:'PATCH',body:{data:null,deleted_at:new Date().toISOString()},prefer:'return=minimal'}),
    deleteAccount:()=>call('rpc/delete_account',{method:'POST',body:{}})
  }
}
