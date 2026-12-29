'use strict';

function diciembreDemo(sample) {
    const names = [
        'Alicia Vega', 'Andrés Luna', 'Beatriz Ríos', 'Bruno Salas',
        'Camila Mora', 'Daniel Sierra', 'Elena Prado', 'Emilio Vela',
        'Gabriela Paz', 'Hugo Olmos', 'Inés Soto', 'Javier Cruz',
        'Laura Neri', 'Mario Torres', 'Natalia Solís', 'Tomás Peña'
    ];
    const shift = sample.catalog.turnos[0];
    const area = sample.catalog.departamentos.find(department => department.id === sample.catalog.empleados[0].departamento);
    const people = names.map((nombre, index) => {
        const code = String(index + 1).padStart(2, '0');
        return { id: 1001 + index, nombre, numero: 'PRUEBA-' + code, usuario: 'prueba' + code,
            puesto: 'Personal de muestra', rol: 'checkin', departamento: area.id, area: area.nombre,
            turno: shift.id, ingreso: '2026-12-01', activo: true, foto: false };
    });
    const rows = [], issues = [];
    for (let day = 1; day <= 23; day++) {
        const fecha = '2026-12-' + String(day).padStart(2, '0');
        const weekday = new Date(fecha + 'T12:00:00Z').getUTCDay();
        if (weekday === 0 || weekday === 6) continue;
        for (const [index, person] of people.entries()) {
            const mix = day * 7 + index * 13;
            const status = mix % 41 === 0 ? 'falta' : mix % 29 === 0 ? 'permiso' : mix % 37 === 0 ? 'vacaciones' : 'finalizada';
            const worked = status === 'finalizada';
            const late = worked && mix % 9 === 0;
            const overtime = worked && mix % 11 === 0;
            const id = person.id + '~' + fecha;
            rows.push({ id, fecha, empleado: person.id, nombre: person.nombre, numero: person.numero,
                departamento: area.nombre, turno: shift, estado: status, programado: status === 'permiso' || status === 'vacaciones' ? 0 : 28800,
                entrada: worked ? fecha + (late ? ' 13:14:00' : ' 13:00:00') : null,
                salida: worked ? fecha + (overtime ? ' 22:35:00' : ' 22:00:00') : null,
                neto: worked ? 28800 + (overtime ? 2100 : 0) - (late ? 840 : 0) : 0,
                pausa: worked ? 3600 : 0, extra: overtime ? 2100 : 0, retardo: late ? 840 : 0, anticipada: 0,
                descansos: worked ? [{inicio:fecha+' 18:00:00',fin:fecha+' 19:00:00'}] : [] });
            if (late || status === 'falta') {
                const tipo = late ? 'retardo' : 'falta';
                issues.push({ id: id+'|'+tipo, registro:id, empleado:person.id, fecha, tipo,
                    nombre:person.nombre, estado:'pendiente', observaciones:'' });
            }
        }
    }
    return { catalog: {...sample.catalog, empleados:people, turnos:sample.catalog.turnos.map(item=>({
        ...item, empleados: item.id===shift.id ? people.length : 0
    }))}, rows, issues, corrections:[] };
}
