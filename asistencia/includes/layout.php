<?php
declare(strict_types=1);
function layoutStart(string $title,string $portal): void {
    $user=null;$csrf='';$ready=false;$s=['empresa'=>'Tuled','zona'=>'America/Monterrey','periodo'=>'semana','compartida'=>'1','inactividad'=>'60','confirmacion'=>'4','modo'=>'demo'];
    try {
        guardEnvironment();$s=settings()+$s;$ready=true;
        if($portal!=='home'){beginSession($portal);$user=currentUser($portal,false);$csrf=$_SESSION['csrf'];}
    }catch(Problem $error){
        http_response_code(403);exit(h($error->getMessage()));
    }catch(Throwable $error){http_response_code(503);}
    header('Cache-Control: no-store');
    header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
    $cfg=['base'=>base(),'portal'=>$portal,'user'=>$user,'csrf'=>$csrf,'ready'=>$ready,'settings'=>$s];
    ?><!doctype html>
<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?=h($title)?> | Tuled Asistencia</title>
<link rel="icon" type="image/png" href="<?=h(base())?>/assets/icons/hora-entrada.png">
<link rel="stylesheet" href="<?=h(base())?>/assets/css/style.css">
</head><body class="<?=h($portal)?>" data-config="<?=h(jsonVal($cfg))?>">
<div id="loading" class="loading" popover="manual" aria-hidden="true"><div class="loading-content" role="status" aria-live="polite"><img src="<?=h(base())?>/assets/logos/logoloading.gif" alt="Tuled"><span id="loading-label">Cargando información…</span></div></div>
<div id="toasts" class="toasts" aria-live="polite"></div>
<dialog id="dialog"><div id="dialog-body"></div></dialog>
<?php
}
function brand(bool $compact=false): string {
    return '<span class="brand'.($compact?' compact':'').'"><span class="brand-logo"><img src="'.h(base()).'/assets/logos/logotuled.png" alt="Tuled"></span>'.($compact?'':'<span><strong>Tuled Asistencia</strong><small>Control de jornada</small></span>').'</span>';
}
function icon(string $name,string $class='icon'): string {
    return '<img class="'.h($class).'" src="'.h(base()).'/assets/icons/'.h($name).'.png" alt="" aria-hidden="true">';
}
function layoutEnd(string $portal): void {
    $base=h(base());
    if($portal==='admin')echo '<script defer src="'.$base.'/assets/vendor/chart.umd.js"></script>';
    echo '<script defer src="'.$base.'/assets/js/common.js"></script>';
    if($portal!=='home')echo '<script defer src="'.$base.'/assets/js/'.$portal.'.js"></script>';
    echo '</body></html>';
}
