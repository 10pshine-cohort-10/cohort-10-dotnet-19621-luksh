
param(
    [string]$HostUrl = "http://localhost:9000",
    [string]$ProjectKey = "task-management-backend"
)

if (-not $env:SONAR_TOKEN) {
    throw "Set the SONAR_TOKEN environment variable first."
}

$root = Split-Path -Parent $PSScriptRoot
Push-Location $root

$scannerStarted = $false

try {
    $testResults = "backend\TaskManagement.Api.Tests\TestResults"
    $diagnosticLog = "vstest-sonar-backend.log"

    # Remove previous coverage results and diagnostic logs.
    Remove-Item $testResults -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $diagnosticLog -Force -ErrorAction SilentlyContinue

    # Generate OpenCover coverage with diagnostic logging.
    dotnet test backend\TaskManagement.Api.Tests\TaskManagement.Api.Tests.csproj `
        --collect:"XPlat Code Coverage;Format=opencover" `
        --diag:.\$diagnosticLog

    if ($LASTEXITCODE -ne 0) {
        throw "Backend tests failed."
    }

    $coverageFiles = Get-ChildItem $testResults -Recurse -Filter coverage.opencover.xml

    if (-not $coverageFiles) {
        throw "No OpenCover report was generated."
    }

    $validCoverage = $false

    foreach ($file in $coverageFiles) {
        [xml]$report = Get-Content $file.FullName
        $summary = $report.CoverageSession.Summary

        if ([int]$summary.numSequencePoints -gt 0) {
            $validCoverage = $true
            Write-Host "Valid coverage report: $($file.FullName)" -ForegroundColor Green
            $summary | Format-List
        }
    }

    if (-not $validCoverage) {
        throw "Coverage reports are empty. Check $diagnosticLog and its DataCollector log."
    }

    # Start SonarScanner only after valid coverage exists.
    dotnet sonarscanner begin /k:$ProjectKey /d:sonar.host.url=$HostUrl /d:sonar.token=$env:SONAR_TOKEN `
        /d:sonar.exclusions="frontend/**,**/Migrations/**" `
        /d:sonar.coverage.exclusions="**/Migrations/**,**/Program.cs" `
        /d:sonar.cs.opencover.reportsPaths="backend/TaskManagement.Api.Tests/TestResults/**/coverage.opencover.xml"

    if ($LASTEXITCODE -ne 0) {
        throw "SonarScanner begin failed."
    }

    $scannerStarted = $true

    dotnet build backend\TaskManagement.slnx --no-incremental

    if ($LASTEXITCODE -ne 0) {
        throw "Backend build failed."
    }
}
finally {
    try {
        if ($scannerStarted) {
            dotnet sonarscanner end /d:sonar.token=$env:SONAR_TOKEN

            if ($LASTEXITCODE -ne 0) {
                throw "SonarScanner end failed."
            }
        }
    }
    finally {
        Pop-Location
    }
}
