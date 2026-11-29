# Start ngrok tunnels and update env files with the new URLs.
# Usage: .\dev-ngrok.ps1

$rootDir = $PSScriptRoot

Write-Host "Starting ngrok tunnels (backend:3000 + frontend:5173)..."
$ngrokProc = Start-Process -FilePath "ngrok" `
    -ArgumentList "start", "--all", "--config", "$rootDir\ngrok.yml" `
    -PassThru -NoNewWindow

# Wait for ngrok to be ready
$maxRetries = 20
$retries = 0
$tunnels = $null
while ($retries -lt $maxRetries) {
    Start-Sleep -Seconds 1
    try {
        $resp = Invoke-RestMethod -Uri "http://127.0.0.1:4040/api/tunnels" -ErrorAction Stop
        if ($resp.tunnels.Count -ge 2) {
            $tunnels = $resp.tunnels
            break
        }
    } catch {}
    $retries++
}

if (-not $tunnels) {
    Write-Host "ERROR: ngrok did not start in time. Is ngrok installed and authenticated?" -ForegroundColor Red
    Stop-Process -Id $ngrokProc.Id -Force
    exit 1
}

# Extract URLs
$backendUrl = ($tunnels | Where-Object { $_.name -eq "backend" }).public_url
$frontendUrl = ($tunnels | Where-Object { $_.name -eq "frontend" }).public_url

Write-Host ""
Write-Host "Tunnels active:" -ForegroundColor Green
Write-Host "  Backend  -> $backendUrl" -ForegroundColor Cyan
Write-Host "  Frontend -> $frontendUrl" -ForegroundColor Cyan
Write-Host ""

# Update frontend/.env.local
$envLocalPath = "$rootDir\frontend\.env.local"
$envContent = Get-Content $envLocalPath -Raw

$envContent = $envContent -replace 'VITE_API_URL=.*', "VITE_API_URL=$backendUrl/api/v1"
$envContent = $envContent -replace 'VITE_SOCKET_URL=.*', "VITE_SOCKET_URL=$backendUrl"
$envContent = $envContent -replace 'VITE_BACKEND_TARGET=.*', "VITE_BACKEND_TARGET=$backendUrl"

Set-Content -Path $envLocalPath -Value $envContent.TrimEnd()
Write-Host "Updated frontend/.env.local" -ForegroundColor Yellow

# Update backend/.env CLIENT_URL
$backendEnvPath = "$rootDir\backend\.env"
$backendEnv = Get-Content $backendEnvPath -Raw
# Replace only the ngrok part of CLIENT_URL, keeping localhost entries
$backendEnv = $backendEnv -replace 'CLIENT_URL=.*', "CLIENT_URL=http://localhost:5173,http://localhost:5174,$frontendUrl"
Set-Content -Path $backendEnvPath -Value $backendEnv.TrimEnd()
Write-Host "Updated backend/.env CLIENT_URL" -ForegroundColor Yellow

Write-Host ""
Write-Host "Done! Now start your servers in separate terminals:" -ForegroundColor Green
Write-Host "  Backend:  cd backend && npm run dev" -ForegroundColor White
Write-Host "  Frontend: cd frontend && npm run dev" -ForegroundColor White
Write-Host ""
Write-Host "Share this frontend URL: $frontendUrl" -ForegroundColor Magenta
Write-Host ""
Write-Host "Press Ctrl+C to stop ngrok..." -ForegroundColor Gray
Wait-Process -Id $ngrokProc.Id
