/**
 * Tracks whether a main DSH GUI window is currently foreground-focused & visible.
 * Only reporters inside the main DSH client may call reportFocus(); the standalone
 * orb window never registers itself here (so orb focus does not count as DSH focus).
 */
export class FocusTracker {
  constructor({ now = () => Date.now(), timeoutMs = 8000, onChange = () => {} } = {}) {
    this.now = now
    this.timeoutMs = timeoutMs
    this.onChange = onChange
    this.reporters = new Map()
  }

  reportFocus({ reporterId = 'default', focused = false, hidden = false, activeSessionId = null } = {}) {
    const prev = this.reporters.get(reporterId)
    this.reporters.set(reporterId, {
      focused: Boolean(focused),
      hidden: Boolean(hidden),
      activeSessionId: activeSessionId ?? prev?.activeSessionId ?? null,
      lastSeen: this.now(),
    })
    this.onChange(this.isDshFocused())
  }

  removeReporter(reporterId) {
    if (this.reporters.delete(reporterId)) this.onChange(this.isDshFocused())
  }

  isDshFocused() {
    const t = this.now()
    for (const r of this.reporters.values()) {
      if (r.focused && !r.hidden && t - r.lastSeen < this.timeoutMs) return true
    }
    return false
  }

  activeSessionId() {
    const t = this.now()
    let best = null
    for (const r of this.reporters.values()) {
      if (t - r.lastSeen < this.timeoutMs * 2 && r.activeSessionId) best = r.activeSessionId
    }
    return best
  }

  clear() {
    this.reporters.clear()
  }
}
