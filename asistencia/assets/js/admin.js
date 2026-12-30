'use strict';

const modules={
    inicio:['Resumen de asistencia','Consulta los movimientos y la jornada laboral de tu equipo.','dashboard'],
    empleados:['Empleados','Consulta el directorio de TULED.','credencial-empleado'],
    asistencias:['Asistencias','Consulta las jornadas, sus movimientos y las horas registradas.','clipboard-list',true],
    incidencias:['Incidencias','Revisa retardos, faltas, salidas anticipadas y jornadas incompletas.','incidencias'],
    correcciones:['Correcciones','Ajusta movimientos y consulta el historial de cambios.','correcciones'],
    permisos:['Permisos y vacaciones','Registra ausencias justificadas, permisos y vacaciones.','calendar-days',true],
    reportes:['Reportes','Consulta, imprime o descarga las jornadas y los acumulados.','file-spreadsheet',true]
};
const labels={inicio:'Inicio',empleados:'Empleados',asistencias:'Asistencias',incidencias:'Incidencias',correcciones:'Correcciones',permisos:'Permisos y vacaciones',reportes:'Reportes'};
const filtered=new Set(['inicio','asistencias','incidencias','correcciones','reportes']);
const defaultFilter=()=>({periodo:C.settings.periodo,desde:'',hasta:'',empleado:'',departamento:'',buscar:'',pagina:1,orden:'fecha',direccion:'desc',tipo:'asistencia'});
let state=defaultFilter(),section='inicio',catalogs,revision=0,cleanup=[];
let liveFilters={desde:'',hasta:'',persona:''};
let liveExport=null;
let livePermits=[];
const surface=$('#module');
const line=name=>lucide(name);
function button(label,cls='ghost',attrs=''){return '<button class="btn '+cls+'" type="button" '+attrs+'>'+label+'</button>';}
const action=(text,name,id)=>button(esc(text),'small ghost','data-action="'+name+'" data-id="'+esc(id)+'"');
function panel(title,subtitle,html,buttons=''){
    return '<section class="panel"><div class="panel-head"><div><h2>'+esc(title)+'</h2>'+(subtitle?'<p>'+esc(subtitle)+'</p>':'')+'</div>'+(buttons?'<div class="panel-actions">'+buttons+'</div>':'')+'</div>'+html+'</section>';
}
function personOptions(include='Todos los empleados'){return [[0,include],...catalogs.empleados.map(x=>[x.id,x.numero?x.numero+' · '+x.nombre:x.nombre])];}
function deptOptions(include='Todos los departamentos'){return [[0,include],...catalogs.departamentos.map(x=>[x.id,x.nombre])];}
function opts(options,value=''){
    return options.map(([id,label])=>'<option value="'+esc(id)+'" '+(String(id)===String(value)?'selected':'')+'>'+esc(label)+'</option>').join('');
}
function select(name,label,options,value,required=false){
    return '<label>'+esc(label)+'<select name="'+name+'" '+(required?'required':'')+'>'+opts(options,value)+'</select></label>';
}
function field(name,label,value='',type='text',extra='required'){
    return '<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
}
const textArea=(name,label,value='',extra='')=>'<label class="full">'+esc(label)+'<textarea name="'+name+'" rows="3" maxlength="2000" '+extra+'>'+esc(value)+'</textarea></label>';
const activeOpts=[[1,'Activo'],[0,'Inactivo']];
const yesNo=[[1,'Sí'],[0,'No']];
const periodOptions=[['dia','Hoy'],['semana','Últimos 7 días'],['quincena','Quincena actual'],['mes','Mes actual'],['rango','Rango personalizado']];
const reportOptions=[['asistencia','Asistencia y jornada'],['empleado','Horas por empleado'],['departamento','Horas por departamento'],['retardos','Retardos y faltas'],['permisos','Permisos y vacaciones'],['extra','Excedente registrado'],['descansos','Descansos'],['correcciones','Correcciones administrativas']];
const typeOptions=[['permiso','Permiso'],['vacaciones','Vacaciones'],['justificada','Ausencia justificada']];
const active=v=>badge(v?'trabajando':'sin_entrada',v?'Activo':'Inactivo');
const shiftName=id=>catalogs.turnos.find(x=>x.id==id)?.nombre??'Sin turno';
function showMenu(open){
    $('#sidebar').classList.toggle('open',open);$('#menu-toggle').setAttribute('aria-expanded',String(open));
}
function showLogin(){
    revision++;cleanup.forEach(x=>x.destroy());cleanup=[];catalogs=null;
    liveExport=null;livePermits=[];liveFilters={desde:'',hasta:'',persona:''};
    C.user=null;$('#admin-login').hidden=false;$('#admin-shell').hidden=true;surface.innerHTML='';
}
function sessionExpired(){if($('#dialog').open)$('#dialog').close();showLogin();toast('La sesión expiró. Vuelve a ingresar.',true);}
function initialLetters(value){return value.trim().split(/\s+/).slice(0,2).map(v=>v[0]?.toLocaleUpperCase()).join('');}
function setNav(){
    $('#nav').innerHTML=Object.entries(modules).map(([key,[,,icon,isLine]])=>'<a href="#'+key+'" class="nav-link'+(section===key?' selected':'')+'" '+(section===key?'aria-current="page"':'')+'>'+(isLine?line(icon):img(icon))+'<span>'+labels[key]+'</span></a>').join('');
}
function route(key,{reset=false}={}){
    if(!Object.hasOwn(modules,key))key='inicio';
    if(reset)state=defaultFilter();
    if(location.hash!=='#'+key){location.hash=key;return;}
    section=key;render();
}
async function adminStart(){
    if(!C.user){showLogin();return;}
    $('#admin-login').hidden=true;$('#admin-shell').hidden=false;
    $('#profile-name').textContent=C.user.nombre;$('#avatar').textContent=initialLetters(C.user.nombre);
    try{
        await syncClock();
        catalogs=await api('catalogos',{label:'Preparando el panel…'});
        section=Object.hasOwn(modules,location.hash.slice(1))?location.hash.slice(1):'inicio';
        if(decemberPreview){
            state={...state,periodo:'rango',desde:'2026-12-01',hasta:'2026-12-31'};
        }else if(section==='inicio'&&C.settings.modo==='demo'&&catalogs.ultimoEjemplo&&today>catalogs.ultimoEjemplo){
            const start=new Date(catalogs.ultimoEjemplo+'T12:00:00Z');
            start.setUTCDate(start.getUTCDate()-13);
            state={...state,periodo:'rango',desde:start.toISOString().slice(0,10),hasta:catalogs.ultimoEjemplo};
        }
        await render();
    }
    catch(e){if(C.user){surface.innerHTML=empty(e.message);toast(e.message,true);}}
}
const form=$('#login-form');
const productionPortal=location.hostname==='tuled.com.mx'||location.hostname==='www.tuled.com.mx';
const adminEmail='admin.asistencia@tuled.com.mx';
form.elements.usuario.closest('label').firstChild.textContent=productionPortal&&!decemberPreview?'Correo administrativo':'Correo o usuario';
form.elements.usuario.value=decemberPreview?'admin':'admin.asistencia@tuled.com.mx';
if(productionPortal&&!decemberPreview){
    form.elements.usuario.type='email';
    form.elements.usuario.value=adminEmail;
}
submit(form,async data=>{
    const email=data.usuario.trim();
    if(productionPortal&&!decemberPreview&&!email.includes('@'))throw new Error('Ingresa tu correo administrativo.');
    if(email.includes('@')){
        let rows;
        try{rows=await portalesAuth.signIn(email,data.clave);}
        finally{form.elements.clave.value='';}
        C.user={nombre:'Administración TULED'};
        catalogs={empleados:rows,departamentos:[],turnos:[]};
        $('#admin-login').hidden=true;$('#admin-shell').hidden=false;
        $('#profile-name').textContent=C.user.nombre;$('#avatar').textContent='AT';
        section=Object.hasOwn(modules,location.hash.slice(1))?location.hash.slice(1):'inicio';
        await render();
        return;
    }
    const response=await api('login',{data,label:'Iniciando sesión…'});
    C.user=response.user;C.csrf=response.csrf;form.elements.clave.value='';
    history.replaceState(null,'',location.pathname+location.search+'#inicio');state=defaultFilter();await adminStart();
});
$('#profile-button').onclick=changePassword;$('#logout').innerHTML=line('log-out')+'Cerrar sesión';
$('#logout').onclick=async()=>{
    if(portalesAuth.connected){
        const closing=portalesAuth.signOut();
        showLogin();
        await closing.catch(()=>toast('No se pudo confirmar el cierre con Portales.',true));
        return;
    }
    try{const res=await api('logout',{data:{},label:'Cerrando sesión…'});C.csrf=res.csrf;showLogin();}
    catch(e){toast(e.message,true);}
};
$('#menu-toggle').onclick=()=>showMenu(!$('#sidebar').classList.contains('open'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')showMenu(false);});
addEventListener('hashchange',()=>{if(!C.user||!catalogs)return;showMenu(false);route(location.hash.slice(1));});
$('#nav').addEventListener('click',e=>{if(e.target.closest('.selected'))showMenu(false);});
function drawFilters(){
    const container=$('#filters');container.innerHTML='';
    if(!filtered.has(section))return;
    const custom=state.periodo==='rango';
    container.innerHTML='<form id="filter-form" class="filter-bar">'+select('periodo','Periodo',periodOptions,state.periodo)
      +'<div class="range-fields" '+(custom?'':'hidden')+'>'+field('desde','Desde',state.desde,'date',custom?'required':'disabled')+field('hasta','Hasta',state.hasta,'date',custom?'required':'disabled')+'</div>'
      +select('empleado','Empleado',personOptions(),state.empleado)
      +select('departamento','Departamento',deptOptions(),state.departamento)
      +(section==='asistencias'?field('buscar','Búsqueda',state.buscar,'search','placeholder="Nombre o número" maxlength="100"'):'')
      +(section==='reportes'?select('tipo','Reporte',reportOptions,state.tipo):'')
      +'<button class="btn primary filter-submit" type="submit">'+line('sliders-horizontal')+'Aplicar</button></form>';
    const f=$('#filter-form');
    f.periodo.onchange=()=>{
        const use=f.periodo.value==='rango';$('.range-fields',f).hidden=!use;
        [f.desde,f.hasta].forEach(el=>{el.disabled=!use;el.required=use;el.value||=today;});
    };
    submit(f,async data=>{state={...state,...data,pagina:1};await render();});
}
function pickFilters(key){const v={...state};if(key!=='asistencias')delete v.buscar;return v;}
async function render(){
    if(!catalogs||!C.user)return;
    const key=section,token=++revision;
    cleanup.forEach(x=>x.destroy());cleanup=[];setNav();
    if(portalesAuth.connected)$('#filters').replaceChildren();else drawFilters();
    $('#module-title').textContent=modules[key][0];
    $('#module-description').textContent=portalesAuth.connected&&key==='incidencias'
        ? 'Revisa las jornadas con marcajes incompletos.' : modules[key][1];
    const params=pickFilters(key);
    surface.innerHTML='<div class="module-pending">Cargando información…</div>';
    try{
        if(portalesAuth.connected){
            if(key==='empleados'){
                const rows=await portalesAuth.directory();
                if(token!==revision||!portalesAuth.connected)return;
                catalogs.empleados=rows;
                surface.innerHTML=panel('Directorio de empleados',rows.length+' empleados de Portales',
                    table(['Empleado'],rows.map(u=>[u.nombre])));
            }else if(key==='correcciones'){
                surface.innerHTML=panel('Correcciones de jornada','Selecciona un empleado y una fecha para consultar los marcajes y la bitácora.',
                    '',button('Consultar o corregir jornada','primary','data-action="correction"'));
            }else await renderLiveAttendance(key,token);
            return;
        }
        let data;
        if(key==='inicio')data=await api('dashboard',{params,label:'Cargando dashboard…'});
        else if(['asistencias','incidencias','correcciones','permisos','reportes'].includes(key)){
            data=await api(key==='reportes'?'reporte':key,{params,label:'Consultando '+labels[key].toLowerCase()+'…'});
        }
        if(token!==revision||!C.user)return;
        views[key](data);
    }catch(e){
        if(token===revision){
            surface.innerHTML=panel('No se pudo cargar el módulo','',empty(e.message),
                button('Volver a consultar','ghost','data-action="retry"'));
            toast(e.message,true);
        }
    }
}
async function renderLiveAttendance(key,revisionAtStart){
    liveExport=null;
    const end=todayDemo();
    const start=shiftDay(end,-30);
    const values={...liveFilters,desde:liveFilters.desde||start,hasta:liveFilters.hasta||end};
    $('#filters').innerHTML='<form class="filter-bar" id="live-attendance-filter">'
        +field('desde','Desde',values.desde,'date')+field('hasta','Hasta',values.hasta,'date')
        +select('persona','Empleado',[['','Todos los empleados'],...personOptions().slice(1)],values.persona)
        +'<button class="btn primary" type="submit">Consultar</button><p class="form-error" hidden></p></form>';
    submit($('#live-attendance-filter'),async filter=>{
        if(filter.desde>filter.hasta||(Date.parse(filter.hasta)-Date.parse(filter.desde))/86400000>92)throw new Error('Elige un rango de hasta 93 días.');
        liveFilters=filter;await render();
    });
    const data=await portalesAuth.asistencias(values.desde,values.hasta,values.persona);
    if(revisionAtStart!==revision||!portalesAuth.connected)return;
    const {marcajes:marks,permisos:permits}=data;
    const dayKey=(employee,date)=>employee+'~'+date;
    const columns=['Empleado','Día de asistencia','Movimiento','Fecha y hora del marcaje','Justificación'];
    const correctionAction=(persona,fecha)=>action('Corregir jornada','live-correction',persona+'~'+fecha);
    const permitByDay=new Map();
    for(const permit of permits.filter(p=>!p.cancelado)){
        for(let day=permit.desde>values.desde?permit.desde:values.desde;day<=permit.hasta&&day<=values.hasta;day=shiftDay(day,1)){
            permitByDay.set(dayKey(permit.empleado,day),{...permit,fecha:day});
        }
    }
    const rows=marks.map(mark=>{
        const permit=permitByDay.get(dayKey(mark.empleado,mark.fecha));
        return {cells:[mark.nombre,mark.fecha,types[mark.tipo],localInput(mark.hora).replace('T',' '),states[permit?.tipo]||'—'],
            persona:mark.empleado,fecha:mark.fecha};
    });
    const groups=new Map();
    for(const m of marks){
        const id=dayKey(m.empleado,m.fecha);
        if(!groups.has(id))groups.set(id,[]);
        groups.get(id).push(m);
    }
    for(const [id,permit] of permitByDay){
        if(!groups.has(id))rows.push({cells:[permit.nombre,permit.fecha,'—','—',states[permit.tipo]],
            persona:permit.empleado,fecha:permit.fecha});
    }
    rows.sort((a,b)=>b.fecha.localeCompare(a.fecha)||a.cells[0].localeCompare(b.cells[0],'es'));
    if(key==='permisos'){
        livePermits=permits;
        surface.innerHTML=panel('Permisos y vacaciones','Consulta o registra una ausencia para uno o varios días.',
            table(['Empleado','Tipo','Desde','Hasta','Motivo','Estado','Acción'],
                permits.map(p=>[p.nombre,states[p.tipo],p.desde,p.hasta,p.motivo,p.cancelado?'Cancelado':'Autorizado',
                    p.cancelado?'':action('Cancelar','cancel-live-permit',p.id)]),{raw:[6]}),
            button('Registrar permiso','primary','data-action="new-live-permit"'));
    }else if(key==='incidencias'){
        const incomplete=[...groups.entries()].filter(([id,list])=>list[0].fecha<end&&!permitByDay.has(id)
            &&(!list.some(m=>m.tipo==='entrada')||!list.some(m=>m.tipo==='salida')));
        surface.innerHTML=panel('Marcajes incompletos','Días anteriores con entrada o salida pendiente.',
            table(['Empleado','Día','Marcaje pendiente','Acción'],incomplete.map(([,list])=>[list[0].nombre,list[0].fecha,
                list.some(m=>m.tipo==='entrada')?'Salida':'Entrada',correctionAction(list[0].empleado,list[0].fecha)]),{raw:[3]}));
    }else if(key==='inicio'){
        const specs=liveCharts(groups,permitByDay,end);
        surface.innerHTML=graphCards(specs)+panel('Actividad reciente','',table(columns,rows.slice(0,12).map(row=>row.cells)));
        drawCharts(specs);
    }else{
        const period=values.desde+' al '+values.hasta;
        if(key==='reportes'){
            const reportRows=rows.map(row=>row.cells);
            liveExport={columns,rows:reportRows,desde:values.desde,hasta:values.hasta,
                empleado:catalogs.empleados.find(person=>person.id===values.persona)?.nombre||'Todos los empleados'};
            const controls=button('Descargar Excel','primary','data-action="live-export"')+button('Imprimir','ghost','data-action="print"');
            surface.innerHTML=panel('Reporte de asistencia',period,table(columns,reportRows),controls);
        }else{
            surface.innerHTML=panel('Marcajes de asistencia',period,table([...columns,'Acción'],
                rows.map(row=>[...row.cells,correctionAction(row.persona,row.fecha)]),{raw:[5]}));
        }
    }
}
function liveCharts(groups,permitByDay,today){
    const byDate=new Map();
    const totals={completa:0,incompleta:0,abierta:0,justificada:permitByDay.size};
    const kinds=Object.fromEntries(Object.keys(types).map(type=>[type,0]));
    for(const [id,marks] of groups){
        const date=marks[0].fecha;
        const day=byDate.get(date)||{marks:0,entries:0,exits:0};
        day.marks+=marks.length;
        for(const mark of marks)kinds[mark.tipo]++;
        if(!permitByDay.has(id)){
            const entry=marks.some(mark=>mark.tipo==='entrada');
            const exit=marks.some(mark=>mark.tipo==='salida');
            day.entries+=Number(entry);
            day.exits+=Number(exit);
            totals[entry&&exit?'completa':date>=today?'abierta':'incompleta']++;
        }
        byDate.set(date,day);
    }
    const dates=[...byDate.keys()].sort();
    const labels=dates.map(day=>day.slice(8)+'/'+day.slice(5,7));
    const daily=key=>dates.map(day=>byDate.get(day)[key]);
    return [
        ['Marcajes por día','Todos los movimientos del periodo','bar',labels,[dataset('Marcajes',daily('marks'),color.green)]],
        ['Estado de las jornadas','Una jornada por empleado y día','doughnut',
            ['Completas','Incompletas','En curso','Justificadas'],
            [dataset('Jornadas',Object.values(totals),[color.green,color.red,color.amber,color.mint])]],
        ['Entradas y salidas por día','Empleados con marcaje por día','bar',labels,
            [dataset('Entradas',daily('entries'),color.green),dataset('Salidas',daily('exits'),color.mint)]],
        ['Movimientos por tipo','Entradas, descansos, regresos y salidas','doughnut',
            Object.values(types),[dataset('Movimientos',Object.values(kinds),[color.green,color.amber,color.mint,color.dark])]]
    ];
}
function shiftDay(value,days){
    const day=new Date(value+'T12:00:00Z');
    day.setUTCDate(day.getUTCDate()+days);
    return day.toISOString().slice(0,10);
}
const mainKpi=[
 ['activos','Empleados activos','Cuentas habilitadas','empleados-activos'],
 ['presentes','Presentes hoy','Entradas registradas','asistencia-completa'],
 ['retardos','Retardos','Del periodo consultado','retardos'],
 ['horas','Horas registradas','Horas netas del periodo','horas-registradas']
];
const otherKpi=[
 ['trabajando','Trabajando','Jornadas abiertas','empleados-en-turno'],['descanso','En descanso','Pausas en curso','descanso'],
 ['finalizadas','Jornadas finalizadas','Del periodo','asistencia-completa'],['extra','Excedente registrado','Sobre horas programadas','horas-extra'],
 ['faltas','Faltas','Turnos vencidos sin entrada','faltas'],['incidencias','Incidencias pendientes','Por revisar','incidencias'],
 ['anticipadas','Salidas anticipadas','Del periodo','hora-salida'],['correcciones','Correcciones realizadas','Cambios con bitácora','correcciones']
];
function kpis(source,values,cls){return '<div class="kpi-grid '+cls+'">'+source.map(([key,title,subtitle,icon])=>'<article class="kpi"><div><h2>'+title+'</h2><strong>'+(['horas','extra'].includes(key)?dur(values[key]):values[key])+'</strong><p>'+subtitle+'</p></div>'+img(icon)+'</article>').join('')+'</div>';}
const color={green:'#059669',mint:'#a7e9d2',dark:'#064e3b',amber:'#f2a626',red:'#dc6159',light:'#d7e7df'};
const dataset=(label,data,backgroundColor,more={})=>({label,data,backgroundColor,borderColor:backgroundColor,borderWidth:0,borderRadius:6,...more});
const hours=v=>Math.round(v/36)/100;
function charts(data){
    const days=Object.keys(data.days??{}),values=Object.values(data.days??{}),dayLabels=days.map(d=>d.slice(8)+'/'+d.slice(5,7)),months=Object.keys(data.months??{});
    const tally=key=>values.reduce((total,x)=>total+x[key],0);
    return [
      ['Horas trabajadas por día','Horas netas registradas','line',dayLabels,[dataset('Horas netas',values.map(x=>hours(x.net)),color.mint,{borderColor:color.green,borderWidth:2.6,tension:.3,fill:true,pointRadius:3,pointBackgroundColor:color.green})]],
      ['Distribución de asistencia','Puntuales, retardos y faltas','doughnut',['Puntuales','Retardos','Faltas'],[dataset('Jornadas',[tally('present')-tally('late'),tally('late'),tally('absent')],[color.green,color.amber,color.red])]],
      ['Asistencia por día','Entradas registradas y faltas','bar',dayLabels,[dataset('Entradas',values.map(x=>x.present),color.green),dataset('Faltas',values.map(x=>x.absent),color.red)]],
      ['Horas por empleado','Horas netas del periodo','bar',Object.keys(data.people??{}).map(x=>x.split(' · ')[0]),[dataset('Horas netas',Object.values(data.people??{}).map(hours),color.green)]],
      ['Horas programadas y registradas','Comparación en horas','bar',dayLabels,[dataset('Programadas',values.map(x=>hours(x.planned)),color.mint),dataset('Registradas',values.map(x=>hours(x.net)),color.green)]],
      ['Excedente por día','Horas por encima de lo programado','bar',dayLabels,[dataset('Horas de excedente',values.map(x=>hours(x.extra)),color.green)]],
      ['Puntualidad mensual','Entradas registradas en el periodo','bar',months,[dataset('Puntuales',months.map(x=>data.months[x].puntual),color.green),dataset('Retardos',months.map(x=>data.months[x].retardo),color.amber)]],
      ['Distribución de incidencias','Casos por tipo','doughnut',Object.keys(data.kinds??{}).map(k=>states[k]??k),[dataset('Incidencias',Object.values(data.kinds??{}),[color.green,color.amber,color.red,color.mint,color.dark,color.light])]]
    ];
}
function graphCards(specs,offset=0){
    return '<div class="graph-grid">'+specs.map(([title,subtitle,type,labels,sets],i)=>panel(title,subtitle,sets.some(x=>x.data.some(Boolean))&&window.Chart?'<div class="chart-surface"><canvas id="chart-'+(i+offset)+'" role="img" aria-label="'+esc(title)+'"></canvas></div>':empty('Sin datos para esta gráfica.'))).join('')+'</div>';
}
function drawCharts(specs,offset=0){
    if(!window.Chart)return;
    Chart.defaults.font.family='Inter, sans-serif';Chart.defaults.color='#53665e';
    specs.forEach(([title,subtitle,type,labels,sets],i)=>{
        const canvas=$('#chart-'+(i+offset));if(!canvas)return;
        const donut=type==='doughnut';
        cleanup.push(new Chart(canvas,{
            type,data:{labels,datasets:sets},
            options:{responsive:true,maintainAspectRatio:false,animation:{duration:250},
                ...(donut?{cutout:'72%'}:{scales:{x:{grid:{display:false},ticks:{maxTicksLimit:9}},y:{beginAtZero:true,grid:{color:'#eaf0ec'},border:{display:false}}}}),
                plugins:{legend:{display:donut||sets.length>1,position:'bottom',labels:{usePointStyle:true,boxWidth:8,padding:14}},
                    tooltip:{mode:donut?'point':'index',intersect:donut}}
            }
        }));
    });
}
function recentTable(rows){
    return table(['Empleado','Jornada','Entrada','Salida','Estado'],rows.map(r=>[personCell(r),dateLabel(r.fecha),clockText(r.entrada),clockText(r.salida),statusCell(r)]),{raw:[0,4]});
}
function personCell(r){
    return '<span class="person"><span class="avatar small-avatar">'+esc(initialLetters(r.nombre))+'</span><span><strong>'+esc(r.nombre)+'</strong><small>'+esc(r.numero)+'</small></span></span>';
}
function statusCell(r){
    return '<div class="status-stack">'+badge(r.estado)+(r.retardo?badge('retardo','Retardo · '+Math.round(r.retardo/60)+' min'):'')+(r.anticipada?badge('salida_anticipada'):'')+(r.corregido?badge('corregida'):'')+'</div>';
}
function overview(data){
    const specs=charts(data),p=data.periodo;
    surface.innerHTML='<div class="summary-title"><div><h2>Indicadores principales</h2><p>'+esc(dateLabel(p.desde)+' al '+dateLabel(p.hasta))+'</p></div>'+button('Ver asistencias','ghost','data-action="route" data-id="asistencias"')+'</div>'
      +kpis(mainKpi,data.metrics,'main-kpis')+graphCards(specs.slice(0,4))
      +'<div class="summary-title"><div><h2>Seguimiento de jornada</h2></div></div>'+kpis(otherKpi,data.metrics,'support-kpis')
      +panel('Jornadas recientes','Últimas entradas del periodo',recentTable(data.recent))
      +'<details class="chart-details"><summary>Más gráficas de asistencia</summary>'+graphCards(specs.slice(4),4)+'</details>';
    const detail=$('.chart-details',surface);
    drawCharts(specs.slice(0,4));
    detail.addEventListener('toggle',()=>{
        if(!detail.open||detail.dataset.ready)return;
        detail.dataset.ready='1';
        drawCharts(specs.slice(4),4);
    });
}
function attendance(data){
    const rows=data.rows.map(r=>[personCell(r),r.departamento,dateLabel(r.fecha),r.turno?.nombre??'Sin turno',clockText(r.entrada),
      clockText(r.descansos[0]?.inicio),clockText(r.descansos[0]?.fin),dur(r.pausa),clockText(r.salida),dur(r.neto),dur(r.extra),statusCell(r),action('Detalle','detail',r.id)]);
    const pages=Math.max(1,Math.ceil(data.total/15));
    const pagination='<div class="pagination"><span>'+data.total+' jornadas · Página '+data.page+' de '+pages+'</span><div>'
      +button('Anterior','small ghost','data-action="page" data-id="'+(data.page-1)+'" '+(data.page<=1?'disabled':''))
      +button('Siguiente','small ghost','data-action="page" data-id="'+(data.page+1)+'" '+(data.page>=pages?'disabled':''))+'</div></div>';
    surface.innerHTML=panel('Registros de asistencia','Las modificaciones se realizan desde Correcciones.',table(['Empleado','Departamento','Jornada','Turno','Entrada','Inicio pausa','Fin pausa','Pausas','Salida','Horas netas','Excedente','Estado','Acciones'],rows,{raw:[0,11,12]})+pagination,
      '<label class="inline-label">Orden<select id="sort-order">'+opts([['fecha:desc','Fecha más reciente'],['fecha:asc','Fecha más antigua'],['nombre:asc','Empleado A–Z'],['neto:desc','Más horas netas'],['retardo:desc','Mayor retardo']],state.orden+':'+state.direccion)+'</select></label>');
    $('#sort-order').onchange=e=>{[state.orden,state.direccion]=e.target.value.split(':');state.pagina=1;render();};
}
function employeeList(){
    const rows=catalogs.empleados.map(u=>[u.nombre,action('Editar','employee',u.id)+action('Expediente','history',u.id)]);
    surface.innerHTML=panel('Directorio de empleados',catalogs.empleados.length+' trabajadores',table(['Empleado','Acciones'],rows,{raw:[1]}),
        button(line('user-plus')+'Nuevo empleado','primary','data-action="employee" data-id="0"'));
}
const dayNames=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
function shifts(){
    const rows=catalogs.turnos.map(s=>[s.nombre,s.entrada.slice(0,5)+' – '+s.salida.slice(0,5)+(s.salida<s.entrada?' · nocturno':''),dayNames.filter((_,i)=>s.dias&(1<<i)).join(', '),s.descanso+' min · '+(s.computable?'Computable':'No computable'),s.tolerancia+' min',s.empleados,active(s.activo),action('Editar','shift',s.id)]);
    surface.innerHTML=panel('Turnos configurados','El turno puede terminar al día siguiente.',table(['Turno','Horario','Días','Descanso','Tolerancia','Empleados asignados','Estado','Acciones'],rows,{raw:[6,7]}),button('Nuevo turno','primary','data-action="shift" data-id="0"'));
}
let permitsCache=[],issuesCache=[],correctionsCache=[];
function permits(rows){
    permitsCache=rows;
    surface.innerHTML=panel('Permisos autorizados y cancelados','Registra el tipo y las fechas de cada ausencia.',
      table(['Empleado','Tipo','Desde','Hasta','Motivo','Estado','Acciones'],rows.map(r=>[r.nombre,states[r.tipo],dateLabel(r.desde),dateLabel(r.hasta),r.motivo,badge(r.estado==='autorizado'?'trabajando':'sin_entrada',r.estado==='autorizado'?'Autorizado':'Cancelado'),action('Editar','permit',r.id)]),{raw:[5,6]}),
      button('Nuevo permiso','primary','data-action="permit" data-id="0"'));
}
function issues(rows){
    issuesCache=rows;
    surface.innerHTML=panel('Incidencias del periodo','Las faltas se calculan al vencer el turno y su tolerancia.',
      table(['Empleado','Jornada','Incidencia','Estado','Observaciones','Acciones'],rows.map(r=>[r.nombre,dateLabel(r.fecha),badge(r.tipo),badge(r.estado),r.observaciones||'—',action('Revisar','issue',r.id)+action('Vincular corrección','issueCorrection',r.id)]),{raw:[2,3,5]}));
}
function corrections(rows){
    correctionsCache=rows;
    surface.innerHTML=panel('Bitácora de correcciones','Consulta el movimiento anterior, el valor efectivo y el responsable.',
      table(['Empleado','Jornada','Responsable','Motivo','Fecha de ajuste','Acciones'],rows.map(r=>[r.nombre,dateLabel(r.jornada),r.administrador,r.motivo,dateLabel(localInput(r.fecha))+' '+clockText(r.fecha),action('Ver bitácora','audit',r.id)]),{raw:[5]}),
      button('Nueva corrección','primary','data-action="correction"'));
}
function reports(data){
    const title=reportOptions.find(x=>x[0]===state.tipo)?.[1]??'Asistencia y jornada';
    const period=dateLabel(data.periodo.desde)+' al '+dateLabel(data.periodo.hasta);
    surface.innerHTML='<div class="print-head">'+logo()+'<div><h1>'+esc(title)+'</h1><p>'+esc(C.settings.empresa+' · '+period)+'</p></div></div>'
      +panel(title,period,table(data.headers,data.rows)+(!data.rows.length?'':'<div class="pagination">'+data.rows.length+' registros</div>'),
      button(line('file-spreadsheet')+'Descargar Excel','primary','data-action="export" data-id="xlsx"')+button('CSV','ghost','data-action="export" data-id="csv"')+button('Imprimir','ghost','data-action="print"'));
}
function fieldsForm(fields,submitLabel='Guardar cambios'){
    return '<form class="editor-form">'+fields+'<p class="form-error full" role="alert" hidden></p><div class="form-actions full"><button type="submit" class="btn primary">'+esc(submitLabel)+'</button></div></form>';
}
const views={inicio:overview,empleados:employeeList,asistencias:attendance,permisos:permits,incidencias:issues,correcciones:corrections,reportes:reports};
function editor(title,description,fields,onSave,buttonLabel){
    const d=dialog(title,fieldsForm(fields,buttonLabel),description);
    const form=$('.editor-form',d);
    submit(form,async data=>{await onSave(data,form,d);});
    return form;
}
async function saveEditor(action,data,d,{refresh=false,message='Cambios guardados.'}={}){
    await api(action,{data,label:'Guardando cambios…'});
    d.close();toast(message);
    if(refresh)catalogs=await api('catalogos',{label:'Actualizando catálogos…'});
    await render();
}
function fileData(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('No se pudo leer la fotografía.'));r.readAsDataURL(file);});}
function editEmployee(id){
    const row=catalogs.empleados.find(x=>x.id===id);
    const current=row??{activo:true,ingreso:today};
    const catalogSelect=(name,title,list,value)=>select(name,title,[['','Selecciona…'],...list.filter(x=>x.activo||x.id===value).map(x=>[x.id,x.nombre])],value??'',true);
    editor(row?'Editar empleado':'Registrar empleado','Actualiza el expediente y el acceso del trabajador.',
      field('nombre','Nombre completo',current.nombre,'text','required maxlength="160"')+field('numero','Número de empleado',current.numero,'text','required maxlength="40"')
      +field('usuario','Usuario',current.usuario,'text','required maxlength="80"')+field('puesto','Puesto',current.puesto,'text','required maxlength="100"')
      +catalogSelect('departamento','Departamento',catalogs.departamentos,current.departamento)+catalogSelect('turno','Turno',catalogs.turnos,current.turno)
      +field('ingreso','Fecha de ingreso',current.ingreso,'date')+select('activo','Estado',activeOpts,+current.activo)
      +(C.settings.modo==='demo'?'<p class="full editor-meta">El acceso de este entorno usa la clave de demostración.</p>':field('clave',row?'Nueva contraseña (opcional)':'Contraseña inicial','','password',(row?'':'required ')+'minlength="10" maxlength="72" autocomplete="new-password"'))
      +'<label>Fotografía opcional<input type="file" accept="image/png,image/jpeg,image/webp" id="photo-upload"><small>Hasta 350 KB.</small></label>'
      +(current.foto?'<label class="check-label full"><input type="checkbox" name="quitar_foto" value="1">Quitar fotografía actual</label>':''),
      async(data,form,d)=>{
          const file=$('#photo-upload',form).files[0];
          if(file){if(file.size>350000)throw new Error('La fotografía debe pesar hasta 350 KB.');data.foto=await fileData(file);}
          await saveEditor('guardar-empleado',{id,...data},d,{refresh:true});
      });
}
function editShift(id){
    const s=catalogs.turnos.find(x=>x.id===id)??{entrada:'07:00',salida:'16:00',dias:31,descanso:60,computable:0,tolerancia:5,multiples:1,activo:true};
    const days='<fieldset class="full day-picker"><legend>Días laborables</legend>'+dayNames.map((name,i)=>'<label class="check-label"><input type="checkbox" value="'+(1<<i)+'" data-day '+(s.dias&(1<<i)?'checked':'')+'>'+name+'</label>').join('')+'</fieldset>';
    editor(id?'Editar turno':'Crear turno','Si la salida es anterior a la entrada, el turno termina al día siguiente.',
        field('nombre','Nombre del turno',s.nombre,'text','required maxlength="100"')+select('activo','Estado',activeOpts,+s.activo)
        +field('entrada','Entrada programada',s.entrada.slice(0,5),'time')+field('salida','Salida programada',s.salida.slice(0,5),'time')
        +field('descanso','Descanso programado (minutos)',s.descanso,'number','required min="0" max="1439"')
        +field('tolerancia','Tolerancia de entrada (minutos)',s.tolerancia,'number','required min="0" max="240"')
        +select('computable','Descanso computable',yesNo,s.computable)+select('multiples','Permitir varios descansos',yesNo,s.multiples)+days,
        async(data,form,d)=>{const dias=$$('[data-day]:checked',form).reduce((n,e)=>n+Number(e.value),0);if(!dias)throw new Error('Selecciona al menos un día laborable.');await saveEditor('guardar-turno',{id,dias,...data},d,{refresh:true});});
}
function editPermit(id){
    const p=permitsCache.find(x=>x.id===id)??{desde:today,hasta:today,estado:'autorizado',tipo:'permiso'};
    editor(id?'Editar permiso':'Registrar permiso','',select('empleado','Empleado',[['','Selecciona…'],...personOptions().slice(1)],p.empleado,true)
      +select('tipo','Tipo de ausencia',typeOptions,p.tipo)+field('desde','Fecha de inicio',p.desde,'date')+field('hasta','Fecha de fin',p.hasta,'date')
      +select('estado','Estado',[['autorizado','Autorizado'],['cancelado','Cancelado']],p.estado)+field('motivo','Motivo',p.motivo,'text','required maxlength="255"'),
      (data,form,modal)=>saveEditor('guardar-permiso',{id,...data},modal));
}
function registerLivePermit(){
    const date=todayDemo();
    let previous='',requestId;
    editor('Registrar permiso','El rango incluye las dos fechas.',
        select('empleado','Empleado',[['','Selecciona…'],...personOptions().slice(1)],liveFilters.persona,true)
        +select('tipo','Tipo de ausencia',typeOptions,'permiso')
        +field('desde','Fecha de inicio',date,'date')+field('hasta','Fecha de fin',date,'date')
        +field('motivo','Motivo','','text','required maxlength="255"'),
        async(data,form,modal)=>{
            if(!data.desde||!data.hasta||data.hasta<data.desde)throw new Error('La fecha de fin debe ser igual o posterior a la de inicio.');
            const payload=JSON.stringify(data);
            if(payload!==previous){requestId=uuid();previous=payload;}
            await portalesAuth.registrarPermiso(data,requestId);
            modal.close();
            liveFilters={desde:data.desde,hasta:data.hasta>shiftDay(data.desde,92)?shiftDay(data.desde,92):data.hasta,persona:data.empleado};
            toast('Permiso guardado en Portales.');
            await render();
        });
}
function cancelLivePermit(id){
    const permit=livePermits.find(row=>row.id===id&&!row.cancelado);
    if(!permit)return;
    editor('Cancelar permiso',permit.nombre+' · '+dateLabel(permit.desde)+' al '+dateLabel(permit.hasta),
        '<p class="full">El permiso quedará en el historial y dejará de justificar esas fechas.</p>',
        async(data,form,modal)=>{
            await portalesAuth.cancelarPermiso(id);
            modal.close();
            toast('Permiso cancelado en Portales.');
            await render();
        },'Confirmar cancelación');
}
function editIssue(id){
    const r=issuesCache.find(x=>x.id===id);if(!r)return;
    editor('Revisar incidencia',r.nombre+' · '+dateLabel(r.fecha)+' · '+(states[r.tipo]??r.tipo),
      select('estado','Estado',[['pendiente','Pendiente'],['revisada','Revisada']],r.estado)+textArea('observaciones','Observaciones',r.observaciones),
      (data,form,modal)=>saveEditor('guardar-incidencia',{id,...data},modal));
}
function movementsTable(rows){
    return table(['Movimiento','Hora local','Estado'],rows.map(m=>[types[m.tipo]??m.tipo,dateLabel(localInput(m.hora))+' '+clockText(m.hora,true),badge(m.invalidado?'sin_entrada':'trabajando',m.invalidado?'Invalidado':'Vigente')]),{raw:[2]});
}
async function seeDetail(id){
    const data=await api('detalle',{params:{id},label:'Consultando movimientos…'});
    const {record:r,status:x}=data;
    const breakList=x.breaks.length?table(['Inicio','Fin','Duración','Computable'],x.breaks.map(b=>[clockText(b.inicio),clockText(b.fin),b.fin?dur((new Date(b.fin.replace(' ','T')+'Z')-new Date(b.inicio.replace(' ','T')+'Z'))/1000):'En curso',b.computable?'Sí':'No'])):empty('Esta jornada no tiene descansos.');
    const d=dialog('Detalle de jornada','<div class="detail-stats">'+badge(x.state)+'<span>Horas netas <strong>'+dur(x.net)+'</strong></span><span>Descanso <strong>'+dur(x.pause)+'</strong></span></div><h3>Movimientos</h3>'+movementsTable(data.movements)+'<h3>Descansos</h3>'+breakList
       +'<div class="form-actions">'+button('Gestionar corrección','primary','id="detail-correction"')+'</div>',r.nombre+' · '+dateLabel(r.fecha)+' · '+(r.turno?.nombre??'Sin turno'));
    $('#detail-correction',d).onclick=()=>launchCorrection({empleado:r.empleado,fecha:r.fecha,detail:data});
}
async function launchCorrection(context={}){
    const live=portalesAuth.connected;
    const limit=todayDemo();
    let detail=context.detail??null;
    const candidates=personOptions().slice(1);
    const setup=select('empleado','Empleado',[['','Selecciona…'],...candidates],context.empleado,true)
      +field('fecha','Día de asistencia',context.fecha??(live?limit:today),'date','required max="'+esc(live?limit:today)+'"')
      +'<div class="full" id="correction-original"></div>'
      +select('operacion','Operación',[['agregar','Agregar movimiento'],['ajustar','Ajustar hora'],['invalidar','Invalidar movimiento'],['justificar','Justificar ausencia']],context.incidencia?.endsWith('|falta')?'justificar':'agregar')
      +'<div id="correction-absence">'+select('ausencia','Tipo de justificación',typeOptions,'justificada')+'</div>'
      +'<div id="correction-movement"></div><div id="correction-type">'+select('tipo','Movimiento',Object.entries(types),context.incidencia?.endsWith('|salida_omitida')?'salida':'entrada')+'</div>'
      +'<div id="correction-time">'+field('hora','Fecha y hora nueva','','datetime-local','')+'</div>'
      +field('motivo','Motivo','','text','required maxlength="255"')+textArea('observaciones','Observaciones')
      +'<p class="full editor-meta">Responsable: '+esc(C.user.nombre)+' · '+esc(dateLabel(today))+'</p>';
    const f=editor('Registrar corrección','Elige el día que quieres corregir. Puedes agregar un marcaje aunque ese día esté vacío.',setup,
      async(data,form,modal)=>{
          if(live){
              if(!detail)throw new Error('Espera a que cargue la jornada antes de guardar.');
              try {
                  await portalesAuth.corregir(data);
              } catch (error) {
                  await fetchDetail();
                  visible();
                  throw error;
              }
              toast('Corrección guardada en Portales.');
              form.elements.motivo.value='';
              form.elements.observaciones.value='';
              await fetchDetail();
              if(section!=='correcciones')await render();
              return;
          }
          if(context.incidencia)data.incidencia=context.incidencia;
          await saveEditor('corregir',data,modal,{message:'Corrección registrada. Los resultados se actualizaron.'});
      },'Aplicar corrección');
    if(context.incidencia){f.empleado.setAttribute('aria-readonly','true');f.fecha.readOnly=true;$$('option',f.empleado).forEach(o=>o.disabled=o.value!==String(context.empleado));}
    let fetching=0;
    function visible(){
        const op=f.operacion.value,needMove=['ajustar','invalidar'].includes(op),needTime=['agregar','ajustar'].includes(op);
        $('#correction-movement',f).hidden=!needMove;$('#correction-time',f).hidden=!needTime;$('#correction-type',f).hidden=op!=='agregar';
        if(f.movimiento){f.movimiento.disabled=!needMove;f.movimiento.required=needMove;}
        f.hora.disabled=!needTime;f.hora.required=needTime;f.tipo.disabled=op!=='agregar';
        $('#correction-absence',f).hidden=op!=='justificar';f.ausencia.disabled=op!=='justificar';
        if(live)f.querySelector('[type=submit]').disabled=Boolean(f.dataset.pending)||!detail||(needMove&&!detail.movements.some(m=>!m.invalidado));
    }
    function update(){
        const m=detail?.movements.filter(x=>!x.invalidado)??[];
        const history=live&&detail?.bitacora?.length
            ? '<details class="original-detail"><summary>Bitácora ('+detail.bitacora.length+')</summary>'+detail.bitacora.map(entry=>
                '<details><summary>'+esc(entry.operacion)+' · '+esc(entry.motivo)+'</summary><p>Administrador: '+esc(entry.administrador_id)
                +' · '+esc(localInput(entry.creado_en).replace('T',' '))+'</p><h3>Antes</h3>'+movementsTable(entry.anterior)
                +'<h3>Después</h3>'+movementsTable(entry.nuevo)+'</details>').join('')+'</details>' : '';
        $('#correction-original',f).innerHTML=detail
            ? '<details class="original-detail" '+(live?'open':'')+'><summary>Marcajes de la jornada ('+m.length+' vigentes)</summary>'
                +(detail.movements.length?movementsTable(live?detail.movements:m):'<p>Este día aún no tiene marcajes. Usa «Agregar movimiento».</p>')+'</details>'
                +(detail.justificacion?'<p>Justificación vigente: '+esc(states[detail.justificacion.tipo])+'</p>':'')+history : '';
        $('#correction-movement',f).innerHTML=select('movimiento','Marcaje existente',[['','Selecciona…'],...m.map(x=>[x.id,types[x.tipo]+' · '+dateLabel(localInput(x.hora))+' · '+clockText(x.hora,true)])],'');
        f.movimiento.onchange=()=>{const old=m.find(x=>x.id==f.movimiento.value);if(old)f.hora.value=localInput(old.hora);};
        visible();
    }
    async function fetchDetail(){
        const token=++fetching;detail=null;formError(f,'');update();
        if(!f.empleado.value||!f.fecha.value)return;
        try{
            const result=live?await portalesAuth.jornada(f.empleado.value,f.fecha.value):
                await api('detalle',{params:{id:f.empleado.value+'~'+f.fecha.value},label:'Consultando valor original…'});
            if(token===fetching&&f.isConnected){detail=live?{...result,movements:result.movimientos}:result;update();}
        }catch(e){if(token===fetching&&f.isConnected)formError(f,e.message);}
    }
    f.operacion.onchange=()=>{
        if(f.operacion.value==='agregar')f.hora.value='';
        visible();
    };
    f.addEventListener('submit-complete',visible);
    f.empleado.onchange=fetchDetail;
    f.fecha.onchange=()=>{
        f.hora.value='';
        void fetchDetail();
    };
    update();if(!detail&&context.empleado)await fetchDetail();
}
function seeAudit(id){
    const r=correctionsCache.find(x=>x.id===id);if(!r)return;
    dialog('Bitácora de corrección','<p><strong>Motivo</strong> '+esc(r.motivo)+'</p>'+(r.observaciones?'<p>'+esc(r.observaciones)+'</p>':'')+'<h3>Antes</h3>'+movementsTable(r.anterior)+'<h3>Después</h3>'+movementsTable(r.nuevo),
      r.nombre+' · '+dateLabel(r.jornada)+' · '+r.administrador);
}
async function seeHistory(id){
    const r=catalogs.empleados.find(x=>x.id===id);if(!r)return;
    const end=today||new Date().toISOString().slice(0,10);
    const start=new Date(Date.parse(end+'T12:00:00Z')-45*86400000).toISOString().slice(0,10);
    const data=await api('reporte',{params:{tipo:'asistencia',periodo:'rango',desde:start,hasta:end,empleado:id},label:'Consultando expediente…'});
    dialog('Expediente de asistencia','<div class="history-profile">'+(r.foto?'<img class="employee-picture" alt="" src="'+esc(apiUrl('foto',{id}))+'">':'')+'<div><strong>'+esc(r.nombre)+'</strong><p>'+esc(r.puesto+' · '+r.area)+'</p></div></div>'
       +table(['Jornada','Entrada','Salida','Horas netas','Estado'],data.rows.map(x=>[dateLabel(x[0]),x[5],x[6],x[8],x[12]])),r.numero+' · Últimos 46 días');
}
async function exportReport(format){
    const blob=await api('exportar',{params:{...pickFilters('reportes'),formato:format},label:format==='xlsx'?'Generando Excel…':'Generando reporte…',file:true});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tuled-'+state.tipo+'.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Reporte descargado.');
}
function exportAttendance(){
    if(!liveExport)throw new Error('Consulta el periodo antes de descargar el reporte.');
    const {columns,rows,desde,hasta,empleado}=liveExport;
    const workbook=attendanceWorkbook(XLSX,columns,rows,desde,hasta,empleado);
    XLSX.writeFile(workbook,'TULED-asistencia-'+desde+'-a-'+hasta+'.xlsx',{compression:true});
    toast('Reporte de asistencia descargado.');
}
function changePassword(){
    editor('Cambiar contraseña','Usa una contraseña de al menos 12 caracteres.',
      field('actual','Contraseña actual','','password','required autocomplete="current-password"')
      +field('nueva','Nueva contraseña','','password','required minlength="12" maxlength="72" autocomplete="new-password"'),
      async(data,form,d)=>{
          if(!portalesAuth.connected){
              await saveEditor('cambiar-clave',data,d,{message:'Contraseña actualizada.'});
              return;
          }
          await portalesAuth.changePassword(data.actual,data.nueva);
          d.close();
          toast('Contraseña actualizada.');
      });
}
surface.addEventListener('click',async e=>{
    const b=e.target.closest('[data-action]');if(!b||b.disabled)return;
    const raw=b.dataset.id,id=Number(raw);let issued;
    try{
        switch(b.dataset.action){
          case 'retry':await render();break;
          case 'route':route(raw);break;
          case 'page':state.pagina=id;await render();break;
          case 'detail':await seeDetail(raw);break;
          case 'employee':editEmployee(id);break;
          case 'shift':editShift(id);break;
          case 'permit':editPermit(id);break;
          case 'new-live-permit':registerLivePermit();break;
          case 'cancel-live-permit':cancelLivePermit(id);break;
          case 'issue':editIssue(raw);break;
          case 'correction':await launchCorrection();break;
          case 'live-correction':{
              const [empleado,fecha]=raw.split('~');
              await launchCorrection({empleado,fecha});
              break;
          }
          case 'issueCorrection':issued=issuesCache.find(x=>x.id===raw);if(issued)await launchCorrection({empleado:issued.empleado,fecha:issued.fecha,incidencia:raw});break;
          case 'audit':seeAudit(id);break;
          case 'history':await seeHistory(id);break;
          case 'export':b.disabled=true;try{await exportReport(raw);}finally{b.disabled=false;}break;
          case 'live-export':exportAttendance();break;
          case 'print':window.print();break;
        }
    }catch(e){toast(e.message,true);}
});
if(productionPortal&&!decemberPreview)showLogin();
else adminStart();
