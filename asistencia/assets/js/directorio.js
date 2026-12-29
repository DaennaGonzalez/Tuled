'use strict';

(() => {
    const endpoint = 'https://qvwcextojzsfnjulouph.supabase.co';
    const publicKey = 'sb_publishable_ue9lN9b2KSmdJ9MWPRzCKA_KtaGEHyR';
    const byId = id => document.getElementById(id);
    const login = byId('directorio-login');
    const search = byId('directorio-buscar');
    let session = null;
    let employees = [];

    async function request(path, body, token) {
        return fetch(endpoint + path, {
            method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15000),
            headers: {
                apikey: publicKey, 'Content-Type': 'application/json',
                ...(token ? { Authorization: 'Bearer ' + token } : {}),
            },
            body: JSON.stringify(body),
        });
    }

    async function loadDirectory(token) {
        const response = await request('/rest/v1/rpc/tuled_directorio', {}, token);
        if (!response.ok) {
            if (response.status === 401 || response.status === 403) throw new Error('La sesión no tiene acceso al directorio. Vuelve a iniciar sesión.');
            throw new Error('Portales no pudo cargar el directorio. Intenta de nuevo.');
        }
        return response.json();
    }

    const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    function showRows() {
        const filter = normalize(search.value.trim());
        const visible = employees.filter(person => normalize(person.nombre + ' ' + (person.numero ?? '')).includes(filter));
        byId('directorio-total').textContent = filter ? visible.length + ' de ' + employees.length + ' empleados' : employees.length + ' empleados';
        const fragment = document.createDocumentFragment();
        for (const person of visible) {
            const tr = document.createElement('tr');
            for (const value of [person.nombre, person.numero ?? 'Por asignar', person.departamento ?? 'Por asignar', person.turno ?? 'Por asignar', person.activo ? 'Activo' : 'Pendiente de activación']) {
                tr.insertCell().textContent = value;
            }
            fragment.append(tr);
        }
        if (!visible.length) {
            const row = document.createElement('tr');
            const cell = row.insertCell();
            cell.colSpan = 5;
            cell.textContent = 'No se encontraron empleados.';
            fragment.append(row);
        }
        byId('directorio-empleados').replaceChildren(fragment);
    }

    login.addEventListener('submit', async event => {
        event.preventDefault();
        const button = login.querySelector('[type="submit"]');
        const error = byId('directorio-error');
        button.disabled = true;
        error.hidden = true;
        const data = new FormData(login);
        let accessToken;
        try {
            const response = await request('/auth/v1/token?grant_type=password', {
                email: String(data.get('email')).trim(), password: data.get('password'),
            });
            if (!response.ok) throw new Error('No se pudo iniciar sesión. Revisa el correo, la contraseña o la confirmación de la cuenta.');
            const auth = await response.json();
            accessToken = auth.access_token;
            const result = await loadDirectory(accessToken);
            session = accessToken;
            employees = result;
            showRows();
            byId('admin-login').hidden = true;
            byId('directorio-panel').hidden = false;
            search.focus();
        } catch (problem) {
            if (accessToken) void request('/auth/v1/logout?scope=local', {}, accessToken).catch(() => {});
            error.textContent = problem.message;
            error.hidden = false;
        } finally {
            login.elements.password.value = '';
            button.disabled = false;
        }
    });

    search.addEventListener('input', showRows);
    byId('directorio-actualizar').addEventListener('click', async event => {
        const token = session;
        if (!token) return;
        const button = event.currentTarget;
        const error = byId('directorio-carga-error');
        button.disabled = true;
        error.hidden = true;
        try {
            const result = await loadDirectory(token);
            if (session === token) { employees = result; showRows(); }
        } catch (problem) {
            if (session === token) { error.textContent = problem.message; error.hidden = false; }
        } finally {
            button.disabled = false;
        }
    });
    byId('directorio-salir').addEventListener('click', () => {
        const token = session;
        session = null;
        employees = [];
        search.value = '';
        byId('directorio-empleados').replaceChildren();
        byId('directorio-total').textContent = '';
        byId('directorio-carga-error').hidden = true;
        byId('directorio-panel').hidden = true;
        byId('admin-login').hidden = false;
        login.elements.email.focus();
        if (token) void request('/auth/v1/logout?scope=local', {}, token).catch(() => {});
    });
})();
