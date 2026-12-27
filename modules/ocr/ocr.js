(()=>{
'use strict';
const $=id=>document.getElementById(id), out=$('text'), url=name=>new URL('deps/'+name,location.href).href;
let pdf,photo,worker,source='',busy=false,stopped=false,progress=0,total=1;
function status(s){$('status').textContent=s}
function count(){
 const n=out.value.match(/\S+/g)?.length||0;
 $('words').textContent=n+(n===1?' palabra':' palabras');
 for(const b of $('downloads').children)b.disabled=!n||busy;
 $('note').textContent='Descarga tus cambios antes de cerrar la página.';
}
function lock(on){
 busy=on;out.readOnly=on;
 for(const id of ['pick','lang','mode','from','to'])$(id).disabled=on;
 $('start').disabled=on||!source;$('clear').disabled=on||!(source||out.value);
 $('stop').hidden=$('bar').hidden=!on;
 count();
}
function reset(){
 pdf?.destroy();photo?.close();pdf=photo=null;source='';
 $('from').value=1;$('file').value='';$('filename').textContent='o arrastra aquí un PDF, JPG, PNG o WebP';
 $('sheet').hidden=$('range').hidden=true;
 $('preview').width=1;out.value='';$('printed').textContent='';
 status('Elige un archivo para comenzar.');lock(false);
}
function discard(){return !out.value.trim()||confirm('¿Reemplazar el texto actual? Descarga primero cualquier cambio que quieras conservar.')}
$('clear').onclick=()=>{if(discard())reset()};
out.oninput=()=>{count();$('clear').disabled=!(source||out.value)};
$('pick').onclick=()=>$('file').click();
$('file').onchange=e=>openFile(e.target.files[0]);
for(const kind of ['dragover','dragleave','drop'])$('pick').addEventListener(kind,e=>{
 e.preventDefault();$('pick').classList.toggle('over',kind==='dragover');
 if(kind==='drop'&&!busy)openFile(e.dataTransfer.files[0]);
});
async function draw(page,n,thumb){
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false});
 const box=page?page.getViewport({scale:1}):photo;
 const scale=Math.min(thumb?1.2:page?3:2,(thumb?720:2600)/Math.max(box.width,box.height));
 c.width=Math.max(1,Math.ceil(box.width*scale));c.height=Math.max(1,Math.ceil(box.height*scale));
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
 if(page)await page.render({canvasContext:ctx,viewport:page.getViewport({scale})}).promise;
 else ctx.drawImage(photo,0,0,c.width,c.height);
 const v=$('preview'),ratio=Math.min(1,720/Math.max(c.width,c.height));
 v.width=c.width*ratio;v.height=c.height*ratio;v.getContext('2d').drawImage(c,0,0,v.width,v.height);
 $('caption').textContent=pdf?'Página '+n+' de '+pdf.numPages:'Imagen original';
 $('sheet').hidden=false;
 return c;
}
async function openFile(file){
 if(!file||busy||!discard())return;
 reset();lock(true);$('stop').hidden=$('bar').hidden=true;status('Abriendo documento…');
 try{
  if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   const lib=await import('./deps/pdf.min.mjs');
   lib.GlobalWorkerOptions.workerSrc=url('pdf.worker.min.mjs');
   pdf=await lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,enableXfa:false,stopAtErrors:false}).promise;
   $('from').value=1;$('to').value=$('from').max=$('to').max=pdf.numPages;
   $('range').hidden=pdf.numPages===1;
  }else if(/^image\/(png|jpeg|webp)$/.test(file.type))photo=await createImageBitmap(file);
  else throw Error('type');
  await draw(pdf?await pdf.getPage(1):null,1,true);
  source=file.name;$('filename').textContent=source;
  status(pdf?pdf.numPages+' pág. · Puedes extraer solo el intervalo que necesitas.':'Imagen lista. Comprueba el idioma y pulsa «Extraer texto».');
 }catch(e){
  reset();status(e.name==='PasswordException'?'Usa una copia del PDF sin contraseña.':'No se pudo abrir el archivo. Prueba con un PDF, JPG, PNG o WebP válido.');
 }finally{lock(false)}
}
async function recognize(canvas,n){
 if(!worker){
  status('Preparando el reconocimiento de texto…');
  worker=await Tesseract.createWorker($('lang').value,1,{
   workerPath:url('worker.min.js'),workerBlobURL:false,corePath:url('tesseract-core-lstm.wasm.js'),langPath:url('').replace(/\/$/,''),
   logger:m=>{if(!stopped&&m.status==='recognizing text'){
    $('bar').value=(progress+m.progress)/total;
    status('Reconociendo página '+(progress+Number($('from').value||1))+' · '+Math.round(m.progress*100)+' %');
   }},errorHandler:()=>{}
  });
 }
 if(stopped)return '';
 return (await worker.recognize(canvas)).data.text.trim();
}
$('stop').onclick=()=>{stopped=true;status('Deteniendo al terminar la página actual…')};
$('start').onclick=async()=>{
 const a=pdf?+$('from').value:1,b=pdf?+$('to').value:1;
 if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||a>b||b>(pdf?.numPages||1))return status('Revisa el intervalo de páginas.');
 if(!discard())return;
 stopped=false;out.value='';lock(true);$('bar').value=0;total=b-a+1;
 let empty=[],done=0;
 try{
  for(let i=a;i<=b&&!stopped;i++){
   progress=i-a;status('Leyendo página '+i+' de '+b+'…');
   const page=pdf?await pdf.getPage(i):null;
   let text='';
   if(page&&$('mode').value==='auto'){
    const content=await page.getTextContent().catch(()=>({items:[]}));
    text=content.items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join('').replace(/ +\n/g,'\n').trim();
    if(!/[\p{L}\p{N}]/u.test(text))text='';
   }
   const canvas=await draw(page,i,!!text);
   if(!text&&!stopped)text=await recognize(canvas,i);
   canvas.width=1;page?.cleanup();
   if(!text)empty.push(i);
   else out.value+=(out.value?'\n\n':'')+text;
   done++;$('bar').value=done/total;count();
  }
  status((stopped?'Lectura detenida. ':'Lectura terminada. ')+done+' de '+total+' pág.'+(empty.length?' Sin texto en '+empty.slice(0,10).join(', ')+(empty.length>10?'…':'')+'.':' Revisa el resultado antes de descargarlo.'));
 }catch(e){console.error(e);status('No se pudo completar la lectura. Se conservó el texto obtenido. Verifica tu conexión o prueba con menos páginas.')}
 finally{worker?.terminate();worker=null;lock(false)}
};
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(out.value);$('note').textContent='Texto copiado.'}
 catch{out.select();$('note').textContent='Texto seleccionado. Usa la opción Copiar de tu dispositivo.'}
};
const title=()=>source.replace(/\.[^.]+$/,'')||'Texto de NOEMA';
function save(data,ext,mime){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([data],{type:mime}));link.download=title()+'.'+ext;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
$('txt').onclick=()=>save(out.value,'txt','text/plain;charset=utf-8');
$('print').onclick=()=>{$('printed').textContent=out.value;window.print()};
window.addEventListener('afterprint',()=>$('printed').textContent='');
$('epub').onclick=()=>{
 const esc=s=>s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const t=esc(title()),lang=$('lang').value==='eng'?'en':'es',bin=fflate.strToU8;
 const body=out.value.split(/\n{2,}/).map(p=>'<p>'+esc(p).replaceAll('\n','<br/>')+'</p>').join('');
 const doc=(s,extra='')=>bin('<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="'+lang+'" '+extra+'><head><title>'+t+'</title></head><body>'+s+'</body></html>');
 const files={
 'mimetype':[bin('application/epub+zip'),{level:0}],
 'META-INF/container.xml':bin('<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
 'book.opf':bin(`<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:${crypto.randomUUID()}</dc:identifier><dc:title>${t}</dc:title><dc:language>${lang}</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0,19)}Z</meta></metadata><manifest><item id="text" href="text.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="text"/></spine></package>`),
 'nav.xhtml':doc('<nav epub:type="toc"><h1>Índice</h1><ol><li><a href="text.xhtml">'+t+'</a></li></ol></nav>','xmlns:epub="http://www.idpf.org/2007/ops"'),
 'text.xhtml':doc(body)
 };
 save(fflate.zipSync(files),'epub','application/epub+zip');
};
lock(false);
})();
