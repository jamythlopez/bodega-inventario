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
const map=new Map(list.map(l=>[l.id,l]));for(const m of state.moves.filter(m=>m.type==='sale'&&m.id!==excludeSale))for(const l of m.lines)map.get(l.lot).left-=l.qty;return list}
const sum=(m,key)=>m.lines.reduce((n,l)=>n+l.qty*l[key],0);
const btn=(label,act,cls='',id='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" data-id="'+esc(id)+'">'+label+'</button>';
const empty=(k,title,sub)=>'<div class="empty">'+tile(k)+'<strong>'+title+'</strong><small>'+sub+'</small></div>';
function table(list){
return '<div class="tablewrap"><table><thead><tr><th>Registro</th><th>Tipo</th><th>Fecha</th><th>Unidades</th><th>Total</th><th>Acciones</th></tr></thead><tbody>'+list.map(m=>'<tr><td>'+btn(m.ref,'detail','link',m.id)+'</td><td><span class="pill '+m.type+'">'+(m.type==='sale'?'Venta':'Ingreso')+'</span></td><td>'+displayDate(m)+'</td><td>'+m.lines.reduce((n,l)=>n+l.qty,0)+'</td><td><b>'+money(sum(m,'price'))+'</b></td><td>'+btn('Editar','editMove','link',m.id)+'</td></tr>').join('')+'</tbody></table></div>'+(!list.length?empty('list','Aún no hay movimientos','Tus registros aparecerán aquí.'): '');
}
function render(){
 $('#crumb').textContent=view;
 $('nav').innerHTML=Object.entries(pages).map(([n,k])=>btn(icon(k)+n,'nav',n===view?'active':'',n)).join('');
 const all=[...state.moves].reverse(),sales=all.filter(m=>m.type==='sale'),stock=lots();
 const stats=[['box','','Valor del inventario',stock.reduce((n,l)=>n+l.left*l.cost,0),stock.reduce((n,l)=>n+l.left,0)+' unidades disponibles'],['sale','gold','Ventas totales',sales.reduce((n,m)=>n+sum(m,'price'),0),sales.length+' ventas registradas'],['chart','green','Ganancia bruta',sales.reduce((n,m)=>n+sum(m,'price')-sum(m,'cost'),0),'Ventas menos costo vendido']];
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
function catalog(query){
 const products=goods().filter(p=>normalizedName(p.name).includes(normalizedName(query)))
   .sort((a,b)=>a.name.localeCompare(b.name,'es'));
 const grouped=new Map();
 for(const lot of lots()){
   if(lot.left===0)continue;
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
   const quantity=stock.reduce((n,l)=>n+l.left,0);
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
 el.innerHTML=(sale?'<label>Producto<select class="pid">'+products.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label>':entryPicker())+
   (sale?'<label>Lote y costo de compra<select class="lot"></select></label><label class="manual-cost" hidden>Costo unitario estimado (COP)<input class="cost-estimate" type="number" min="0" step="1" value="0"></label>':'')+
   '<div class="line-prices"><label>Cantidad<input class="qty" type="number" min="1" step="1" value="1" required></label>'+
   (sale?amount('Precio recomendado','recommended')+amount('Precio de venta','price'):amount('Costo unitario','price')+amount('Precio recomendado','recommended'))+'</div>'+
   (sale?'<label class="update-recommendation"><input type="checkbox" class="update"> Guardar el recomendado para futuras ventas de este lote</label>':'')+btn('Quitar línea','drop','link');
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
   '<option value="'+l.id+'" data-cost="'+l.cost+'" data-recommended="'+(l.recommended??product.price)+'">'+l.ref+' · Costo '+money(l.cost)+' · '+l.left+' disponibles</option>').join('');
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
 (ls.map(l=>'<div class="detail">'+l.ref+' · Costo '+money(l.cost)+' · Recomendado '+money(l.recommended??p.price)+' · <b>'+l.left+' disponibles</b></div>').join('')||'<p>Sin ingresos registrados.</p>')+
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

const templates={"entry": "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", "sale": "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"};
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
     const p=matches[0],qty=unit(quantity,1,'la cantidad');
     if(type==='entry')return {num,name:p?.name??name,product:p?.id,qty,price:unit(third,0,'el costo unitario'),recommended:unit(fourth,0,'el precio recomendado')};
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
     values='<td><select aria-label="Lote para fila '+r.num+'" data-upload-row="'+i+'"><option value="">Elegir lote</option>'+r.options.map(l=>'<option value="'+l.id+'" '+(l.id===r.lot?'selected':'')+'>'+esc(l.ref)+(l.id.startsWith('pending-')?' (costo estimado)':'')+' · '+money(l.cost)+' · '+l.left+' uds.</option>').join('')+'</select></td><td>'+(price===null?'Por definir':money(price))+'</td>';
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
 open('inventoryCost','Editar costo · '+name(id),'<label>Lote<select id="costLot">'+choices.map(l=>'<option value="'+l.id+'" data-product="'+id+'" data-cost="'+l.cost+'" data-sold="'+((l.qty??0)-l.left)+'">'+esc(l.id.startsWith('pending-')?'Costo base del producto':l.ref+' · '+l.left+' disponibles')+'</option>').join('')+'</select></label><label>Costo unitario (COP)<input id="newCost" type="number" min="0" step="1" required></label><p id="costEffect"></p>','Guardar costo');
 function show(){const o=$('#costLot').selectedOptions[0];$('#newCost').value=o.dataset.cost;$('#costEffect').textContent=o.value.startsWith('pending-')?'Este costo se propone en nuevos ingresos y ventas sin lote.':'Unidades vendidas de este lote: '+o.dataset.sold+'. La corrección recalcula su ganancia.'}
 $('#costLot').onchange=show;show();
}
async function saveInventoryCost(){
 const o=$('#costLot').selectedOptions[0];busy=true;$('#save').disabled=true;
 try{await write({type:'inventoryCost',id:o.dataset.product,lot:o.value,previous:Number(o.dataset.cost),cost:Number($('#newCost').value)})}
 catch(e){$('#error').textContent=e.message}finally{busy=false;$('#save').disabled=false}
}
