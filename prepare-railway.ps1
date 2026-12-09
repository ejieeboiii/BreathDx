$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$stageRoot = Join-Path $projectRoot 'tmp/railway-upload'
New-Item -ItemType Directory -Force -Path $stageRoot | Out-Null

# Copy an explicit allowlist, never the working directory or local database.
$files = @('Dockerfile', '.dockerignore', 'railway.json', 'backend/requirements.txt',
    'backend/models/glucose_svr.pkl', 'frontend-web/index.html',
    'frontend-mobile/App.js', 'frontend-mobile/index.js', 'frontend-mobile/app.json',
    'frontend-mobile/app.config.js')
$files += Get-ChildItem (Join-Path $projectRoot 'backend') -File -Filter '*.py' |
    ForEach-Object { 'backend/' + $_.Name }
foreach ($folder in @('frontend-web', 'frontend-mobile')) {
    $files += "$folder/package.json", "$folder/package-lock.json"
    $files += Get-ChildItem (Join-Path $projectRoot $folder) -File -Filter '*.config.*' |
        ForEach-Object { "$folder/" + $_.Name }
}
foreach ($folder in @('frontend-web/src', 'frontend-web/public', 'frontend-mobile/src', 'frontend-mobile/assets', 'landing')) {
    # Downloads (APK, manual, demo video) are hosted on Netlify with the landing page; the Railway
    # site root and /downloads/* redirect there, so they are not uploaded to Railway.
    $files += Get-ChildItem (Join-Path $projectRoot $folder) -Recurse -File |
        Where-Object { $_.Extension -ne '.mp4' -and $_.FullName -notlike '*\landing\downloads\*' } |
        ForEach-Object { $_.FullName.Substring($projectRoot.Length + 1) }
}
foreach ($relative in ($files | Select-Object -Unique)) {
    $destination = Join-Path $stageRoot $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $destination) | Out-Null
    Copy-Item -LiteralPath (Join-Path $projectRoot $relative) -Destination $destination -Force
}
$unsafe = Get-ChildItem $stageRoot -Recurse -File | Where-Object {
    $_.Name -like '.env*' -or $_.Extension -in @('.db', '.sqlite', '.sqlite3', '.ino', '.pem', '.key')
}
if ($unsafe) { throw 'Unexpected sensitive files in deployment staging directory.' }
Write-Output "Prepared $((Get-ChildItem $stageRoot -Recurse -File).Count) deployment files at $stageRoot"
