(()=>{
'use strict';
const $=id=>document.getElementById(id), out=$('text'), url=name=>new URL('deps/'+name,location.href).href;
let pdf,photo,worker,source='',busy=false,stopped=false,progress=0,total=1;
function status(s){$('status').textContent=s}
function count(){
 const n=out.value.match(/\S+/g)?.length||0;
 $('join').disabled=$('view').disabled=!n||busy;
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
 restart();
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
// PDF.js can emit several text runs for one word, including a run for each font.
function pdfText(items){
 let result='',last=null;
 for(const item of items){
  const s=item.str||'';
  if(last&&s&&!/\s$/.test(result)&&!/^\s/.test(s)){
   const [a,b,,,x,y]=last.transform,dx=item.transform[4]-x,dy=item.transform[5]-y;
   const norm=Math.hypot(a,b)||1,em=Math.max(1,Math.min(item.height,last.height)||norm);
   const gap=(dx*a+dy*b)/norm-last.width;
   const rise=Math.abs(dy*a-dx*b)/norm;
   if(rise>em*.8)result+='\n';
   else if(last.dir!=='ltr'||gap>em*.14||gap< -em*.15)result+=' ';
  }
  result+=s;
  if(s)last=item;
  if(item.hasEOL){result+='\n';last=null}
 }
 return result.trim();
}
let wordList,original=null,corrected=null;
async function dictionary(){
 if($('lang').value==='eng')return null;
 if(!wordList)wordList=fetch('es/index.dic').then(async response=>{
  if(!response.ok)throw Error('dictionary');
  const words=new Set();
  for(const entry of (await response.text()).split(/\r?\n/)){
   const word=entry.split('/')[0];
   if(word)words.add(word.toLowerCase());
  }
  if(!words.has('filosofía'))throw Error('dictionary');
  return words;
 }).catch(()=>{wordList=null;return null});
 return wordList;
}
function cleanSpaces(raw,words){
 let fixes=0;
 const text=raw.normalize('NFC').replace(/[\u200b\ufeff]/g,'')
  .replace(/[ \t\u00a0]+/g,' ').replace(/^ +| +$/gm,'')
  .replace(/ +([,.;:!?…%)\]»])/g,'$1').replace(/([¿¡(\[«]) +/g,'$1');
 if(!words)return {text,fixes};
 const known=w=>words.has(w)||w.length>4&&w.endsWith('s')&&words.has(w.slice(0,-1));
 // Keep valid pairs (e.g. "por que", "de más") and preserve line breaks.
 const tokens=text.split(/(\p{L}+)/u);
 for(let i=1;i+2<tokens.length;i+=2){
  if(tokens[i+1]!==' '||!/^\p{Ll}+$/u.test(tokens[i+2]))continue;
  const left=tokens[i].toLowerCase(),right=tokens[i+2],whole=left+right;
  if(whole.length<5||!known(whole)||known(left)&&known(right))continue;
  if(left.length===1&&known(right)||right.length===1&&known(left))continue;
  if(/^[A-ZÁÉÍÓÚÑ]{2,}$/.test(tokens[i]))continue;
  tokens[i]+=right;tokens[i+1]=tokens[i+2]='';i+=2;fixes++;
 }
 return {text:tokens.join(''),fixes};
}
function clearVersions(){
 original=corrected=null;$('compare').hidden=true;
}
$('compare').onclick=()=>{
 if(original===null)return;
 const showOriginal=out.value===corrected;
 out.value=showOriginal?original:corrected;
 $('compare').textContent=showOriginal?'Ver corrección':'Ver sin corregir';
 $('hint').textContent='Se exportará la versión visible. Al editarla se cierra la comparación.';
 forget();reading(out.hidden);count();
};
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
 restart();stopped=false;out.value='';lock(true);$('bar').value=0;total=b-a+1;
 let empty=[],done=0,fixes=0;
 const rawPages=[];
 const words=await dictionary();
 try{
  for(let i=a;i<=b&&!stopped;i++){
   progress=i-a;status('Leyendo página '+i+' de '+b+'…');
   const page=pdf?await pdf.getPage(i):null;
   let text='';
   if(page&&$('mode').value==='auto'){
    const content=await page.getTextContent().catch(()=>({items:[]}));
    text=pdfText(content.items);
    if(!/[\p{L}\p{N}]/u.test(text))text='';
   }
   const canvas=await draw(page,i,!!text);
   if(!text&&!stopped)text=await recognize(canvas,i);
   canvas.width=1;page?.cleanup();
   if(!text)empty.push(i);
   else {
    rawPages.push(text);
    const cleaned=cleanSpaces(text,words);
    fixes+=cleaned.fixes;
    out.value+=(out.value?'\n\n':'')+cleaned.text;
   }
   done++;$('bar').value=done/total;count();
  }
  status((stopped?'Lectura detenida. ':'Lectura terminada. ')+done+' de '+total+' pág.'+(empty.length?' Sin texto en '+empty.slice(0,10).join(', ')+(empty.length>10?'…':'')+'.':' Revisa el resultado antes de descargarlo.'));
 }catch(e){console.error(e);status('No se pudo completar la lectura. Se conservó el texto obtenido. Verifica tu conexión o prueba con menos páginas.')}
 finally{
  worker?.terminate();worker=null;lock(false);
  const raw=rawPages.join('\n\n');
  if(raw!==out.value){
   original=raw;corrected=out.value;
   $('compare').textContent='Ver sin corregir';$('compare').hidden=false;
   $('hint').textContent=(fixes?'Uniones sugeridas por el diccionario: '+fixes+'. ':'Espaciado ajustado. ')+'Compara las versiones antes de editar.';
  }
  if(!words&&$('lang').value!=='eng')status($('status').textContent+' No se cargó el diccionario español.');
 }
};
const faces={
 'Georgia':'Georgia, serif','Times New Roman':'"Times New Roman", Times, serif',
 'Garamond':'Garamond, "EB Garamond", serif','Arial':'Arial, Helvetica, sans-serif',
 'Verdana':'Verdana, Geneva, sans-serif','Sistema':'system-ui, sans-serif'
};
const controls=['face','size','leading','align'], pref='noema.ocr.format.v1';
let previous=null;
function typography(){
 return 'font-family:'+faces[$('face').value]+';font-size:'+$('size').value+'pt;line-height:'+$('leading').value+';text-align:'+$('align').value+';overflow-wrap:anywhere;';
}
function apply(){
 for(const node of [out,$('reader'),$('printed')]){
  const height=node.style.height;
  node.style.cssText=typography();
  if(height)node.style.height=height;
 }
 try{localStorage.setItem(pref,JSON.stringify(controls.map(id=>$(id).value)))}catch{}
}
let saved=[];
try{saved=JSON.parse(localStorage.getItem(pref))||[]}catch{}
controls.forEach((id,i)=>{
 const field=$(id);
 if([...field.options].some(o=>o.value===saved[i]))field.value=saved[i];
 field.onchange=apply;
});
apply();
function reading(on){
 $('reader').hidden=!on;out.hidden=on;
 $('reader').textContent=on?out.value:'';
 $('view').textContent=on?'Editar texto':'Vista de lectura';
 $('view').setAttribute('aria-pressed',String(on));
}
$('view').onclick=()=>reading($('reader').hidden);
function forget(){
 previous=null;$('undo').hidden=true;
}
function restart(){
 clearVersions();forget();reading(false);
 $('hint').textContent='Une los renglones cortados. Las líneas en blanco separan párrafos.';
}
out.addEventListener('input',()=>{if(original!==null)$('hint').textContent='Editando la versión seleccionada.';clearVersions();forget()});
$('join').onclick=()=>{
 const merged=out.value.replace(/[ \t]*\n[ \t]*/g,'\n').split(/\n{2,}/).map(block=>
  block.replace(/\u00ad\n/g,'').replace(/-\n(?=\p{Ll})/gu,'-').replace(/\n(?![•▪–—]|\d+[.)] |[-*] )/g,' ')
 ).join('\n\n');
 if(merged===out.value){$('hint').textContent='No hay renglones para unir.';return}
 clearVersions();previous=out.value;out.value=merged;$('undo').hidden=false;
 $('hint').textContent='Revisa los párrafos y guiones. Puedes deshacer la unión antes de editar.';
 reading(out.hidden);count();
};
$('undo').onclick=()=>{
 if(previous===null)return;
 out.value=previous;forget();reading(out.hidden);count();
 $('hint').textContent='Se restauraron los saltos de línea.';
};
function rich(){
 const box=document.createElement('div');
 for(const part of out.value.split(/\n{2,}/)){
  const p=document.createElement('p');
  p.style.cssText=typography()+'margin:0 0 1em;';
  part.split('\n').forEach((line,i)=>{if(i)p.append(document.createElement('br'));p.append(document.createTextNode(line))});
  box.append(p);
 }
 return box.innerHTML;
}
$('copy').onclick=async()=>{
 try{
  await navigator.clipboard.write([new ClipboardItem({
   'text/html':new Blob([rich()],{type:'text/html'}),
   'text/plain':new Blob([out.value],{type:'text/plain'})
  })]);
  $('note').textContent='Copiado con formato para aplicaciones compatibles.';
 }catch{
  try{await navigator.clipboard.writeText(out.value);$('note').textContent='Texto copiado sin formato.'}
  catch{reading(false);out.select();$('note').textContent='Texto seleccionado. Usa la opción Copiar de tu dispositivo.'}
 }
};
const title=()=>source.replace(/\.[^.]+$/,'')||'Texto de NOEMA';
function save(data,ext,mime){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([data],{type:mime}));link.download=title()+'.'+ext;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
$('txt').onclick=()=>save(out.value,'txt','text/plain;charset=utf-8');
$('print').onclick=()=>{$('printed').textContent=out.value;window.print()};
window.addEventListener('beforeprint',()=>$('printed').textContent=out.value);
window.addEventListener('afterprint',()=>$('printed').textContent='');
$('epub').onclick=()=>{
 const esc=s=>s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const t=esc(title()),lang=$('lang').value==='eng'?'en':'es',bin=fflate.strToU8;
 const body=out.value.split(/\n{2,}/).map(p=>'<p style="'+esc(typography()).replaceAll('"','&quot;')+'">'+esc(p).replaceAll('\n','<br/>')+'</p>').join('');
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
