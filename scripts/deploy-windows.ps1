param(
    [string]$EnvFile,
    [string]$QuickTunnelContainer,
    [string]$LogPath
)

$ErrorActionPreference = 'Stop'
$repository = Split-Path -Parent $PSScriptRoot
if (!$EnvFile) { $EnvFile = Join-Path $repository '.env' }
$EnvFile = (Resolve-Path -LiteralPath $EnvFile).Path

function Invoke-Checked([string]$executable, [string[]]$arguments) {
    & $executable @arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$executable falhou (codigo $LASTEXITCODE)."
    }
}

function Start-DockerIfNeeded {
    $savedPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
        $dockerReady = $LASTEXITCODE -eq 0
    } finally {
        $ErrorActionPreference = $savedPreference
    }
    if (!$dockerReady) { Invoke-Checked docker @('desktop', 'start', '--timeout', '120') }
}

function Wait-ForRadar {
    for ($attempt = 0; $attempt -lt 20; $attempt++) {
        try {
            $reply = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/session' -TimeoutSec 3
            if ($reply.PSObject.Properties['user']) { return }
        } catch {
            # The web server may still be starting.
        }
        Start-Sleep -Seconds 1
    }
    throw 'A API do Radar nao respondeu.'
}

Set-Location -LiteralPath $repository
if ($LogPath) { Start-Transcript -Path $LogPath -Append | Out-Null }
$lock = $null
$compose = @('compose', '--env-file', $EnvFile)
try {
    try {
        $lock = [IO.File]::Open((Join-Path $repository '.git\radar-deploy.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch [IO.IOException] {
        Write-Output 'Ja existe uma publicacao em andamento ou o clone nao esta acessivel.'
        return
    }
    if (Invoke-Checked git @('status', '--porcelain')) { throw 'Use um clone dedicado e sem alteracoes locais.' }

    # A scheduled deployment must never wait for a credentials prompt.
    $env:GIT_TERMINAL_PROMPT = '0'
    $env:GCM_INTERACTIVE = 'Never'
    Invoke-Checked git @('fetch', '--no-tags', 'origin', 'refs/heads/main')
    $target = Invoke-Checked git @('rev-parse', 'FETCH_HEAD')
    $checkout = Invoke-Checked git @('rev-parse', 'HEAD')

    Start-DockerIfNeeded

    if ($QuickTunnelContainer) {
        $savedPreference = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            $tunnelLog = & docker logs $QuickTunnelContainer 2>&1 | Out-String
        } finally {
            $ErrorActionPreference = $savedPreference
        }
        $urls = [regex]::Matches($tunnelLog, 'https://[a-z0-9-]+\.trycloudflare\.com')
        if ($urls.Count) {
            $env:RADAR_BASE_URL = $urls[$urls.Count - 1].Value
            $env:RADAR_SECURE_COOKIE = '1'
        }
    }

    $running = Invoke-Checked docker @('ps', '-q', '--filter', 'name=^/radar_oportunidades$')
    $previousImage = $null
    $previousRevision = $null
    if ($running) {
        $previousImage = Invoke-Checked docker @('inspect', '--format', '{{.Image}}', $running)
        $labels = Invoke-Checked docker @('inspect', '--format', '{{json .Config.Labels}}', $running) | ConvertFrom-Json
        $previousRevision = $labels.'org.opencontainers.image.revision'
        $previousSettings = Invoke-Checked docker @('inspect', '--format', '{{range .Config.Env}}{{println .}}{{end}}', $running)
        $sameUrl = !$QuickTunnelContainer -or !$env:RADAR_BASE_URL -or
            ($previousSettings -contains "RADAR_BASE_URL=$env:RADAR_BASE_URL" -and $previousSettings -contains 'RADAR_SECURE_COOKIE=1')
        if ($previousRevision -eq $target -and $sameUrl) {
            Write-Output "Radar em dia com origin/main ($target)."
            return
        }
    }

    Invoke-Checked git @('checkout', '--detach', $target)
    $env:RADAR_REVISION = $target
    if ($previousRevision -ne $target) {
        Invoke-Checked docker ($compose + @('build', 'app'))
    }

    try {
        Invoke-Checked docker ($compose + @('up', '-d', '--no-build', 'app', 'mail'))
        Wait-ForRadar
        Write-Output "Radar publicado com origin/main ($target)."
    } catch {
        if ($previousImage) {
            Write-Warning 'A nova versao falhou. Restaurando a imagem anterior.'
            $rollback = if ($previousRevision -match '^[a-f0-9]{40}$') { $previousRevision } else { $checkout }
            Invoke-Checked git @('checkout', '--detach', $rollback)
            $env:RADAR_REVISION = if ($previousRevision -match '^[a-f0-9]{40}$') { $previousRevision } else { 'local' }
            Invoke-Checked docker @('tag', $previousImage, 'radar_oportunidades')
            Invoke-Checked docker ($compose + @('up', '-d', '--no-build', 'app', 'mail'))
            Wait-ForRadar
        }
        throw
    }
} finally {
    if ($lock) { $lock.Dispose() }
    if ($LogPath) { Stop-Transcript | Out-Null }
}
