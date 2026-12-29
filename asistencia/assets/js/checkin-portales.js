'use strict';

const checadorPortales = (() => {
    const endpoint = 'https://qvwcextojzsfnjulouph.supabase.co/rest/v1/rpc/';
    const key = 'sb_publishable_ue9lN9b2KSmdJ9MWPRzCKA_KtaGEHyR';
    let token = null;

    async function rpc(name, body) {
        let response;
        try {
            response = await fetch(endpoint + name, {
                method:'POST', cache:'no-store', signal:AbortSignal.timeout(20000),
                headers:{apikey:key,'Content-Type':'application/json'}, body:JSON.stringify(body)
            });
        } catch {
            throw new ApiProblem('Portales no respondió. Vuelve a intentar.',0);
        }
        const value = await response.json().catch(() => null);
        if (!response.ok) {
            throw new ApiProblem(value?.code === 'P0001' ? value.message : 'Portales no pudo completar la solicitud.',response.status);
        }
        return value;
    }

    function describe({fecha,moves}, now = Date.now()) {
        const last = moves.at(-1)?.tipo;
        const entry = moves.find(m => m.tipo === 'entrada')?.hora;
        const exit = moves.findLast(m => m.tipo === 'salida')?.hora;
        const breaks = [];
        for (const m of moves) {
            if (m.tipo === 'descanso_inicio') breaks.push({inicio:m.hora});
            if (m.tipo === 'descanso_fin' && breaks.length && !breaks.at(-1).fin) breaks.at(-1).fin = m.hora;
        }
        const pause = breaks.reduce((total,b) => total + Math.max(0,((b.fin ? Date.parse(b.fin) : exit ? Date.parse(exit) : now)-Date.parse(b.inicio))/1000),0);
        const net = entry ? Math.max(0,((exit ? Date.parse(exit) : now)-Date.parse(entry))/1000-pause) : 0;
        const allowed = !last ? ['entrada'] : last === 'descanso_inicio' ? ['descanso_fin'] :
            last === 'salida' ? [] : ['descanso_inicio','salida'];
        const state = !last ? 'sin_entrada' : last === 'salida' ? (entry ? 'finalizada' : 'incompleta') :
            last === 'descanso_inicio' ? 'en_descanso' : entry ? 'trabajando' : 'incompleta';
        return {date:fecha,moves,allowed,status:{state,entry,exit,breaks,pause,net}};
    }

    return async function(action,{params={},data={},label='Consultando Portales…',quiet=false}={}) {
        if (action === 'estado') {
            return {zone:'America/Monterrey',today:todayDemo(),now:new Date().toISOString()};
        }
        if (!quiet) LoadingOverlay.start(label);
        try {
            if (action === 'buscar-empleados') return await rpc('tuled_buscar_checador',{busqueda:params.nombre});
            if (action === 'login') {
                const result = await rpc('tuled_entrar_checador',{persona:data.usuario,pin:data.clave});
                if (!result) throw new ApiProblem('PIN incorrecto o acceso temporalmente bloqueado.',401);
                token = result.token;
                return result;
            }
            const routes = {jornada:'jornada',historial:'historial',marcar:'marcar',logout:'salir'};
            const result = token && await rpc('tuled_operar_checador',{
                llave:token,operacion:routes[action],movimiento:data.tipo || null,peticion:data.solicitud || null
            });
            if (action === 'logout') {token=null;return {};}
            if (!result) {
                token=null;
                if (C.user) sessionExpired();
                throw new ApiProblem('La sesión expiró. Vuelve a ingresar.',401);
            }
            if (action === 'marcar') return {at:result.at,jornada:describe(result)};
            return action === 'jornada' ? describe(result) : result;
        } finally {
            if (!quiet) LoadingOverlay.end();
        }
    };
})();
