# Stops the REA Chat server started by Launch-REAChat.ps1 (port 4230).
Get-NetTCPConnection -LocalPort 4230 -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
