<?php
declare(strict_types=1);
function filters(array $s,array $d): array {
    $today=atLocal($s,dayNow($s));$period=str($d,'periodo',16,false)?:$s['settings']['periodo'];
    $mid=$today->setDate((int)$today->format('Y'),(int)$today->format('m'),16);
    [$from,$until]=match($period){
        'dia'=>[$today,$today],
        'semana'=>[$today->modify('-6 days'),$today],
        'quincena'=>$today<$mid?[$today->modify('first day of this month'),$mid->modify('-1 day')]:[$mid,$today->modify('last day of this month')],
        'mes'=>[$today->modify('first day of this month'),$today->modify('last day of this month')],
        'rango'=>[atLocal($s,day($d['desde']??null)),atLocal($s,day($d['hasta']??null))],
        default=>fail('Periodo inválido.')
    };
    if($until<$from||$from->diff($until)->days>366)fail('Selecciona un rango de hasta 367 días.');
    $empleado=empty($d['empleado'])?0:num($d,'empleado');$departamento=empty($d['departamento'])?0:num($d,'departamento');
    return ['periodo'=>$period,'desde'=>$from->format('Y-m-d'),'hasta'=>$until->format('Y-m-d'),'empleado'=>$empleado,'departamento'=>$departamento,'buscar'=>str($d,'buscar',100,false)];
}
function matches(array $s,array $u,array $f):bool {
    if($u['rol']!=='checkin'||($f['empleado']&&$u['id']!==$f['empleado'])||($f['departamento']&&$u['departamento']!==$f['departamento']))return false;
    $dept=$s['departments'][$u['departamento']]['nombre']??'';
    return $f['buscar']===''||mb_stripos($u['nombre'].' '.$u['numero'].' '.$dept,$f['buscar'])!==false;
}
function reportRows(array $s,array $f):array {
    $rows=[];$today=dayNow($s);
    foreach($s['users'] as $u){
        if(!matches($s,$u,$f))continue;
        $first=max($f['desde'],$u['ingreso']);$last=min($f['hasta'],$today);
        for($d=atLocal($s,$first);$d->format('Y-m-d')<=$last;$d=$d->modify('+1 day')){
            $date=$d->format('Y-m-d');$key=recordKey($u['id'],$date);$r=$s['records'][$key]??null;
            if(!$r){
                if(!$u['activo'])continue;
                $r=newRecord($s,$u,$date);if(!$r['start']&&!permitFor($s,$u['id'],$date))continue;
            }
            $x=evaluate($s,$r);
            $rows[]=['id'=>$r['id'],'empleado'=>$r['empleado'],'fecha'=>$r['fecha'],'nombre'=>$u['nombre'],'numero'=>$u['numero'],
              'departamento'=>$s['departments'][$u['departamento']]['nombre']??'—','turno'=>$r['turno'],'entrada'=>$x['entry'],'salida'=>$x['exit'],
              'estado'=>$x['state'],'neto'=>$x['net'],'pausa'=>$x['pause'],'extra'=>$x['extra'],'retardo'=>$x['late'],'anticipada'=>$x['early'],
              'programado'=>$x['target'],'descansos'=>$x['breaks'],'corregido'=>$r['corregido']];
        }
    }
    usort($rows,fn($a,$b)=>strcmp($b['fecha'],$a['fecha'])?:strnatcasecmp($a['nombre'],$b['nombre']));
    return $rows;
}
function derivedIssues(array $s,array $r,array $x): array {
    $types=[];
    if($x['late'])$types[]='retardo';
    if($x['early'])$types[]='salida_anticipada';
    if($x['state']==='falta')$types[]='falta';
    if($x['state']==='incompleta'){
        $types[]='salida_omitida';
        $breaks=$x['breaks'];if($breaks&&end($breaks)['fin']===null)$types[]='descanso_incompleto';
    }
    if($x['permission'])$types[]=$x['permission']['tipo'];
    foreach($s['reviews'] as $key=>$review){
        if($review['estado']==='corregida'&&str_starts_with($key,$r['id'].'|'))$types[]=substr($key,strpos($key,'|')+1);
    }
    $rows=[];
    foreach(array_unique($types) as $type){
        $key=$r['id'].'|'.$type;$review=$s['reviews'][$key]??[];
        $rows[$key]=['id'=>$key,'registro'=>$r['id'],'empleado'=>$r['empleado'],'fecha'=>$r['fecha'],'tipo'=>$type,'nombre'=>$s['users'][$r['empleado']]['nombre']]
            +$review+['estado'=>in_array($type,['permiso','vacaciones','justificada'],true)?'revisada':'pendiente','observaciones'=>'','correccion'=>null];
    }
    return $rows;
}
function issueRows(array $s,array $rows):array {
    $out=[];
    foreach($rows as $r){
        $issues=derivedIssues($s,$r,['late'=>$r['retardo'],'early'=>$r['anticipada'],'state'=>$r['estado'],'breaks'=>$r['descansos'],'permission'=>$r['estado']==='permiso'?permitFor($s,$r['empleado'],$r['fecha']):null]);
        array_push($out,...array_values($issues));
    }
    return $out;
}
function correctionRows(array $s,array $f): array {
    $rows=[];
    foreach(array_reverse($s['corrections']) as $r){
        $u=$s['users'][$r['empleado']];
        if($r['jornada']<$f['desde']||$r['jornada']>$f['hasta']||!matches($s,$u,$f))continue;
        $r['nombre']=$u['nombre'];$r['administrador']=$s['users'][$r['responsable']]['nombre']??'Administrador';$rows[]=$r;
    }
    return $rows;
}
function dashboard(array $s,array $f):array {
    $rows=reportRows($s,$f);$today=dayNow($s);$current=reportRows($s,[...$f,'desde'=>atLocal($s,$today)->modify('-1 day')->format('Y-m-d'),'hasta'=>$today]);
    $is=issueRows($s,$rows);$days=$people=$kinds=$months=[];
    foreach(array_reverse($rows) as $r){
        $d=$r['fecha'];$month=substr($d,0,7);$name=$r['numero'].' · '.$r['nombre'];
        $days[$d]??=['net'=>0,'present'=>0,'absent'=>0,'late'=>0,'planned'=>0,'extra'=>0];
        $days[$d]['net']+=$r['neto'];$days[$d]['planned']+=$r['programado'];$days[$d]['extra']+=$r['extra'];
        $days[$d]['present']+=(int)(bool)$r['entrada'];$days[$d]['absent']+=(int)($r['estado']==='falta');$days[$d]['late']+=(int)($r['retardo']>0);
        $months[$month]??=['puntual'=>0,'retardo'=>0];
        if($r['entrada'])$months[$month][$r['retardo']?'retardo':'puntual']++;
        $people[$name]=($people[$name]??0)+$r['neto'];
    }
    foreach($is as $i)$kinds[$i['tipo']]=($kinds[$i['tipo']]??0)+1;
    $count=fn(array $set,callable $match)=>count(array_filter($set,$match));
    $metrics=[
      'activos'=>$count($s['users'],fn($u)=>$u['activo']&&matches($s,$u,$f)),
      'presentes'=>$count($current,fn($r)=>$r['fecha']===$today&&$r['entrada']),
      'retardos'=>$count($rows,fn($r)=>$r['retardo']>0),'horas'=>array_sum(array_column($rows,'neto')),
      'trabajando'=>$count($current,fn($r)=>$r['estado']==='trabajando'),'descanso'=>$count($current,fn($r)=>$r['estado']==='en_descanso'),
      'finalizadas'=>$count($rows,fn($r)=>$r['estado']==='finalizada'),'extra'=>array_sum(array_column($rows,'extra')),
      'faltas'=>$count($rows,fn($r)=>$r['estado']==='falta'),'incidencias'=>$count($is,fn($r)=>$r['estado']==='pendiente'),
      'anticipadas'=>$count($rows,fn($r)=>$r['anticipada']>0),'correcciones'=>count(correctionRows($s,$f))
    ];
    return compact('metrics','days','people','kinds','months')+['recent'=>array_slice(array_values(array_filter($rows,fn($r)=>$r['entrada'])),0,5),'total'=>count($rows),'periodo'=>$f];
}
function listAttendance(array $s,array $d): array {
    $f=filters($s,$d);$rows=reportRows($s,$f);$order=str($d,'orden',20,false);
    if(in_array($order,['fecha','nombre','neto','retardo','estado'],true)){
        $asc=($d['direccion']??'')==='asc';usort($rows,fn($a,$b)=>($asc?1:-1)*($a[$order]<=>$b[$order]));
    }
    $page=empty($d['pagina'])?1:num($d,'pagina',1,100000);$total=count($rows);$page=min($page,max(1,(int)ceil($total/15)));
    return ['rows'=>array_slice($rows,($page-1)*15,15),'total'=>$total,'page'=>$page,'periodo'=>$f];
}
function formatLocal(array $s,?string $v,string $format='H:i'):string {
    return $v?(new DateTimeImmutable($v,new DateTimeZone('UTC')))->setTimezone(zone($s))->format($format):'—';
}
function duration(int $v):string {return sprintf('%d:%02d',intdiv($v,3600),intdiv($v%3600,60));}
function reportData(array $s,array $f,string $type): array {
    if($type==='correcciones'){
        return [['Jornada','Empleado','Responsable','Motivo','Observaciones','Fecha de corrección'],array_map(fn($r)=>[$r['jornada'],$r['nombre'],$r['administrador'],$r['motivo'],$r['observaciones'],formatLocal($s,$r['fecha'],'Y-m-d H:i:s')],correctionRows($s,$f))];
    }
    $rows=reportRows($s,$f);$out=[];
    if(in_array($type,['empleado','departamento'],true)){
        $groups=[];
        foreach($rows as $r){
            $k=$type==='empleado'?$r['numero'].' · '.$r['nombre']:$r['departamento'];$groups[$k]??=[0,0,0,0];
            $groups[$k][0]+=$r['programado'];$groups[$k][1]+=$r['neto'];$groups[$k][2]+=$r['extra'];$groups[$k][3]+=$r['pausa'];
        }
        foreach($groups as $k=>$totals)$out[]=[$k,...array_map('duration',$totals)];
        return [[ucfirst($type),'Programadas','Netas','Excedente registrado','Descansos'],$out];
    }
    if($type==='descansos'){
        foreach($rows as $r)foreach($r['descansos'] as $b)$out[]=[$r['fecha'],$r['numero'],$r['nombre'],formatLocal($s,$b['inicio'],'Y-m-d H:i'),formatLocal($s,$b['fin'],'Y-m-d H:i'),$b['computable']?'Sí':'No',$b['fin']?duration(epoch($b['fin'])-epoch($b['inicio'])):'En curso'];
        return [['Jornada','Número','Empleado','Inicio','Fin','Computable','Duración'],$out];
    }
    $label=['sin_entrada'=>'Sin entrada','trabajando'=>'Trabajando','en_descanso'=>'En descanso','finalizada'=>'Jornada completa','incompleta'=>'Jornada incompleta','falta'=>'Falta','permiso'=>'Permiso'];
    foreach($rows as $r){
        if($type==='retardos'&&!$r['retardo']&&$r['estado']!=='falta')continue;
        if($type==='extra'&&!$r['extra'])continue;
        $out[]=[$r['fecha'],$r['numero'],$r['nombre'],$r['departamento'],$r['turno']['nombre']??'Sin turno',formatLocal($s,$r['entrada']),formatLocal($s,$r['salida']),duration($r['pausa']),duration($r['neto']),duration($r['extra']),round($r['retardo']/60,1),round($r['anticipada']/60,1),$label[$r['estado']],$r['corregido']?'Sí':'No'];
    }
    return [['Jornada','Número','Nombre','Departamento','Turno','Entrada','Salida','Descanso','Horas netas','Excedente registrado','Retardo (min)','Salida anticipada (min)','Estado','Corregido'],$out];
}
function csv(array $data,string $type,string $from):never {
    header('Content-Type: text/csv; charset=utf-8');header('Content-Disposition: attachment; filename="tuled-'.$type.'-'.$from.'.csv"');
    $f=fopen('php://output','wb');fwrite($f,"\xEF\xBB\xBF");
    [$headers,$rows]=$data;fputcsv($f,$headers,',','"','');
    foreach($rows as $row){
        $safe=array_map(fn($v)=>is_string($v)&&preg_match('/^[\x00-\x20]*[=+\-@]|^[\t\r\n]/',$v)?"'".$v:$v,$row);
        fputcsv($f,$safe,',','"','');
    }
    fclose($f);exit;
}
