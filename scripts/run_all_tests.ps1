<#
.SYNOPSIS
    Executa a suíte completa de qualidade do Tasktion 2.0 (4 camadas + Smoke Check).

.DESCRIPTION
    Valida a configuração Docker Compose, executa todos os testes do Backend
    (unitários, integração em PostgreSQL 15 e jornada E2E com cobertura >= 85%
    e zero DeprecationWarnings), executa lint (oxlint), testes Vitest com
    cobertura >= 80% e build de produção do Frontend, e realiza um Smoke Check
    no endpoint /health.

.PARAMETER UseDockerFrontend
    Executa lint, testes e build do frontend dentro do container tasktion_frontend.

.PARAMETER SkipBackend
    Pula a execucao dos testes Pytest no container tasktion_backend.

.PARAMETER SkipSmoke
    Pula o Smoke Check HTTP em http://localhost:8000/health.

.EXAMPLE
    .\scripts\run_all_tests.ps1
    .\scripts\run_all_tests.ps1 -UseDockerFrontend
    .\scripts\run_all_tests.ps1 -SkipBackend -SkipSmoke
#>
[CmdletBinding()]
param(
    [switch]$UseDockerFrontend,
    [switch]$SkipBackend,
    [switch]$SkipSmoke
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $RepoRoot "frontend"
$StartTime = Get-Date

function Invoke-Step {
    param(
        [Parameter(Mandatory = $true)][string]$Title,
        [Parameter(Mandatory = $true)][scriptblock]$Action
    )

    Write-Host ""
    Write-Host "==================================================================" -ForegroundColor Cyan
    Write-Host " $Title" -ForegroundColor Cyan
    Write-Host "==================================================================" -ForegroundColor Cyan

    $global:LASTEXITCODE = 0
    & $Action
    if ($LASTEXITCODE -ne 0) {
        Write-Host ""
        Write-Host "[FALHA] Etapa interrompida com exit code $LASTEXITCODE : $Title" -ForegroundColor Red
        exit $LASTEXITCODE
    }
    Write-Host "[OK] $Title" -ForegroundColor Green
}

Push-Location $RepoRoot
try {
    Invoke-Step -Title "[1/6] Validacao de configuracao Docker Compose" -Action {
        docker compose config --quiet
    }

    if (-not $SkipBackend) {
        Invoke-Step -Title "[2/6] Backend Pytest (Unit + Integration + E2E | Cobertura >= 85% | 0 Deprecations)" -Action {
            $runningServices = docker compose ps --status running --services
            if ($LASTEXITCODE -ne 0) {
                Write-Host "Docker daemon indisponivel. Inicie o Docker Desktop e execute: docker compose up -d" -ForegroundColor Yellow
                return
            }
            if (-not ($runningServices -contains "backend")) {
                Write-Host "O servico 'backend' nao esta em execucao. Suba a stack com: docker compose up -d" -ForegroundColor Yellow
                $global:LASTEXITCODE = 1
                return
            }
            docker compose exec -T backend pytest --cov=app --cov-report=term-missing --cov-fail-under=85 -W error::DeprecationWarning
        }
    } else {
        Write-Host ""
        Write-Host "[PULADO] [2/6] Backend Pytest (-SkipBackend informado)." -ForegroundColor Yellow
    }

    Invoke-Step -Title "[3/6] Frontend Lint (oxlint — 0 erros)" -Action {
        if ($UseDockerFrontend) {
            docker compose exec -T frontend npm run lint
        } else {
            Push-Location $FrontendDir
            try {
                npm run lint
            } finally {
                Pop-Location
            }
        }
    }

    Invoke-Step -Title "[4/6] Frontend Vitest + Cobertura v8 (>= 80% linhas)" -Action {
        if ($UseDockerFrontend) {
            docker compose exec -T frontend npm run test:coverage
        } else {
            Push-Location $FrontendDir
            try {
                npm run test:coverage
            } finally {
                Pop-Location
            }
        }
    }

    Invoke-Step -Title "[5/6] Frontend Build de Producao (Vite)" -Action {
        if ($UseDockerFrontend) {
            docker compose exec -T frontend npm run build
        } else {
            Push-Location $FrontendDir
            try {
                npm run build
            } finally {
                Pop-Location
            }
        }
    }

    if (-not $SkipSmoke) {
        Invoke-Step -Title "[6/6] Smoke Check ao Vivo (GET http://localhost:8000/health)" -Action {
            $health = Invoke-RestMethod -Uri "http://localhost:8000/health" -Method Get -TimeoutSec 5
            if ($health.status -ne "ok" -or $health.database -ne "connected") {
                Write-Host "Resposta inesperada de /health: $($health | ConvertTo-Json -Compress)" -ForegroundColor Red
                $global:LASTEXITCODE = 1
                return
            }
            Write-Host "API saudavel: status=$($health.status) | database=$($health.database)" -ForegroundColor Gray
            $global:LASTEXITCODE = 0
        }
    } else {
        Write-Host ""
        Write-Host "[PULADO] [6/6] Smoke Check ao Vivo (-SkipSmoke informado)." -ForegroundColor Yellow
    }

    $Elapsed = (Get-Date) - $StartTime
    Write-Host ""
    Write-Host "==================================================================" -ForegroundColor Green
    Write-Host (" SUITE COMPLETA APROVADA COM SUCESSO em {0:mm\:ss}!" -f $Elapsed) -ForegroundColor Green
    Write-Host "==================================================================" -ForegroundColor Green
    exit 0
} finally {
    Pop-Location
}
