# Tuled Asistencia

Sistema local de control de jornada para empleados y administradores. Funciona con XAMPP, Apache, PHP 8.2, JavaScript, Chart.js, Lucide y los recursos originales de Tuled.

## Abrir el sistema

Inicia Apache desde el panel de XAMPP y abre [la pantalla de inicio](http://localhost/asistencia/), [el panel administrativo](http://localhost/asistencia/admin/) o [el portal de empleados](http://localhost/asistencia/checkin/). La instalación genera el archivo de datos la primera vez que se abre. La hora operativa inicial es America/Monterrey.

| Portal | Usuario | Contraseña de demostración |
| --- | --- | --- |
| Administración | admin | 123 |
| Empleados | empleado1 o EMP-001 | 123 |
| Empleados | empleado2 o EMP-002 | 123 |

Los nombres, horarios y movimientos precargados son ficticios. Los empleados comienzan sin movimientos del día de instalación. Las rutas requieren acceso desde este equipo durante la demostración.

## Operación

- En el portal de empleados, inicia sesión y registra entrada, inicio o fin de descanso y salida según el estado de la jornada. La terminal compartida vuelve al acceso después de confirmar cada marca. Vuelve a identificarte para registrar el movimiento siguiente. Mis registros consulta solo tus propios movimientos.
- En Administración, Inicio muestra indicadores, gráficos filtrables y las jornadas recientes. Asistencias muestra los movimientos y permite abrir el detalle, consultar varios descansos y navegar a Correcciones.
- En Empleados, elige Nuevo empleado, completa el número, usuario, departamento y turno y define una contraseña. Puedes cambiar su turno o contraseña, desactivar la cuenta y consultar su expediente.
- En Correcciones, selecciona empleado y fecha, elige la operación y registra un motivo. Para ajustar una marca selecciona el movimiento original y escribe la nueva fecha y hora local. El cálculo de la jornada usa las marcas vigentes y la bitácora conserva ambas versiones.
- En Incidencias se revisan los casos y se vinculan correcciones. Permisos y vacaciones guarda las ausencias autorizadas. Turnos y horarios define días laborables, tolerancia y el tratamiento de los descansos.
- En Reportes, aplica el periodo y los filtros antes de descargar el Excel (.xlsx) con encabezados verdes, autofiltro y columnas con tipos de fecha y hora, guardar un CSV UTF-8 o imprimir. El excedente registrado se muestra por separado y requiere un proceso de autorización externo si corresponde pagarlo.

## Archivos y almacenamiento

| Ruta | Contenido |
| --- | --- |
| `admin/`, `checkin/`, `api/` | Panel, terminal y API |
| `app/attendance.php`, `admin.php`, `reports.php` | Reglas de jornadas, operaciones administrativas e indicadores |
| `app/store.php` | Contrato `Repository` e implementación local con bloqueo y escritura atómica |
| `storage/asistencia.json` | Datos persistentes de la demo, protegidos por Apache |
| `storage/originales/` | Copia de los 26 recursos originales |
| `assets/icons/iconos-manifest.json` | Correspondencia de los nombres originales y organizados |
| `assets/logos/`, `assets/fonts/`, `assets/vendor/` | Identidad de Tuled, Sora, Inter, Chart.js y Lucide locales |

Excel abre directamente los reportes .xlsx. Los cambios del sistema se guardan en el archivo local. La app funciona con Apache y PHP sin iniciar MariaDB ni instalar Node.

### Respaldo

Desde PowerShell, ejecuta los comandos que necesites. El restablecimiento solicita confirmación y regenera los ejemplos. Las cuentas, las marcas de la terminal y las correcciones administrativas se conservan.

```powershell
& C:\xampp\php\php.exe C:\xampp\htdocs\asistencia\app\manage.php respaldo
& C:\xampp\php\php.exe C:\xampp\htdocs\asistencia\app\manage.php restablecer-demo
& C:\xampp\php\php.exe C:\xampp\htdocs\asistencia\tests\verify.php
```

Copia el respaldo fuera de htdocs a un lugar privado. Para recuperar un respaldo, detén Apache, conserva otra copia del estado actual y restaura el JSON como `storage/asistencia.json`.

### Publicar en un servidor PHP

GitHub Pages puede publicar el sitio estático principal. Para servir el portal bajo /asistencia/ se necesita Apache con PHP 8.2+, mbstring y zlib, o un servidor equivalente que limite el acceso a app/, includes/, storage/ y tests/. La rama asistencia-php contiene la carpeta fuente para el servidor.

1. Instala la carpeta asistencia/ como subdirectorio PHP del sitio o enruta ese prefijo a un origen PHP por HTTPS. Si se usa un proxy, conserva /asistencia/ en la URL, apunta a un origen HTTPS y limita la ruta del proxy a ese prefijo.
2. Configura TULED_MODE=production y TULED_DATA_FILE con una ruta absoluta a un archivo nuevo dentro de un directorio privado, persistente y escribible por la cuenta de PHP. Usa las mismas variables en PHP web y CLI.
3. Como la cuenta que ejecuta PHP, inyecta una contraseña única de 14 a 72 bytes en TULED_ADMIN_PASSWORD e inicia la instalación con php asistencia/app/manage.php instalar-produccion. Quita TULED_ADMIN_PASSWORD del entorno al terminar. La instalación crea solo la cuenta admin.
4. Ingresa por HTTPS. Crea los turnos y las cuentas de empleados. Comprueba la ruta, las sesiones y que los directorios internos estén bloqueados.

El repositorio omite el JSON activo, respaldos, configuración local y archivos de bloqueo. El modo local usa la base ficticia. En Windows, la copia local del portal puede apuntar al almacén existente mediante storage/local.php, que queda protegido y excluido de Git.

### Migrar a Supabase

Parte del contrato `Repository`. Modela usuarios, departamentos, asignaciones, jornadas, movimientos, permisos y auditoría como tablas, con una clave única por empleado y fecha de jornada y otra para el identificador de solicitud de cada marca. Migra en UTC. Resuelve la validación y escritura de una marca con bloqueo transaccional en PostgreSQL. Mantén las credenciales del servidor fuera del directorio servido, limita los permisos y verifica las políticas de acceso. Repite las pruebas de concurrencia y roles contra el nuevo almacenamiento.

Para publicar, cambia las tres contraseñas iniciales y configura HTTPS, sesiones separadas por portal y el acceso remoto solo después de revisar el despliegue. Los subdominios públicos y DNS no forman parte de esta instalación local.

### Recursos faltantes

El manifiesto identifica los nueve PNG cuyo equivalente se muestra con Lucide. Los logotipos oficiales se conservan con su formato y proporción.

## Verificación

- Apache respondió en Inicio, Administración, Empleados y los archivos de identidad. Las rutas internas y el archivo de datos devolvieron acceso denegado.
- Chrome verificó los tres accesos, navegación de los módulos, menús en teléfono, vista de tablet y escritorio, cuatro movimientos, cierre compartido, duplicados y persistencia. También verificó el rechazo de peticiones administrativas desde la cuenta de empleado y el tratamiento de una conexión interrumpida.
- Se verificaron la actualización de gráficas al filtrar, la consulta de descansos, el ajuste de hora, la bitácora, la exportación filtrada y la capa de carga con el GIF oficial.
- Las pruebas PHP comprobaron jornadas nocturnas, descanso computable y no computable, tolerancia y cálculo de faltas. Los movimientos de prueba se ejecutaron con un almacenamiento aislado. El envío o acceso desde una tablet física por red y la integración con Supabase quedan pendientes de una futura instalación.

