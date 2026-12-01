<?php
declare(strict_types=1);
const MOVES=['entrada','descanso_inicio','descanso_fin','salida'];
function zone(array $s): DateTimeZone { return new DateTimeZone($s['settings']['zona']); }
function atLocal(array $s,string $v): DateTimeImmutable { return new DateTimeImmutable($v,zone($s)); }
function dayNow(array $s,?int $at=null): string {
    return (new DateTimeImmutable('@'.($at??time())))->setTimezone(zone($s))->format('Y-m-d');
}
function stamp(int $v): string { return gmdate('Y-m-d H:i:s',$v); }
function epoch(?string $v): ?int {return $v===null?null:strtotime($v.' UTC');}
function shiftFor(array $s,array $u,string $date): ?array {
    $id=null;
    foreach($u['asignaciones'] as $from=>$shiftId)if($date>=$from)$id=$shiftId;
    return $s['shifts'][$id]??null;
}
function shiftBounds(array $s,array $shift,string $date): array {
    $in=atLocal($s,$date.' '.$shift['entrada']);
    $out=atLocal($s,$date.' '.$shift['salida']);
    if($out<=$in)$out=$out->modify('+1 day');
    return [$in->getTimestamp(),$out->getTimestamp()];
}
function scheduled(array $s,array $shift,string $date): bool {
    return ((int)$shift['dias'] & (1<<((int)atLocal($s,$date)->format('N')-1)))!==0;
}
function permitFor(array $s,int $id,string $date): ?array {
    foreach($s['permits'] as $p)if($p['empleado']===$id&&$p['estado']==='autorizado'&&$p['desde']<=$date&&$p['hasta']>=$date)return $p;
    return null;
}
function recordKey(int $id,string $date): string { return $id.'~'.$date; }
function newRecord(array $s,array $u,string $date): array {
    $shift=shiftFor($s,$u,$date);
    [$start,$end]=$shift&&scheduled($s,$shift,$date)?shiftBounds($s,$shift,$date):[null,null];
    return ['id'=>recordKey($u['id'],$date),'empleado'=>$u['id'],'fecha'=>$date,'turno'=>$shift,'start'=>$start,'end'=>$end,'movimientos'=>[],'corregido'=>false,'demo'=>false];
}
function effectiveMoves(array $r): array {
    $moves=array_values(array_filter($r['movimientos'],fn($m)=>!$m['invalidado']));
    usort($moves,fn($a,$b)=>[$a['hora'],$a['id']]<=>[$b['hora'],$b['id']]);
    return $moves;
}
function evaluate(array $s,array $r,?int $now=null): array {
    $now??=time();$shift=$r['turno']??[];
    $entry=$exit=$open=null;$breaks=[];$state='sin_entrada';
    foreach(effectiveMoves($r) as $m){
        switch($state.'|'.$m['tipo']){
            case 'sin_entrada|entrada':$entry=$m['hora'];$state='trabajando';break;
            case 'trabajando|descanso_inicio':
                if($breaks&&!($shift['multiples']??1))fail('El turno permite un solo descanso.',409);
                $open=$m['hora'];$state='en_descanso';break;
            case 'en_descanso|descanso_fin':
                $breaks[]=['inicio'=>$open,'fin'=>$m['hora'],'computable'=>(bool)($shift['computable']??0)];$open=null;$state='trabajando';break;
            case 'trabajando|salida':$exit=$m['hora'];$state='finalizada';break;
            default:fail('El movimiento está duplicado o fuera de secuencia.',409);
        }
    }
    if($open!==null)$breaks[]=['inicio'=>$open,'fin'=>null,'computable'=>(bool)($shift['computable']??0)];
    $start=$r['start'];$end=$r['end'];
    $expiration=$end?$end+12*3600:($entry?epoch($entry)+24*3600:null);
    $unfinished=$entry&&!$exit&&$expiration&&$now>$expiration;
    $cutoff=epoch($exit)??($unfinished?max($end??epoch($entry),epoch($entry)):$now);
    $pause=0;$unpaid=0;
    foreach($breaks as $b){
        $seconds=max(0,(epoch($b['fin'])??$cutoff)-epoch($b['inicio']));$pause+=$seconds;
        if(!$b['computable'])$unpaid+=$seconds;
    }
    $net=$entry?max(0,$cutoff-epoch($entry)-$unpaid):0;
    $late=$entry&&$start&&epoch($entry)>$start+60*(int)($shift['tolerancia']??0)?epoch($entry)-$start:0;
    $early=$exit&&$end?max(0,$end-epoch($exit)):0;
    $target=$start&&$end?max(0,$end-$start-(($shift['computable']??0)?0:60*(int)($shift['descanso']??0))):0;
    $extra=$exit&&$target?max(0,$net-$target):0;
    $permission=$entry?null:permitFor($s,$r['empleado'],$r['fecha']);
    if($permission)$state='permiso';
    elseif(!$entry&&$end&&$now>$end+(int)($shift['tolerancia']??0)*60)$state='falta';
    elseif($unfinished)$state='incompleta';
    return compact('state','entry','exit','breaks','net','pause','late','early','target','extra','permission');
}
function employeeStatus(array $s,int $id,?int $now=null): array {
    $now??=time();$u=$s['users'][$id];$date=dayNow($s,$now);$active=null;
    foreach($s['records'] as $candidate){
        if($candidate['empleado']!==$id||!$candidate['movimientos']||$candidate['fecha']>$date)continue;
        $tail=effectiveMoves($candidate);
        if(!$tail||end($tail)['tipo']==='salida')continue;
        $first=epoch($tail[0]['hora']);
        if($now<=($candidate['end']??($first+12*3600))+12*3600 && (!$active||$candidate['fecha']>$active['fecha']))$active=$candidate;
    }
    if($active)$date=$active['fecha'];
    else{
        $prev=atLocal($s,$date)->modify('-1 day')->format('Y-m-d');$night=shiftFor($s,$u,$prev);
        if($night&&$night['salida']<$night['entrada']&&scheduled($s,$night,$prev)&&$now<shiftBounds($s,$night,$prev)[1])$date=$prev;
    }
    $r=$active??($s['records'][recordKey($id,$date)]??newRecord($s,$u,$date));$status=evaluate($s,$r,$now);$shift=$r['turno'];
    $allowed=match($status['state']){
        'sin_entrada','falta'=>['entrada'],
        'trabajando'=>(!$status['breaks']||($shift['multiples']??1))?['descanso_inicio','salida']:['salida'],
        'en_descanso'=>['descanso_fin'],
        default=>[]
    };
    if ($date<$u['ingreso']) $allowed=[];
    return ['date'=>$date,'shift'=>$shift,'allowed'=>$allowed,'status'=>$status,'moves'=>effectiveMoves($r),'zone'=>$s['settings']['zona']];
}
function addMove(array &$s,array &$r,string $type,int $ts,string $source='terminal',?string $request=null): array {
    $movement=['id'=>++$s['seq']['move'],'tipo'=>$type,'hora'=>stamp($ts),'invalidado'=>false,'origen'=>$source,'solicitud'=>$request];
    $r['movimientos'][]=$movement;
    return $movement;
}
function punch(array &$s,int $id,array $data): array {
    $type=str($data,'tipo',24);$request=str($data,'solicitud',36);
    if(!in_array($type,MOVES,true)||!preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/D',$request))fail('Solicitud de registro inválida.');
    if(isset($s['requests'][$request])){
        $old=$s['requests'][$request];
        if($old['employee']!==$id||$old['type']!==$type)fail('Identificador ya utilizado.',409);
        return ['type'=>$type,'at'=>$old['at'],'jornada'=>employeeStatus($s,$id)];
    }
    $now=time();$j=employeeStatus($s,$id,$now);
    if(!in_array($type,$j['allowed'],true))fail('El movimiento ya fue registrado o está fuera de secuencia.',409);
    $key=recordKey($id,$j['date']);
    $r=$s['records'][$key]??newRecord($s,$s['users'][$id],$j['date']);
    $m=addMove($s,$r,$type,$now,'terminal',$request);evaluate($s,$r,$now);
    $r['demo']=false;$s['records'][$key]=$r;
    $s['requests'][$request]=['employee'=>$id,'type'=>$type,'at'=>$m['hora']];
    audit($s,$id,'registro_terminal',['tipo'=>$type,'jornada'=>$key]);
    return ['type'=>$type,'at'=>$m['hora'],'jornada'=>employeeStatus($s,$id,$now)];
}
function ownHistory(array $s,int $id): array {
    $owned=array_values(array_filter($s['records'],fn($r)=>$r['empleado']===$id));
    usort($owned,fn($a,$b)=>strcmp($b['fecha'],$a['fecha']));
    return array_map(fn($r)=>['fecha'=>$r['fecha'],'detalle'=>effectiveMoves($r)],array_slice($owned,0,90));
}
