$ErrorActionPreference = 'Stop'
if($env:FEEL_SKIP_PORTABLE -eq '1' -and $env:FEEL_SKIP_INSTALLER -eq '1') { throw 'Select at least one executable target.' }
$repo = Split-Path -Parent $PSScriptRoot
$buildRoot = 'D:\Feel-build'
$stage = Join-Path $buildRoot 'main-stage'
$packed = Join-Path $buildRoot 'main-package'
$destination = if($env:FEEL_OUTPUT_DIR) { $env:FEEL_OUTPUT_DIR } else { 'D:\Feel' }
Set-Location -LiteralPath $repo

function Invoke-Pnpm {
  & pnpm @args
  if ($LASTEXITCODE -ne 0) { throw "Build command failed ($LASTEXITCODE)." }
}
function Remove-BuildDirectory([string] $path) {
  $resolved = [IO.Path]::GetFullPath($path)
  if (-not $resolved.StartsWith($buildRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing to remove a directory outside the build workspace.' }
  if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
}

if($env:FEEL_SKIP_RENDERER_BUILD -ne '1') { Invoke-Pnpm build }
Remove-BuildDirectory $stage
Remove-BuildDirectory $packed
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$manifest = Get-Content -LiteralPath (Join-Path $repo 'package.json') -Raw | ConvertFrom-Json
$manifest.PSObject.Properties.Remove('dependencies')
$manifest.PSObject.Properties.Remove('devDependencies')
$manifest.PSObject.Properties.Remove('scripts')
$manifest.build.directories.output = $packed
[IO.File]::WriteAllText((Join-Path $stage 'package.json'), ($manifest | ConvertTo-Json -Depth 100), (New-Object System.Text.UTF8Encoding($false)))
foreach ($folder in @('dist', 'dist-electron', 'build')) {
  Copy-Item -LiteralPath (Join-Path $repo $folder) -Destination (Join-Path $stage $folder) -Recurse
}
$mediaTools = Join-Path $stage 'node_modules\ffmpeg-static'
New-Item -ItemType Directory -Path $mediaTools -Force | Out-Null
foreach($file in @('ffmpeg.exe','LICENSE','ffmpeg.exe.LICENSE','ffmpeg.exe.README')) {
  Copy-Item -LiteralPath (Join-Path $repo ('node_modules\ffmpeg-static\' + $file)) -Destination (Join-Path $mediaTools $file)
}
$electronVersion = (Get-Content -LiteralPath (Join-Path $repo 'node_modules\electron\package.json') -Raw | ConvertFrom-Json).version
$env:TEMP = Join-Path $buildRoot 'temp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Path $env:TEMP -Force | Out-Null
Invoke-Pnpm exec electron-builder --projectDir $stage --win --dir --publish never "--config.electronVersion=$electronVersion" --config.npmRebuild=false
if($env:FEEL_SKIP_PORTABLE -ne '1') { Invoke-Pnpm exec electron-builder --projectDir $stage --win portable --prepackaged (Join-Path $packed 'win-unpacked') --publish never "--config.electronVersion=$electronVersion" --config.compression=store --config.portable.artifactName=Feel.exe "--config.directories.output=$destination" }
if($env:FEEL_SKIP_INSTALLER -ne '1') { Invoke-Pnpm exec electron-builder --projectDir $stage --win nsis --prepackaged (Join-Path $packed 'win-unpacked') --publish never "--config.electronVersion=$electronVersion" --config.nsis.artifactName=FeelSetup.exe "--config.directories.output=$destination" }
$artifactName = if($env:FEEL_SKIP_PORTABLE -eq '1') { 'FeelSetup.exe' } else { 'Feel.exe' }
$exe = Get-Item -LiteralPath (Join-Path $destination $artifactName)
if ($exe.Length -lt 1MB) { throw 'The standalone app was not built correctly.' }
Remove-BuildDirectory $packed
Remove-BuildDirectory $stage
$debugFile = Join-Path $destination 'builder-debug.yml'
if (Test-Path -LiteralPath $debugFile) { Remove-Item -LiteralPath $debugFile }
Write-Output "Built app artifact: $($exe.FullName)"
