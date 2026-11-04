param (
    [ValidateSet("all", "ingest", "etl", "lakehouse", "audit")]
    [string]$Stage = "all",

    [ValidateSet("overwrite", "append")]
    [string]$Mode = "overwrite",

    [string]$CsvPath = "",
    [string]$JsonPath = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
Set-Location $ProjectRoot

# -----------------------------------------------------------------------------
# 0. ENVIRONMENT BOOTSTRAPPING
# -----------------------------------------------------------------------------
Write-Host "==========================================================================" -ForegroundColor Cyan
Write-Host "   ASTRAM OPERATIONS PLANNER - AUTOMATED LAKEHOUSE PIPELINE (POWERSHELL)" -ForegroundColor Cyan
Write-Host "==========================================================================" -ForegroundColor Cyan

$PythonExe = Join-Path $ProjectRoot "venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    $PythonExe = "python"
}

$Jdk17Dir = Join-Path $ProjectRoot "jdk-17\jdk-17.0.12+7"
if (Test-Path $Jdk17Dir) {
    $env:JAVA_HOME = "$Jdk17Dir"
    $env:PATH = "$Jdk17Dir\bin;" + $env:PATH
    Write-Host "[Env] JAVA_HOME set to portable JDK 17: $Jdk17Dir" -ForegroundColor DarkGray
}

$HadoopDir = Join-Path $ProjectRoot "hadoop"
if (Test-Path $HadoopDir) {
    $env:HADOOP_HOME = "$HadoopDir"
    $env:PATH = "$HadoopDir\bin;" + $env:PATH
    Write-Host "[Env] HADOOP_HOME set to winutils hadoop: $HadoopDir" -ForegroundColor DarkGray
}

$env:PYSPARK_PYTHON = "$PythonExe"
$env:PYSPARK_DRIVER_PYTHON = "$PythonExe"
$env:PYTHONPATH = "$ProjectRoot;" + $env:PYTHONPATH
$env:PYTHONIOENCODING = "utf-8"

$StartTime = Get-Date

function Run-Step {
    param (
        [string]$StepName,
        [string]$Command
    )
    Write-Host ""
    Write-Host "---> Starting Step: $StepName..." -ForegroundColor Yellow
    $StepStart = Get-Date
    
    Invoke-Expression $Command
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAILED: Step '$StepName' exited with error code $LASTEXITCODE" -ForegroundColor Red
        exit $LASTEXITCODE
    }
    
    $StepElapsed = (Get-Date) - $StepStart
    $Seconds = [math]::Round($StepElapsed.TotalSeconds, 2)
    Write-Host "COMPLETED: Step '$StepName' in $Seconds seconds." -ForegroundColor Green
}

# -----------------------------------------------------------------------------
# EXECUTION STAGES
# -----------------------------------------------------------------------------
try {
    # STAGE 1: INGESTION
    if ($Stage -eq "all" -or $Stage -eq "ingest") {
        $cmd = "& '$PythonExe' -m lakehouse_pipeline.ingestion.data_ingestion --mode $Mode"
        if ($CsvPath -ne "") { $cmd += " --csv '$CsvPath'" }
        if ($JsonPath -ne "") { $cmd += " --json '$JsonPath'" }
        Run-Step "Module 1: Data Ingestion (CSV/JSON -> Bronze Delta)" $cmd
    }

    # STAGE 2: DISTRIBUTED ETL
    if ($Stage -eq "all" -or $Stage -eq "etl") {
        $cmd = "& '$PythonExe' -m lakehouse_pipeline.etl.distributed_etl --mode $Mode"
        Run-Step "Module 2: Distributed PySpark ETL (Bronze -> Silver Delta)" $cmd
    }

    # STAGE 3: DATA LAKE MEDALLION (GOLD MARTS)
    if ($Stage -eq "all" -or $Stage -eq "lakehouse") {
        $cmd = "& '$PythonExe' -m lakehouse_pipeline.lakehouse.medallion_manager --mode $Mode"
        Run-Step "Module 3: Medallion Lakehouse (Silver -> Gold Data Marts)" $cmd
    }

    # STAGE 4: AUDIT & MONITORING
    if ($Stage -eq "all" -or $Stage -eq "audit") {
        $cmd = "& '$PythonExe' -m automation.pipeline_monitor"
        Run-Step "Module 4: Health Audit & Monitoring Scorecard" $cmd
    }

    $TotalDuration = (Get-Date) - $StartTime
    $TotalSeconds = [math]::Round($TotalDuration.TotalSeconds, 2)
    Write-Host ""
    Write-Host "PIPELINE EXECUTION COMPLETED SUCCESSFULLY!" -ForegroundColor Cyan
    Write-Host "Total Pipeline Duration: $TotalSeconds seconds." -ForegroundColor Cyan
    Write-Host ""
}
catch {
    Write-Host "Fatal error during pipeline execution: $_" -ForegroundColor Red
    exit 1
}
