'use strict';
// Collects everything that only Windows can tell us (registry, Store packages)
// in one PowerShell call. The script must not contain double quotes.
const { execFile } = require('node:child_process');

const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch {}
$out = @{ steam = $null; epicData = ''; gog = @(); ubisoft = @(); ea = @(); uninstall = @(); xbox = @() }

$out.steam = (Get-ItemProperty 'HKCU:\\Software\\Valve\\Steam').SteamPath
if (-not $out.steam) { $out.steam = (Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\Valve\\Steam').InstallPath }

$out.epicData = [string](Get-ItemProperty 'HKCU:\\SOFTWARE\\Epic Games\\EpicGamesLauncher').AppDataPath

$out.gog = @(Get-ChildItem 'HKLM:\\SOFTWARE\\WOW6432Node\\GOG.com\\Games' | ForEach-Object {
  $p = Get-ItemProperty $_.PSPath
  @{ id = [string]$_.PSChildName; name = [string]$p.gameName; path = [string]$p.path; exe = [string]$p.exe
     args = [string]$p.launchParam; cwd = [string]$p.workingDir; dependsOn = [string]$p.dependsOn }
})

$out.ubisoft = @(Get-ChildItem 'HKLM:\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs' | ForEach-Object {
  @{ id = [string]$_.PSChildName; path = [string](Get-ItemProperty $_.PSPath).InstallDir }
})

$out.ea = @(foreach ($root in 'HKLM:\\SOFTWARE\\WOW6432Node\\EA Games', 'HKLM:\\SOFTWARE\\EA Games') {
  Get-ChildItem $root | ForEach-Object {
    $p = Get-ItemProperty $_.PSPath
    @{ key = [string]$_.PSChildName; name = [string]$p.DisplayName; path = [string]$p.'Install Dir' }
  }
})

$roots = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
         'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
         'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
$out.uninstall = @(Get-ItemProperty $roots |
  Where-Object { $_.Publisher -match 'Blizzard|Activision|Electronic Arts' } | ForEach-Object {
    @{ name = [string]$_.DisplayName; publisher = [string]$_.Publisher
       path = [string]$_.InstallLocation; uninstall = [string]$_.UninstallString }
  })

$start = @{}
Get-StartApps | ForEach-Object { $start[$_.AppID] = $_.Name }
$out.xbox = @(Get-AppxPackage | Where-Object {
    -not $_.IsFramework -and $_.InstallLocation -and
    $_.Name -notmatch '^Microsoft\\.(GamingApp|GamingServices|Xbox)' -and
    ((Test-Path -LiteralPath (Join-Path $_.InstallLocation 'MicrosoftGame.config')) -or
     (Test-Path -LiteralPath (Join-Path $_.InstallLocation 'xboxservices.config')))
  } | ForEach-Object {
    $app = @((Get-AppxPackageManifest $_).Package.Applications.Application)[0]
    $aumid = $_.PackageFamilyName + '!' + $app.Id
    $logo = ''; $title = ''
    [xml]$cfg = Get-Content -Raw -LiteralPath (Join-Path $_.InstallLocation 'MicrosoftGame.config')
    if ($cfg) {
      $title = [string]$cfg.Game.ShellVisuals.DefaultDisplayName
      $logo = [string]$cfg.Game.ShellVisuals.Square480x480Logo
      if (-not $logo) { $logo = [string]$cfg.Game.ShellVisuals.Square150x150Logo }
    }
    @{ aumid = $aumid; pfn = $_.PackageFamilyName; package = $_.Name; startName = [string]$start[$aumid]
       title = $title; path = $_.InstallLocation; logo = $logo }
  })

$out | ConvertTo-Json -Depth 5 -Compress
`;

const EMPTY = { steam: null, epicData: '', gog: [], ubisoft: [], ea: [], uninstall: [], xbox: [] };

function probe() {
  if (process.platform !== 'win32') return Promise.resolve({ ...EMPTY });
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT],
      { windowsHide: true, maxBuffer: 32 * 1024 * 1024, timeout: 90_000 },
      (err, stdout) => {
        const at = stdout ? stdout.indexOf('{') : -1;
        if (at < 0) return reject(new Error(`Windows didn't return its list of installed apps${err ? `: ${err.message.split('\n')[0]}` : ''}`));
        try { resolve({ ...EMPTY, ...JSON.parse(stdout.slice(at)) }); } catch (e) { reject(e); }
      });
  });
}
module.exports = { probe, SCRIPT, EMPTY };
