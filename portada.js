// La ficha de cada evaluación y el carrusel se alimentan del mismo catálogo que el HTML inicial.
(() => {
'use strict';
const data=JSON.parse(document.getElementById('datos-portada').textContent);
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const date=(d,options={day:'numeric',month:'long',year:'numeric'})=>new Date((d.length===7?d+'-01':d)+'T12:00:00Z').toLocaleDateString('es-PE',{timeZone:'America/Lima',...options});
const months=day=>date(day,{month:'long',year:'numeric'});
const reloj = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function ahora(){return reloj.format(new Date()).replace(',','').split(' ')}
let [today,localTime]=ahora();
const originales = [...$('calendar-events').children];
const archivo = $('calendar-past-events');
function archivar() {
 const vencidos=originales.filter(n=>n.dataset.fecha<today && n.parentElement!==archivo);
 for(const n of vencidos){
    const estado=n.querySelector('.event-state');
    if(estado){estado.textContent='Fecha pasada';estado.hidden=false}
    const registro=n.querySelector('.registration-state');
    if(registro)registro.hidden=true;
    archivo.prepend(n);
 }
 $('calendar-archive').hidden=!archivo.children.length;
}
archivar();
function toggle(btn,div){$(div).hidden=!$(div).hidden;$(btn).setAttribute('aria-expanded',!$(div).hidden)}
const menu=document.querySelector('.menu');
menu.onclick=()=>menu.setAttribute('aria-expanded',$('nav').classList.toggle('on'));
$('calendar-controls').hidden=false;
const searchSave=['',''];
let tech=false,limit=6;
const acronyms=new Set(data.schools.map(s=>norm(s.s)));
function options(id,all,values){$(id).replaceChildren(new Option(all,''),...values.map(x=>new Option(id==='month'?months(x):x,x)))}
function actualizarMeses(){
 const actual=$('month').value;
 const fechas=(tech?data.tech:data.universities).map(e=>e.fecha).filter(d=>d && d>=today.slice(0,d.length));
 const disponibles=new Set(fechas.map(d=>d.slice(0,7)));
 options('month','Todos',[...disponibles].sort());
 if(disponibles.has(actual))$('month').value=actual;
}
function resumenDiario(){
 const manana=new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const proximas=data.universities.filter(e=>e.fecha>=today);
 const lista=new Intl.ListFormat('es-PE');
 function jornada(dia,etiqueta){
  const siglas=new Set(proximas.filter(e=>e.fecha===dia).map(e=>e.name));
  const nombres=siglas.size?esc(lista.format([...siglas])):'Sin exámenes registrados';
  const fecha=date(dia,{day:'numeric',month:'long'});
  return '<strong><time datetime="'+dia+'">'+etiqueta+fecha+'</time></strong> · '+nombres;
 }
 const primera=proximas[0]?.fecha;
 if(!primera)return 'No hay próximas fechas registradas. Consulta el directorio de universidades.';
 if(primera>manana)return 'No hay exámenes registrados para hoy ni mañana.<br>'+jornada(primera,'Próxima fecha, ');
 return jornada(today,'Hoy, ')+'<br>'+jornada(manana,'Mañana, ');
}
function switchList(next){
 searchSave[+tech]=$('query').value;
 tech=next;
 $('query').value=searchSave[+tech];
 $('query').placeholder=tech?'Instituto o ciudad':'Universidad o ciudad';
 $('active').hidden=$('pub').hidden=tech;
 $('formation').hidden=!tech;
 $('kind').value='';
 $('calendar-archive').hidden=tech||!archivo.children.length;
 $('por-mes').hidden=tech;
 $('exact').hidden=!tech;
 $('tech').setAttribute('aria-pressed',tech);
 $('univ').setAttribute('aria-pressed',!tech);
 $('all').setAttribute('href',tech?'/institutos/':'/#directorio');
 const arr=tech?data.tech:data.universities;
 $('month').selectedIndex=0;
 actualizarMeses();
 options('department','Todas',[...new Set(arr.flatMap(e=>e.sedes?Object.keys(e.sedes):[e.zone]))].sort((a,b)=>a.localeCompare(b,'es')));
 update();
}
const shapes={
 pin:'<path d="M20 10c0 5.1-8 12-8 12S4 15.1 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
 go:'<path d="M5 19 19 5M6 5h13v13"/>',
 more:'<path d="m6 9 6 6 6-6"/>',
 closed:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v1"/>',
 open:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 wait:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
 book:'<path d="M12 5Q7 2 2 5v15q5-3 10 0 5-3 10 0V5q-5-3-10 0Zm0 0v15"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7 3v4M17 3v4M9.5 15.5h5m-2.5-2.5v5"/>',
 building:'<path d="M3 9h18L12 3 3 9Zm2 3v6m5-6v6m4-6v6m5-6v6M2 21h20"/>',
 school:'<path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6m4-2v7"/>',
 next:'<path d="m9 6 6 6-6 6"/>',prev:'<path d="m15 6-6 6 6 6"/>',
 pause:'<path d="M9 6v12m6-12v12" stroke-width="3"/>',play:'<path d="m8 5 10 7-10 7Z" fill="currentColor"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>'
};
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24">'+shapes[name]+'</svg>'}
$('univ').insertAdjacentHTML('afterbegin',icon('building'));
$('tech').insertAdjacentHTML('afterbegin',icon('school'));
$('all').insertAdjacentHTML('afterbegin',icon('book'));
const shortDate=d=>date(d,{day:'numeric',month:'short'}).replace(/\.$/,'');
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
function state(e){
 const r=e.inscripcion||{};
 if(r.fin<today && today<=r.fin_extemporaneo)return ['Extemporánea hasta el '+shortDate(r.fin_extemporaneo),true,'open'];
 if(r.fin && (r.fin<today || (r.fin===today && r.hora_cierre && r.hora_cierre<=localTime))) return ['Inscripción cerrada',false,'closed'];
 if(r.inicio && r.inicio>today) return ['Abre el '+shortDate(r.inicio),false,'soon'];
 if(r.fin && r.inicio) return ['Inscripción hasta el '+shortDate(r.fin),true,'open'];
 if(r.abierta_al===today) return ['Inscripción abierta',true,'open'];
 if(r.fin) return ['Cierre el '+shortDate(r.fin),false,'soon'];
 if(tech) return [e.fecha?.length===7?'Día por confirmar':e.periodo||'Examen programado',false,e.fecha?.length===7?'wait':'soon'];
 return ['Plazo por confirmar',false,'wait'];
}
function leaf(e){
 const d=e.fecha;
 if(!d){
  const year=e.proceso.match(/\b20\d{2}\b/)?.[0];
  const caption=year||'Por sede';
  return '<div class="date unknown"><span class="uncertain">'+icon('book')+caption+'</span></div>';
 }
 const exact=d.length===10,year=d.slice(0,4);
 const month=cap(date(d,{month:'long'}));
 const day=exact?Number(d.slice(-2)):'';
 const dow=exact?cap(date(d,{weekday:'short'})).replace('.',''):'';
 return '<time class="date'+(exact?'':' unknown')+'" datetime="'+d+'" aria-label="'+date(d,exact?{weekday:'long',day:'numeric',month:'long',year:'numeric'}:{month:'long',year:'numeric'})+'"><span class="month"><span>'+month+'</span><b>'+month.slice(0,3)+'</b></span>'+
 (exact?'<strong>'+day+'</strong><small><span>'+dow+' · </span>'+year+'</small>':'<span class="uncertain">'+year+'</span>')+'</time>';
}
let visibleItems=[];
function cityLabel(e){
 if(e.sedes?.[$('department').value])return e.sedes[$('department').value];
 return e.institucion==='unica' && e.proceso.endsWith(' · Ica, Chincha y Nasca')?'Ica, Chincha y Nasca':e.city;
}
function card(e,i){
 const r=e.inscripcion||{},[label,open,variant]=state(e),logo=data.logos[e.institucion];
 const reg=r.inicio&&r.fin?'Inscripciones del '+date(r.inicio)+' al '+date(r.fin)+(r.hora_cierre?' a las '+r.hora_cierre:'')+'.':r.fin?'Cierre de inscripciones el '+date(r.fin)+'.':r.abierta_al?'Inscripción abierta al '+date(r.abierta_al)+'. Consulta el cierre con la universidad.':'';
 const notes=e.plazos?.length?e.plazos:[e.nota||(!reg?'Consulta los plazos en la convocatoria.':'')];
 const links=[['guia','Carreras y requisitos'],['resultados','Resultados'],['historial','Historial de admisión'],['cronograma','Cronograma'],['postulacion','Postulación'],['escuela','Escuela superior']].filter(([key])=>e[key]&&e[key]!==e.fuente).map(([key,text])=>'<a href="'+esc(e[key])+'">'+text+icon('go')+'</a>').join('');
 const save=e.fecha?.length===10?'<button class="save-date" data-at="'+i+'" aria-label="Añadir el examen de '+esc(e.name)+' a mi calendario">'+icon('calendar')+'Añadir a mi calendario</button>':'';
 let process=e.proceso,city=cityLabel(e);
 if(process.endsWith(' · '+city))process=process.slice(0,-3-city.length);
 if(city && process.endsWith(', '+city.split(',')[0]))process=process.slice(0,-2-city.split(',')[0].length);
 const cta=e.etiqueta_fuente||/^(?:es\.scribd\.com|diarioahora\.pe)$/.test(new URL(e.fuente,location.href).hostname)?'Ver fuente':e.codigo==='senati'?'Ver por sede':'<span class="cta-word"><span class="verb">Ver </span>convocatoria</span>';
 const badge='<span data-nosnippet class="state '+variant+'">'+icon(variant==='soon'?'wait':variant)+esc(label)+'</span>';
 const place='<span class="place">'+icon('pin')+esc(city)+'</span>';
 return '<article>'+leaf(e)+'<div class="info"><div class="who">'+
 (logo?'<img src="'+logo+'" alt="">':'<span class="emblem">'+icon('school')+'</span>')+
 '<h3'+(tech?' class="institute"':'')+'>'+(e.guia||e.historial?'<a href="'+esc(e.guia||e.historial)+'">'+esc(e.name)+'</a>':esc(e.name))+(tech?'':'<small>'+esc(e.full)+'</small>')+'<span class="compact">'+place+'</span></h3></div>'+
 '<p>'+esc(process)+'</p><div class="facts">'+place+badge+'</div></div>'+
 '<div class="actions"><a class="source" aria-label="'+esc(e.etiqueta_fuente||e.etiqueta||'Ver convocatoria')+' de '+esc(e.name)+'" href="'+esc(e.fuente)+'">'+cta+icon('go')+'</a>'+
 '<button class="expand" aria-controls="extra-'+i+'" aria-expanded="false" aria-label="Detalles de '+esc(e.name)+'">Detalles'+icon('more')+'</button></div>'+
 '<div hidden class="details" id="extra-'+i+'">'+(!tech?'<p class="compact"><strong>'+esc(e.full)+'</strong></p>':'')+(reg?'<p>'+esc(reg)+'</p>':'')+
 notes.filter(Boolean).map(s=>'<p>'+esc(s)+'</p>').join('')+((links||save)?'<div class="detail-actions">'+save+links+'</div>':'')+'</div></article>';
}
function saveDate(e){
 if(e?.fecha?.length!==10)return;
 const clean=s=>String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');
 const start=e.fecha.replaceAll('-',''),end=new Date(Date.parse(e.fecha+'T00:00:00Z')+86400000).toISOString().slice(0,10).replaceAll('-','');
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
 const encoder=new TextEncoder();
 function fold(s){
  let out='',n=0;
  for(const char of s){
   const size=encoder.encode(char).length;
   if(n+size>75){out+='\r\n '; n=1}
   out+=char;n+=size;
  }
  return out;
 }
 const key=Array.from(e.proceso).reduce((acc,c)=>(acc*31+c.codePointAt(0))>>>0,0);
 const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Examenes Peru//Admision//ES','BEGIN:VEVENT',
  'UID:'+e.institucion+'-'+start+'-'+key+'@examenesperu.netlify.app','DTSTAMP:'+stamp,
  'DTSTART;VALUE=DATE:'+start,'DTEND;VALUE=DATE:'+end,'SUMMARY:'+clean(e.name+' - '+e.proceso),
  'LOCATION:'+clean(cityLabel(e)),'DESCRIPTION:'+clean('Confirma la hora y el local en la convocatoria.\n'+e.fuente),
  'URL:'+e.fuente,'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}));
 link.download=e.institucion+'-'+e.fecha+'.ics';link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}
$('list').addEventListener('click',event=>{
 const b=event.target.closest('.save-date');
 if(b)saveDate(visibleItems[Number(b.dataset.at)]);
});
function update(reset=true){
 if(reset)limit=6;
 const q=norm($('query').value.trim()),month=$('month').value,dep=$('department').value,order=Number($('order').value);
 const count=Number(tech&&!!$('kind').value)+Number(!!month)+Number(!!dep)+Number(order===-1)+Number(!tech&&$('public').checked);
 $('filtercount').hidden=!count;$('filtercount').textContent=count;
 const clear=!!(count||q||(tech?$('day'):$('open')).checked);
 $('clear').hidden=!clear;$('all').hidden=clear;
 $('daily-summary').hidden=tech||clear;
 $('senati-link').hidden=!tech||(clear&&!q.includes('senati'));
 if(!tech&&!clear)$('daily-summary').innerHTML=resumenDiario();
 const list=(tech?data.tech:data.universities).filter(e=>{
 if(e.fecha && e.fecha < today.slice(0,e.fecha.length))return false;
 if(tech&&$('kind').value&&e.formacion!==$('kind').value)return false;
 if(tech?($('day').checked&&e.fecha?.length!==10):(($('open').checked&&!state(e)[1])||($('public').checked&&!e.publica)))return false;
 if(month&&!e.fecha?.startsWith(month)||dep&&e.zone!==dep&&!e.sedes?.[dep])return false;
 const sedes=e.sedes?Object.entries(e.sedes).filter(([region])=>!dep||dep===region).flat().join(' '):'';
 const text=norm([e.name,e.full,e.proceso,e.zone,e.city,e.institucion,sedes].join(' '));
 return q.split(/\s+/).every(word=>!tech&&acronyms.has(word)?norm(e.name)===word:text.includes(word));
 }).sort((a,b)=>!a.fecha||!b.fecha?Number(!a.fecha)-Number(!b.fecha):order*a.fecha.localeCompare(b.fecha));
 while(limit<list.length&&list[limit].fecha&&list[limit].fecha===list[limit-1].fecha)limit++;
 const n=Math.min(limit,list.length);
 const candidates=q?data.schools.filter(s=>norm(s.n).includes(q)):[];
 const match=data.schools.find(s=>norm(s.s)===q)||(candidates.length===1?candidates[0]:null);
 const link=match&&!tech?'<a href="'+esc(match.url)+'">Portal de '+esc(match.s)+'</a>':'<a href="'+(tech?'/institutos/':'/#directorio')+'">Abrir directorio completo</a>';
 const vacio=!tech&&q.includes('senati')
    ?'<div class="empty"><strong>Admisión SENATI 2027</strong><p>Consulta el ingreso directo, los requisitos y las fechas por sede.</p><a href="/senati/">Buscar carreras de SENATI</a></div>'
    :'<div class="empty"><strong>Sin fechas para esta búsqueda</strong><p>Prueba a cambiar los filtros o revisa el portal de admisión.</p>'+link+'</div>';
 const shown=list.slice(0,n);visibleItems=shown;
 $('count').textContent=(n<list.length?n+' de ':'')+list.length+(tech?(list.length===1?' convocatoria':' convocatorias'):(list.length===1?' evaluación':' evaluaciones'));
 if(!reset) {
   const start=$('list').childElementCount;
   $('list').insertAdjacentHTML('beforeend',shown.slice(start).map((event,i)=>card(event,start+i)).join(''));
 } else $('list').innerHTML=shown.map(card).join('')||vacio;
 $('more').hidden=n>=list.length;
 $('more').textContent='Ver más '+(tech?'institutos':'fechas')+' ('+(list.length-n)+')';
}
$('more').onclick=()=>{const from=limit;limit+=6;update(false);const node=$('list').children[from];if(node){node.tabIndex=-1;node.focus()}};
$('list').onclick=e=>{const btn=e.target.closest('.expand');if(btn){const block=$(btn.getAttribute('aria-controls'));block.hidden=!block.hidden;btn.setAttribute('aria-expanded',!block.hidden)}};
$('filter').onclick=()=>toggle('filter','filters');
$('tech').onclick=()=>switchList(true);$('univ').onclick=()=>switchList(false);
$('query').oninput=()=>update();
for(const id of ['month','department','order','public','open','day','kind'])$(id).onchange=()=>update();
$('clear').onclick=()=>{for(const id of ['month','department','order','kind'])$(id).selectedIndex=0;for(const id of ['public','day','open'])$(id).checked=false;$('query').value='';update();$('query').focus()};
switchList(new URLSearchParams(location.search).get('vista')==='institutos');
function renovar(){
 if(document.hidden)return;
 const [dia,hora]=ahora();
 if(dia===today && !data.universities.some(e=>e.inscripcion?.fin===dia && e.inscripcion.hora_cierre>localTime && e.inscripcion.hora_cierre<=hora))return;
 today=dia;localTime=hora;
 archivar();
 actualizarMeses();
 $('calendar-archive').hidden=tech||!archivo.children.length;
 update();
}
document.addEventListener('visibilitychange',renovar);
setInterval(renovar,30000);
function setupScores(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const slides=$('slides'),panel=$('scores'),toggle=$('toggle-score');
 const total=data.ranges.length;
 if(!total){panel.hidden=true;return}
 panel.querySelector('.score-switch').hidden=total<2;
 const fmt=v=>Number(v).toLocaleString('es-PE',{maximumFractionDigits:3,useGrouping:false}).replace('.',',');
 slides.innerHTML=data.ranges.map((f,i)=>{
  const title=esc(f.nombre);
  const scores=f.carreras.slice(0,3).map(c=>'<tr><td>'+esc(c.nombre)+'</td><td title="'+esc(c.minimo)+'">'+fmt(c.minimo)+'</td><td title="'+esc(c.maximo)+'">'+fmt(c.maximo)+'</td></tr>').join('');
  return '<div class="slide" role="group" aria-roledescription="diapositiva" aria-label="'+(i+1)+' de '+total+'" aria-hidden="true" inert>'+
   '<div class="university"><div class="crest'+(f.institucion==='unfv'?' wide':'')+'"><img alt="" src="'+data.logos[f.institucion]+'"></div><div><h3>'+title+'</h3><p>'+esc(f.proceso)+'</p></div></div>'+
   '<div class="grades"><table aria-label="Puntajes de '+title+'"><thead><tr><th scope="col">Carrera</th><th scope="col">Mín.</th><th scope="col">Máx.</th></tr></thead><tbody>'+scores+'</tbody></table></div></div>';
 }).join('');
 $('dots').innerHTML='<span></span>'.repeat(total);
 $('career').insertAdjacentHTML('beforeend',icon('arrow'));
 $('prev-score').innerHTML=icon('prev');$('next-score').innerHTML=icon('next');
 const items=[...slides.children];
 let at=0,paused=reduced.matches,hover=false,onScreen=false,timer,swipe;
 function show(i,direction=0,manual=false){
  for(const anim of slides.getAnimations({subtree:true}))anim.cancel();
  const past=items[at];
  at=(i+total)%total;
  const next=items[at],current=data.ranges[at];
  items.forEach((el,k)=>{
   el.inert=k!==at;
   el.setAttribute('aria-hidden',String(k!==at));
   $('dots').children[k].classList.toggle('selected',k===at);
  });
  $('career').href='/puntajes/#'+current.institucion;
  $('career').setAttribute('aria-label','Ver puntajes por carrera de '+current.nombre);
  if(manual)$('position').textContent=current.nombre+', '+(at+1)+' de '+total;
  if(direction&&!reduced.matches&&past!==next){
   const config={duration:410,easing:'cubic-bezier(.24,.72,.18,1)'};
   past.animate([{transform:'translateX(0)',visibility:'visible'},{transform:'translateX('+(-direction*100)+'%)',visibility:'visible'}],config);
   next.animate([{transform:'translateX('+(direction*100)+'%)'},{transform:'translateX(0)'}],config);
  }
 }
 function plan(){
  clearTimeout(timer);
  if(paused||document.hidden||!onScreen||hover||swipe||panel.matches(':focus-within')&&document.activeElement.matches(':focus-visible'))return;
  timer=setTimeout(()=>{show(at+1,1);plan()},7000);
 }
 function setPause(value){
  paused=value;
  toggle.innerHTML=icon(paused?'play':'pause');
  toggle.title=paused?'Reanudar carrusel':'Pausar carrusel';
  toggle.setAttribute('aria-label',toggle.title);
  plan();
 }
 function step(n){show(at+n,n,true);plan()}
 $('prev-score').onclick=()=>step(-1);
 $('next-score').onclick=()=>step(1);
 toggle.onclick=()=>setPause(!paused);
 panel.addEventListener('keydown',e=>{
  if(['ArrowRight','ArrowLeft'].includes(e.key)){
   e.preventDefault();step(e.key==='ArrowRight'?1:-1);
  }
 });
 for (const area of [slides,$('career')]){
 area.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;plan()}});
 area.addEventListener('pointerleave',()=>{hover=false;plan()});
 }
 slides.addEventListener('touchstart',e=>{swipe=e.touches[0];plan()},{passive:true});
 slides.addEventListener('touchend',e=>{
  const start=swipe,t=e.changedTouches[0];swipe=null;
  if(start&&Math.abs(t.clientX-start.clientX)>45&&Math.abs(t.clientY-start.clientY)<40)step(t.clientX<start.clientX?1:-1);
  else plan();
 },{passive:true});
 slides.addEventListener('touchcancel',()=>{swipe=null;plan()});
 panel.addEventListener('focusin',plan);
 panel.addEventListener('focusout',()=>queueMicrotask(plan));
 document.addEventListener('visibilitychange',plan);
 reduced.addEventListener('change',()=>setPause(reduced.matches));
 new IntersectionObserver(([entry])=>{onScreen=entry.intersectionRatio>=.35;plan()},{threshold:[0,.35]}).observe(panel);
 show(0);setPause(paused);
}
setupScores();
$('to-grades').onclick=e=>{e.preventDefault();$('scores').scrollIntoView({block:'center'});$('toggle-score').focus({preventScroll:true})};
})();
