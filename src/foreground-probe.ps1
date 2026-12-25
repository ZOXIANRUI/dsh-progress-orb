$ErrorActionPreference = 'SilentlyContinue'
$src = @"
using System;
using System.Runtime.InteropServices;
public class OrbFgNative {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
}
"@
Add-Type -TypeDefinition $src

# Match ONLY explicit ORB_DSH_GUI_EXE from host detectDshGuiExe (never guess explorer.exe).
# Match ONLY explicit ORB_DSH_GUI_EXE from host detectDshGuiExe (never guess explorer.exe).
$dshExe = $env:ORB_DSH_GUI_EXE
if (-not $dshExe -or ([System.IO.Path]::GetFileName($dshExe) -notlike '*DeepSeek Harness*')) {
  $dshExe = ''
}
$dshDir = ''
if ($dshExe) {
  try { $dshDir = [System.IO.Path]::GetDirectoryName($dshExe).ToLowerInvariant() } catch { $dshDir = '' }
}

$pathCache = @{}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line -or $line -eq 'exit') { break }
  $excludePid = 0
  [int]::TryParse($line.Trim(), [ref]$excludePid) | Out-Null

  $fg = [OrbFgNative]::GetForegroundWindow()
  $fgPid = [uint32]0
  if ($fg -ne [IntPtr]::Zero) { [OrbFgNative]::GetWindowThreadProcessId($fg, [ref]$fgPid) | Out-Null }
  $fgPidInt = [int]$fgPid

  $isDshPid = $false
  if ($fgPidInt -gt 0 -and $fgPidInt -ne $excludePid) {
    $p = Get-Process -Id $fgPidInt -ErrorAction SilentlyContinue
    $procPath = ''
    if ($p -and $p.Path) { $procPath = [string]$p.Path }
    $lowerPath = $procPath.ToLowerInvariant()

# Never treat the orb window or its Electron helper processes as DSH main window.
    $isOrbSelf = ($fgPidInt -eq $excludePid) -or ($lowerPath.Contains('dsh-progress-orb') -and $lowerPath.Contains('.electron-bin'))
    if (-not $isOrbSelf -and $procPath) {
      if ($dshDir) {
        try {
          $dir = [System.IO.Path]::GetDirectoryName($procPath).ToLowerInvariant()
          $file = [System.IO.Path]::GetFileName($procPath).ToLowerInvariant()
          $isDshPid = ($dir -eq $dshDir) -and ($file -eq 'deepseek harness.exe')
        } catch { $isDshPid = $false }
      }
      if (-not $isDshPid -and $dshExe) {
        $isDshPid = ($procPath -ieq $dshExe)
      }
    }
  }

  $minimized = $false
  $focused = $false
  if ($isDshPid) {
    $minimized = [OrbFgNative]::IsIconic($fg)
    $focused = -not $minimized
  }

  $jFocused = if ($focused) { 'true' } else { 'false' }
  $jMin = if ($minimized) { 'true' } else { 'false' }
  [Console]::Out.WriteLine('{"focused":' + $jFocused + ',"minimized":' + $jMin + ',"fgPid":' + $fgPidInt + '}')
  [Console]::Out.Flush()
}
