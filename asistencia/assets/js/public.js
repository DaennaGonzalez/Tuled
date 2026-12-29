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
const decemberPreview=new URLSearchParams(location.search).get('vista')==='diciembre';
const key=decemberPreview?'tuled-prueba-diciembre-2026':'tuled-public-demo-v1';let sample;
const demoSessionKey=(decemberPreview?'tuled-diciembre-':'tuled-')+C.portal;
const todayDemo=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Monterrey'}).format(new Date());
const iso=()=>new Date().toISOString().slice(0,19).replace('T',' ');
C.user=JSON.parse(sessionStorage.getItem(demoSessionKey)||'null');
api=async function(action,{params={},data={},quiet=false,file=false,label='Cargando…'}={}){
 const showLoading=!quiet&&(['marcar','exportar'].includes(action)||(action==='reporte'&&label==='Consultando expediente…'));
 if(showLoading)LoadingOverlay.start(label);
 try{
 if(showLoading)await new Promise(resolve=>setTimeout(resolve,3150));
 sample??=await fetch(C.base+'/demo.json').then(r=>r.json()).then(data=>decemberPreview?diciembreDemo(data):data);
 const storeKey=key+'-admin';
 const store=JSON.parse(localStorage.getItem(storeKey)||'{}');
 const permits=store.permits??=[];
 const changes=store.changes??=[];
 const cat={...sample.catalog,empleados:store.people??sample.catalog.empleados,turnos:store.shifts??sample.catalog.turnos};
 const people=cat.empleados, now=todayDemo(), log=JSON.parse(localStorage.getItem(key)||'[]');
 const actor=C.user, employee=people.find(u=>u.id===actor?.id);
 if(action==='estado')return {online:true,zone:'America/Monterrey',today:now,now:new Date().toISOString()};
 if(action==='login'){
 const u=people.find(x=>[x.usuario,x.numero].includes(data.usuario));
 if(data.clave!==(decemberPreview&&C.portal==='checkin'?'1234':'123')||!(C.portal==='admin'?data.usuario==='admin':u?.activo))throw new Error('Usuario o contraseña incorrectos.');
 const user=C.portal==='admin'?{id:1,nombre:'Administrador Tuled'}:{...u,departamento:u.area};
 sessionStorage.setItem(demoSessionKey,JSON.stringify(user));return {user,csrf:'demo'};
 }
 if(action==='logout'){sessionStorage.removeItem(demoSessionKey);return {csrf:'demo'};}
 if(action==='buscar-empleados'&&C.portal==='checkin'){
     const normalize=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
     const query=normalize(params.nombre);
     if(query.length<2)return [];
     return people.filter(person=>person.activo&&query.split(/\s+/).every(word=>normalize(person.nombre).includes(word)))
         .slice(0,8).map(person=>({nombre:person.nombre,usuario:person.usuario}));
 }
 if(!actor)throw new Error('Inicia sesión.');
 const save=()=>localStorage.setItem(storeKey,JSON.stringify(store));
 const upsert=(list,row)=>{
     const index=list.findIndex(item=>item.id===row.id);
     if(index<0)list.push(row);else list[index]=row;
 };
 const nextId=list=>Math.max(0,...list.map(item=>Number(item.id)||0))+1;
 const findPerson=id=>people.find(person=>person.id===Number(id));
 const absenceTypes=['permiso','vacaciones','justificada'];
 const permitFor=(id,date)=>permits.filter(p=>p.empleado===id&&p.estado==='autorizado'&&p.desde<=date&&date<=p.hasta).at(-1);
 const validDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date??'')&&Number.isFinite(Date.parse(date));
 if(action.startsWith('guardar-')||action==='corregir'){
     if(C.portal!=='admin'||actor.id!==1)throw new ApiProblem('Acceso administrativo requerido.',403);
 }
 if(action==='guardar-empleado'){
     const name=data.nombre.trim(),number=data.numero.trim(),username=data.usuario.trim();
     if(!name||!number||!username||username==='admin')throw new Error('Revisa el nombre, el número y el usuario.');
     if(people.some(p=>p.id!==Number(data.id)&&[p.usuario,p.numero].some(v=>v===username||v===number)))throw new Error('El usuario o el número ya están en uso.');
     store.people=[...people];
     const existing=findPerson(data.id);
     const {clave,...employeeData}=data;
     upsert(store.people,{...existing,...employeeData,id:existing?.id??nextId(people),nombre:name,numero:number,usuario:username,
         activo:data.activo==='1',turno:Number(data.turno),departamento:Number(data.departamento),
         area:cat.departamentos.find(d=>d.id===Number(data.departamento))?.nombre??'Sin área',
         foto:data.quitar_foto?false:data.foto??existing?.foto??false,rol:'checkin'});
     save();return {};
 }
 if(action==='guardar-turno'){
     if(data.entrada===data.salida||!Number(data.dias))throw new Error('Revisa los días y las horas del turno.');
     store.shifts=[...cat.turnos];
     upsert(store.shifts,{...data,id:Number(data.id)||nextId(store.shifts),activo:data.activo==='1',
         dias:Number(data.dias),computable:Number(data.computable),descanso:Number(data.descanso),
         tolerancia:Number(data.tolerancia),multiples:Number(data.multiples),
         empleados:people.filter(p=>p.turno===Number(data.id)).length});
     save();return {};
 }
 if(action==='guardar-permiso'){
     const user=findPerson(data.empleado);
     if(!user||!absenceTypes.includes(data.tipo)||!validDate(data.desde)||!validDate(data.hasta)||data.desde>data.hasta||!data.motivo.trim())throw new Error('Revisa el empleado, las fechas y el motivo.');
     upsert(permits,{id:Number(data.id)||nextId(permits),empleado:user.id,nombre:user.nombre,tipo:data.tipo,
         desde:data.desde,hasta:data.hasta,motivo:data.motivo.trim(),estado:data.estado==='cancelado'?'cancelado':'autorizado'});
     save();return {};
 }
 if(action==='guardar-incidencia'){
     const reviews=store.reviews??={};
     reviews[data.id]={estado:data.estado,observaciones:data.observaciones};
     save();return {};
 }
 function jornada(u,date,records=log.filter(x=>x.employee===u.id&&x.date===date)){
 const moves=records.filter(m=>!m.invalidado),last=moves.at(-1)?.tipo;
 const permit=permitFor(u.id,date);
 const allowed=permit||last==='salida'?[]:last==='descanso_inicio'?['descanso_fin']:last?['descanso_inicio','salida']:['entrada'];
 const entry=moves[0]?.hora,exit=last==='salida'?moves.at(-1).hora:null,breaks=[];
 for(const m of moves){if(m.tipo==='descanso_inicio')breaks.push({inicio:m.hora,fin:null});if(m.tipo==='descanso_fin')breaks.at(-1).fin=m.hora;}
 const ts=v=>v?Date.parse(v.replace(' ','T')+'Z'):Date.now();
 const pause=breaks.reduce((s,b)=>s+(ts(b.fin)-ts(b.inicio))/1000,0);
 return {date,shift:cat.turnos.find(t=>t.id===u.turno),allowed,moves,status:{state:permit?.tipo??(last==='salida'?'finalizada':last==='descanso_inicio'?'en_descanso':last?'trabajando':'sin_entrada'),entry,exit,breaks,pause,net:entry?Math.max(0,(ts(exit)-ts(entry))/1000-pause):0}};
 }
 const activeDate=u=>{const m=log.filter(x=>x.employee===u.id).at(-1);return m&&m.tipo!=='salida'&&Date.now()-Date.parse(m.hora.replace(' ','T')+'Z')<86400000?m.date:now;};
 if(action==='jornada')return jornada(employee,activeDate(employee));
 if(action==='marcar'){const date=activeDate(employee),j=jornada(employee,date);if(!j.allowed.includes(data.tipo))throw new Error('Movimiento fuera de secuencia.');
 const at=iso();log.push({employee:employee.id,date,tipo:data.tipo,hora:at});localStorage.setItem(key,JSON.stringify(log));return {type:data.tipo,at,jornada:jornada(employee,date)};}
 if(action==='historial')return [...new Set(log.filter(m=>m.employee===employee.id).map(m=>m.date))].reverse().map(fecha=>({fecha,detalle:jornada(employee,fecha).moves}));
 if(action==='catalogos')return {...cat,ultimoEjemplo:sample.rows.reduce((latest,row)=>row.fecha>latest?row.fecha:latest,'')};
 if(C.portal!=='admin'||actor.id!==1)throw new ApiProblem('Acceso administrativo requerido.',403);
 const period=params.periodo||'semana',dt=new Date(now+'T12:00Z');if(period==='semana')dt.setUTCDate(dt.getUTCDate()-6);if(period==='mes')dt.setUTCDate(1);if(period==='quincena')dt.setUTCDate(dt.getUTCDate()>15?16:1);
 const desde=period==='rango'?params.desde:dt.toISOString().slice(0,10),hasta=period==='rango'?params.hasta:now;
 const matches=r=>r.fecha>=desde&&r.fecha<=hasta&&(!+params.empleado||r.empleado==params.empleado)&&(!+params.departamento||people.find(p=>p.id===r.empleado)?.departamento==params.departamento);
 let all=sample.rows.slice();for(const m of log){const u=people.find(p=>p.id===m.employee),j=jornada(u,m.date),x=j.status,id=u.id+'~'+m.date;all=all.filter(r=>r.id!==id);all.unshift({id,empleado:u.id,nombre:u.nombre,numero:u.numero,departamento:u.area,turno:j.shift,fecha:m.date,entrada:x.entry,salida:x.exit,estado:x.state,neto:x.net,pausa:x.pause,descansos:x.breaks,extra:0,retardo:0,anticipada:0,programado:28800});}
 const correctionLog=[...sample.corrections,...changes];
 const recordFor=(user,date)=>({id:user.id+'~'+date,empleado:user.id,fecha:date,nombre:user.nombre,
     numero:user.numero,departamento:user.area,turno:cat.turnos.find(t=>t.id===user.turno),
     entrada:null,salida:null,estado:'sin_entrada',neto:0,pausa:0,extra:0,retardo:0,anticipada:0,programado:0,descansos:[]});
 const baseMoves=row=>row?[['entrada',row.entrada],...row.descansos.flatMap(b=>[['descanso_inicio',b.inicio],['descanso_fin',b.fin]]),['salida',row.salida]]
     .filter(([,hora])=>hora).map(([tipo,hora],id)=>({id:id+1,tipo,hora,origen:'Demo'})):[];
 const correctedMoves=id=>changes.filter(c=>c.registro===id&&c.operacion!=='justificar').at(-1)?.nuevo;
 if(action==='corregir'){
     const user=findPerson(data.empleado);
     if(!user||!validDate(data.fecha)||data.fecha>now||!data.motivo.trim())throw new Error('Revisa el empleado, la jornada y el motivo.');
     const id=user.id+'~'+data.fecha;
     const before=correctedMoves(id)??baseMoves(all.find(r=>r.id===id));
     let after=before.map(move=>({...move}));
     if(data.operacion==='justificar'){
         if(!absenceTypes.includes(data.ausencia))throw new Error('Selecciona el tipo de ausencia.');
         permits.push({id:nextId(permits),empleado:user.id,nombre:user.nombre,tipo:data.ausencia,desde:data.fecha,hasta:data.fecha,motivo:data.motivo,estado:'autorizado'});
     }else{
         const move=after.find(m=>m.id===Number(data.movimiento)&&!m.invalidado);
         if(['ajustar','invalidar'].includes(data.operacion)&&!move)throw new Error('Selecciona un movimiento vigente.');
         if(data.operacion!=='invalidar'&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(data.hora??''))throw new Error('Revisa la fecha y hora del movimiento.');
         if(data.operacion!=='invalidar'&&(data.hora.slice(0,10)<data.fecha||Date.parse(data.hora.slice(0,10))-Date.parse(data.fecha)>86400000))throw new Error('La hora debe pertenecer a la jornada seleccionada.');
         // Monterrey opera en UTC-06:00 para las jornadas de esta demo.
         const hour=data.hora?new Date(data.hora+':00-06:00').toISOString().slice(0,19).replace('T',' '):null;
         if(data.operacion==='agregar'&&Object.hasOwn(types,data.tipo))after.push({id:nextId(after),tipo:data.tipo,hora:hour,origen:'Corrección'});
         else if(data.operacion==='ajustar')Object.assign(move,{hora:hour,origen:'Corrección'});
         else if(data.operacion==='invalidar')move.invalidado=true;
         else throw new Error('Operación no disponible.');
         after.sort((a,b)=>a.hora.localeCompare(b.hora));
         let previous=null;
         const sequence={entrada:[null],descanso_inicio:['entrada','descanso_fin'],descanso_fin:['descanso_inicio'],salida:['entrada','descanso_fin']};
         for(const item of after.filter(m=>!m.invalidado)){
             if(!sequence[item.tipo]?.includes(previous))throw new Error('Revisa el orden de entrada, descanso y salida.');
             previous=item.tipo;
         }
     }
     changes.push({id:nextId(correctionLog),registro:id,empleado:user.id,nombre:user.nombre,jornada:data.fecha,
         administrador:actor.nombre,operacion:data.operacion,motivo:data.motivo,observaciones:data.observaciones,
         anterior:before,nuevo:after,fecha:iso()});
     save();return {};
 }
 for(const id of new Set(changes.map(c=>c.registro))){
     const [employeeId,date]=id.split('~'),user=findPerson(employeeId),moves=correctedMoves(id);
     if(!user||!moves)continue;
     const original=all.find(r=>r.id===id)??recordFor(user,date);
     const {status:x}=jornada(user,date,moves);
     all=all.filter(r=>r.id!==id);
     const closed=x.exit||date===now;
     all.push({...original,entrada:x.entry??null,salida:x.exit,descansos:x.breaks,estado:closed?x.state:x.entry?'incompleta':'falta',
         neto:closed?x.net:0,pausa:closed?x.pause:0,extra:closed?Math.max(0,x.net-original.programado):0,
         retardo:x.entry===original.entrada?original.retardo:0,anticipada:x.exit===original.salida?original.anticipada:0,corregido:true});
 }
 if(action==='permisos')return permits;
 if(action==='detalle'&&params.id&&!all.some(r=>r.id===params.id)){
     const [id,date]=params.id.split('~'),user=findPerson(id);
     if(user&&validDate(date))all.push(recordFor(user,date));
 }
 if(desde&&hasta&&desde<=hasta){
     for(const p of permits.filter(p=>p.estado==='autorizado')){
         const user=findPerson(p.empleado);
         if(!user)continue;
         const start=p.desde>desde?p.desde:desde,end=p.hasta<hasta?p.hasta:hasta;
         for(let day=Date.parse(start);day<=Date.parse(end);day+=86400000){
             const date=new Date(day).toISOString().slice(0,10);
             if(!all.some(r=>r.id===user.id+'~'+date))all.push(recordFor(user,date));
         }
     }
 }
 all=all.map(r=>{
     const permit=permitFor(r.empleado,r.fecha);
     return permit?{...r,estado:permit.tipo,programado:0,retardo:0,anticipada:0,extra:0,justificado:true}:r;
 });
 const rows=all.filter(matches).filter(r=>!params.buscar||(r.nombre+' '+r.numero).toLowerCase().includes(params.buscar.toLowerCase()));
 const sortKey=['fecha','nombre','neto','retardo'].includes(params.orden)?params.orden:'fecha';
 rows.sort((a,b)=>(typeof a[sortKey]==='number'?a[sortKey]-b[sortKey]:String(a[sortKey]).localeCompare(String(b[sortKey]),'es'))*(params.direccion==='asc'?1:-1));
 const issues=sample.issues.filter(r=>matches(r)&&!permitFor(r.empleado,r.fecha)).map(r=>({...r,...store.reviews?.[r.id]}));
 const corrections=correctionLog.filter(r=>matches({...r,fecha:r.jornada})).reverse();
 if(action==='incidencias')return issues;
 if(action==='correcciones')return corrections;
 if(action==='asistencias'){const page=Math.min(+params.pagina||1,Math.max(1,Math.ceil(rows.length/15)));return {rows:rows.slice((page-1)*15,page*15),page,total:rows.length};}
 if(action==='detalle'){const r=all.find(x=>x.id===params.id);if(!r)throw new Error('Sin jornada.');return {record:r,movements:correctedMoves(r.id)??baseMoves(r),status:{state:r.estado,net:r.neto,pause:r.pausa,breaks:r.descansos}};}
 if(action==='dashboard'){const days={},persons={},months={},kinds={};for(const r of [...rows].sort((a,b)=>a.fecha.localeCompare(b.fecha))){const d=days[r.fecha]??={net:0,present:0,absent:0,late:0,planned:0,extra:0};d.net+=r.neto;d.present+=+(!!r.entrada&&!r.justificado);d.absent+=+(r.estado==='falta');d.late+=+(!!r.entrada&&r.retardo>0);d.planned+=r.programado;d.extra+=r.extra;persons[r.numero]=(persons[r.numero]||0)+r.neto;const m=months[r.fecha.slice(0,7)]??={puntual:0,retardo:0};if(r.entrada&&!r.justificado)m[r.retardo?'retardo':'puntual']++;}
 for(const i of issues)kinds[i.tipo]=(kinds[i.tipo]||0)+1;
 const count=s=>rows.filter(r=>r.estado===s).length,sum=k=>rows.reduce((s,r)=>s+r[k],0);
 return {days,people:persons,months,kinds,recent:rows.filter(r=>r.entrada).slice(0,5),periodo:{desde,hasta},metrics:{activos:people.filter(u=>(!+params.empleado||u.id==params.empleado)&&(!+params.departamento||u.departamento==params.departamento)).length,presentes:rows.filter(r=>r.fecha===now&&r.entrada).length,retardos:rows.filter(r=>r.retardo).length,horas:sum('neto'),trabajando:count('trabajando'),descanso:count('en_descanso'),finalizadas:count('finalizada'),extra:sum('extra'),faltas:count('falta'),incidencias:issues.length,anticipadas:rows.filter(r=>r.anticipada).length,correcciones:corrections.length}};}
 if(['reporte','exportar'].includes(action)){
 let headers=['Jornada','Número','Nombre','Departamento','Turno','Entrada','Salida','Descanso','Horas netas','Excedente','Retardo (min)','Anticipación (min)','Estado'],out=rows.filter(r=>params.tipo==='extra'?r.extra:params.tipo==='retardos'?r.retardo||r.estado==='falta':true).map(r=>[r.fecha,r.numero,r.nombre,r.departamento,r.turno?.nombre,clockText(r.entrada),clockText(r.salida),dur(r.pausa),dur(r.neto),dur(r.extra),Math.round(r.retardo/60),Math.round(r.anticipada/60),states[r.estado]]);
 if(['empleado','departamento'].includes(params.tipo)){headers=['Grupo','Horas netas'];const g={};for(const r of rows){const k=params.tipo==='empleado'?r.nombre:r.departamento;g[k]=(g[k]||0)+r.neto;}out=Object.entries(g).map(([k,v])=>[k,dur(v)]);}
 if(params.tipo==='descansos'){headers=['Jornada','Empleado','Inicio','Fin'];out=rows.flatMap(r=>r.descansos.map(b=>[r.fecha,r.nombre,clockText(b.inicio),clockText(b.fin)]));}
 if(params.tipo==='correcciones'){headers=['Jornada','Empleado','Motivo'];out=corrections.map(r=>[r.jornada,r.nombre,r.motivo]);}
 if(params.tipo==='permisos'){
     headers=['Empleado','Tipo','Desde','Hasta','Motivo','Estado'];
     out=permits.filter(p=>p.desde<=hasta&&p.hasta>=desde&&matches({...p,fecha:p.desde>desde?p.desde:desde}))
         .map(p=>[p.nombre,states[p.tipo],p.desde,p.hasta,p.motivo,p.estado==='autorizado'?'Autorizado':'Cancelado']);
 }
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
