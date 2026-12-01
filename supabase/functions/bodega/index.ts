import {apply} from './model.js';
const base=Deno.env.get('SUPABASE_URL')!;
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 const auth=req.headers.get('Authorization');
 if(!auth)return reply({error:'Inicia sesión.'},401);
 const portal=new URL(req.url).searchParams.get('portal');
 if(!['fuera-de-borda','agrochicuaco','boutique-luisa-vergara'].includes(portal??''))return reply({error:'Portal inválido.'},400);
 const headers={Authorization:auth,apikey:Deno.env.get('SUPABASE_ANON_KEY')!};
 const endpoint=base+'/rest/v1/bodega_portales?portal=eq.'+portal;
 try{
 const read=await fetch(endpoint+'&select=inventario,revision',{headers});
 if(!read.ok)return reply({error:'Sesión inválida.'},401);
 const [row]=await read.json();
 if(!row)return reply({error:'Acceso al portal denegado.'},403);
 if(req.method==='GET')return reply(row.inventario);
 if(req.method!=='POST')return reply({},405);
 const action=await req.json();
 if(action.photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,1400000}$/.test(action.photo))return reply({error:'Foto inválida.'},400);
 apply(row.inventario,action);
 const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
 const saved=await fetch(endpoint+'&revision=eq.'+row.revision,{method:'PATCH',headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({inventario:row.inventario,revision:row.revision+1})});
 if(!saved.ok)return reply({error:'No se pudo guardar.'},500);
 if(!(await saved.json()).length)return reply({error:'Otro usuario modificó los datos. Revisa el movimiento.'},409);
 return reply(row.inventario);
 }catch(e){return reply({error:e instanceof Error?e.message:'Solicitud inválida.'},400)}
});
