# Watersong: mantém caches, temporários e dados do app dentro do workspace.
# Uso, no início de toda sessão de terminal, a partir da raiz do SEU worktree:
#   . ..\watersong\scripts\dev-env.ps1      (de watersong-api, watersong-web, watersong-qa)
#   . .\scripts\dev-env.ps1                 (de watersong)
# Só vale para a sessão atual: não cria variável permanente nem mexe no sistema.

$W = "C:\Users\francisco\Desktop\workspace"

$here = (Get-Location).Path
if (-not $here.StartsWith($W, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Fora do workspace ($here). Entre no seu worktree em $W antes de rodar."
}

$env:MAVEN_OPTS = "-Dmaven.repo.local=$W\.cache\m2"
# O mvnw baixa o próprio Maven em MAVEN_USER_HOME\wrapper (padrão ~\.m2, fora do workspace).
$env:MAVEN_USER_HOME = "$W\.cache\m2home"
$env:npm_config_cache = "$W\.cache\npm"
$env:PLAYWRIGHT_BROWSERS_PATH = "$W\.cache\ms-playwright"
$env:TEMP = "$W\.cache\tmp"; $env:TMP = "$W\.cache\tmp"
$env:JAVA_TOOL_OPTIONS = "-Djava.io.tmpdir=$W\.cache\tmp"
$env:WATERSONG_DATA_DIR = "$here\.data"

New-Item -ItemType Directory -Force "$W\.cache\tmp", "$W\.cache\m2", "$W\.cache\npm" | Out-Null

Write-Host "Watersong dev-env: caches em $W\.cache, dados em $env:WATERSONG_DATA_DIR"
