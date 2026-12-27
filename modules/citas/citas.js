(()=>{
'use strict';
const $=id=>document.getElementById(id),key='noema.citas.v1',db=window.noemaCSL;
const labels={title:'Título del texto',author:'Autoría · un autor por línea',year:'Año de publicación',locator:'Página citada',edition:'Edición',volume:'Volumen',publisher:'Editorial','publisher-place':'Ciudad de publicación',translator:'Traducción',editor:'Edición a cargo de',page:'Páginas de la obra',issue:'Número',genre:'Tipo de tesis',issued:'Fecha de publicación',accessed:'Fecha de consulta',URL:'URL',DOI:'DOI','original-date':'Año de la obra original'};
const types={
 book:'publisher edition translator editor volume publisher-place original-date DOI URL',
 chapter:'container-title page publisher editor translator edition volume publisher-place DOI URL',
 'entry-dictionary':'container-title page publisher editor translator edition volume publisher-place DOI URL accessed',
 'article-journal':'container-title volume issue page DOI URL',
 webpage:'container-title URL accessed',
 thesis:'genre publisher publisher-place URL DOI'
};
const containers={chapter:'Título del libro','entry-dictionary':'Diccionario','article-journal':'Revista',webpage:'Sitio web'};
let items=[],editing=null,timer,delay,valid=false;
try{items=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
const notify=s=>{$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',2700)};
function fields(data={}){
 const type=$('kind').value;
 $('fields').replaceChildren();
 for(const name of ['title','author',type==='webpage'?'issued':'year','locator',...types[type].split(' ')]){
  const label=document.createElement('label'),area=name==='author',input=document.createElement(area?'textarea':'input');
  label.textContent=name==='container-title'?containers[type]:name==='publisher'&&type==='thesis'?'Universidad':name==='page'&&type!=='article-journal'?'Páginas del capítulo o entrada':labels[name];
  if(['author','title','container-title','URL','DOI','publisher','editor','translator'].includes(name))label.className='wide';
  input.name=name;
  if(area)input.rows=2;
  if(['issued','accessed'].includes(name))input.type='date';
  if(['year','original-date'].includes(name))input.inputMode='numeric';
  input.placeholder=({title:'Título tal como aparece en la fuente',author:'Apellidos, Nombres o institución',editor:'Apellidos, Nombres',translator:'Apellidos, Nombres',locator:'Ej. 42 o 42–45',page:'Ej. 23–51',year:'Ej. 2024',edition:'Ej. 2',DOI:'10.…',URL:'https://…',genre:'Ej. Tesis de maestría'})[name]||'';
  input.value=data[name]||'';
  label.append(input);$('fields').append(label);
 }
}
function draft(){
 const data=Object.fromEntries([...new FormData($('fields'))].map(([k,v])=>[k,v.trim()]));
 return {id:editing||'draft',type:$('kind').value,data};
}
function convert({id,type,data}){
 const result={id,type};
 for(let [k,v] of Object.entries(data)){
  if(!v||k==='locator')continue;
  v=v.replace(/[<>]/g,c=>c==='<'?'‹':'›');
  if(['author','translator','editor'].includes(k)){
   result[k]=v.split(/[\n;]+/).map(x=>x.trim()).filter(Boolean).map(x=>{
    const [family,...names]=x.split(',');
    return names.length?{family:family.trim(),given:names.join(',').trim()}:{literal:x};
   });
  }else if(['year','issued','original-date','accessed'].includes(k)){
   result[k==='year'?'issued':k]={'date-parts':[v.split('-').map(Number)]};
  }else result[k]=k==='DOI'?v.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i,''):v;
 }
 return result;
}
function format(rows){
 const map=new Map(rows.map(r=>[r.id,convert(r)]));
 const engine=new CSL.Engine({retrieveLocale:lang=>db[lang]||db['es-ES'],retrieveItem:id=>map.get(id)},db[$('style').value],'es-ES',true);
 engine.updateItems([...map.keys()]);
 const [meta,entries]=engine.makeBibliography();
 return {engine,entries:entries.map((html,i)=>({html:html.replace(/(<\/div>)\s*(<div class="csl-right-inline")/g,'$1 $2'),id:meta.entry_ids[i][0]}))};
}
function buttons(enable){
 $('save').disabled=!enable;
 document.querySelectorAll('.preview button').forEach(b=>b.disabled=!enable);
}
function preview(){
 const r=draft(),d=r.data;
 valid=false;buttons(false);
 $('badge').textContent=$('style').selectedOptions[0].text;
 $('label').textContent=$('style').value==='chicago-notes-bibliography'?'Nota al pie':'Cita en el texto';
 $('quote').textContent='—';$('ref').textContent='—';
 if(!d.title){$('tip').textContent='Escribe el título para empezar.';return}
 for(const k of ['year','original-date'])if(d[k]&&!/^[1-9]\d{0,3}$/.test(d[k])){$('tip').textContent='Revisa el año. Usa solo cifras.';return}
 if(d.URL&&!/^https?:\/\/[^\s/]+/i.test(d.URL)){$('tip').textContent='Incluye https:// o http:// en la URL.';return}
 try{
  const {engine,entries}=format(editing?items.map(x=>x.id===editing?r:x):[...items,r]);
  const cite={id:r.id};
  if(d.locator){cite.label='page';cite.locator=d.locator.replace(/[<>]/g,'')}
  $('quote').innerHTML=engine.makeCitationCluster([cite]);
  $('ref').innerHTML=entries.find(e=>e.id===r.id).html;
  const missing=['author',d.year===undefined?'issued':'year','publisher','container-title','page','volume','issue','URL','genre'].filter(k=>d[k]===''&&!(k==='URL'&&r.type!=='webpage')).map(k=>k==='author'?'autor':k==='container-title'?containers[r.type]:k==='publisher'&&r.type==='thesis'?'universidad':labels[k].toLowerCase());
  $('tip').textContent=missing.length?'Completa si consta en la fuente · '+missing.join(', '):'Verifica los datos con la edición que consultaste.';
  valid=true;buttons(true);
 }catch(e){console.error(e);$('tip').textContent='No se pudo generar la cita. Revisa los datos.'}
}
function list(){
 $('count').textContent='('+items.length+')';
 $('bib').textContent=items.length?'':'Aquí aparecerán las referencias que añadas.';
 $('download').disabled=document.querySelector('[data-copy=bib]').disabled=!items.length;
 if(!items.length)return;
 for(const {id,html} of format(items).entries){
  const article=document.createElement('article');
  article.innerHTML=html;
  const edit=document.createElement('button'),remove=document.createElement('button');
  edit.textContent='Editar';remove.textContent='Eliminar';
  edit.onclick=()=>{const row=items.find(x=>x.id===id);editing=id;$('kind').value=row.type;fields(row.data);$('save').textContent='Guardar cambios';preview();document.querySelector('.cit').scrollIntoView()};
  remove.onclick=()=>{if(confirm('¿Eliminar esta referencia de tu bibliografía?')){items=items.filter(x=>x.id!==id);persist();if(editing===id)reset();else preview()}};
  article.append(edit,remove);$('bib').append(article);
 }
}
function persist(){
 try{localStorage.setItem(key,JSON.stringify(items))}catch{$('privacy').textContent='No se pudo guardar en este navegador. Descarga la bibliografía antes de salir.'}
 list();
}
function reset(){editing=null;fields();$('save').textContent='Añadir a la bibliografía';preview()}
$('reset').onclick=reset;
$('save').onclick=()=>{
 preview();if(!valid)return;
 const row=draft();
 if(editing){items=items.map(x=>x.id===editing?row:x);notify('Cambios guardados')}
 else{
 if(items.some(x=>x.type===row.type&&JSON.stringify({...x.data,locator:''})===JSON.stringify({...row.data,locator:''})))return notify('Esta fuente ya está en tu bibliografía.');
 row.id='s'+Date.now();items.push(row);notify('Referencia añadida');
 }
 editing=row.id;$('save').textContent='Guardar cambios';persist();preview();
};
$('kind').onchange=()=>{fields(draft().data);preview()};
$('style').onchange=()=>{list();preview()};
$('fields').oninput=()=>{clearTimeout(delay);buttons(false);delay=setTimeout(preview,130)};
$('fields').onsubmit=e=>e.preventDefault();
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{
 const node=$(b.dataset.copy).cloneNode(true);
 node.querySelectorAll('button').forEach(x=>x.remove());
 node.querySelectorAll('.csl-entry').forEach(x=>x.style.marginBottom='10pt');
 const plain=[...node.querySelectorAll('.csl-entry')].map(x=>x.textContent.trim()).join('\n\n')||node.textContent.trim();
 const html=node.innerHTML;
 try{
 await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([plain],{type:'text/plain'})})]);
 }catch{
 const t=document.createElement('textarea');t.value=plain;document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();if(!ok)return notify('Selecciona el texto y cópialo manualmente.');
 }
 notify('Texto copiado');
});
$('download').onclick=()=>{
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(items.map(convert),null,2)],{type:'application/json'}));
 a.download='NOEMA-bibliografia.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
fields();list();preview();
})();
