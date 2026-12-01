<?php
require __DIR__.'/app/bootstrap.php';require ROOT.'/includes/layout.php';
layoutStart('Inicio','home');
?>
<header class="landing-header"><div><?=brand()?></div><span class="connection"><i></i><span data-connection>Comprobando conexión</span></span></header>
<main class="landing">
    <div class="landing-copy"><span class="kicker">CONTROL DE ASISTENCIA</span><h1>Tu jornada empieza aquí<span>.</span></h1><p>Registra tus movimientos o administra la asistencia del equipo de Tuled.</p></div>
    <div class="portal-grid">
        <a class="portal-card primary-portal" href="checkin/"><span class="portal-art"><?=icon('hora-entrada')?></span><div><h2>Portal de empleados</h2><p>Registra tu entrada, descanso y salida.</p><span class="portal-link">Abrir portal</span></div></a>
        <a class="portal-card" href="admin/"><span class="portal-art"><?=icon('dashboard')?></span><div><h2>Panel administrativo</h2><p>Gestiona al equipo, los horarios y los reportes de asistencia.</p><span class="portal-link">Abrir panel</span></div></a>
    </div>
    <footer>Tuled Asistencia <span>·</span> Registro de asistencia y jornada laboral</footer>
</main>
<?php layoutEnd('home'); ?>
