<?php
require __DIR__.'/../app/bootstrap.php';require ROOT.'/includes/layout.php';
layoutStart('Portal de empleados','checkin');
?>
<header class="landing-header"><a href="../"><?=brand()?></a><span class="connection"><i></i><span data-connection>Comprobando conexión</span></span></header>
<main class="terminal" id="terminal" aria-busy="false">
    <section class="terminal-clock" aria-label="Fecha y hora">
        <span class="kicker">PORTAL DE EMPLEADOS</span>
        <div data-clock>--:--:--</div>
        <time data-date>Obteniendo fecha</time>
    </section>
    <section class="terminal-card welcome" id="terminal-view"></section>
    <footer id="terminal-footer">Tuled Asistencia <span>·</span> Terminal de registro</footer>
</main>
<template id="terminal-login"><div class="section-icon"><?=icon('iniciar-sesion')?></div><h2>Inicia sesión</h2><form id="login-form"><label>Usuario o número de empleado<input name="usuario" autocomplete="username" required maxlength="80"></label><label>Contraseña<span class="password-field"><input name="clave" type="password" autocomplete="current-password" required maxlength="255"><button type="button" data-toggle-password>Mostrar</button></span></label><p class="form-error" role="alert" hidden></p><button class="btn primary wide" type="submit">Ingresar</button><button class="btn ghost wide" type="button" data-terminal="inicio">Volver</button></form></template>
<?php layoutEnd('checkin'); ?>
