'use strict';
const C=JSON.parse(document.body.dataset.config);
const $=(s,node=document)=>node.querySelector(s);
const $$=(s,node=document)=>[...node.querySelectorAll(s)];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const img=(name,cls='icon')=>'<img class="'+cls+'" src="'+C.base+'/assets/icons/'+name+'.png" alt="" aria-hidden="true">';
const logo=()=>'<img class="print-logo" src="'+C.base+'/assets/logos/logotuled.png" alt="Tuled">';
const lucide=(name,cls='line-icon')=>'<img class="'+cls+'" src="'+C.base+'/assets/vendor/lucide/'+name+'.svg" alt="" aria-hidden="true">';
const names={entrada:'Registrar entrada',descanso_inicio:'Iniciar descanso',descanso_fin:'Finalizar descanso',salida:'Registrar salida'};
const types={entrada:'Entrada',descanso_inicio:'Inicio de descanso',descanso_fin:'Fin de descanso',salida:'Salida'};
const states={sin_entrada:'Sin entrada',trabajando:'Trabajando',en_descanso:'En descanso',finalizada:'Jornada completa',incompleta:'Jornada incompleta',permiso:'Permiso',falta:'Falta',retardo:'Retardo',salida_anticipada:'Salida anticipada',salida_omitida:'Salida omitida',descanso_incompleto:'Descanso incompleto',entrada_omitida:'Entrada omitida',justificada:'Ausencia justificada',vacaciones:'Vacaciones',pendiente:'Pendiente',revisada:'Revisada',corregida:'Corregida'};
const badge=(code,label=states[code]??code)=>'<span class="badge '+esc(code)+'">'+esc(label)+'</span>';
const dur=v=>Math.floor(Math.max(0,v)/3600)+':'+String(Math.floor(Math.max(0,v)%3600/60)).padStart(2,'0');
const dateLabel=v=>v?new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(v.slice(0,10)+'T12:00:00Z')):'—';
const dateOptions={year:'numeric',month:'long',day:'numeric',weekday:'long'};
const clockText=(v,seconds=false)=>v?new Intl.DateTimeFormat('es-MX',{timeZone:C.settings.zona,hour:'2-digit',minute:'2-digit',...(seconds?{second:'2-digit'}:{}),hourCycle:'h23'}).format(new Date(v.includes('T')?v:v.replace(' ','T')+'Z')):'—';
const localInput=v=>{
    if(!v)return '';
    const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:C.settings.zona,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(v.replace(' ','T')+'Z'));
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
};
const LoadingOverlay={
    pending:0,timer:null,
    start(message){
        this.pending++;$('#loading-label').textContent=message;
        if(this.pending===1)this.timer=setTimeout(()=>{
            if(!this.pending)return;
            const layer=$('#loading');if(layer.showPopover&&!layer.matches(':popover-open'))layer.showPopover();layer.classList.add('visible');$('#loading').setAttribute('aria-hidden','false');
            const surface=$('#admin-shell:not([hidden]),#admin-login:not([hidden]),#terminal');
            if(surface){surface.inert=true;surface.setAttribute('aria-busy','true');}
            if($('#dialog').open)$('#dialog-body').inert=true;
        },145);
    },
    end(){
        this.pending=Math.max(0,this.pending-1);
        if(this.pending)return;
        clearTimeout(this.timer);const layer=$('#loading');layer.classList.remove('visible');layer.setAttribute('aria-hidden','true');setTimeout(()=>{if(!this.pending&&layer.hidePopover&&layer.matches(':popover-open'))layer.hidePopover();},210);
        $$('#admin-shell,#admin-login,#terminal,#dialog-body').forEach(e=>{e.inert=false;e.removeAttribute('aria-busy');});
    }
};
class ApiProblem extends Error {constructor(message,status){super(message);this.status=status;}}
const apiUrl=(action,params)=>C.base+'/api/index.php?'+new URLSearchParams({portal:C.portal,accion:action,...params});
async function api(action,{params={},data=null,label='Cargando información…',quiet=false,file=false}={}){
    if(!quiet)LoadingOverlay.start(label);
    try{
        let result;
        try{result=await fetch(apiUrl(action,params),{cache:'no-store',...(data===null?{}:{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':C.csrf},body:JSON.stringify(data)}),signal:AbortSignal.timeout(25000)});}
        catch{connection(false);throw new ApiProblem('Sin conexión con el servidor. Vuelve a intentar.',0);}
        if(file&&result.ok){connection(true);return await result.blob();}
        const value=await result.json().catch(()=>({error:'El servidor no pudo responder. Vuelve a intentar.'}));
        if(!result.ok){
            if(result.status>=500)connection(false);
            if((result.status===401||result.status===419)&&C.user&&action!=='login'&&typeof sessionExpired==='function')sessionExpired();
            throw new ApiProblem(value.error??'No se pudo completar la operación.',result.status);
        }
        connection(true);
        return value;
    }finally{if(!quiet)LoadingOverlay.end();}
}
function connection(ok){
    $$('[data-connection]').forEach(node=>{node.textContent=ok?'Servidor conectado':'Sin conexión';node.parentElement.classList.toggle('offline',!ok);});
}
let clockDelta=0,today='';
async function syncClock(){
    try{const data=await api('estado',{quiet:true});C.settings.zona=data.zone;clockDelta=Date.parse(data.now)-Date.now();today=data.today;}
    catch{connection(false);}
}
function tick(){
    const now=new Date(Date.now()+clockDelta);
    $$('[data-clock]').forEach(e=>e.textContent=clockText(now.toISOString(),true));
    $$('[data-date]').forEach(e=>e.textContent=new Intl.DateTimeFormat('es-MX',{timeZone:C.settings.zona,...dateOptions}).format(now));
}
const key='tuled-public-demo-v1';let sample;
const todayDemo=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Monterrey'}).format(new Date());
const iso=()=>new Date().toISOString().slice(0,19).replace('T',' ');
C.user=JSON.parse(sessionStorage.getItem('tuled-'+C.portal)||'null');
api=async function(action,{params={},data={},quiet=false,file=false,label='Cargando…'}={}){
 const showLoading=!quiet&&(['marcar','exportar'].includes(action)||(action==='reporte'&&label==='Consultando expediente…'));
 if(showLoading)LoadingOverlay.start(label);
 try{
 if(showLoading)await new Promise(resolve=>setTimeout(resolve,3150));
 sample??=await fetch(C.base+'/demo.json').then(r=>r.json());
 const cat=sample.catalog, people=cat.empleados, now=todayDemo(), log=JSON.parse(localStorage.getItem(key)||'[]');
 const actor=C.user, employee=people.find(u=>u.id===actor?.id);
 if(action==='estado')return {online:true,zone:'America/Monterrey',today:now,now:new Date().toISOString()};
 if(action==='login'){
 const u=people.find(x=>[x.usuario,x.numero].includes(data.usuario));
 if(data.clave!=='123'||!(C.portal==='admin'?data.usuario==='admin':u))throw new Error('Usuario o contraseña incorrectos.');
 const user=C.portal==='admin'?{id:1,nombre:'Administrador Tuled'}:{...u,departamento:u.area};
 sessionStorage.setItem('tuled-'+C.portal,JSON.stringify(user));return {user,csrf:'demo'};
 }
 if(action==='logout'){sessionStorage.removeItem('tuled-'+C.portal);return {csrf:'demo'};}
 if(!actor)throw new Error('Inicia sesión.');
 function jornada(u,date){
 const moves=log.filter(x=>x.employee===u.id&&x.date===date),last=moves.at(-1)?.tipo;
 const allowed=last==='salida'?[]:last==='descanso_inicio'?['descanso_fin']:last?['descanso_inicio','salida']:['entrada'];
 const entry=moves[0]?.hora,exit=last==='salida'?moves.at(-1).hora:null,breaks=[];
 for(const m of moves){if(m.tipo==='descanso_inicio')breaks.push({inicio:m.hora,fin:null});if(m.tipo==='descanso_fin')breaks.at(-1).fin=m.hora;}
 const ts=v=>v?Date.parse(v.replace(' ','T')+'Z'):Date.now();
 const pause=breaks.reduce((s,b)=>s+(ts(b.fin)-ts(b.inicio))/1000,0);
 return {date,shift:cat.turnos.find(t=>t.id===u.turno),allowed,moves,status:{state:last==='salida'?'finalizada':last==='descanso_inicio'?'en_descanso':last?'trabajando':'sin_entrada',entry,exit,breaks,pause,net:entry?Math.max(0,(ts(exit)-ts(entry))/1000-pause):0}};
 }
 const activeDate=u=>{const m=log.filter(x=>x.employee===u.id).at(-1);return m&&m.tipo!=='salida'&&Date.now()-Date.parse(m.hora.replace(' ','T')+'Z')<86400000?m.date:now;};
 if(action==='jornada')return jornada(employee,activeDate(employee));
 if(action==='marcar'){const date=activeDate(employee),j=jornada(employee,date);if(!j.allowed.includes(data.tipo))throw new Error('Movimiento fuera de secuencia.');
 const at=iso();log.push({employee:employee.id,date,tipo:data.tipo,hora:at});localStorage.setItem(key,JSON.stringify(log));return {type:data.tipo,at,jornada:jornada(employee,date)};}
 if(action==='historial')return [...new Set(log.filter(m=>m.employee===employee.id).map(m=>m.date))].reverse().map(fecha=>({fecha,detalle:jornada(employee,fecha).moves}));
 if(action==='catalogos')return cat;
 const period=params.periodo||'semana',dt=new Date(now+'T12:00Z');if(period==='semana')dt.setUTCDate(dt.getUTCDate()-6);if(period==='mes')dt.setUTCDate(1);if(period==='quincena')dt.setUTCDate(dt.getUTCDate()>15?16:1);
 const desde=period==='rango'?params.desde:dt.toISOString().slice(0,10),hasta=period==='rango'?params.hasta:now;
 const matches=r=>r.fecha>=desde&&r.fecha<=hasta&&(!+params.empleado||r.empleado==params.empleado)&&(!+params.departamento||people.find(p=>p.id===r.empleado)?.departamento==params.departamento);
 let all=sample.rows.slice();for(const m of log){const u=people.find(p=>p.id===m.employee),j=jornada(u,m.date),x=j.status,id=u.id+'~'+m.date;all=all.filter(r=>r.id!==id);all.unshift({id,empleado:u.id,nombre:u.nombre,numero:u.numero,departamento:u.area,turno:j.shift,fecha:m.date,entrada:x.entry,salida:x.exit,estado:x.state,neto:x.net,pausa:x.pause,descansos:x.breaks,extra:0,retardo:0,anticipada:0,programado:28800});}
 const rows=all.filter(matches).filter(r=>!params.buscar||(r.nombre+' '+r.numero).toLowerCase().includes(params.buscar.toLowerCase())).sort((a,b)=>b.fecha.localeCompare(a.fecha));
 const issues=sample.issues.filter(matches),corrections=sample.corrections.filter(r=>matches({...r,fecha:r.jornada}));
 if(action==='incidencias')return issues;if(action==='correcciones')return corrections;if(action==='permisos')return [];
 if(action==='asistencias'){const page=Math.min(+params.pagina||1,Math.max(1,Math.ceil(rows.length/15)));return {rows:rows.slice((page-1)*15,page*15),page,total:rows.length};}
 if(action==='detalle'){const r=all.find(x=>x.id===params.id);if(!r)throw new Error('Sin jornada.');const movements=[['entrada',r.entrada],...r.descansos.flatMap(b=>[['descanso_inicio',b.inicio],['descanso_fin',b.fin]]),['salida',r.salida]].filter(x=>x[1]).map(([tipo,hora])=>({tipo,hora,origen:'Demo'}));return {record:r,movements,status:{state:r.estado,net:r.neto,pause:r.pausa,breaks:r.descansos}};}
 if(action==='dashboard'){const days={},persons={},months={},kinds={};for(const r of [...rows].reverse()){const d=days[r.fecha]??={net:0,present:0,absent:0,late:0,planned:0,extra:0};d.net+=r.neto;d.present+=+!!r.entrada;d.absent+=+(r.estado==='falta');d.late+=+(r.retardo>0);d.planned+=r.programado;d.extra+=r.extra;persons[r.numero]=(persons[r.numero]||0)+r.neto;const m=months[r.fecha.slice(0,7)]??={puntual:0,retardo:0};if(r.entrada)m[r.retardo?'retardo':'puntual']++;}
 for(const i of issues)kinds[i.tipo]=(kinds[i.tipo]||0)+1;
 const count=s=>rows.filter(r=>r.estado===s).length,sum=k=>rows.reduce((s,r)=>s+r[k],0);
 return {days,people:persons,months,kinds,recent:rows.filter(r=>r.entrada).slice(0,5),periodo:{desde,hasta},metrics:{activos:people.filter(u=>(!+params.empleado||u.id==params.empleado)&&(!+params.departamento||u.departamento==params.departamento)).length,presentes:rows.filter(r=>r.fecha===now&&r.entrada).length,retardos:rows.filter(r=>r.retardo).length,horas:sum('neto'),trabajando:count('trabajando'),descanso:count('en_descanso'),finalizadas:count('finalizada'),extra:sum('extra'),faltas:count('falta'),incidencias:issues.length,anticipadas:rows.filter(r=>r.anticipada).length,correcciones:corrections.length}};}
 if(['reporte','exportar'].includes(action)){
 let headers=['Jornada','Número','Nombre','Departamento','Turno','Entrada','Salida','Descanso','Horas netas','Excedente','Retardo (min)','Anticipación (min)','Estado'],out=rows.filter(r=>params.tipo==='extra'?r.extra:params.tipo==='retardos'?r.retardo||r.estado==='falta':true).map(r=>[r.fecha,r.numero,r.nombre,r.departamento,r.turno?.nombre,clockText(r.entrada),clockText(r.salida),dur(r.pausa),dur(r.neto),dur(r.extra),Math.round(r.retardo/60),Math.round(r.anticipada/60),states[r.estado]]);
 if(['empleado','departamento'].includes(params.tipo)){headers=['Grupo','Horas netas'];const g={};for(const r of rows){const k=params.tipo==='empleado'?r.nombre:r.departamento;g[k]=(g[k]||0)+r.neto;}out=Object.entries(g).map(([k,v])=>[k,dur(v)]);}
 if(params.tipo==='descansos'){headers=['Jornada','Empleado','Inicio','Fin'];out=rows.flatMap(r=>r.descansos.map(b=>[r.fecha,r.nombre,clockText(b.inicio),clockText(b.fin)]));}
 if(params.tipo==='correcciones'){headers=['Jornada','Empleado','Motivo'];out=corrections.map(r=>[r.jornada,r.nombre,r.motivo]);}
 if(action==='reporte')return {headers,rows:out,periodo:{desde,hasta}};
 const sheet=XLSX.utils.aoa_to_sheet([['Tuled Asistencia · '+params.tipo],[desde+' al '+hasta],headers,...out]);sheet['!cols']=headers.map(h=>({wch:Math.max(h.length+4,22)}));sheet['!autofilter']={ref:'A3:'+XLSX.utils.encode_col(headers.length-1)+(out.length+3)};
 for(const k of Object.keys(sheet).filter(k=>!k.startsWith('!'))){const r=XLSX.utils.decode_cell(k).r;sheet[k].s={fill:{fgColor:{rgb:r<3?'06583F':r%2?'EAF7EF':'FFFFFF'}},font:{color:{rgb:r<3?'FFFFFF':'173C2C'},bold:r<3}};}
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'Reporte');return new Blob([params.formato==='xlsx'?XLSX.write(book,{bookType:'xlsx',type:'array'}):'\uFEFF'+XLSX.utils.sheet_to_csv(sheet)]);
 }
 throw new Error('Esta operación administrativa está disponible en la instalación PHP.');
 }finally{if(showLoading)LoadingOverlay.end();}
};

syncClock().then(tick);tick();setInterval(tick,1000);setInterval(syncClock,30000);addEventListener('online',syncClock);addEventListener('offline',()=>connection(false));
function toast(message,error=false){
    const el=document.createElement('div');el.className='toast'+(error?' error':'');el.innerHTML=img(error?'error-registro':'registro-exitoso')+'<span>'+esc(message)+'</span>';
    $('#toasts').append(el);setTimeout(()=>el.remove(),6500);
}
function formData(form){return Object.fromEntries(new FormData(form));}
function formError(form,message){
    const el=$('.form-error',form);if(el){el.textContent=message;el.hidden=!message;}else if(message)toast(message,true);
}
function submit(form,fn){
    form.addEventListener('submit',async event=>{
        event.preventDefault();if(form.dataset.pending)return;
        form.dataset.pending='1';const button=$('[type=submit]',form);if(button)button.disabled=true;
        formError(form,'');
        try{await fn(formData(form));}catch(e){formError(form,e.message);}
        finally{delete form.dataset.pending;if(button)button.disabled=false;}
    });
}
function login(form,onSuccess){
    submit(form,async d=>{
        const response=await api('login',{data:d,label:'Iniciando sesión…'});
        C.user=response.user;C.csrf=response.csrf;form.reset();await onSuccess();
    });
}
function dialog(title,html,description=''){
    const d=$('#dialog');$('#dialog-body').innerHTML='<div class="dialog-head"><div><h2>'+esc(title)+'</h2>'+(description?'<p>'+esc(description)+'</p>':'')+'</div><button type="button" class="btn close-button" aria-label="Cerrar">'+lucide('x')+'</button></div>'+html;
    $('.close-button',d).onclick=()=>d.close();if(!d.open)d.showModal();return d;
}
$('#dialog').addEventListener('click',e=>{if(e.target===$('#dialog'))$('#dialog').close();});
document.addEventListener('click',e=>{
    const button=e.target.closest('[data-toggle-password]');if(!button)return;
    const input=$('input',button.parentElement),hide=input.type==='text';input.type=hide?'password':'text';button.textContent=hide?'Mostrar':'Ocultar';button.setAttribute('aria-pressed',String(!hide));
});
function empty(message='Sin registros disponibles.'){return '<div class="empty">'+img('historial')+'<p>'+esc(message)+'</p></div>';}
function table(headers,rows,{raw=[],caption=''}={}){
    if(!rows.length)return empty();
    return '<div class="table-scroll"><table>'+(caption?'<caption>'+esc(caption)+'</caption>':'')+'<thead><tr>'+headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>'<td>'+(raw.includes(i)?x:esc(x??'—'))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function uuid(){
    if(crypto.randomUUID)return crypto.randomUUID();
    const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
    return Array.from(bytes,(b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('');
}
