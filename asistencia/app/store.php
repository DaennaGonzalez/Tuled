<?php
declare(strict_types=1);

interface Repository {
    public function access(callable $operation, bool $write = false): mixed;
}

final class LocalRepository implements Repository {
    public function __construct(private readonly string $filename) {}

    public function access(callable $operation, bool $write = false): mixed {
        $lock = fopen($this->filename.'.lock', 'c');
        if (!$lock) throw new RuntimeException('No se pudo abrir el almacén.');
        try {
            if (!flock($lock, LOCK_EX)) throw new RuntimeException('No se pudo bloquear el almacén.');
            $exists = is_file($this->filename);
            if(!$exists&&productionMode()&&PHP_SAPI!=='cli')throw new RuntimeException('Instalación pendiente.');
            $data = $exists ? json_decode(file_get_contents($this->filename), true, 512, JSON_THROW_ON_ERROR) : initialData(!productionMode());
            if (($data['schema'] ?? null) !== 1) throw new RuntimeException('Versión de datos desconocida.');
            if(productionMode()&&($data['settings']['modo']??null)!=='produccion')throw new RuntimeException('El almacén de demostración no se puede abrir en producción.');
            $result = $operation($data);
            if ($write || !$exists) $this->save($data);
            return $result;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    private function save(array $data): void {
        $temp = tempnam(dirname($this->filename), 'tuled-');
        if ($temp === false) throw new RuntimeException('No se pudo preparar la escritura.');
        try {
            $json = json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
            $file = fopen($temp, 'wb');
            if (!$file) throw new RuntimeException('No se pudo abrir el archivo temporal.');
            try {
                if (fwrite($file, $json) !== strlen($json) || !fflush($file)) throw new RuntimeException('Escritura incompleta.');
            } finally {
                fclose($file);
            }
            if (!rename($temp, $this->filename)) throw new RuntimeException('No se pudieron guardar los cambios.');
        } finally {
            if (is_file($temp)) unlink($temp);
        }
    }
}

function productionMode(): bool {return getenv('TULED_MODE')==='production';}
function dataFile(): string {
    if(productionMode()){
        $configured=getenv('TULED_DATA_FILE');
        if(!$configured||!preg_match('~^(?:[a-zA-Z]:[/\\\\]|/)~',$configured))throw new RuntimeException('Define TULED_DATA_FILE como ruta absoluta.');
        $parent=realpath(dirname($configured));$public=(empty($_SERVER['DOCUMENT_ROOT'])?false:realpath($_SERVER['DOCUMENT_ROOT']));
        if(!$parent||($public&&str_starts_with(strtolower($parent.DIRECTORY_SEPARATOR),strtolower(rtrim($public,DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR))))throw new RuntimeException('Usa una carpeta de datos fuera del directorio público.');
        return $parent.DIRECTORY_SEPARATOR.basename($configured);
    }
    $testPath=PHP_SAPI==='cli-server'?getenv('TULED_TEST_DATA'):false;
    if($testPath)return $testPath;
    $local=ROOT.'/storage/local.php';
    return is_file($local)?require $local:ROOT.'/storage/asistencia.json';
}
function repository(): Repository {
    static $repository;
    return $repository ??= new LocalRepository(dataFile());
}
