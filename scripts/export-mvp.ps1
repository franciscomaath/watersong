# Watersong: exporta os dados do MVP (favoritos, playlists e histórico) para importar no app v2.
#
# QUEM RODA: o Francisco, no PC onde o MVP (Docker) está rodando. Os agentes NÃO rodam este script:
# ele lê dados reais do banco do Docker.
#
# Uso (da raiz deste repositório, com o MVP no ar: `docker compose up -d db`):
#   .\scripts\export-mvp.ps1
# Gera .data\mvp-export.json (fora do git). Depois, no app instalado:
#   Configurações > Pastas > "Importar dados do MVP" e escolha esse arquivo.
#
# Somente leitura: só executa SELECT. Senhas não são exportadas.

[CmdletBinding()]
param(
    [string]$Out = (Join-Path (Split-Path -Parent $PSScriptRoot) '.data\mvp-export.json')
)

$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
$Sql = Join-Path $PSScriptRoot 'export-mvp.sql'

$envFile = Join-Path $Root '.env'
$db = 'watersong'; $user = 'watersong'
if (Test-Path $envFile) {
    foreach ($line in Get-Content $envFile) {
        if ($line -match '^\s*POSTGRES_DB\s*=\s*(.+)$') { $db = $Matches[1].Trim() }
        if ($line -match '^\s*POSTGRES_USER\s*=\s*(.+)$') { $user = $Matches[1].Trim() }
    }
}

New-Item -ItemType Directory -Force (Split-Path -Parent $Out) | Out-Null

Push-Location $Root
try {
    # cmd /c preserva os bytes UTF-8 da saída do psql (o PowerShell 5.1 reencodaria).
    cmd /c "docker compose exec -T db psql -U $user -d $db -At -v ON_ERROR_STOP=1 < `"$Sql`" > `"$Out`""
    if ($LASTEXITCODE -ne 0) { throw "Falhou (código $LASTEXITCODE). O banco do MVP está no ar? Rode: docker compose up -d db" }
}
finally { Pop-Location }

$json = [IO.File]::ReadAllText($Out, [Text.Encoding]::UTF8) | ConvertFrom-Json
Write-Host "Exportado: $Out"
Write-Host ("Perfis: {0} | Favoritos: {1} | Playlists: {2} | Plays: {3}" -f `
    $json.users.Count, $json.favorites.Count, $json.playlists.Count, $json.plays.Count)
