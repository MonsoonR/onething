#requires -Version 7.0
param([Parameter(Mandatory)][uri]$Origin)
$ErrorActionPreference = 'Stop'
if ($Origin.Scheme -ne 'https' -or !$Origin.IsDefaultPort -or $Origin.UserInfo -or
    $Origin.PathAndQuery -ne '/' -or $Origin.Fragment -or $Origin.HostNameType -ne 'Dns') {
    throw 'Supply the HTTPS site origin only, without a path, query, credentials or port.'
}
Push-Location (Split-Path $PSScriptRoot)
try {
    pnpm --filter @kaoyan/contracts build
    if ($LASTEXITCODE) { throw 'Contracts build failed' }
    pnpm --filter @kaoyan/web exec vite build --mode mobile --outDir dist-mobile --logLevel warn
    if ($LASTEXITCODE) { throw 'Mobile web build failed' }
    $source = Resolve-Path 'apps/web/dist-mobile'
    if (!(Test-Path "$source/index.html") -or (Test-Path "$source/sw.js")) { throw 'Unexpected web build' }
    $res = Join-Path $PSScriptRoot 'harmony/entry/src/main/resources'
    $android = Join-Path $PSScriptRoot 'android/build'
    foreach ($dest in @("$res/rawfile/web", "$android/assets/web")) {
        # Copy a clean snapshot so older hashed bundles never ship in an update.
        if (Test-Path -LiteralPath $dest) {
            $resolved = (Resolve-Path -LiteralPath $dest).Path
            if (!$resolved.StartsWith("$PSScriptRoot\", [StringComparison]::OrdinalIgnoreCase) -or
                [IO.Path]::GetFullPath($dest) -ne $resolved -or
                (Get-Item -LiteralPath $resolved).LinkType) { throw 'Unexpected build directory' }
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
        New-Item -ItemType Directory -Path $dest -Force | Out-Null
        Copy-Item -Path "$source/*" -Destination $dest -Recurse
    }
    $site = $Origin.GetLeftPart([UriPartial]::Authority)
    $site | Set-Content -NoNewline "$android/assets/origin.txt"
    $site | Set-Content -NoNewline "$res/rawfile/origin.txt"
} finally { Pop-Location }
