'use strict';

const portalesAuth = (() => {
    const base = 'https://qvwcextojzsfnjulouph.supabase.co';
    const key = 'sb_publishable_ue9lN9b2KSmdJ9MWPRzCKA_KtaGEHyR';
    let token;
    let email;
    async function post(path, body, bearer, method='POST') {
        const feedback = typeof LoadingOverlay !== 'undefined' ? LoadingOverlay : null;
        const saving = path.split('/').at(-1);
        const saveLabels={tuled_corregir_jornada:'Guardando corrección…',tuled_registrar_permiso:'Guardando permiso…',tuled_cancelar_permiso:'Cancelando permiso…'};
        feedback?.start(saveLabels[saving]||(path.includes('/auth/')?'Conectando con Portales…':'Consultando Portales…'));
        try {
        const response = await fetch(base + path, {
            method, cache: 'no-store', signal: AbortSignal.timeout(45000),
            headers: { apikey: key, 'Content-Type': 'application/json',
                ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) },
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(response.status === 401 || response.status === 403
                ? 'Revisa tus datos o vuelve a iniciar sesión.'
                : error.code === 'P0001' && error.message
                    ? error.message : 'No se pudo completar la consulta en Portales.');
        }
        return response.status === 204 ? null : await response.json();
        } catch (error) {
            if (error.name === 'TimeoutError' || error.name === 'AbortError' || error instanceof TypeError) {
                throw new Error(saving==='tuled_corregir_jornada'
                    ? 'Portales no confirmó el guardado. Consulta la bitácora del día antes de volver a aplicar la corrección.'
                    : saveLabels[saving]?'Portales no confirmó el cambio. Puedes volver a intentar.'
                        :'Portales no respondió. Vuelve a consultar.');
            }
            throw error;
        } finally {
            feedback?.end();
        }
    }
    return {
        get connected() { return Boolean(token); },
        async signIn(address, password) {
            const session = await post('/auth/v1/token?grant_type=password', { email:address, password });
            try {
                const directory = await post('/rest/v1/rpc/tuled_directorio', {}, session.access_token);
                token = session.access_token;
                email = address;
                return directory;
            } catch (error) {
                void post('/auth/v1/logout?scope=local', {}, session.access_token).catch(() => {});
                throw error;
            }
        },
        directory() { return post('/rest/v1/rpc/tuled_directorio', {}, token); },
        asistencias(desde, hasta, persona) {
            return post('/rest/v1/rpc/tuled_asistencias_admin', { desde, hasta, persona: persona || null }, token);
        },
        jornada(persona, jornada) {
            return post('/rest/v1/rpc/tuled_jornada_admin', { persona, jornada }, token);
        },
        registrarPermiso(data, peticion) {
            return post('/rest/v1/rpc/tuled_registrar_permiso', {
                persona:data.empleado,clase:data.tipo,inicio:data.desde,fin:data.hasta,razon:data.motivo.trim(),peticion
            }, token);
        },
        cancelarPermiso(permiso) {
            return post('/rest/v1/rpc/tuled_cancelar_permiso', {permiso}, token);
        },
        async changePassword(current, password) {
            if(!token||!email)throw new Error('Vuelve a iniciar sesión.');
            const fresh = await post('/auth/v1/token?grant_type=password',{email,password:current});
            try {
                await post('/auth/v1/user',{password,current_password:current},fresh.access_token,'PUT');
            } finally {
                await post('/auth/v1/logout?scope=local',{},fresh.access_token).catch(()=>{});
            }
        },
        corregir(data) {
            return post('/rest/v1/rpc/tuled_corregir_jornada', {
                persona: data.empleado, jornada: data.fecha,
                operacion: data.operacion, motivo: data.motivo.trim(),
                movimiento: data.movimiento || null,
                tipo: data.ausencia || data.tipo || null,
                hora_local: data.hora || null,
                observaciones: data.observaciones || null,
            }, token);
        },
        async signOut() {
            const current = token;
            token = null;
            email = null;
            if (current) await post('/auth/v1/logout?scope=local', {}, current);
        },
    };
})();
