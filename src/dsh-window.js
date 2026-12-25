import { spawn } from 'node:child_process'

let cachedHandle = null

function buildScript({ preferredPids, excludePids, lastHandle }) {
  const safePref = preferredPids.filter((n) => Number.isInteger(n) && n > 0).map(String)
  const safeEx = excludePids.filter((n) => Number.isInteger(n) && n > 0).map(String)
  const safeLast = Number.isInteger(Number(lastHandle)) && Number(lastHandle) > 0 ? String(Number(lastHandle)) : '0'
  const prefLiteral = safePref.length ? safePref.join(',') : '0'
  const exLiteral = safeEx.length ? safeEx.join(',') : '-1'
  return `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class OrbWin32 {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
}
'@
$exclude = @(${exLiteral})
$pref = @(${prefLiteral})
$handle = [IntPtr]::Zero
foreach ($id in $pref) {
  if ($exclude -contains $id) { continue }
  $p = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($p -and $p.MainWindowHandle -ne 0 -and [OrbWin32]::IsWindow($p.MainWindowHandle)) {
    $handle = $p.MainWindowHandle
    break
  }
}
if ($handle -eq [IntPtr]::Zero -and ${safeLast} -gt 0) {
  $h = [IntPtr]::new([int64]${safeLast})
  if ([OrbWin32]::IsWindow($h)) { $handle = $h }
}
if ($handle -eq [IntPtr]::Zero) {
  $procs = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and ($exclude -notcontains $_.Id) -and ($_.ProcessName -match 'DeepSeek|Harness') -and ($_.MainWindowTitle -notlike '*悬浮球*') }
  $chosen = $procs | Sort-Object WorkingSet64 -Descending | Select-Object -First 1
  if ($chosen) { $handle = $chosen.MainWindowHandle }
}
if ($handle -ne [IntPtr]::Zero) {
  if ([OrbWin32]::IsIconic($handle)) { [OrbWin32]::ShowWindowAsync($handle, 9) | Out-Null }
  else { [OrbWin32]::ShowWindowAsync($handle, 9) | Out-Null }
  [OrbWin32]::BringWindowToTop($handle) | Out-Null
  [OrbWin32]::SetForegroundWindow($handle) | Out-Null
  Write-Output ("OK:" + $handle.ToInt64())
} else {
  Write-Output 'NONE'
}
`
}

export function focusDshMainWindow({ excludePids = [] } = {}) {
  if (process.platform !== 'win32') return Promise.resolve(false)
  return new Promise((resolve) => {
    const script = buildScript({ preferredPids: [process.pid, process.ppid], excludePids, lastHandle: cachedHandle })
    let child
    try {
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
      })
    } catch {
      resolve(false)
      return
    }
    let out = ''
    let done = false
    const finish = (ok) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(ok)
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch {}
      finish(false)
    }, 6000)
    if (typeof timer.unref === 'function') timer.unref()
    child.stdout?.on('data', (chunk) => {
      out += String(chunk)
      const m = out.match(/OK:(\d+)/)
      if (m) cachedHandle = m[1]
    })
    child.on('error', () => finish(false))
    child.on('exit', () => finish(out.includes('OK:')))
  })
}
