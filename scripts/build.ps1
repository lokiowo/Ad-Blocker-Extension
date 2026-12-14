$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  node scripts/rules.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Rule build failed' }
  node --test tests/*.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Regression tests failed' }
  $version = (Get-Content -Raw manifest.json | ConvertFrom-Json).version
  $target = 'dist/chromium'
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  $files = 'manifest.json','NOTICE.txt','src','rules'
  Copy-Item -LiteralPath $files -Destination $target -Recurse -Force
  Compress-Archive -LiteralPath $files -DestinationPath "dist/Lean-Blocker-v$version.zip" -Force
} finally { Pop-Location }
