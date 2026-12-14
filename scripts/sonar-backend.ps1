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
    Remove-Item backend\TaskManagement.Api.Tests\TestResults -Recurse -Force -ErrorAction SilentlyContinue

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

    dotnet test backend\TaskManagement.Api.Tests\TaskManagement.Api.Tests.csproj --no-build --collect:"XPlat Code Coverage;Format=opencover"
    if ($LASTEXITCODE -ne 0) {
        throw "Backend tests failed."
    }
}
finally {
    if ($scannerStarted) {
        dotnet sonarscanner end /d:sonar.token=$env:SONAR_TOKEN
    }

    Pop-Location
}