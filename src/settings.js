import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'

const require = createRequire(import.meta.url)
export const APPEARANCE = require('./appearance.json')
export const SOUND_PRESETS = ['chime', 'soft', 'bell', 'custom']
export const PROGRESS_SCOPES = ['all', 'current']
export const ORB_STYLE_KEYS = APPEARANCE.orbStyles.map((s) => s.key)
export const ORB_COLOR_KEYS = Object.keys(APPEARANCE.orbColors)
export const CARD_STYLE_KEYS = APPEARANCE.cardStyles.map((s) => s.key)
export const CARD_COLOR_KEYS = Object.keys(APPEARANCE.cardColors)

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  progressScope: 'all',
  orbStyle: 'mascot',
  orbSize: 100,
  orbColor: 'aurora',
  motionEnabled: true,
  cardStyle: 'glass',
  cardColor: 'midnight',
  soundEnabled: true,
  approvalSoundEnabled: true,
  questionSoundEnabled: true,
  soundPreset: 'chime',
  soundVolume: 0.8,
  customSoundPath: '',
  toastDurationSec: 10,
})

export function isValidSoundPreset(v) {
  return typeof v === 'string' && SOUND_PRESETS.includes(v)
}

/**
 * Merge and strictly validate a user patch over current settings.
 * Returns { ok: true, value } or { ok: false, issues: string[] }.
 * Unknown keys are ignored so the persisted file never accumulates stray fields.
 */
export function applySettingsPatch(current, patch) {
  const base = { ...DEFAULT_SETTINGS, ...current }
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, issues: ['设置补丁必须是对象'] }
  }
  const next = { ...base }
  const issues = []

  if ('enabled' in patch) {
    if (typeof patch.enabled !== 'boolean') issues.push('enabled 必须是布尔值')
    else next.enabled = patch.enabled
  }
  if ('soundEnabled' in patch) {
    if (typeof patch.soundEnabled !== 'boolean') issues.push('soundEnabled 必须是布尔值')
    else next.soundEnabled = patch.soundEnabled
  }
  if ('motionEnabled' in patch) {
    if (typeof patch.motionEnabled !== 'boolean') issues.push('motionEnabled 必须是布尔值')
    else next.motionEnabled = patch.motionEnabled
  }
  if ('approvalSoundEnabled' in patch) {
    if (typeof patch.approvalSoundEnabled !== 'boolean') issues.push('approvalSoundEnabled 必须是布尔值')
    else next.approvalSoundEnabled = patch.approvalSoundEnabled
  }
  if ('questionSoundEnabled' in patch) {
    if (typeof patch.questionSoundEnabled !== 'boolean') issues.push('questionSoundEnabled 必须是布尔值')
    else next.questionSoundEnabled = patch.questionSoundEnabled
  }
  if ('progressScope' in patch) {
    if (!PROGRESS_SCOPES.includes(patch.progressScope)) issues.push('progressScope 只能是 all 或 current')
    else next.progressScope = patch.progressScope
  }
  if ('orbStyle' in patch) {
    if (!ORB_STYLE_KEYS.includes(patch.orbStyle)) issues.push('orbStyle 不支持的悬浮球样式')
    else next.orbStyle = patch.orbStyle
  }
  if ('orbSize' in patch) {
    const n = Number(patch.orbSize)
    if (!Number.isFinite(n) || n < 50 || n > 200) issues.push('orbSize 必须在 50% 到 200% 之间')
    else next.orbSize = Math.round(n)
  }
  if ('orbColor' in patch) {
    if (!ORB_COLOR_KEYS.includes(patch.orbColor)) issues.push('orbColor 不支持的悬浮球配色')
    else next.orbColor = patch.orbColor
  }
  if ('cardStyle' in patch) {
    if (!CARD_STYLE_KEYS.includes(patch.cardStyle)) issues.push('cardStyle 不支持的会话窗样式')
    else next.cardStyle = patch.cardStyle
  }
  if ('cardColor' in patch) {
    if (!CARD_COLOR_KEYS.includes(patch.cardColor)) issues.push('cardColor 不支持的会话窗配色')
    else next.cardColor = patch.cardColor
  }
  if ('soundPreset' in patch) {
    if (!isValidSoundPreset(patch.soundPreset)) issues.push('soundPreset 不支持的音色')
    else next.soundPreset = patch.soundPreset
  }
  if ('soundVolume' in patch) {
    const v = Number(patch.soundVolume)
    if (!Number.isFinite(v) || v < 0 || v > 1) issues.push('soundVolume 必须在 0 到 1 之间')
    else next.soundVolume = Math.round(v * 100) / 100
  }
  if ('toastDurationSec' in patch) {
    const n = Number(patch.toastDurationSec)
    if (!Number.isFinite(n) || n < 3 || n > 60) issues.push('toastDurationSec 必须在 3 到 60 秒之间')
    else next.toastDurationSec = Math.round(n)
  }
  if ('customSoundPath' in patch) {
    if (typeof patch.customSoundPath !== 'string' || patch.customSoundPath.length > 500) {
      issues.push('customSoundPath 必须是长度不超过 500 的字符串路径')
    } else {
      next.customSoundPath = patch.customSoundPath.trim()
    }
  }

  if (issues.length) return { ok: false, issues }
  return { ok: true, value: sanitizeSettings(next) }
}

export function sanitizeSettings(raw) {
  const out = { ...DEFAULT_SETTINGS }
  if (raw && typeof raw === 'object') {
    const merged = applySettingsPatchUnchecked(raw)
    Object.assign(out, merged)
  }
  return out
}

function applySettingsPatchUnchecked(raw) {
  const out = {}
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (!(key in raw)) continue
    const v = raw[key]
    switch (key) {
      case 'enabled':
      case 'soundEnabled':
      case 'approvalSoundEnabled':
      case 'questionSoundEnabled':
      case 'motionEnabled':
        if (typeof v === 'boolean') out[key] = v
        break
      case 'progressScope':
        if (PROGRESS_SCOPES.includes(v)) out[key] = v
        break
      case 'orbStyle':
        if (ORB_STYLE_KEYS.includes(v)) out[key] = v
        break
      case 'orbSize':
        if (Number.isFinite(v)) out[key] = Math.min(200, Math.max(50, Math.round(v)))
        break
      case 'orbColor':
        if (ORB_COLOR_KEYS.includes(v)) out[key] = v
        break
      case 'cardStyle':
        if (CARD_STYLE_KEYS.includes(v)) out[key] = v
        break
      case 'cardColor':
        if (CARD_COLOR_KEYS.includes(v)) out[key] = v
        break
      case 'soundPreset':
        if (isValidSoundPreset(v)) out[key] = v
        break
      case 'soundVolume':
        if (Number.isFinite(v)) out[key] = Math.min(1, Math.max(0, Math.round(v * 100) / 100))
        break
      case 'toastDurationSec':
        if (Number.isFinite(v)) out[key] = Math.min(60, Math.max(3, Math.round(v)))
        break
      case 'customSoundPath':
        if (typeof v === 'string') out[key] = v.slice(0, 500)
        break
    }
  }
  return out
}

export class SettingsStore {
  constructor(filePath) {
    this.filePath = filePath
    this.value = { ...DEFAULT_SETTINGS }
    this.listeners = new Set()
    this._writeChain = Promise.resolve()
  }

  async load() {
    try {
      const text = await readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(text)
      this.value = sanitizeSettings(parsed)
    } catch {
      this.value = { ...DEFAULT_SETTINGS }
    }
    return this.value
  }

  get() {
    return { ...this.value }
  }

  /** Apply a partial patch, persist atomically (debounced on disk), notify subscribers. */
  update(patch) {
    const result = applySettingsPatch(this.value, patch)
    if (!result.ok) return result
    const changed = JSON.stringify(result.value) !== JSON.stringify(this.value)
    this.value = result.value
    if (changed) {
      this._scheduleWrite()
      for (const fn of this.listeners) {
        try { fn(this.get()) } catch { /* listener errors never break store */ }
      }
    }
    return { ok: true, value: this.get() }
  }

  resetPositionRequestedAt = 0

  onChange(fn) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  _scheduleWrite() {
    const snapshot = JSON.stringify(this.value, null, 2)
    const dir = dirname(this.filePath)
    const tmp = `${this.filePath}.${process.pid}.tmp`
    this._writeChain = this._writeChain.then(async () => {
      try {
        await mkdir(dir, { recursive: true })
        await writeFile(tmp, snapshot, 'utf8')
        await rename(tmp, this.filePath)
      } catch (err) {
        console.error('[dsh-progress-orb] failed to persist settings:', err?.message || err)
      }
    })
  }

  async flush() {
    await this._writeChain
  }
}
