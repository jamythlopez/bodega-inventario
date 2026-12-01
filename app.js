function roundQty(n){return Number(n.toFixed(6))}
function validQty(n,sale){return Number.isFinite(n)&&n>=0&&(!sale||n>0)&&n<=999999999&&roundQty(n)===n}
import {base,sessionFetch,loginView,logout,hasSession} from './auth.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const portalSelect = $('#portal');
const currentURL = new URL(location.href);
const requestedPortal = currentURL.searchParams.get('portal');
const portal = Array.from(portalSelect.options).find(option => option.value === requestedPortal)?.value
  ?? portalSelect.options[0].value;
portalSelect.value = portal;
const portalName = portalSelect.selectedOptions[0].textContent;
document.body.dataset.portal = portal;
document.title = portalName + ' · Bodega';
$('#business').textContent = portalName;
$('#hero').content.querySelector('.hero-business').textContent = portalName;
portalSelect.onchange = () => {
  currentURL.searchParams.set('portal', portalSelect.value);
  location.assign(currentURL);
};
window.addEventListener('pageshow', event => {
  portalSelect.value = portal;
  if(event.persisted) location.reload();
});
const apiPath = base+'/functions/v1/bodega?portal='+portal;
const paths={brand:'M3 8 12 3l9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',box:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M8 4.5l9 5',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',entry:'M3 13v7h18v-7 M12 2v12m-5-5 5 5 5-5',sale:'M2 4h3l3 12h11l3-9H6 M9 20h1m7 0h1',chart:'M3 20V4 M3 20h18 M7 15l5-6 3 3 6-8',money:'M2 5h20v14H2z M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M5 12h1m12 0h1',calendar:'M3 5h18v16H3z M3 10h18 M8 3v4m8-4v4',list:'M5 3h14v18H5z M8 8h8m-8 4h8m-8 4h5',plus:'M12 4v16 M4 12h16'};
const icon=k=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const tile=(k,c='')=>'<span class="tile '+c+'">'+icon(k)+'</span>';
const money=v=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(v);
const date=v=>new Date(v).toLocaleDateString('es-CO',{timeZone:'America/Bogota',day:'numeric',month:'short',year:'numeric'});
let state,view='Resumen',mode='',selected='',photo='',busy=false,photoJob=null;
const dayInBogota=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
const movementDay=m=>m.saleDay||m.entryDay||dayInBogota(m.date);
const displayDate=m=>date(movementDay(m)+'T12:00:00Z');
const initialDay=dayInBogota(new Date());
let rangeStart=initialDay.slice(0,7)+'-01',rangeEnd=initialDay;
const pages={'Resumen':'grid','Inventario':'box','Ingresos':'entry','Ventas':'sale','Movimientos':'list','Informes':'chart'};
const goods=()=>state.products.filter(p=>!p.hidden);
const name=id=>state.products.find(p=>p.id===id)?.name||'Producto';
function lots(excludeSale){const list=state.moves.filter(m=>m.type==='entry').flatMap(m=>m.lines.map((l,i)=>({...l,left:l.qty,ref:m.ref+' · '+(l.lotNumber??i+1)})));for(const p of state.products)list.push({id:'pending-'+p.id,product:p.id,left:0,cost:p.baseCost??0,recommended:p.price,ref:'Sin lote de compra'});
const map=new Map(list.map(l=>[l.id,l]));for(const m of state.moves.filter(m=>m.type==='sale'&&m.id!==excludeSale))for(const l of m.lines)map.get(l.lot).left=roundQty(map.get(l.lot).left-l.qty);return list}
const sum=(m,key)=>m.lines.reduce((n,l)=>n+l.qty*l[key],0);
const btn=(label,act,cls='',id='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" data-id="'+esc(id)+'">'+label+'</button>';
const empty=(k,title,sub)=>'<div class="empty">'+tile(k)+'<strong>'+title+'</strong><small>'+sub+'</small></div>';
function table(list){
return '<div class="tablewrap"><table><thead><tr><th>Registro</th><th>Tipo</th><th>Fecha</th><th>Unidades</th><th>Total</th><th>Acciones</th></tr></thead><tbody>'+list.map(m=>'<tr><td>'+btn(m.ref,'detail','link',m.id)+'</td><td><span class="pill '+m.type+'">'+(m.type==='sale'?'Venta':'Ingreso')+'</span></td><td>'+displayDate(m)+'</td><td>'+m.lines.reduce((n,l)=>roundQty(n+l.qty),0)+'</td><td><b>'+money(sum(m,'price'))+'</b></td><td>'+btn('Editar','editMove','link',m.id)+'</td></tr>').join('')+'</tbody></table></div>'+(!list.length?empty('list','Aún no hay movimientos','Tus registros aparecerán aquí.'): '');
}
function render(){
 $('#crumb').textContent=view;
 $('nav').innerHTML=Object.entries(pages).map(([n,k])=>btn(icon(k)+n,'nav',n===view?'active':'',n)).join('');
 const all=[...state.moves].reverse(),sales=all.filter(m=>m.type==='sale'),stock=lots();
 const stats=[['box','','Valor del inventario',stock.reduce((n,l)=>n+Math.max(0,l.left)*l.cost,0),availableUnits(stock)+' unidades disponibles'],['sale','gold','Ventas totales',sales.reduce((n,m)=>n+sum(m,'price'),0),sales.length+' ventas registradas'],['chart','green','Ganancia bruta',sales.reduce((n,m)=>n+sum(m,'price')-sum(m,'cost'),0),'Ventas menos costo vendido']];
 if(view==='Resumen'){
 $('#content').innerHTML=$('#hero').innerHTML+'<div class="metrics">'+stats.map(([k,c,t,v,s])=>'<div class="metric"><div class="label">'+tile(k,c)+t+'</div><strong>'+money(v)+'</strong><small>'+s+'</small></div>').join('')+'</div><h2>Acciones rápidas</h2><div class="actions">'+[['entry','green','Ingresar inventario','Registrar una compra'],['sale','gold','Registrar venta','Elegir productos y lotes'],['product','','Crear producto','Agregar al catálogo']].map(([k,c,t,s])=>btn(tile(k==='product'?'box':k,c)+'<span><b>'+t+'</b><small>'+s+'</small></span>',k,'action')).join('')+'</div><section class="panel"><div class="panelHead"><h2>Últimos movimientos</h2>'+btn('Ver todos','nav','link','Movimientos')+'</div>'+table(all.slice(0,6))+'</section>';
 }else if(view==='Informes'){report();
 }else if(view==='Inventario'){
 $('#content').innerHTML='<div class="pagehead"><div><h1>Inventario</h1><small>'+goods().length+' referencias en el catálogo</small></div>'+btn('+ Crear producto','product','primary')+'</div><input class="search" id="search" aria-label="Buscar producto" placeholder="Buscar por nombre"><div id="catalog"></div>';catalog('');
 }else{
 const list=all.filter(m=>view==='Movimientos'||m.type===(view==='Ventas'?'sale':'entry'));
 $('#content').innerHTML='<div class="pagehead"><h1>'+view+'</h1>'+(view==='Movimientos'?'':btn(view==='Ventas'?'+ Registrar venta':'+ Ingresar inventario',view==='Ventas'?'sale':'entry','primary'))+'</div>'+(view==='Movimientos'?'':importTools(view==='Ventas'?'sale':'entry'))+'<section class="panel">'+table(list)+'</section>';
 }
}
function report(){
 $('#content').innerHTML='<div class="pagehead"><div><h1>Informe de ventas y ganancias</h1><small>'+esc(portalName)+' · Pesos colombianos</small></div><button id="printReport">Imprimir / Guardar PDF</button></div><div class="report-filters"><button id="thisMonth">Este mes</button><label>Mes específico<input type="month" id="specificMonth"></label><label>Desde<input id="from" type="date" value="'+rangeStart+'"></label><label>Hasta<input id="until" type="date" value="'+rangeEnd+'"></label></div><section id="reportBody" aria-live="polite"></section>';
 function selectMonth(month){
   if(!/^\d{4}-\d{2}$/.test(month))return;
   const [year,m]=month.split('-').map(Number);
   rangeStart=month+'-01';rangeEnd=month+'-'+new Date(Date.UTC(year,m,0)).getUTCDate();
   $('#from').value=rangeStart;$('#until').value=rangeEnd;$('#specificMonth').value=month;reportResults();
 }
 $('#thisMonth').onclick=()=>selectMonth(dayInBogota(new Date()).slice(0,7));
 $('#specificMonth').onchange=e=>selectMonth(e.target.value);
 for(const selector of ['#from','#until'])$(selector).onchange=()=>{$('#specificMonth').value='';rangeStart=$('#from').value;rangeEnd=$('#until').value;reportResults()};
 $('#printReport').onclick=()=>window.print();
 reportResults();
}
function reportResults(){
 const valid=rangeStart&&rangeEnd&&rangeStart<=rangeEnd;
 $('#printReport').disabled=!valid;
 if(!valid){$('#reportBody').textContent='Selecciona un rango válido. La fecha final debe ser igual o posterior a la inicial.';return}
 const sales=state.moves.filter(m=>m.type==='sale'&&movementDay(m)>=rangeStart&&movementDay(m)<=rangeEnd)
   .reverse().sort((a,b)=>movementDay(b).localeCompare(movementDay(a)));
 const revenue=sales.reduce((n,m)=>n+sum(m,'price'),0),cost=sales.reduce((n,m)=>n+sum(m,'cost'),0);
 const cards=[['Ventas',revenue],['Costo de lo vendido',cost],['Ganancia bruta',revenue-cost]];
 $('#reportBody').innerHTML=(sales.some(m=>m.lines.some(l=>l.lot==='pending-'+l.product))?'<p>Hay ventas sin lote de compra. Su ganancia usa el costo estimado registrado.</p>':'')+'<p>'+date(rangeStart+'T12:00:00Z')+' – '+date(rangeEnd+'T12:00:00Z')+' · '+sales.length+' ventas</p><div class="metrics">'+cards.map(([label,v])=>'<div class="metric"><div class="label">'+label+'</div><strong>'+money(v)+'</strong></div>').join('')+'</div><section class="panel"><div class="panelHead"><h2>Detalle por venta</h2></div>'+
 (sales.length?'<div class="tablewrap"><table><thead><tr><th>Venta</th><th>Fecha</th><th>Valor vendido</th><th>Costo</th><th>Ganancia</th></tr></thead><tbody>'+sales.map(m=>'<tr><td>'+btn(m.ref,'detail','link',m.id)+'</td><td>'+displayDate(m)+'</td><td>'+money(sum(m,'price'))+'</td><td>'+money(sum(m,'cost'))+'</td><td>'+money(sum(m,'price')-sum(m,'cost'))+'</td></tr>').join('')+'</tbody></table></div>':empty('chart','Sin ventas en este período','Selecciona otro rango para consultar las ganancias.'))+'</section>';
}
function availableUnits(lots){return lots.reduce((total,lot)=>roundQty(total+Math.max(0,lot.left)),0)}
function lotBalanceLabel(lot){return lot.left<0?'0 disponibles · '+Math.abs(lot.left)+' vendidos sin stock':lot.left+' disponibles'}
function catalog(query){
 const products=goods().filter(p=>normalizedName(p.name).includes(normalizedName(query)))
   .sort((a,b)=>a.name.localeCompare(b.name,'es'));
 const grouped=new Map();
 for(const lot of lots()){
   if(lot.left<=0)continue;
   if(!grouped.has(lot.product))grouped.set(lot.product,[]);
   grouped.get(lot.product).push(lot);
 }
 const range=values=>{
   if(!values.length)return '—';
   const min=Math.min(...values),max=Math.max(...values);
   return min===max?money(min):money(min)+' – '+money(max);
 };
 const body=products.map(p=>{
   const stock=grouped.get(p.id)??[];
   const quantity=availableUnits(stock);
   const picture=p.photo?'<img loading="lazy" src="'+esc(p.photo)+'" alt="">':icon('box');
   return '<tr><td><div class="stock-name"><span class="stock-picture">'+picture+'</span><div>'+btn(esc(p.name),'productDetail','link',p.id)+
   (stock.length>1?'<small>'+stock.length+' lotes disponibles</small>':'')+'</div></div></td><td><span class="stock-count'+(quantity?'':' no-stock')+'">'+quantity+'</span></td><td>'+(stock.length?range(stock.map(l=>l.cost)):p.baseCost!=null?money(p.baseCost):'—')+'</td><td>'+
   (stock.length?range(stock.map(l=>l.recommended??p.price)):money(p.price))+'</td><td>'+btn('Editar costo','inventoryCost','link',p.id)+btn('Ver lotes','productDetail','link',p.id)+btn('Editar','editProduct','link',p.id)+'</td></tr>';
 }).join('');
 $('#catalog').innerHTML=products.length?'<section class="panel inventory-panel"><div class="tablewrap"><table><thead><tr><th>Producto</th><th>Cantidad disponible</th><th>Costo unitario</th><th>Precio recomendado</th><th>Acciones</th></tr></thead><tbody>'+body+'</tbody></table></div></section>':
 empty('box',query?'Sin coincidencias':'Tu catálogo está vacío',query?'Prueba con otro nombre.':'Crea tu primer producto para registrar un ingreso.');
}
function notify(t){$('#toast').textContent=t;setTimeout(()=>{if($('#toast').textContent===t)$('#toast').textContent=''},3500)}
async function load(){const r=await sessionFetch(apiPath);const data=await r.json();if(!r.ok)throw Error(data.error);state=data;render()}
async function write(a){const r=await sessionFetch(apiPath,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)});const d=await r.json();if(!r.ok){if(r.status===409)await load();throw Error(d.error)}state=d;render();if(pendingEntry&&a.type==='product'){restoreEntry(goods().find(p=>p.name===a.name.trim()));notify('Producto creado y seleccionado');return}$('#modal').close();notify('Cambios guardados')}
function open(modeName,title,body,save='Guardar'){mode=modeName;$('#save').disabled=false;$('#mt').textContent=title;$('#fields').innerHTML=body;$('#error').textContent='';$('#save').textContent=save;$('#save').hidden=!save;$('#cancel').textContent=save?'Cancelar':'Cerrar';if(!$('#modal').open)$('#modal').showModal()}
let editedProduct=null,editedMove=null;
function product(existing=null){
 editedProduct=existing;photo='';photoJob=null;
 const preview=existing?.photo;
 open(existing?'editProduct':'product',existing?'Editar producto':'Crear producto',
 '<label>Nombre del producto<input name="name" maxlength="100" required placeholder="Ej. Café molido 500 g" value="'+esc(existing?.name)+'"></label>'+
 '<label>Precio de venta sugerido (COP)<input name="price" type="number" min="0" step="1" value="'+(existing?.price??0)+'" required></label>'+
 '<label>'+(preview?'Reemplazar foto':'Foto del producto (opcional)')+'<input id="photo" type="file" accept="image/*"></label>'+
 '<img '+(preview?'src="'+esc(preview)+'"':'hidden')+' id="preview" class="productPreview" alt="Vista previa">'+
 (preview?'<label class="update-recommendation"><input type="checkbox" name="removePhoto"> Quitar foto actual</label>':'')+
 (existing?'<p class="muted">El precio de la ficha se usa en nuevos ingresos y en lotes sin un recomendado propio.</p>':''),existing?'Guardar cambios':'Crear producto');
}
async function readPhoto(file){const img=await createImageBitmap(file);const scale=Math.min(1,720/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);img.close();return c.toDataURL('image/jpeg',.78)}
function move(type,existing=null){
 editedMove=existing;
 const sale=type==='sale',stock=lots(existing?.id);
 const title=existing?(sale?'Editar venta ':'Editar ingreso ')+existing.ref:sale?'Registrar venta':'Ingresar inventario';
 if(sale&&!existing&&!goods().length){
   open('',title,empty('box','Primero crea un producto','Crea la referencia para registrar una venta.')+btn('Ingresar inventario','entry','primary'),'');
   return;
 }
 open(type,title,(sale||existing?'<label>Fecha '+(sale?'de la venta':'del ingreso')+'<input type="date" name="'+(sale?'saleDay':'entryDay')+'" required value="'+(existing?movementDay(existing):dayInBogota(new Date()))+'"></label>':'')+
 '<div id="lines"></div>'+btn('+ Agregar otra línea','add')+
 '<label>Referencia o nota (opcional)<input name="note" maxlength="150" placeholder="Factura, cliente o proveedor" value="'+esc(existing?.note)+'"></label>'+
 '<div class="subtotal" id="totals"></div>',existing?'Guardar cambios':sale?'Guardar venta':'Guardar ingreso');
 if(existing)existing.lines.forEach(addLine);
 else addLine();
}
let pendingEntry=null;
function entryPicker(){
 return '<div class="picker-label">Producto</div><details class="product-picker"><summary aria-label="Elegir producto"><span>Elegir producto</span></summary><div class="picker-menu"><input class="product-query" type="search" aria-label="Buscar producto por nombre" placeholder="Buscar producto por nombre" autocomplete="off"><div class="picker-results"></div>'+btn('+ Crear producto','inlineProduct','link')+'</div></details><input class="pid" type="hidden">';
}
const normalizedName=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('es');
function filterPicker(picker){
 const query=normalizedName(picker.querySelector('.product-query').value);
 const matches=goods().filter(p=>normalizedName(p.name).includes(query));
 picker.querySelector('.picker-results').innerHTML=matches.length?matches.map(p=>btn(esc(p.name),'pickProduct','pick-option',p.id)).join(''):'<small>Sin coincidencias</small>';
}
document.addEventListener('toggle',e=>{
 const picker=e.target;
 if(!picker.matches?.('.product-picker')||!picker.open)return;
 for(const other of document.querySelectorAll('.product-picker[open]'))if(other!==picker)other.open=false;
 const field=picker.querySelector('.product-query');
 field.value='';filterPicker(picker);field.focus();
},true);
document.addEventListener('keydown',e=>{
 if(!e.target.matches('.product-query'))return;
 const picker=e.target.closest('details');
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();picker.open=false;picker.querySelector('summary').focus()}
 if(e.key==='Enter'){e.preventDefault();picker.querySelector('.picker-results button, [data-act="inlineProduct"]').click()}
});
function pickProduct(line,product){
 const changed=line.querySelector('.pid').value!==product.id;
 line.querySelector('.pid').value=product.id;
 const picker=line.querySelector('details');
 picker.querySelector('summary span').textContent=product.name;
 picker.querySelector('summary').setAttribute('aria-label','Producto: '+product.name);
 picker.open=false;
 if(changed){line.querySelector('.recommended').value=product.price;if(product.baseCost!=null&&!line.querySelector('.price').value)line.querySelector('.price').value=product.baseCost}
 $('#error').textContent='';totals();picker.querySelector('summary').focus();
}
function createFromLine(line){
 const name=line.querySelector('.product-query').value.trim();
 line.querySelector('details').open=false;
 const fragment=document.createDocumentFragment();
 fragment.append(...Array.from($('#fields').childNodes));
 pendingEntry={fragment,line};
 product();
 $('#form [name="name"]').value=name;
 $('#form [name="name"]').focus();
}
function restoreEntry(created){
 const {fragment,line}=pendingEntry;
 pendingEntry=null;
 open('entry',editedMove?'Editar ingreso '+editedMove.ref:'Ingresar inventario','',editedMove?'Guardar cambios':'Guardar ingreso');
 $('#fields').append(fragment);
 if(created)pickProduct(line,created);
 else line.querySelector('summary').focus();
}
function addLine(original){
 const stock=lots(editedMove?.id), sale=mode==='sale';
 const products=state.products.filter(p=>(!p.hidden||original?.product===p.id));
 if(sale&&!products.length){$('#error').textContent='No hay otro producto con unidades disponibles.';return}
 const el=document.createElement('div');
 el.className='line';
 const amount=(label,cls)=>'<label>'+label+' (COP)<input class="'+cls+'" type="number" min="0" step="1" required></label>';
 el.innerHTML=(sale?'<label>Buscar producto<input type="search" class="sale-query" autocomplete="off" placeholder="Escribe parte del nombre"></label><div class="sale-results picker-results" hidden></div><label>Producto<select class="pid">'+products.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label>':entryPicker())+
   (sale?'<label>Lote y costo de compra<select class="lot"></select></label><label class="manual-cost" hidden>Costo unitario estimado (COP)<input class="cost-estimate" type="number" min="0" step="1" value="0"></label>':'')+
   '<div class="line-prices"><label>Cantidad<input class="qty" type="number" min="'+(sale?'0.000001':'0')+'" step="0.000001" value="1" required></label>'+
   (sale?amount('Precio recomendado','recommended')+amount('Precio de venta','price'):amount('Costo unitario','price')+amount('Precio recomendado','recommended'))+'</div>'+
   (sale?'<label class="update-recommendation"><input type="checkbox" class="update"> Guardar el recomendado para futuras ventas de este lote</label>':'')+btn('Quitar línea','drop','link');
 if(sale){
   const query=el.querySelector('.sale-query'),results=el.querySelector('.sale-results'),select=el.querySelector('.pid');
   query.oninput=()=>{
     const term=normalizedName(query.value);
     const matches=products.filter(p=>normalizedName(p.name).includes(term));
     results.hidden=!term;
     results.innerHTML=matches.map(p=>'<button type="button" class="pick-option" value="'+esc(p.id)+'">'+esc(p.name)+'</button>').join('')||'<small>Sin coincidencias</small>';
     query.setCustomValidity(term?'Selecciona un producto de los resultados.':'');
   };
   function clear(){query.value='';query.setCustomValidity('');results.hidden=true}
   results.onclick=e=>{
     const b=e.target.closest('button');if(!b)return;
     if(select.value!==b.value){select.value=b.value;choose(el);totals()}
     clear();el.querySelector('.qty').focus();
   };
   query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click()}if(e.key==='Escape'&&query.value){e.preventDefault();clear()}};
   select.addEventListener('change',clear);
 }
 $('#lines').append(el);
 if(original){
   el.dataset.lineId=original.id;
   el.querySelector('.pid').value=original.product;
   if(sale){
     choose(el);
     el.querySelector('.lot').value=original.lot;selectLot(el);el.querySelector('.cost-estimate').value=original.cost;
   }else{
     el.querySelector('summary span').textContent=name(original.product);
     el.querySelector('summary').setAttribute('aria-label','Producto: '+name(original.product));
   }
   el.querySelector('.qty').value=original.qty;
   el.querySelector('.price').value=original.price;
   el.querySelector('.recommended').value=original.recommended??state.products.find(p=>p.id===original.product).price;
 }else choose(el);
 totals();
}
function choose(el){
 const product=state.products.find(p=>p.id===el.querySelector('.pid').value);
 if(mode==='entry'){
   el.querySelector('.recommended').value=product?.price??'';
   el.querySelector('.price').value=product?.baseCost??'';
   return;
 }
 el.querySelector('.lot').innerHTML=saleLots(lots(editedMove?.id),product,editedMove?.lines.map(l=>l.lot)).map(l=>
   '<option value="'+l.id+'" data-cost="'+l.cost+'" data-recommended="'+(l.recommended??product.price)+'">'+l.ref+' · Costo '+money(l.cost)+' · '+lotBalanceLabel(l)+'</option>').join('');
 selectLot(el);
}
function saleLots(stock,p,include=[]){
 const all=stock.filter(l=>l.product===p.id), real=all.filter(l=>l.id!=='pending-'+p.id);
 return all.filter(l=>real.includes(l)||!real.length||l.left<0||include?.includes(l.id)).sort((a,b)=>(b.left>0)-(a.left>0));
}
function selectLot(el){
 const option=el.querySelector('.lot option:checked');
 el.querySelector('.cost-estimate').value=option?.dataset.cost??0;
 el.querySelector('.manual-cost').hidden=!option?.value.startsWith('pending-');
 el.querySelector('.price').value=el.querySelector('.recommended').value=option?.dataset.recommended??'';
 el.querySelector('.update').checked=false;
}
function rows(){
 return [...document.querySelectorAll('.line')].map(el=>({
   lineId:el.dataset.lineId,product:el.querySelector('.pid').value,qty:+el.querySelector('.qty').value,
   price:+el.querySelector('.price').value,recommended:+el.querySelector('.recommended').value,
   lot:el.querySelector('.lot')?.value,cost:el.querySelector('.lot')?.value.startsWith('pending-')?+el.querySelector('.cost-estimate').value:+(el.querySelector('.lot option:checked')?.dataset.cost||0),
   updateRecommendation:el.querySelector('.update')?.checked||false
 }));
}
function totals(){const r=rows(),amount=r.reduce((n,l)=>n+l.qty*l.price,0),cost=r.reduce((n,l)=>n+l.qty*l.cost,0);$('#totals').innerHTML='<b>Total '+money(amount)+'</b>'+(mode==='sale'?'<span>Costo '+money(cost)+'</span><span>Ganancia '+money(amount-cost)+'</span>':'')}
function detail(id){const m=state.moves.find(m=>m.id===id);selected=id;open('',(m.type==='sale'?'Venta ':'Ingreso ')+m.ref,'<p>'+displayDate(m)+(m.note?' · '+esc(m.note):'')+'</p>'+m.lines.map(l=>'<div class="detail"><b>'+esc(name(l.product))+'</b> · '+l.qty+' × '+money(l.price)+' = '+money(l.qty*l.price)+(m.type==='sale'?'<br><small>Lote '+esc(lots().find(x=>x.id===l.lot)?.ref)+' · Costo unitario '+money(l.cost)+'</small>':'')+'</div>').join('')+'<p><b>Total '+money(sum(m,'price'))+'</b></p>'+(m.type==='sale'?'<p>Costo '+money(sum(m,'cost'))+' · Ganancia '+money(sum(m,'price')-sum(m,'cost'))+'</p>':'')+btn('Editar '+(m.type==='sale'?'venta':'ingreso'),'editMove','primary',id)+' '+btn('Eliminar registro','removeMove','danger',id),'')}
function productDetail(id){
 const p=goods().find(p=>p.id===id),ls=lots().filter(l=>l.product===id&&(l.id!=='pending-'+id||l.left!==0));
 const history=state.moves.filter(m=>m.lines.some(l=>l.product===id)).reverse();
 open('',p.name,'<p>Precio de venta sugerido <b>'+money(p.price)+'</b></p><h3>Lotes del producto</h3>'+
 (ls.map(l=>'<div class="detail">'+l.ref+' · Costo '+money(l.cost)+' · Recomendado '+money(l.recommended??p.price)+' · <b>'+lotBalanceLabel(l)+'</b></div>').join('')||'<p>Sin ingresos registrados.</p>')+
 (history.length?'<h3>Historial</h3>'+table(history):'')+
 '<div class="inventory-detail-actions">'+btn('Editar producto','editProduct','primary',id)+' '+btn('Eliminar producto','removeProduct','danger',id)+'</div>','');
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b||busy)return;const {act,id}=b.dataset;if(act==='inventoryCost')editInventoryCost(id);else if(act==='editMove'){const m=state.moves.find(m=>m.id===id);if(m)move(m.type,m)}else if(act==='editProduct'){const p=goods().find(p=>p.id===id);if(p)product(p)}else if(act==='importSheet')openImport(id);else if(act==='inlineProduct')createFromLine(b.closest('.line'));else if(act==='pickProduct')pickProduct(b.closest('.line'),goods().find(p=>p.id===id));else if(act==='nav'){view=id;render()}else if(act==='product')product();else if(['entry','sale'].includes(act))move(act);else if(act==='add')addLine();else if(act==='drop'){if(rows().length>1){b.closest('.line').remove();totals()}else $('#error').textContent='El registro necesita al menos una línea.'}else if(act==='detail')detail(id);else if(act==='productDetail')productDetail(id);else if(act.startsWith('remove')){selected=id;open(act,act==='removeMove'?'Eliminar registro':'Eliminar producto',act==='removeMove'?'<p>Se revertirá el movimiento y se recalcularán las existencias y los totales.</p>':'<p>El producto se retirará del catálogo. Los movimientos anteriores conservarán su detalle.</p>','Confirmar eliminación')}});
document.addEventListener('input',e=>{if(e.target.id==='search')catalog(e.target.value);if(e.target.matches('.product-query')){filterPicker(e.target.closest('details'));return}if(e.target.closest('.line')){const el=e.target.closest('.line');
 if(e.target.matches('.pid'))choose(el);
 if(e.target.matches('.lot'))selectLot(el);
 if(mode==='sale'&&e.target.matches('.recommended'))el.querySelector('.price').value=e.target.value;
 totals()}});
document.addEventListener('change',e=>{if(e.target.id==='photo'){const input=e.target,file=input.files[0];photo='';$('#preview').hidden=true;photoJob=file?readPhoto(file).then(data=>{if(input.files[0]===file){photo=data;$('#preview').src=data;$('#preview').hidden=false;input.setCustomValidity('')}}).catch(()=>{input.setCustomValidity('Elige una imagen JPG, PNG o WebP.');input.reportValidity()}):null;if(!file)input.setCustomValidity('')}});
$('#close').onclick=$('#cancel').onclick=()=>{if(!busy){if(pendingEntry)restoreEntry();else $('#modal').close()}};$('#modal').oncancel=e=>{if(busy||pendingEntry){e.preventDefault();if(!busy)restoreEntry()}};
$('#form').onsubmit=async e=>{e.preventDefault();if(busy||!mode)return;if(mode==='inventoryCost'){await saveInventoryCost();return}if(mode==='import'){await saveImport();return;}
 if(mode==='entry'){
   const missing=[...document.querySelectorAll('.line')].find(el=>!el.querySelector('.pid').value);
   if(missing){$('#error').textContent='Elige o crea el producto de esta línea.';missing.querySelector('details').open=true;return}
 }
 busy=true;$('#save').disabled=true;$('#error').textContent='';try{let a={type:mode};if(mode==='product'||mode==='editProduct'){await photoJob;if(!e.target.reportValidity())return;const f=new FormData(e.target);Object.assign(a,{name:f.get('name'),price:+f.get('price'),photo});if(mode==='editProduct')Object.assign(a,{id:editedProduct.id,version:editedProduct.version??null,removePhoto:f.has('removePhoto')})}else if(mode.startsWith('remove'))a.id=selected;else{
 const f=new FormData(e.target);
 Object.assign(a,{lines:rows(),saleDay:f.get('saleDay'),entryDay:f.get('entryDay'),note:f.get('note')});
 if(editedMove)Object.assign(a,{moveId:editedMove.id,version:editedMove.version??null});
 }await write(a)}catch(err){$('#error').textContent=err.message}finally{busy=false;$('#save').disabled=false}};
$('[data-i]').innerHTML=icon('brand');$('#today').innerHTML=icon('calendar')+' '+date(new Date());
async function start(){try{await load()}catch{$('#content').innerHTML='<section class="panel empty"><strong>No se pudo cargar el inventario</strong><button id="retry">Volver a intentar</button></section>';$('#retry').onclick=start}}
function launch(){if(!hasSession()){loginView();return}const out=document.createElement('button');out.textContent='Cerrar sesión';out.onclick=logout;document.querySelector('header').append(out);start()}
launch();

const templates={"entry":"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","sale":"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"};
const sheetTypes={
 entry:{name:'ingreso',tab:'Ingreso',columns:['Producto','Cantidad','Costo unitario','Precio recomendado']},
 sale:{name:'venta',tab:'Venta',columns:['Producto','Cantidad','Lote','Precio de venta','Fecha de venta']}
};
const importKey=value=>String(value??'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es');
let upload=null;
function templateLink(type){
 return '<a class="template-link" download="Bodega-'+sheetTypes[type].name+'.xlsx" href="data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,'+templates[type]+'">Descargar plantilla de '+sheetTypes[type].name+'</a>';
}
function importTools(type){
 return '<div class="excel-tools">'+templateLink(type)+btn('Importar Excel','importSheet','',type)+'</div>';
}
function openImport(type){
 upload={type,rows:[],id:crypto.randomUUID(),revision:0};
 open('import','Importar '+sheetTypes[type].name+' desde Excel',
 '<p>'+esc(portalName)+' · Un archivo equivale a un movimiento.</p>'+templateLink(type)+
 '<label>Archivo de Excel<input type="file" accept=".xlsx" id="xlsxFile"></label>'+
 (type==='sale'?'<label>Fecha de venta<input id="sheetDay" type="date" required value="'+dayInBogota(new Date())+'"></label>':'')+
 '<div id="sheetPreview" aria-live="polite"></div>','Confirmar '+sheetTypes[type].name);
 $('#save').disabled=true;
 $('#xlsxFile').onchange=readUpload;
}
function ensure(ok,message){if(!ok)throw Error(message)}
function xmlNodes(root,tag){return [...root.getElementsByTagNameNS('*',tag)]}
async function readWorkbook(file,type){
 const spec=sheetTypes[type];
 ensure(file&&/\.xlsx$/i.test(file.name)&&file.size<=6*1024*1024,'Selecciona un archivo .xlsx de hasta 6 MB.');
 const zip=await JSZip.loadAsync(file);
 async function xml(path){
   const entry=zip.file(path);
   ensure(entry&&entry._data.uncompressedSize<=10*1024*1024,'El libro es demasiado grande o no tiene la estructura de la plantilla.');
   const content=await entry.async('string');
   const doc=new DOMParser().parseFromString(content,'application/xml');
   ensure(!doc.querySelector('parsererror'),'El archivo contiene una hoja ilegible.');
   return doc;
 }
 const book=await xml('xl/workbook.xml');
 const sheet=xmlNodes(book,'sheet').find(n=>n.getAttribute('name')===spec.tab);
 ensure(sheet,'Usa la plantilla de '+spec.name+' y conserva la hoja «'+spec.tab+'».');
 const rels=await xml('xl/_rels/workbook.xml.rels');
 const rel=xmlNodes(rels,'Relationship').find(n=>n.getAttribute('Id')===sheet.getAttribute('r:id'));
 ensure(rel,'No se encontró la hoja de datos.');
 const path=new URL(rel.getAttribute('Target'),'https://xlsx.local/xl/workbook.xml').pathname.slice(1);
 const doc=await xml(path);
 const richText=n=>xmlNodes(n,'t').map(t=>t.textContent).join('');
 const strings=zip.file('xl/sharedStrings.xml')?xmlNodes(await xml('xl/sharedStrings.xml'),'si').map(richText):[];
 const matrix=[];
 for(const row of xmlNodes(doc,'row')){
   const cells=[];
   for(const cell of xmlNodes(row,'c')){
     const col=cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
     const kind=cell.getAttribute('t'),raw=xmlNodes(cell,'v')[0]?.textContent??'';
     ensure(!xmlNodes(cell,'f').length,'Fila '+row.getAttribute('r')+': reemplaza las fórmulas por valores.');
     const value=kind==='inlineStr'?richText(cell):kind==='s'?strings[Number(raw)]:raw;
     if(String(value??'').trim()==='')continue;
     ensure(col&&col.length===1&&col.charCodeAt(0)-65<spec.columns.length,'Fila '+row.getAttribute('r')+': hay datos fuera de las columnas de la plantilla.');
     cells[col.charCodeAt(0)-65]=String(value).trim();
   }
   if(cells.length)matrix.push({num:Number(row.getAttribute('r')),cells});
 }
 const header=matrix.shift();
 ensure(header&&spec.columns.every((c,i)=>importKey(c)===importKey(header.cells[i])),'Los encabezados deben coincidir con la plantilla de '+spec.name+'.');
 ensure(matrix.length&&matrix.length<=200,'Diligencia entre 1 y 200 filas por archivo.');
 const epoch1904=['true','1'].includes(xmlNodes(book,'workbookPr')[0]?.getAttribute('date1904'));
 return {matrix,epoch1904};
}
function unit(value,min,label){
 ensure(value!=null&&/^\d+(?:\.0+)?$/.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)>=min&&Number(value)<=99999999999,'Revisa '+label+'. Usa un número entero.');
 return Number(value);
}
function excelDay(value,epoch1904){
 if(!value)return '';
 let day=value;
 if(/^\d+(?:\.0+)?$/.test(value)){
   const time=Date.UTC(epoch1904?1904:1899,epoch1904?0:11,epoch1904?1:30)+Number(value)*86400000;
   ensure(Number.isFinite(+new Date(time)),'Fecha no válida.');day=new Date(time).toISOString().slice(0,10);
 }
 const parsed=new Date(day+'T12:00:00Z');
 ensure(/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===day,'Usa una fecha de Excel o AAAA-MM-DD.');
 return day;
}
function prepareUpload(matrix,type,epoch1904){
 const stock=lots(),products=goods(),days=new Set();
 const rows=matrix.map(({num,cells})=>{
   try{
     const [name,quantity,third,fourth,fifth]=cells;
     ensure(name&&name.length<=100,'Escribe el nombre del producto (máximo 100 caracteres).');
     const matches=products.filter(p=>importKey(p.name)===importKey(name));
     ensure(matches.length<2,'Hay varios productos con este nombre en el catálogo.');
     const p=matches[0],qty=Number(String(quantity??'').replace(',','.'));
     ensure(quantity!=null&&validQty(qty,type==='sale'),'Cantidad inválida. Usa hasta seis decimales; en ventas debe ser mayor que cero.');
     if(type==='entry')return {num,name:p?.name??name,product:p?.id,qty,price:unit(third??(qty===0?'0':null),0,'el costo unitario'),recommended:unit(fourth??(qty===0?String(p?.price??0):null),0,'el precio recomendado')};
     ensure(p,'El producto «'+name+'» no existe. Registra primero su ingreso.');
     const options=saleLots(stock,p);
     ensure(options.length,'El producto «'+name+'» no tiene unidades disponibles.');
     const day=excelDay(fifth,epoch1904);if(day)days.add(day);
     const chosen=third?options.find(l=>importKey(l.ref)===importKey(third)):options.length===1?options[0]:null;
     ensure(!third||chosen,'El lote indicado no está disponible para este producto. Déjalo vacío para elegirlo en la página.');
     return {num,name:p.name,product:p.id,qty,options,lot:chosen?.id??'',price:fourth==null?null:unit(fourth,0,'el precio de venta'),fallback:p.price};
   }catch(e){throw Error('Fila '+num+' · '+e.message)}
 });
 ensure(days.size<=1,'Hay varias fechas en el archivo. Carga una plantilla por venta.');
 return {rows,day:[...days][0]};
}
async function readUpload(){
 const draft=upload,revision=++draft.revision,file=$('#xlsxFile').files[0];
 draft.rows=[];$('#save').disabled=true;$('#error').textContent='';$('#sheetPreview').textContent=file?'Leyendo archivo…':'';
 if(!file)return;
 try{
   const {matrix,epoch1904}=await readWorkbook(file,draft.type);
   const {rows,day}=prepareUpload(matrix,draft.type,epoch1904);
   if(upload!==draft||draft.revision!==revision||mode!=='import'||!$('#modal').open)return;
   draft.rows=rows;draft.id=crypto.randomUUID();
   if(day)$('#sheetDay').value=day;
   showPreview();
 }catch(e){
   if(upload===draft&&draft.revision===revision&&mode==='import'&&$('#modal').open){$('#sheetPreview').textContent='';$('#error').textContent=e.message}
 }
}
function importLines(draft){

 return draft.rows.map(r=>{
   if(draft.type==='entry')return {product:r.product,newName:r.name,qty:r.qty,price:r.price,recommended:r.recommended};
   const lot=r.options.find(l=>l.id===r.lot);
   ensure(lot,'Fila '+r.num+' · Elige un lote para '+r.name+'.');
   const recommended=lot.recommended??r.fallback;
   return {product:r.product,lot:lot.id,qty:r.qty,recommended,price:r.price??recommended,cost:lot.cost};
 });
}
function showPreview(){
 const draft=upload,sale=draft.type==='sale';
 const titles=sale?['Fila','Producto','Cantidad','Lote · costo · saldo','Precio de venta']:['Fila','Producto','Cantidad','Costo unitario','Recomendado'];
 const markup=draft.rows.map((r,i)=>{
   let values;
   if(sale){
     const chosen=r.options.find(l=>l.id===r.lot);
     const price=r.price??(chosen?(chosen.recommended??r.fallback):null);
     values='<td><select aria-label="Lote para fila '+r.num+'" data-upload-row="'+i+'"><option value="">Elegir lote</option>'+r.options.map(l=>'<option value="'+l.id+'" '+(l.id===r.lot?'selected':'')+'>'+esc(l.ref)+(l.id.startsWith('pending-')?' (costo estimado)':'')+' · '+money(l.cost)+' · '+lotBalanceLabel(l)+'</option>').join('')+'</select></td><td>'+(price===null?'Por definir':money(price))+'</td>';
   }else values='<td>'+money(r.price)+'</td><td>'+money(r.recommended)+'</td>';
   return '<tr><td>'+r.num+'</td><td>'+esc(r.name)+(!sale?'<small class="sheet-status">'+(r.product?'Existente':'Se creará')+'</small>':'')+'</td><td>'+r.qty+'</td>'+values+'</tr>';
 }).join('');
 $('#sheetPreview').innerHTML='<h3>Vista previa · '+draft.rows.length+' líneas</h3><div class="tablewrap"><table><thead><tr>'+titles.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+markup+'</tbody></table></div><div id="sheetTotals" class="subtotal"></div>';
 $('#sheetPreview').onchange=e=>{if(e.target.matches('[data-upload-row]')){draft.rows[+e.target.dataset.uploadRow].lot=e.target.value;showPreview()}};
 try{
   const lines=importLines(draft),total=lines.reduce((n,l)=>n+l.qty*l.price,0);
   $('#sheetTotals').innerHTML='<b>Total '+money(total)+'</b>'+(sale?'<span>Ganancia bruta '+money(total-lines.reduce((n,l)=>n+l.qty*l.cost,0))+'</span>':'');
   $('#error').textContent='';$('#save').disabled=false;
 }catch(e){$('#error').textContent=e.message;$('#save').disabled=true}
}
async function saveImport(){
 if(!upload?.rows.length)return;
 busy=true;$('#save').disabled=true;$('#xlsxFile').disabled=true;
 try{
   const a={type:upload.type,importId:upload.id,lines:importLines(upload)};
   if(upload.type==='sale')a.saleDay=$('#sheetDay').value;
   await write(a);
 }catch(e){$('#error').textContent=e.message}
 finally{busy=false;$('#save').disabled=false;if($('#xlsxFile'))$('#xlsxFile').disabled=false}
}

function editInventoryCost(id){
 const choices=lots().filter(l=>l.product===id).sort((a,b)=>Number(a.id.startsWith('pending-'))-Number(b.id.startsWith('pending-')));
 open('inventoryCost','Editar costo · '+name(id),'<label>Lote<select id="costLot">'+choices.map(l=>'<option value="'+l.id+'" data-product="'+id+'" data-cost="'+l.cost+'" data-sold="'+((l.qty??0)-l.left)+'">'+esc(l.id.startsWith('pending-')?'Costo base del producto':l.ref+' · '+lotBalanceLabel(l))+'</option>').join('')+'</select></label><label>Costo unitario (COP)<input id="newCost" type="number" min="0" step="1" required></label><p id="costEffect"></p>','Guardar costo');
 function show(){const o=$('#costLot').selectedOptions[0];$('#newCost').value=o.dataset.cost;$('#costEffect').textContent=o.value.startsWith('pending-')?'Este costo se propone en nuevos ingresos y ventas sin lote.':'Unidades vendidas de este lote: '+o.dataset.sold+'. La corrección recalcula su ganancia.'}
 $('#costLot').onchange=show;show();
}
async function saveInventoryCost(){
 const o=$('#costLot').selectedOptions[0];busy=true;$('#save').disabled=true;
 try{await write({type:'inventoryCost',id:o.dataset.product,lot:o.value,previous:Number(o.dataset.cost),cost:Number($('#newCost').value)})}
 catch(e){$('#error').textContent=e.message}finally{busy=false;$('#save').disabled=false}
}
