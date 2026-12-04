# ==========================================================
# Learn AI — Generate .env.production from .env.local for VPS
# Usage (PowerShell in c:\xampp\htdocs\lophoc):
#   .\deploy\scripts\prepare-vps-env.ps1 -AppUrl "https://learnai.yourdomain.com"
# ==========================================================

param(
  [Parameter(Mandatory = $true)]
  [string]$AppUrl,

  [string]$GeminiApiKey = ""
)

$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$LocalEnvPath = Join-Path $ProjectRoot ".env.local"
$OutEnvPath = Join-Path $ProjectRoot ".env.production"

if (-not (Test-Path $LocalEnvPath)) {
  Write-Error "Khong tim thay file .env.local tai $LocalEnvPath"
  exit 1
}

$envMap = @{}
Get-Content $LocalEnvPath | ForEach-Object {
  $line = $_.Trim()
  if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
    $idx = $line.IndexOf("=")
    $k = $line.Substring(0, $idx).Trim()
    $v = $line.Substring($idx + 1).Trim()
    $envMap[$k] = $v
  }
}

$supabaseUrl = $envMap["NEXT_PUBLIC_SUPABASE_URL"]
$supabaseAnon = if ($envMap["NEXT_PUBLIC_SUPABASE_ANON_KEY"]) { $envMap["NEXT_PUBLIC_SUPABASE_ANON_KEY"] } else { $envMap["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] }
$gradingSecret = $envMap["GRADING_ENGINE_SECRET"]
$geminiKey = if ($GeminiApiKey) { $GeminiApiKey } elseif ($envMap["GEMINI_API_KEY"]) { $envMap["GEMINI_API_KEY"] } else { "" }

$cleanUrl = $AppUrl.TrimEnd("/")

$content = @"
# Auto-generated for Learn AI VPS Production
NEXT_PUBLIC_SUPABASE_URL=$supabaseUrl
NEXT_PUBLIC_SUPABASE_ANON_KEY=$supabaseAnon
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$supabaseAnon
GRADING_ENGINE_SECRET=$gradingSecret
GEMINI_API_KEY=$geminiKey
NEXT_PUBLIC_APP_URL=$cleanUrl
NEXT_PUBLIC_ALLOW_PUBLIC_SIGNUP=false
"@

Set-Content -Path $OutEnvPath -Value $content -Encoding UTF8
Write-Host "Da tao file $OutEnvPath thanh cong! (File nay da duoc .gitignore chan, khong bi day len GitHub)." -ForegroundColor Green
Write-Host "Buoc tiep theo: copy file .env.production len thu muc /opt/learn-ai/ tren VPS bang lenh scp." -ForegroundColor Cyan
