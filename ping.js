// Runs on Cloudflare every 6 hours. Supabase pauses a free project that gets
// little use for a week, which would stop players from signing in.
const url='https://dhzxlhtizxbzptdjlcmi.supabase.co/rest/v1/rpc/ping'
const key='sb_publishable_gXP03liF6qDxPafv3S42nQ_JVeGSFQz'
export default {
  fetch:()=>new Response('Not found',{status:404}),
  async scheduled() {
    const response=await fetch(url,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}'})
    if(!response.ok) throw Error('Supabase check-in failed with status '+response.status)
  }
}
