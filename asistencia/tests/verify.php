<?php
declare(strict_types=1);
require __DIR__.'/../app/bootstrap.php';
require ROOT.'/app/admin.php';
require ROOT.'/app/reports.php';

function check(bool $condition,string $description): void {
    if(!$condition)throw new RuntimeException($description);
    echo "OK  ".$description.PHP_EOL;
}
$s=initialData();$normal=$s['users'][2];$day=dayNow($s);
check(count($s['users'])===3 && password_verify('123',$normal['clave']),'Tres cuentas y contraseñas con hash');
check(!isset($s['records'][recordKey(2,$day)])&&!isset($s['records'][recordKey(3,$day)]),'Demostración sin marcas de hoy');
check(count($s['records'])>50&&count($s['corrections'])===2,'Historial y correcciones de ejemplo');

$s['shifts'][3]=['id'=>3,'nombre'=>'Nocturno','entrada'=>'22:00:00','salida'=>'06:00:00','dias'=>127,'descanso'=>60,'computable'=>0,'tolerancia'=>5,'multiples'=>0,'activo'=>true];
$normal['asignaciones']=['2026-11-01'=>3];
$s['users'][2]=$normal;$s['records']=[];
$date='2026-11-14';$r=newRecord($s,$normal,$date);
$time=fn($v)=>atLocal($s,$v)->getTimestamp();
addMove($s,$r,'entrada',$time($date.' 22:03:00'));
addMove($s,$r,'descanso_inicio',$time('2026-11-15 01:00:00'));
$s['records'][$r['id']]=$r;
$current=employeeStatus($s,2,$time('2026-11-15 02:00:00'));
check($current['date']===$date&&$current['allowed']===['descanso_fin'],'Jornada nocturna permanece abierta después de medianoche');
addMove($s,$r,'descanso_fin',$time('2026-11-15 02:00:00'));
$s['records'][$r['id']]=$r;
check(employeeStatus($s,2,$time('2026-11-15 02:00:00'))['allowed']===['salida'],'Turno con un solo descanso');
addMove($s,$r,'salida',$time('2026-11-15 06:03:00'));
$x=evaluate($s,$r,$time('2026-11-15 06:04:00'));
check($x['net']===7*3600&&$x['pause']===3600&&$x['late']===0,'Descanso no computable y tolerancia aplicados');
$r['turno']['computable']=1;
check(evaluate($s,$r)['net']===8*3600,'Descanso computable conservado en horas netas');
$s['records'][$r['id']]=$r;
$original=effectiveMoves($r)[0];
$c=correct($s,['empleado'=>2,'fecha'=>$date,'operacion'=>'ajustar','movimiento'=>$original['id'],'hora'=>$date.'T22:00','motivo'=>'Prueba controlada'],1);
check($c['status']['net']===8*3600+180&&$s['corrections'][$c['id']]['anterior'][0]['hora']===$original['hora']&&$s['records'][$r['id']]['movimientos'][0]['invalidado'],'Ajuste recalcula horas y conserva el movimiento original');
$empty=newRecord($s,$normal,'2026-11-16');
check(evaluate($s,$empty,$time('2026-11-17 05:59:00'))['state']==='sin_entrada','Sin falta antes de que venza el turno nocturno');
check(evaluate($s,$empty,$time('2026-11-17 06:06:00'))['state']==='falta','Falta después del turno y su tolerancia');
check(count(ownHistory($s,3))===0,'El historial filtra por empleado');
