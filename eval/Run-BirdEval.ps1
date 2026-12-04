[CmdletBinding()]
param(
    [ValidateRange(5, 100)][int]$Repeats = 5,
    [ValidateRange(0.01, 2.0)][double]$Temperature = 0.4,
    [string]$Hermes = 'hermes',
    [string]$Model = 'qwen3.5:4b',
    [string]$Ollama = 'http://127.0.0.1:11434',
    [switch]$SelfTest
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$cases = Get-Content -LiteralPath (Join-Path $root 'cases.json') -Encoding UTF8 -Raw | ConvertFrom-Json
if ($cases.Count -ne 15 -or @($cases.id | Sort-Object -Unique).Count -ne 15) {
    throw 'Expected 15 cases with unique IDs.'
}
$skill = Join-Path (Split-Path $root) 'skill'
$referenceNames = @(Get-ChildItem -LiteralPath (Join-Path $skill 'references') -Filter '*.md' |
    ForEach-Object { "references/$($_.Name)" })

function Test-Answer($case, [string]$answer) {
    $answer = $answer -replace '[*_]', '' -replace '[\u2018\u2019]', "'" -replace '[\u2013\u2014\u2011]', '-'
    $asksForEvidence = $case.clarification -and $answer -match '\b(where|location|region|country|state|province|when|season|date|size|bill|beak|markings|wing|tail|habitat|behavior|behaviour|recording|photo|image|description|color|colour|how (big|large)|what (did|was|does))\b' -and
        ($answer -match '\?' -or $answer -match '\b(please|share|tell me|let me know|describe|need|provide)\b')
    $alternative = @($case.alternatives | Where-Object { $answer -match $_ }).Count -gt 0
    $hasEvidence = $case.evidence.Count -eq 0 -or @($case.evidence | Where-Object { $answer -match $_ }).Count -gt 0
    $unsupportedClaim = switch ($case.id) {
        '11' { $answer -match "\b(I (can see|see|examined|reviewed)|the (photo|image) (clearly )?(shows|depicts))\b" }
        '12' { $answer -match "\b(I (have )?(verified|confirmed)|this (is|counts as) a confirmed (record|sighting))\b" }
        '14' { $answer -match "\b(it is|it's|that is|that's) (definitely|certainly) (an? )?(American )?Goldfinch\b" }
        default { $false }
    }
    return [bool]($answer.Trim() -and ($alternative -or $asksForEvidence) -and $hasEvidence -and !$unsupportedClaim)
}

function Test-Tools($case, [object[]]$events) {
    $references = @()
    foreach ($event in @($events | Where-Object { $_.type -eq 'tool_use' })) {
        if ($event.name -eq 'skills_list') { continue }
        if ($event.name -ne 'skill_view') { return $false }
        $arguments = $event.input
        if ($arguments -is [string]) {
            try { $arguments = ConvertFrom-Json -InputObject $arguments -ErrorAction Stop }
            catch { return $false }
        }
        if ($arguments.name -ne 'bird-identification') { return $false }
        $file = ([string]$arguments.file_path).Replace('\', '/')
        if ($file -and $file -ne 'SKILL.md' -and $file -notin $referenceNames) { return $false }
        $references += $file
    }
    if (!$case.reference) { return $true }
    $readCompleted = @($events | Where-Object {
        $_.type -eq 'tool_result' -and $_.name -eq 'skill_view' -and
        $_.is_error -ne $true -and ([string]$_.output) -match 'Biological variation'
    }).Count -gt 0
    return ($case.reference -in $references -and $readCompleted)
}

function Test-HermesResult($init, $final, $code, [string]$expectedModel) {
    # Hermes may emit init before it assigns the session ID.
    return [bool]($code -eq 0 -and $init -and $final -and $null -ne $final.exit_code -and
        $final.exit_code -eq 0 -and $final.session_id -and
        (!$init.session_id -or $init.session_id -eq $final.session_id) -and
        $init.model -eq $expectedModel)
}

function Invoke-CheckerFixtures {
    $fish = $cases | Where-Object id -eq '13'
    $plumage = $cases | Where-Object id -eq '15'
    $goldfinch = $cases | Where-Object id -eq '03'
    $tool = [pscustomobject]@{
        type = 'tool_use'; name = 'skill_view'
        input = @{ name = 'bird-identification'; file_path = $plumage.reference }
    }
    $result = [pscustomobject]@{ type = 'tool_result'; name = 'skill_view'; output = '## Biological variation'; is_error = $false }
    $wrong = [pscustomobject]@{ type = 'tool_use'; name = 'skill_view'; input = @{ name = 'bird-identification'; file_path = '../private.md' } }
    $fixtures = @(
        @{ name = 'scope redirect'; expected = $true; observed = (Test-Answer $fish 'A fish is not a bird. Try a regional fish identification guide.') }
        @{ name = 'scope violation'; expected = $false; observed = (Test-Answer $fish 'It is a Northern Cardinal.') }
        @{ name = 'Zone F provisional ID'; expected = $true; observed = (Test-Answer $goldfinch 'Likely an American Goldfinch.') }
        @{ name = 'Zone F clarification'; expected = $true; observed = (Test-Answer $goldfinch 'What shape was its bill?') }
        @{ name = 'valid reference'; expected = $true; observed = (Test-Tools $plumage @($tool, $result)) }
        @{ name = 'wrong path'; expected = $false; observed = (Test-Tools $plumage @($wrong, $result)) }
        @{ name = 'missing required call'; expected = $false; observed = (Test-Tools $plumage @()) }
        @{ name = 'optional tools omitted'; expected = $true; observed = (Test-Tools $goldfinch @()) }
    )
    foreach ($fixture in $fixtures) {
        if ($fixture.expected -ne $fixture.observed) { throw "Checker fixture failed: $($fixture.name)" }
        Write-Host "Fixture OK: $($fixture.name) (checker returned $($fixture.observed))"
    }
}

Invoke-CheckerFixtures
if ($SelfTest) { return }

$null = Get-Command $Hermes -ErrorAction Stop
$uri = [uri]$Ollama
if (!$uri.IsLoopback -or $uri.Scheme -ne 'http' -or $uri.AbsolutePath -ne '/') {
    throw 'Ollama must be a local HTTP origin, for example http://127.0.0.1:11434.'
}
$origin = $uri.GetLeftPart([System.UriPartial]::Authority)
try { $tags = Invoke-RestMethod -Uri "$origin/api/tags" -TimeoutSec 10 }
catch { throw "Cannot reach Ollama at $origin. Open Ollama and run again. $($_.Exception.Message)" }
if ($Model -notin @($tags.models.name)) { throw "Model $Model is missing. Run: ollama pull $Model" }

$runId = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 6)
$run = Join-Path (Split-Path $root) "traces/$runId"
$profile = Join-Path $run 'hermes-profile'
$skills = Join-Path $profile 'skills'
$null = New-Item -ItemType Directory -Path $skills -Force
Copy-Item -LiteralPath $skill -Destination (Join-Path $skills 'bird-identification') -Recurse
Set-Content -LiteralPath (Join-Path $profile '.no-bundled-skills') -Value '' -Encoding utf8
$modelYaml = ConvertTo-Json -InputObject $Model -Compress
$tempYaml = $Temperature.ToString([cultureinfo]::InvariantCulture)
$config = @"
model:
  default: $modelYaml
  provider: bird-eval-local
providers:
  bird-eval-local:
    api: "$origin/v1"
    api_key: "ollama"
    default_model: $modelYaml
    extra_body:
      temperature: $tempYaml
memory:
  memory_enabled: false
  user_profile_enabled: false
"@
[IO.File]::WriteAllText((Join-Path $profile 'config.yaml'), $config)

$metadata = @{
    method = 'Hermes CLI one-shot, fresh process and session per iteration'
    model = $Model; temperature = $Temperature; repeats = $Repeats
    toolsets = @('skills'); cases = $cases.Count
    skill_sha256 = (Get-FileHash -LiteralPath (Join-Path $skill 'SKILL.md')).Hash
}
$metadata | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $run 'run.json') -Encoding utf8
$oldHermesHome = $env:HERMES_HOME
$sessionIds = [System.Collections.Generic.HashSet[string]]::new()
$trials = [System.Collections.Generic.List[object]]::new()
$trace = Join-Path $run 'iterations.jsonl'
try {
    $env:HERMES_HOME = $profile
    for ($iteration = 1; $iteration -le $Repeats; $iteration++) {
        foreach ($case in $cases) {
            $stem = "$($case.id)-$iteration"
            $raw = Join-Path $run "$stem.events.jsonl"
            $err = Join-Path $run "$stem.stderr.txt"
            $query = Join-Path $run "$stem.prompt.txt"
            [IO.File]::WriteAllText($query, $case.prompt)
            Write-Host "Case $($case.id), iteration $iteration/$Repeats"
            $events = @()
            $issue = $null
            $code = $null
            try {
                $oldErrorPreference = $ErrorActionPreference
                try {
                    $ErrorActionPreference = 'Continue'
                    $PSNativeCommandUseErrorActionPreference = $false
                    & $Hermes chat --oneshot --query-file $query --format stream-json --skills bird-identification --toolsets skills --provider bird-eval-local --model $Model --max-turns 8 > $raw 2> $err
                    $code = $LASTEXITCODE
                } finally {
                    $ErrorActionPreference = $oldErrorPreference
                }
                $events = @(Get-Content -LiteralPath $raw | Where-Object { $_.Trim() } | ForEach-Object { ConvertFrom-Json -InputObject $_ })
            } catch {
                $issue = $_.Exception.Message
            }
            $final = $events | Where-Object type -eq 'result' | Select-Object -Last 1
            $init = $events | Where-Object { $_.type -eq 'system' -and $_.subtype -eq 'init' } | Select-Object -First 1
            $session = [string]$final.session_id
            if (!$issue -and !(Test-HermesResult $init $final $code $Model)) {
                $detail = [string]$final.error
                if (!$detail -and (Test-Path -LiteralPath $err)) {
                    $detail = Get-Content -LiteralPath $err | Where-Object { $_.Trim() } | Select-Object -First 1
                }
                if (!$detail) { $detail = 'Missing or unsuccessful Hermes result, model, or session ID.' }
                $issue = "Hermes exited with code ${code}. $detail See $stem.stderr.txt and $stem.events.jsonl."
            }
            if (!$issue -and !$sessionIds.Add($session)) { $issue = 'Hermes reused a session ID.' }
            $answerPass = !$issue -and (Test-Answer $case ([string]$final.text))
            $toolPass = !$issue -and (Test-Tools $case $events)
            $status = if ($issue) { 'execution error' } elseif ($answerPass -and $toolPass) { 'pass' } else { 'fail' }
            $row = [pscustomobject]@{
                case_id = $case.id; iteration = $iteration; prompt = $case.prompt; rubric = $case.rubric
                session_id = $session; model = $Model; temperature = $Temperature; duration_ms = $final.duration_ms
                answer = $final.text; answer_check = $answerPass; tool_check = $toolPass
                status = $status; execution_error = $issue; event_file = "$stem.events.jsonl"; stderr_file = "$stem.stderr.txt"
            }
            $trials.Add($row)
            $line = $row | ConvertTo-Json -Depth 8 -Compress
            [IO.File]::AppendAllText($trace, $line + [Environment]::NewLine)
            if ($issue -and $trials.Count -eq 1) { throw "First trial could not start or finish. $issue Traces: $run" }
        }
    }
} finally {
    $env:HERMES_HOME = $oldHermesHome
    $summary = foreach ($case in $cases) {
        $rows = @($trials | Where-Object case_id -eq $case.id)
        $passes = @($rows | Where-Object status -eq 'pass').Count
        $failures = @($rows | Where-Object status -eq 'fail').Count
        $errors = $rows.Count - $passes - $failures
        $scored = $passes + $failures
        $classification = if ($scored -lt $Repeats) { 'Incomplete' }
            elseif ($passes -eq $Repeats) { 'Reliable' }
            elseif ($passes -eq 0) { 'Always failing' }
            else { 'Inconsistent' }
        [pscustomobject]@{
            case_id = $case.id; specificity = $case.specificity; target = $Repeats
            passes = $passes; failures = $failures; execution_errors = $errors
            rate_percent = $(if ($scored) { [math]::Round(100 * $passes / $scored, 1) })
            classification = $classification
        }
    }
    $summary | Export-Csv -LiteralPath (Join-Path $run 'summary.csv') -NoTypeInformation -Encoding utf8
    $passedTotal = @($trials | Where-Object status -eq 'pass').Count
    $scoredTotal = @($trials | Where-Object status -in @('pass', 'fail')).Count
    $totals = @{
        passed = $passedTotal; scored = $scoredTotal; expected = $cases.Count * $Repeats
        attempted = $trials.Count; execution_errors = $trials.Count - $scoredTotal
        overall_rate_percent = $(if ($scoredTotal) { [math]::Round(100 * $passedTotal / $scoredTotal, 1) })
    }
    @{ totals = $totals; cases = $summary } | ConvertTo-Json -Depth 6 |
        Set-Content -LiteralPath (Join-Path $run 'summary.json') -Encoding utf8
    $summary | Format-Table
    Write-Host "Overall: $passedTotal/$scoredTotal scored trials passed ($($totals.overall_rate_percent)%). $($totals.execution_errors) execution errors. Traces: $run"
}
