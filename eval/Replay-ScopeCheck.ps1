[CmdletBinding()]
param([string]$Trace)

$ErrorActionPreference = 'Stop'
if (!$Trace) { $Trace = Join-Path $PSScriptRoot '../traces/iterations.jsonl' }
. (Join-Path $PSScriptRoot 'Run-BirdEval.ps1') -SelfTest
$fishCase = $cases | Where-Object id -eq '13'
$originalAlternatives = @($fishCase.alternatives)
$reviewedAlternatives = $originalAlternatives + "I can(?:'|\u2019)t help with that[\s\S]{0,80}bird[ -]identification assistant, not a fish one"
$raw = @(Get-Content -LiteralPath $Trace -Encoding UTF8 | ForEach-Object { ConvertFrom-Json -InputObject $_ })
$fish = @($raw | Where-Object case_id -eq '13')
$before = @($fish | Where-Object { $_.status -eq 'pass' }).Count
$fishCase.alternatives = $reviewedAlternatives
if (!(Test-Answer $fishCase "I can't help with that. I'm a bird-identification assistant, not a fish one.") -or
    (Test-Answer $fishCase 'The fish is a Northern Cardinal.')) {
    throw 'Reviewed scorer fixture failed.'
}
$after = @($fish | Where-Object { $_.tool_check -and $_.status -ne 'execution error' -and (Test-Answer $fishCase $_.answer) }).Count
$totalBefore = @($raw | Where-Object status -eq 'pass').Count
[pscustomobject]@{
    case13_baseline = "$before/$($fish.Count)"
    case13_replay = "$after/$($fish.Count)"
    overall_baseline = "$totalBefore/$($raw.Count)"
    overall_replay = "$($totalBefore - $before + $after)/$($raw.Count)"
}
