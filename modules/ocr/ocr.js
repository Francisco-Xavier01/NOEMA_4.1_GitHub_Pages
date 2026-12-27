(()=>{
'use strict';
const $=id=>document.getElementById(id), out=$('text'), url=name=>new URL('deps/'+name,location.href).href;
let pdf,photo,worker,source='',busy=false,stopped=false,progress=0,total=1;
function status(s){$('status').textContent=s}
function count(){
 const n=out.value.match(/\S+/g)?.length||0;
 $('join').disabled=$('view').disabled=!n||busy;
 $('noteCount').textContent=notes.value.trim()?'· Incluidas al exportar':'';
 $('sup').disabled=$('move').disabled=busy||!n;
 $('words').textContent=n+(n===1?' palabra':' palabras');
 for(const b of $('downloads').children)b.disabled=(!n&&!notes.value.trim())||busy;
 $('note').textContent='Descarga tus cambios antes de cerrar la página.';
}
function lock(on){
 busy=on;navigation();notes.readOnly=on;if(on)modeMark(false);out.readOnly=on;
 for(const id of ['pick','lang','mode','from','to','ink','footMode'])$(id).disabled=on;
 $('start').disabled=on||!source;$('clear').disabled=on||!(source||combined());
 $('stop').hidden=$('bar').hidden=!on;
 count();
}
function reset(){
 areas.clear();overrides.clear();detected.clear();uncertain.clear();shown=1;thumbCanvas=null;restart();
 pdf?.destroy();photo?.close();pdf=photo=null;source='';
 $('from').value=1;$('file').value='';$('filename').textContent='o arrastra aquí un PDF, JPG, PNG o WebP';
 $('sheet').hidden=$('range').hidden=true;
 $('preview').width=1;out.value='';$('printed').textContent='';
 status('Elige un archivo para comenzar.');lock(false);
}
function discard(){return !combined().trim()||confirm('¿Reemplazar el texto actual? Descarga primero cualquier cambio que quieras conservar.')}
$('clear').onclick=()=>{if(discard())reset()};
out.oninput=()=>{count();$('clear').disabled=!(source||combined())};
$('pick').onclick=()=>$('file').click();
$('file').onchange=e=>openFile(e.target.files[0]);
for(const kind of ['dragover','dragleave','drop'])$('pick').addEventListener(kind,e=>{
 e.preventDefault();$('pick').classList.toggle('over',kind==='dragover');
 if(kind==='drop'&&!busy)openFile(e.dataTransfer.files[0]);
});
async function draw(page,n,thumb){
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false});
 const box=page?page.getViewport({scale:1}):photo;
 const scale=Math.min(thumb?1.2:page?3.5:3,(thumb?720:2800)/Math.max(box.width,box.height));
 c.width=Math.max(1,Math.ceil(box.width*scale));c.height=Math.max(1,Math.ceil(box.height*scale));
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
 if(page)await page.render({annotationMode:0,canvasContext:ctx,viewport:page.getViewport({scale})}).promise;
 else ctx.drawImage(photo,0,0,c.width,c.height);
 thumbCanvas=document.createElement('canvas');
 const ratio=Math.min(1,720/Math.max(c.width,c.height));
 thumbCanvas.width=c.width*ratio;thumbCanvas.height=c.height*ratio;
 thumbCanvas.getContext('2d').drawImage(c,0,0,thumbCanvas.width,thumbCanvas.height);
 shown=n;showThumb();
 return c;
}
const overrides=new Map(),detected=new Map(),uncertain=new Set();
let shown=1,thumbCanvas,loading=false;
// Marked rectangles are saved in original image coordinates, never in the file.
const areas=new Map(),preview=$('preview'),notes=$('notes');
let marking=false,drag=null,rotation=0;
function modeMark(on){
 marking=on;drag=null;preview.classList.toggle('marking',on);
 $('mark').setAttribute('aria-pressed',String(on));
 $('mark').textContent=on?'Terminar selección':'Omitir zona';
}
function rotatePoint([x,y],angle){
 return angle===90?[1-y,x]:angle===180?[1-x,1-y]:angle===270?[y,1-x]:[x,y];
}
function point(e){
 const b=preview.getBoundingClientRect(),limit=x=>Math.min(1,Math.max(0,x));
 return rotatePoint([limit((e.clientX-b.left)/b.width),limit((e.clientY-b.top)/b.height)],(360-rotation)%360);
}
function paintAreas(canvas,n,angle,overlay){
 const ctx=canvas.getContext('2d'),list=areas.get(n)||[];
 ctx.save();ctx.fillStyle=overlay?'rgba(196,80,40,.36)':'white';ctx.strokeStyle='#c45028';
 for(const box of overlay&&drag?[...list,drag]:list){
  const [x,y]=rotatePoint(box[0],angle),[u,v]=rotatePoint(box[1],angle);
  const args=[x*canvas.width,y*canvas.height,(u-x)*canvas.width,(v-y)*canvas.height];
  ctx.fillRect(...args);if(overlay)ctx.strokeRect(...args);
 }
 ctx.restore();
}
function filterScan(c,n){
 if($('ink').checked){
  const ctx=c.getContext('2d');
  for(let y=0;y<c.height;y+=128){
   const image=ctx.getImageData(0,y,c.width,Math.min(128,c.height-y)),d=image.data;
   for(let i=0;i<d.length;i+=4){
    const min=Math.min(d[i],d[i+1],d[i+2]),max=Math.max(d[i],d[i+1],d[i+2]);
    if(max-min>38&&max-min>max*.28)d[i]=d[i+1]=d[i+2]=255;
   }
   ctx.putImageData(image,0,y);
  }
 }
 paintAreas(c,n,0,false);
}
$('mark').onclick=()=>{modeMark(!marking);showThumb()};
preview.onpointerdown=e=>{
 if(!marking||busy||loading||!e.isPrimary)return;
 preview.setPointerCapture(e.pointerId);
 drag=[point(e),point(e)];e.preventDefault();
};
preview.onpointermove=e=>{
 if(drag&&e.isPrimary){drag[1]=point(e);showThumb()}
};
preview.onpointercancel=()=>{drag=null;showThumb()};
preview.onpointerup=e=>{
 if(!drag||!e.isPrimary)return;
 drag[1]=point(e);
 if(Math.abs(drag[1][0]-drag[0][0])>.005&&Math.abs(drag[1][1]-drag[0][1])>.005){
  if(!areas.has(shown))areas.set(shown,[]);
  areas.get(shown).push(drag);
  status('Se omitirá el área marcada al extraer de nuevo. El original se conserva.');
 }
 drag=null;showThumb();
};
$('unmark').onclick=()=>{areas.get(shown)?.pop();showThumb()};
const raised='⁰¹²³⁴⁵⁶⁷⁸⁹';
const superscript=s=>s.replace(/[0-9]/g,x=>raised[+x]);
const digits=s=>s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g,x=>raised.indexOf(x));
function combined(){
 return [out.value,notes.value.trim()?'Notas al pie\n\n'+notes.value.trim():''].filter(Boolean).join('\n\n');
}
function addNote(value){
 notes.value+=(notes.value?'\n\n':'')+value.trim();
 $('foot').open=true;
}
function editSelection(action){
 const a=out.selectionStart,b=out.selectionEnd,s=out.value.slice(a,b);
 if(!s.trim()||action==='sup'&&!/^[0-9⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}$/.test(s)){
  $('hint').textContent=action==='sup'?'Selecciona solo el número de la llamada, de una a tres cifras.':'Selecciona el texto de la nota para moverlo.';return;
 }
 if(action==='move')addNote(s);
 out.setRangeText(action==='move'?'':s===digits(s)?superscript(s):digits(s),a,b,'select');
 out.dispatchEvent(new Event('input'));out.focus();
 $('hint').textContent=action==='sup'?'Selecciona el número de nuevo para invertir el formato.':'Nota trasladada. Puedes editarla abajo.';
}
$('sup').onclick=()=>editSelection('sup');
$('move').onclick=()=>editSelection('move');
notes.oninput=()=>{count();$('clear').disabled=!(source||combined())};
// A numbered lower-page line must be smaller than the body or have a matching call.
function separate(lines,height,n,part,raw){
 if(!$('footMode').checked||lines.length<2)return raw;
 const sizes=lines.filter(l=>l.y<height*.68&&l.text.length>=6).map(l=>l.h).sort((a,b)=>a-b);
 if(!sizes.length)return raw;
 const typical=sizes[Math.floor(sizes.length/2)];
 const label=/^\s*(?:\[(\d{1,3})\]|([1-9]\d{0,2}|[¹²³⁴⁵⁶⁷⁸⁹][⁰¹²³⁴⁵⁶⁷⁸⁹]{0,2})[.)]?)(?:\s+)(?=\S)/u;
 const number=l=>{const m=l.text.match(label);return m?digits(m[1]||m[2]):''};
 const first=lines.findIndex((l,i)=>{
  if(!i||l.y<height*.60||l.text.trim().length<6||!number(l))return false;
  const k=number(l),before=lines.slice(0,i).map(x=>x.text).join(' ');
  return l.h<typical*.88||before.includes('['+k+']')||before.includes(superscript(k))||before.match(new RegExp('[.!?]'+k+'(?![0-9])'));
 });
 if(first<0)return raw;
 const selected=lines.slice(first);
 // Avoid moving later body paragraphs when a numbered item is a list.
 if(selected.some(l=>l.h>typical*1.08&&l.text.length>16))return raw;
 let body=lines.slice(0,first).map(l=>l.text).join('\n');
 const blocks=[];
 for(const l of selected){
  const k=number(l);
  if(k){
   const mark=superscript(k);
   body=body.replaceAll('['+k+']',mark)
    .replace(new RegExp('([.!?;»”])'+k+'(?![0-9])','gu'),(m,p,offset,input)=>/\d/.test(input[offset-1]||'')?m:p+mark);
   blocks.push(mark+' '+l.text.replace(label,''));
  }else blocks[blocks.length-1]+=' '+l.text.trim();
 }
 addNote((pdf?'Pág. '+n:'Imagen')+part+'\n'+blocks.join('\n\n'));
 return body.trim();
}
function digital(items,page,n){
 const raw=pdfText(items);
 if(!$('footMode').checked||page.rotate)return raw;
 const lines=[],height=page.view[3]-page.view[1];
 for(const item of items){
  if(!item.str?.trim()){
   if(item.str&&lines.length)lines.at(-1).runs.push(item);
   continue;
  }
  const h=item.height||Math.abs(item.transform[3]),y=page.view[3]-item.transform[5],last=lines.at(-1);
  if(last&&Math.abs(y-last.y)<last.h*.68){
   const isCall=/^\d{1,3}$/.test(item.str.trim())&&h<last.h*.88&&last.y-y>last.h*.15;
   last.runs.push(isCall?{...item,str:superscript(item.str)}:item);
   last.h=Math.max(last.h,h);
  }else lines.push({y,h,runs:[item]});
 }
 for(const l of lines)l.text=pdfText(l.runs).replace(/\s+([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/gu,'$1');
 return separate(lines,height,n,'',raw);
}
// Re-read only short, ambiguous tokens. A recognized number must match a footer.
async function scanned(data,canvas,n,part){
 const height=canvas.height;
 const lines=(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.map(l=>({
  y:l.bbox.y1,h:l.bbox.y1-l.bbox.y0,text:l.text.trim(),words:l.words||[]
 }))));
 const ids=new Set();
 for(const l of lines){
  const m=l.text.match(/^\[?([1-9]\d{0,2})[.)\]]?\s+\S/);
  if(l.y>=height*.60&&m)ids.add(m[1]);
 }
 if(ids.size){
  let retries=0;
  for(const l of lines){
   if(l.y>height*.78||stopped)continue;
   for(const w of l.words){
    if(!/^[*'’‘"“”°º¹²³⁴⁵⁶⁷⁸⁹⁰0-9]{1,3}$/u.test(w.text))continue;
    const {x0,y0,x1,y1}=w.bbox;
    const index=l.text.lastIndexOf(w.text);
    if(index<1||!/[.!?;»”]\s*$/u.test(l.text.slice(0,index)))continue;
    if(/^\d+$/.test(w.text)&&y1>l.y-l.h*.12)continue;
    if(x1-x0>l.h*1.6||retries>=8)continue;
    retries++;
    const patch=document.createElement('canvas'),ctx=patch.getContext('2d');
    const pad=Math.max(3,Math.round(l.h*.075)),width=x1-x0+2*pad,ht=y1-y0+2*pad;
    const k=Math.min(4,320/Math.max(width,ht));
    patch.width=width*k;patch.height=ht*k;
    ctx.fillStyle='white';ctx.fillRect(0,0,patch.width,patch.height);
    ctx.drawImage(canvas,x0-pad,y0-pad,width,ht,0,0,patch.width,patch.height);
    const reread=(await worker.recognize(patch,{tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'})).data;
    const num=reread.text.trim();
    if(ids.has(num)&&reread.confidence>=65){
     l.text=l.text.slice(0,index).trimEnd()+superscript(num)+l.text.slice(index+w.text.length);
    }
   }
  }
 }
 return separate(lines,height,n,part,data.text.trim());
}

const settings=n=>overrides.get(n)||{turn:'auto',layout:'auto'};
function turnCanvas(c,angle){
 if(!angle)return c;
 const dst=document.createElement('canvas'),ctx=dst.getContext('2d');
 const sideways=angle%180!==0;
 dst.width=sideways?c.height:c.width;dst.height=sideways?c.width:c.height;
 ctx.translate(dst.width/2,dst.height/2);
 ctx.rotate(angle*Math.PI/180);
 ctx.drawImage(c,-c.width/2,-c.height/2);
 return dst;
}
// Density along rows and columns. Ignore outer borders, often dark in book scans.
function projections(c){
 const small=document.createElement('canvas'),k=Math.min(1,1100/Math.max(c.width,c.height));
 const w=small.width=Math.max(1,Math.round(c.width*k)),h=small.height=Math.max(1,Math.round(c.height*k));
 const ctx=small.getContext('2d');ctx.drawImage(c,0,0,w,h);
 const px=ctx.getImageData(0,0,w,h).data;
 const rows=new Float32Array(h),cols=new Float32Array(w);
 for(let y=Math.ceil(.08*h);y<.92*h;y++)for(let x=Math.ceil(.08*w);x<.92*w;x++){
  const ink=Math.max(0,235-px[4*(y*w+x)+1]);
  cols[x]+=ink;rows[y]+=ink;
 }
 return {rows,cols};
}
function variation(v){
 const radius=2;
 let s=0,q=0,n=0;
 for(let i=Math.max(radius,Math.ceil(v.length*.1));i<Math.min(v.length-radius,.9*v.length);i++){
  let x=0;
  for(let j=-radius;j<=radius;j++)x+=v[i+j];
  s+=x;q+=x*x;n++;
 }
 return Math.max(0,n*q/(1+s*s)-1);
}
function angleFor(c,n){
 const turn=settings(n).turn;
 if(turn!=='auto')return Number(turn);
 const {rows,cols}=projections(c);
 return variation(cols)>variation(rows)*1.23?270:0;
}
function seam(c,n){
 const layout=settings(n).layout;
 if(layout==='one')return 0;
 if(layout==='two')return Math.floor(c.width/2);
 if(c.width<c.height*1.06||c.width>c.height*2.2)return 0;
 const {cols}=projections(c),w=cols.length;
 const mean=(a,b)=>{
  const start=Math.floor(a*w),end=Math.floor(b*w);
  let sum=0;for(let i=start;i<end;i++)sum+=cols[i];
  return sum/Math.max(1,end-start);
 };
 const side=Math.min(mean(.14,.4),mean(.6,.86));
 if(!side)return 0;
 let best=Infinity,pos=.5;
 for(let i=46;i<=54;i++){
  const x=i/100;
  const gap=mean(x-.014,x+.014)/side;
  const score=gap+Math.abs(x-.5)*4;
  if(score<best){pos=x;best=score}
 }
 return best<.52?Math.floor(c.width*pos):0;
}
function display(c,n,angle,cut){
 const v=$('preview'),ratio=Math.min(1,720/Math.max(c.width,c.height));
 v.width=c.width*ratio;v.height=c.height*ratio;
 const ctx=v.getContext('2d');ctx.drawImage(c,0,0,v.width,v.height);
 if(cut){ctx.fillStyle='#158575';ctx.fillRect(cut*ratio-1,0,2,v.height)}
 rotation=angle;paintAreas(v,n,angle,true);
 shown=n;
 $('caption').textContent=(pdf?'Página '+n+' de '+pdf.numPages:'Imagen')+
  (angle?' · '+(angle===270?'90° izquierda':angle===90?'90° derecha':'180°'):'')+
  (cut?' · Izquierda → derecha':' · Una página');
 $('turn').value=settings(n).turn;$('layout').value=settings(n).layout;
 $('sheet').hidden=false;
 $('navPages').hidden=!pdf||pdf.numPages===1;
 navigation();
}
function navigation(){
 $('prev').disabled=busy||loading||shown===1;
 $('next').disabled=busy||loading||!pdf||shown>=pdf.numPages;
 $('mark').disabled=busy||loading;$('unmark').disabled=busy||loading||!areas.get(shown)?.length;
 for(const id of ['turn','layout'])$(id).disabled=busy||loading;
}
function showThumb(){
 const a=detected.get(shown)??angleFor(thumbCanvas,shown),c=turnCanvas(thumbCanvas,a);
 display(c,shown,a,seam(c,shown));
}
for(const id of ['turn','layout'])$(id).onchange=()=>{
 detected.delete(shown);overrides.set(shown,{turn:$('turn').value,layout:$('layout').value});
 showThumb();status('Ajuste de esta página guardado para la próxima extracción.');
};
async function browse(n){
 if(loading||busy||!pdf||n<1||n>pdf.numPages)return;
 modeMark(false);loading=true;navigation();$('start').disabled=$('pick').disabled=$('clear').disabled=true;
 try{await draw(await pdf.getPage(n),n,true)}
 catch{status('No fue posible mostrar la página.')}
 finally{loading=false;lock(false)}
}
$('prev').onclick=()=>browse(shown-1);
$('next').onclick=()=>browse(shown+1);
function crop(c,x,width){
 const part=document.createElement('canvas');
 part.width=width;part.height=c.height;
 part.getContext('2d').drawImage(c,x,0,width,c.height,0,0,width,c.height);
 return part;
}
async function readScan(raw,n){
 let angle=angleFor(raw,n);filterScan(raw,n);
 async function attempt(a){
  const c=turnCanvas(raw,a),cut=seam(c,n);
  display(c,n,a,cut);
  let confidence=0,parts=[];
  for(const [x,w] of cut?[[0,cut],[cut,c.width-cut]]:[[0,c.width]]){
   const part=cut?crop(c,x,w):c;
   const data=await recognize(part,n,$('footMode').checked);
   const result=await scanned(data,part,n,cut?(x?' · derecha':' · izquierda'):'');
   if(cut)part.width=1;
   confidence+=data.confidence||0;parts.push(result);
  }
  if(c!==raw)c.width=1;
  return {angle:a,cut,confidence:confidence/parts.length,text:parts.filter(Boolean).join('\n\n')};
 }
 if(angle&&settings(n).turn==='auto'){
  // Compare a short strip in both directions before processing a whole spread.
  const image=turnCanvas(raw,angle),cut=seam(image,n);
  const test=document.createElement('canvas');
  test.width=Math.min(1200,cut||image.width);
  test.height=Math.min(340,Math.round(image.height*.3));
  test.getContext('2d').drawImage(image,-Math.round(((cut||image.width)-test.width)/2),-Math.round(image.height*.29));
  image.width=1;
  const left=await recognize(test,n);
  if(!stopped&&left.confidence<82){
   const right=await recognize(turnCanvas(test,180),n);
   if(right.text.trim()&&right.confidence>left.confidence+5)angle=90;
  }
 }
 const best=await attempt(angle);
 detected.set(n,best.angle);
 if(best.confidence<60)uncertain.add(n);
 display(turnCanvas(thumbCanvas,best.angle),n,best.angle,best.cut*(angle%180?thumbCanvas.height/raw.height:thumbCanvas.width/raw.width));
 return best.text;
}
async function openFile(file){
 if(!file||busy||loading||!discard())return;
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
async function recognize(canvas,n,blocks=false){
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
 if(stopped)return {text:'',confidence:0};
 return (await worker.recognize(canvas,{},{text:true,blocks})).data;
}
$('stop').onclick=()=>{stopped=true;status('Deteniendo al terminar la página actual…')};
$('start').onclick=async()=>{
 const a=pdf?+$('from').value:1,b=pdf?+$('to').value:1;
 if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||a>b||b>(pdf?.numPages||1))return status('Revisa el intervalo de páginas.');
 if(!discard())return;
 uncertain.clear();detected.clear();restart();stopped=false;out.value='';lock(true);$('bar').value=0;total=b-a+1;
 let empty=[],done=0,fixes=0;
 const rawPages=[];
 const words=await dictionary();
 try{
  for(let i=a;i<=b&&!stopped;i++){
   progress=i-a;status('Leyendo página '+i+' de '+b+'…');
   const page=pdf?await pdf.getPage(i):null;
   let text='';
   if(page&&!areas.get(i)?.length&&$('mode').value==='auto'&&settings(i).turn==='auto'&&settings(i).layout==='auto'){
    const content=await page.getTextContent().catch(()=>({items:[]}));
    text=digital(content.items,page,i);
    if(!/[\p{L}\p{N}]/u.test(text))text='';
   }
   const canvas=await draw(page,i,!!text);
   if(text&&(angleFor(canvas,i)||seam(canvas,i))&&text.length<60){
    canvas.width=1;
    const full=await draw(page,i,false);
    text=await readScan(full,i);full.width=1;
   }else if(!text&&!stopped)text=await readScan(canvas,i);
   else if(text)display(thumbCanvas,i,0,0);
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
  if(uncertain.size)status('Lectura poco fiable en pág. '+[...uncertain].slice(0,10).join(', ')+'. Comprueba el giro y usa el PDF original o una foto más nítida. '+$('status').textContent);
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
 $('manual').hidden=on;$('reader').hidden=!on;out.hidden=on;
 $('reader').textContent=on?out.value:'';
 $('view').textContent=on?'Editar texto':'Vista de lectura';
 $('view').setAttribute('aria-pressed',String(on));
}
$('view').onclick=()=>reading($('reader').hidden);
function forget(){
 previous=null;$('undo').hidden=true;
}
function restart(){
 notes.value='';$('foot').open=false;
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
 for(const part of combined().split(/\n{2,}/)){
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
   'text/plain':new Blob([combined()],{type:'text/plain'})
  })]);
  $('note').textContent='Copiado con formato para aplicaciones compatibles.';
 }catch{
  try{await navigator.clipboard.writeText(combined());$('note').textContent='Texto copiado sin formato.'}
  catch{reading(false);out.select();$('note').textContent='Texto seleccionado. Usa la opción Copiar de tu dispositivo.'}
 }
};
const title=()=>source.replace(/\.[^.]+$/,'')||'Texto de NOEMA';
function save(data,ext,mime){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([data],{type:mime}));link.download=title()+'.'+ext;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
$('txt').onclick=()=>save(combined(),'txt','text/plain;charset=utf-8');
$('print').onclick=()=>{$('printed').textContent=combined();window.print()};
window.addEventListener('beforeprint',()=>$('printed').textContent=combined());
window.addEventListener('afterprint',()=>$('printed').textContent='');
$('epub').onclick=()=>{
 const esc=s=>s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const t=esc(title()),lang=$('lang').value==='eng'?'en':'es',bin=fflate.strToU8;
 const body=combined().split(/\n{2,}/).map(p=>'<p style="'+esc(typography()).replaceAll('"','&quot;')+'">'+esc(p).replaceAll('\n','<br/>')+'</p>').join('');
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
