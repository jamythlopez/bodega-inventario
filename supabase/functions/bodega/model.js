function roundQty(n){return Number(n.toFixed(6))}
function validQty(n,sale){return Number.isFinite(n)&&n>=0&&(!sale||n>0)&&n<=999999999&&roundQty(n)===n}
function check(value,msg){if(!value)throw new Error(msg)}
function number(value,min){check(Number.isSafeInteger(value)&&value>=min&&value<=99999999999,'Revisa las cantidades y los valores en pesos.');return value}
function balance(s,excludeSale){
  const lots=new Map(s.products.map(p=>['pending-'+p.id,{id:'pending-'+p.id,product:p.id,left:0,qty:0,cost:p.baseCost??0,recommended:p.price}]));
  for(const m of s.moves.filter(m=>m.type==='entry'))for(const l of m.lines)lots.set(l.id,{...l,left:l.qty,ref:m.ref,date:m.date});
  for(const m of s.moves.filter(m=>m.type==='sale'&&m.id!==excludeSale))for(const l of m.lines)lots.get(l.lot).left=roundQty(lots.get(l.lot).left-l.qty);
  return lots;
}
function apply(s,a){
  const ids=()=>crypto.randomUUID();
  const edited=a.moveId?s.moves.find(m=>m.id===a.moveId&&m.type===a.type):null;
  if(a.moveId)check(edited&&(edited.version??null)===a.version,'El movimiento cambió. Vuelve a abrirlo antes de editar.');
  const lots=balance(s,edited?.id);
  if(a.type==='inventoryCost'){
    const p=s.products.find(x=>x.id===a.id&&!x.hidden);
    const lot=lots.get(a.lot);
    check(p&&lot&&lot.product===p.id&&lot.cost===a.previous,'El costo cambió. Abre de nuevo el inventario.');
    const cost=number(a.cost,0);
    if(a.lot==='pending-'+p.id){p.baseCost=cost;p.version=ids();return}
    const entry=s.moves.find(m=>m.type==='entry'&&m.lines.some(l=>l.id===a.lot));
    const line=entry.lines.find(l=>l.id===a.lot);
    check((line.qty*cost<=Number.MAX_SAFE_INTEGER),'Importe demasiado alto.');
    for(const sale of s.moves.filter(m=>m.type==='sale')){
      for(const sold of sale.lines.filter(l=>l.lot===line.id)){
        check((sold.qty*cost<=Number.MAX_SAFE_INTEGER),'Importe demasiado alto.');
        sold.cost=cost;sale.version=ids();
      }
    }
    line.cost=line.price=cost;entry.version=ids();return;
  }
  if(a.type==='product'||a.type==='editProduct'){
    const existing=a.type==='editProduct'?s.products.find(p=>p.id===a.id&&!p.hidden):null;
    if(a.type==='editProduct')check(existing&&(existing.version??null)===a.version,'El producto cambió. Vuelve a abrirlo antes de editar.');
    const name=String(a.name||'').trim();
    check(name.length>0&&name.length<=100,'Escribe un nombre de máximo 100 caracteres.');
    check(!s.products.some(p=>p!==existing&&!p.hidden&&p.name.toLocaleLowerCase()===name.toLocaleLowerCase()),'Ya existe un producto con este nombre.');
    const price=number(a.price,0);
    if(existing)Object.assign(existing,{name,price,photo:a.photo||(a.removePhoto?'':existing.photo),version:ids()});
    else s.products.push({id:ids(),name,photo:a.photo||'',price});
  }else if(a.type==='removeProduct'){
    const p=s.products.find(p=>p.id===a.id);
    check(p&&!p.hidden,'Producto no disponible.');
    check(![...lots.values()].some(l=>l.product===p.id&&l.left!==0),'Este producto aún tiene existencias. Revisa sus movimientos antes de eliminarlo.');
    if(s.moves.some(m=>m.lines.some(l=>l.product===p.id)))p.hidden=true;
    else s.products=s.products.filter(p=>p.id!==a.id);
  }else if(a.type==='removeMove'){
    const m=s.moves.find(m=>m.id===a.id);
    check(m,'El registro ya fue eliminado.');
    if(m.type==='entry')check(m.lines.every(l=>lots.get(l.id).left===l.qty),'Hay ventas que usan este ingreso. Elimina primero esas ventas.');
    if(m.type==='sale')for(const l of m.lines)s.products.find(p=>p.id===l.product).hidden=false;
    s.moves=s.moves.filter(x=>x!==m);
  }else{
    check(['entry','sale'].includes(a.type)&&Array.isArray(a.lines)&&a.lines.length>0&&a.lines.length<=200,'Agrega al menos un producto (máximo 200 líneas).');
    const imported=!edited&&typeof a.importId==='string';
    if(imported){
      check(/^[0-9a-f-]{36}$/i.test(a.importId),'Identificador de carga inválido.');
      if(s.moves.some(m=>m.importId===a.importId))return;
    }
    const newProducts=[];
    const key=name=>name.trim().normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('es');
    const saleDay=a.type==='sale'?a.saleDay:null;
    const entryDay=a.type==='entry'?(a.entryDay??edited?.entryDay??null):null;
    for(const day of [saleDay,entryDay]){
      if(day==null)continue;
      const parsed=new Date(day+'T12:00:00Z');
      check(typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===day,'Selecciona una fecha válida.');
    }
    const updates=new Map();
    const oldLines=new Map(edited?.lines.map((line,index)=>[line.id,{...line,lotNumber:line.lotNumber??index+1}]));
    let lotNumber=Math.max(edited?.lotSequence??0,...[...oldLines.values()].map(line=>line.lotNumber));
    const usedIds=new Set();
    const lines=a.lines.map(row=>{
      const old=row.lineId?oldLines.get(row.lineId):null;
      if(row.lineId){
        check(old&&!usedIds.has(old.id),'La línea ya no existe o está repetida.');
        usedIds.add(old.id);
      }
      let p=s.products.find(p=>p.id===row.product&&(!p.hidden||old?.product===p.id));
      if(imported&&a.type==='entry'&&!row.product){
        const name=String(row.newName||'').trim();
        check(name&&name.length<=100,'Revisa el nombre del producto nuevo.');
        check(!s.products.some(x=>!x.hidden&&key(x.name)===key(name)),'El catálogo cambió. Vuelve a cargar la plantilla.');
        p=newProducts.find(x=>key(x.name)===key(name));
        if(!p){p={id:ids(),name,price:number(row.recommended,0),photo:''};newProducts.push(p)}
      }
      check(p,'Selecciona un producto disponible.');
      check(validQty(row.qty,a.type==='sale'),'Cantidad inválida. Usa hasta seis decimales; en ventas debe ser mayor que cero.');
      const qty=row.qty,price=number(row.price,0);
      let cost=price,recommended=row.recommended;
      if(a.type==='sale'){
        const lot=lots.get(row.lot);
        check(lot&&lot.product===p.id,'La cantidad supera el saldo del lote elegido.');
        lot.left=roundQty(lot.left-qty);cost=row.lot==='pending-'+p.id?number(row.cost??0,0):lot.cost;
        recommended=number(recommended??lot.recommended??p.price,0);
        if(row.updateRecommendation){
          check(!updates.has(lot.id)||updates.get(lot.id)===recommended,'Usa el mismo precio recomendado para las líneas que actualizan el mismo lote.');
          updates.set(lot.id,recommended);
        }
      }
      check((qty*Math.max(price,cost)<=Number.MAX_SAFE_INTEGER),'El importe supera el límite permitido.');
      // Keep a catalog cost even for products imported with zero stock.
      // Do not overwrite a previously assigned or manually edited base cost.
      if(a.type==='entry'&&p.baseCost==null){p.baseCost=price;p.version=ids()}
      return {id:old?.id??ids(),...(a.type==='entry'?{lotNumber:old?.lotNumber??++lotNumber}:{}),product:p.id,lot:a.type==='sale'?row.lot:null,qty,price,cost,recommended:number(recommended??p.price,0)};
    });
    const affectedSales=[];
    if(edited?.type==='entry'){
      const replacement=new Map(lines.map(line=>[line.id,line]));
      for(const old of edited.lines){
        const sold=old.qty-lots.get(old.id).left;
        if(!sold)continue;
        const next=replacement.get(old.id);
        check(next&&next.product===old.product,'Un lote de este ingreso ya tiene '+sold+' unidades vendidas. Conserva el lote y su producto al editar.');
        if(next.cost!==old.cost){
          for(const sale of s.moves.filter(m=>m.type==='sale')){
            for(const line of sale.lines.filter(l=>l.lot===old.id)){
              check((line.qty*next.cost<=Number.MAX_SAFE_INTEGER),'El importe supera el límite permitido.');
              affectedSales.push({sale,line,cost:next.cost});
            }
          }
        }
      }
    }
    for(const {sale,line,cost} of affectedSales){line.cost=cost;sale.version=ids()}
    s.products.push(...newProducts);
    if(updates.size)for(const entry of s.moves.filter(m=>m.type==='entry')){
      for(const line of entry.lines)if(updates.has(line.id)){line.recommended=updates.get(line.id);entry.version=ids()}
    }
    const data={...(a.type==='entry'?{lotSequence:lotNumber}:{}),saleDay,entryDay,note:String(a.note||'').slice(0,150),lines};
    if(edited){
      Object.assign(edited,data,{version:ids()});
      if(edited.type==='sale')for(const p of s.products){
        if(p.hidden&&[...lots.values()].some(l=>l.product===p.id&&l.left>0))p.hidden=false;
      }
      return;
    }
    const serial=++s.serial;
    s.moves.push({id:ids(),type:a.type,...(imported?{importId:a.importId}:{}),ref:(a.type==='sale'?'V-':'I-')+String(serial).padStart(4,'0'),date:new Date().toISOString(),...data});
  }
}
export { apply };
