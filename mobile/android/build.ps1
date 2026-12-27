#requires -Version 7.0
param(
    [Parameter(Mandatory)][string]$BuildTools,
    [Parameter(Mandatory)][string]$AndroidJar,
    [Parameter(Mandatory)][string]$KeyStore,
    [Parameter(Mandatory)][string]$Output,
    [string]$JavaHome = $env:JAVA_HOME
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if (!$env:ONETHING_STORE_PASS) { throw 'Set ONETHING_STORE_PASS for the onething key.' }
if (!(Test-Path "$PSScriptRoot/build/assets/web/index.html")) { throw 'Run mobile/prepare.ps1 first.' }
Push-Location $PSScriptRoot
try {
$work = "build/$([guid]::NewGuid())"
$AndroidJar = [IO.Path]::GetRelativePath($PSScriptRoot, $AndroidJar)
$Output = [IO.Path]::GetRelativePath($PSScriptRoot, $Output)
New-Item -Type Directory -Path "$work/classes", "$work/dex" | Out-Null
& "$BuildTools/aapt2.exe" compile --dir res -o "$work/res.zip"
& "$BuildTools/aapt2.exe" link -I $AndroidJar --manifest AndroidManifest.xml -o "$work/base.apk" "$work/res.zip"
& "$JavaHome/bin/javac.exe" -encoding UTF-8 --release 8 -classpath $AndroidJar -d "$work/classes" "$PSScriptRoot/src/MainActivity.java"
[IO.Compression.ZipFile]::CreateFromDirectory("$PSScriptRoot/$work/classes", "$PSScriptRoot/$work/classes.jar")
& "$JavaHome/bin/java.exe" -cp "$BuildTools/lib/d8.jar" com.android.tools.r8.D8 --lib $AndroidJar --min-api 26 --output "$work/dex" "$work/classes.jar"
$zip = [IO.Compression.ZipFile]::Open("$PSScriptRoot/$work/base.apk", 'Update')
try {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$PSScriptRoot/$work/dex/classes.dex", 'classes.dex') | Out-Null
    # Android AssetManager requires "/" even when the build host is Windows.
    $assets = (Resolve-Path build/assets).Path
    foreach ($file in Get-ChildItem $assets -File -Recurse) {
        $name = 'assets/' + [IO.Path]::GetRelativePath($assets, $file.FullName).Replace('\', '/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $name) | Out-Null
    }
} finally { $zip.Dispose() }
& "$BuildTools/zipalign.exe" -f 4 "$work/base.apk" "$work/aligned.apk"
& "$JavaHome/bin/java.exe" -jar "$BuildTools/lib/apksigner.jar" sign --ks $KeyStore --ks-key-alias onething --ks-pass env:ONETHING_STORE_PASS --key-pass env:ONETHING_STORE_PASS --v4-signing-enabled false --out $Output "$work/aligned.apk"
& "$JavaHome/bin/java.exe" -jar "$BuildTools/lib/apksigner.jar" verify --verbose $Output
& "$BuildTools/zipalign.exe" -c 4 $Output
} finally { Pop-Location }
