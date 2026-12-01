<?php
declare(strict_types=1);
function initialData(bool $demo=true): array {
    $s=['schema'=>1,'settings'=>['empresa'=>'Tuled','zona'=>'America/Monterrey','compartida'=>'1','inactividad'=>'60','confirmacion'=>'4','notificar'=>'1','periodo'=>'semana','modo'=>'demo'],
        'seq'=>['user'=>3,'department'=>3,'shift'=>2,'move'=>0,'permit'=>0,'correction'=>0,'notice'=>0],
        'users'=>[],'departments'=>[],'shifts'=>[],'records'=>[],'permits'=>[],'corrections'=>[],'reviews'=>[],'notices'=>[],'audit'=>[],'attempts'=>[],'requests'=>[]];
    foreach([1=>'Administración',2=>'Producción',3=>'Control de calidad'] as $id=>$name)$s['departments'][$id]=['id'=>$id,'nombre'=>$name,'activo'=>true];
    if(!$demo){$s['settings']['modo']='produccion';$s['seq']['user']=0;$s['seq']['shift']=0;return $s;}
    foreach([1=>['Producción · Matutino','07:00:00','16:00:00'],2=>['Calidad · Matutino','08:00:00','17:00:00']] as $id=>[$name,$in,$out]){
        $s['shifts'][$id]=['id'=>$id,'nombre'=>$name,'entrada'=>$in,'salida'=>$out,'dias'=>31,'descanso'=>60,'computable'=>0,'tolerancia'=>5,'multiples'=>1,'activo'=>true];
    }
    $today=atLocal($s,dayNow($s));$from=$today->modify('-45 days')->format('Y-m-d');
    $accounts=[
        [1,'admin','Administrador Tuled','','Administrador',1,0],
        [2,'empleado1','Carlos Hernández García','EMP-001','Operador de producción',2,1],
        [3,'empleado2','Mariana Rodríguez López','EMP-002','Inspectora de calidad',3,2]
    ];
    foreach($accounts as [$id,$login,$name,$number,$job,$dep,$shift]){
        $s['users'][$id]=['id'=>$id,'usuario'=>$login,'nombre'=>$name,'numero'=>$number,'puesto'=>$job,'rol'=>$shift?'checkin':'admin','departamento'=>$dep,'ingreso'=>$from,'activo'=>true,'version'=>0,'clave'=>password_hash('123',PASSWORD_DEFAULT),'asignaciones'=>$shift?[$from=>$shift]:[],'foto'=>''];
    }
    foreach([2,3] as $id){
        $u=$s['users'][$id];$n=$id===3?4:0;
        for($date=atLocal($s,$from);$date<$today;$date=$date->modify('+1 day')){
            $d=$date->format('Y-m-d');$r=newRecord($s,$u,$d);if(!$r['start'])continue;
            $n++;$r['demo']=true;$start=$r['start'];$end=$r['end'];
            if($n%19===0){
                $p=++$s['seq']['permit'];$s['permits'][$p]=['id'=>$p,'empleado'=>$id,'desde'=>$d,'hasta'=>$d,'tipo'=>'permiso','motivo'=>'Permiso personal de demostración','estado'=>'autorizado','demo'=>true];
            }elseif($n%17!==0){
                $vals=['entrada'=>$start+($n%5===0?11:-2)*60,'descanso_inicio'=>$start+5*3600,'descanso_fin'=>$start+6*3600,'salida'=>$end+($n%10===0?-25:($n%8===0?35:0))*60];
                if($n%23===0&&$end+12*3600<time())unset($vals['salida']);
                if($n%29===0&&$end+12*3600<time())unset($vals['descanso_fin'],$vals['salida']);
                foreach($vals as $type=>$t)addMove($s,$r,$type,$t,'demo');
                if($n===13){
                    $before=effectiveMoves($r);$r['movimientos'][0]['invalidado']=true;
                    addMove($s,$r,'entrada',$start,'demo');$r['corregido']=true;
                    $c=++$s['seq']['correction'];
                    $s['corrections'][$c]=['id'=>$c,'registro'=>$r['id'],'empleado'=>$id,'jornada'=>$d,'responsable'=>1,'motivo'=>'Ajuste ficticio de hora de entrada','observaciones'=>'Datos de demostración','anterior'=>$before,'nuevo'=>effectiveMoves($r),'fecha'=>stamp($end+3600),'demo'=>true];
                }
            }
            $s['records'][$r['id']]=$r;
        }
    }
    return $s;
}
