param(
    [Parameter(Mandatory = $true)][string]$QueryPath,
    [Parameter(Mandatory = $true)][string]$OutputPath,
    [Parameter(Mandatory = $true)][string]$ConfigPath,
    [string]$ClientContainer = 'oracle-dev'
)
$ErrorActionPreference = 'Stop'
$config = Get-Content -LiteralPath $ConfigPath -Raw
$dataSource = [regex]::Match($config, '(?ms)^\s*url:\s*jdbc:oracle:thin:@(?<endpoint>[^\s]+)\s*username:\s*(?<username>[^\r\n]+)\r?\n\s*password:\s*(?<password>[^\r\n]+)')
$endpoint = $dataSource.Groups['endpoint'].Value
$userName = $dataSource.Groups['username'].Value.Trim().Trim('"', "'")
$userPassword = $dataSource.Groups['password'].Value.Trim().Trim('"', "'")
if (!$endpoint -or !$userName -or !$userPassword) { throw '现有配置中没有完整的 Oracle 数据源。' }
$query = Get-Content -LiteralPath $QueryPath -Raw
if ($query -match '(?im)^\s*(insert|update|delete|merge|alter|create|drop|truncate|grant|revoke|commit|connect|exec|execute|begin|declare|set|host|spool|@)\b') {
    throw '此工具只允许 SELECT 查询。'
}
$sql = @"
whenever sqlerror exit failure rollback
whenever oserror exit failure rollback
set echo off verify off feedback off heading off pagesize 0 linesize 32767 trimspool on tab off
set long 1000000 longchunksize 32767
connect "$userName"/"$userPassword"@$endpoint
set transaction read only;
$query
rollback;
exit
"@
$output = $sql | docker exec -e NLS_LANG=AMERICAN_AMERICA.AL32UTF8 -i $ClientContainer /u01/app/oracle/product/12.1.0/xe/bin/sqlplus -L -s /nolog
if ($LASTEXITCODE -ne 0) {
    $diagnostic = ($output | Where-Object { $_ -match '(ORA-|SP2-)' }) -join [Environment]::NewLine
    throw "Oracle 只读查询失败。$diagnostic"
}
$output | Set-Content -LiteralPath $OutputPath -Encoding utf8
Write-Output "只读结果已保存：$OutputPath"
