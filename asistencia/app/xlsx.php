<?php
declare(strict_types=1);

const SHEET_NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const PART_NS='http://schemas.openxmlformats.org/package/2006/relationships';
const REL_NS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function xlsxCell(string $ref,mixed $value,int $style): string {
    if(is_int($value)||is_float($value))return '<c r="'.$ref.'" s="'.$style.'"><v>'.$value.'</v></c>';
    $clean=preg_replace('/[^\x{9}\x{A}\x{D}\x{20}-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u','',(string)$value)??'';
    return '<c r="'.$ref.'" s="'.$style.'" t="inlineStr"><is><t xml:space="preserve">'.htmlspecialchars($clean,ENT_XML1|ENT_QUOTES,'UTF-8').'</t></is></c>';
}
function xlsxColumn(string $type,string $header): array {
    return match(true){
        $header==='Jornada'=>[1,15],
        $header==='Fecha de corrección'||($type==='descansos'&&in_array($header,['Inicio','Fin'],true))=>[4,23],
        in_array($header,['Entrada','Salida'],true)=>[2,15],
        in_array($header,['Programadas','Netas','Descansos','Descanso','Horas netas','Excedente registrado','Duración'],true)=>[3,22],
        in_array($header,['Retardo (min)','Salida anticipada (min)'],true)=>[5,25],
        in_array($header,['Nombre','Empleado','Departamento','Responsable','Turno'],true)=>[0,34],
        in_array($header,['Motivo','Observaciones'],true)=>[0,50],
        $header==='Estado'=>[0,25],
        default=>[0,16]
    };
}
function xlsxValue(mixed $value,int $format): string|int|float {
    if($value===null||$value==='—')return '';
    if($format===5&&is_numeric($value))return (float)$value;
    if(in_array($format,[2,3],true)&&preg_match('/^(\d+):([0-5]\d)$/D',(string)$value,$m)){
        return ((int)$m[1]*60+(int)$m[2])/1440;
    }
    if(in_array($format,[1,4],true)&&preg_match('/^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}(?::\d{2})?)?$/D',(string)$value)){
        return (new DateTimeImmutable((string)$value,new DateTimeZone('UTC')))->getTimestamp()/86400+25569;
    }
    return (string)$value;
}
function xlsxStyles(): string {
    $fills='<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>';
    foreach(['FFFFFF','EDF8F0','064E3B','D1FAE5','047857'] as $color){
        $fills.='<fill><patternFill patternType="solid"><fgColor rgb="FF'.$color.'"/><bgColor indexed="64"/></patternFill></fill>';
    }
    $fonts='';
    foreach([[11,'172D25',false],[20,'FFFFFF',true],[11,'064E3B',false],[11,'FFFFFF',true]] as [$size,$color,$bold]){
        $fonts.='<font>'.($bold?'<b/>':'').'<sz val="'.$size.'"/><color rgb="FF'.$color.'"/><name val="Calibri"/><family val="2"/></font>';
    }
    $formats='';
    foreach(['dd/mm/yyyy','hh:mm','[h]:mm','dd/mm/yyyy hh:mm','0.0'] as $i=>$format)$formats.='<numFmt numFmtId="'.(164+$i).'" formatCode="'.$format.'"/>';
    $xf=fn($font,$fill,$format,$align)=>'<xf numFmtId="'.$format.'" fontId="'.$font.'" fillId="'.$fill.'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="'.$align.'" vertical="center"'.($align==='left'?' indent="1"':'').($format===0&&in_array($fill,[2,3],true)?' wrapText="1"':'').'/></xf>';
    $styles=$xf(0,0,0,'left').$xf(1,4,0,'left').$xf(2,5,0,'left').$xf(3,6,0,'left');
    foreach([0,164,165,166,167,168] as $format)foreach([2,3] as $fill)$styles.=$xf(0,$fill,$format,$format===0?'left':'center');
    return XML.'<styleSheet xmlns="'.SHEET_NS.'"><numFmts count="5">'.$formats.'</numFmts><fonts count="4">'.$fonts.'</fonts><fills count="7">'.$fills.'</fills>'
        .'<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        .'<cellXfs count="16">'.$styles.'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
function xlsxWorksheet(array $data,string $type,array $intro): string {
    [$headers,$rows]=$data;
    $columns=array_map(fn($h)=>xlsxColumn($type,$h),$headers);
    $last=chr(64+count($headers));$bottom=max(5,4+count($rows));
    $cols='';
    foreach($columns as $i=>[$format,$width])$cols.='<col min="'.($i+1).'" max="'.($i+1).'" width="'.$width.'" customWidth="1"/>';
    $body='';
    foreach([...$intro,$headers] as $i=>$row){
        $n=$i+1;$height=[36,24,22,28][$i];$style=[1,2,2,3][$i];
        $body.='<row r="'.$n.'" ht="'.$height.'" customHeight="1">';
        foreach((array)$row as $col=>$value)$body.=xlsxCell(chr(65+$col).$n,$value,$style);
        $body.='</row>';
    }
    foreach($rows as $i=>$row){
        $n=$i+5;$lines=1;
        foreach($columns as $col=>[$format,$width])if($format===0){
            $count=0;foreach(explode("\n",(string)($row[$col]??'')) as $line)$count+=max(1,(int)ceil(mb_strlen($line)/($width-4)));
            $lines=max($lines,$count);
        }
        $height=min(400,max(20,15*$lines+4));
        $body.='<row r="'.$n.'" ht="'.$height.'" customHeight="1">';
        foreach($columns as $col=>[$format])$body.=xlsxCell(chr(65+$col).$n,xlsxValue($row[$col]??null,$format),4+2*$format+$i%2);
        $body.='</row>';
    }
    if(!$rows)$body.='<row r="5" ht="21" customHeight="1">'.xlsxCell('A5','Sin registros para los filtros seleccionados.',4).'</row>';
    $merges='';
    foreach($rows?[1,2,3]:[1,2,3,5] as $n)$merges.='<mergeCell ref="A'.$n.':'.$last.$n.'"/>';
    return XML.'<worksheet xmlns="'.SHEET_NS.'"><sheetPr><tabColor rgb="FF059669"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:'.$last.$bottom.'"/>'
        .'<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A5" sqref="A5"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/>'
        .'<cols>'.$cols.'</cols><sheetData>'.$body.'</sheetData><autoFilter ref="A4:'.$last.($rows?$bottom:4).'"/><mergeCells count="'.($rows?3:4).'">'.$merges.'</mergeCells>'
        .'<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
}
function xlsxZip(array $parts): string {
    $files='';$dir='';
    foreach($parts as $name=>$data){
        $compressed=gzdeflate($data);
        if($compressed===false)throw new RuntimeException('No se pudo comprimir el reporte.');
        $crc=crc32($data);$size=strlen($data);$payload=strlen($compressed);$nameSize=strlen($name);
        $dir.=pack('VvvvvvvVVVvvvvvVV',0x02014b50,20,20,0,8,0,33,$crc,$payload,$size,$nameSize,0,0,0,0,0,strlen($files)).$name;
        $files.=pack('VvvvvvVVVvv',0x04034b50,20,0,8,0,33,$crc,$payload,$size,$nameSize,0).$name.$compressed;
    }
    $count=count($parts);
    return $files.$dir.pack('VvvvvVVv',0x06054b50,0,0,$count,$count,strlen($dir),strlen($files),0);
}
function xlsxReport(array $data,string $type,array $filters,array $meta): string {
    $names=['asistencia'=>'Asistencia y jornada','empleado'=>'Horas por empleado','departamento'=>'Horas por departamento','retardos'=>'Retardos y faltas','extra'=>'Excedente registrado','descansos'=>'Descansos','correcciones'=>'Correcciones administrativas'];
    $types=XML.'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>';
    foreach(['workbook.xml'=>'sheet.main','styles.xml'=>'styles','worksheets/sheet1.xml'=>'worksheet'] as $file=>$part){
        $types.='<Override PartName="/xl/'.$file.'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'.$part.'+xml"/>';
    }
    $rels=fn($body)=>XML.'<Relationships xmlns="'.PART_NS.'">'.$body.'</Relationships>';
    $rel=fn($id,$kind,$target)=>'<Relationship Id="rId'.$id.'" Type="'.REL_NS.'/'.$kind.'" Target="'.$target.'"/>';
    $date=fn($value)=>(new DateTimeImmutable($value))->format('d/m/Y');
    $intro=[$names[$type],'Periodo '.$date($filters['desde']).' a '.$date($filters['hasta']).' · '.count($data[1]).' registros',implode(' · ',$meta)];
    return xlsxZip([
        '[Content_Types].xml'=>$types.'</Types>',
        '_rels/.rels'=>$rels($rel(1,'officeDocument','xl/workbook.xml')),
        'xl/workbook.xml'=>XML.'<workbook xmlns="'.SHEET_NS.'" xmlns:r="'.REL_NS.'"><bookViews><workbookView/></bookViews><sheets><sheet name="Reporte" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">Reporte!$1:$4</definedName></definedNames></workbook>',
        'xl/_rels/workbook.xml.rels'=>$rels($rel(1,'worksheet','worksheets/sheet1.xml').$rel(2,'styles','styles.xml')),
        'xl/styles.xml'=>xlsxStyles(),
        'xl/worksheets/sheet1.xml'=>xlsxWorksheet($data,$type,$intro)
    ]);
}
function sendXlsx(array $data,string $type,array $filters,array $meta): never {
    $bytes=xlsxReport($data,$type,$filters,$meta);
    header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    header('Content-Disposition: attachment; filename="tuled-'.$type.'-'.$filters['desde'].'.xlsx"');
    header('Content-Length: '.strlen($bytes));
    echo $bytes;
    exit;
}
