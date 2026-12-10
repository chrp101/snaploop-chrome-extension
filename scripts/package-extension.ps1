$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$extDir   = Join-Path $repoRoot "extension"
$distDir  = Join-Path $repoRoot "dist"
$manifestPath = Join-Path $extDir "manifest.json"

if (-not (Test-Path $manifestPath)) {
    throw "manifest.json not found at $manifestPath"
}

$manifest = Get-Content -Raw -Path $manifestPath | ConvertFrom-Json
$version  = $manifest.version

if ([string]::IsNullOrWhiteSpace($version)) {
    throw "Could not determine extension version from manifest.json"
}

New-Item -ItemType Directory -Force -Path $distDir | Out-Null

# Clean older versioned archives in dist/ so dist/ always holds the current canonical release zip
Get-ChildItem -Path $distDir -Filter "snaploop-chrome-extension-v*.zip" -File -ErrorAction SilentlyContinue | Remove-Item -Force

$zipName = "snaploop-chrome-extension-v$version.zip"
$zipPath = Join-Path $distDir $zipName

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$zipStream = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::CreateNew)
try {
    $archive = New-Object System.IO.Compression.ZipArchive($zipStream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
    try {
        $files = Get-ChildItem -Path $extDir -Recurse -File | Sort-Object FullName
        foreach ($file in $files) {
            $relPath = $file.FullName.Substring($extDir.Length).TrimStart('\', '/').Replace('\', '/')
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $archive,
                $file.FullName,
                $relPath,
                [System.IO.Compression.CompressionLevel]::Optimal
            ) | Out-Null
        }
    }
    finally {
        $archive.Dispose()
    }
}
finally {
    $zipStream.Dispose()
}

$info = Get-Item $zipPath
Write-Host ("Packaged Chrome Extension: {0} ({1} bytes)" -f $info.FullName, $info.Length)
