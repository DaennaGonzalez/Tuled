<?php
require __DIR__.'/../app/bootstrap.php';require ROOT.'/includes/layout.php';
layoutStart('Panel administrativo','admin');
?>
<div id="admin-login" class="admin-auth" hidden>
    <div class="auth-art"><a href="../"><?=brand()?></a><div><span class="kicker">PANEL ADMINISTRATIVO</span><h1>Tu equipo,<br>al día<span>.</span></h1><p>Asistencias, horarios y jornadas en un solo lugar.</p></div><?=icon('dashboard','auth-illustration')?></div>
    <main class="auth-form"><div class="section-icon"><?=icon('iniciar-sesion')?></div><h2>Acceso administrativo</h2><p>Ingresa con tu cuenta de administrador.</p><form id="login-form"><label>Usuario<input name="usuario" required autocomplete="username" maxlength="80"></label><label>Contraseña<span class="password-field"><input type="password" name="clave" required autocomplete="current-password" maxlength="255"><button type="button" data-toggle-password>Mostrar</button></span></label><p class="form-error" role="alert" hidden></p><button type="submit" class="btn primary wide">Ingresar al panel</button></form><a class="subtle-link" href="../">Volver a portales</a></main>
</div>
<div class="admin-shell" id="admin-shell" hidden>
    <aside id="sidebar" class="sidebar"><a href="../" class="sidebar-brand"><?=brand()?></a><nav id="nav" aria-label="Módulos"></nav><button class="side-exit" id="logout" type="button">Cerrar sesión</button></aside>
    <div class="admin-body">
        <header class="topbar"><div class="header-section"><button type="button" class="btn menu-toggle" id="menu-toggle" aria-controls="sidebar" aria-expanded="false">Menú</button><span class="workspace-label">ESPACIO ADMINISTRATIVO</span></div><div class="top-actions"><span class="connection"><i></i><span data-connection>Comprobando conexión</span></span><button class="profile profile-button" id="profile-button" type="button" aria-label="Cambiar mi contraseña" title="Cambiar mi contraseña"><span class="avatar" id="avatar">AT</span><div><strong id="profile-name"></strong><small>Administrador</small></div></button></div></header>
        <main class="admin-main"><header class="page-head"><div><div class="date-line" data-date></div><h1 id="module-title"></h1><p id="module-description"></p></div><span class="demo-badge" id="demo-badge" hidden>Datos de demostración</span></header><div id="filters"></div><div id="module"></div></main>
    </div>
</div>
<noscript>Activa JavaScript para usar Tuled Asistencia.</noscript>
<?php layoutEnd('admin'); ?>
