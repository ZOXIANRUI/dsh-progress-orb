import { execFile } from 'node:child_process'
import fs from 'node:fs'
import { promisify } from 'node:util'
import path from 'node:path'

const execFileP = promisify(execFile)

/**
 * Find the real DSH desktop GUI executable path by walking ancestor processes
 * from a spawned PowerShell up to the nearest windowed ancestor (DSH GUI main).
 */
export async function detectDshGuiExe() {
  if (process.platform !== 'win32') return process.execPath
  const isValidDshExe = (p) => {
    if (!p || !/DeepSeek Harness\.exe$/i.test(path.basename(p))) return false
    try {
      return fs.existsSync(p) && fs.existsSync(path.join(path.dirname(p), 'resources'))
    } catch { return false }
  }

  // 1. 已知安装目录与已运行进程（不要求 MainWindowHandle，DSH 刚启动窗口未显示时同样有效）
  const known = [
    process.env.DSH_DESKTOP_EXE,
  ].filter(Boolean)
  for (const k of known) if (isValidDshExe(k)) return k

  // 2. 祖先链上任意名为 DeepSeek Harness.exe 的进程（不依赖 MainWindowHandle）
  const cimCmd = [
    '$cur = $PID',
    'for ($i = 0; $i -lt 12 -and $cur -gt 4; $i++) {',
    '  $cim = Get-CimInstance Win32_Process -Filter "ProcessId = $cur" -ErrorAction SilentlyContinue',
    '  if (-not $cim) { break }',
    '  if ($cim.Name -eq "DeepSeek Harness.exe" -and $cim.ExecutablePath) { Write-Output $cim.ExecutablePath; break }',
    '  $cur = [int]$cim.ParentProcessId',
    '}',
    'if (-not $cur -or $cur -le 4) {',
    '  Get-CimInstance Win32_Process -Filter "Name = \'DeepSeek Harness.exe\'" -ErrorAction SilentlyContinue |',
    '    Where-Object { $_.ExecutablePath -and (Test-Path (Join-Path (Split-Path $_.ExecutablePath) "resources")) } |',
    '    Select-Object -First 1 -ExpandProperty ExecutablePath',
    '}',
  ].join('\n')
  try {
    const { stdout } = await execFileP('powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', cimCmd,
    ], { timeout: 6000, windowsHide: true })
    const found = String(stdout || '').split(/\r?\n/).map((s) => s.trim()).find((s) => isValidDshExe(s))
    if (found) return found
  } catch { /* fallback below */ }

  // 3. 兼容旧版祖先窗口查找，但必须校验文件名与 resources 目录
  const cmd = [
    '$cur = $PID',
    'for ($i = 0; $i -lt 10 -and $cur -gt 4; $i++) {',
    '  $cim = Get-CimInstance Win32_Process -Filter "ProcessId = $cur" -ErrorAction SilentlyContinue',
    '  if (-not $cim) { break }',
    '  $p = Get-Process -Id $cim.ParentProcessId -ErrorAction SilentlyContinue',
    '  if ($p -and $p.MainWindowHandle -ne 0 -and $p.Path -and ($p.Path -like "*.exe")) { Write-Output $p.Path; break }',
    '  $cur = [int]$cim.ParentProcessId',
    '}',
  ].join('\n')
  try {
    const { stdout } = await execFileP('powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', cmd,
    ], { timeout: 8000, windowsHide: true })
    const found = String(stdout || '').split(/\r?\n/).map((s) => s.trim()).find((s) => isValidDshExe(s))
    if (found) return found
  } catch { /* fallback below */ }

  if (isValidDshExe(process.execPath)) return process.execPath
  throw new Error('Cannot locate DSH desktop executable for orb runtime')
}

function ensureLink(from, to, isDir) {
  try {
    const st = fs.lstatSync(to)
    // If it is already a junction or points to a valid file, leave it in place
    if (st.isSymbolicLink()) {
      const real = fs.realpathSync(to)
      if (real.toLowerCase() === fs.realpathSync(from).toLowerCase()) return
    }
  } catch { /* missing */ }
  try { fs.rmSync(to, { force: true, recursive: false }) } catch {
    try { fs.unlinkSync(to) } catch {}
  }
  if (isDir) fs.symlinkSync(from, to, 'junction')
  else fs.linkSync(from, to)
}

/**
 * Create an isolated Electron runtime that loads OUR orb app by default.
 * A packaged Electron exe resolves its app from `<exe-dir>/resources/app(.asar)`.
 * We hardlink the Electron distribution files into `.electron-bin` (zero extra
 * disk bytes on the same volume) and point `resources/app` at our orb folder.
 */
export function ensureOrbElectronRuntime(dshExe, orbDir) {
  const dshRoot = path.dirname(dshExe)
  if (!fs.existsSync(path.join(dshRoot, 'resources'))) {
    throw new Error(`Not a valid Electron DSH distribution: ${dshExe}`)
  }
  const exeName = path.basename(dshExe)
  const candidates = [
    path.resolve(orbDir, '..', '.electron-bin'),
    path.join(path.parse(dshRoot).root, 'dsh-progress-orb-runtime'),
  ]
  let lastErr = null
  for (const binDir of candidates) {
    try {
      fs.mkdirSync(path.join(binDir, 'resources'), { recursive: true })
      for (const name of fs.readdirSync(dshRoot)) {
        if (name === 'resources' || name.startsWith('Uninstall')) continue
        const from = path.join(dshRoot, name)
        const to = path.join(binDir, name)
        const st = fs.statSync(from)
        if (st.isDirectory()) {
          if (!fs.existsSync(to)) fs.symlinkSync(from, to, 'junction')
        } else if (!fs.existsSync(to)) {
          ensureLink(from, to, false)
        }
      }
      const appLink = path.join(binDir, 'resources', 'app')
      ensureLink(orbDir, appLink, true)
      return path.join(binDir, exeName)
    } catch (err) {
      lastErr = err
      continue
    }
  }
  throw lastErr || new Error('Failed to prepare isolated Electron runtime for orb')
}
