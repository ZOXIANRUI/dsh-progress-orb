import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { SettingsStore as BaseSettingsStore, applySettingsPatch, DEFAULT_SETTINGS } from './settings.js'

/**
 * 每次调用都从磁盘读取 appearance.json，避免宿主热重载时 Node CJS/ESM 模块缓存
 * 保留旧的样式目录导致新样式被白名单拒绝。
 */
export function loadAppearance() {
  try {
    const raw = readFileSync(fileURLToPath(new URL('./appearance.json', import.meta.url)), 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.orbStyles) && parsed.orbStyles.length && parsed.orbColors) return parsed
  } catch { /* fallback below */ }
  return {
    orbStyles: [{ key: 'mascot', label: '大肥鱼干饭娘（四色图）', en: 'Rice Whale Girl (4-state)', desc: '' }],
    orbColors: { aurora: { c1: '#4f7cff', c2: '#8b5cf6', ring: '#7aa5ff' } },
    cardStyles: [{ key: 'glass', label: '毛玻璃悬浮窗' }],
    cardColors: { midnight: { label: '午夜蓝黑' } },
  }
}

export function applyPatchFresh(current, patch) {
  const cat = loadAppearance()
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, issues: ['设置补丁必须是对象'] }
  }
  const cardStyles = Array.isArray(cat.cardStyles) && cat.cardStyles.length ? cat.cardStyles : [{ key: 'glass' }]

  const styleKeys = ['orbStyle', 'orbColor', 'cardStyle', 'cardColor']
  const nonStylePatch = { ...patch }
  const stylePatch = {}
  for (const k of styleKeys) {
    if (k in nonStylePatch) {
      stylePatch[k] = nonStylePatch[k]
      delete nonStylePatch[k]
    }
  }

  const curStyle = {
    orbStyle: cat.orbStyles.some((s) => s.key === current?.orbStyle) ? current.orbStyle : cat.orbStyles[0].key,
    orbColor: cat.orbColors[current?.orbColor] ? current.orbColor : Object.keys(cat.orbColors)[0],
    cardStyle: cardStyles.some((s) => s.key === current?.cardStyle) ? current.cardStyle : cardStyles[0].key,
    cardColor: cat.cardColors[current?.cardColor] ? current.cardColor : Object.keys(cat.cardColors)[0],
  }

  const res = applySettingsPatch({ ...(current || {}), ...curStyle }, nonStylePatch)
  if (!res.ok) return res

  const value = { ...res.value }
  const nextStyle = {
    orbStyle: 'orbStyle' in stylePatch ? stylePatch.orbStyle : curStyle.orbStyle,
    orbColor: 'orbColor' in stylePatch ? stylePatch.orbColor : curStyle.orbColor,
    cardStyle: 'cardStyle' in stylePatch ? stylePatch.cardStyle : curStyle.cardStyle,
    cardColor: 'cardColor' in stylePatch ? stylePatch.cardColor : curStyle.cardColor,
  }
  const issues = []
  if (!cat.orbStyles.some((s) => s.key === nextStyle.orbStyle)) issues.push('orbStyle 不支持的悬浮球样式')
  if (!(nextStyle.orbColor in cat.orbColors)) issues.push('orbColor 不支持的悬浮球配色')
  if (!cardStyles.some((s) => s.key === nextStyle.cardStyle)) issues.push('cardStyle 不支持的会话窗样式')
  if (!(nextStyle.cardColor in cat.cardColors)) issues.push('cardColor 不支持的会话窗配色')
  if (issues.length) return { ok: false, issues }

  value.orbStyle = nextStyle.orbStyle
  value.orbColor = nextStyle.orbColor
  value.cardStyle = nextStyle.cardStyle
  value.cardColor = nextStyle.cardColor
  return { ok: true, value }
}

export class FreshSettingsStore extends BaseSettingsStore {
  async load() {
    try {
      const text = await readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(text)
      const r = applyPatchFresh(DEFAULT_SETTINGS, parsed)
      this.value = r.ok ? r.value : applyPatchFresh(DEFAULT_SETTINGS, {}).value
    } catch {
      this.value = applyPatchFresh(DEFAULT_SETTINGS, {}).value
    }
    return this.value
  }

  update(patch) {
    const result = applyPatchFresh(this.value, patch)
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
}
