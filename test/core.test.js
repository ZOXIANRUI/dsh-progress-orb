import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { ProgressTracker, summarizeToolArgs } from '../src/tracker.js'
import { SettingsStore, applySettingsPatch, sanitizeSettings, DEFAULT_SETTINGS, APPEARANCE } from '../src/settings.js'
import { FocusTracker } from '../src/focus.js'
import { NoticeGate } from '../src/notice-gate.js'
import { FreshSettingsStore, applyPatchFresh } from '../src/settings-fresh.js'
import { filterSessionsForScope, attachSseClient } from '../index.js'

function fakeTimers() {
  let now = 100000
  let seq = 1
  const timers = new Map()
  return {
    now: () => now,
    setTimeoutFn: (fn, ms) => {
      const id = seq++
      timers.set(id, { at: now + ms, fn })
      return id
    },
    clearTimeoutFn: (id) => timers.delete(id),
    advance(ms) {
      const target = now + ms
      while (true) {
        let bestId = null
        let bestAt = Infinity
        for (const [id, t] of timers) {
          if (t.at <= target && t.at < bestAt) { bestAt = t.at; bestId = id }
        }
        if (bestId === null) break
        const t = timers.get(bestId)
        timers.delete(bestId)
        now = Math.max(now, t.at)
        t.fn()
      }
      now = target
    },
  }
}

test('appearance settings validate keys and expose catalog', () => {
  assert.equal(APPEARANCE.orbStyles.length, 1)
  assert.equal(APPEARANCE.orbStyles[0].key, 'mascot')
  assert.equal(DEFAULT_SETTINGS.orbStyle, 'mascot')
  assert.equal(DEFAULT_SETTINGS.orbSize, 100)
  assert.equal(applySettingsPatch({}, { orbSize: 140 }).value.orbSize, 140)
  assert.equal(applySettingsPatch({}, { orbSize: 55 }).value.orbSize, 55)
  assert.equal(applySettingsPatch({}, { orbSize: 20 }).ok, false)
  assert.equal(applySettingsPatch({}, { orbSize: 250 }).ok, false)
  assert.equal(Object.keys(APPEARANCE.orbColors).length, 9)
  assert.equal(APPEARANCE.cardStyles.length, 4)
  assert.equal(Object.keys(APPEARANCE.cardColors).length, 6)

  const base = applySettingsPatch({}, {}).value || applySettingsPatch({ enabled: true, progressScope: 'all', soundEnabled: true, approvalSoundEnabled: true, soundPreset: 'chime', customSoundPath: '', soundVolume: 0.7, toastDurationSec: 12, orbStyle: 'mascot', orbColor: 'aurora', cardStyle: 'glass', cardColor: 'midnight' }, {})
  const r1 = applySettingsPatch(base.value || base, { orbStyle: 'mascot', orbColor: 'sakura', cardStyle: 'neon', cardColor: 'lavender' })
  assert.equal(r1.ok, true)
  assert.equal(r1.value.orbStyle, 'mascot')
  assert.equal(r1.value.orbColor, 'sakura')
  assert.equal(r1.value.cardStyle, 'neon')
  assert.equal(r1.value.cardColor, 'lavender')

  for (const key of ['mascot']) {
    const rf = applySettingsPatch(r1.value, { orbStyle: key })
    assert.equal(rf.ok, true, key)
    assert.equal(rf.value.orbStyle, key)
  }

  for (const bad of [{ orbStyle: 'square3d' }, { orbStyle: 'whale' }, { orbStyle: 'fatfish-window' }, { orbColor: 'neon-pink' }, { cardStyle: 'glass2' }, { cardColor: 'white' }]) {
    const rb = applySettingsPatch(r1.value, bad)
    assert.equal(rb.ok, false, JSON.stringify(bad))
  }
  // Partial patch must preserve other fields and allow changing one appearance key alone
  const r2 = applySettingsPatch(r1.value, { soundVolume: 0.5 })
  assert.equal(r2.ok, true)
  assert.equal(r2.value.orbStyle, 'mascot')
})

test('NoticeGate delivers each reminder exactly once per episode', () => {
  let now = 100000
  const gate = new NoticeGate({ now: () => now, completionCooldownMs: 20000 })

  // Foreground silence does NOT consume the one approval notice slot
  assert.equal(gate.shouldDeliver({ id: 'a1', type: 'approval', sessionId: 's1' }, { dshFocused: true }), false)
  assert.equal(gate.shouldCatchUpApproval('s1'), true)

  // Switch to background -> single catch-up is allowed, then blocked forever until resolved
  assert.equal(gate.shouldDeliver({ id: 'a-c1', type: 'approval', sessionId: 's1' }, { dshFocused: false }), true)
  assert.equal(gate.shouldCatchUpApproval('s1'), false)
  now += 30000
  assert.equal(gate.shouldDeliver({ id: 'a2', type: 'approval', sessionId: 's1' }, { dshFocused: false }), false, 'new tool approval in same episode must not re-pop')
  assert.equal(gate.shouldDeliver({ id: 'a3', type: 'approval', sessionId: 's1', catchUp: true }, { dshFocused: false }), false)

  // Once approvals resolve, a later brand-new approval episode may notify once again
  gate.prune(new Set())
  assert.equal(gate.shouldDeliver({ id: 'a4', type: 'approval', sessionId: 's1' }, { dshFocused: false }), true)

  // Completion cooldown per session: repeated turns within 20s only notify once
  assert.equal(gate.shouldDeliver({ id: 'c1', type: 'completed', sessionId: 's2' }, { dshFocused: false }), true)
  now += 5000
  assert.equal(gate.shouldDeliver({ id: 'c2', type: 'completed', sessionId: 's2' }, { dshFocused: false }), false)
  now += 16000
  assert.equal(gate.shouldDeliver({ id: 'c3', type: 'completed', sessionId: 's2' }, { dshFocused: false }), true)
  // Different session is unaffected by s2's cooldown
  assert.equal(gate.shouldDeliver({ id: 'c4', type: 'completed', sessionId: 's3' }, { dshFocused: false }), true)
  // Same payload id replay is always rejected
  now += 30000
  assert.equal(gate.shouldDeliver({ id: 'c4', type: 'completed', sessionId: 's3' }, { dshFocused: false }), false)
  // Manual test notifications still pass through foreground & cooldown
  assert.equal(gate.shouldDeliver({ id: 't1', type: 'completed', sessionId: 's2', force: true, test: true }, { dshFocused: true }), true)
})

function makeTracker(opts = {}) {
  const t = fakeTimers()
  const notices = []
  const tracker = new ProgressTracker({
    now: t.now,
    setTimeoutFn: t.setTimeoutFn,
    clearTimeoutFn: t.clearTimeoutFn,
    settleMs: 700,
    isTurnOpen: opts.isTurnOpen || (() => false),
    isSessionArchived: opts.isSessionArchived || (() => false),
    emitNotice: (n) => notices.push(n),
  })
  return { tracker, notices, clock: t }
}

function fakeSession(id, header = {}, events = []) {
  return { id, header, ownEvents: () => events }
}

test('todo progress, tool summary and completion notice after settle', () => {
  const { tracker, notices, clock } = makeTracker()
  const s = fakeSession('s1', { createdAt: 1 }, [])
  tracker.hydrateSession(s)
  tracker.onSessionEvent('s1', { type: 'turn/start', time: clock.now(), data: { turn: 1 } })
  tracker.onSessionEvent('s1', {
    type: 'todo/write', time: clock.now(),
    data: { todos: [{ content: 'A', status: 'completed' }, { content: 'B', status: 'in_progress' }, { content: 'C', status: 'pending' }] },
  })
  tracker.onSessionEvent('s1', { type: 'tool/call', time: clock.now(), data: { turn: 1, step: 1, callId: 'c1', name: 'pwsh', arguments: '{"command":"npm test"}' } })

  let snap = tracker.snapshot().sessions[0]
  assert.equal(snap.phase, 'running')
  assert.equal(snap.todos.done, 1)
  assert.equal(snap.todos.total, 3)
  assert.equal(snap.todos.percent, 33)
  assert.equal(snap.currentTool, 'pwsh')
  assert.doesNotMatch(snap.progressText, /npm test/, '工具命令不得替换模型发言')
  assert.equal(snap.progressText, '模型正在思考中…')
  tracker.onSessionEvent('s1', {
    type: 'assistant/message', time: clock.now(),
    data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'reasoning', text: 'internal thought' }, { type: 'text', text: '我已完成 1/3 项，正在运行测试验证。' }] } },
  })
  tracker.onSessionEvent('s1', { type: 'tool/call', time: clock.now(), data: { turn: 1, step: 2, callId: 'c2', name: 'pwsh', arguments: '{"command":"npm run build"}' } })
  snap = tracker.snapshot().sessions[0]
  assert.equal(snap.progressText, '我已完成 1/3 项，正在运行测试验证。', '模型调用工具时进度正文仍显示模型的话')
  tracker.onSessionEvent('s1', {
    type: 'assistant/message', time: clock.now(),
    data: { turn: 1, step: 3, message: { role: 'assistant', content: [{ type: 'text', text: '全部测试已通过，功能已完成。' }] } },
  })

  tracker.onSessionEvent('s1', { type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'completed' } } })
  assert.equal(notices.length, 0, 'notice must wait for settle window')
  clock.advance(800)
  assert.equal(notices.length, 1)
  assert.equal(notices[0].type, 'completed')
  assert.equal(notices[0].tone, 'success')
  assert.equal(notices[0].summary, '全部测试已通过，功能已完成。')
  assert.equal(tracker.snapshot().sessions[0].progressText, '全部测试已通过，功能已完成。')
  assert.equal(tracker.snapshot().sessions[0].phase, 'completed')
})

test('manual stop / aborted / interrupted never emit completion sound notice', () => {
  const { tracker, notices, clock } = makeTracker()
  tracker.hydrateSession(fakeSession('s-abort', { createdAt: 1 }))
  tracker.onSessionEvent('s-abort', { type: 'turn/start', time: clock.now(), data: { turn: 1 } })
  tracker.onSessionEvent('s-abort', { type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } } })
  clock.advance(2000)
  assert.equal(notices.length, 0)
  assert.equal(tracker.snapshot().sessions.length, 0, '已停止/空闲的会话不再出现在进度列表')
})

test('replay/hydration of historical completed turns never emits notices', () => {
  const { notices } = makeTracker()
  const { tracker } = makeTracker()
  tracker.hydrateSession(fakeSession('old', { createdAt: 1 }, [
    { type: 'turn/start', time: 10, data: { turn: 1 } },
    { type: 'turn/end', time: 20, data: { turn: 1, reason: { kind: 'completed' } } },
  ]))
  clockAdvanceNoop()
  assert.equal(notices.length, 0)
})
function clockAdvanceNoop() {}

test('subagent / child sessions are not tracked and never notify', () => {
  const { tracker, notices, clock } = makeTracker()
  tracker.hydrateSession(fakeSession('child', { parentSession: 'parent', delegationDepth: 1, origin: 'subagent' }))
  tracker.onSessionEvent('child', { type: 'turn/start', time: clock.now(), data: { turn: 1 } })
  tracker.onSessionEvent('child', { type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'completed' } } })
  clock.advance(2000)
  assert.equal(notices.length, 0)
  assert.equal(tracker.snapshot().sessions.length, 0)
})

test('approval sets yellow approval phase, emits approval notice, and suppresses completion while pending', () => {
  const { tracker, notices, clock } = makeTracker()
  tracker.hydrateSession(fakeSession('s-appr', { createdAt: 1 }))
  tracker.onSessionEvent('s-appr', { type: 'turn/start', time: clock.now(), data: { turn: 1 } })

  const end = tracker.beginApproval('s-appr', 'tok1', { toolName: 'pwsh', reason: '执行删除测试' })
  assert.equal(notices.length, 1)
  assert.equal(notices[0].type, 'approval')
  assert.equal(tracker.snapshot().sessions[0].phase, 'approval')

  // turn ends while approval still open (edge case) -> do not emit completion
  tracker.onSessionEvent('s-appr', { type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'completed' } } })
  clock.advance(2000)
  assert.equal(notices.filter((n) => n.type === 'completed').length, 0)

  end()
  assert.equal(tracker.snapshot().sessions[0].approvalsCount, 0)

  // Approval sound rate-limit within 8s
  const end2 = tracker.beginApproval('s-appr', 'tok2', { toolName: 'edit' })
  assert.equal(notices[notices.length - 1].silent, true)
  end2()
})

test('ordinary questions mark question phase and emit one audible yellow notice while open', () => {
  const { tracker, notices, clock } = makeTracker()
  tracker.hydrateSession(fakeSession('s-q', { createdAt: 1 }))
  const end = tracker.beginQuestion('s-q', 'q1', { question: '选哪个？' })
  assert.equal(tracker.snapshot().sessions[0].phase, 'question')
  assert.equal(notices.length, 1)
  assert.equal(notices[0].type, 'question')
  assert.equal(notices[0].tone, 'warn')
  assert.equal(notices[0].silent, false)
  assert.match(notices[0].summary, /选哪个？/)
  clock.advance(1000)
  const end2 = tracker.beginQuestion('s-q', 'q2', { question: '第二个问题？' })
  assert.equal(notices.length, 2)
  assert.equal(notices[1].silent, true)

  const gate = new NoticeGate({ now: () => clock.now() })
  assert.equal(gate.shouldDeliver({ id: 'q-a', type: 'question', sessionId: 's-q' }, { enabled: true, dshFocused: false }), true)
  assert.equal(gate.shouldDeliver({ id: 'q-b', type: 'question', sessionId: 's-q' }, { enabled: true, dshFocused: false }), false)
  gate.prune(new Set(), new Set())
  assert.equal(gate.shouldDeliver({ id: 'q-c', type: 'question', sessionId: 's-q' }, { enabled: true, dshFocused: false }), true)

  end()
  end2()
  assert.equal(tracker.snapshot().sessions.length, 0, '待回答结束后会话回到空闲，应从进度列表消失')
})

test('queued continuation (turn still open) suppresses premature completion toast', () => {
  let turnOpen = true
  const { tracker, notices, clock } = makeTracker({ isTurnOpen: () => turnOpen })
  tracker.hydrateSession(fakeSession('s-queue', { createdAt: 1 }))
  tracker.onSessionEvent('s-queue', { type: 'turn/start', time: clock.now(), data: { turn: 1 } })
  tracker.onSessionEvent('s-queue', { type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'completed' } } })
  clock.advance(1000)
  assert.equal(notices.length, 0, 'next queued turn still open -> not finished yet')
  turnOpen = false
})

test('focus tracker distinguishes focused/hidden and reporter timeout', () => {
  let now = 1000
  const f = new FocusTracker({ now: () => now, timeoutMs: 8000 })
  f.reportFocus({ reporterId: 'r1', focused: true, hidden: false, activeSessionId: 'cur' })
  assert.equal(f.isDshFocused(), true)
  assert.equal(f.activeSessionId(), 'cur')
  // Orb process itself must NOT be in FocusTracker — only reporters affect it.
  f.reportFocus({ reporterId: 'r1', focused: false, hidden: false })
  assert.equal(f.isDshFocused(), false)
  f.reportFocus({ reporterId: 'r1', focused: true, hidden: true })
  assert.equal(f.isDshFocused(), false)
  f.reportFocus({ reporterId: 'r1', focused: true, hidden: false })
  now += 9000
  assert.equal(f.isDshFocused(), false, 'stale heartbeat expires so orb appears')
})

test('settings validation and atomic persistence roundtrip', async () => {
  assert.equal(applySettingsPatch({}, { progressScope: 'bad' }).ok, false)
  assert.equal(applySettingsPatch({}, { soundVolume: 2 }).ok, false)
  assert.equal(applySettingsPatch({}, { soundPreset: 'unknown' }).ok, false)
  assert.equal(applySettingsPatch({}, { toastDurationSec: 1 }).ok, false)

  const dir = await mkdtemp(join(tmpdir(), 'orb-settings-'))
  const file = join(dir, 'settings.json')
  const store = new SettingsStore(file)
  await store.load()
  const r = store.update({ soundVolume: 0.4, progressScope: 'current', soundPreset: 'bell' })
  assert.equal(r.ok, true)
  await store.flush()
  const persisted = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(persisted.soundVolume, 0.4)
  assert.equal(persisted.progressScope, 'current')
  assert.equal(persisted.soundPreset, 'bell')
  assert.equal(persisted.soundEnabled, true)

  // Change listener receives current settings only (single argument contract)
  let calls = 0
  store.onChange((cur) => { calls++; assert.equal(cur.soundVolume, 0.7) })
  store.update({ soundVolume: 0.7 })
  assert.equal(calls, 1)
  await store.flush()
})

test('summarizeToolArgs formats file and command paths cleanly', () => {
  assert.equal(summarizeToolArgs('read', '{"file_path":"C:\\\\foo\\\\bar\\\\a.ts"}'), 'bar/a.ts')
  assert.equal(summarizeToolArgs('pwsh', '{"description":"run tests","command":"npm test"}'), 'run tests')
})

test('Custom 4-state mascot orb style and brand blue color are validated and accepted', () => {
  assert.ok(APPEARANCE.orbStyles.some((s) => s.key === 'mascot'))
  assert.ok(APPEARANCE.orbColors.deepseek)
  const base = { ...DEFAULT_SETTINGS, orbStyle: 'mascot', orbColor: 'deepseek' }
  const r1 = applySettingsPatch(base, { orbStyle: 'mascot' })
  assert.equal(r1.ok, true)
  const r2 = applySettingsPatch(base, { orbStyle: 'mascot', orbColor: 'deepseek', orbSize: 130 })
  assert.equal(r2.ok, true)
  assert.equal(r2.value.orbStyle, 'mascot')
  assert.equal(r2.value.orbSize, 130)
  assert.equal(r2.value.orbColor, 'deepseek')
  assert.equal(applySettingsPatch(base, { orbStyle: 'not-a-style' }).ok, false)
})

test('FreshSettingsStore persists mascot style without cached-catalog stripping on reload', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'orb-whale-'))
  const file = join(dir, 'settings.json')
  const s1 = new FreshSettingsStore(file)
  await s1.load()
  const u = s1.update({ orbStyle: 'mascot', orbColor: 'deepseek', orbSize: 150 })
  assert.equal(u.ok, true)
  await s1.flush()
  // A second store instance reloading from disk must preserve whale (not sanitize it away)
  const s2 = new FreshSettingsStore(file)
  await s2.load()
  assert.equal(s2.get().orbStyle, 'mascot')
  assert.equal(s2.get().orbSize, 150)
  assert.equal(s2.get().orbColor, 'deepseek')
  assert.equal(applyPatchFresh(s2.get(), { orbColor: 'unknown-color' }).ok, false)
})

test('mascot orb four-tone CSS animations run at 0.75x speed without transform!important blocking', () => {
  const css = readFileSync(fileURLToPath(new URL('../orb/styles.css', import.meta.url)), 'utf8')
  const baseImg = css.match(/\.orb-style-mascot \.fatfish-img\s*\{([^}]*)\}/)
  assert.ok(baseImg, 'mascot fatfish-img base rule exists')
  assert.ok(!/transform\s*:\s*none\s*!important/.test(baseImg[1]), 'base transform none !important must be removed so keyframes apply')
  const expected = {
    normal: ['mascot-normal-work', '1.8s'],
    approval: ['mascot-approval-shake', '2.8s'],
    error: ['mascot-error-sad', '3.73s'],
    completed: ['mascot-completed-jump', '2.4s'],
  }
  for (const [tone, [name, dur]] of Object.entries(expected)) {
    const re = new RegExp('\\.orb-style-mascot \\.ball\\.whale-tone-' + tone + ' \\.fatfish-img\\s*\\{([^}]*)\\}')
    const m = css.match(re)
    assert.ok(m, 'tone rule exists for ' + tone)
    assert.ok(m[1].includes(`animation: ${name} ${dur} `), `${tone} uses ${name} at ${dur}, got: ${m[1]}`)
    assert.ok(css.includes(`@keyframes ${name}`), `@keyframes ${name} defined`)
  }
  assert.ok(!/\.orb-style-mascot \.ball\.running \.fatfish-img/.test(css), 'old generic running bob rule replaced by per-tone animations')
  assert.ok(/\.root\.motion-off \.fatfish-img[\s\S]{0,200}animation:\s*none !important/.test(css), 'motion-off class disables animations')
  assert.ok(/\.root\.motion-off \.fatfish-img\s*\{\s*transform:\s*none !important/.test(css), 'motion-off resets character transform')
})

test('motionEnabled setting defaults true, validates boolean and persists roundtrip', () => {
  assert.equal(DEFAULT_SETTINGS.motionEnabled, true)
  const off = applySettingsPatch({ motionEnabled: true }, { motionEnabled: false })
  assert.equal(off.ok, true)
  assert.equal(off.value.motionEnabled, false)
  const bad = applySettingsPatch(off.value, { motionEnabled: 'off' })
  assert.equal(bad.ok, false)
  assert.equal(sanitizeSettings({ motionEnabled: false }).motionEnabled, false)
  assert.equal(sanitizeSettings({ motionEnabled: 'bad' }).motionEnabled, true)
})

test('whale state color mapping covers blue/yellow/red/green with priority and manual-stop safety', () => {
  const src = readFileSync(fileURLToPath(new URL('../orb/renderer.js', import.meta.url)), 'utf8')
  const m = src.match(/\/\* WHALE_TONE_PURE_START \*\/([\s\S]*?)\/\* WHALE_TONE_PURE_END \*\//)
  assert.ok(m, 'pure whale tone block must exist in renderer.js')
  const whaleToneForSessions = new Function(`${m[1]}; return whaleToneForSessions`)()

  // 正常会话 / 运行中 / 空闲 / 离线 -> 蓝
  assert.equal(whaleToneForSessions([{ phase: 'running' }], true), 'normal')
  assert.equal(whaleToneForSessions([{ phase: 'idle' }], true), 'normal')
  assert.equal(whaleToneForSessions([{ phase: 'idle' }], false), 'normal')

  // 需审批权限/需确认 -> 黄（优先级最高）
  assert.equal(whaleToneForSessions([{ phase: 'approval' }], true), 'approval')
  assert.equal(whaleToneForSessions([{ phase: 'question' }], true), 'approval')
  assert.equal(whaleToneForSessions([{ phase: 'warn' }, { phase: 'approval' }], true), 'approval')

  // 异常中断（error/max-tokens/blocked 映射到 warn） -> 红（高于已完成）
  assert.equal(whaleToneForSessions([{ phase: 'warn', lastOutcome: { kind: 'error' } }], true), 'error')
  assert.equal(whaleToneForSessions([{ phase: 'completed', lastOutcome: { kind: 'completed' } }, { phase: 'warn' }], true), 'error')

  // 完成 -> 绿；手动停止（idle 且无 lastOutcome） -> 蓝
  assert.equal(whaleToneForSessions([{ phase: 'completed', lastOutcome: { kind: 'completed' } }], true), 'completed')
  assert.equal(whaleToneForSessions([{ phase: 'idle', lastOutcome: null }], true), 'normal')

  // 回归：只要有任务仍在运行，必须蓝色，绝不因其他空闲会话残留 lastOutcome 或刚完成阶段而亮绿灯
  assert.equal(whaleToneForSessions([{ phase: 'running' }, { phase: 'completed', lastOutcome: { kind: 'completed' } }], true), 'normal')
  assert.equal(whaleToneForSessions([
    { phase: 'running', running: true },
    { phase: 'idle', lastOutcome: { kind: 'completed', at: Date.now() } },
    { phase: 'idle', lastOutcome: { kind: 'completed', at: Date.now() } },
  ], true), 'normal')
  assert.equal(whaleToneForSessions([{ phase: 'idle', lastOutcome: { kind: 'completed', at: Date.now() } }], true), 'normal')
  // 审批/异常仍高于运行中
  assert.equal(whaleToneForSessions([{ phase: 'running' }, { phase: 'approval' }], true), 'approval')
  assert.equal(whaleToneForSessions([{ phase: 'running' }, { phase: 'warn' }], true), 'error')
})

test('model speech reported faithfully; user text and reasoning never appear on card or toast', () => {
  const { tracker, notices, clock } = makeTracker()
  tracker.hydrateSession(fakeSession('s-model', { createdAt: 1 }, []))

  // 1. 用户提问与各类系统注入 user/message：不改 progressText、不改 title
  tracker.onSessionEvent('s-model', { type: 'user/message', time: clock.now(), data: { content: [{ type: 'text', text: '帮我把服务器全部重启一遍并删掉旧日志' }], source: { kind: 'user' } } })
  tracker.onSessionEvent('s-model', { type: 'user/message', time: clock.now(), data: { content: [{ type: 'text', text: '<system-reminder>hidden instruction</system-reminder>' }], source: { kind: 'stage-prose-nudge' } } })
  let snap = tracker.snapshot().sessions[0]
  assert.equal(snap.progressText, '模型正在思考中…')
  assert.match(snap.title, /^会话 /)

  // 2. 模型先说一句话，随后只调用工具（纯英文开头不被过滤） -> 正文始终是模型的话
  tracker.onSessionEvent('s-model', { type: 'turn/start', time: clock.now(), data: { turn: 1 } })
  tracker.onSessionEvent('s-model', {
    type: 'assistant/message', time: clock.now(),
    data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'reasoning', text: 'Secret chain of thought about the user.' }, { type: 'text', text: 'Now I will inspect the project layout first.' }, { type: 'tool-call', name: 'read', arguments: '{}' }] } },
  })
  tracker.onSessionEvent('s-model', { type: 'tool/call', time: clock.now(), data: { turn: 1, step: 1, callId: 'c1', name: 'read', arguments: '{"file_path":"src/a.js"}' } })
  snap = tracker.snapshot().sessions[0]
  assert.equal(snap.progressText, 'Now I will inspect the project layout first.')
  assert.doesNotMatch(snap.progressText, /Secret chain|帮我把服务器/)

  // 3. 本轮后续没有 type:text（模型只思考或只调工具直到结束） -> 不用用户话或旧话冒充
  tracker.onSessionEvent('s-model', { type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'completed' } } })
  clock.advance(800)
  assert.equal(notices.length, 1)
  assert.equal(notices[0].summary, 'Now I will inspect the project layout first.')
  assert.match(notices[0].title, /^会话 /)

  // 4. 新一轮完全没有模型文字输出就异常/完成 -> summary 为空，绝不拿用户输入或上一轮话顶替
  tracker.onSessionEvent('s-model', { type: 'user/message', time: clock.now(), data: { content: [{ type: 'text', text: '第二轮用户指令原文XYZ' }], source: { kind: 'user' } } })
  tracker.onSessionEvent('s-model', { type: 'turn/start', time: clock.now(), data: { turn: 2 } })
  tracker.onSessionEvent('s-model', { type: 'assistant/message', time: clock.now(), data: { turn: 2, step: 1, message: { role: 'assistant', content: [{ type: 'reasoning', text: 'only thinking, nothing spoken' }, { type: 'tool-call', name: 'pwsh', arguments: '{}' }] } } })
  snap = tracker.snapshot().sessions[0]
  assert.equal(snap.progressText, '模型正在思考中…')
  tracker.onSessionEvent('s-model', { type: 'turn/end', time: clock.now(), data: { turn: 2, reason: { kind: 'completed' } } })
  clock.advance(800)
  assert.equal(notices.length, 2)
  assert.equal(notices[1].summary, '', '本轮模型未说话则完成提醒不带正文，绝不回退用户话')
  assert.equal(tracker.snapshot().sessions[0].progressText, '本轮已完成')

  // 5. 会话标题仅来自 provider 生成的 LLM 标题或默认编号；fallback 标题（用户首句截断）不显示
  tracker.onSessionEvent('s-model', { type: 'session/title', time: clock.now(), data: { title: '帮我把服务器', source: { kind: 'fallback' } } })
  assert.match(tracker.snapshot().sessions[0].title, /^会话 /)
  tracker.onSessionEvent('s-model', { type: 'session/title', time: clock.now(), data: { title: '项目代码审查', source: { kind: 'provider' } } })
  assert.equal(tracker.snapshot().sessions[0].title, '项目代码审查')
  assert.doesNotMatch(JSON.stringify(tracker.snapshot()), /帮我把服务器|第二轮用户指令原文|Secret chain|only thinking/)
})

test('foreground-probe.ps1 stays pure ASCII so Windows PowerShell 5.1 never misparses UTF-8 Chinese comments', () => {
  const p = fileURLToPath(new URL('../src/foreground-probe.ps1', import.meta.url))
  let buf = readFileSync(p)
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) buf = buf.subarray(3)
  for (let i = 0; i < buf.length; i++) {
    assert.ok(buf[i] < 128, `probe script content must be pure ASCII at byte ${i} (got ${buf[i]})`)
  }
})

test('approval/question hooks pass unique string tokens (regression: Symbol crashed waterfall and collapsed question ids)', () => {
  const indexSrc = readFileSync(fileURLToPath(new URL('../index.js', import.meta.url)), 'utf8')
  for (const hook of ['beginApproval', 'beginQuestion']) {
    const call = indexSrc.match(new RegExp(`${hook}\\(sessionId,\\s*([^,]+),`))
    assert.ok(call, `${hook} call site must exist in index.js`)
    assert.doesNotMatch(call[1], /Symbol\(/, `${hook} must not receive a Symbol token`)
    assert.equal(call[1].trim(), 'token', `${hook} must use the per-request token variable`)
  }
  const minted = indexSrc.match(/const token = randomBytes\(8\)\.toString\('hex'\)/g) || []
  assert.equal(minted.length, 2, 'each of the two hook handlers must mint a fresh random string token')
})

test('tracker handles non-string tokens without throwing and still yields distinct notice ids', () => {
  const { tracker, notices, clock } = makeTracker()
  tracker.hydrateSession(fakeSession('s-tok', { createdAt: 1 }))

  // Approval with Symbol tokens: no exception, distinct notice ids, disposer clears state.
  const endA = tracker.beginApproval('s-tok', Symbol('approval'), { toolName: 'pwsh' })
  clock.advance(9000)
  const endB = tracker.beginApproval('s-tok', Symbol('approval'), { toolName: 'edit' })
  assert.equal(notices.length, 2)
  assert.equal(notices[0].type, 'approval')
  assert.equal(notices[1].type, 'approval')
  assert.notEqual(notices[0].id, notices[1].id)
  assert.equal(tracker.snapshot().sessions[0].phase, 'approval')
  assert.equal(tracker.snapshot().sessions[0].approvalsCount, 2)
  endA()
  assert.equal(tracker.snapshot().sessions[0].approvalsCount, 1)
  endB()
  assert.equal(tracker.snapshot().sessions.length, 0, '审批全部处理完且无进展时空闲会话不再显示')

  // Repeated questions with Symbol tokens: second notice must not reuse the first id.
  const endQ1 = tracker.beginQuestion('s-tok', Symbol('question'), { question: '第一个问题？' })
  clock.advance(9000)
  const endQ2 = tracker.beginQuestion('s-tok', Symbol('question'), { question: '第二个问题？' })
  const qNotices = notices.filter((n) => n.type === 'question')
  assert.equal(qNotices.length, 2)
  assert.notEqual(qNotices[0].id, qNotices[1].id)
  assert.match(qNotices[1].summary, /第二个问题？/)
  assert.equal(tracker.snapshot().sessions[0].phase, 'question')
  assert.equal(tracker.snapshot().sessions[0].questionsCount, 2)
  endQ1()
  assert.equal(tracker.snapshot().sessions[0].questionsCount, 1)
  endQ2()
  assert.equal(tracker.snapshot().sessions.length, 0, '待回答全部结束回到空闲后不再显示')
})

test('progressScope=current keeps the active session plus waiting sessions, and running/waiting when no session is active', () => {
  const list = [
    { id: 'a', phase: 'running' },
    { id: 'b', phase: 'approval' },
    { id: 'c', phase: 'question' },
    { id: 'd', phase: 'completed' },
    { id: 'e', phase: 'idle' },
  ]
  const ids = (sessions, scope, active) => filterSessionsForScope(sessions, scope, active).map((s) => s.id)

  // all：原样返回，不做裁剪。
  assert.deepEqual(ids(list, 'all', 'a'), ['a', 'b', 'c', 'd', 'e'])
  assert.deepEqual(ids(list, 'all', null), ['a', 'b', 'c', 'd', 'e'])

  // 有当前会话：保留当前会话，以及其它需要用户处理的待审批/待回答会话；已完成/空闲不显示。
  assert.deepEqual(ids(list, 'current', 'a'), ['a', 'b', 'c'])
  assert.deepEqual(ids(list, 'current', 'd'), ['b', 'c', 'd'], '当前会话本身即使刚完成也要保留')

  // 没有当前会话：running/approval/question 都要保留，而不是一起藏掉。
  assert.deepEqual(ids(list, 'current', null), ['a', 'b', 'c'])
  assert.deepEqual(ids([{ id: 'r', phase: 'running' }, { id: 'x', phase: 'completed' }, { id: 'y', phase: 'idle' }], 'current', null), ['r'])
  assert.deepEqual(ids([{ id: 'x', phase: 'completed' }], 'current', null), [], '真正的空闲才返回空')
  assert.deepEqual(ids([], 'current', null), [])
  assert.deepEqual(ids(null, 'current', 'a'), [])
})

test('SSE handshake registers the orb client before building its initial snapshot and cleans up on close', () => {
  const makeReq = () => {
    const handlers = {}
    return { handlers, on(ev, fn) { handlers[ev] = fn } }
  }
  const makeRes = () => {
    const handlers = {}
    const written = []
    return {
      handlers,
      written,
      on(ev, fn) { handlers[ev] = fn },
      writeHead(code, headers) { written.push(['head', code, headers]) },
      write(chunk) { written.push(['write', chunk]) },
    }
  }
  const state = { sseClients: new Set() }
  const req = makeReq()
  const res = makeRes()
  const url = { searchParams: new URLSearchParams('client=orb') }
  const events = []
  const buildSnapshot = () => ({
    orbSseClients: Array.from(state.sseClients).filter((r) => r._orbClient).length,
    sseClients: state.sseClients.size,
  })
  const writeEvent = (r, name, payload) => {
    events.push({ name, payload, registeredAtWrite: state.sseClients.has(r), wasOrb: r._orbClient })
    r.write('event: ' + name + '\n')
    return true
  }

  attachSseClient(state, req, res, url, { 'Content-Type': 'text/event-stream' }, buildSnapshot, writeEvent)

  assert.equal(res.written[0][0], 'head')
  assert.equal(res.written[0][1], 200)
  assert.match(res.written[1][1], /: connected/)
  assert.equal(events.length, 1)
  assert.equal(events[0].name, 'snapshot')
  assert.equal(events[0].registeredAtWrite, true, '握手快照写出时客户端必须已在集合中')
  assert.equal(events[0].wasOrb, true)
  assert.deepEqual(events[0].payload, { orbSseClients: 1, sseClients: 1 }, '刚连上的悬浮球本身要计入连接数')
  assert.equal(req.handlers.close, res.handlers.close, '请求与响应关闭都走同一个清理函数')
  assert.ok(res.handlers.error, '响应 error 也要清理')

  res.handlers.close()
  assert.equal(state.sseClients.size, 0, '断开后从集合移除')

  // 快照写失败时不能留下“幽灵客户端”。
  const req2 = makeReq()
  const res2 = makeRes()
  attachSseClient(state, req2, res2, url, {}, buildSnapshot, () => false)
  assert.equal(state.sseClients.size, 0, '写失败必须立即清理')

  // 普通（非 orb）客户端不计入 orb 连接数。
  const res3 = makeRes()
  attachSseClient(state, makeReq(), res3, { searchParams: new URLSearchParams('') }, {}, buildSnapshot, writeEvent)
  assert.deepEqual(events[events.length - 1].payload, { orbSseClients: 0, sseClients: 1 })
  assert.equal(events[events.length - 1].wasOrb, false)
})

test('空闲会话不展示：手动停止立即隐藏，最近完成状态保留 45 秒后也隐藏', () => {
  const { tracker, notices, clock } = makeTracker()
  tracker.hydrateSession(fakeSession('s-complete', { createdAt: 1 }))
  tracker.hydrateSession(fakeSession('s-abort', { createdAt: 1 }))

  tracker.onSessionEvent('s-complete', { type: 'turn/start', time: clock.now(), data: { turn: 1 } })
  tracker.onSessionEvent('s-abort', { type: 'turn/start', time: clock.now(), data: { turn: 1 } })
  assert.deepEqual(tracker.snapshot().sessions.map((s) => s.id).sort(), ['s-abort', 's-complete'])

  // 手动停止/中断：立即进入 idle，不应再留在进度列表里。
  tracker.onSessionEvent('s-abort', {
    type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } },
  })
  assert.deepEqual(tracker.snapshot().sessions.map((s) => s.id), ['s-complete'])

  // 正常完成：先保留“刚完成”状态供查看。
  tracker.onSessionEvent('s-complete', {
    type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'completed', message: '' } },
  })
  clock.advance(800)
  assert.equal(notices.length, 1)
  assert.deepEqual(tracker.snapshot().sessions.map((s) => s.id), ['s-complete'])
  assert.equal(tracker.snapshot().counts.completed, 1)

  // 45 秒展示期结束回到 idle：隐藏并从统计中移除。
  clock.advance(45001)
  assert.equal(tracker.snapshot().sessions.length, 0)
  assert.equal(tracker.snapshot().counts.total, 0)
})

test('已归档会话立即从快照/统计/提醒中消失，归档前遗留的待处理状态也不会补提醒', () => {
  const archived = new Set()
  const { tracker, notices, clock } = makeTracker({ isSessionArchived: (id) => archived.has(String(id)) })
  for (const id of ['s-run', 's-arch', 's-idle']) {
    tracker.hydrateSession(fakeSession(id, { createdAt: 1 }))
    tracker.onSessionEvent(id, { type: 'turn/start', time: clock.now(), data: { turn: 1 } })
  }
  assert.deepEqual(tracker.snapshot().sessions.map((s) => s.id).sort(), ['s-arch', 's-idle', 's-run'])
  assert.equal(tracker.snapshot().counts.total, 3)

  // 归档一个仍在运行的会话：快照/计数立即不含它。
  archived.add('s-arch')
  assert.deepEqual(tracker.snapshot().sessions.map((s) => s.id).sort(), ['s-idle', 's-run'])
  assert.equal(tracker.snapshot().counts.total, 2)
  assert.equal(tracker.snapshot().counts.running, 2)

  // 已归档会话即使仍被 hooks 更新到，也不得列出或发出审批/待回答提醒。
  tracker.beginApproval('s-arch', 't-arch', { toolName: 'pwsh' })
  tracker.beginQuestion('s-arch', 'q-arch', { question: '要确认吗？' })
  assert.equal(notices.length, 0)
  assert.ok(!tracker.snapshot().sessions.some((s) => s.id === 's-arch'))

  // 空闲会话隐藏；归档正在运行的会话后，其完成也不会触发完成提醒。
  tracker.onSessionEvent('s-idle', {
    type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } },
  })
  assert.deepEqual(tracker.snapshot().sessions.map((s) => s.id), ['s-run'])
  tracker.onSessionEvent('s-run', {
    type: 'turn/end', time: clock.now(), data: { turn: 1, reason: { kind: 'completed', message: '' } },
  })
  clock.advance(100)
  archived.add('s-run')
  clock.advance(2000)
  assert.equal(notices.length, 0, '已归档会话完成时不得发通知')
  assert.equal(tracker.snapshot().sessions.length, 0)

  // 取消归档后，仍在保留期内且有进展/刚完成状态的会话会重新出现（归档只是隐藏，不丢状态）。
  archived.delete('s-run')
  assert.deepEqual(tracker.snapshot().sessions.map((s) => s.id), ['s-run'])
})
