/**
 * Pure session-progress & completion/approval state machine.
 * No Cordis imports so it can be unit-tested with node:test.
 */

export function extractTextFromContent(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * 只提取模型真正对用户说的话（assistant/message 中 type === 'text' 的块）。
 * 严格排除 reasoning（思维链）、tool-call，以及任何用户/系统注入文本。
 */
export function extractAssistantSpeech(content) {
  if (typeof content !== 'string' && !Array.isArray(content)) return ''
  const raw = typeof content === 'string'
    ? content
    : content
        .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('\n')
  const clean = cleanMarkdownForCard(raw)
  if (!clean || clean.startsWith('<system-reminder')) return ''
  return clean
}

export function cleanMarkdownForCard(text) {
  return String(text || '')
    .replace(/```[\w-]*\n?([\s\S]*?)```/g, (_, inner) => ` ${String(inner).replace(/\n+/g, ' · ')} `)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(<[^>]*>\)/g, '$1')
    .replace(/\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*\|?[\s|:-]*[-:][\s|:-]*\|[ \t]*$/gm, '')
    .replace(/^[ \t]*[-*+][ \t]+/gm, '· ')
    .replace(/^[ \t]*\d+\.[ \t]+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/<[^>\n]{1,40}>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function looksLikeMonologue(text) {
  if (typeof text !== 'string') return false
  return /^(We |Now |Should |Let's|Let me|Also |Maybe |User |The user|I should|Need |I'll |I need|Hmm|Okay,|Ok,|So we|That means|It seems)/i.test(text.trim())
}

export function shorten(text, max = 160) {
  if (!text) return ''
  const t = String(text).replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

export function summarizeToolArgs(name, argsRaw) {
  let args = null
  try {
    args = typeof argsRaw === 'string' ? JSON.parse(argsRaw) : argsRaw
  } catch {
    return ''
  }
  if (!args || typeof args !== 'object') return ''
  if (typeof args.description === 'string' && args.description.trim()) return shorten(args.description, 64)
  if (typeof args.command === 'string' && args.command.trim()) return shorten(args.command, 64)
  const filePath = args.file_path || args.filePath || args.path
  if (typeof filePath === 'string' && filePath) {
    const parts = filePath.replace(/\\/g, '/').split('/').filter(Boolean)
    return shorten(parts.slice(-2).join('/') || filePath, 64)
  }
  if (typeof args.pattern === 'string' && args.pattern) return shorten(args.pattern, 64)
  if (typeof args.query === 'string' && args.query) return shorten(args.query, 64)
  return ''
}

export function reasonDisplayText(reason, fallbackEn = '需要权限审批') {
  if (!reason || typeof reason !== 'object') return ''
  const zh = reason.zh || reason['zh-CN'] || reason['zh-Hans']
  const en = reason.en || reason['en-US']
  return shorten(zh || en || reason[Object.keys(reason)[0]] || fallbackEn, 120)
}

let fallbackMetaSeq = 0
let fallbackNoticeSeq = 0

/**
 * Notice ids must be unique per reminder episode and safe to interpolate.
 * String tokens pass through unchanged; any other token (Symbol, object, empty)
 * gets a fresh sequential suffix instead of stringifying to a shared literal.
 */
function noticeToken(token) {
  if (typeof token === 'string' && token) return token
  if (typeof token === 'number' && Number.isFinite(token)) return String(token)
  fallbackNoticeSeq += 1
  return `n${fallbackNoticeSeq}`
}

export class ProgressTracker {
  constructor(options = {}) {
    this.now = options.now || (() => Date.now())
    this.getSessionMeta = options.getSessionMeta || (() => null)
    this.isTurnOpen = options.isTurnOpen || (() => false)
    this.isSessionArchived = options.isSessionArchived || (() => false)
    this.emitNotice = options.emitNotice || (() => {})
    this.onChange = options.onChange || (() => {})
    this.setTimeoutFn = options.setTimeoutFn || setTimeout
    this.clearTimeoutFn = options.clearTimeoutFn || clearTimeout
    this.settleMs = options.settleMs ?? 700
    this.outcomeStickyMs = options.outcomeStickyMs ?? 45000
    this.entries = new Map()
    this.tokens = new Map() // token -> { kind, sessionId }
    this.completedTurnKeys = new Set()
    this.pendingTimers = new Set()
    this._changeTimer = null
    this._changeScheduled = false
    this.activeSessionId = null
  }

  _isArchived(sessionId) {
    try { return Boolean(this.isSessionArchived(sessionId)) } catch { return false }
  }

  _scheduleChange() {
    if (this._changeScheduled) return
    this._changeScheduled = true
    this._changeTimer = this.setTimeoutFn(() => {
      this._changeScheduled = false
      this._changeTimer = null
      try { this.onChange() } catch { /* ignore */ }
    }, 40)
    if (this._changeTimer && typeof this._changeTimer.unref === 'function') this._changeTimer.unref()
  }

  dispose() {
    for (const t of this.pendingTimers) this.clearTimeoutFn(t)
    this.pendingTimers.clear()
    if (this._changeTimer) this.clearTimeoutFn(this._changeTimer)
    this._changeTimer = null
    this._changeScheduled = false
    this.entries.clear()
    this.tokens.clear()
  }

  _ensure(sessionId, metaOverride) {
    let entry = this.entries.get(sessionId)
    if (!entry) {
      const meta = metaOverride || this.getSessionMeta(sessionId) || {}
      entry = {
        id: sessionId,
        title: meta.title || '',
        userPrompts: [],
        cwd: meta.cwd || '',
        isMain: meta.isMain !== undefined ? Boolean(meta.isMain) : true,
        createdAt: meta.createdAt || this.now(),
        lastActiveAt: this.now(),
        running: false,
        currentTurn: 0,
        turnStartedAt: null,
        manuallyStopped: false,
        hasTodos: false,
        todos: { total: 0, done: 0, activeText: '', percent: 0 },
        activeCalls: new Map(),
        currentTool: '',
        toolSummary: '',
        progressText: '',
        currentTurnModelText: '',
        approvals: new Map(),
        questions: new Map(),
        lastOutcome: null, // { kind, tone, titleZh, titleEn, summary, at }
        lastApprovalNoticeAt: 0,
      }
      this.entries.set(sessionId, entry)
    } else if (metaOverride) {
      if (metaOverride.title) entry.title = metaOverride.title
      if (metaOverride.cwd) entry.cwd = metaOverride.cwd
      if (metaOverride.isMain !== undefined) entry.isMain = Boolean(metaOverride.isMain)
    }
    return entry
  }

  hydrateSession(session) {
    if (!session || !session.id) return
    const h = session.header || {}
    const isMain = !h.parentSession && !(h.delegationDepth > 0) && h.origin !== 'subagent'
    const entry = this._ensure(session.id, { cwd: h.cwd || '', isMain, createdAt: h.createdAt || this.now() })
    const events = typeof session.ownEvents === 'function' ? session.ownEvents() : []
    for (const ev of events) this._applyEventToEntry(entry, ev, true)
    entry.running = Boolean(this.isTurnOpen(session))
    if (entry.running && !entry.turnStartedAt) entry.turnStartedAt = this.now()
    if (!entry.title) entry.title = this._fallbackTitle(session.id)
    if (!entry.lastActiveAt) entry.lastActiveAt = h.createdAt || this.now()
    this._scheduleChange()
  }

  removeSession(sessionId) {
    if (this.entries.delete(sessionId)) this._scheduleChange()
  }

  _fallbackTitle(sessionId) {
    const tail = String(sessionId).replace(/^session-/, '').slice(0, 6)
    return `会话 ${tail || ++fallbackMetaSeq}`
  }

  /** Public entry for session/event. */
  onSessionEvent(sessionId, ev) {
    if (!sessionId || !ev || !ev.type) return
    const entry = this._ensure(sessionId)
    this._applyEventToEntry(entry, ev, false)
    this._scheduleChange()
  }

  _applyEventToEntry(entry, ev, replay) {
    const data = ev.data || {}
    const time = typeof ev.time === 'number' ? ev.time : this.now()
    switch (ev.type) {
      case 'session/title': {
        // source.kind === 'fallback' 的标题是用户首句原文截断，不能展示在卡片上。
        const candidate = typeof data.title === 'string' ? data.title.trim() : ''
        if (candidate && data.source?.kind !== 'fallback' && !this._looksLikeUserPrompt(entry, candidate)) {
          entry.title = shorten(cleanMarkdownForCard(candidate), 48)
        }
        break
      }
      case 'user/message': {
        // 用户的提问与系统注入消息绝不写进 progressText 或 title。
        // 只有真实用户输入（source.kind === 'user' 或未标注 source）才刷新会话活跃状态；
        // time-context / stage-prose-nudge / runtime-context 等后台注入不改变会话活跃度。
        const sourceKind = data.source?.kind
        if (!sourceKind || sourceKind === 'user') {
          entry.lastActiveAt = time
          entry.running = true
          const utxt = extractTextFromContent(data.content)
          if (utxt && !utxt.startsWith('<system-reminder')) {
            entry.userPrompts.push(utxt.replace(/\s+/g, ''))
            if (entry.userPrompts.length > 40) entry.userPrompts.shift()
          }
        }
        break
      }
      case 'turn/start':
        entry.lastActiveAt = time
        entry.running = true
        entry.manuallyStopped = false
        entry.currentTurn = data.turn ?? entry.currentTurn
        entry.turnStartedAt = time
        entry.lastOutcome = null
        entry.activeCalls.clear()
        entry.currentTool = ''
        entry.toolSummary = ''
        entry.progressText = ''
        entry.currentTurnModelText = ''
        break
      case 'step/start':
        entry.lastActiveAt = time
        entry.running = true
        break
      case 'tool/call': {
        entry.lastActiveAt = time
        entry.running = true
        if (data.callId) entry.activeCalls.set(String(data.callId), data.name || 'tool')
        entry.currentTool = data.name || ''
        entry.toolSummary = summarizeToolArgs(data.name, data.arguments)
        break
      }
      case 'tool/result': {
        entry.lastActiveAt = time
        const callId = data.message?.toolCallId || data.toolCallId
        if (callId) entry.activeCalls.delete(String(callId))
        const first = entry.activeCalls.values().next()
        entry.currentTool = first.done ? '' : first.value
        if (first.done) entry.toolSummary = ''
        break
      }
      case 'assistant/message': {
        entry.lastActiveAt = time
        const txt = extractAssistantSpeech(data.message?.content)
        if (txt) {
          // type === 'text' 本身就是模型对用户说的话，不做中英文比例或口吻过滤；
          // 按事件时间顺序回放，最后一次非空发言即当前轮最新汇报。
          const clipped = shorten(txt, 600)
          entry.progressText = clipped
          entry.currentTurnModelText = clipped
        }
        break
      }
      case 'todo/write': {
        const list = Array.isArray(data.todos) ? data.todos : []
        const total = list.length
        const done = list.filter((t) => t && t.status === 'completed').length
        const active = list.find((t) => t && t.status === 'in_progress')
        entry.hasTodos = total > 0
        entry.todos = {
          total,
          done,
          activeText: active && typeof active.content === 'string' ? shorten(active.content, 60) : '',
          percent: total > 0 ? Math.round((done / total) * 100) : 0,
        }
        break
      }
      case 'turn/end': {
        entry.lastActiveAt = time
        entry.running = false
        entry.activeCalls.clear()
        entry.currentTool = ''
        entry.toolSummary = ''
        const reason = data.reason || { kind: 'completed' }
        this._handleTurnEnd(entry, data.turn ?? entry.currentTurn, reason, time, replay)
        break
      }
      default:
        break
    }
    if (!entry.title) entry.title = this._fallbackTitle(entry.id)
  }

  _looksLikeUserPrompt(entry, candidate) {
    const norm = String(candidate || '').replace(/\s+/g, '')
    if (!norm) return false
    return (entry.userPrompts || []).some((u) => u && (u.includes(norm) || (norm.length >= 8 && norm.includes(u.slice(0, Math.min(u.length, 24))))))
  }

  _handleTurnEnd(entry, turn, reason, time, replay) {
    const key = `${entry.id}:${turn}`
    if (this.completedTurnKeys.has(key)) return
    this.completedTurnKeys.add(key)
    if (this.completedTurnKeys.size > 5000) {
      const firstKey = this.completedTurnKeys.values().next().value
      this.completedTurnKeys.delete(firstKey)
    }

    const kind = reason?.kind || 'completed'
    // 硬规则：手动停止/取消类一律静默，不生成提醒事件。
    if (kind === 'aborted' || kind === 'interrupted' || kind === 'forked') {
      entry.manuallyStopped = true
      entry.lastOutcome = null
      return
    }

    let outcome = null
    if (kind === 'completed') {
      outcome = { kind: 'completed', tone: 'success', titleZh: '会话已完成', titleEn: 'Session finished', summary: entry.currentTurnModelText || '', at: time }
    } else if (kind === 'error') {
      outcome = { kind: 'error', tone: 'error', titleZh: '会话出错中断', titleEn: 'Session stopped with error', summary: shorten(reason?.error?.message || entry.currentTurnModelText || '执行出现异常', 200), at: time }
    } else if (kind === 'max-tokens') {
      outcome = { kind: 'max-tokens', tone: 'warn', titleZh: '会话达到输出上限', titleEn: 'Output limit reached', summary: entry.currentTurnModelText || '', at: time }
    } else if (kind === 'blocked') {
      outcome = { kind: 'blocked', tone: 'warn', titleZh: '会话已阻塞', titleEn: 'Session blocked', summary: entry.currentTurnModelText || '', at: time }
    }
    if (!outcome) return
    entry.lastOutcome = outcome

    if (replay || !entry.isMain) return

    const timer = this.setTimeoutFn(() => {
      this.pendingTimers.delete(timer)
      const current = this.entries.get(entry.id)
      if (!current || current.manuallyStopped || current.running || current.approvals.size > 0 || current.questions.size > 0) return
      if (this._isArchived(current.id)) return
      if (this.isTurnOpenById(current.id)) return
      this.emitNotice({
        id: `done-${entry.id}-${turn}-${time}`,
        type: kind === 'completed' ? 'completed' : 'error',
        tone: outcome.tone,
        sessionId: entry.id,
        title: current.title || this._fallbackTitle(entry.id),
        headlineZh: outcome.titleZh,
        headlineEn: outcome.titleEn,
        summary: outcome.summary || '',
        at: this.now(),
      })
    }, this.settleMs)
    if (timer && typeof timer.unref === 'function') timer.unref()
    this.pendingTimers.add(timer)
  }

  isTurnOpenById(id) {
    try { return Boolean(this.isTurnOpen(id)) } catch { return false }
  }

  onAgentStatus(sessionId, status) {
    const entry = this._ensure(sessionId)
    if (status === 'running') {
      entry.running = true
      entry.manuallyStopped = false
    } else if (status === 'idle') {
      entry.running = this.isTurnOpenById(sessionId)
    }
    this._scheduleChange()
  }

  setActiveSession(sessionId) {
    if (this.activeSessionId !== sessionId) {
      this.activeSessionId = sessionId || null
      this._scheduleChange()
    }
  }

  /** Approval start/end — returns a disposer. */
  beginApproval(sessionId, token, { toolName = '工具', reason = '' } = {}) {
    if (!sessionId) return () => {}
    const entry = this._ensure(sessionId)
    const now = this.now()
    entry.approvals.set(token, { toolName, reason: shorten(reason, 120), startedAt: now })
    this.tokens.set(token, { kind: 'approval', sessionId })

    if (entry.isMain && !this._isArchived(sessionId)) {
      const isFreshBatch = now - entry.lastApprovalNoticeAt > 8000
      entry.lastApprovalNoticeAt = now
      this.emitNotice({
        id: `appr-${sessionId}-${noticeToken(token)}`,
        type: 'approval',
        tone: 'warn',
        sessionId: entry.id,
        title: entry.title || this._fallbackTitle(entry.id),
        headlineZh: '需要确认权限',
        headlineEn: 'Permission approval needed',
        summary: reason ? `${toolName} · ${reason}` : toolName,
        toolName,
        silent: !isFreshBatch,
        at: now,
      })
    }
    this._scheduleChange()
    return () => this.endApproval(sessionId, token)
  }

  endApproval(sessionId, token) {
    const entry = this.entries.get(sessionId)
    if (entry) {
      entry.approvals.delete(token)
      this._scheduleChange()
    }
    this.tokens.delete(token)
  }

  beginQuestion(sessionId, token, { question = '' } = {}) {
    if (!sessionId) return () => {}
    const entry = this._ensure(sessionId)
    const now = this.now()
    entry.questions.set(token, { question: shorten(question, 120), startedAt: now })
    this.tokens.set(token, { kind: 'question', sessionId })
    if (entry.isMain && !this._isArchived(sessionId)) {
      const isFreshBatch = now - (entry.lastQuestionNoticeAt || 0) > 8000
      entry.lastQuestionNoticeAt = now
      this.emitNotice({
        id: `ques-${sessionId}-${noticeToken(token)}`,
        type: 'question',
        tone: 'warn',
        sessionId: entry.id,
        title: entry.title || this._fallbackTitle(entry.id),
        headlineZh: '需要你回答问题',
        headlineEn: 'Question needs your answer',
        summary: question ? shorten(question, 200) : '模型向你提出了问题，请前往回答',
        silent: !isFreshBatch,
        at: now,
      })
    }
    this._scheduleChange()
    return () => this.endQuestion(sessionId, token)
  }

  endQuestion(sessionId, token) {
    const entry = this.entries.get(sessionId)
    if (entry) {
      entry.questions.delete(token)
      this._scheduleChange()
    }
    this.tokens.delete(token)
  }

  phaseOf(entry, now = this.now()) {
    if (entry.approvals.size > 0) return 'approval'
    if (entry.questions.size > 0) return 'question'
    if (entry.running) return 'running'
    if (entry.lastOutcome && now - entry.lastOutcome.at < this.outcomeStickyMs) return entry.lastOutcome.kind === 'completed' ? 'completed' : 'warn'
    return 'idle'
  }

  _publicSession(entry) {
    const now = this.now()
    const phase = this.phaseOf(entry, now)
    let progressText = entry.progressText || ''
    if (phase === 'approval') {
      const first = entry.approvals.values().next().value
      progressText = first ? `等待权限审批：${first.toolName}${first.reason ? ' · ' + first.reason : ''}` : '等待权限审批'
    } else if (phase === 'question') {
      const first = entry.questions.values().next().value
      progressText = first && first.question ? `等待你的回答：${first.question}` : '等待你的回答'
    } else if (phase === 'completed' && entry.lastOutcome?.summary) {
      progressText = entry.lastOutcome.summary
    } else if (!progressText) {
      if (phase === 'running') progressText = '模型正在思考中…'
      else if (phase === 'completed') progressText = '本轮已完成'
      else if (phase === 'idle') progressText = ''
    }

    const elapsedMs = entry.running && entry.turnStartedAt ? Math.max(0, now - entry.turnStartedAt) : 0
    return {
      id: entry.id,
      title: entry.title || this._fallbackTitle(entry.id),
      cwd: entry.cwd,
      phase,
      isMain: entry.isMain,
      running: entry.running,
      hasTodos: entry.hasTodos,
      todos: entry.todos,
      currentTool: entry.currentTool,
      progressText: shorten(progressText, 300),
      lastOutcome: entry.lastOutcome ? { ...entry.lastOutcome } : null,
      approvalsCount: entry.approvals.size,
      questionsCount: entry.questions.size,
      elapsedMs,
      lastActiveAt: entry.lastActiveAt,
    }
  }

  snapshot() {
    const all = []
    for (const entry of this.entries.values()) {
      // 规则：只跟踪主会话；已归档会话一律隐藏，空闲会话（无进行中/待处理/刚完成状态）也不展示。
      if (!entry.isMain) continue
      if (this._isArchived(entry.id)) continue
      const session = this._publicSession(entry)
      if (session.phase === 'idle') continue
      all.push(session)
    }
    const rank = { approval: 0, question: 1, running: 2, completed: 3, warn: 4, idle: 5 }
    all.sort((a, b) => (rank[a.phase] ?? 9) - (rank[b.phase] ?? 9) || b.lastActiveAt - a.lastActiveAt)

    const visible = all.slice(0, 30)
    const counts = {
      total: visible.length,
      running: visible.filter((s) => s.phase === 'running').length,
      waiting: visible.filter((s) => s.phase === 'approval' || s.phase === 'question').length,
      completed: visible.filter((s) => s.phase === 'completed').length,
    }
    return {
      now: this.now(),
      activeSessionId: this.activeSessionId,
      counts,
      sessions: visible,
    }
  }
}
