'use strict';
const view=$('#terminal-view');let idle,returnTimer,marking=false,current=null,attempt=null,ending=false;const logoutKey='tuled-terminal-cierre';
const checkinIcon={entrada:'hora-entrada',descanso_inicio:'descanso',descanso_fin:'finalizar-descanso',salida:'hora-salida'};
const confirmation={entrada:'Entrada registrada correctamente',descanso_inicio:'Descanso iniciado',descanso_fin:'Descanso finalizado',salida:'Salida registrada correctamente'};
function shared(){return C.settings.compartida==='1';}
function sessionExpired(){
    clearTimeout(idle);clearTimeout(returnTimer);C.user=null;current=null;attempt=null;
    showLogin();toast('La sesión expiró. Vuelve a ingresar.',true);
}
function resetIdle(){
    clearTimeout(idle);
    if(shared()&&C.user)idle=setTimeout(()=>signOut(),Number(C.settings.inactividad)*1000);
}
function welcome(){
    view.className='terminal-card welcome';
    view.innerHTML='<div class="section-icon">'+img('hora-entrada')+'</div><h1>Bienvenido a Tuled</h1><p>Accede para registrar tu entrada, descanso o salida.</p><button class="btn primary big" type="button" data-terminal="login">Iniciar sesión</button>'+(C.settings.modo==='demo'?'<small class="terminal-demo">Terminal de demostración</small>':'');
}
function showLogin(){
    view.className='terminal-card login-card';
    view.replaceChildren($('#terminal-login').content.cloneNode(true));
    login($('#login-form'),loadShift);
    $('[name=usuario]',view).focus({preventScroll:true});
}
async function loadShift(){
    current=await api('jornada',{label:'Consultando jornada…'});
    resetIdle();shift();
}
function shift(){
    if(!C.user||!current){welcome();return;}
    view.className='terminal-card shift-card';
    const {status,allowed,shift:s,date}=current;
    view.innerHTML='<div class="employee-head"><div class="employee-icon">'+img('credencial-empleado')+'</div><div><h1>'+esc(C.user.nombre)+'</h1><p>'+esc(C.user.numero)+' · '+esc(C.user.departamento)+'</p></div>'+badge(status.state)+'</div>'
      +'<div class="shift-brief"><span><strong>Turno</strong> '+esc(s?s.entrada.slice(0,5)+' a '+s.salida.slice(0,5)+(s.salida<s.entrada?' · termina al día siguiente':''):'Sin turno asignado')+'</span><span><strong>Jornada</strong> '+esc(dateLabel(date))+'</span></div>'
      +'<dl class="shift-stats">'+[['Entrada',clockText(status.entry)],['Salida',clockText(status.exit)],['Descanso',dur(status.pause)],['Horas trabajadas',dur(status.net)]].map(([k,v],i)=>'<div><dt>'+k+'</dt><dd '+(i===2?'data-pause':i===3?'data-net':'')+'>'+v+'</dd></div>').join('')+'</dl>'
      +'<div class="punch-grid">'+Object.keys(names).map(type=>{
          const past=current.moves.some(m=>m.tipo===type);
          const active=allowed.includes(type);
          return '<button class="punch '+(past&&!active?'done':'')+'" type="button" data-punch="'+type+'" '+(active?'':'disabled')+'>'+img(checkinIcon[type])+'<strong>'+names[type]+'</strong><small>'+(active?'Disponible':past?'Completado':'No disponible')+'</small></button>';
      }).join('')+'</div><div class="terminal-actions"><button class="btn ghost" data-terminal="historial">Mis registros</button><button class="btn ghost" data-terminal="salir">Cerrar sesión</button></div>';
}
setInterval(()=>{
    if(!current||!$('[data-net]')||!['trabajando','en_descanso'].includes(current.status.state))return;
    const t=Date.now()+clockDelta; const elapsed=Math.max(0,Math.floor((t-Date.parse(current.status.entry.replace(' ','T')+'Z'))/1000));
    const pause=current.status.breaks.reduce((sum,b)=>sum+Math.max(0,Math.floor(((b.fin?Date.parse(b.fin.replace(' ','T')+'Z'):t)-Date.parse(b.inicio.replace(' ','T')+'Z'))/1000)),0);
    $('[data-net]').textContent=dur(elapsed-(current.shift?.computable?0:pause));$('[data-pause]').textContent=dur(pause);
},1000);
async function mark(type,button){
    if(marking||!current?.allowed.includes(type))return;
    marking=true;$$('[data-punch]').forEach(b=>b.disabled=true);$('small',button).textContent='Procesando…';
    if(!attempt||attempt.type!==type)attempt={type,token:uuid()};
    clearTimeout(idle);
    try{
        const r=await api('marcar',{data:{tipo:type,solicitud:attempt.token},label:{entrada:'Registrando entrada…',salida:'Registrando salida…',descanso_inicio:'Iniciando descanso…',descanso_fin:'Finalizando descanso…'}[type]});
        attempt=null;current=r.jornada;view.className='terminal-card confirmation';
        view.innerHTML='<div class="section-icon">'+img('registro-exitoso')+'</div><h1>'+confirmation[type]+'</h1><strong class="confirmation-time">'+clockText(r.at,true)+'</strong><p>'+esc(C.user?.nombre)+'</p>'+(shared()?'<small>Esta terminal volverá a la pantalla de acceso.</small>':'<button class="btn primary" data-terminal="jornada">Volver a mi jornada</button>');
        if(shared())returnTimer=setTimeout(()=>signOut(true),Number(C.settings.confirmacion)*1000);
    }catch(e){if(e.status!==0&&e.status<500)attempt=null;toast(e.message,true);if(C.user){shift();resetIdle();}}
    finally{marking=false;}
}
async function signOut(openLogin=false){
    if(ending)return;
    clearTimeout(returnTimer);clearTimeout(idle);returnTimer=null;
    const needsLogout=C.user||sessionStorage.getItem(logoutKey);
    C.user=null;current=null;attempt=null;welcome();
    if(!needsLogout){if(openLogin)showLogin();return;}
    ending=true;sessionStorage.setItem(logoutKey,'1');
    try{
        const a=await api('logout',{data:{},quiet:true});C.csrf=a.csrf;sessionStorage.removeItem(logoutKey);
    }catch(error){
        if(error.status===401||error.status===419){sessionStorage.removeItem(logoutKey);location.reload();return;}
        toast('Sesión oculta. Se cerrará al recuperar la conexión.',true);
    }finally{ending=false;}
    if(openLogin&&!sessionStorage.getItem(logoutKey))showLogin();
}
async function showHistory(){
    try{
        const rows=await api('historial',{label:'Consultando tus movimientos…'});
        view.className='terminal-card history-card';
        view.innerHTML='<div class="employee-head"><div class="employee-icon">'+img('historial')+'</div><div><h1>Mis registros</h1><p>'+esc(C.user.nombre)+'</p></div></div>'
          +table(['Jornada','Movimiento','Hora'],rows.flatMap(r=>r.detalle.map(m=>[dateLabel(r.fecha),types[m.tipo],clockText(m.hora,true)])))
          +'<div class="terminal-actions"><button class="btn ghost" data-terminal="jornada">Volver a mi jornada</button><button class="btn ghost" data-terminal="salir">Cerrar sesión</button></div>';
        resetIdle();
    }catch(e){toast(e.message,true);}
}
view.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.punch){mark(b.dataset.punch,b);return;}
    switch(b.dataset.terminal){
      case 'login':if(sessionStorage.getItem(logoutKey))signOut(true);else if(!ending)showLogin();break;case 'inicio':welcome();break;case 'jornada':shift();resetIdle();break;
      case 'historial':showHistory();break;case 'salir':signOut();break;
    }
});
['pointerdown','keydown'].forEach(event=>view.addEventListener(event,()=>{if(C.user&&!returnTimer&&!marking)resetIdle();}));
addEventListener('online',()=>{if(sessionStorage.getItem(logoutKey))signOut();});
if(sessionStorage.getItem(logoutKey))signOut();
else if(C.user)loadShift().catch(e=>{if(C.user){welcome();toast(e.message,true);}});
else welcome();
