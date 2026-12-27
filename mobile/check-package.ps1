#requires -Version 7.0
param([Parameter(Mandatory)][string]$Package)
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path "$PSScriptRoot/../apps/web/dist-mobile").Path
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Package).Path)
try {
    $prefix = if ($Package.EndsWith('.apk')) { 'assets/' } else { 'resources/rawfile/' }
    $files = @(Get-ChildItem $source -File -Recurse)
    $embedded = @($zip.Entries | Where-Object { $_.FullName.StartsWith($prefix + 'web/') -and $_.Name })
    if (!$files.Count -or $files.Count -ne $embedded.Count) { throw 'Wrong web file count' }
    foreach ($file in $files) {
        $name = $prefix + 'web/' + [IO.Path]::GetRelativePath($source, $file.FullName).Replace('\','/')
        $entry = $zip.GetEntry($name)
        if (!$entry) { throw "Missing asset $name" }
        $stream = $entry.Open()
        try {
            if ((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) {
                throw "Content mismatch for $name"
            }
        } finally { $stream.Dispose() }
    }
    $origin = [IO.StreamReader]::new($zip.GetEntry($prefix + 'origin.txt').Open())
    try {
        if ($origin.ReadToEnd() -ne (Get-Content -Raw "$PSScriptRoot/android/build/assets/origin.txt")) {
            throw 'Origin mismatch'
        }
    } finally { $origin.Dispose() }
    if ($zip.GetEntry($prefix + 'web/sw.js')) { throw 'Unexpected service worker' }
    Write-Output "$([IO.Path]::GetFileName($Package)) verified $($files.Count) embedded web files"
} finally { $zip.Dispose() }
