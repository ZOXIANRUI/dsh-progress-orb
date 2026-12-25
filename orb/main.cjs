'use strict'

const { app, BrowserWindow, ipcMain, screen } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.setAppUserModelId('dsh.progress.orb')

const COLLAPSED_SIZE = { width: 76, height: 76 }
const DEFAULT_OFFSETS = { rightOffset: 32, bottomOffset: 32 }

let win = null
let offsets = { ...DEFAULT_OFFSETS }
const positionFile = process.env.ORB_POSITION_FILE || ''
let visibleWanted = process.env.ORB_INITIAL_VISIBLE !== '0'
let dragState = null
let pendingSize = null
let cachedAudioState = 'unknown'
let cachedViewState = {}

function loadOffsets() {
  if (!positionFile) return
  try {
    const raw = JSON.parse(fs.readFileSync(positionFile, 'utf8'))
    if (Number.isFinite(raw.rightOffset) && Number.isFinite(raw.bottomOffset)) {
      offsets = {
        rightOffset: Math.max(0, Math.min(5000, raw.rightOffset)),
        bottomOffset: Math.max(0, Math.min(5000, raw.bottomOffset)),
      }
    }
  } catch { /* default offsets */ }
}

function saveOffsets() {
  if (!positionFile) return
  try {
    fs.mkdirSync(path.dirname(positionFile), { recursive: true })
    fs.writeFileSync(positionFile, JSON.stringify(offsets, null, 2), 'utf8')
  } catch (err) {
    console.error('[orb] failed to save position:', err?.message || err)
  }
}

function workAreaForAnchor() {
  if (win && !win.isDestroyed()) {
    const b = win.getBounds()
    // 悬浮球始终位于窗口底部；以底部球体位置选屏，避免展开面板向上撑高时误判切换显示器。
    const anchor = { x: b.x + b.width - 38, y: b.y + b.height - 38 }
    return screen.getDisplayNearestPoint(anchor).workArea
  }
  return screen.getPrimaryDisplay().workArea
}

function boundsFromAnchor(width, height) {
  const wa = workAreaForAnchor()
  const rOff = Math.max(0, Math.min(Math.max(0, wa.width - width), offsets.rightOffset))
  const bOff = Math.max(0, Math.min(Math.max(0, wa.height - height), offsets.bottomOffset))
  const rightX = wa.x + wa.width - rOff
  const bottomY = wa.y + wa.height - bOff
  let x = Math.round(rightX - width)
  let y = Math.round(bottomY - height)
  x = Math.max(wa.x, Math.min(x, wa.x + Math.max(0, wa.width - width)))
  y = Math.max(wa.y, Math.min(y, wa.y + Math.max(0, wa.height - height)))
  return { x, y, width: Math.round(width), height: Math.round(height) }
}

function updateOffsetsFromBounds(b) {
  const wa = workAreaForAnchor()
  offsets = {
    rightOffset: Math.max(0, Math.round(wa.x + wa.width - (b.x + b.width))),
    bottomOffset: Math.max(0, Math.round(wa.y + wa.height - (b.y + b.height))),
  }
}

function applySize(width, height) {
  if (!win || win.isDestroyed()) return
  const w = Math.max(76, Math.min(800, Math.round(width || 76)))
  const h = Math.max(76, Math.min(900, Math.round(height || 76)))
  if (dragState) {
    pendingSize = { width: w, height: h }
    return
  }
  const b = win.getBounds()
  if (b.width === w && b.height === h) return
  win.setBounds(boundsFromAnchor(w, h), false)
}

function createWindow() {
  loadOffsets()
  win = new BrowserWindow({
    ...COLLAPSED_SIZE,
    ...boundsFromAnchor(COLLAPSED_SIZE.width, COLLAPSED_SIZE.height),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    focusable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      sandbox: false,
    },
  })

  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  win.on('blur', () => {
    // 窗口失焦时同时清掉未结束的拖拽状态，避免拖拽残留导致后续点击不展开。
    if (dragState) {
      dragState = null
      if (pendingSize && win && !win.isDestroyed()) {
        win.setBounds(boundsFromAnchor(pendingSize.width, pendingSize.height), false)
        pendingSize = null
      }
      if (win && !win.isDestroyed()) updateOffsetsFromBounds(win.getBounds())
      saveOffsets()
    }
    if (win && !win.isDestroyed()) win.webContents.send('orb:blurred')
  })

  win.webContents.on('render-process-gone', (_e, details) => {
    console.error('[orb] renderer gone:', details?.reason)
    setTimeout(() => {
      if (win && !win.isDestroyed()) {
        win.webContents.reload()
      }
    }, 1000)
  })

  const origin = (process.env.ORB_API_ORIGIN || '').replace(/\/$/, '')
  const target = origin
    ? win.loadURL(`${origin}/dsh-progress-orb/orb/index.html`)
    : win.loadFile(path.join(__dirname, 'index.html'))
  target.then(() => {
    if (visibleWanted) win.showInactive()
    win.webContents.send('orb:config-ready')
  }).catch((err) => {
    console.error('[orb] load page failed:', err)
    win.loadFile(path.join(__dirname, 'index.html')).catch(() => {})
  })

  screen.on('display-metrics-changed', () => {
    if (win && !win.isDestroyed()) win.setBounds(boundsFromAnchor(win.getBounds().width, win.getBounds().height), false)
  })
}

ipcMain.handle('orb:get-config', () => ({
  origin: process.env.ORB_API_ORIGIN || '',
  token: process.env.ORB_TOKEN || '',
  audioState: cachedAudioState,
}))

ipcMain.on('orb:set-visible', (_e, visible) => {
  visibleWanted = Boolean(visible)
  if (!win || win.isDestroyed()) return
  if (visibleWanted) {
    if (!win.isVisible()) {
      const b = win.getBounds()
      win.setBounds(boundsFromAnchor(b.width, b.height), false)
      win.showInactive()
    }
  } else {
    if (dragState) {
      dragState = null
      pendingSize = null
    }
    if (win.isVisible()) win.hide()
  }
})

ipcMain.on('orb:set-size', (_e, { width, height }) => {
  applySize(width, height)
})

ipcMain.on('orb:drag-start', () => {
  if (!win || win.isDestroyed()) return
  dragState = {
    startCursor: screen.getCursorScreenPoint(),
    startBounds: win.getBounds(),
  }
})

ipcMain.on('orb:drag-move', () => {
  if (!dragState || !win || win.isDestroyed()) return
  const cursor = screen.getCursorScreenPoint()
  const dx = cursor.x - dragState.startCursor.x
  const dy = cursor.y - dragState.startCursor.y
  const x = dragState.startBounds.x + dx
  const y = dragState.startBounds.y + dy
  win.setBounds({ x, y, width: dragState.startBounds.width, height: dragState.startBounds.height }, false)
  updateOffsetsFromBounds(win.getBounds())
})

ipcMain.on('orb:drag-end', () => {
  if (!dragState) return
  dragState = null
  if (win && !win.isDestroyed()) {
    if (pendingSize) {
      win.setBounds(boundsFromAnchor(pendingSize.width, pendingSize.height), false)
      pendingSize = null
    }
    updateOffsetsFromBounds(win.getBounds())
  }
  saveOffsets()
})

ipcMain.on('orb:reset-position', () => {
  offsets = { ...DEFAULT_OFFSETS }
  saveOffsets()
  if (win && !win.isDestroyed()) {
    const b = win.getBounds()
    win.setBounds(boundsFromAnchor(b.width, b.height), false)
  }
})

ipcMain.on('orb:telemetry', (_e, info) => {
  if (info && typeof info === 'object') {
    if (typeof info.audioState === 'string') cachedAudioState = info.audioState
    cachedViewState = info
  }
})

app.whenReady().then(() => {
  createWindow()
})

app.on('window-all-closed', () => {
  // Keep process alive until Host kills it; window is only hidden, never user-closed.
})

process.on('SIGTERM', () => {
  try { if (win && !win.isDestroyed()) win.destroy() } catch {}
  app.quit()
})
