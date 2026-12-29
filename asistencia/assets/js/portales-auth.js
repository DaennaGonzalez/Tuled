'use strict';

const portalesAuth = (() => {
    const base = 'https://qvwcextojzsfnjulouph.supabase.co';
    const key = 'sb_publishable_ue9lN9b2KSmdJ9MWPRzCKA_KtaGEHyR';
    let token;
    async function post(path, body, bearer) {
        const feedback = typeof LoadingOverlay !== 'undefined' ? LoadingOverlay : null;
        const saving = path.endsWith('/tuled_corregir_jornada');
        feedback?.start(saving?'Guardando corrección…':path.includes('/auth/')?'Conectando con Portales…':'Consultando Portales…');
        try {
        const response = await fetch(base + path, {
            method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(45000),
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
                throw new Error(saving
                    ? 'Portales no confirmó el guardado. Consulta la bitácora del día antes de volver a aplicar la corrección.'
                    : 'Portales no respondió. Vuelve a consultar.');
            }
            throw error;
        } finally {
            feedback?.end();
        }
    }
    return {
        get connected() { return Boolean(token); },
        async signIn(email, password) {
            const session = await post('/auth/v1/token?grant_type=password', { email, password });
            try {
                const directory = await post('/rest/v1/rpc/tuled_directorio', {}, session.access_token);
                token = session.access_token;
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
            if (current) await post('/auth/v1/logout?scope=local', {}, current);
        },
    };
})();
