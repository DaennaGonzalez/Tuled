<?php
declare(strict_types=1);

function catalog(array $s): array {
    $employees=[];$shifts=$s['shifts'];$date=dayNow($s);
    foreach($shifts as &$shift)$shift['empleados']=0;
    unset($shift);
    foreach($s['users'] as $u){
        if($u['rol']!=='checkin')continue;
        $shift=shiftFor($s,$u,$date);
        if($shift&&$u['activo'])$shifts[$shift['id']]['empleados']++;
        unset($u['clave'],$u['version'],$u['asignaciones']);
        $u['turno']=$shift['id']??null;$u['area']=$s['departments'][$u['departamento']]['nombre']??'—';
        $u['foto']=$u['foto']!=='';
        $employees[]=$u;
    }
    usort($employees,fn($a,$b)=>strnatcasecmp($a['nombre'],$b['nombre']));
    return ['empleados'=>$employees,'turnos'=>array_values($shifts),'departamentos'=>array_values($s['departments'])];
}
function employee(array $s,int $id): array {
    $u=$s['users'][$id]??null;if(!$u||$u['rol']!=='checkin')fail('Empleado no encontrado.',404);return $u;
}
function employeeSave(array &$s,array $d,int $actor): array {
    $id=empty($d['id'])?0:num($d,'id');$old=$id?employee($s,$id):null;
    $nombre=str($d,'nombre');$usuario=str($d,'usuario',80);$numero=str($d,'numero',40);$puesto=str($d,'puesto',100);
    $departamento=num($d,'departamento');$turno=num($d,'turno');$ingreso=day($d['ingreso']??null);$activo=(bool)num($d,'activo',0,1);
    $password=str($d,'clave',72,!$old);
    if(!preg_match('/^[a-zA-Z0-9._-]+$/D',$usuario)||!preg_match('/^[a-zA-Z0-9._-]+$/D',$numero))fail('Usa letras, números, punto, guion o guion bajo en ambos identificadores.');
    if($password!==''&&(strlen($password)<10||strlen($password)>72))fail('La contraseña debe tener entre 10 y 72 bytes.');
    if((!($s['departments'][$departamento]['activo']??false)&&$departamento!==($old['departamento']??null))||(!($s['shifts'][$turno]['activo']??false)&&$turno!==(shiftFor($s,$old??['asignaciones'=>[]],dayNow($s))['id']??null)))fail('Selecciona un departamento y un turno activos.');
    foreach($s['users'] as $u){
        if($u['id']===$id)continue;
        if(array_intersect([strtolower($usuario),strtolower($numero)],[strtolower($u['usuario']),strtolower($u['numero'])]))fail('El usuario o número de empleado ya está en uso.',409);
    }
    $foto=$old['foto']??'';
    if(!empty($d['quitar_foto']))$foto='';
    if(!empty($d['foto'])){
        $b64=str($d,'foto',530000);
        if(!preg_match('#^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$#D',$b64,$m))fail('Fotografía inválida.');
        $bytes=base64_decode($m[2],true);$meta=$bytes?@getimagesizefromstring($bytes):false;
        if(!$meta||$meta['mime']!=='image/'.$m[1]||strlen($bytes)>350000||$meta[0]*$meta[1]>10000000)fail('Usa una fotografía JPG, PNG o WebP de hasta 350 KB.');
        $foto=$b64;
    }
    $id=$id?:++$s['seq']['user'];$today=dayNow($s);$assign=$old['asignaciones']??[];
    $from=max($today,$ingreso);
    if(!$old||(shiftFor($s,$old,$from)['id']??null)!==$turno){$assign[$from]=$turno;ksort($assign);}
    $s['users'][$id]=compact('id','nombre','usuario','numero','puesto','departamento','ingreso','activo','foto')+[
        'rol'=>'checkin','asignaciones'=>$assign,'version'=>($old['version']??0)+1,'clave'=>$password!==''?password_hash($password,PASSWORD_DEFAULT):$old['clave']
    ];
    audit($s,$actor,'guardar_empleado',['id'=>$id]);return ['id'=>$id];
}
function departmentSave(array &$s,array $d,int $actor): array {
    $id=empty($d['id'])?0:num($d,'id');$nombre=str($d,'nombre',100);$activo=(bool)num($d,'activo',0,1);
    if($id&&!isset($s['departments'][$id]))fail('Departamento no encontrado.',404);
    foreach($s['departments'] as $item)if($item['id']!==$id&&mb_strtolower($item['nombre'])===mb_strtolower($nombre))fail('Ya existe un departamento con ese nombre.',409);
    $id=$id?:++$s['seq']['department'];$s['departments'][$id]=compact('id','nombre','activo');
    audit($s,$actor,'guardar_departamento',['id'=>$id]);return ['id'=>$id];
}
function shiftSave(array &$s,array $d,int $actor): array {
    $id=empty($d['id'])?0:num($d,'id');$nombre=str($d,'nombre',100);
    $entrada=timeInput($d['entrada']??null);$salida=timeInput($d['salida']??null);
    $duration=(strtotime($salida.' UTC')-strtotime($entrada.' UTC')+86400)%86400;
    if(!$duration)fail('Indica horas distintas para la entrada y la salida.');
    $dias=num($d,'dias',1,127);$descanso=num($d,'descanso',0,intdiv($duration,60)-1);
    $computable=num($d,'computable',0,1);$tolerancia=num($d,'tolerancia',0,240);$multiples=num($d,'multiples',0,1);$activo=(bool)num($d,'activo',0,1);
    if($id&&!isset($s['shifts'][$id]))fail('Turno no encontrado.',404);
    foreach($s['shifts'] as $item)if($item['id']!==$id&&mb_strtolower($item['nombre'])===mb_strtolower($nombre))fail('Ya existe un turno con ese nombre.',409);
    $id=$id?:++$s['seq']['shift'];
    $s['shifts'][$id]=compact('id','nombre','entrada','salida','dias','descanso','computable','tolerancia','multiples','activo');
    audit($s,$actor,'guardar_turno',['id'=>$id]);return ['id'=>$id];
}
function addPermit(array &$s,array $d,int $actor): array {
    $id=empty($d['id'])?0:num($d,'id');$empleado=num($d,'empleado');employee($s,$empleado);
    $desde=day($d['desde']??null);$hasta=day($d['hasta']??null);$tipo=str($d,'tipo',30);$motivo=str($d,'motivo',255);$estado=str($d,'estado',20);
    if($desde>$hasta||!in_array($tipo,['permiso','vacaciones','justificada'],true)||!in_array($estado,['autorizado','cancelado'],true))fail('Revisa el rango, el tipo y el estado del permiso.');
    if($id&&!isset($s['permits'][$id]))fail('Permiso no encontrado.',404);
    if($estado==='autorizado')foreach($s['permits'] as $p){
        if($p['id']!==$id&&$p['empleado']===$empleado&&$p['estado']==='autorizado'&&$p['desde']<=$hasta&&$p['hasta']>=$desde)fail('El empleado ya tiene un permiso en esas fechas.',409);
    }
    $id=$id?:++$s['seq']['permit'];$s['permits'][$id]=compact('id','empleado','desde','hasta','tipo','motivo','estado')+['demo'=>false];
    audit($s,$actor,'guardar_permiso',['id'=>$id]);return ['id'=>$id];
}
function recordDetail(array $s,string $key): array {
    if(!preg_match('/^(\d+)~(.+)$/D',$key,$parts))fail('Jornada no encontrada.',404);
    $u=employee($s,(int)$parts[1]);$date=day($parts[2]);
    $r=$s['records'][$key]??newRecord($s,$u,$date);$r['nombre']=$u['nombre'];$r['numero']=$u['numero'];
    $movements=$r['movimientos'];usort($movements,fn($a,$b)=>[$a['hora'],$a['id']]<=>[$b['hora'],$b['id']]);
    return ['record'=>$r,'movements'=>$movements,'status'=>evaluate($s,$r)];
}
function correct(array &$s,array $d,int $actor): array {
    $id=num($d,'empleado');$u=employee($s,$id);$date=day($d['fecha']??null);
    $op=str($d,'operacion',20);$motivo=str($d,'motivo',255);$observaciones=str($d,'observaciones',2000,false);
    if($date>dayNow($s)||$date<$u['ingreso']||!in_array($op,['agregar','ajustar','invalidar','justificar'],true))fail('Operación o fecha inválida.');
    $key=recordKey($id,$date);$r=$s['records'][$key]??newRecord($s,$u,$date);$original=effectiveMoves($r);
    if($op==='justificar'){
        if($original||permitFor($s,$id,$date))fail('La jornada ya tiene movimientos o un permiso.',409);
        addPermit($s,['empleado'=>$id,'desde'=>$date,'hasta'=>$date,'tipo'=>'justificada','motivo'=>$motivo,'estado'=>'autorizado'],$actor);
    }else{
        $type=null;if($op!=='agregar'){
            $movement=num($d,'movimiento');
            foreach($r['movimientos'] as &$m){
                if($m['id']===$movement&&!$m['invalidado']){$type=$m['tipo'];$m['invalidado']=true;break;}
            }
            unset($m);if(!$type)fail('Selecciona un movimiento vigente.',404);
        }
        if($op!=='invalidar'){
            $type??=str($d,'tipo',24);$when=str($d,'hora',16);
            if(!in_array($type,MOVES,true)||strlen($when)!==16||$when[10]!=='T')fail('Indica el movimiento y la hora.');
            $whenDay=day(substr($when,0,10));$clock=timeInput(substr($when,11));
            if(!in_array($whenDay,[$date,atLocal($s,$date)->modify('+1 day')->format('Y-m-d')],true))fail('Usa la fecha de jornada o el día siguiente en un turno nocturno.');
            $ts=atLocal($s,$whenDay.' '.$clock)->getTimestamp();
            if($ts>time())fail('La hora del movimiento no puede estar en el futuro.');
            addMove($s,$r,$type,$ts,'correccion');
        }
    }
    $status=evaluate($s,$r);$r['corregido']=true;$r['demo']=false;$s['records'][$key]=$r;
    $cid=++$s['seq']['correction'];
    $s['corrections'][$cid]=['id'=>$cid,'registro'=>$key,'empleado'=>$id,'jornada'=>$date,'responsable'=>$actor,'motivo'=>$motivo,'observaciones'=>$observaciones,'anterior'=>$original,'nuevo'=>effectiveMoves($r),'fecha'=>stamp(time()),'demo'=>false];
    if(!empty($d['incidencia'])){
        $issue=str($d,'incidencia',100);
        if(!str_starts_with($issue,$key.'|')||!isset(derivedIssues($s,$r,$status)[$issue])&&!isset(derivedIssues($s,['movimientos'=>$original]+$r,evaluate($s,['movimientos'=>$original]+$r))[$issue]))fail('La incidencia no pertenece a la jornada.');
        $s['reviews'][$issue]=['estado'=>'corregida','observaciones'=>$observaciones,'correccion'=>$cid];
    }
    audit($s,$actor,'corregir_jornada',['registro'=>$key,'correccion'=>$cid,'operacion'=>$op]);return ['id'=>$cid,'status'=>$status];
}
function saveReview(array &$s,array $d,int $actor): array {
    $key=str($d,'id',100);$state=str($d,'estado',20);$note=str($d,'observaciones',2000,false);
    if(!in_array($state,['pendiente','revisada'],true))fail('Estado inválido.');
    [$recordId]=explode('|',$key,2);$detail=recordDetail($s,$recordId);
    if(!isset(derivedIssues($s,$detail['record'],$detail['status'])[$key]))fail('Incidencia no disponible.',404);
    $old=$s['reviews'][$key]??[];if(isset($old['correccion']))$state='corregida';
    $s['reviews'][$key]=['estado'=>$state,'observaciones'=>$note]+$old;
    audit($s,$actor,'revisar_incidencia',['id'=>$key]);return ['ok'=>true];
}
function resetPassword(array &$s,array $d,int $id): array {
    $current=str($d,'actual',255);$new=str($d,'nueva',72);
    if(strlen($new)<12||strlen($new)>72)fail('Usa entre 12 y 72 bytes para la nueva contraseña.');
    if(!password_verify($current,$s['users'][$id]['clave']))fail('La contraseña actual no coincide.');
    $s['users'][$id]['clave']=password_hash($new,PASSWORD_DEFAULT);$s['users'][$id]['version']++;
    audit($s,$id,'cambiar_clave');return ['version'=>$s['users'][$id]['version']];
}
