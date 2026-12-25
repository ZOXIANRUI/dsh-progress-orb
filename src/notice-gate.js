/**
 * NoticeGate：保证「同一次提醒只弹一次」。
 * - 前台 DSH 聚焦时不弹（且不消耗审批提醒名额，切到后台仍可补这一次）。
 * - 同一批未处理审批（从出现到全部解决期间）最多推送一次 approval 通知。
 * - 同一会话同类完成/异常提醒在 completionCooldownMs 内只推送一次。
 * - force / test 通知（用户主动点击预览测试）不受上述节流限制。
 */
export class NoticeGate {
  constructor({ now = () => Date.now(), completionCooldownMs = 20000 } = {}) {
    this.now = now
    this.completionCooldownMs = completionCooldownMs
    this.approvalShown = new Set()
    this.questionShown = new Set()
    this.lastShownByKey = new Map()
    this.seenIds = new Set()
  }

  shouldDeliver(payload, { enabled = true, dshFocused = false } = {}) {
    if (!enabled || !payload) return false
    if (payload.force || payload.test) return true
    if (dshFocused) return false

    const type = payload.type || 'completed'
    const sid = payload.sessionId || null

    if (payload.id) {
      if (this.seenIds.has(payload.id)) return false
      this.seenIds.add(payload.id)
      if (this.seenIds.size > 1000) this.seenIds.delete(this.seenIds.values().next().value)
    }

    if (type === 'approval' && sid) {
      if (this.approvalShown.has(sid)) return false
      this.approvalShown.add(sid)
      return true
    }
    if (type === 'question' && sid) {
      if (this.questionShown.has(sid)) return false
      this.questionShown.add(sid)
      return true
    }

    if (sid) {
      const key = `${type}:${sid}`
      const prev = this.lastShownByKey.get(key) || 0
      if (this.now() - prev < this.completionCooldownMs) return false
      this.lastShownByKey.set(key, this.now())
    }
    return true
  }

  shouldCatchUpApproval(sessionId) {
    return Boolean(sessionId) && !this.approvalShown.has(sessionId)
  }

  shouldCatchUpQuestion(sessionId) {
    return Boolean(sessionId) && !this.questionShown.has(sessionId)
  }

  prune(pendingApprovalSessionIds, pendingQuestionSessionIds = pendingApprovalSessionIds) {
    for (const sid of Array.from(this.approvalShown)) {
      if (!pendingApprovalSessionIds.has(sid)) this.approvalShown.delete(sid)
    }
    for (const sid of Array.from(this.questionShown)) {
      if (!pendingQuestionSessionIds.has(sid)) this.questionShown.delete(sid)
    }
    const t = this.now()
    for (const [k, ts] of this.lastShownByKey) {
      if (t - ts > this.completionCooldownMs * 6) this.lastShownByKey.delete(k)
    }
  }
}
