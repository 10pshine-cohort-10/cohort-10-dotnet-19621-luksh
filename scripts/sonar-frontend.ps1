param(
    [string]$HostUrl = "http://localhost:9000"
)

if (-not $env:SONAR_TOKEN) {
    throw "Set the SONAR_TOKEN environment variable first."
}

$root = Split-Path -Parent $PSScriptRoot
Push-Location (Join-Path $root "frontend")

try {
    npx vitest run --coverage --coverage.reporter=text --coverage.reporter=lcov
    if ($LASTEXITCODE -ne 0) {
        throw "Frontend tests failed. Fix them before scanning."
    }

    npx @sonar/scan "-Dsonar.host.url=$HostUrl" "-Dsonar.token=$env:SONAR_TOKEN"

    if ($LASTEXITCODE -ne 0) {
        throw "Frontend SonarQube scan failed."
    }
}
finally {
    Pop-Location
}
