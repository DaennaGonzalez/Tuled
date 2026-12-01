<?php
declare(strict_types=1);
define('ROOT', dirname(__DIR__));
require __DIR__.'/store.php';
require __DIR__.'/attendance.php';
require __DIR__.'/seed.php';
ini_set('display_errors','0');

class Problem extends RuntimeException {}
function fail(string $message, int $status = 422): never { throw new Problem($message, $status); }
function h(mixed $v): string { return htmlspecialchars((string)$v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function jsonVal(mixed $v): string { return json_encode($v, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE); }
function base(): string {
    $path = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
    if (in_array(basename($path), ['api','admin','checkin'], true)) $path = dirname($path);
    return rtrim(str_replace('\\', '/', $path), '/');
}
function guardEnvironment(): void {
    if(productionMode()){
        if(PHP_SAPI!=='cli'&&!in_array(strtolower($_SERVER['HTTPS']??''),['on','1'],true))fail('Este portal requiere HTTPS.',403);
        return;
    }
    if (PHP_SAPI !== 'cli' && !in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1','::1'], true)) {
        fail('Esta instalación de demostración está disponible en el equipo local.', 403);
    }
}
function settings(): array { return repository()->access(fn($s) => $s['settings']); }
function str(array $data, string $key, int $max=160, bool $required=true): string {
    $value = $data[$key] ?? '';
    if (!is_scalar($value)) fail('Revisa el campo '.$key.'.');
    $value = trim((string)$value);
    if (($required && $value === '') || mb_strlen($value) > $max) fail('Revisa el campo '.$key.'.');
    return $value;
}
function num(array $data,string $key,int $min=1,int $max=2147483647): int {
    $v=filter_var($data[$key]??null,FILTER_VALIDATE_INT);
    if($v===false||$v<$min||$v>$max)fail('Revisa el campo '.$key.'.');
    return $v;
}
function day(mixed $v): string {
    if (!is_string($v) || !preg_match('/^(20\d{2})-(\d{2})-(\d{2})$/D',$v,$m) || !checkdate((int)$m[2],(int)$m[3],(int)$m[1])) fail('Fecha inválida.');
    return $v;
}
function timeInput(mixed $v): string {
    if (!is_string($v) || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D',$v)) fail('Hora inválida.');
    return $v.':00';
}
function audit(array &$s,int $user,string $action,array $detail=[]): void {
    $s['audit'][]=['usuario'=>$user,'accion'=>$action,'datos'=>$detail,'fecha'=>stamp(time())];
}
function beginSession(string $portal): void {
    session_name($portal==='admin'?'TULED_ADMIN':'TULED_CHECKIN');
    ini_set('session.use_strict_mode','1');
    session_set_cookie_params(['lifetime'=>0,'path'=>base().'/','secure'=>productionMode()||($_SERVER['HTTPS']??'off')!=='off','httponly'=>true,'samesite'=>'Strict']);
    session_start();
    $_SESSION['csrf']??=bin2hex(random_bytes(32));
}
function clearLogin(): void { $_SESSION=[];session_regenerate_id(true);$_SESSION['csrf']=bin2hex(random_bytes(32)); }
function describeUser(array $s,array $u): array {
    return ['id'=>$u['id'],'nombre'=>$u['nombre'],'usuario'=>$u['usuario'],'numero'=>$u['numero'],'departamento'=>$s['departments'][$u['departamento']]['nombre']??'Sin departamento','rol'=>$u['rol']];
}
function currentUser(string $portal,bool $required=true): ?array {
    if (!isset($_SESSION['user'])) {
        if($required)fail('Inicia sesión para continuar.',401);
        return null;
    }
    $profile=repository()->access(function($s)use($portal){
        $u=$s['users'][$_SESSION['user']]??null;
        $shared=$portal==='checkin'&&$s['settings']['compartida']==='1';
        $limit=$shared?(int)$s['settings']['inactividad']:1800;
        if(!$u||!$u['activo']||$u['rol']!==$portal||$u['version']!==$_SESSION['version']||time()-$_SESSION['ultimo']>$limit)return null;
        return describeUser($s,$u);
    });
    if(!$profile){
        clearLogin();
        if($required)fail('La sesión expiró. Vuelve a ingresar.',401);
        return null;
    }
    $_SESSION['ultimo']=time();
    return $profile;
}
function signIn(string $portal,array $d): array {
    $login=mb_strtolower(str($d,'usuario',80));$password=str($d,'clave',255);
    $ip=$_SERVER['REMOTE_ADDR']??'';
    $key=hash('sha256',$portal.'|'.$ip.'|'.$login);$ipKey=hash('sha256',$portal.'|'.$ip);
    $result=repository()->access(function(&$s)use($portal,$login,$password,$key,$ipKey){
        $s['attempts']=array_filter($s['attempts'],fn($a)=>$a['vence']>time());
        foreach([$key=>7,$ipKey=>40] as $k=>$limit){
            $s['attempts'][$k]??=['n'=>0,'vence'=>time()+900];
            if($s['attempts'][$k]['n']>=$limit)return ['status'=>429];
        }
        $match=null;
        foreach($s['users'] as $u){
            if($u['rol']!==$portal||!$u['activo'])continue;
            if(mb_strtolower($u['usuario'])===$login||mb_strtolower($u['numero'])===$login){$match=$u;break;}
        }
        $verified=password_verify($password,$match['clave']??'$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro6x8YKqWbrvwed4vNIAe.2q');
        if(!$match||!$verified){
            $s['attempts'][$key]['n']++;$s['attempts'][$ipKey]['n']++;
            return ['status'=>401];
        }
        unset($s['attempts'][$key]);
        audit($s,$match['id'],'iniciar_sesion',['portal'=>$portal]);
        return ['status'=>200,'user'=>describeUser($s,$match),'version'=>$match['version']];
    },true);
    if($result['status']===429)fail('Demasiados intentos. Vuelve a probar en 15 minutos.',429);
    if($result['status']!==200)fail('Usuario o contraseña incorrectos.',401);
    clearLogin();$_SESSION['user']=$result['user']['id'];$_SESSION['version']=$result['version'];$_SESSION['ultimo']=time();
    return $result['user'];
}
