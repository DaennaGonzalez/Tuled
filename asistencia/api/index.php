<?php
declare(strict_types=1);
require __DIR__.'/../app/bootstrap.php';
require ROOT.'/app/admin.php';
require ROOT.'/app/reports.php';
require ROOT.'/app/xlsx.php';
header('Cache-Control: no-store');
header('Content-Type: application/json; charset=utf-8');
function reply(mixed $data,int $code=200): never {http_response_code($code);echo jsonVal($data);exit;}
try{
    guardEnvironment();
    $action=str($_GET,'accion',32);
    $store=repository();
    if($action==='estado'&&$_SERVER['REQUEST_METHOD']==='GET'){
        reply($store->access(fn($s)=>['online'=>true,'zone'=>$s['settings']['zona'],'today'=>dayNow($s),'now'=>gmdate(DateTimeInterface::ATOM)]));
    }
    $portal=str($_GET,'portal',16);
    if(!in_array($portal,['admin','checkin'],true))fail('Portal inválido.',404);
    beginSession($portal);
    $write=in_array($action,['login','logout','marcar','guardar-empleado','guardar-turno','guardar-departamento','guardar-permiso','guardar-incidencia','corregir','cambiar-clave'],true);
    if($_SERVER['REQUEST_METHOD']!==($write?'POST':'GET'))fail('Método no permitido.',405);
    $d=$_GET;
    if($write){
        if(!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''))fail('Sesión expirada. Actualiza la página.',419);
        $d=json_decode(file_get_contents('php://input',false,null,0,800000),true);
        if(!is_array($d))fail('Solicitud inválida.');
    }
    if($action==='login')reply(['user'=>signIn($portal,$d),'csrf'=>$_SESSION['csrf']]);
    $u=currentUser($portal);$id=$u['id'];
    if($action==='logout'){
        $store->access(fn(&$s)=>audit($s,$id,'cerrar_sesion'),true);
        clearLogin();reply(['csrf'=>$_SESSION['csrf']]);
    }
    if($action==='cambiar-clave'){
        $changed=$store->access(fn(&$s)=>resetPassword($s,$d,$id),true);$_SESSION['version']=$changed['version'];reply(['ok'=>true]);
    }
    if($portal==='checkin'){
        reply($store->access(fn(&$s)=>match($action){
            'jornada'=>employeeStatus($s,$id),'historial'=>ownHistory($s,$id),'marcar'=>punch($s,$id,$d),
            default=>fail('No tienes permiso para esta operación.',403)
        },$write));
    }
    if($action==='foto'){
        $photo=$store->access(fn($s)=>employee($s,num($d,'id'))['foto']);
        if(!$photo)fail('Fotografía no disponible.',404);
        [$type,$data]=explode(';base64,',$photo,2);
        header('Content-Type: '.substr($type,5));echo base64_decode($data,true);exit;
    }
    if($action==='reporte'||$action==='exportar'){
        $kind=str($d,'tipo',20,false)?:'asistencia';
        if(!in_array($kind,['asistencia','empleado','departamento','retardos','extra','descansos','correcciones'],true))fail('Tipo de reporte inválido.');
        $format=str($d,'formato',8,false)?:'csv';
        if(!in_array($format,['csv','xlsx'],true))fail('Formato de reporte inválido.');
        [$f,$data,$meta]=$store->access(function(&$s)use($d,$kind,$action,$id,$format){
            $f=filters($s,$d);$data=reportData($s,$f,$kind);
            if($action==='exportar')audit($s,$id,'exportar_reporte',['tipo'=>$kind,'formato'=>$format,'filtros'=>$f]);
            $meta=[$s['settings']['empresa'].' · Tuled Asistencia',$s['users'][$f['empleado']]['nombre']??'Todos los empleados',$s['departments'][$f['departamento']]['nombre']??'Todos los departamentos'];
            return [$f,$data,$meta];
        },$action==='exportar');
        if($action==='exportar'&&$format==='xlsx')sendXlsx($data,$kind,$f,$meta);
        if($action==='exportar')csv($data,$kind,$f['desde']);
        reply(['headers'=>$data[0],'rows'=>$data[1],'periodo'=>$f]);
    }
    $result=$store->access(fn(&$s)=>match($action){
        'catalogos'=>catalog($s),'dashboard'=>dashboard($s,filters($s,$d)),'asistencias'=>listAttendance($s,$d),
        'detalle'=>recordDetail($s,str($d,'id',32)),'incidencias'=>issueRows($s,reportRows($s,filters($s,$d))),
        'correcciones'=>correctionRows($s,filters($s,$d)),
        'permisos'=>array_values(array_map(fn($p)=>$p+['nombre'=>$s['users'][$p['empleado']]['nombre']],array_reverse($s['permits'],true))),
        'guardar-empleado'=>employeeSave($s,$d,$id),'guardar-turno'=>shiftSave($s,$d,$id),'guardar-departamento'=>departmentSave($s,$d,$id),
        'guardar-permiso'=>addPermit($s,$d,$id),'guardar-incidencia'=>saveReview($s,$d,$id),
        'corregir'=>correct($s,$d,$id),
        default=>fail('Operación no encontrada.',404)
    },$write);
    reply($result);
}catch(Problem $e){reply(['error'=>$e->getMessage()],$e->getCode());}
catch(Throwable $e){error_log('Tuled '.$e::class.' '.$e->getMessage().' en '.$e->getFile().':'.$e->getLine());reply(['error'=>'No se pudo consultar o guardar la información. Vuelve a intentar.'],503);}
