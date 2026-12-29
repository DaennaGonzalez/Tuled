'use strict';

const portalesAuth = (() => {
    const base = 'https://qvwcextojzsfnjulouph.supabase.co';
    const key = 'sb_publishable_ue9lN9b2KSmdJ9MWPRzCKA_KtaGEHyR';
    let token;
    async function post(path, body, bearer) {
        const response = await fetch(base + path, {
            method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15000),
            headers: { apikey: key, 'Content-Type': 'application/json',
                ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) },
            body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error(response.status === 401 || response.status === 403
            ? 'Revisa tus datos o vuelve a iniciar sesión.' : 'No se pudo completar la consulta en Portales.');
        return response.status === 204 ? null : response.json();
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
        async signOut() {
            const current = token;
            token = null;
            if (current) await post('/auth/v1/logout?scope=local', {}, current);
        },
    };
})();
