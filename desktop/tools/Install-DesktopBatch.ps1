[CmdletBinding()]
param([string]$HermesHome)

$ErrorActionPreference = 'Stop'
if (!$HermesHome) { $HermesHome = $env:HERMES_HOME }
if (!$HermesHome) { $HermesHome = Join-Path $env:LOCALAPPDATA 'hermes' }
if (!(Test-Path -LiteralPath $HermesHome -PathType Container)) {
    throw "Hermes Home was not found at $HermesHome. Pass the Desktop data directory with -HermesHome."
}
$source = Join-Path $PSScriptRoot 'bae554-bird-batch/plugin.js'
$target = Join-Path $HermesHome 'desktop-plugins/bae554-bird-batch'
New-Item -Path $target -ItemType Directory -Force | Out-Null
$file = Join-Path $target 'plugin.js'
if (Test-Path -LiteralPath $file) {
    if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $file).Hash) {
        throw "An existing plugin differs at $file. Move it aside before installing this copy."
    }
} else {
    Copy-Item -LiteralPath $source -Destination $file
}
Write-Host 'Installed BAE554 bird batch. Enable it in Hermes Desktop under Capabilities > Plugins.'
