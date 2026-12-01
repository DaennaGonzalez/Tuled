<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/bootstrap.php';
try {
    $command=$argv[1]??'';
    if($command==='instalar-produccion'){
        if(!productionMode())throw new RuntimeException('Define TULED_MODE=production y TULED_DATA_FILE antes de instalar.');
        $password=getenv('TULED_ADMIN_PASSWORD');
        if($password===false||strlen($password)<14||strlen($password)>72)throw new RuntimeException('Configura TULED_ADMIN_PASSWORD con 14 a 72 bytes.');
        umask(0077);
        repository()->access(function(&$s)use($password){
            if($s['users'])throw new RuntimeException('La instalación ya tiene usuarios.');
            $id=++$s['seq']['user'];
            $s['users'][$id]=['id'=>$id,'usuario'=>'admin','nombre'=>'Administrador Tuled','numero'=>'','puesto'=>'Administrador','rol'=>'admin','departamento'=>1,'ingreso'=>dayNow($s),'activo'=>true,'version'=>0,'clave'=>password_hash($password,PASSWORD_DEFAULT),'asignaciones'=>[],'foto'=>''];
            audit($s,$id,'instalar_produccion');
        },true);
        echo 'Instalación creada. Usuario administrativo: admin'.PHP_EOL;exit;
    }
    if($command==='respaldo'){
        $path=dirname(dataFile()).'/respaldo-'.gmdate('Y-m-d-His').'-'.bin2hex(random_bytes(3)).'.json';
        $data=repository()->access(fn($s)=>$s);
        if(file_put_contents($path,jsonVal($data),LOCK_EX)===false)throw new RuntimeException('No se pudo escribir el respaldo.');
        echo 'Respaldo guardado en '.$path.PHP_EOL;exit;
    }
    if($command!=='restablecer-demo')throw new RuntimeException('Usa instalar-produccion, respaldo o restablecer-demo.');
    if(productionMode())throw new RuntimeException('El restablecimiento de demostración está disponible únicamente en modo local.');
    echo 'Escribe RESTABLECER DEMO para continuar: ';
    if(trim((string)fgets(STDIN))!=='RESTABLECER DEMO')exit(2);
    repository()->access(function(&$s){
        $fixture=initialData();
        $isDemoEmployee=fn($id)=>isset($fixture['users'][$id],$s['users'][$id])&&$fixture['users'][$id]['usuario']===$s['users'][$id]['usuario'];
        foreach($s['permits'] as $id=>$p)if($p['demo'])unset($s['permits'][$id]);
        foreach($s['corrections'] as $id=>$c)if($c['demo']&&($s['records'][$c['registro']]['demo']??false))unset($s['corrections'][$id]);
        foreach($s['records'] as $id=>$r)if($r['demo'])unset($s['records'][$id]);
        foreach($fixture['records'] as $id=>$r){
            if(isset($s['records'][$id])||!$isDemoEmployee($r['empleado']))continue;
            foreach($r['movimientos'] as &$m){$m['id']=++$s['seq']['move'];}
            unset($m);
            $s['records'][$id]=$r;
            foreach($fixture['corrections'] as $c){
                if($c['registro']!==$id)continue;
                $original=array_values(array_filter($r['movimientos'],fn($m)=>$m['invalidado']||$m['tipo']!=='entrada'));
                foreach($original as &$m)$m['invalidado']=false;
                unset($m);
                $c['id']=++$s['seq']['correction'];$c['anterior']=$original;$c['nuevo']=effectiveMoves($r);
                $s['corrections'][$c['id']]=$c;
            }
        }
        foreach($fixture['permits'] as $p){
            if(!$isDemoEmployee($p['empleado'])||!($s['records'][recordKey($p['empleado'],$p['desde'])]['demo']??false)||permitFor($s,$p['empleado'],$p['desde']))continue;
            $p['id']=++$s['seq']['permit'];$s['permits'][$p['id']]=$p;
        }
        audit($s,1,'restablecer_demo');
    },true);
    echo 'Datos ficticios regenerados. Se conservaron las marcas y cambios de usuario.'.PHP_EOL;
}catch(Throwable $e){fwrite(STDERR,$e->getMessage().PHP_EOL);exit(1);}
