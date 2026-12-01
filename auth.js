export const base='https://abtnfubfjeynblmvzisp.supabase.co';
const key='sb_publishable_p9SFT_wM1-_Db1w8xnfSMw_QDmPkuor';
const session=()=>JSON.parse(sessionStorage.getItem('bodega-session')||'null');
export const hasSession=()=>Boolean(session()?.access_token);
export function logout(){sessionStorage.removeItem('bodega-session');location.reload()}
async function token(grant,body){
 const r=await fetch(base+'/auth/v1/token?grant_type='+grant,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok)throw Error('Revisa el correo y la contraseña o vuelve a iniciar sesión.');
 const s=await r.json();sessionStorage.setItem('bodega-session',JSON.stringify(s));return s;
}
export async function sessionFetch(url,options={}){
 let s=session();if(!s)throw Error('Inicia sesión.');
 if(s.expires_at*1000<Date.now()+30000){try{s=await token('refresh_token',{refresh_token:s.refresh_token})}catch{logout();throw Error('Sesión vencida.')}}
 return fetch(url,{...options,headers:{...options.headers,apikey:key,Authorization:'Bearer '+s.access_token}});
}
export function loginView(){
 document.body.innerHTML='<main style="max-width:430px;margin:10vh auto"><form class="panel"><h1>Bodega</h1><label>Correo<input type="email" name="email" autocomplete="username" required></label><label>Contraseña<input type="password" name="password" autocomplete="current-password" required></label><button class="primary">Ingresar</button><p role="alert"></p></form></main>';
 const form=document.querySelector('form');form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;try{await token('password',Object.fromEntries(new FormData(form)));location.reload()}catch(err){form.querySelector('p').textContent=err.message}finally{button.disabled=false}};
}
