# Sets up a local Minecraft Java dev server for Skybot in .\server
# Usage (from the repo folder, in PowerShell):
#   powershell -ExecutionPolicy Bypass -File scripts\setup-server.ps1
#
# It downloads the official server jar from Mojang, checks your Java version,
# and writes settings for an empty void world in offline mode, so the bot can
# join without its own Minecraft account. Only use offline mode on a server
# that isn't reachable from the internet.

param(
  [string]$Version = "26.1",
  [string]$Memory = "2G"
)

$ErrorActionPreference = "Stop"
$serverDir = Join-Path $PSScriptRoot "..\server"
New-Item -ItemType Directory -Force -Path $serverDir | Out-Null
$serverDir = (Resolve-Path $serverDir).Path

Write-Host "Looking up Minecraft $Version..."
$manifest = Invoke-RestMethod "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json"
$entry = $manifest.versions | Where-Object { $_.id -eq $Version } | Select-Object -First 1
if (-not $entry) { throw "Minecraft version $Version was not found in Mojang's version list." }
$details = Invoke-RestMethod $entry.url
$requiredJava = [int]$details.javaVersion.majorVersion

# Check Java.
$javaCmd = Get-Command java -ErrorAction SilentlyContinue
if (-not $javaCmd) {
  throw "Java was not found. Install Java $requiredJava or newer (for example from https://adoptium.net) and run this again."
}
# Let cmd merge stderr, so Windows PowerShell doesn't treat Java's output as an error.
$javaVersionLine = [string](cmd /c "java -version 2>&1" | Select-Object -First 1)
if ($javaVersionLine -match 'version "(\d+)') {
  $javaMajor = [int]$Matches[1]
  if ($javaMajor -lt $requiredJava) {
    throw "Minecraft $Version needs Java $requiredJava or newer, but you have Java $javaMajor. Install a newer Java (for example from https://adoptium.net) and run this again."
  }
  Write-Host "Java $javaMajor found (needs $requiredJava+)."
}

# Download the server jar and verify it.
$jarPath = Join-Path $serverDir "server.jar"
$expectedSha1 = $details.downloads.server.sha1
$haveJar = (Test-Path $jarPath) -and ((Get-FileHash $jarPath -Algorithm SHA1).Hash.ToLower() -eq $expectedSha1)
if ($haveJar) {
  Write-Host "server.jar for $Version is already downloaded."
} else {
  Write-Host "Downloading server.jar..."
  Invoke-WebRequest $details.downloads.server.url -OutFile $jarPath
  $actualSha1 = (Get-FileHash $jarPath -Algorithm SHA1).Hash.ToLower()
  if ($actualSha1 -ne $expectedSha1) { throw "Download check failed (SHA-1 mismatch). Run the script again." }
}

# EULA.
$eulaPath = Join-Path $serverDir "eula.txt"
if (-not ((Test-Path $eulaPath) -and (Select-String -Path $eulaPath -Pattern "eula=true" -Quiet))) {
  $answer = Read-Host "Do you accept the Minecraft EULA (https://aka.ms/MinecraftEULA)? [y/N]"
  if ($answer -notmatch '^[Yy]') { throw "You need to accept the EULA to run a Minecraft server." }
  Set-Content -Path $eulaPath -Value "eula=true" -Encoding ASCII
}

# Server settings: void world, offline mode, peaceful, no spawn protection.
$propsPath = Join-Path $serverDir "server.properties"
if (Test-Path $propsPath) {
  Write-Host "server.properties already exists, leaving it as it is."
} else {
  @(
    "online-mode=false",
    "server-ip=127.0.0.1",
    "server-port=25565",
    "level-name=skyblock",
    "level-type=minecraft\:flat",
    'generator-settings={"layers"\:[{"block"\:"minecraft\:air","height"\:1}],"biome"\:"minecraft\:plains","structure_overrides"\:[]}',
    "generate-structures=false",
    "difficulty=peaceful",
    "spawn-protection=0",
    "gamemode=survival",
    "motd=Skybot dev server"
  ) | Set-Content -Path $propsPath -Encoding ASCII
}

# Start script.
$startPath = Join-Path $serverDir "start.cmd"
Set-Content -Path $startPath -Encoding ASCII -Value "@echo off`r`ncd /d %~dp0`r`njava -Xmx$Memory -jar server.jar nogui`r`npause"

Write-Host ""
Write-Host "Done. Start the server with:  server\start.cmd"
