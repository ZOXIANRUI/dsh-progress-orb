/* global OrbSound */
(function () {
  'use strict'

  const nativeApi = window.orbNative
  const toastsEl = document.getElementById('toasts')
  const panelEl = document.getElementById('panel')
  const panelTitleEl = document.getElementById('panel-title')
  const panelDotEl = document.getElementById('panel-dot')
  const sessionListEl = document.getElementById('session-list')
  const ballEl = document.getElementById('ball')
  const ballIconEl = document.getElementById('ball-icon')
  const ballBadgeEl = document.getElementById('ball-badge')
  const ringFgEl = document.getElementById('ring-fg')
  const rootEl = document.getElementById('root')
  const ballWrapEl = document.getElementById('ball-wrap')
  const robotFaceEl = document.getElementById('robot-face')
  const whaleLogoEl = document.getElementById('whale-logo')
  const fatfishWrapEl = document.getElementById('fatfish-wrap')
  const fatfishImgEl = document.getElementById('fatfish-img')
  const fatfishDotEl = document.getElementById('fatfish-dot')
  const ballLabelEl = document.getElementById('ball-label')
  const miniFillEl = document.getElementById('mini-fill')

  let config = { origin: '', token: '' }
  let snapshot = { settings: {}, dshFocused: false, activeSessionId: null, sessions: [], counts: {} }
  let expanded = false
  let connected = false
  let lastAudioState = 'unknown'
  let lastSoundCount = 0
  let lastSoundAt = 0
  let lastSoundAttemptAt = 0
  const seenNoticeIds = new Set()
  const lastSessionToastAt = new Map()
  let previewUntil = 0
  let toasts = [] // { key, payload, expiresAt (null = 审批未处理常驻) }
  let dismissedApprovalSessions = new Set()
  let renderedToastCount = 0
  let lastToastDomSig = '__init__'
  let previewTimer = null
  let lastSentW = 0
  let lastSentH = 0
  let currentEs = null
  let esOpenCount = 0
  let esErrCount = 0
  let lastEsUrl = ''

  const API = () => config.origin.replace(/\/$/, '') + '/dsh-progress-orb/api'
  const withToken = (url) => url + (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(config.token)

  function phaseLabel(p) {
    switch (p) {
      case 'running': return '运行中'
      case 'approval': return '待你确认权限'
      case 'question': return '待你确认'
      case 'completed': return '已完成'
      case 'warn': return '需注意'
      default: return '空闲'
    }
  }

  function formatDuration(ms) {
    const s = Math.floor(ms / 1000)
    if (s < 60) return s + 's'
    const m = Math.floor(s / 60)
    return m + 'm' + (s % 60 ? ' ' + (s % 60) + 's' : '')
  }

  function filteredSessions() {
    // 空闲会话没有进度可看；已归档会话即使后端仍误带也不能出现在面板/计数中。
    const list = Array.isArray(snapshot.sessions)
      ? snapshot.sessions.filter((s) => s && s.phase !== 'idle' && !s.archived)
      : []
    const scope = snapshot.settings?.progressScope || 'all'
    if (scope !== 'current') return list
    // 与后端 filterSessionsForScope 同一规则：有当前会话时保留「当前 + 待审批/待回答」，
    // 没有当前会话时保留 running/approval/question，不能直接返回空数组把进展藏掉。
    const activeId = snapshot.activeSessionId
    if (activeId) {
      return list.filter((s) => s.id === activeId || s.phase === 'approval' || s.phase === 'question')
    }
    return list.filter((s) => s.phase === 'running' || s.phase === 'approval' || s.phase === 'question')
  }

  function mixHex(a, b, ratio) {
    try {
      const pa = parseInt(String(a).slice(1), 16)
      const pb = parseInt(String(b).slice(1), 16)
      const r = Math.round(((pa >> 16) & 255) * (1 - ratio) + ((pb >> 16) & 255) * ratio)
      const g = Math.round(((pa >> 8) & 255) * (1 - ratio) + ((pb >> 8) & 255) * ratio)
      const bl = Math.round((pa & 255) * (1 - ratio) + (pb & 255) * ratio)
      return '#' + [r, g, bl].map((n) => n.toString(16).padStart(2, '0')).join('')
    } catch {
      return a
    }
  }

  const VALID_ORB_STYLES = ['mascot']
  function isMascotStyle(k) { return k === 'mascot' }
  const MASCOT_IMAGES = {
    normal: './assets/pet/normal.png',
    approval: './assets/pet/approval.png',
    error: './assets/pet/error.png',
    completed: './assets/pet/completed.png',
  }
  const VALID_CARD_STYLES = ['glass', 'solid', 'neon', 'compact']
  let appliedAppearanceSig = ''
  let forcedTone = null
  let tonePreviewTimer = null
  let tonePreviewTimeout = null

  function applyAppearance() {
    const s = snapshot.settings || {}
    const cat = snapshot.appearance || {}
    const orbStyle = VALID_ORB_STYLES.includes(s.orbStyle) ? s.orbStyle : 'mascot'
    const cardStyle = VALID_CARD_STYLES.includes(s.cardStyle) ? s.cardStyle : 'glass'
    const orbPal = (cat.orbColors && cat.orbColors[s.orbColor]) || { c1: '#4f7cff', c2: '#8b5cf6', ring: '#7aa5ff', glow: 'rgba(99,102,241,0.45)' }
    const cardPal = (cat.cardColors && cat.cardColors[s.cardColor]) || null
    const motionOn = s.motionEnabled !== false
    const sig = JSON.stringify([orbStyle, cardStyle, s.orbColor, s.cardColor, s.orbSize, motionOn])
    if (sig === appliedAppearanceSig) return
    appliedAppearanceSig = sig

    rootEl.className = `root orb-style-${orbStyle} card-style-${cardStyle}` + (cardPal?.isLight ? ' light-surface' : '')
    rootEl.classList.toggle('ff-family', isMascotStyle(orbStyle))
    rootEl.classList.toggle('motion-off', !motionOn)
    const btnMotionEl = document.getElementById('btn-motion')
    if (btnMotionEl) {
      btnMotionEl.classList.toggle('off', !motionOn)
      btnMotionEl.title = motionOn ? '角色动效：开启（点击关闭）' : '角色动效：关闭（点击开启）'
      btnMotionEl.setAttribute('aria-pressed', motionOn ? 'true' : 'false')
    }

    const st = document.documentElement.style
    st.setProperty('--orb-c1', orbPal.c1)
    st.setProperty('--orb-c2', orbPal.c2)
    st.setProperty('--orb-hi', mixHex(orbPal.c1, '#ffffff', 0.42))
    st.setProperty('--orb-ring', orbPal.ring || orbPal.c1)
    st.setProperty('--orb-glow', orbPal.glow || 'rgba(79,124,255,0.4)')

    if (cardPal) {
      st.setProperty('--card-bg', cardPal.bg)
      st.setProperty('--card-solid-bg', cardPal.solidBg)
      st.setProperty('--card-surface', cardPal.surface)
      st.setProperty('--card-hover', cardPal.hover)
      st.setProperty('--card-text', cardPal.text)
      st.setProperty('--card-sub', cardPal.sub)
      st.setProperty('--card-muted', cardPal.muted)
      st.setProperty('--card-border', cardPal.border)
      st.setProperty('--card-accent', cardPal.accent)
      st.setProperty('--card-accent-soft', cardPal.accentSoft)
      st.setProperty('--track-bg', cardPal.isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.10)')
    }
  }

  function hasActiveSessions() {
    const list = filteredSessions()
    return list.some((s) => s && (
      s.phase === 'running' || s.phase === 'approval' || s.phase === 'question' ||
      (s.phase !== 'idle' && s.running)
    ))
  }

  function shouldShowWindow() {
    if (!snapshot.settings || snapshot.settings.enabled === false) return false
    if (Date.now() < previewUntil) return true
    const now = Date.now()
    const hasLiveToast = toasts.some((t) => t.expiresAt === null || t.expiresAt > now)
    // 用户主动展开面板时保持显示，不在鼠标底下突然关窗；否则无活跃会话且无提醒卡时隐藏。
    if (!expanded && !hasActiveSessions() && !hasLiveToast) return false
    return !snapshot.dshFocused
  }

  function requestSize(width, height) {
    const w = Math.max(76, Math.round(width))
    const h = Math.max(76, Math.round(height))
    if (w === lastSentW && h === lastSentH) return
    lastSentW = w
    lastSentH = h
    nativeApi.setSize(w, h)
  }

  function syncWindowSize() {
    panelEl.classList.toggle('hidden', !expanded)
    const show = shouldShowWindow()
    nativeApi.setVisible(show)
    if (!show) return

    const s = snapshot.settings || {}
    const orbStyle = VALID_ORB_STYLES.includes(s.orbStyle) ? s.orbStyle : 'mascot'
    const cardStyle = VALID_CARD_STYLES.includes(s.cardStyle) ? s.cardStyle : 'glass'
    const panelVisible = expanded
    panelEl.classList.toggle('hidden', !panelVisible)

    const rawSize = Number(s.orbSize)
    const orbSizePct = Number.isFinite(rawSize) ? Math.min(200, Math.max(50, rawSize)) : 100
    const boxPx = Math.round(64 * orbSizePct / 100)
    if (ballWrapEl) {
      ballWrapEl.style.width = boxPx + 'px'
      ballWrapEl.style.height = boxPx + 'px'
    }
    const collapsedW = boxPx + 24
    const collapsedH = boxPx + 24
    const wideW = (cardStyle === 'compact' ? 292 : 344) + 20
    if (!panelVisible && renderedToastCount === 0) {
      requestSize(collapsedW, collapsedH)
      return
    }

    // .panel 使用 flex:none（不收缩），所以这里同步读到的就是面板完整自然高度，
    // 不会形成“窗口小 → 面板被压扁 → 按压扁高度重设窗口”的越缩越细死循环。
    const availH = Math.max(480, (window.screen && window.screen.availHeight) || 900)
    const maxWindowH = Math.min(820, availH - 32)
    const panelH = panelVisible
      ? Math.min(430, Math.max(panelEl.offsetHeight || 0, panelEl.scrollHeight || 0, 120))
      : 0
    const toastH = renderedToastCount > 0 ? Math.min(240, toastsEl.offsetHeight || toastsEl.scrollHeight || 0) : 0
    const ballH = ballWrapEl.offsetHeight || (collapsedH - 20)
    const blocks = (panelVisible ? 1 : 0) + (renderedToastCount > 0 ? 1 : 0) + 1
    const height = Math.min(maxWindowH, Math.max(collapsedH, Math.ceil(20 + panelH + toastH + ballH + (blocks - 1) * 8)))
    requestSize(wideW, height)
  }

  /* WHALE_TONE_PURE_START */
  function whaleToneForSessions(list, connected) {
    if (connected === false) return 'normal'
    const arr = Array.isArray(list) ? list : []
    if (arr.some((s) => s && (s.phase === 'approval' || s.phase === 'question'))) return 'approval'
    if (arr.some((s) => s && s.phase === 'warn')) return 'error'
    // 正在运行的任务优先于刚完成的绿色状态：有进行中任务必须显示蓝色正常态，绝不误亮绿灯。
    if (arr.some((s) => s && (s.phase === 'running' || s.running === true))) return 'normal'
    // 仅当前处于 completed 阶段（完成保留期内）才显示绿色；空闲/历史完成记录回蓝色。
    if (arr.some((s) => s && s.phase === 'completed')) return 'completed'
    return 'normal'
  }
  /* WHALE_TONE_PURE_END */

  function renderBall() {
    applyAppearance()
    const list = filteredSessions()
    const hasApproval = list.some((s) => s.phase === 'approval')
    const hasQuestion = list.some((s) => s.phase === 'question')
    const running = list.filter((s) => s.phase === 'running').length
    const completed = list.filter((s) => s.phase === 'completed').length
    const warn = list.filter((s) => s.phase === 'warn').length

    ballEl.className = 'ball'
    let badge = ''
    let badgeHidden = true

    if (!connected) {
      ballEl.classList.add('offline')
      badge = '!'
      badgeHidden = false
    } else if (hasApproval) {
      ballEl.classList.add('approval')
      badge = list.filter((s) => s.phase === 'approval').length
      badgeHidden = false
    } else if (hasQuestion) {
      ballEl.classList.add('question')
      badge = list.filter((s) => s.phase === 'question').length
      badgeHidden = false
    } else if (running > 0) {
      ballEl.classList.add('running')
    } else if (completed > 0) {
      ballEl.classList.add('completed')
    } else if (warn > 0) {
      ballEl.classList.add('warn')
    } else {
      ballEl.classList.add('idle')
    }

    // 大肥鱼干饭娘四色角色图：蓝 normal=图2眯眼端饭，黄 approval=图4生气握拳，
    // 红 error=图3含泪委屈，绿 completed=图1开心张嘴。
    const realTone = whaleToneForSessions(list, connected)
    const toneKey = forcedTone || realTone || 'normal'
    for (const t of ['normal', 'approval', 'completed', 'error']) {
      ballEl.classList.toggle('whale-tone-' + t, toneKey === t)
    }
    if (fatfishImgEl && fatfishWrapEl) {
      const src = MASCOT_IMAGES[toneKey] || MASCOT_IMAGES.normal
      if (fatfishImgEl.getAttribute('src') !== src) fatfishImgEl.setAttribute('src', src)
      fatfishWrapEl.classList.remove('hidden')
    }
    if (fatfishDotEl) fatfishDotEl.classList.remove('hidden')
    if (robotFaceEl) robotFaceEl.classList.add('hidden')
    if (whaleLogoEl) whaleLogoEl.classList.add('hidden')
    if (ballIconEl) ballIconEl.classList.add('hidden')
    ballLabelEl.textContent = toneKey === 'approval' ? '待审批' : toneKey === 'error' ? '异常中断' : toneKey === 'completed' ? '已完成' : '正常'
    if (forcedTone) badgeHidden = true

    ballBadgeEl.classList.toggle('hidden', badgeHidden)
    ballBadgeEl.textContent = badge
  }

  function renderPanel() {
    const list = filteredSessions()
    const approvals = list.filter((s) => s.phase === 'approval').length
    const running = list.filter((s) => s.phase === 'running').length
    const questions = list.filter((s) => s.phase === 'question').length

    let titleText = '会话进度'
    let dotPhase = 'idle'
    if (approvals) { titleText = `${approvals} 个会话待你确认权限`; dotPhase = 'approval' }
    else if (questions) { titleText = `${questions} 个会话待你确认`; dotPhase = 'question' }
    else if (running) { titleText = `${running} 个会话运行中`; dotPhase = 'running' }
    else if (list.some((s) => s.phase === 'completed')) { titleText = '有会话刚完成'; dotPhase = 'completed' }

    panelTitleEl.textContent = titleText
    panelDotEl.className = 'status-dot ' + dotPhase
    sessionListEl.innerHTML = ''

    if (!connected && list.length) {
      const banner = document.createElement('div')
      banner.className = 'offline-banner'
      banner.textContent = '与 DSH 的连接已断开，正在重连…以下为最后一次已知状态'
      sessionListEl.appendChild(banner)
    }

    if (!list.length) {
      const empty = document.createElement('div')
      empty.className = 'empty-box'
      empty.textContent = !connected
        ? '正在连接 DSH 主程序…'
        : ((snapshot.settings?.progressScope === 'current')
          ? '当前没有打开的会话。请在 DSH 中打开一个会话查看进度。'
          : '当前没有运行中或最近完成的主会话。')
      sessionListEl.appendChild(empty)
      return
    }

    for (const s of list) {
      const card = document.createElement('div')
      card.className = 'session-card ' + s.phase
      card.tabIndex = connected ? 0 : -1
      card.setAttribute('role', 'button')
      card.title = (s.title || '会话') + '\n点击跳转到 DSH 中的该会话'

      const top = document.createElement('div')
      top.className = 'card-top'
      const t = document.createElement('div')
      t.className = 'card-title'
      t.textContent = s.title || '会话'
      t.title = s.title || ''
      const tag = document.createElement('span')
      tag.className = 'card-tag ' + s.phase
      tag.textContent = phaseLabel(s.phase)
      top.append(t, tag)
      card.appendChild(top)

      if (s.hasTodos && s.todos.total > 0) {
        const track = document.createElement('div')
        track.className = 'progress-track'
        const fill = document.createElement('div')
        fill.className = 'progress-fill'
        fill.style.width = s.todos.percent + '%'
        track.appendChild(fill)
        card.appendChild(track)
      } else if (s.phase === 'running') {
        const track = document.createElement('div')
        track.className = 'progress-track'
        const fill = document.createElement('div')
        fill.className = 'progress-fill indeterminate'
        track.appendChild(fill)
        card.appendChild(track)
      }

      const lineText = s.progressText || (s.phase === 'running' ? '正在思考与执行…' : s.phase === 'completed' ? '上一轮任务已完成' : '空闲，等待新任务')
      const line = document.createElement('div')
      line.className = 'card-line'
      line.textContent = lineText
      line.title = lineText
      card.appendChild(line)

      const sub = document.createElement('div')
      sub.className = 'card-sub'
      const left = document.createElement('span')
      left.textContent = s.hasTodos && s.todos.total > 0 ? `任务 ${s.todos.done}/${s.todos.total} (${s.todos.percent}%)` : (s.cwd ? s.cwd.split(/[\\/]/).pop() : '')
      left.title = s.cwd || ''
      const right = document.createElement('span')
      right.textContent = s.elapsedMs > 0 ? '本轮 ' + formatDuration(s.elapsedMs) : ''
      sub.append(left, right)
      card.appendChild(sub)

      const activate = () => { if (connected) openSession(s.id) }
      card.addEventListener('click', (ev) => { ev.stopPropagation(); activate() })
      card.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); activate() }
      })
      sessionListEl.appendChild(card)
    }
  }

  function sortedToasts() {
    // 审批提醒优先展示，避免被普通完成卡挤出前 3 条
    return toasts.slice().sort((a, b) => {
      const apA = a.payload.type === 'approval' ? 1 : 0
      const apB = b.payload.type === 'approval' ? 1 : 0
      return apB - apA
    })
  }

  function renderToasts() {
    const now = Date.now()
    if (toasts.length > 0) toasts = toasts.filter((t) => t.expiresAt === null || t.expiresAt > now)
    const ordered = sortedToasts()
    // 桌面每次只展示 1 张提醒卡，绝不叠罗汉
    const shown = ordered.slice(0, 1)
    renderedToastCount = shown.length
    toastsEl.classList.toggle('hidden', shown.length === 0)

    // 关键：同一张提醒卡的内容没变化时绝不重建 DOM，否则每秒定时器或 SSE 快照都会
    // 重新触发 CSS pop-in 弹入动画，看起来就像卡片不停地反复弹出。
    const first = shown[0]
    const sig = first
      ? JSON.stringify([
          first.key,
          first.payload.type,
          first.payload.tone,
          first.payload.test,
          first.payload.headlineZh,
          first.payload.title,
          first.payload.summary,
        ])
      : ''
    if (sig === lastToastDomSig) return
    lastToastDomSig = sig
    toastsEl.innerHTML = ''

    for (const item of shown) {
      const p = item.payload
      const isApproval = p.type === 'approval'
      const isQuestion = p.type === 'question'
      const isTest = Boolean(p.test)
      const el = document.createElement('div')
      el.className = 'toast ' + (isApproval ? 'approval' : (p.tone || 'completed'))

      const iconBox = document.createElement('div')
      iconBox.className = 'toast-icon'
      iconBox.textContent = isApproval ? '🔐' : (isQuestion ? '💬' : (p.tone === 'success' || p.type === 'completed' ? '✓' : '!'))

      const body = document.createElement('div')
      body.className = 'toast-body'
      body.tabIndex = 0
      body.setAttribute('role', 'button')
      body.title = isTest ? '测试预览卡片' : (isApproval ? '点击唤起 DSH 并跳转到该会话处理审批' : (isQuestion ? '点击唤起 DSH 并跳转到该会话回答问题' : '点击跳转到会话'))

      const headline = document.createElement('div')
      headline.className = 'toast-headline'
      headline.textContent = (isTest ? '[测试] ' : '') + (p.headlineZh || (isApproval ? '需要确认权限' : (isQuestion ? '需要你回答问题' : '会话已完成')))

      const st = document.createElement('div')
      st.className = 'toast-title'
      st.textContent = p.title || ''
      st.title = p.title || ''

      body.append(headline, st)
      if (p.summary) {
        const sum = document.createElement('div')
        sum.className = 'toast-summary'
        sum.textContent = p.summary
        sum.title = p.summary
        body.appendChild(sum)
      }
      const jump = document.createElement('div')
      jump.className = 'toast-jump'
      jump.textContent = isTest ? '测试预览 · 点右上角 × 关闭' : (isApproval ? '点击前往处理审批 →' : (isQuestion ? '点击前往回答 →' : '点击查看结果 →'))
      body.appendChild(jump)
      const activateBody = () => {
        if (isTest) {
          dismissToast(item.key, false)
        } else if (isApproval || isQuestion) {
          // 点击跳转处理审批：不抑制后续审批提醒，审批未处理切回后台仍会提醒
          if (p.sessionId) openSession(p.sessionId)
        } else {
          dismissToast(item.key, false)
          if (p.sessionId) openSession(p.sessionId)
        }
      }
      body.addEventListener('click', activateBody)
      body.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); activateBody() }
      })

      const close = document.createElement('button')
      close.className = 'toast-close'
      close.type = 'button'
      close.title = '关闭提醒'
      close.setAttribute('aria-label', '关闭提醒')
      close.textContent = '×'
      close.addEventListener('click', (ev) => {
        ev.stopPropagation()
        dismissToast(item.key, true)
      })

      el.append(iconBox, body, close)
      toastsEl.appendChild(el)
    }

  }

  function renderAll() {
    applyAppearance()
    renderToasts()
    renderBall()
    renderPanel()
    syncWindowSize()
  }

  function dismissToast(key, explicit) {
    const item = toasts.find((t) => t.key === key)
    if (explicit && item && item.payload.type === 'approval' && item.payload.sessionId && !item.payload.test) {
      dismissedApprovalSessions.add(item.payload.sessionId)
    }
    toasts = toasts.filter((t) => t.key !== key)
    renderAll()
  }

  function customSoundUrl(settings) {
    return settings.soundPreset === 'custom' && settings.customSoundPath
      ? withToken(`${API()}/custom-sound`) + '&rev=' + encodeURIComponent(settings.customSoundPath)
      : ''
  }

  function upsertNotice(payload) {
    const settings = snapshot.settings || {}
    const isApproval = payload.type === 'approval'
    const isQuestion = payload.type === 'question'
    const isTest = Boolean(payload.test)
    // 提醒到达即允许弹卡（例如会话刚完成由 running 变为 completed 时，卡片展示期间悬浮球保持可见）
    const show = shouldShowWindow() || payload.force === true || !snapshot.dshFocused
    if (!show) return

    // 渲染端二次兜底去重（防重连/重放/并发多事件）：同 id 或同会话同类 20 秒内只弹一次。
    if (!isTest && !payload.force) {
      if (payload.id) {
        if (seenNoticeIds.has(payload.id)) return
        seenNoticeIds.add(payload.id)
        if (seenNoticeIds.size > 500) seenNoticeIds.delete(seenNoticeIds.values().next().value)
      }
      if (payload.sessionId) {
        if (isApproval && toasts.some((t) => t.payload.type === 'approval' && t.payload.sessionId === payload.sessionId)) return
        if (isQuestion && toasts.some((t) => t.payload.type === 'question' && t.payload.sessionId === payload.sessionId)) return
        const sk = `${payload.type}:${payload.sessionId}`
        const nowMs = Date.now()
        if (nowMs - (lastSessionToastAt.get(sk) || 0) < 20000) return
        lastSessionToastAt.set(sk, nowMs)
      }
    }

    if (payload.force === true) {
      previewUntil = Date.now() + 12000
      if (previewTimer) clearTimeout(previewTimer)
      previewTimer = setTimeout(() => {
        // 预览结束后恢复桌面规则（已弹过的审批不会再次补弹）
        renderAll()
      }, 12050)
    }

    const tone = isApproval ? 'warn' : (payload.tone || (payload.type === 'completed' ? 'success' : 'warn'))
    const key = payload.id || `${payload.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

    if (isApproval && !isTest && payload.sessionId) {
      if (dismissedApprovalSessions.has(payload.sessionId) && !payload.force) return
      toasts = toasts.filter((t) => !(t.payload.type === 'approval' && t.payload.sessionId === payload.sessionId))
    } else if (payload.type === 'completed' && payload.sessionId) {
      toasts = toasts.filter((t) => !(t.payload.type === 'completed' && t.payload.sessionId === payload.sessionId))
    }

    const durationSec = Math.min(60, Math.max(3, Number(settings.toastDurationSec) || 10))
    const expiresAt = (isApproval || isQuestion) && !isTest
      ? null // 真实审批/提问卡常驻到问题解决（由 applySnapshotState 清理）或用户点 ×
      : (payload.force || isTest ? Date.now() + 12000 : Date.now() + durationSec * 1000)

    toasts.unshift({
      key,
      payload: { ...payload, tone },
      expiresAt,
    })
    if (toasts.length > 4) {
      toasts = sortedToasts().slice(0, 4)
    }

    // 先刷新弹卡 UI，声音播放无论成功与否都不影响弹卡渲染
    renderAll()

    try {
      const soundEngine = typeof OrbSound !== 'undefined' && OrbSound ? OrbSound : (window.OrbSound || null)
      const soundAllowed = isApproval
        ? (settings.approvalSoundEnabled !== false)
        : (isQuestion ? (settings.questionSoundEnabled !== false) : (settings.soundEnabled !== false))
      const soundKind = isApproval ? 'approval' : (isQuestion ? 'question' : 'completed')

      // 全局声音节流：任意两次铃声至少间隔 4 秒，避免连响两声
      if (soundEngine && typeof soundEngine.play === 'function' && !payload.silent && soundAllowed && Date.now() - lastSoundAttemptAt >= 4000) {
        lastSoundAttemptAt = Date.now()
        const preset = settings.soundPreset || 'chime'
        const vol = settings.soundVolume ?? 0.8
        Promise.resolve(soundEngine.play({
          preset,
          volume: vol,
          customSoundUrl: customSoundUrl(settings),
          kind: soundKind,
        })).then((st) => {
          lastAudioState = String(st || (soundEngine.getState ? soundEngine.getState() : 'ok'))
          lastSoundCount += 1
          lastSoundAt = Date.now()
          reportTelemetry()
        }).catch(async () => {
          lastAudioState = preset === 'custom' ? 'custom-failed' : 'error'
          reportTelemetry()
          if (preset === 'custom') {
            try {
              await soundEngine.play({ preset: 'chime', volume: vol, kind: soundKind })
              lastSoundCount += 1
              lastSoundAt = Date.now()
              reportTelemetry()
            } catch { /* fallback failed */ }
          }
        })
      }
    } catch { /* 声音异常不影响卡片展示 */ }
  }

  async function openSession(sessionId) {
    if (!sessionId) return
    try {
      const resp = await fetch(withToken(`${API()}/orb-action`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open-session', sessionId }),
      })
      if (!resp.ok) throw new Error('HTTP ' + resp.status)
    } catch {
      const now = Date.now()
      toasts.unshift({
        key: `open-err-${now}`,
        payload: { type: 'error', tone: 'error', headlineZh: '跳转会话失败', summary: '无法连接 DSH 主程序，请稍后重试。' },
        expiresAt: now + 5000,
      })
      renderAll()
    }
  }

  function reportTelemetry() {
    try {
      nativeApi.sendTelemetry({
        audioState: lastAudioState,
        expanded,
        visible: shouldShowWindow(),
        ts: Date.now(),
      })
      fetch(withToken(`${API()}/orb-heartbeat`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioState: lastAudioState,
          soundCount: lastSoundCount,
          lastSoundAt: lastSoundAt,
          expanded,
          visible: shouldShowWindow(),
          ua: navigator.userAgent,
          sseState: currentEs ? currentEs.readyState : -1,
          esOpenCount,
          esErrCount,
          sseUrlTail: lastEsUrl.split('?')[0].slice(-40),
        }),
      }).catch(() => {})
    } catch { /* ignore */ }
  }

  // ---------------- 拖拽与点击 ----------------
  let press = null
  let rafPending = false

  function attachDrag(target, isHandle) {
    target.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || ev.isPrimary === false) return
      if (ev.target.closest('button') && isHandle) return
      press = { pointerId: ev.pointerId, x: ev.screenX, y: ev.screenY, moved: false, dragging: false }
      try { target.setPointerCapture(ev.pointerId) } catch {}
    })
    target.addEventListener('pointermove', (ev) => {
      if (!press || ev.pointerId !== press.pointerId) return
      if ((ev.buttons & 1) === 0) {
        cancel(ev)
        return
      }
      const dist = Math.hypot(ev.screenX - press.x, ev.screenY - press.y)
      if (!press.moved && dist > 10) {
        press.moved = true
        press.dragging = true
        nativeApi.dragStart()
      }
      if (press.dragging && !rafPending) {
        rafPending = true
        requestAnimationFrame(() => {
          rafPending = false
          if (press && press.dragging) nativeApi.dragMove()
        })
      }
    })
    const finish = (ev) => {
      if (!press || (ev.pointerId !== undefined && ev.pointerId !== press.pointerId)) return
      const wasMoved = press.moved
      const wasDragging = press.dragging
      try { target.releasePointerCapture(ev.pointerId) } catch {}
      if (wasDragging) nativeApi.dragEnd()
      press = null
      if (!wasMoved && !isHandle) {
        expanded = !expanded
        renderAll()
      }
    }
    const cancel = (ev) => {
      if (!press) return
      if (press.dragging) nativeApi.dragEnd()
      try { if (ev && ev.pointerId !== undefined) target.releasePointerCapture(ev.pointerId) } catch {}
      press = null
    }
    target.addEventListener('pointerup', finish)
    target.addEventListener('pointercancel', cancel)
    target.addEventListener('lostpointercapture', cancel)
    window.addEventListener('blur', cancel)
  }

  attachDrag(ballEl, false)
  attachDrag(document.getElementById('panel-header'), true)
  // 开合统一由 pointerup（非拖拽）或键盘处理，避免原生 click 重复触发。
  ballEl.addEventListener('click', (ev) => ev.preventDefault())

  // 键盘可达：Enter / Space 展开收起悬浮球（preventDefault 阻止原生 button click 二次触发）
  ballEl.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault()
      expanded = !expanded
      renderAll()
    }
  })

  document.getElementById('btn-collapse').addEventListener('click', (ev) => {
    ev.stopPropagation()
    expanded = false
    renderAll()
  })

  const btnMotionToggle = document.getElementById('btn-motion')
  if (btnMotionToggle) {
    btnMotionToggle.addEventListener('click', async (ev) => {
      ev.stopPropagation()
      const next = !(snapshot.settings && snapshot.settings.motionEnabled !== false)
      snapshot = { ...snapshot, settings: { ...(snapshot.settings || {}), motionEnabled: next } }
      renderAll()
      try {
        await fetch(withToken(`${API()}/settings`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ motionEnabled: next }),
        })
      } catch { /* SSE 快照会兜底同步 */ }
    })
  }

  nativeApi.onBlurred(() => {
    if (expanded && Date.now() >= previewUntil) {
      expanded = false
      renderAll()
    }
  })

  // ---------------- SSE 实时连接 ----------------
  function applySnapshotState(next) {
    snapshot = next
    if (snapshot.dshFocused && Date.now() >= previewUntil && expanded) expanded = false
    const approvalsStillOpen = new Set(next.sessions.filter((s) => s.phase === 'approval').map((s) => s.id))
    const questionsStillOpen = new Set(next.sessions.filter((s) => s.phase === 'question').map((s) => s.id))
    for (const id of Array.from(dismissedApprovalSessions)) {
      if (!approvalsStillOpen.has(id)) dismissedApprovalSessions.delete(id)
    }
    toasts = toasts.filter((t) => {
      if (t.payload.type === 'approval' && t.payload.sessionId && !t.payload.test && !t.payload.force) {
        return approvalsStillOpen.has(t.payload.sessionId)
      }
      if (t.payload.type === 'question' && t.payload.sessionId && !t.payload.test && !t.payload.force) {
        return questionsStillOpen.has(t.payload.sessionId)
      }
      return true
    })
    renderAll()
    reportTelemetry()
  }

  function connectEvents() {
    const url = withToken(`${API()}/events`) + '&client=orb'
    lastEsUrl = url
    const es = new EventSource(url)
    currentEs = es
    es.addEventListener('open', () => {
      esOpenCount++
      esErrCount = 0
    })
    es.addEventListener('snapshot', (ev) => {
      connected = true
      applySnapshotState(JSON.parse(ev.data))
    })
    es.addEventListener('notice', (ev) => {
      try {
        upsertNotice(JSON.parse(ev.data))
      } catch { /* ignore */ }
    })
    es.addEventListener('orb-command', (ev) => {
      try {
        const cmd = JSON.parse(ev.data)
        if (cmd.command === 'reset-position') nativeApi.resetPosition()
        if (cmd.command === 'preview-panel') {
          previewUntil = Date.now() + 12000
          if (previewTimer) clearTimeout(previewTimer)
          expanded = true
          renderAll()
          reportTelemetry()
          previewTimer = setTimeout(() => {
            previewUntil = 0
            expanded = false
            renderAll()
            reportTelemetry()
          }, 12050)
        }
        if (cmd.command === 'preview-tones') {
          const order = ['normal', 'approval', 'error', 'completed']
          let idx = 0
          previewUntil = Date.now() + 12000
          if (tonePreviewTimer) { try { clearInterval(tonePreviewTimer) } catch {} }
          if (tonePreviewTimeout) { try { clearTimeout(tonePreviewTimeout) } catch {} }
          forcedTone = order[idx++ % order.length]
          expanded = false
          renderAll()
          reportTelemetry()
          tonePreviewTimer = setInterval(() => {
            forcedTone = order[idx++ % order.length]
            renderAll()
            reportTelemetry()
          }, 2600)
          tonePreviewTimeout = setTimeout(() => {
            if (tonePreviewTimer) { try { clearInterval(tonePreviewTimer) } catch {} tonePreviewTimer = null }
            forcedTone = null
            previewUntil = 0
            renderAll()
            reportTelemetry()
          }, 12200)
        }
      } catch { /* ignore */ }
    })
    es.onerror = () => {
      esErrCount++
      connected = false
      renderAll()
    }
  }

  async function boot() {
    config = await nativeApi.getConfig()
    try {
      const resp = await fetch(withToken(`${API()}/state`))
      if (resp.ok) {
        snapshot = await resp.json()
        connected = true
      }
    } catch { /* SSE will connect */ }
    connectEvents()
    renderAll()
    reportTelemetry()

    setInterval(() => {
      renderToasts()
      syncWindowSize()
    }, 1000)
    setInterval(reportTelemetry, 4000)
  }

  boot()
})()
