# Watersong: gera o instalador do app Windows (.exe) em dist\ DENTRO deste worktree.
#
# Uso (da raiz do worktree):
#   .\scripts\build-installer.ps1                  # build do web + jar + instalador .exe
#   .\scripts\build-installer.ps1 -SkipBuild       # só o jpackage, reaproveitando o jar já gerado
#   .\scripts\build-installer.ps1 -Type app-image  # pasta com Watersong.exe, sem instalador (não precisa do WiX)
#
# Regras (CLAUDE.md, "Limite de pastas"):
#   - Tudo acontece dentro de C:\Users\francisco\Desktop\workspace. O WiX 3.14 portátil fica em workspace\.tools\wix314
#     (autorizado pelo Francisco) e entra no PATH SÓ deste processo.
#   - O script NÃO instala nem executa o .exe gerado. Quem instala é o Francisco, pelo roteiro do QA.
#
# Convenção com o apps/api (tarefa 6): o `mvnw package` empacota o build de apps/web (apps/web/dist) dentro do jar.
# No app instalado, o jar recebe -Dwatersong.installed=true e -Dwatersong.fake-system=false
# (registro, seletor nativo e bandeja reais; dados em %LOCALAPPDATA%\Watersong).

[CmdletBinding()]
param(
    [ValidateSet('exe', 'app-image')]
    [string]$Type = 'exe',
    [string]$AppVersion = '2.0.0',
    [switch]$SkipBuild
)

# 'Continue': no PowerShell 5.1, avisos que npm/mvn escrevem no stderr virariam erro fatal.
# Cada comando externo é conferido pelo $LASTEXITCODE.
$ErrorActionPreference = 'Continue'
$W = 'C:\Users\francisco\Desktop\workspace'
$Root = Split-Path -Parent $PSScriptRoot

if (-not $Root.StartsWith($W, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Este worktree ($Root) está fora do workspace. Parando."
}

Push-Location $Root
try {
    . (Join-Path $PSScriptRoot 'dev-env.ps1')

    $Api = Join-Path $Root 'apps\api'
    $Web = Join-Path $Root 'apps\web'
    $Dist = Join-Path $Root 'dist'
    $InDir = Join-Path $Dist 'input'
    $JpTemp = Join-Path $W '.cache\jpackage'

    # 1. Build do front e do jar
    if (-not $SkipBuild) {
        Write-Host '==> Build do apps/web'
        Push-Location $Web
        try {
            npm ci --no-audit --no-fund
            if ($LASTEXITCODE -ne 0) { throw 'npm ci falhou' }
            npm run build
            if ($LASTEXITCODE -ne 0) { throw 'npm run build falhou' }
        } finally { Pop-Location }

        Write-Host '==> Build do apps/api (sem testes; os testes rodam antes do merge em main)'
        Push-Location $Api
        try {
            # -Pweb embute apps/web/dist em BOOT-INF/classes/static (sem ele o app abre com 404)
            .\mvnw.cmd -q -Pweb -DskipTests clean package
            if ($LASTEXITCODE -ne 0) { throw 'mvnw package falhou' }
        } finally { Pop-Location }
    }

    $Jar = Get-ChildItem (Join-Path $Api 'target') -Filter 'watersong-api-*.jar' |
        Where-Object { $_.Name -notmatch 'sources|javadoc|plain' } |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $Jar) { throw 'Jar não encontrado em apps\api\target. Rode sem -SkipBuild.' }

    # Trava: o jar precisa trazer a tela, senão o app instalado só mostra um 404.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($Jar.FullName)
    try { $hasIndex = [bool]($zip.Entries | Where-Object { $_.FullName -eq 'BOOT-INF/classes/static/index.html' }) }
    finally { $zip.Dispose() }
    if (-not $hasIndex) { throw "O jar $($Jar.Name) não tem static/index.html (build do apps/web). Rode sem -SkipBuild." }

    # 2. Pasta de entrada do jpackage (só o jar)
    if (Test-Path $InDir) { Remove-Item -Recurse -Force $InDir }
    New-Item -ItemType Directory -Force $InDir, $JpTemp | Out-Null
    Copy-Item $Jar.FullName (Join-Path $InDir 'watersong.jar')

    # 3. WiX portátil só neste processo (necessário para -Type exe)
    if ($Type -eq 'exe') {
        $Wix = Join-Path $W '.tools\wix314'
        if (-not (Test-Path (Join-Path $Wix 'candle.exe'))) {
            throw "WiX não encontrado em $Wix. Peça ao Tech Lead; não instale nada no sistema."
        }
        $env:PATH = "$Wix;$env:PATH"
    }

    # 4. jpackage
    $Name = 'Watersong'
    $Out = Join-Path $Dist $Type
    if (Test-Path $Out) { Remove-Item -Recurse -Force $Out }
    if (Test-Path (Join-Path $JpTemp 'work')) { Remove-Item -Recurse -Force (Join-Path $JpTemp 'work') }

    $Modules = @(
        'java.base', 'java.desktop', 'java.instrument', 'java.logging', 'java.management', 'java.naming',
        'java.net.http', 'java.prefs', 'java.rmi', 'java.scripting', 'java.security.jgss', 'java.sql',
        'java.transaction.xa', 'java.xml', 'jdk.charsets', 'jdk.crypto.ec', 'jdk.localedata',
        'jdk.management', 'jdk.unsupported', 'jdk.zipfs'
    ) -join ','

    $JpArgs = @(
        '--type', $Type,
        '--name', $Name,
        '--app-version', $AppVersion,
        '--vendor', 'Watersong',
        '--description', 'Player de músicas da biblioteca local',
        '--input', $InDir,
        '--main-jar', 'watersong.jar',
        '--add-modules', $Modules,
        '--java-options', '-Dwatersong.installed=true',
        '--java-options', '-Dwatersong.fake-system=false',
        '--java-options', '-Xmx512m',
        '--java-options', '-Dfile.encoding=UTF-8',
        '--dest', $Out,
        '--temp', (Join-Path $JpTemp 'work')
    )

    $Icon = Join-Path $PSScriptRoot 'installer\watersong.ico'
    if (Test-Path $Icon) { $JpArgs += @('--icon', $Icon) }

    if ($Type -eq 'exe') {
        $JpArgs += @(
            '--win-per-user-install',            # sem admin
            '--win-menu', '--win-menu-group', $Name,
            '--win-shortcut',
            '--win-upgrade-uuid', '75e29f0b-113c-4a23-a710-9d3c0ec9efc6'  # fixo: permite atualizar por cima
        )
    }

    Write-Host "==> jpackage ($Type)"
    & jpackage @JpArgs
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $Out) -or -not (Get-ChildItem $Out)) {
        throw "jpackage falhou (código $LASTEXITCODE); nada foi gerado em $Out"
    }

    Write-Host ''
    Write-Host "Pronto: $Out"
    Get-ChildItem $Out | Select-Object Name, Length | Format-Table -AutoSize
    Write-Host 'Não execute o instalador aqui. Quem instala e testa é o Francisco, pelo roteiro do QA.'
}
finally {
    Pop-Location
}
