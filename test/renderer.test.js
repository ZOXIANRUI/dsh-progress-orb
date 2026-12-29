import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ORB_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'orb')

class FakeClassList {
  constructor(el) { this.el = el; this.set = new Set() }
  add(...cls) { for (const c of cls) this.set.add(c) }
  remove(...cls) { for (const c of cls) this.set.delete(c) }
  contains(c) { return this.set.has(c) }
  toggle(c, force) {
    const next = force === undefined ? !this.set.has(c) : Boolean(force)
    if (next) this.set.add(c); else this.set.delete(c)
    return next
  }
}

class FakeElement {
  constructor(tag, owner) {
    this.tagName = String(tag).toUpperCase()
    this.ownerDocument = owner
    this.id = ''
    this.className = ''
    this.classList = new FakeClassList(this)
    this.style = { setProperty(k, v) { this[k] = v }, removeProperty(k) { delete this[k] } }
    this.children = []
    this.parentNode = null
    this.attributes = {}
    this.listeners = {}
    this._text = ''
    this._innerHTML = ''
    this._value = ''
    this.disabled = false
    this.type = ''
    this.title = ''
    this._naturalHeight = 40
  }
  get textContent() { return this._text }
  set textContent(v) { this._text = String(v); this.children = [] }
  get innerHTML() { return this._innerHTML }
  set innerHTML(v) { this._innerHTML = String(v); if (v === '') this.children = [] }
  get value() { return this._value }
  set value(v) { this._value = String(v) }
  get offsetHeight() {
    if (this.classList.contains('hidden')) return 0
    return this._naturalHeight || 0
  }
  get scrollHeight() { return this.offsetHeight }
  get classListName() { return [...this.classList.set].join(' ') }
  set classList_(v) { this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)) }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') {
        const t = new FakeElement('#text', this.ownerDocument)
        t.textContent = n
        this.appendChild(t)
      } else if (n) this.appendChild(n)
    }
  }
  prepend(...nodes) {
    for (const n of [...nodes].reverse()) this.children.unshift(n)
  }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child)
    child.parentNode = this
    this.children.push(child)
    return child
  }
  removeChild(child) {
    this.children = this.children.filter((c) => c !== child)
    child.parentNode = null
    return child
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this) }
  replaceChildren(...nodes) {
    for (const c of this.children) c.parentNode = null
    this.children = []
    for (const n of nodes) this.appendChild(n)
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v)
    if (k === 'class') this.className = String(v)
    if (k === 'id') this.id = String(v)
  }
  getAttribute(k) { return this.attributes[k] ?? null }
  addEventListener(type, fn) {
    ;(this.listeners[type] ||= []).push(fn)
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn)
  }
  dispatch(type, props = {}) {
    const ev = {
      type,
      target: this,
      button: 0,
      buttons: 1,
      isPrimary: true,
      pointerId: 1,
      screenX: 0,
      screenY: 0,
      key: '',
      preventDefault() {},
      stopPropagation() {},
      ...props,
    }
    for (const fn of [...(this.listeners[type] || [])]) fn(ev)
  }
  matches(selector) {
    if (selector.startsWith('.')) {
      const cls = selector.slice(1)
      return this.classList.contains(cls) || String(this.className).split(/\s+/).includes(cls)
    }
    return this.tagName === selector.toUpperCase()
  }
  closest(selector) {
    let cur = this
    while (cur) {
      if (cur.matches && cur.matches(selector)) return cur
      cur = cur.parentNode
    }
    return null
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null }
  querySelectorAll(selector) {
    const out = []
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.matches(selector)) out.push(ch)
        walk(ch)
      }
    }
    walk(this)
    return out
  }
  setPointerCapture() {}
  releasePointerCapture() {}
  focus() {}
}

class FakeDocument {
  constructor() {
    this.elementsById = new Map()
    this.documentElement = new FakeElement('html', this)
    this.body = new FakeElement('body', this)
    this.listeners = {}
    this.visibilityState = 'visible'
    this.activeElement = null
    this.documentElement.style = { setProperty(k, v) { this[k] = v } }
    this.documentElement.className = ''
    this.documentElement.classList = new FakeClassList(this.documentElement)
  }
  getElementById(id) { return this.elementsById.get(id) || null }
  createElement(tag) { return new FakeElement(tag, this) }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn) }
  removeEventListener() {}
  hasFocus() { return true }
}

function parseHtmlInto(doc, html) {
  const ids = new Map()
  const root = new FakeElement('body', doc)
  const stack = [root]
  const tagRe = /<\/?([a-zA-Z0-9-]+)([^>]*)>|<!--[\s\S]*?-->/g
  let m
  const voidTags = new Set(['meta', 'link', 'br', 'hr', 'input', 'img', 'path', 'circle', 'rect'])
  while ((m = tagRe.exec(html)) !== null) {
    if (m[0].startsWith('<!--')) continue
    const isClose = m[0].startsWith('</')
    const tag = m[1].toLowerCase()
    if (isClose) {
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName.toLowerCase() === tag) { stack.length = i; break }
      }
      continue
    }
    if (tag === 'path' || tag === 'defs') continue
    const el = new FakeElement(tag, doc)
    const attrs = m[2] || ''
    const idMatch = attrs.match(/id="([^"]+)"/)
    if (idMatch) { el.id = idMatch[1]; ids.set(el.id, el) }
    const clsMatch = attrs.match(/class="([^"]*)"/)
    if (clsMatch) {
      el.className = clsMatch[1]
      for (const c of clsMatch[1].split(/\s+/).filter(Boolean)) el.classList.add(c)
    }
    stack[stack.length - 1].appendChild(el)
    if (!voidTags.has(tag) && !m[0].endsWith('/>')) stack.push(el)
  }
  // 同步 className setter 与 classList 的兼容（renderer 会直接赋值 rootEl.className = ...）
  return ids
}

async function createHarness({ initialSessions = [] } = {}) {
  const html = readFileSync(join(ORB_DIR, 'index.html'), 'utf8')
  const doc = new FakeDocument()
  const ids = parseHtmlInto(doc, html)
  for (const [id, el] of ids) doc.elementsById.set(id, el)

  // 让 root.className = ... 同时刷新 classList（renderer 直接写 className 字符串）
  for (const el of ids.values()) {
    let rawClass = el.className || ''
    Object.defineProperty(el, 'className', {
      get() { return rawClass },
      set(v) {
        rawClass = String(v)
        el.classList.set = new Set(rawClass.split(/\s+/).filter(Boolean))
      },
    })
  }
  doc.documentElement.classList = new FakeClassList(doc.documentElement)
  doc.documentElement.style = { setProperty(k, v) { this[k] = v } }

  // 模拟浏览器布局：#panel 有完整自然高度 260px，flex:none 不被压缩
  ids.get('panel')._naturalHeight = 260
  ids.get('ball-wrap')._naturalHeight = 50

  const sizes = []
  const visibility = []
  const nativeCalls = []
  let blurCb = null
  const nativeApi = {
    getConfig: async () => ({ origin: 'http://127.0.0.1:50240', token: 'tok' }),
    setSize(w, h) { sizes.push({ w, h }); nativeCalls.push(['setSize', w, h]) },
    setVisible(v) { visibility.push(Boolean(v)); nativeCalls.push(['setVisible', v]) },
    sendTelemetry() {},
    dragStart() { nativeCalls.push(['dragStart']) },
    dragMove() { nativeCalls.push(['dragMove']) },
    dragEnd() { nativeCalls.push(['dragEnd']) },
    onBlurred(cb) { blurCb = cb },
    resetPosition() { nativeCalls.push(['resetPosition']) },
  }

  const snapshot = {
    now: Date.now(),
    dshFocused: false,
    activeSessionId: 's1',
    counts: { total: initialSessions.length, running: initialSessions.filter((s) => s.phase === 'running').length, waiting: 0, completed: 0 },
    settings: { enabled: true, progressScope: 'all', orbStyle: 'mascot', orbSize: 100, cardStyle: 'solid', soundPreset: 'chime', soundVolume: 0.5 },
    appearance: { orbStyles: [{ key: 'mascot' }], orbColors: { aurora: { c1: '#4f7cff', c2: '#8b5cf6' } }, cardStyles: [{ key: 'solid' }], cardColors: { snow: { bg: '#fff', isLight: true } } },
    sessions: initialSessions,
  }

  const sseListeners = {}
  class FakeEventSource {
    constructor(url) { this.url = url; FakeEventSource.last = this }
    addEventListener(name, fn) { (sseListeners[name] ||= []).push(fn) }
    close() {}
  }

  const timers = []
  const winListeners = {}
  const windowObj = {
    orbNative: nativeApi,
    screen: { availHeight: 1000 },
    devicePixelRatio: 1,
    innerWidth: 360,
    innerHeight: 400,
    addEventListener(type, fn) { (winListeners[type] ||= []).push(fn) },
    removeEventListener() {},
    setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 20)),
    clearTimeout: (id) => clearTimeout(id),
    setInterval: () => 9999, // 手动触发 tick，避免定时器干扰测试
    clearInterval: () => {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
  }

  const context = vm.createContext({
    window: windowObj,
    document: doc,
    EventSource: FakeEventSource,
    console,
    setTimeout: windowObj.setTimeout,
    clearTimeout: windowObj.clearTimeout,
    setInterval: windowObj.setInterval,
    clearInterval: windowObj.clearInterval,
    requestAnimationFrame: windowObj.requestAnimationFrame,
    fetch: async (url) => ({
      ok: true,
      json: async () => {
        if (String(url).endsWith('/custom-sound')) return {}
        return snapshot
      },
    }),
    Audio: class { constructor() { this.volume = 1 } play() { return Promise.resolve() } pause() {} },
  })
  const code = readFileSync(join(ORB_DIR, 'renderer.js'), 'utf8')
  vm.runInContext(code, context)

  // 等 boot() 的异步 fetch 完成
  await new Promise((r) => setTimeout(r, 60))

  return {
    doc, ids, sizes, visibility, nativeCalls, snapshot,
    pushEvent(name, payload) {
      for (const fn of sseListeners[name] || []) fn({ data: JSON.stringify(payload) })
    },
    lastSize: () => sizes[sizes.length - 1],
    isPanelHidden: () => ids.get('panel').classList.contains('hidden'),
    triggerBlur: () => blurCb && blurCb(),
    intervalCount: () => timers.length,
  }
}

test('渲染层：单击悬浮球展开面板，窗口高度匹配面板自然高度且连续重绘不缩小', async () => {
  const h = await createHarness({
    initialSessions: [{ id: 's1', title: '会话A', phase: 'running', running: true, progressText: '正在处理任务', todos: null }],
  })
  assert.equal(h.isPanelHidden(), true, '初始未展开')
  const collapsed = h.lastSize()
  assert.ok(collapsed.h < 100, '折叠时窗口紧凑：' + JSON.stringify(collapsed))

  const ball = h.ids.get('ball')
  // 真实浏览器序列：pointerdown -> pointerup -> click
  ball.dispatch('pointerdown', { screenX: 100, screenY: 100, buttons: 1 })
  ball.dispatch('pointerup', { screenX: 100, screenY: 100, buttons: 0 })
  ball.dispatch('click')
  await new Promise((r) => setTimeout(r, 30))

  assert.equal(h.isPanelHidden(), false, '单击后卡片必须展开')
  const open1 = h.lastSize()
  assert.ok(open1.h >= 300, '展开高度必须容纳 260px 面板 + 球体，不能压成细线：' + JSON.stringify(open1))
  assert.equal(h.visibility[h.visibility.length - 1], true, '展开时窗口必须可见')

  // 连续多次 snapshot 推送（模拟 SSE 快照与定时刷新），高度不得逐次缩水
  for (let i = 0; i < 5; i++) {
    h.pushEvent('snapshot', h.snapshot)
    await new Promise((r) => setTimeout(r, 15))
  }
  const openAfterTicks = h.lastSize()
  assert.equal(h.isPanelHidden(), false, '多次快照后面板仍展开')
  assert.equal(openAfterTicks.h, open1.h, '多次重绘高度保持稳定不越缩越细：' + JSON.stringify(openAfterTicks))

  // 展开状态下收到通知，不应强制把用户打开的面板收起
  h.pushEvent('notice', { id: 'n1', type: 'completed', force: false, test: false, tone: 'success', headlineZh: '完成提醒', summary: 's', sessionId: 's2', at: Date.now() })
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(h.isPanelHidden(), false, '收到通知不能擅自收起用户已展开的面板')
})

test('渲染层：拖拽不触发开合；指针捕获丢失后下次点击正常', async () => {
  const h = await createHarness({
    initialSessions: [{ id: 's1', title: '会话A', phase: 'running', running: true, progressText: 'x' }],
  })
  const ball = h.ids.get('ball')
  // 模拟按下后未收到 pointerup（如窗口外松手）的残留状态
  ball.dispatch('pointerdown', { screenX: 100, screenY: 100, buttons: 1 })
  // 无按键状态移动自动 cancel
  ball.dispatch('pointermove', { screenX: 104, screenY: 103, buttons: 0 })
  // 随后真实拖拽 40px
  ball.dispatch('pointerdown', { screenX: 100, screenY: 100, buttons: 1 })
  ball.dispatch('pointermove', { screenX: 140, screenY: 120, buttons: 1 })
  await new Promise((r) => setTimeout(r, 20))
  ball.dispatch('pointerup', { screenX: 140, screenY: 120, buttons: 0 })

  assert.equal(h.isPanelHidden(), true, '拖拽移动后松手不应把面板点开')
  assert.ok(h.nativeCalls.some((c) => c[0] === 'dragStart'), '应触发原生拖拽开始')
  assert.ok(h.nativeCalls.some((c) => c[0] === 'dragEnd'), '应触发原生拖拽结束')

  // 高 DPI 下 4px 微小手抖仍算单击（阈值 10px）
  ball.dispatch('pointerdown', { screenX: 200, screenY: 200, buttons: 1 })
  ball.dispatch('pointermove', { screenX: 204, screenY: 203, buttons: 1 })
  ball.dispatch('pointerup', { screenX: 204, screenY: 203, buttons: 0 })
  assert.equal(h.isPanelHidden(), false, '10px 内的微小抖动视为单击，正常展开')
})

test('渲染层：同一张提醒卡不重复重建 DOM，避免每秒/每次快照重播弹入动画', async () => {
  const h = await createHarness({
    initialSessions: [{ id: 's1', title: '会话A', phase: 'completed', running: false, progressText: '已完成' }],
  })
  const notice = {
    id: 'notice-fixed-1',
    type: 'completed',
    tone: 'success',
    test: false,
    force: false,
    headlineZh: '会话已完成',
    title: '会话A',
    summary: '任务执行完毕',
    sessionId: 's1',
    at: Date.now(),
  }
  h.pushEvent('notice', notice)
  await new Promise((r) => setTimeout(r, 10))
  const toastsEl = h.ids.get('toasts')
  assert.equal(toastsEl.children.length, 1, '应展示 1 张提醒卡')
  const firstNode = toastsEl.children[0]

  // 连续快照、心跳重绘、以及重复推送同一条提醒：卡片 DOM 引用必须保持不变
  for (let i = 0; i < 6; i++) {
    h.pushEvent('snapshot', h.snapshot)
    h.pushEvent('notice', { ...notice })
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(toastsEl.children.length, 1, '同一张提醒卡始终只有 1 张')
    assert.equal(toastsEl.children[0], firstNode, `第 ${i + 1} 次刷新不应替换提醒卡 DOM 节点（否则 pop-in 动画会重播）`)
  }
})

test('渲染层：DSH 在前台时预览面板不被随后的快照或 blur 立即收回，到期后自动收起', async () => {
  const h = await createHarness({
    initialSessions: [{ id: 's1', title: '会话A', phase: 'running', running: true, progressText: '运行中' }],
  })
  h.snapshot.dshFocused = true
  assert.equal(h.isPanelHidden(), true, '初始收起')
  h.pushEvent('orb-command', { command: 'preview-panel' })
  assert.equal(h.isPanelHidden(), false, '预览指令必须立即展开面板')
  // 预览期间连续收到 DSH 前台快照与 blur 事件，均不能收回预览面板
  for (let i = 0; i < 3; i++) {
    h.pushEvent('snapshot', { ...h.snapshot, dshFocused: true })
    h.triggerBlur()
  }
  assert.equal(h.isPanelHidden(), false, '预览期间收到前台快照/blur 不得收回面板')
  assert.equal(h.visibility[h.visibility.length - 1], true, '预览期间窗口必须保持可见')
  // 预览计时器到期后恢复前台自动收起规则
  await new Promise((r) => setTimeout(r, 45))
  assert.equal(h.isPanelHidden(), true, '预览到期后自动收起')
})

test('渲染层：progressScope=current 无当前会话时仍显示运行中进度，有当前会话时待审批/待回答不因切走而隐藏', async () => {
  const h = await createHarness({
    initialSessions: [
      { id: 's-run', title: '后台运行会话', phase: 'running', running: true, progressText: '正在跑' },
      { id: 's-done', title: '已完成会话', phase: 'completed', running: false, progressText: '已完成' },
    ],
  })
  h.snapshot.settings.progressScope = 'current'
  h.snapshot.activeSessionId = null
  h.pushEvent('snapshot', { ...h.snapshot })
  await new Promise((r) => setTimeout(r, 20))

  // 没有打开任何会话时，运行中的后台会话不能被藏掉：球为运行态且窗口可见。
  assert.ok(h.ids.get('ball').classList.contains('running'), '悬浮球应显示运行态，而不是空闲态')
  assert.equal(h.visibility[h.visibility.length - 1], true, '有运行中会话时悬浮球应可见')

  const ball = h.ids.get('ball')
  ball.dispatch('pointerdown', { screenX: 100, screenY: 100, buttons: 1 })
  ball.dispatch('pointerup', { screenX: 100, screenY: 100, buttons: 0 })
  ball.dispatch('click')
  await new Promise((r) => setTimeout(r, 30))
  assert.equal(h.isPanelHidden(), false, '单击展开面板')

  const listEl = h.ids.get('session-list')
  const sessionTitles = () => listEl.children
    .filter((c) => c.matches && c.matches('.session-card'))
    .map((c) => c.querySelector('.card-title')?.textContent)
  assert.deepEqual(sessionTitles(), ['后台运行会话'], '无当前会话时仍应列出运行中的会话（修复前是空列表）')
  assert.equal(h.ids.get('panel-title').textContent, '1 个会话运行中')

  // 切到另一个会话：当前会话 + 其它待审批/待回答会话都要显示；已完成的不显示。
  h.pushEvent('snapshot', {
    ...h.snapshot,
    activeSessionId: 's-active',
    sessions: [
      { id: 's-active', title: '当前会话', phase: 'running', running: true, progressText: '运行中' },
      { id: 's-question', title: '待回答会话', phase: 'question', running: false, progressText: '等待回答' },
      { id: 's-approval', title: '待审批会话', phase: 'approval', running: false, progressText: '等待审批' },
      { id: 's-done', title: '别的已完成', phase: 'completed', running: false, progressText: '已完成' },
    ],
  })
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(sessionTitles().sort(), ['待回答会话', '待审批会话', '当前会话'].sort(), '当前会话与所有待处理会话都应显示')
  assert.equal(h.ids.get('panel-title').textContent, '1 个会话待你确认权限', '审批优先于待回答与运行中')

  // 去掉审批后，待回答必须压过运行中显示在标题上，提醒用户先处理。
  h.pushEvent('snapshot', {
    ...h.snapshot,
    activeSessionId: 's-active',
    sessions: [
      { id: 's-active', title: '当前会话', phase: 'running', running: true, progressText: '运行中' },
      { id: 's-question', title: '待回答会话', phase: 'question', running: false, progressText: '等待回答' },
    ],
  })
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(sessionTitles(), ['当前会话', '待回答会话'])
  assert.equal(h.ids.get('panel-title').textContent, '1 个会话待你确认', '待回答必须优先于运行中提示用户处理')
})

test('渲染层：空闲和已归档会话不出现在面板列表与计数中', async () => {
  const h = await createHarness({
    initialSessions: [
      { id: 's-run', title: '仍在运行的会话', phase: 'running', running: true, progressText: '正在执行' },
      { id: 's-idle', title: '空闲会话', phase: 'idle', running: false, progressText: '' },
      { id: 's-arch', title: '已归档会话', phase: 'completed', running: false, progressText: '已完成', archived: true },
    ],
  })
  const ball = h.ids.get('ball')
  ball.dispatch('pointerdown', { screenX: 100, screenY: 100, buttons: 1 })
  ball.dispatch('pointerup', { screenX: 100, screenY: 100, buttons: 0 })
  ball.dispatch('click')
  await new Promise((r) => setTimeout(r, 30))

  const listEl = h.ids.get('session-list')
  const sessionTitles = () => listEl.children
    .filter((c) => c.matches && c.matches('.session-card'))
    .map((c) => c.querySelector('.card-title')?.textContent)
  assert.deepEqual(sessionTitles(), ['仍在运行的会话'], '只有非空闲、未归档的会话能出现在面板')
  assert.equal(h.ids.get('panel-title').textContent, '1 个会话运行中', '空闲/已归档会话不计入标题计数')

  // 即使服务端快照误带了空闲/已归档（或带 archived 标记）的会话，渲染层也必须兜底隐藏。
  h.pushEvent('snapshot', {
    ...h.snapshot,
    sessions: [
      { id: 's-idle', title: '空闲会话', phase: 'idle', running: false, progressText: '' },
      { id: 's-arch', title: '已归档会话', phase: 'completed', running: false, progressText: '已完成', archived: true },
    ],
  })
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(sessionTitles(), [], '全部被过滤后应显示空态，而不是遗留空闲/归档卡片')
  assert.equal(h.ids.get('panel-title').textContent, '会话进度')
})
