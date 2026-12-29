import { randomBytes } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import os from 'node:os'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

import { FreshSettingsStore as SettingsStore, loadAppearance } from './src/settings-fresh.js'
import { ProgressTracker, reasonDisplayText } from './src/tracker.js'
import { FocusTracker } from './src/focus.js'
import { focusDshMainWindow } from './src/dsh-window.js'
import { OsForegroundTracker } from './src/foreground.js'
import { detectDshGuiExe, ensureOrbElectronRuntime } from './src/electron-runtime.js'
import { NoticeGate } from './src/notice-gate.js'

const API_PREFIX = '/dsh-progress-orb/api'
const ORB_STATIC_PREFIX = '/dsh-progress-orb/orb'
const ORB_STATIC_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/renderer.js': ['renderer.js', 'application/javascript; charset=utf-8'],
  '/sound.js': ['sound.js', 'application/javascript; charset=utf-8'],
}
const ORB_ASSET_MIME = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' }
const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
const ORB_DIR = join(PLUGIN_DIR, 'orb')

const AUDIO_MIME = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
}

function isLoopbackOrigin(origin) {
  if (!origin) return false
  if (origin === 'null') return true
  try {
    const u = new URL(origin)
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]'
  } catch {
    return false
  }
}

let orbExePromise = null
function resolveOrbElectronExe() {
  if (!orbExePromise) {
    orbExePromise = detectDshGuiExe().then((dshExe) => ensureOrbElectronRuntime(dshExe, ORB_DIR)).catch((err) => {
      orbExePromise = null
      throw err
    })
  }
  return orbExePromise
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('请求体过大'))
        try { req.destroy() } catch {}
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export const name = 'dsh-progress-orb'

/**
 * 进度范围裁剪（唯一规则，前端 filteredSessions 与此保持一致）：
 * - all：原样返回全部主会话。
 * - current：有当前会话时保留它，并保留其它待审批/待回答会话（需要用户处理，不能藏）；
 *   没有当前会话时保留 running / approval / question，至少能看到进行中的进展。
 */
export function filterSessionsForScope(sessions, progressScope, activeSessionId) {
  const list = Array.isArray(sessions) ? sessions.filter(Boolean) : []
  if (progressScope !== 'current') return list
  if (activeSessionId) {
    return list.filter((s) => s.id === activeSessionId || s.phase === 'approval' || s.phase === 'question')
  }
  return list.filter((s) => s.phase === 'running' || s.phase === 'approval' || s.phase === 'question')
}

/**
 * 接管一条 /events SSE 连接：写响应头与注释 → 标记客户端类型并登记进集合 → 再构建并发送握手快照。
 * 顺序很关键：握手快照里的 orbWindow.sseConnected / orbSseClients 来自 state.sseClients，
 * 必须先把新客户端算进去，否则刚连上的悬浮球会收到一份“未连接”的初始状态。
 * 抽成导出的纯函数便于回归测试。
 */
export function attachSseClient(state, req, res, url, headers, buildSnapshot, writeEvent) {
  res.writeHead(200, headers)
  res.write(': connected\nretry: 3000\n\n')
  res._orbClient = url.searchParams.get('client') === 'orb'
  const cleanup = () => { state.sseClients.delete(res) }
  req.on('close', cleanup)
  res.on('close', cleanup)
  res.on('error', cleanup)
  state.sseClients.add(res)
  if (!writeEvent(res, 'snapshot', buildSnapshot())) cleanup()
}

export function apply(ctx) {
  try { ctx.get('settings')?.configure?.({ auto: false }) } catch { /* optional */ }

  const state = {
    disposed: false,
    initialized: false,
    settingsStore: null,
    tracker: null,
    focusTracker: null,
    foreground: null,
    token: randomBytes(24).toString('hex'),
    positionFile: '',
    dataDir: '',
    orbUserDataDir: '',
    origin: '',
    orbChild: null,
    orbStarting: false,
    orbRestartTimer: null,
    orbRestartAttempts: 0,
    orbLogs: [],
    orbHeartbeat: { at: 0, audioState: 'unknown', visible: false },
    sseClients: new Set(),
    ssePingTimer: null,
    snapshotTimer: null,
    sweepTimer: null,
    lastFocusState: false,
    recentNotices: [],
    handlers: new Map(),
    noticeGate: new NoticeGate(),
    archivedIds: new Set(),
  }

  function logOrb(line) {
    const clean = String(line || '').replace(/\r/g, '').trim()
    if (!clean) return
    for (const l of clean.split('\n')) {
      if (l.trim()) state.orbLogs.push(l.trim().slice(0, 400))
    }
    if (state.orbLogs.length > 80) state.orbLogs = state.orbLogs.slice(-80)
  }

  function currentOrigin() {
    if (state.origin) return state.origin
    const ws = ctx.get('webServer')
    try {
      if (ws && typeof ws.getOrigin === 'function') {
        const o = ws.getOrigin()
        if (o) state.origin = String(o).replace(/\/$/, '')
      }
    } catch { /* ignore */ }
    return state.origin || ''
  }

  function isDshFocusedNow() {
    const osFocused = state.foreground?.isDshFocused()
    if (osFocused !== null && osFocused !== undefined) return osFocused
    return Boolean(state.focusTracker?.isDshFocused())
  }

  function buildSnapshot() {
    const base = state.tracker ? state.tracker.snapshot() : { now: Date.now(), activeSessionId: null, counts: { total: 0, running: 0, waiting: 0, completed: 0 }, sessions: [] }
    const settings = state.settingsStore ? state.settingsStore.get() : { enabled: false }
    const activeSessionId = state.focusTracker?.activeSessionId() || base.activeSessionId || null
    const sessions = filterSessionsForScope(base.sessions, settings.progressScope, activeSessionId)
    return {
      ...base,
      sessions,
      activeSessionId,
      settings,
      appearance: loadAppearance(),
      dshFocused: isDshFocusedNow(),
      dshFocusedOs: state.foreground?.isDshFocused() ?? null,
      dshFocusedPage: Boolean(state.focusTracker?.isDshFocused()),
      dshGuiExe: state.dshGuiExe || null,
      orbWindow: {
        running: Boolean(state.orbChild && state.orbChild.exitCode === null),
        pid: state.orbChild ? state.orbChild.pid : null,
        audioState: state.orbHeartbeat.audioState,
        visible: state.orbHeartbeat.visible,
        soundCount: state.orbHeartbeat.soundCount || 0,
        lastSoundAt: state.orbHeartbeat.lastSoundAt || 0,
        lastHeartbeatAt: state.orbHeartbeat.at || 0,
        sseConnected: countOrbSse() > 0,
        sseClients: state.sseClients.size,
        orbSseClients: countOrbSse(),
        sseState: typeof state.orbHeartbeat.sseState === 'number' ? state.orbHeartbeat.sseState : -1,
        esOpenCount: state.orbHeartbeat.esOpenCount || 0,
        esErrCount: state.orbHeartbeat.esErrCount || 0,
        sseUrlTail: state.orbHeartbeat.sseUrlTail || '',
      },
      orbLogs: state.orbLogs.slice(-25),
    }
  }

  function writeSseEvent(res, eventName, payload) {
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
      return true
    } catch {
      return false
    }
  }

  function broadcastSse(eventName, payload) {
    for (const res of Array.from(state.sseClients)) {
      if (eventName === 'open-session' && res._orbClient) continue
      if (!writeSseEvent(res, eventName, payload)) state.sseClients.delete(res)
    }
  }

  function countOrbSse() {
    let n = 0
    for (const res of state.sseClients) {
      if (res._orbClient) n++
    }
    return n
  }

  function readArchivedSessionIds() {
    try {
      const registry = ctx.get('workspaceRegistry') || ctx.workspaceRegistry
      const ids = registry?.archivedSessionIds
      return Array.isArray(ids) ? ids.map(String) : []
    } catch {
      return []
    }
  }

  function refreshArchivedSessions() {
    const next = new Set(readArchivedSessionIds())
    let changed = next.size !== state.archivedIds.size
    if (!changed) {
      for (const id of next) {
        if (!state.archivedIds.has(id)) { changed = true; break }
      }
    }
    if (!changed) return false
    state.archivedIds = next
    scheduleSnapshotBroadcast()
    return true
  }

  function scheduleSnapshotBroadcast() {
    if (state.disposed || state.snapshotTimer) return
    state.snapshotTimer = setTimeout(() => {
      state.snapshotTimer = null
      if (!state.disposed) broadcastSse('snapshot', buildSnapshot())
    }, 80)
    if (typeof state.snapshotTimer.unref === 'function') state.snapshotTimer.unref()
  }

  function pushRecentNotice(payload) {
    state.recentNotices.unshift(payload)
    if (state.recentNotices.length > 30) state.recentNotices.length = 30
  }

  function dispatchNotice(payload) {
    if (state.disposed) return
    if (payload?.sessionId && !payload.test && state.archivedIds.has(String(payload.sessionId))) return
    const enabled = state.settingsStore ? state.settingsStore.get().enabled : true
    if (!state.noticeGate.shouldDeliver(payload, { enabled, dshFocused: isDshFocusedNow() })) return
    pushRecentNotice(payload)
    broadcastSse('notice', payload)
  }

  function handleFocusTransition(isFocused) {
    if (isFocused === state.lastFocusState) return
    const wasFocused = state.lastFocusState
    state.lastFocusState = isFocused
    state.tracker?.setActiveSession(state.focusTracker.activeSessionId())
    broadcastSse('snapshot', buildSnapshot())

    // 切回后台时：仅对「尚未在桌面弹过卡片」的未处理审批补弹唯一一次提醒，之后切窗口绝不重弹。
    if (wasFocused && !isFocused && state.tracker) {
      for (const entry of state.tracker.entries.values()) {
        if (!entry.isMain || entry.approvals.size === 0) continue
        if (state.archivedIds.has(String(entry.id))) continue
        if (!state.noticeGate.shouldCatchUpApproval(entry.id)) continue
        const first = entry.approvals.values().next().value
        dispatchNotice({
          id: `appr-catchup-${entry.id}-${Math.round(entry.approvals.values().next().value?.startedAt || Date.now())}`,
          type: 'approval',
          tone: 'warn',
          sessionId: entry.id,
          title: entry.title || '会话',
          headlineZh: '需要确认权限',
          headlineEn: 'Permission approval needed',
          summary: first ? `${first.toolName}${first.reason ? ' · ' + first.reason : ''}` : '权限审批',
          toolName: first?.toolName || '',
          silent: false,
          catchUp: true,
          at: Date.now(),
        })
      }
      for (const entry of state.tracker.entries.values()) {
        if (!entry.isMain || entry.questions.size === 0) continue
        if (state.archivedIds.has(String(entry.id))) continue
        if (!state.noticeGate.shouldCatchUpQuestion(entry.id)) continue
        const firstQ = entry.questions.values().next().value
        dispatchNotice({
          id: `ques-catchup-${entry.id}-${Math.round(firstQ?.startedAt || Date.now())}`,
          type: 'question',
          tone: 'warn',
          sessionId: entry.id,
          title: entry.title || '会话',
          headlineZh: '需要你回答问题',
          headlineEn: 'Question needs your answer',
          summary: firstQ?.question || '模型向你提出了问题，请前往回答',
          silent: false,
          catchUp: true,
          at: Date.now(),
        })
      }
    }
  }

  function isSessionTurnOpen(sessionId) {
    try {
      const sessions = ctx.get('sessions')
      const agents = ctx.get('agents')
      const session = sessions?.get(sessionId)
      if (!session || !agents || typeof agents.turnBoundaryOf !== 'function') return false
      const b = agents.turnBoundaryOf(session)
      return b?.openTurnStartSeq !== null && b?.openTurnStartSeq !== undefined
    } catch {
      return false
    }
  }

  function getSessionMeta(sessionId) {
    try {
      const s = ctx.get('sessions')?.get(sessionId)
      if (!s) return null
      const h = s.header || {}
      return {
        cwd: h.cwd || '',
        isMain: !h.parentSession && !(h.delegationDepth > 0) && h.origin !== 'subagent',
        createdAt: h.createdAt || Date.now(),
      }
    } catch {
      return null
    }
  }

  function startOrb() {
    if (state.disposed || !state.settingsStore || !state.settingsStore.get().enabled) return
    if (state.orbChild && state.orbChild.exitCode === null) return
    if (state.orbStarting) return
    state.orbStarting = true

    mkdir(state.orbUserDataDir, { recursive: true }).then(async () => {
      if (state.disposed || !state.settingsStore.get().enabled) return
      const exe = await resolveOrbElectronExe()
      if (state.disposed || !state.settingsStore.get().enabled) return
      const origin = currentOrigin()
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      env.ORB_API_ORIGIN = origin
      env.ORB_TOKEN = state.token
      env.ORB_POSITION_FILE = state.positionFile
      env.ORB_INITIAL_VISIBLE = isDshFocusedNow() ? '0' : '1'

      logOrb(`spawning ${exe} (cwd=${state.dataDir})`)
      let child
      try {
        child = spawn(exe, [
          `--user-data-dir=${state.orbUserDataDir}`,
          '--autoplay-policy=no-user-gesture-required',
          '--disable-background-timer-throttling',
          '--disable-renderer-backgrounding',
        ], {
          cwd: state.dataDir || os.tmpdir(),
          env,
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        })
      } catch (err) {
        logOrb(`spawn threw: ${err?.message || err}`)
        return
      }

      state.orbChild = child
      state.orbStarting = false
      logOrb(`spawned pid=${child.pid}`)
      // 进程稳定存活 20 秒后重置退避计数，避免偶发启动失败永久卡在 30s 退避
      const stableTimer = setTimeout(() => {
        if (state.orbChild === child && child.exitCode === null) state.orbRestartAttempts = 0
      }, 20000)
      if (typeof stableTimer.unref === 'function') stableTimer.unref()
      child.stdout?.on('data', (d) => logOrb(d))
      child.stderr?.on('data', (d) => logOrb(d))
      child.on('error', (err) => logOrb(`child error: ${err?.message || err}`))
      child.on('exit', (code, signal) => {
        logOrb(`child exited code=${code} signal=${signal}`)
        if (state.orbChild !== child) return
        state.orbChild = null
        scheduleSnapshotBroadcast()
        if (!state.disposed && state.settingsStore?.get().enabled) {
          const delay = Math.min(30000, 1000 * 2 ** Math.min(state.orbRestartAttempts++, 5))
          state.orbRestartTimer = setTimeout(() => {
            state.orbRestartTimer = null
            startOrb()
          }, delay)
          if (typeof state.orbRestartTimer.unref === 'function') state.orbRestartTimer.unref()
        }
      })
      scheduleSnapshotBroadcast()
    }).catch((err) => {
      logOrb(`orb init error: ${err?.message || err}`)
    }).finally(() => {
      state.orbStarting = false
    })
  }

  function stopOrb() {
    if (state.orbRestartTimer) {
      clearTimeout(state.orbRestartTimer)
      state.orbRestartTimer = null
    }
    const child = state.orbChild
    state.orbChild = null
    if (child && child.exitCode === null && child.pid) {
      logOrb(`stopping orb pid=${child.pid}`)
      if (process.platform === 'win32') {
        try {
          const tk = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
          tk.on('error', () => {})
          tk.unref()
        } catch { /* fallback below */ }
      }
      try { child.kill() } catch {}
    }
    scheduleSnapshotBroadcast()
  }

  // ---------------- HTTP API ----------------

  function corsHeaders(origin) {
    return {
      'Access-Control-Allow-Origin': origin || '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Orb-Token',
      'Access-Control-Max-Age': '600',
      'Vary': 'Origin',
    }
  }

  function sendJson(res, status, payload, extraHeaders = {}) {
    const origin = res._allowedOrigin || ''
    try {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...corsHeaders(origin),
        ...extraHeaders,
      })
      res.end(JSON.stringify(payload))
    } catch { /* socket closed */ }
  }

  function hasToken(req, url) {
    return url.searchParams.get('token') === state.token || req.headers['x-orb-token'] === state.token
  }

  async function handleHttp(req, res) {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : ''
    res._allowedOrigin = origin || '*'
    // 允许 loopback 浏览器来源与本地 file:// 悬浮球窗口（Origin: null）；其余跨站来源拒绝。
    if (origin && !isLoopbackOrigin(origin)) {
      return sendJson(res, 403, { ok: false, error: 'forbidden origin' })
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders(origin || '*'))
      res.end()
      return
    }

    let url
    try { url = new URL(req.url || '/', 'http://127.0.0.1') } catch {
      return sendJson(res, 400, { ok: false, error: 'bad url' })
    }
    let rel = url.pathname.startsWith(API_PREFIX) ? url.pathname.slice(API_PREFIX.length) : url.pathname
    if (rel.length > 1 && rel.endsWith('/')) rel = rel.slice(0, -1)

    try {
      // Client 端同源配置（从同源页面读取 token；禁止 file:// 页面偷取 token）
      if (rel === '/client-config' && req.method === 'GET') {
        if (origin === 'null') return sendJson(res, 403, { ok: false, error: 'file origin cannot read client token' })
        return sendJson(res, 200, { ok: true, token: state.token, settings: state.settingsStore.get(), state: buildSnapshot() })
      }

      if (rel === '/sound.js' && req.method === 'GET') {
        if (!hasToken(req, url) && !origin) return sendJson(res, 401, { ok: false, error: 'unauthorized' })
        return sendJs(res)
      }

      if (!hasToken(req, url)) return sendJson(res, 401, { ok: false, error: 'unauthorized' })

      if (rel === '/state' && req.method === 'GET') {
        return sendJson(res, 200, buildSnapshot())
      }

      if (rel === '/events' && req.method === 'GET') {
        const headers = {
          ...corsHeaders(origin || '*'),
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
        }
        attachSseClient(state, req, res, url, headers, buildSnapshot, writeSseEvent)
        return
      }

      if (rel === '/custom-sound' && req.method === 'GET') {
        const soundPath = state.settingsStore.get().customSoundPath
        if (!soundPath) return sendJson(res, 404, { ok: false, error: '未设置自定义音频路径' })
        const ext = extname(soundPath).toLowerCase()
        const mime = AUDIO_MIME[ext]
        if (!mime) return sendJson(res, 400, { ok: false, error: '不支持的音频格式（支持 mp3/wav/ogg/m4a/aac/flac）' })
        let st
        try { st = statSync(soundPath) } catch { return sendJson(res, 404, { ok: false, error: '音频文件不存在' }) }
        if (!st.isFile() || st.size > 30 * 1024 * 1024) return sendJson(res, 400, { ok: false, error: '音频文件无效或超过 30MB' })
        res.writeHead(200, {
          'Content-Type': mime,
          'Content-Length': String(st.size),
          'Cache-Control': 'no-store',
          ...corsHeaders(origin || '*'),
        })
        const stream = createReadStream(soundPath)
        stream.on('error', () => { try { res.end() } catch {} })
        stream.pipe(res)
        return
      }

      if (req.method === 'POST') {
        const raw = await readBody(req)
        let body = {}
        if (raw && raw.trim()) {
          try { body = JSON.parse(raw) } catch { return sendJson(res, 400, { ok: false, error: '请求体不是合法 JSON' }) }
        }

        if (rel === '/settings') {
          const patch = body && typeof body.patch === 'object' && body.patch !== null ? body.patch : body
          const candidate = ('customSoundPath' in patch)
            ? (typeof patch.customSoundPath === 'string' ? patch.customSoundPath.trim() : '')
            : state.settingsStore.get().customSoundPath
          // 仅修改音色/音量等其他字段时不因历史路径重复拦截；显式提交 customSoundPath 时严格校验文件。
          if ('customSoundPath' in patch && candidate) {
            const ext = extname(candidate).toLowerCase()
            if (!AUDIO_MIME[ext]) {
              return sendJson(res, 400, { ok: false, error: '自定义音频格式不支持（支持 mp3/wav/ogg/m4a/aac/flac）' })
            }
            try {
              const st = statSync(candidate)
              if (!st.isFile() || st.size <= 0 || st.size > 30 * 1024 * 1024) {
                return sendJson(res, 400, { ok: false, error: '自定义音频文件为空或超过 30MB' })
              }
            } catch {
              return sendJson(res, 400, { ok: false, error: `自定义音频文件不存在：${candidate}` })
            }
          }
          const result = state.settingsStore.update(patch)
          if (!result.ok) return sendJson(res, 400, { ok: false, error: result.issues.join('；'), issues: result.issues })
          return sendJson(res, 200, { ok: true, settings: result.value })
        }

        if (rel === '/focus') {
          const prevFocused = state.lastFocusState
          state.focusTracker.reportFocus({
            reporterId: String(body.reporterId || 'default').slice(0, 80),
            focused: Boolean(body.focused),
            hidden: Boolean(body.hidden),
            activeSessionId: body.activeSessionId ? String(body.activeSessionId) : null,
          })
          state.tracker?.setActiveSession(state.focusTracker.activeSessionId())
          const nowFocused = isDshFocusedNow()
          if (nowFocused !== prevFocused || nowFocused !== state.lastFocusState) {
            handleFocusTransition(nowFocused)
          } else {
            scheduleSnapshotBroadcast()
          }
          return sendJson(res, 200, { ok: true, dshFocused: nowFocused })
        }

        if (rel === '/orb-action') {
          if (body.action === 'open-session' && body.sessionId) {
            const sessionId = String(body.sessionId)
            broadcastSse('open-session', { sessionId })
            const hasClientListener = state.sseClients.size > countOrbSse()
            if (!hasClientListener) {
              return sendJson(res, 409, { ok: false, error: 'DSH 主界面未在线，无法切换会话' })
            }
            focusDshMainWindow({ excludePids: state.orbChild?.pid ? [state.orbChild.pid] : [] }).catch(() => {})
            return sendJson(res, 200, { ok: true, clientListener: true })
          }
          if (body.action === 'reset-position') {
            broadcastSse('orb-command', { command: 'reset-position' })
            return sendJson(res, 200, { ok: true })
          }
          if (body.action === 'preview-panel') {
            if (!state.settingsStore.get().enabled || !state.orbChild || state.orbChild.exitCode !== null) {
              return sendJson(res, 409, { ok: false, error: '悬浮球未运行，请先开启「启用悬浮球」总开关' })
            }
            if (countOrbSse() === 0) {
              return sendJson(res, 409, { ok: false, error: '桌面悬浮球尚未连上实时通道，请 1–2 秒后再试' })
            }
            broadcastSse('orb-command', { command: 'preview-panel' })
            return sendJson(res, 200, { ok: true, deliveredToOrb: true })
          }
          if (body.action === 'preview-tones') {
            if (!state.settingsStore.get().enabled || !state.orbChild || state.orbChild.exitCode !== null) {
              return sendJson(res, 409, { ok: false, error: '悬浮球未运行，请先开启「启用悬浮球」总开关' })
            }
            if (countOrbSse() === 0) {
              return sendJson(res, 409, { ok: false, error: '桌面悬浮球尚未连上实时通道，请 1–2 秒后再试' })
            }
            broadcastSse('orb-command', { command: 'preview-tones' })
            return sendJson(res, 200, { ok: true, deliveredToOrb: true })
          }
          return sendJson(res, 400, { ok: false, error: '未知的 action' })
        }

        if (rel === '/test-notify') {
          if (!state.settingsStore.get().enabled) {
            return sendJson(res, 409, { ok: false, error: '「启用悬浮球」总开关当前为关闭，请先开启后再测试' })
          }
          if (!state.orbChild || state.orbChild.exitCode !== null) {
            return sendJson(res, 409, { ok: false, error: '桌面悬浮球进程未运行，请稍候或重新开启总开关' })
          }
          if (countOrbSse() === 0 && !(state.orbHeartbeat.at && Date.now() - state.orbHeartbeat.at < 10000)) {
            return sendJson(res, 409, { ok: false, error: '桌面悬浮球尚未连上实时通道，请 1–2 秒后再试' })
          }
          const kind = body.kind === 'approval' || body.kind === 'question' ? body.kind : 'completed'
          const notice = {
            id: `test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: kind,
            tone: kind === 'completed' ? 'success' : 'warn',
            sessionId: null,
            test: true,
            title: kind === 'approval' ? '权限审批提醒（测试）' : (kind === 'question' ? '提问提醒（测试）' : '测试会话'),
            headlineZh: kind === 'approval' ? '需要确认权限（测试）' : (kind === 'question' ? '需要你回答问题（测试）' : '会话已完成（测试）'),
            summary: kind === 'approval'
              ? 'pwsh · 这是一个权限审批测试提醒，验证黄色弹卡与审批提示音。'
              : (kind === 'question' ? '接下来用哪个方案继续：方案 A 还是方案 B？（提问提醒测试）' : '这是一条测试提醒，说明悬浮球弹卡与提示音链路正常。'),
            force: true,
            silent: Boolean(body.silent),
            at: Date.now(),
          }
          broadcastSse('notice', notice)
          return sendJson(res, 200, { ok: true, notice })
        }

        if (rel === '/orb-heartbeat') {
          state.orbHeartbeat = {
            at: Date.now(),
            audioState: String(body.audioState || 'unknown'),
            soundCount: Number(body.soundCount || 0) || 0,
            lastSoundAt: Number(body.lastSoundAt || 0) || 0,
            visible: Boolean(body.visible),
            sseState: typeof body.sseState === 'number' ? body.sseState : -1,
            esOpenCount: Number(body.esOpenCount) || 0,
            esErrCount: Number(body.esErrCount) || 0,
            sseUrlTail: String(body.sseUrlTail || '').slice(0, 160),
          }
          state.orbRestartAttempts = 0
          return sendJson(res, 200, { ok: true })
        }
      }

      return sendJson(res, 404, { ok: false, error: 'not found' })
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: String(err?.message || err) })
    }
  }

  function sendJs(res) {
    const origin = res._allowedOrigin || '*'
    try {
      const code = readFileSync(join(ORB_DIR, 'sound.js'), 'utf8')
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-cache',
        ...corsHeaders(origin),
      })
      res.end(code)
    } catch (err) {
      sendJson(res, 500, { ok: false, error: String(err?.message || err) })
    }
  }

  function handleOrbStatic(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405); res.end(); return
    }
    try {
      const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
      const key = pathname.startsWith(ORB_STATIC_PREFIX) ? pathname.slice(ORB_STATIC_PREFIX.length) : '/'
      let filePath = null
      let mime = 'application/octet-stream'
      const entry = ORB_STATIC_FILES[key]
      if (entry) {
        filePath = join(ORB_DIR, entry[0])
        mime = entry[1]
      } else if (key.startsWith('/assets/')) {
        const rel = decodeURIComponent(key)
        const m = ORB_ASSET_MIME[extname(rel).toLowerCase()]
        const abs = resolve(ORB_DIR, '.' + rel)
        const root = resolve(ORB_DIR) + sep
        if (m && abs.startsWith(root) && existsSync(abs) && statSync(abs).isFile()) {
          filePath = abs
          mime = m
        }
      }
      if (!filePath) { res.writeHead(404); res.end('not found'); return }
      const content = readFileSync(filePath)
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' })
      res.end(req.method === 'HEAD' ? undefined : content)
    } catch (err) {
      res.writeHead(500); res.end(String(err?.message || err))
    }
  }

  // ---------------- Init & Effects ----------------

  const initPromise = (async () => {
    const dataDir = join(os.homedir(), '.dsh', 'plugin-data', 'dsh-progress-orb')
    await mkdir(dataDir, { recursive: true })
    state.dataDir = dataDir
    state.positionFile = join(dataDir, 'orb-position.json')
    state.orbUserDataDir = join(dataDir, 'electron-user-data')

    const settingsStore = new SettingsStore(join(dataDir, 'settings.json'))
    await settingsStore.load()
    if (state.disposed) return
    state.settingsStore = settingsStore

    const focusTracker = new FocusTracker({
      onChange: () => { if (!state.disposed) handleFocusTransition(isDshFocusedNow()) },
    })
    state.focusTracker = focusTracker
    try { state.dshGuiExe = await detectDshGuiExe() } catch { state.dshGuiExe = '' }
    // 写入全局 process.env：即使热重载时 Node 的 ESM 缓存复用了旧版 foreground.js，也能透传给 PowerShell 探测脚本
    if (state.dshGuiExe) process.env.ORB_DSH_GUI_EXE = state.dshGuiExe
    if (state.disposed) return
    state.foreground = new OsForegroundTracker({
      getExcludePid: () => (state.orbChild && state.orbChild.exitCode === null ? state.orbChild.pid : 0),
      getDshExePath: () => state.dshGuiExe || '',
      onChange: () => {
        if (state.disposed) return
        handleFocusTransition(isDshFocusedNow())
      },
      pollMs: 500,
    })

    state.archivedIds = new Set(readArchivedSessionIds())
    const tracker = new ProgressTracker({
      getSessionMeta,
      isTurnOpen: isSessionTurnOpen,
      isSessionArchived: (sessionId) => state.archivedIds.has(String(sessionId)),
      emitNotice: dispatchNotice,
      onChange: scheduleSnapshotBroadcast,
      settleMs: 2000,
    })
    state.tracker = tracker

    // 初始回填已存在的会话（replay 模式不会触发声音提醒）
    try {
      for (const s of ctx.get('sessions')?.list?.() || []) tracker.hydrateSession(s)
    } catch { /* ignore */ }

    let lastEnabled = settingsStore.get().enabled
    settingsStore.onChange((next) => {
      if (state.disposed) return
      if (next.enabled !== lastEnabled) {
        lastEnabled = next.enabled
        if (next.enabled) startOrb()
        else stopOrb()
      }
      scheduleSnapshotBroadcast()
    })

    state.ssePingTimer = setInterval(() => {
      for (const res of Array.from(state.sseClients)) {
        try { res.write(': ping\n\n') } catch { state.sseClients.delete(res) }
      }
    }, 15000)
    if (typeof state.ssePingTimer.unref === 'function') state.ssePingTimer.unref()

    state.sweepTimer = setInterval(() => {
      if (state.disposed) return
      if (state.tracker && state.noticeGate) {
        const pending = new Set()
        const pendingQ = new Set()
        for (const e of state.tracker.entries.values()) {
          if (e.isMain && e.approvals.size > 0) pending.add(e.id)
          if (e.isMain && e.questions.size > 0) pendingQ.add(e.id)
        }
        state.noticeGate.prune(pending, pendingQ)
      }
      const now = Date.now()
      let changed = false
      for (const [id, r] of state.focusTracker.reporters.entries()) {
        if (now - r.lastSeen > focusTracker.timeoutMs * 2) {
          state.focusTracker.reporters.delete(id)
          changed = true
        }
      }
      if (changed) {
        handleFocusTransition(isDshFocusedNow())
      } else {
        handleFocusTransition(isDshFocusedNow())
      }
      refreshArchivedSessions()
      state.tracker.setActiveSession(focusTracker.activeSessionId())
    }, 500)
    if (typeof state.sweepTimer.unref === 'function') state.sweepTimer.unref()

    state.initialized = true
    startOrb()
    scheduleSnapshotBroadcast()
  })().catch((err) => {
    console.error('[dsh-progress-orb] init failed:', err)
  })

  // HTTP routes via webServer (optional in headless assemblies)
  ctx.inject(['webServer'], (child) => {
    child.effect(() => {
      try { state.origin = String(child.webServer.getOrigin?.() || '').replace(/\/$/, '') } catch {}
      const dispose = child.webServer.register({
        kind: 'prefix',
        path: API_PREFIX,
        auth: 'anonymous',
        handler: handleHttp,
      })
      const disposeStatic = child.webServer.register({
        kind: 'prefix',
        path: ORB_STATIC_PREFIX,
        auth: 'anonymous',
        handler: handleOrbStatic,
      })
      return () => {
        if (typeof dispose === 'function') {
          try { dispose() } catch {}
        }
        if (typeof disposeStatic === 'function') {
          try { disposeStatic() } catch {}
        }
      }
    }, 'dsh-progress-orb: http routes')
  })

  // Host event wiring, all effect-scoped for clean uninstall/disable
  ctx.effect(() => {
    const offs = []
    const safeOn = (event, fn) => {
      try {
        const off = ctx.on(event, fn)
        offs.push(() => { try { off() } catch {} })
      } catch (err) {
        console.warn(`[dsh-progress-orb] cannot listen ${event}:`, err?.message || err)
      }
    }

    safeOn('session/event', (session, event) => {
      try {
        if (!session || !session.id || !state.tracker) return
        if (!state.tracker.entries.has(session.id)) state.tracker.hydrateSession(session)
        state.tracker.onSessionEvent(session.id, event)
      } catch (err) {
        console.warn('[dsh-progress-orb] session/event handler error:', err?.message || err)
      }
    })

    safeOn('session/created', (session) => {
      try {
        if (session && state.tracker) state.tracker.hydrateSession(session)
      } catch {}
    })

    safeOn('session/disposed', (session) => {
      try {
        if (session && state.tracker) state.tracker.removeSession(session.id)
      } catch {}
    })

    safeOn('domain/changed', () => {
      refreshArchivedSessions()
    })

    safeOn('agent/status', (payload) => {
      try {
        if (payload?.agent?.id && state.tracker) state.tracker.onAgentStatus(payload.agent.id, payload.status)
      } catch {}
    })

    safeOn('approval/request', async (req, next) => {
      const sessionId = req?.agent?.id
      if (!sessionId || typeof next !== 'function') return typeof next === 'function' ? next() : undefined
      const reasonObj = req.displayReason
      const reasonText = reasonObj
        ? (reasonObj['zh-CN'] || reasonObj.zh || reasonObj['zh-Hans'] || reasonObj.en || '')
        : (req.reason || '')
      // DSH's approval hook is a waterfall: beginApproval must never throw, and the
      // notice id is built from this token, so it has to be a unique string.
      const token = randomBytes(8).toString('hex')
      const end = state.tracker
        ? state.tracker.beginApproval(sessionId, token, { toolName: req.toolName || '工具', reason: reasonDisplayText({ zh: reasonText }) || String(reasonText || '') })
        : () => {}
      try {
        return await next()
      } finally {
        end()
      }
    })

    safeOn('user-questions/request', async (req, next) => {
      const sessionId = req?.agent?.id
      if (!sessionId || typeof next !== 'function') return typeof next === 'function' ? next() : undefined
      const q = Array.isArray(req.questions) && req.questions.length ? req.questions[0] : null
      // Unique string token per question request: repeated questions in one session
      // must each get their own notice id, otherwise NoticeGate drops the second one.
      const token = randomBytes(8).toString('hex')
      const end = state.tracker
        ? state.tracker.beginQuestion(sessionId, token, { question: q?.question || q?.header || '' })
        : () => {}
      try {
        return await next()
      } finally {
        end()
      }
    })

    return () => {
      for (const off of offs) off()
    }
  }, 'dsh-progress-orb: host event listeners')

  // Diagnostics handle (keeps initPromise referenced & allows state inspection in dev tools)
  state.handlers.set('init', initPromise)

  ctx.effect(() => {
    return () => {
      state.disposed = true
      for (const t of [state.snapshotTimer, state.ssePingTimer, state.sweepTimer, state.orbRestartTimer]) {
        if (t) clearTimeout(t)
      }
      state.tracker?.dispose()
      state.focusTracker?.clear()
      state.foreground?.dispose()
      for (const res of Array.from(state.sseClients)) {
        try { res.end() } catch {}
      }
      state.sseClients.clear()
      stopOrb()
    }
  }, 'dsh-progress-orb: teardown')
}
