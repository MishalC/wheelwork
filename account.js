import {AuthClient} from '@supabase/auth-js'
import {remotePots,syncPots} from './sync.js'

// Both values are public by design. The database rules protect the pots.
const url='https://dhzxlhtizxbzptdjlcmi.supabase.co'
const key='sb_publishable_gXP03liF6qDxPafv3S42nQ_JVeGSFQz'
const storageKey='bhoomi.account.v1'
const count=n=>n+(n===1 ? ' pot' : ' pots')

export function summary({sent,received,removed,tooBig,full},total) {
  const moved=[sent && count(sent)+' saved to your account',received && count(received)+' added from your account',
    removed && count(removed)+' removed on another device'].filter(Boolean).join(', ')
  const problems=(full ? ' Your account is full, so newer pots stay on this device only.' : '')+
    (tooBig ? ' '+count(tooBig)+' too large for the account. Use Back up all to keep a copy.' : '')
  if(problems) return ((moved && moved[0].toUpperCase()+moved.slice(1)+'.')+problems).trim()
  if(moved) return moved[0].toUpperCase()+moved.slice(1)+'.'
  return total>1 ? 'All '+count(total)+' are in your account.' : total ? 'Your pot is in your account.' : 'Pots you save will go to your account.'
}

export function account(ui,store,{leaving,changed}) {
  const allowed=!!store.sync && location.protocol!=='file:'
  for(const button of [ui.accountHome,ui.accountShelf]) {
    button.hidden=!allowed
    button.onclick=()=>open()
  }
  if(!allowed) return {id:()=>undefined,soon() {}}

  let auth,user=null,running=null,again=false,timer,known
  // The last player here, known even while offline or still connecting.
  try { known=JSON.parse(localStorage.getItem(storageKey))?.user?.id } catch {}
  const note=text=>{ ui.accountStatus.textContent=text }
  function show() {
    const name=user?.email ?? ''
    ui.accountTitle.textContent=user ? 'Your account' : 'Keep your pots safe'
    ui.accountText.textContent=user ? 'Signed in as '+name+'. Your shelf is saved to this account and opens on every device where you sign in.' :
      'Sign in to save your shelf to an account and open it on any device. You can keep playing without one.'
    ui.signIn.hidden=!!user
    ui.signedIn.hidden=!user
    ui.accountHome.textContent=user ? 'Signed in · '+name : 'Sign in to save your pots'
    ui.accountShelf.textContent=user ? 'Account' : 'Sign in'
  }
  function client() {
    if(auth) return auth
    auth=new AuthClient({url:url+'/auth/v1',headers:{apikey:key},storageKey,flowType:'pkce',
      detectSessionInUrl:true,persistSession:true,autoRefreshToken:true})
    auth.onAuthStateChange((event,session)=>{
      const before=user?.id
      user=session?.user ?? null
      if(user) known=user.id
      else if(event==='SIGNED_OUT') known=undefined
      show()
      // The library is still busy inside this callback, so start work after it.
      if(user && user.id!==before) setTimeout(()=>{ changed();sync() })
      else if(!user && before) setTimeout(changed)
    })
    return auth
  }
  const remote=remotePots(url,key,async()=>{
    const {data,error}=await client().getSession()
    if(!data.session) throw error ?? Object.assign(Error('Signed out'),{status:401})
    return data.session.access_token
  })

  function sync() {
    clearTimeout(timer)
    if(!user) return
    if(running) { again=true;return running }
    const id=user.id
    running=(async()=>{
      note('Saving your shelf…')
      try {
        const done=await syncPots(store.sync,remote,id)
        if(user?.id!==id) return
        const {ids,known}=await store.sync.state()
        const hidden=ids.filter(pot=>{ const owner=known.get(pot)?.owner;return owner && owner!==id }).length
        note(summary(done,ids.length-hidden)+(hidden ? ' '+count(hidden)+' from another account '+(hidden===1 ? 'is' : 'are')+' hidden.' : ''))
        if(done.received || done.removed) changed()
      } catch(error) {
        if(user?.id===id) note(error.status===401 ? 'Please sign in again. Your pots are safe on this device.' :
          'Could not reach your account. Your pots are safe on this device and will be saved there later.')
      }
    })().finally(()=>{
      running=null
      if(again) { again=false;sync() }
    })
    return running
  }
  const soon=()=>{ clearTimeout(timer);timer=setTimeout(sync,600) }

  function open() {
    show()
    if(!user) note('')
    ui.account.showModal()
    if(user) sync()
  }
  ui.signIn.onclick=async()=>{
    ui.signIn.disabled=true
    note('Opening Google…')
    try {
      await leaving()
      const {error}=await client().signInWithOAuth({provider:'google',
        options:{redirectTo:location.origin+location.pathname,queryParams:{prompt:'select_account'}}})
      if(error) throw error
    } catch { note('Sign-in could not start. Check your connection and try again.') }
    ui.signIn.disabled=false
  }
  ui.signOut.onclick=async()=>{
    note('Signed out. Your pots are still on this device.')
    await client().signOut({scope:'local'})
  }
  ui.deleteAccount.onclick=async()=>{
    if(!user || !confirm('Delete your account and every pot saved in it? This cannot be undone. Pots on this device stay here.')) return
    const id=user.id
    note('Deleting your account…')
    try {
      await running
      await remote.deleteAccount()
    } catch { note('Your account could not be deleted. Nothing was changed.');return }
    await store.sync.release(id)
    await client().signOut({scope:'local'})
    note('Your account and the pots in it are deleted. Pots on this device are still here.')
  }

  show()
  const query=new URLSearchParams(location.search), returned=query.has('code') || query.has('error')
  if(returned || known) client().initialize().then(async()=>{
    if(!returned) return
    const {data}=await client().getSession()
    if(!ui.account.open) ui.account.showModal()
    if(!data.session) {
      note('Sign-in did not finish. Please try again.')
      for(const name of ['code','error','error_code','error_description','state']) query.delete(name)
      history.replaceState(history.state,'',location.pathname+(query.size ? '?'+query : ''))
    }
  })
  addEventListener('online',()=>sync())
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) sync() })
  return {id:()=>known,soon}
}
