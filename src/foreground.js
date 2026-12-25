import { spawn } from 'node:child_process'
import os from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCRIPT_PATH = join(HERE, 'foreground-probe.ps1')

/**
 * OS-level foreground window detector (Win32 GetForegroundWindow via a single
 * persistent PowerShell process). Authoritative compared with in-page
 * document.hasFocus(), which is unreliable inside embedded webviews.
 */
export class OsForegroundTracker {
  constructor({ getExcludePid, getDshExePath, dshExePath, onChange, pollMs = 500, now = () => Date.now() } = {}) {
    this.getExcludePid = typeof getExcludePid === 'function' ? getExcludePid : () => 0
    this.getDshExePath = typeof getDshExePath === 'function' ? getDshExePath : () => dshExePath || ''
    this.onChange = typeof onChange === 'function' ? onChange : () => {}
    this.pollMs = pollMs
    this.now = now
    this.state = { focused: null, minimized: false, at: 0 }
    this.child = null
    this.timer = null
    this.disposed = false
    this.restarts = 0
    this.restartTimer = null
    this._start()
  }

  _start() {
    if (this.disposed || process.platform !== 'win32') return
    const env = { ...process.env }
    const exe = env.DSH_NODE_EXECUTABLE || process.execPath
    if (exe) env.ORB_DSH_EXE = exe
    env.ORB_DSH_GUI_EXE = this.getDshExePath() || env.ORB_DSH_GUI_EXE || ''
    try {
      const child = spawn('powershell.exe', [
        '-NoLogo', '-NoProfile', '-NonInteractive',
        '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_PATH,
      ], {
        cwd: os.tmpdir(),
        env,
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
      })
      this.child = child
      let buf = ''
      child.stdout.on('data', (chunk) => {
        buf += chunk.toString('utf8')
        if (buf.length > 65536) buf = buf.slice(-4096)
        let idx
        while ((idx = buf.indexOf('\n')) !== -1) {
          const line = buf.slice(0, idx).trim()
          buf = buf.slice(idx + 1)
          if (!line.startsWith('{')) continue
          try {
            const parsed = JSON.parse(line)
            const focused = Boolean(parsed.focused)
            this.state = { focused, minimized: Boolean(parsed.minimized), at: this.now() }
            this.onChange(focused)
          } catch { /* ignore malformed line */ }
        }
      })
      child.on('exit', () => {
        if (this.child !== child) return
        this.child = null
        if (!this.disposed) this._scheduleRestart()
      })
      child.on('error', () => {})
      this._tick()
      if (!this.timer) {
        this.timer = setInterval(() => this._tick(), this.pollMs)
        if (typeof this.timer.unref === 'function') this.timer.unref()
      }
    } catch {
      this._scheduleRestart()
    }
  }

  _tick() {
    const child = this.child
    if (!child || child.exitCode !== null || !child.stdin || child.stdin.destroyed) return
    try {
      child.stdin.write(`${this.getExcludePid() || 0}\n`)
    } catch { /* pipe closing */ }
  }

  _scheduleRestart() {
    if (this.disposed || this.restartTimer) return
    const delay = Math.min(15000, 1000 * 2 ** Math.min(this.restarts++, 4))
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null
      this._start()
    }, delay)
    if (typeof this.restartTimer.unref === 'function') this.restartTimer.unref()
  }

  /** Returns true/false when fresh, or null when probe unavailable. */
  isDshFocused() {
    if (this.state.focused === null) return null
    if (this.now() - this.state.at > 5000) return null
    return this.state.focused
  }

  dispose() {
    this.disposed = true
    if (this.timer) { clearInterval(this.timer); this.timer = null }
    if (this.restartTimer) { clearTimeout(this.restartTimer); this.restartTimer = null }
    const child = this.child
    this.child = null
    if (child) {
      try { child.stdin?.write('exit\n') } catch {}
      try { child.kill() } catch {}
      if (process.platform === 'win32' && child.pid) {
        try {
          const tk = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
          tk.on('error', () => {})
          tk.unref()
        } catch {}
      }
    }
  }
}
