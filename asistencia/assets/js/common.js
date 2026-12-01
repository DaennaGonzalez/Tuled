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
