window.__ModuleLoader__.load({
  id: "dsh-progress-orb",
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports

    "use strict"

    const React = require("react")
    const h = React.createElement
    const API = "/dsh-progress-orb/api"
    const NS = "dsh-progress-orb"

    let localeT = null
    function t(zhText) {
      if (!localeT) return zhText
      try {
        const out = localeT(zhText)
        return typeof out === "string" && out ? out : zhText
      } catch {
        return zhText
      }
    }

    const UI_ZH = {}
    const UI_EN = {
      "悬浮球助手": "Progress orb",
      "运行正常": "Running",
      "进程启动中…": "Starting…",
      "已停用": "Disabled",
      "请确认悬浮球助手插件已启用；修改后此处会自动重试。": "Make sure the Progress orb plugin is enabled; this page retries automatically.",
      "正在加载悬浮球设置…": "Loading progress orb settings…",
      "独立于 DSH 主窗口的桌面级会话进度悬浮球，所有修改保存后立即生效。": "A desktop progress orb independent of the DSH window. Changes take effect immediately.",
      "总开关：开启": "Orb: On",
      "总开关：关闭": "Orb: Off",
      "DSH 当前在前台：悬浮球隐藏、静音": "DSH focused: orb hidden & silent",
      "DSH 当前在后台：悬浮球展示中": "DSH in background: orb visible",
      "核心显示规则": "Display rules",
      "基础设置": "General",
      "启用悬浮球": "Enable desktop orb",
      "关闭后桌面悬浮球进程会退出；重新开启时无需重启 DSH 即可启动。": "Turning off exits the desktop orb process; turning it back on restarts it without restarting DSH.",
      "进度显示范围": "Progress scope",
      "全部主会话": "All main sessions",
      "仅当前会话": "Current session only",
      "提示音设置": "Sound",
      "会话完成提示音": "Completion sound",
      "权限审批请求响铃": "Approval request sound",
      "主会话完成时播放提示音并弹出完成卡片（DSH 在前台时静默）。": "Play sound and show a completion card when a main session finishes (silent while DSH is focused).",
      "当会话弹出工具权限确认时播放提示音并弹出黄色提醒卡。": "Play sound and show a yellow alert card when a session requests tool permission.",
      "提示音音色": "Sound preset",
      "清脆叮咚（默认）": "Crisp chime (default)",
      "柔和双音": "Soft two-tone",
      "清亮钟声": "Clear bell",
      "自定义音频文件": "Custom audio file",
      "提示音量": "Volume",
      "调整所有合成提示音与自定义音频的播放音量。": "Volume for all built-in presets and custom audio files.",
      "▶ 试听提示音（本窗口）": "▶ Preview sound",
      "测试完成弹卡与铃声": "Test completion alert",
      "测试审批黄色提醒": "Test approval alert",
      "普通提问提醒响铃": "Question reminder sound",
      "角色动效开关": "Character motion",
      "开启大肥鱼四状态专属动作、水波扩散与光环呼吸效果；关闭后角色静止，状态颜色和提醒卡片不受影响。也可在悬浮球展开面板右上角点「动」按钮快速切换。": "Enable four-state character motion, water ripples and halo breathing. Turning off keeps characters still while colors and alerts stay unchanged. You can also click the \"动\" button in the expanded orb panel header.",
      "测试桌面提问提醒（预览 12 秒）": "Test question alert on desktop (12s preview)",
      "模型向你提问等你回答时播放提示音并弹黄色卡片（关闭后仅静音，卡片仍会显示）。": "Play a sound and show a yellow card when the model asks you a question (turning off mutes sound only; card still appears).",
      "完成卡片与位置": "Toast card & position",
      "完成提示卡显示时长": "Completion card duration",
      "完成弹卡超过该秒数后自动消失；审批卡会一直保留到处理完成（最长 60 秒）。": "Completion cards auto-dismiss after this duration; approval cards stay until handled (up to 60s).",
      "悬浮球位置": "Orb position",
      "按住悬浮球可直接拖动到屏幕任意位置，位置会自动记忆。也可恢复默认右下角位置。": "Drag the orb to move it; position is remembered. You can also reset it to the bottom-right corner.",
      "重置回默认右下角": "Reset to bottom-right",
      "当前主会话跟踪预览": "Live main-session tracking",
      "仅列主会话 · 每 2 秒刷新": "Main sessions only · refreshes every 2s",
      "暂时没有活跃或最近更新的主会话。": "No active or recently updated main sessions.",
      "打开会话": "Open session",
      "运行中": "Running",
      "待审批": "Approval needed",
      "异常中断": "Interrupted",
      "悬浮球大小": "Orb size",
      "默认 100%": "Default 100%",
      "桌面轮播预览四色（12 秒）": "Cycle 4 states on desktop (12s)",
      "待你确认": "Input needed",
      "已完成": "Completed",
      "需注意": "Attention",
      "空闲": "Idle",
      "仅展示 DSH 主界面当前正在查看的那个会话的进度。": "Only show progress of the session currently open in DSH.",
      "汇总展示所有正在运行、待审批及最近完成的主会话。": "Aggregate all running, approval-pending and recently completed main sessions.",
      "主会话完成时播放提示音（关闭后仅静音，完成卡片仍会显示；DSH 在前台时静默）。": "Play a sound when a main session completes (turning off only mutes sound; completion cards still show; silent while DSH is focused).",
      "会话请求权限审批时播放提示音（关闭后仅静音，黄色审批提醒卡仍会显示）。": "Play a sound when a session requests permission (turning off only mutes sound; yellow approval cards still show).",
      "完成弹卡超过该秒数后自动消失；审批提醒卡会保留到审批处理完成（点 × 可手动关闭）。": "Completion cards auto-dismiss after this many seconds; approval cards stay until handled (click × to close manually).",
      "输入本机音频文件的完整路径（支持 mp3 / wav / ogg / m4a / aac / flac，最大 30MB）：": "Enter the full path of a local audio file (mp3 / wav / ogg / m4a / aac / flac, max 30MB):",
      "保存路径": "Save path",
      "例如 D:\\Sounds\\notify.mp3": "e.g. D:\\Sounds\\notify.mp3",
      "测试会在桌面上临时显示悬浮球与弹卡 12 秒（可能一并展示当前未处理的真实审批），结束后恢复前台隐藏规则。": "Testing temporarily shows the orb and cards on the desktop for 12s (may also show pending real approvals), then restores auto-hide.",
      "测试桌面完成弹卡（预览 12 秒）": "Test desktop completion card (12s preview)",
      "测试桌面审批提醒（预览 12 秒）": "Test desktop approval alert (12s preview)",
      "未响应": "Unresponsive",
      "可播放": "Ready",
      "等待交互解锁": "Needs interaction",
      "自定义音频异常(已回退默认音)": "Custom audio failed (fallback used)",
      "播放异常": "Playback error",
      "未知": "Unknown",
      "音频状态：": "Audio: ",
      "悬浮球进程：": "Orb process: ",
      "已发送测试提醒到桌面悬浮球（12 秒内可见弹卡与提示音）": "Sent test alert to the desktop orb (card & sound within 12s)",
      "已发送测试弹卡（当前提示音关闭或音量为 0，仅显示卡片，12 秒后恢复）": "Sent test card (sound is off or volume is 0; card only, reverts in 12s)",
      "网络异常，操作失败：": "Network error, action failed: ",
      "已通知桌面悬浮球回到默认右下角位置": "Asked the desktop orb to return to bottom-right",
      "操作失败": "Action failed",
      "未运行": "Stopped",
      "播放中…": "Playing…",
      "外观与配色": "Appearance & Colors",
      "外观与配色说明": "Switch orb styles, card layouts and color palettes freely. Changes apply to the desktop orb immediately and are saved automatically.",
      "悬浮球样式": "Orb style",
      "悬浮球配色": "Orb color",
      "会话窗样式": "Session panel style",
      "会话窗配色": "Session panel color",
      "桌面预览当前外观（12 秒）": "Preview on desktop (12s)",
      "桌面预览完成弹卡配色（12 秒）": "Preview card & toast (12s)",
      "已通知桌面悬浮球展开外观预览 12 秒（当前已开启前台隐藏规则，预览期间会在桌面显示）。": "Asked the desktop orb to expand its panel preview for 12s on the desktop.",
      "预览外观失败：": "Failed to preview appearance: ",
      "运行中": "Running",
      "经典圆球": "Classic Orb",
      "圆润立体球身 + 外圈进度环": "Glossy sphere with outer progress ring",
      "方糖磁贴": "Squircle Tile",
      "圆角方形玻璃磁贴 + 底部进度条": "Rounded square tile with bottom bar",
      "胶囊状态条": "Capsule Bar",
      "横向胶囊直接显示状态文字": "Wide capsule showing live status text",
      "琉璃气泡": "Glass Bubble",
      "半透明毛玻璃高光球体": "Translucent frosted highlight bubble",
      "小机器人": "Mini Robot",
      "会眨眼的天线机器人表情": "Blinking antenna robot face",
      "极简单环": "Minimal Ring",
      "镂空发光圆环 + 中心状态符号": "Hollow glowing ring with center symbol",
      "毛玻璃悬浮窗": "Frosted Glass",
      "半透明背景模糊，轻盈悬浮质感": "Blurred translucent floating surface",
      "纯净实色卡": "Clean Solid",
      "不透明实色面板，清晰耐看": "Opaque clean solid panel",
      "暗夜霓虹窗": "Neon Glow",
      "发光描边与状态光晕，科技感": "Glowing border and accent halo",
      "紧凑列表窗": "Compact List",
      "更窄更紧凑，一屏看更多会话": "Narrower rows to fit more sessions",
      "极光蓝紫": "Aurora",
      "薄荷青绿": "Mint",
      "落日橘粉": "Sunset",
      "深海蔚蓝": "Ocean Blue",
      "樱花粉紫": "Sakura",
      "琥珀流金": "Amber",
      "曜石银灰": "Obsidian",
      "霓虹赛博": "Cyber Neon",
      "午夜蓝黑": "Midnight",
      "纯净雪白": "Snow Light",
      "深海藏青": "Deep Navy",
      "墨绿青松": "Pine Forest",
      "暮光薰衣草": "Lavender",
      "樱粉奶白": "Blush Cream",
      "保存后立即生效": "Saved and applied immediately",
      "请先开启「启用悬浮球」后再在桌面预览。": "Enable the orb toggle above to preview on the desktop.",
      "会话进度": "Session progress",
      "发送测试提醒失败": "Failed to send test notification",
    }

    const WHALE_PATH = "M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398ZM26.3433 24.6001C26.3433 24.248 26.6191 23.9678 26.9658 23.9678C27.0444 23.9678 27.1152 23.9839 27.1782 24.0078C27.2651 24.04 27.3438 24.0879 27.4067 24.1602C27.5171 24.272 27.5801 24.4321 27.5801 24.6001C27.5801 24.9521 27.3042 25.2319 26.9575 25.2319C26.6108 25.2319 26.3433 24.9521 26.3433 24.6001ZM32.6064 27.8799C32.2046 28.0479 31.8027 28.1919 31.4165 28.208C30.8179 28.2397 30.1641 27.9922 29.8096 27.688C29.2583 27.2158 28.8643 26.9521 28.6987 26.1279C28.6279 25.7759 28.6675 25.2319 28.7305 24.9199C28.8721 24.248 28.7144 23.8159 28.2495 23.4238C27.8716 23.104 27.3911 23.0161 26.8633 23.0161C26.666 23.0161 26.4849 22.9277 26.3511 22.856C26.1304 22.7441 25.9492 22.4639 26.1226 22.1201C26.1777 22.0078 26.4458 21.7358 26.5088 21.688C27.2256 21.272 28.0527 21.4077 28.8169 21.7197C29.5259 22.0161 30.0615 22.5601 30.834 23.3281C31.6216 24.2559 31.7632 24.5117 32.2124 25.208C32.5669 25.752 32.8901 26.312 33.1104 26.9521C33.2446 27.3521 33.0713 27.6802 32.6064 27.8799Z"

    Object.assign(UI_EN, {
      "DeepSeek 鲸鱼": "DeepSeek Whale",
      "鲸鱼四色状态：蓝=正常 · 黄=待审批 · 红=异常中断 · 绿=已完成": "Whale states: Blue = normal · Yellow = approval · Red = interrupted · Green = completed",
      "DeepSeek 蓝": "DeepSeek Blue",
      "大肥鱼·圆框萌脸": "Fat Fish Round",
      "圆形裁切 + 四色光环与进度弧，大肥鱼表情随四色切换（蓝正常·黄审批·红异常·绿完成）": "Round crop with 4-color ring; fat-fish expression changes by state (blue normal, yellow approval, red interrupted, green done)",
      "大肥鱼·方糖徽章": "Fat Fish Badge",
      "圆角方瓷徽章 + 右上角四色状态灯，四色边框与大肥鱼表情联动": "Squircle porcelain badge with 4-color corner light and matching expression",
      "大肥鱼·潜艇舷窗": "Fat Fish Porthole",
      "深海金属铆钉舷窗 + 四色窗环与大肥鱼表情": "Deep-sea metal porthole rim with 4-color glow and fat-fish expression",
      "大肥鱼·拍立得": "Fat Fish Polaroid",
      "白色拍立得相框 + 底部四色状态点，相框描边与大肥鱼表情同步四色": "White polaroid frame with 4-color bottom indicator and matching expression",
      "大肥鱼·暗夜霓虹": "Fat Fish Neon",
      "暗夜发光霓虹环 + 双层四色光晕，大肥鱼表情随四色切换": "Dark neon ring with 4-color glow and matching fat-fish expression",
    })

    const FALLBACK_CATALOG = {
      orbStyles: [
        { key: "mascot", label: "大肥鱼干饭娘（四色图）", desc: "正常=眯眼笑端饭（蓝）· 待审批=生气握拳（黄）· 异常中断=含泪委屈（红）· 已完成=开心张嘴（绿）" },
      ],
      orbColors: {
        deepseek: { label: "DeepSeek 蓝", c1: "#4d6bfe", c2: "#2b4cdb", ring: "#6c88ff", glow: "rgba(77,107,254,0.45)" },
        aurora: { label: "极光蓝紫", c1: "#4f7cff", c2: "#8b5cf6", ring: "#7aa5ff", glow: "rgba(99,102,241,0.45)" },
        mint: { label: "薄荷青绿", c1: "#10b981", c2: "#0d9488", ring: "#34d399", glow: "rgba(16,185,129,0.42)" },
        sunset: { label: "落日橘粉", c1: "#fb923c", c2: "#e11d48", ring: "#fb923c", glow: "rgba(244,63,94,0.40)" },
        ocean: { label: "深海蔚蓝", c1: "#0ea5e9", c2: "#1d4ed8", ring: "#38bdf8", glow: "rgba(14,165,233,0.42)" },
        sakura: { label: "樱花粉紫", c1: "#ec4899", c2: "#a855f7", ring: "#f472b6", glow: "rgba(236,72,153,0.40)" },
        amber: { label: "琥珀流金", c1: "#f59e0b", c2: "#b45309", ring: "#fbbf24", glow: "rgba(245,158,11,0.42)" },
        mono: { label: "曜石银灰", c1: "#475569", c2: "#0f172a", ring: "#94a3b8", glow: "rgba(148,163,184,0.35)" },
        cyber: { label: "霓虹赛博", c1: "#06b6d4", c2: "#d946ef", ring: "#22d3ee", glow: "rgba(6,182,212,0.45)" },
      },
      cardStyles: [
        { key: "glass", label: "毛玻璃悬浮窗", desc: "半透明背景模糊，轻盈悬浮质感" },
        { key: "solid", label: "纯净实色卡", desc: "不透明实色面板，清晰耐看" },
        { key: "neon", label: "暗夜霓虹窗", desc: "发光描边与状态光晕，科技感" },
        { key: "compact", label: "紧凑列表窗", desc: "更窄更紧凑，一屏看更多会话" },
      ],
      cardColors: {
        midnight: { label: "午夜蓝黑", isLight: false, bg: "rgba(22,29,48,0.88)", solidBg: "#161d30", surface: "rgba(255,255,255,0.06)", text: "#f0f4ff", sub: "#bcc8e4", border: "rgba(130,160,230,0.28)", accent: "#6ea8ff", accentSoft: "rgba(110,168,255,0.18)" },
        snow: { label: "纯净雪白", isLight: true, bg: "rgba(246,249,253,0.92)", solidBg: "#f6f9fd", surface: "#ffffff", text: "#162033", sub: "#3d4c68", border: "rgba(15,23,42,0.10)", accent: "#2563eb", accentSoft: "rgba(37,99,235,0.12)" },
        ocean: { label: "深海藏青", isLight: false, bg: "rgba(11,31,58,0.90)", solidBg: "#0b1f3a", surface: "rgba(56,189,248,0.08)", text: "#e8f6ff", sub: "#b3d8f5", border: "rgba(56,189,248,0.28)", accent: "#38bdf8", accentSoft: "rgba(56,189,248,0.18)" },
        forest: { label: "墨绿青松", isLight: false, bg: "rgba(14,37,31,0.90)", solidBg: "#0e251f", surface: "rgba(52,211,153,0.08)", text: "#e8fff5", sub: "#b3e6d0", border: "rgba(52,211,153,0.26)", accent: "#34d399", accentSoft: "rgba(52,211,153,0.18)" },
        lavender: { label: "暮光薰衣草", isLight: false, bg: "rgba(32,23,58,0.90)", solidBg: "#20173a", surface: "rgba(192,132,252,0.08)", text: "#f5efff", sub: "#d8c8f5", border: "rgba(192,132,252,0.28)", accent: "#c084fc", accentSoft: "rgba(192,132,252,0.20)" },
        blush: { label: "樱粉奶白", isLight: true, bg: "rgba(255,247,243,0.93)", solidBg: "#fff7f3", surface: "#ffffff", text: "#3b1f1a", sub: "#6b3a32", border: "rgba(225,29,72,0.13)", accent: "#e11d48", accentSoft: "rgba(225,29,72,0.12)" },
      },
    }

    function themeToken(name, fallback) {
      return `var(${name}, ${fallback})`
    }

    const C = {
      text: themeToken("--dsw-alias-label-primary", "#1f2328"),
      textSecondary: themeToken("--dsw-alias-label-secondary", "#6e7781"),
      bgBase: themeToken("--dsw-alias-bg-base", "#ffffff"),
      bgLayer1: themeToken("--dsw-alias-bg-layer-1", "#f6f8fa"),
      bgLayer2: themeToken("--dsw-alias-bg-layer-2", "#eef2f6"),
      bgOverlay: themeToken("--dsw-alias-bg-overlay", "#ffffff"),
      border1: themeToken("--dsw-alias-border-l1", "#d8dee4"),
      border2: themeToken("--dsw-alias-border-l2", "#c5ccd4"),
      brand: themeToken("--dsw-alias-brand-primary", "#2f6bff"),
      brandFill: "#2f6bff",
      brandText: "#2f6bff",
      onBrand: "#ffffff",
      success: themeToken("--dsw-alias-state-success-primary", "#1a7f37"),
      warn: themeToken("--dsw-alias-state-warn-primary", "#b58105"),
      error: themeToken("--dsw-alias-state-error-primary", "#cf222e"),
      idle: themeToken("--dsw-alias-state-idle-primary", "#8c959f"),
    }

    async function readJson(resp) {
      try { return await resp.json() } catch { return { ok: false, error: "响应解析失败 (HTTP " + resp.status + ")" } }
    }

    function ensureSoundScript(token) {
      if (typeof window.OrbSound !== "undefined") return Promise.resolve(window.OrbSound)
      if (window.__dshOrbSoundPromise) return window.__dshOrbSoundPromise
      window.__dshOrbSoundPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script")
        script.src = API + "/sound.js?token=" + encodeURIComponent(token || "")
        script.onload = () => {
          if (window.OrbSound) resolve(window.OrbSound)
          else { window.__dshOrbSoundPromise = null; reject(new Error("音频脚本加载失败")) }
        }
        script.onerror = () => { window.__dshOrbSoundPromise = null; reject(new Error("无法加载提示音模块")) }
        document.head.appendChild(script)
      })
      return window.__dshOrbSoundPromise
    }

    function styles() {
      const css = `
.dsh-orb-panel { max-width: 780px; padding: 20px 24px 32px; color: ${C.text}; font-size: 13px; line-height: 1.55; }
.dsh-orb-card { background: ${C.bgLayer1}; border: 1px solid ${C.border1}; border-radius: 10px; padding: 16px 18px; margin-bottom: 14px; }
.dsh-orb-card-title { font-size: 14px; font-weight: 600; margin-bottom: 10px; color: ${C.text}; display: flex; align-items: center; justify-content: space-between; }
.dsh-orb-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid ${C.border1}; }
.dsh-orb-row:last-child { border-bottom: none; padding-bottom: 2px; }
.dsh-orb-row:first-of-type { padding-top: 4px; }
.dsh-orb-label { font-weight: 500; color: ${C.text}; }
.dsh-orb-desc { font-size: 12px; color: ${C.textSecondary}; margin-top: 2px; }
.dsh-orb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 12px; border-radius: 6px; border: 1px solid ${C.border2}; background: ${C.bgLayer2}; color: ${C.text}; font-size: 12px; cursor: pointer; transition: filter .15s; }
.dsh-orb-btn:hover:not(:disabled) { filter: brightness(1.05); }
.dsh-orb-btn:disabled { opacity: .5; cursor: default; }
.dsh-orb-btn-primary, .dsh-orb-btn.dsh-orb-btn-primary { background: #2f6bff; color: #ffffff; border-color: #2f6bff; }
.dsh-orb-btn-primary:hover:not(:disabled), .dsh-orb-btn.dsh-orb-btn-primary:hover:not(:disabled) { background: #1f5aef; filter: none; }
.dsh-orb-preview-btns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.dsh-orb-preview-btns .dsh-orb-btn { width: 100%; white-space: normal; line-height: 1.4; min-height: 34px; }
.dsh-orb-preview-btns .dsh-orb-btn:focus, .dsh-orb-preview-btns .dsh-orb-btn:active { background: ${C.bgLayer2}; color: ${C.text}; box-shadow: none; outline: none; }
.dsh-orb-preview-btns .dsh-orb-btn:hover:not(:disabled) { background: ${C.bgOverlay}; }
.dsh-orb-seg { display: inline-flex; background: ${C.bgLayer2}; border: 1px solid ${C.border1}; border-radius: 8px; padding: 3px; gap: 3px; }
.dsh-orb-seg button { border: none; background: transparent; color: ${C.textSecondary}; padding: 5px 12px; border-radius: 6px; font-size: 12px; cursor: pointer; }
.dsh-orb-seg button.active { background: ${C.bgOverlay}; color: ${C.brandText}; font-weight: 600; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
.dsh-orb-style-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.dsh-orb-style-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dsh-orb-style-card { border: 1px solid ${C.border1}; border-radius: 12px; background: ${C.bgBase}; padding: 10px; cursor: pointer; text-align: left; color: ${C.text}; transition: border-color .15s ease, box-shadow .15s ease; }
.dsh-orb-style-card:hover { border-color: ${C.brand}; }
.dsh-orb-style-card.active { border-color: ${C.brand}; box-shadow: 0 0 0 2px color-mix(in srgb, ${C.brand} 24%, transparent); background: ${C.bgLayer1}; }
.dsh-orb-style-stage { height: 74px; border-radius: 9px; display: flex; align-items: center; justify-content: center; margin-bottom: 9px; position: relative; overflow: hidden; background-color: #344055; background-image: linear-gradient(45deg, rgba(255,255,255,.05) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,.05) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,.05) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,.05) 75%); background-size: 14px 14px; background-position: 0 0, 0 7px, 7px -7px, -7px 0; }
.dsh-orb-style-name { font-size: 13px; font-weight: 600; color: ${C.text}; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.dsh-orb-style-desc { font-size: 11.5px; color: ${C.textSecondary}; margin-top: 3px; line-height: 1.4; }
.dsh-orb-swatch-wrap { display: flex; flex-wrap: wrap; gap: 8px; }
.dsh-orb-swatch { display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px 5px 8px; border-radius: 999px; border: 1px solid ${C.border1}; background: ${C.bgBase}; color: ${C.text}; font-size: 12px; cursor: pointer; }
.dsh-orb-swatch:hover { border-color: ${C.brand}; }
.dsh-orb-swatch.active { border-color: ${C.brand}; box-shadow: 0 0 0 2px color-mix(in srgb, ${C.brand} 22%, transparent); font-weight: 600; }
.dsh-orb-swatch-dot { width: 18px; height: 18px; border-radius: 50%; flex: none; border: 1px solid rgba(0,0,0,.12); }
@media (max-width: 860px) { .dsh-orb-style-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.dsh-orb-switch { position: relative; width: 38px; height: 22px; border-radius: 999px; background: ${C.idle}; border: none; cursor: pointer; flex-shrink: 0; transition: background .15s; padding: 0; }
.dsh-orb-switch.on { background: ${C.brandFill}; }
.dsh-orb-switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .15s; }
.dsh-orb-switch.on::after { transform: translateX(16px); }
.dsh-orb-input { background: ${C.bgBase}; color: ${C.text}; border: 1px solid ${C.border2}; border-radius: 6px; padding: 7px 10px; font-size: 12px; width: 100%; box-sizing: border-box; }
.dsh-orb-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 500; background: ${C.bgLayer2}; color: ${C.textSecondary}; margin-right: 6px; margin-bottom: 4px; }
.dsh-orb-badge.ok { color: ${C.text}; background: color-mix(in srgb, ${C.success} 16%, ${C.bgBase}); border: 1px solid color-mix(in srgb, ${C.success} 42%, transparent); }
.dsh-orb-badge.warn { color: ${C.text}; background: color-mix(in srgb, ${C.warn} 20%, ${C.bgBase}); border: 1px solid color-mix(in srgb, ${C.warn} 45%, transparent); }
.dsh-orb-input-range { accent-color: ${C.brand}; width: 190px; cursor: pointer; }
@media (max-width: 640px) { .dsh-orb-preview-btns { grid-template-columns: 1fr; } }
`
      const el = document.getElementById("dsh-progress-orb-styles") || document.createElement("style")
      el.id = "dsh-progress-orb-styles"
      el.textContent = css
      if (!el.parentNode) document.head.appendChild(el)
    }

    function Switch({ checked, onChange, label, disabled }) {
      return h("button", {
        type: "button",
        role: "switch",
        "aria-checked": Boolean(checked),
        "aria-label": label || "",
        disabled: Boolean(disabled),
        className: "dsh-orb-switch" + (checked ? " on" : ""),
        onClick: () => onChange(!checked),
      })
    }

    function Row({ title, desc, children }) {
      return h("div", { className: "dsh-orb-row" },
        h("div", { style: { flex: 1, minWidth: 0 } },
          h("div", { className: "dsh-orb-label" }, title),
          desc ? h("div", { className: "dsh-orb-desc" }, desc) : null,
        ),
        h("div", { style: { flexShrink: 0, display: "flex", alignItems: "center", gap: 8 } }, children),
      )
    }

    function phaseLabel(phase) {
      return t({ running: "运行中", approval: "待审批", question: "待你确认", completed: "已完成", warn: "需注意", idle: "空闲" }[phase] || phase)
    }

    const MASCOT_STATES = [
      { tone: "normal", label: "正常", color: "#4d6bfe", tint: "rgba(77, 107, 254, 0.18)", desc: "蓝 · 运行/空闲" },
      { tone: "approval", label: "待审批", color: "#f5b400", tint: "rgba(245, 180, 0, 0.20)", desc: "黄 · 待审批" },
      { tone: "error", label: "异常中断", color: "#ef4444", tint: "rgba(239, 68, 68, 0.18)", desc: "红 · 异常中断" },
      { tone: "completed", label: "已完成", color: "#22c55e", tint: "rgba(34, 197, 94, 0.18)", desc: "绿 · 已完成" },
    ]

    function MascotFourStatePreview({ sizePx }) {
      const sz = sizePx || 66
      return h("div", { style: { display: "flex", justifyContent: "space-around", alignItems: "flex-start", width: "100%", gap: 8, padding: "4px 2px" } },
        MASCOT_STATES.map((st) =>
          h("div", { key: st.tone, style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4, flex: "1 1 0", minWidth: 0 } },
            h("div", {
              style: {
                width: sz, height: sz, borderRadius: "50%", position: "relative", flex: "none",
                background: `radial-gradient(circle at 50% 35%, rgba(255,255,255,0.98), ${st.tint})`,
                border: `2.5px solid ${st.color}`, boxShadow: `0 0 14px ${st.tint}`,
                display: "flex", alignItems: "center", justifyContent: "center",
              },
            },
              h("img", {
                src: window.location.origin + `/dsh-progress-orb/orb/assets/pet/${st.tone}.png`,
                alt: st.label,
                style: { width: "92%", height: "92%", objectFit: "contain", display: "block" },
              }),
              h("span", { style: { position: "absolute", top: -2, right: -2, width: 11, height: 11, borderRadius: "50%", background: st.color, border: "2px solid #fff", boxSizing: "content-box" } }),
            ),
            h("div", { style: { fontSize: 12, fontWeight: 600, color: C.textPrimary || C.text, whiteSpace: "nowrap" } }, st.label),
            h("div", { style: { fontSize: 10, color: C.textSecondary, whiteSpace: "nowrap", transform: "scale(0.92)" } }, st.desc),
          ),
        ),
      )
    }

    function OrbPreviewShape({ orbStyle, pal, label }) {
      if (orbStyle === "mascot") {
        return h("img", { src: window.location.origin + "/dsh-progress-orb/orb/assets/pet/normal.png", alt: "", style: { width: 52, height: 52, objectFit: "contain", display: "block" } })
      }
      const grad = `radial-gradient(circle at 32% 26%, ${pal.c1} 0%, ${pal.c1} 34%, ${pal.c2} 100%)`
      const glowShadow = `0 5px 14px ${pal.glow || "rgba(0,0,0,.3)"}`
      const ringCol = pal.ring || "#8fb3ff"
      const gid = "opg-" + orbStyle + "-" + String(pal.c1).replace("#", "") + "-" + String(pal.c2).replace("#", "")

      if (orbStyle === "whale") {
        return h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4 } },
          h("div", { style: { width: 40, height: 40, borderRadius: "50%", padding: 2, border: "2.5px solid #4d6bfe", background: "#ffffff", boxShadow: "0 4px 12px rgba(77,107,254,.35)", boxSizing: "border-box" } },
            h("svg", { viewBox: "0 0 50 50", width: "100%", height: "100%", style: { color: "#4d6bfe", display: "block" } },
              h("path", { d: WHALE_PATH, fill: "currentColor", fillRule: "nonzero" }),
            ),
          ),
          h("div", { style: { display: "flex", gap: 4 } },
            ["#4d6bfe", "#f5b400", "#ef4444", "#22c55e"].map((c) => h("span", { key: c, style: { width: 6, height: 6, borderRadius: "50%", background: c, boxShadow: "0 0 4px rgba(0,0,0,.25)" } })),
          ),
        )
      }

      if (typeof orbStyle === "string" && orbStyle.indexOf("fatfish") === 0) {
        // 大肥鱼系列缩略图：真实大肥鱼照片 + 各款专属外框 + 四色状态点示意
        const imgUrl = window.location.origin + "/dsh-progress-orb/orb/assets/fatfish/" + (orbStyle === "fatfish-frame" ? "completed.png" : orbStyle === "fatfish-neon" ? "normal.png" : "idle.png")
        const dots = h("div", { style: { display: "flex", gap: 4, marginTop: 2 } },
          ["#4d6bfe", "#f5b400", "#ef4444", "#22c55e"].map((c) => h("span", { key: c, style: { width: 5.5, height: 5.5, borderRadius: "50%", background: c, boxShadow: "0 0 4px rgba(0,0,0,.25)" } })),
        )
        const imgEl = (radius) => h("img", { src: imgUrl, style: { width: "100%", height: "100%", objectFit: "cover", borderRadius: radius, display: "block" } })

        if (orbStyle === "fatfish") {
          return h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4 } },
            h("div", { style: { width: 46, height: 46, borderRadius: "50%", border: "3px solid #4d6bfe", padding: 2, background: "#fff", boxSizing: "border-box", boxShadow: "0 0 12px rgba(77,107,254,.45)" } }, imgEl("50%")),
            dots,
          )
        }
        if (orbStyle === "fatfish-squircle") {
          return h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4 } },
            h("div", { style: { width: 44, height: 44, borderRadius: 12, border: "2.5px solid #4d6bfe", padding: 3, background: "#fff", boxSizing: "border-box", position: "relative", boxShadow: "0 4px 12px rgba(77,107,254,.3)" } },
              imgEl(7),
              h("span", { style: { position: "absolute", top: -6, right: -6, width: 11, height: 11, borderRadius: "50%", background: "#4d6bfe", boxShadow: "0 0 0 2px #fff" } }),
            ),
            dots,
          )
        }
        if (orbStyle === "fatfish-window") {
          return h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4 } },
            h("div", { style: { width: 48, height: 48, borderRadius: "50%", padding: 7, boxSizing: "border-box", background: "conic-gradient(from 35deg, #8b9bb4 0deg, #e2e8f0 55deg, #64748b 120deg, #dbe4f0 190deg, #7b8ba3 250deg, #cbd5e1 315deg, #8b9bb4 360deg)", boxShadow: "0 0 0 2.5px #4d6bfe, 0 0 12px rgba(77,107,254,.4)" } },
              h("div", { style: { width: "100%", height: "100%", borderRadius: "50%", border: "2px solid #334155", boxSizing: "border-box", overflow: "hidden" } }, imgEl("50%")),
            ),
            dots,
          )
        }
        if (orbStyle === "fatfish-frame") {
          return h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4 } },
            h("div", { style: { width: 40, height: 48, borderRadius: 5, background: "#fff", border: "2px solid #4d6bfe", boxSizing: "border-box", padding: 3, position: "relative", boxShadow: "0 4px 12px rgba(15,23,42,.2)" } },
              imgEl(2),
              h("span", { style: { position: "absolute", bottom: 2, left: "50%", marginLeft: -3.5, width: 7, height: 7, borderRadius: "50%", background: "#4d6bfe" } }),
            ),
            dots,
          )
        }
        // fatfish-neon
        return h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4 } },
          h("div", { style: { width: 44, height: 44, borderRadius: "50%", border: "2.5px solid #4d6bfe", padding: 3, boxSizing: "border-box", background: "radial-gradient(circle at 50% 30%, #1e293b, #090d1a)", boxShadow: "0 0 10px #4d6bfe, 0 0 20px rgba(77,107,254,.55)" } }, imgEl("50%")),
          dots,
        )
      }

      if (orbStyle === "circle") {
        // 经典圆球：外圈进度光环 + 圆润球心
        const R = 22.5, C = 2 * Math.PI * R
        return h("svg", { width: 54, height: 54, viewBox: "0 0 54 54", style: { filter: `drop-shadow(0 4px 10px ${pal.glow || "rgba(0,0,0,.3)"})` } },
          h("defs", null, h("radialGradient", { id: gid, cx: "32%", cy: "26%", r: "75%" },
            h("stop", { offset: "0%", stopColor: pal.c1 }), h("stop", { offset: "100%", stopColor: pal.c2 }))),
          h("circle", { cx: 27, cy: 27, r: R, fill: "none", stroke: "rgba(255,255,255,0.28)", strokeWidth: 3.5 }),
          h("circle", { cx: 27, cy: 27, r: R, fill: "none", stroke: ringCol, strokeWidth: 3.8, strokeLinecap: "round", strokeDasharray: `${(C * 0.66).toFixed(1)} ${C.toFixed(1)}`, transform: "rotate(-90 27 27)" }),
          h("circle", { cx: 27, cy: 27, r: 17.5, fill: `url(#${gid})` }),
          h("text", { x: 27, y: 32, textAnchor: "middle", fill: "#ffffff", fontSize: 15, fontWeight: 700 }, "▶"),
        )
      }

      if (orbStyle === "squircle") {
        // 方糖磁贴：圆角方块 + 底部进度条，无圆环
        return h("div", { style: { width: 42, height: 42, borderRadius: 10, background: `linear-gradient(135deg, ${pal.c1}, ${pal.c2})`, boxShadow: glowShadow, position: "relative", border: "1px solid rgba(255,255,255,0.28)" } },
          h("div", { style: { textAlign: "center", color: "rgba(255,255,255,0.92)", fontSize: 13, fontWeight: 700, marginTop: 8 } }, "▶"),
          h("div", { style: { position: "absolute", left: 7, right: 7, bottom: 5, height: 4, borderRadius: 3, background: "rgba(0,0,0,.32)" } },
            h("div", { style: { width: "58%", height: "100%", background: "#ffffff", borderRadius: 3 } })),
        )
      }

      if (orbStyle === "capsule") {
        return h("div", { style: { width: 126, height: 31, borderRadius: 999, background: `linear-gradient(135deg, ${pal.c1}, ${pal.c2})`, boxShadow: glowShadow, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, color: "#fff", fontSize: 12, fontWeight: 700, position: "relative", paddingBottom: 4, border: "1px solid rgba(255,255,255,0.3)" } },
          h("span", { style: { fontSize: 10, color: "#e5efff" } }, "●"),
          h("span", null, label),
          h("div", { style: { position: "absolute", left: 14, right: 14, bottom: 5, height: 3, borderRadius: 2, background: "rgba(0,0,0,.28)" } },
            h("div", { style: { width: "62%", height: "100%", background: "#fff", borderRadius: 2 } })),
        )
      }

      if (orbStyle === "glass") {
        // 琉璃气泡：透明高光泡、明亮玻璃描边，不含文字图标
        return h("div", { style: { width: 44, height: 44, borderRadius: "50%", background: `radial-gradient(circle at 70% 82%, ${pal.glow || pal.c2} 0%, rgba(255,255,255,0.08) 58%, rgba(255,255,255,0.24) 100%)`, border: "1.5px solid rgba(255,255,255,0.85)", boxShadow: `0 0 0 3px rgba(255,255,255,0.10), 0 6px 18px ${pal.glow || "rgba(77,107,254,0.45)"}, inset 0 -6px 12px rgba(255,255,255,0.35)`, position: "relative" } },
          h("div", { style: { position: "absolute", top: 5, left: 8, width: 18, height: 10, borderRadius: "50%", background: "rgba(255,255,255,0.88)", transform: "rotate(-28deg)" } }),
          h("div", { style: { position: "absolute", bottom: 6, right: 8, width: 7, height: 4, borderRadius: "50%", background: "rgba(255,255,255,0.65)" } }),
        )
      }

      if (orbStyle === "robot") {
        return h("div", { style: { position: "relative", marginTop: 8, display: "flex", alignItems: "center", justifyContent: "center" } },
          // 天线
          h("div", { style: { position: "absolute", top: -10, left: "50%", width: 2.5, height: 9, marginLeft: -1.25, background: "#cbd5e1" } }),
          h("div", { style: { position: "absolute", top: -15, left: "50%", width: 7, height: 7, marginLeft: -3.5, borderRadius: "50%", background: ringCol, boxShadow: `0 0 8px ${ringCol}` } }),
          // 耳朵
          h("div", { style: { width: 5, height: 16, borderRadius: 3, background: pal.c2, marginRight: 2, border: "1px solid rgba(255,255,255,.4)" } }),
          h("div", { style: { width: 40, height: 34, borderRadius: 11, background: `linear-gradient(135deg, ${pal.c1}, ${pal.c2})`, boxShadow: glowShadow, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid rgba(255,255,255,.4)" } },
            h("div", { style: { width: 30, height: 23, borderRadius: 7, background: "rgba(9,15,32,0.88)", position: "relative", display: "flex", justifyContent: "center", gap: 7, paddingTop: 5, boxSizing: "border-box" } },
              h("span", { style: { width: 5, height: 7, borderRadius: 3, background: "#67e8f9", display: "block", boxShadow: "0 0 5px #67e8f9" } }),
              h("span", { style: { width: 5, height: 7, borderRadius: 3, background: "#67e8f9", display: "block", boxShadow: "0 0 5px #67e8f9" } }),
              h("span", { style: { position: "absolute", bottom: 3.5, width: 12, height: 2, borderRadius: 2, background: "#67e8f9", display: "block" } }),
            ),
          ),
          h("div", { style: { width: 5, height: 16, borderRadius: 3, background: pal.c2, marginLeft: 2, border: "1px solid rgba(255,255,255,.4)" } }),
        )
      }

      if (orbStyle === "ring") {
        // 极简圆环：镂空发光圆环 + 百分比
        const R = 19, C = 2 * Math.PI * R
        return h("svg", { width: 52, height: 52, viewBox: "0 0 52 52", style: { filter: `drop-shadow(0 0 6px ${ringCol})` } },
          h("circle", { cx: 26, cy: 26, r: R, fill: "rgba(10,15,28,0.55)", stroke: "rgba(255,255,255,0.14)", strokeWidth: 5 }),
          h("circle", { cx: 26, cy: 26, r: R, fill: "none", stroke: ringCol, strokeWidth: 5, strokeLinecap: "round", strokeDasharray: `${(C * 0.62).toFixed(1)} ${C.toFixed(1)}`, transform: "rotate(-90 26 26)" }),
          h("text", { x: 26, y: 30, textAnchor: "middle", fill: "#ffffff", fontSize: 12, fontWeight: 800 }, "62%"),
        )
      }
      return null
    }

    function CardPreviewShape({ cardStyle, pal, tFn }) {
      // 用彩色模拟壁纸垫底，让毛玻璃的半透明与纯净实色的不透明对比一眼可见
      const wallpaper = {
        position: "relative", width: "100%", height: "74px", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
        background: "radial-gradient(circle at 16% 22%, #60a5fa 0%, transparent 48%), radial-gradient(circle at 86% 80%, #c084fc 0%, transparent 52%), radial-gradient(circle at 70% 15%, #34d399 0%, transparent 42%), linear-gradient(135deg, #1e3a8a, #4c1d95)",
      }

      if (cardStyle === "compact") {
        const rows = [
          { name: "会话 A", tag: "运行中", color: pal.accent },
          { name: "会话 B", tag: "待审批", color: "#eab308" },
          { name: "会话 C", tag: "已完成", color: "#22c55e" },
        ]
        return h("div", { style: wallpaper },
          h("div", { style: { width: 168, borderRadius: 8, background: pal.solidBg, border: `1px solid ${pal.border}`, boxShadow: "0 6px 16px rgba(0,0,0,.32)", padding: "5px 6px", textAlign: "left" } },
            h("div", { style: { display: "flex", alignItems: "center", gap: 4, marginBottom: 4, paddingBottom: 3, borderBottom: `1px solid ${pal.border}` } },
              h("span", { style: { width: 5, height: 5, borderRadius: "50%", background: pal.accent, display: "inline-block" } }),
              h("span", { style: { fontSize: 9, fontWeight: 700, color: pal.text } }, tFn("会话进度")),
            ),
            rows.map((r, idx) => h("div", { key: r.name, style: { display: "flex", alignItems: "center", justifyContent: "space-between", background: pal.surface, borderLeft: `2px solid ${r.color}`, borderRadius: 3, padding: "2px 5px", marginBottom: idx < 2 ? 2.5 : 0 } },
              h("span", { style: { fontSize: 8.5, fontWeight: 600, color: pal.text } }, r.name),
              h("span", { style: { fontSize: 7.5, color: r.color, fontWeight: 700 } }, r.tag),
            )),
          ),
        )
      }

      const isNeon = cardStyle === "neon"
      const isGlass = cardStyle === "glass"
      const cardBg = isNeon ? "rgba(13, 19, 36, 0.94)" : isGlass ? "rgba(255, 255, 255, 0.38)" : pal.solidBg
      const textCol = isNeon ? "#e8f0ff" : pal.text
      const subCol = isNeon ? "#a8b8d8" : pal.sub
      const surfBg = isNeon ? "rgba(30, 41, 69, 0.85)" : isGlass ? "rgba(255, 255, 255, 0.42)" : pal.surface
      const rowBorder = isNeon ? "rgba(96, 165, 250, 0.45)" : isGlass ? "rgba(255,255,255,0.42)" : pal.border
      const borderCss = isNeon ? `1.5px solid ${pal.accent}` : isGlass ? "1px solid rgba(255,255,255,0.62)" : `1px solid ${pal.border}`
      const shadow = isNeon
        ? `0 0 18px ${pal.accent}, 0 0 4px ${pal.accentSoft}`
        : isGlass
          ? "0 8px 20px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.65)"
          : "0 6px 16px rgba(0,0,0,0.28)"

      return h("div", { style: wallpaper },
        h("div", {
          style: {
            width: 158, borderRadius: isGlass ? 12 : 10, background: cardBg,
            backdropFilter: isGlass ? "blur(8px)" : "none", WebkitBackdropFilter: isGlass ? "blur(8px)" : "none",
            border: borderCss, boxShadow: shadow, padding: "6px 7px", textAlign: "left",
          },
        },
          h("div", { style: { display: "flex", alignItems: "center", gap: 5, marginBottom: 5 } },
            h("span", { style: { width: 5, height: 5, borderRadius: "50%", background: isNeon ? "#60a5fa" : pal.accent, display: "inline-block", boxShadow: isNeon ? "0 0 7px #60a5fa" : "none" } }),
            h("span", { style: { fontSize: 9.5, fontWeight: 700, color: textCol } }, tFn("会话进度")),
          ),
          h("div", { style: { background: surfBg, border: `1px solid ${rowBorder}`, borderLeft: `2.5px solid ${isNeon ? "#60a5fa" : pal.accent}`, borderRadius: 6, padding: "3px 5px", marginBottom: 3.5 } },
            h("div", { style: { display: "flex", justifyContent: "space-between", fontSize: 8.5, fontWeight: 600, color: textCol } },
              h("span", null, "会话 A"),
              h("span", { style: { fontSize: 7.5, color: isNeon ? "#7dd3fc" : pal.accent, fontWeight: 700 } }, tFn("运行中")),
            ),
            h("div", { style: { marginTop: 3, height: 2.5, borderRadius: 2, background: isNeon ? "rgba(96,165,250,0.2)" : pal.border } },
              h("div", { style: { width: "60%", height: "100%", background: isNeon ? "#38bdf8" : pal.accent, borderRadius: 2, boxShadow: isNeon ? "0 0 8px #38bdf8" : "none" } }),
            ),
          ),
          h("div", { style: { background: surfBg, border: `1px solid ${rowBorder}`, borderLeft: "2.5px solid #eab308", borderRadius: 6, padding: "2.5px 5px" } },
            h("div", { style: { fontSize: 8, color: subCol, overflow: "hidden", whiteSpace: "nowrap" } }, "pwsh · npm run build"),
          ),
        ),
      )
    }

    function createSettingsPanel(ctx) {
      return function SettingsPanel(props) {
        const [settings, setSettings] = React.useState(null)
        const [runtime, setRuntime] = React.useState(null)
        const [loadError, setLoadError] = React.useState("")
        const [notice, setNotice] = React.useState(null)
        const [customDraft, setCustomDraft] = React.useState("")
        const [testing, setTesting] = React.useState(false)
        const tokenRef = React.useRef("")
        const noticeTimer = React.useRef(null)

        const showNotice = React.useCallback((kind, text, ms) => {
          setNotice({ kind, text })
          if (noticeTimer.current) clearTimeout(noticeTimer.current)
          noticeTimer.current = setTimeout(() => setNotice(null), ms || 3200)
        }, [])

        const apiFetch = React.useCallback(async (path, options) => {
          const sep = path.includes("?") ? "&" : "?"
          const url = API + path + sep + "token=" + encodeURIComponent(tokenRef.current)
          const resp = await fetch(url, options)
          return readJson(resp)
        }, [])

        const saveSettings = React.useCallback(async (patch, quiet) => {
          let res
          try {
            res = await apiFetch("/settings", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ patch }),
            })
          } catch (err) {
            showNotice("err", "网络异常，设置未保存：" + String(err && err.message ? err.message : err), 6000)
            return
          }
          if (res.ok && res.settings) {
            setSettings(res.settings)
            setCustomDraft(res.settings.customSoundPath || "")
            if (!quiet) showNotice("ok", "已保存，立即生效")
          } else {
            showNotice("err", res.error || "保存失败", 5000)
            // Reload authoritative state on validation failure
            const cur = await apiFetch("/state")
            if (cur && cur.settings) setSettings(cur.settings)
          }
        }, [apiFetch, showNotice])

        React.useEffect(() => {
          styles()
          let cancelled = false
          const init = async () => {
            try {
              const resp = await fetch(API + "/client-config")
              const cfg = await readJson(resp)
              if (cancelled) return
              if (!cfg.ok || !cfg.token) {
                setLoadError(cfg.error || "无法读取插件配置（后端可能尚未就绪）")
                return
              }
              tokenRef.current = cfg.token
              setSettings(cfg.settings)
              setCustomDraft(cfg.settings.customSoundPath || "")
              setRuntime(cfg.state || null)
              setLoadError("")
            } catch (err) {
              if (!cancelled) setLoadError(String(err && err.message ? err.message : err))
            }
          }
          init()
          const timer = setInterval(async () => {
            if (!tokenRef.current || cancelled) return
            try {
              const snap = await apiFetch("/state")
              if (!cancelled && snap && snap.sessions) setRuntime(snap)
            } catch { /* keep last runtime */ }
          }, 2000)
          return () => {
            cancelled = true
            clearInterval(timer)
            if (noticeTimer.current) clearTimeout(noticeTimer.current)
          }
        }, [apiFetch])

        const playLocalPreview = async () => {
          if (!settings) return
          if (settings.soundPreset === "custom" && !customDraft.trim() && !settings.customSoundPath) {
            showNotice("err", "请先填写自定义音频文件路径并点击「保存路径」", 6000)
            return
          }
          setTesting(true)
          try {
            const OrbSound = await ensureSoundScript(tokenRef.current)
            if (OrbSound.clearCustomCache) OrbSound.clearCustomCache()
            const customUrl = settings.soundPreset === "custom"
              ? `${API}/custom-sound?token=${encodeURIComponent(tokenRef.current)}&rev=${encodeURIComponent(customDraft.trim() || settings.customSoundPath || "")}`
              : ""
            const st = await OrbSound.play({
              preset: settings.soundPreset,
              volume: settings.soundVolume,
              customSoundUrl: customUrl,
              kind: "completed",
            })
            showNotice("ok", "已在本窗口播放提示音（AudioContext: " + String(st || "ok") + "）")
          } catch (err) {
            const msg = String(err && err.message ? err.message : err)
            showNotice("err", settings.soundPreset === "custom"
              ? "自定义音频加载/播放失败：" + msg + "（未替换为其他铃声，请检查文件路径与格式）"
              : "试听失败：" + msg, 8000)
          } finally {
            setTesting(false)
          }
        }

        const testOnDesktopOrb = async (kind) => {
          try {
            const res = await apiFetch("/test-notify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kind }),
            })
            if (res.ok) {
              const soundOn = kind === "approval" ? settings.approvalSoundEnabled : (kind === "question" ? settings.questionSoundEnabled !== false : settings.soundEnabled)
              showNotice("ok", soundOn && settings.soundVolume > 0
                ? t("已发送测试提醒到桌面悬浮球（12 秒内可见弹卡与提示音）")
                : t("已发送测试弹卡（当前提示音关闭或音量为 0，仅显示卡片，12 秒后恢复）"), 6000)
            } else {
              showNotice("err", res.error || "发送测试提醒失败", 6000)
            }
          } catch (err) {
            showNotice("err", "网络异常，测试未发送：" + String(err && err.message ? err.message : err), 6000)
          }
        }

        const jumpToSession = (sessionId) => {
          try {
            const ws = ctx.get("uiWorkspace")
            if (ws && typeof ws.openSession === "function") {
              ws.openSession(sessionId)
              if (props && typeof props.close === "function") props.close()
            }
          } catch (err) {
            showNotice("err", "跳转失败：" + String(err))
          }
        }

        const resetPosition = async () => {
          try {
            const res = await apiFetch("/orb-action", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "reset-position" }),
            })
            if (res.ok) showNotice("ok", t("已通知桌面悬浮球回到默认右下角位置"))
            else showNotice("err", res.error || t("操作失败"))
          } catch (err) {
            showNotice("err", t("网络异常，操作失败：") + String(err && err.message ? err.message : err), 6000)
          }
        }

        if (loadError) {
          return h("div", { className: "dsh-orb-panel" },
            h("h2", { style: { fontSize: 18, margin: "0 0 12px" } }, t("悬浮球助手")),
            h("div", { className: "dsh-orb-card" },
              h("div", { style: { color: C.error } }, loadError),
              h("div", { style: { marginTop: 8, color: C.textSecondary, fontSize: 12 } }, t("请确认悬浮球助手插件已启用；修改后此处会自动重试。")),
            ),
          )
        }
        if (!settings) {
          return h("div", { className: "dsh-orb-panel" }, h("div", { style: { color: C.textSecondary } }, t("正在加载悬浮球设置…")))
        }

        const dshFocused = runtime ? runtime.dshFocused !== false : true
        const procRunning = Boolean(runtime && runtime.orbWindow && runtime.orbWindow.running)
        const hbFresh = Boolean(runtime && runtime.orbWindow && runtime.orbWindow.lastHeartbeatAt && (Date.now() - runtime.orbWindow.lastHeartbeatAt < 12000))
        const orbRunning = procRunning && (hbFresh || !runtime.orbWindow.sseConnected)
        const audioRaw = runtime && runtime.orbWindow ? runtime.orbWindow.audioState : "unknown"
        const audioLabelMap = { running: t("可播放"), suspended: t("等待交互解锁"), "custom-failed": t("自定义音频异常(已回退默认音)"), error: t("播放异常") }
        const audioLabel = audioLabelMap[audioRaw] || t("未知")
        const audioTip = audioRaw === "running" ? audioLabel : audioLabel + " (" + audioRaw + ")"
        const canTestDesktop = settings.enabled && procRunning
        const sessions = (runtime && Array.isArray(runtime.sessions)) ? runtime.sessions.slice(0, 6) : []

        return h("div", { className: "dsh-orb-panel" },
          h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 } },
            h("h2", { style: { fontSize: 18, fontWeight: 600, margin: 0 } }, t("悬浮球助手")),
            h("span", { style: { fontSize: 12, color: C.textSecondary } }, settings.enabled ? (orbRunning ? t("运行正常") : t("进程启动中…")) : t("已停用")),
          ),
          h("div", { style: { color: C.textSecondary, fontSize: 12, marginBottom: 14 } }, t("独立于 DSH 主窗口的桌面级会话进度悬浮球，所有修改保存后立即生效。")),

          // Status overview badges
          h("div", { style: { marginBottom: 14 } },
            h("span", { className: "dsh-orb-badge " + (settings.enabled ? "ok" : "") }, settings.enabled ? t("总开关：开启") : t("总开关：关闭")),
            h("span", { className: "dsh-orb-badge " + (dshFocused ? "warn" : "ok") }, dshFocused ? t("DSH 当前在前台：悬浮球隐藏、静音") : t("DSH 当前在后台：悬浮球展示中")),
            h("span", { className: "dsh-orb-badge " + (orbRunning ? "ok" : "warn") }, t("悬浮球进程：") + (orbRunning ? t("运行中") : procRunning ? t("未响应") : t("未运行"))),
            procRunning ? h("span", { className: "dsh-orb-badge" }, t("音频状态：") + audioTip) : null,
          ),

          notice ? h("div", {
            className: "dsh-orb-card",
            style: { padding: "10px 14px", marginBottom: 14, borderColor: notice.kind === "err" ? C.error : C.success, color: notice.kind === "err" ? C.error : C.success },
          }, notice.text) : null,

          // Rules summary
          h("div", { className: "dsh-orb-card" },
            h("div", { className: "dsh-orb-card-title" }, t("核心显示规则")),
            h("div", { style: { fontSize: 12, color: C.textSecondary, lineHeight: 1.7 } },
              h("div", null, t("提示音量") === "提示音量"
                ? "① 前台免打扰：DSH 窗口在前台显示时，桌面悬浮球隐藏；DSH 切到后台（切到其他应用或最小化）后约 1 秒内自动出现，回到前台即隐藏。"
                : "1. Foreground focus: the orb hides while DSH is focused and reappears on the desktop within ~1s after you switch away or minimize DSH."),
              h("div", null, t("提示音量") === "提示音量"
                ? "② 审批必报：会话需要确认权限时，球体变黄并显示「待你确认权限」，播放提示音并弹出黄色提醒卡；点击卡片即可唤起 DSH 并跳到该会话处理审批。普通提问只在球体上标黄提醒。"
                : "2. Approvals: permission requests turn the orb yellow, play sound and show a yellow card; click it to focus DSH and jump to that session. Ordinary questions only highlight yellow."),
              h("div", null, t("提示音量") === "提示音量"
                ? "③ 完成提示：主会话正常完成时弹出完成卡并响铃；手动停止或取消不会响铃。只跟踪主会话（不含子代理会话）。"
                : "3. Completion: finishing a main session shows a card and plays sound; manual cancel never rings. Only main sessions are tracked."),
            ),
          ),

          // Basic settings
          h("div", { className: "dsh-orb-card" },
            h("div", { className: "dsh-orb-card-title" }, t("基础设置")),
            h(Row, { title: t("启用悬浮球"), desc: t("关闭后桌面悬浮球进程会退出；重新开启时无需重启 DSH 即可启动。") },
              h(Switch, { checked: settings.enabled, label: t("启用悬浮球"), onChange: (v) => saveSettings({ enabled: v }) }),
            ),
            h(Row, { title: t("进度显示范围"), desc: t(settings.progressScope === "current" ? "仅展示 DSH 主界面当前正在查看的那个会话的进度。" : "汇总展示所有正在运行、待审批及最近完成的主会话。") },
              h("div", { className: "dsh-orb-seg" },
                h("button", { type: "button", className: settings.progressScope === "all" ? "active" : "", onClick: () => saveSettings({ progressScope: "all" }) }, t("全部主会话")),
                h("button", { type: "button", className: settings.progressScope === "current" ? "active" : "", onClick: () => saveSettings({ progressScope: "current" }) }, t("仅当前会话")),
              ),
            ),
          ),

          // Appearance & color customization
          (() => {
            const catalog = runtime && runtime.appearance ? runtime.appearance : FALLBACK_CATALOG
            const curOrbStyle = settings.orbStyle || "mascot"
            const curOrbSize = Number.isFinite(Number(settings.orbSize)) ? Math.min(200, Math.max(50, Math.round(Number(settings.orbSize)))) : 100
            const changeOrbSize = (val, quiet) => {
              const n = Math.min(200, Math.max(50, Math.round(Number(val))))
              if (!Number.isFinite(n)) return
              saveSettings({ orbSize: n }, quiet)
            }
            const curOrbColor = settings.orbColor || "aurora"
            const curCardStyle = settings.cardStyle || "glass"
            const curCardColor = settings.cardColor || "midnight"
            const orbPal = catalog.orbColors[curOrbColor] || catalog.orbColors.aurora
            const cardPal = catalog.cardColors[curCardColor] || catalog.cardColors.midnight
            const previewDesktop = (commandKind) => async () => {
              try {
                if (commandKind === "toast") {
                  const res = await apiFetch("/test-notify", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ kind: "completed", silent: true }),
                  })
                  if (res.ok) showNotice("ok", t("已在桌面展示完成弹卡预览，12 秒后自动消失（静音，不重复弹窗）。"), 5200)
                  else showNotice("err", res.error || t("发送测试提醒失败"), 6000)
                  return
                }
                const r2 = await apiFetch("/orb-action", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "preview-panel" }),
                })
                if (r2.ok) showNotice("ok", t("已通知桌面悬浮球展开外观预览 12 秒（预览期间会在桌面显示，连点不会叠加）。"), 5200)
                else showNotice("err", r2.error || t("预览外观失败："), 6000)
              } catch (err) {
                showNotice("err", t("预览外观失败：") + String(err && err.message ? err.message : err), 6000)
              }
            }
              return h("div", { className: "dsh-orb-card" },
                h("div", { className: "dsh-orb-card-title" },
                h("span", null, t("外观与配色")),
                h("span", { style: { fontSize: 12, fontWeight: 400, color: C.textSecondary } }, t("保存后立即生效")),
              ),
                h("div", { className: "dsh-orb-desc", style: { marginBottom: 14 } }, t("悬浮球随主会话状态自动切换 4 张角色图：蓝=正常 · 黄=待审批 · 红=异常中断 · 绿=已完成（手动停止不响铃也不切绿图）。")),

                h("div", { style: { marginBottom: 14 } },
                  h("div", { className: "dsh-orb-label", style: { marginBottom: 4 } }, t("悬浮球样式（四色状态预览）")),
                  h("div", { className: "dsh-orb-desc", style: { marginBottom: 8 } }, t("下方四格即悬浮球在四种状态下的真实外观与表情：")),
                  h("div", { className: "dsh-orb-style-grid-2" },
                    (catalog.orbStyles || FALLBACK_CATALOG.orbStyles).map((item) =>
                      h("button", {
                        key: item.key,
                        type: "button",
                        className: "dsh-orb-style-card" + (curOrbStyle === item.key ? " active" : ""),
                        onClick: () => saveSettings({ orbStyle: item.key }),
                      },
                        h("div", { className: "dsh-orb-style-stage", style: { padding: "10px 6px" } },
                          h(MascotFourStatePreview, { sizePx: 68 }),
                        ),
                        h("div", { className: "dsh-orb-style-name" },
                        h("span", null, t(item.label)),
                        curOrbStyle === item.key ? h("span", { style: { color: C.brandText, fontSize: 12 } }, "✓") : null,
                      ),
                      h("div", { className: "dsh-orb-style-desc" }, t(item.desc)),
                    ),
                  ),
                  ),
                ),

                h("div", { style: { padding: "10px 0", borderBottom: `1px solid ${C.border1}` } },
                  h("div", { className: "dsh-orb-label" }, t("悬浮球大小")),
                  h("div", { className: "dsh-orb-desc", style: { marginBottom: 8 } },
                    t("调整桌面悬浮球的显示大小（50%–200%），保存后立即生效。")),
                  h("div", { style: { display: "flex", alignItems: "center", gap: 10, width: "100%", maxWidth: 460 } },
                    h("button", {
                      type: "button", className: "dsh-orb-btn",
                      style: { minWidth: 34, padding: "4px 8px", flexShrink: 0 },
                      disabled: curOrbSize <= 50, title: "缩小",
                      onClick: () => changeOrbSize(curOrbSize - 10, false),
                    }, "－"),
                    h("input", {
                      type: "range", min: 50, max: 200, step: 10, className: "dsh-orb-input-range",
                      style: { flex: 1, minWidth: 60, width: "auto" },
                      value: curOrbSize, title: t("悬浮球大小"),
                      onChange: (e) => changeOrbSize(Number(e.target.value), true),
                    }),
                    h("button", {
                      type: "button", className: "dsh-orb-btn",
                      style: { minWidth: 34, padding: "4px 8px", flexShrink: 0 },
                      disabled: curOrbSize >= 200, title: "放大",
                      onClick: () => changeOrbSize(curOrbSize + 10, false),
                    }, "＋"),
                    h("span", {
                      title: `直径约 ${Math.round(64 * curOrbSize / 100)}px`,
                      style: { fontSize: 13, fontWeight: 600, color: C.textPrimary || C.text, minWidth: 44, textAlign: "right", flexShrink: 0 },
                    }, `${curOrbSize}%`),
                    h("button", {
                      type: "button", className: "dsh-orb-btn",
                      style: { flexShrink: 0, whiteSpace: "nowrap" },
                      disabled: curOrbSize === 100,
                      onClick: () => changeOrbSize(100, false),
                    }, t("默认 100%")),
                  ),
                ),

              h("div", { style: { marginBottom: 14 } },
                h("div", { className: "dsh-orb-label", style: { marginBottom: 8 } }, t("会话窗样式")),
                h("div", { className: "dsh-orb-style-grid-2" },
                  (catalog.cardStyles || FALLBACK_CATALOG.cardStyles).map((item) =>
                    h("button", {
                      key: item.key,
                      type: "button",
                      className: "dsh-orb-style-card" + (curCardStyle === item.key ? " active" : ""),
                      onClick: () => saveSettings({ cardStyle: item.key }),
                    },
                      h("div", { className: "dsh-orb-style-stage" },
                        h(CardPreviewShape, { cardStyle: item.key, pal: cardPal, tFn: t }),
                      ),
                      h("div", { className: "dsh-orb-style-name" },
                        h("span", null, t(item.label)),
                        curCardStyle === item.key ? h("span", { style: { color: C.brandText, fontSize: 12 } }, "✓") : null,
                      ),
                      h("div", { className: "dsh-orb-style-desc" }, t(item.desc)),
                    ),
                  ),
                ),
              ),

              h("div", { style: { marginBottom: 14 } },
                h("div", { className: "dsh-orb-label", style: { marginBottom: 8 } }, t("会话窗配色")),
                h("div", { className: "dsh-orb-swatch-wrap" },
                  Object.entries(catalog.cardColors || FALLBACK_CATALOG.cardColors).map(([key, pal]) =>
                    h("button", {
                      key,
                      type: "button",
                      className: "dsh-orb-swatch" + (curCardColor === key ? " active" : ""),
                      onClick: () => saveSettings({ cardColor: key }),
                    },
                      h("span", {
                        className: "dsh-orb-swatch-dot",
                        style: { background: pal.solidBg, border: `4px solid ${pal.accent}` },
                      }),
                      h("span", null, t(pal.label)),
                    ),
                  ),
                ),
              ),

              h(Row, { title: t("角色动效开关"), desc: t("开启大肥鱼四状态专属动作、水波扩散与光环呼吸效果；关闭后角色静止，状态颜色和提醒卡片不受影响。也可在悬浮球展开面板右上角点「动」按钮快速切换。") },
                h(Switch, { checked: settings.motionEnabled !== false, label: t("角色动效开关"), onChange: (v) => saveSettings({ motionEnabled: v }) }),
              ),

              h("div", { className: "dsh-orb-desc", style: { marginBottom: 8 } }, t("上方缩略图可快速区分各样式外观；点击样式卡立即保存到桌面悬浮球。也可在桌面实际查看（12 秒后自动收回）。")),
              h("div", { className: "dsh-orb-preview-btns" },
                h("button", {
                  type: "button", className: "dsh-orb-btn", disabled: !canTestDesktop,
                  onClick: async () => {
                    try {
                      const r = await apiFetch("/orb-action", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "preview-tones" }),
                      })
                      if (r.ok) showNotice("ok", t("桌面悬浮球已开始 12 秒四色轮播预览（蓝→黄→红→绿循环展示），结束后恢复真实状态。"), 6000)
                      else showNotice("err", r.error || t("预览外观失败："), 6000)
                    } catch (err) {
                      showNotice("err", t("预览外观失败：") + String(err && err.message ? err.message : err), 6000)
                    }
                  },
                }, t("预览四色轮播")),
                h("button", { type: "button", className: "dsh-orb-btn", disabled: !canTestDesktop, onClick: previewDesktop("panel") }, t("预览面板外观")),
                h("button", { type: "button", className: "dsh-orb-btn", disabled: !canTestDesktop, onClick: previewDesktop("toast") }, t("预览弹卡配色")),
                !canTestDesktop ? h("span", { className: "dsh-orb-desc" }, t("请先开启「启用悬浮球」后再在桌面预览。")) : null,
              ),
            )
          })(),

          // Sound settings
          h("div", { className: "dsh-orb-card" },
            h("div", { className: "dsh-orb-card-title" }, t("提示音设置")),
            h(Row, { title: t("会话完成提示音"), desc: t("主会话完成时播放提示音（关闭后仅静音，完成卡片仍会显示；DSH 在前台时静默）。") },
              h(Switch, { checked: settings.soundEnabled, label: t("会话完成提示音"), onChange: (v) => saveSettings({ soundEnabled: v }) }),
            ),
            h(Row, { title: t("权限审批请求响铃"), desc: t("会话请求权限审批时播放提示音（关闭后仅静音，黄色审批提醒卡仍会显示）。") },
              h(Switch, { checked: settings.approvalSoundEnabled, label: t("权限审批请求响铃"), onChange: (v) => saveSettings({ approvalSoundEnabled: v }) }),
            ),
            h(Row, { title: t("普通提问提醒响铃"), desc: t("模型向你提问等你回答时播放提示音并弹黄色卡片（关闭后仅静音，卡片仍会显示）。") },
              h(Switch, { checked: settings.questionSoundEnabled !== false, label: t("普通提问提醒响铃"), onChange: (v) => saveSettings({ questionSoundEnabled: v }) }),
            ),
            h("div", { className: "dsh-orb-row", style: { alignItems: "flex-start", flexDirection: "column", gap: 10 } },
              h("div", { className: "dsh-orb-label" }, t("提示音音色")),
              h("div", { style: { display: "flex", flexWrap: "wrap", gap: 8 } },
                [
                  ["chime", t("清脆叮咚（默认）")],
                  ["soft", t("柔和双音")],
                  ["bell", t("清亮钟声")],
                  ["custom", t("自定义音频文件")],
                ].map(([key, label]) => h("button", {
                  key,
                  type: "button",
                  className: "dsh-orb-btn" + (settings.soundPreset === key ? " dsh-orb-btn-primary" : ""),
                  onClick: () => saveSettings({ soundPreset: key }),
                }, label)),
              ),
            ),
            settings.soundPreset === "custom" ? h("div", { style: { padding: "6px 0 10px" } },
              h("div", { className: "dsh-orb-desc", style: { marginBottom: 6 } }, t("输入本机音频文件的完整路径（支持 mp3 / wav / ogg / m4a / aac / flac，最大 30MB）：")),
              h("div", { style: { display: "flex", gap: 8 } },
                h("input", {
                  className: "dsh-orb-input",
                  value: customDraft,
                  placeholder: t("例如 D:\\Sounds\\notify.mp3"),
                  onChange: (e) => setCustomDraft(e.target.value),
                }),
                h("button", { type: "button", className: "dsh-orb-btn dsh-orb-btn-primary", onClick: () => saveSettings({ customSoundPath: customDraft }) }, t("保存路径")),
              ),
            ) : null,
            h(Row, { title: t("提示音量"), desc: t("调整所有合成提示音与自定义音频的播放音量。") },
              h("span", { style: { fontSize: 12, color: C.textSecondary, minWidth: 36, textAlign: "right" } }, Math.round((settings.soundVolume || 0) * 100) + "%"),
              h("input", {
                type: "range", min: 0, max: 1, step: 0.05, className: "dsh-orb-input-range",
                value: settings.soundVolume,
                onChange: (e) => saveSettings({ soundVolume: Number(e.target.value) }, true),
              }),
            ),
            h("div", { className: "dsh-orb-desc", style: { marginTop: 8, marginBottom: 8 } }, t("测试会在桌面上临时显示悬浮球与弹卡 12 秒（可能一并展示当前未处理的真实审批），结束后恢复前台隐藏规则。")),
            h("div", { style: { display: "flex", flexWrap: "wrap", gap: 8 } },
              h("button", { type: "button", className: "dsh-orb-btn", disabled: testing, onClick: playLocalPreview }, testing ? (t("提示音量") === "提示音量" ? "播放中…" : "Playing…") : t("▶ 试听提示音（本窗口）")),
              h("button", { type: "button", className: "dsh-orb-btn", disabled: !canTestDesktop, onClick: () => testOnDesktopOrb("completed") }, t("测试桌面完成弹卡（预览 12 秒）")),
              h("button", { type: "button", className: "dsh-orb-btn", disabled: !canTestDesktop, onClick: () => testOnDesktopOrb("approval") }, t("测试桌面审批提醒（预览 12 秒）")),
              h("button", { type: "button", className: "dsh-orb-btn", disabled: !canTestDesktop, onClick: () => testOnDesktopOrb("question") }, t("测试桌面提问提醒（预览 12 秒）")),
            ),
          ),

          // Toast & position settings
          h("div", { className: "dsh-orb-card" },
            h("div", { className: "dsh-orb-card-title" }, t("完成卡片与位置")),
            h(Row, { title: t("完成提示卡显示时长"), desc: t("完成弹卡超过该秒数后自动消失；审批提醒卡会保留到审批处理完成（点 × 可手动关闭）。") },
              h("span", { style: { fontSize: 12, color: C.textSecondary, minWidth: 40, textAlign: "right" } }, settings.toastDurationSec + (t("提示音量") === "提示音量" ? " 秒" : "s")),
              h("input", {
                type: "range", min: 3, max: 60, step: 1, className: "dsh-orb-input-range",
                value: settings.toastDurationSec,
                onChange: (e) => saveSettings({ toastDurationSec: Number(e.target.value) }, true),
              }),
            ),
            h(Row, { title: t("悬浮球位置"), desc: t("按住悬浮球可直接拖动到屏幕任意位置，位置会自动记忆。也可恢复默认右下角位置。") },
              h("button", { type: "button", className: "dsh-orb-btn", onClick: resetPosition }, t("重置回默认右下角")),
            ),
          ),

          // Live preview
          h("div", { className: "dsh-orb-card" },
            h("div", { className: "dsh-orb-card-title" },
              h("span", null, t("当前主会话跟踪预览")),
              h("span", { style: { fontSize: 12, fontWeight: 400, color: C.textSecondary } }, t("仅列主会话 · 每 2 秒刷新")),
            ),
            sessions.length === 0
              ? h("div", { style: { fontSize: 12, color: C.textSecondary } }, t("暂时没有活跃或最近更新的主会话。"))
              : sessions.map((s) => h("div", {
                  key: s.id,
                  style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid " + C.border1 },
                },
                  h("div", { style: { flex: 1, minWidth: 0 } },
                    h("div", { style: { fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, s.title || s.id),
                    h("div", { style: { fontSize: 12, color: C.textSecondary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
                      (s.hasTodos && s.todos.total ? `[${s.todos.done}/${s.todos.total} · ${s.todos.percent}%] ` : "") + (s.progressText || "—"),
                    ),
                  ),
                  h("span", { className: "dsh-orb-badge " + (s.phase === "approval" ? "warn" : s.phase === "running" || s.phase === "completed" ? "ok" : "") }, phaseLabel(s.phase)),
                  h("button", { type: "button", className: "dsh-orb-btn", onClick: () => jumpToSession(s.id) }, t("打开会话")),
                )),
          ),
        )
      }
    }

    function apply(ctx) {
      localeT = ctx.locale.bind(NS)
      ctx.effect(() => {
        const zhBalanced = {}
        for (const k of Object.keys(UI_EN)) zhBalanced[k] = UI_ZH[k] || k
        try {
          return ctx.locale.register(NS, { zh: zhBalanced, en: UI_EN })
        } catch {
          const d1 = ctx.locale.register(NS, "zh", zhBalanced)
          const d2 = ctx.locale.register(NS, "en", UI_EN)
          return () => { try { d1() } catch {} try { d2() } catch {} }
        }
      }, "dsh-progress-orb: dictionaries")
      const SettingsPanel = createSettingsPanel(ctx)
      function FocusReporter(props) {
        // SessionListState 只有 { ids, byId, phase, projectionsBySession }；
        // SessionSummary 不含 retainedBy（保留来源在 sessions.retainInfo(id) 上）。
        const idsKey = props && typeof props.useSessions === "function"
          ? props.useSessions((state) => {
              try { return state && Array.isArray(state.ids) ? state.ids.join(",") : "" } catch { return "" }
            })
          : ""
        const [activeId, setActiveId] = React.useState(null)

        const computeActiveId = React.useCallback(() => {
          try {
            const svc = ctx.get("sessions")
            if (!svc || typeof svc.retainInfo !== "function") return
            const ids = idsKey ? idsKey.split(",").filter(Boolean) : []
            let bestAny = null
            let bestAnyScore = -1
            for (const id of ids) {
              const snap = svc.retainInfo(id)
              const info = snap && typeof snap.getSnapshot === "function" ? snap.getSnapshot() : null
              const rb = info && info.retainedBy && typeof info.retainedBy === "object" ? info.retainedBy : {}
              const sources = Object.keys(rb).filter((k) => Number(rb[k]) > 0)
              if (Number(rb.mainView || 0) > 0 || sources.some((k) => k !== "gateway" && k !== "controllerOperation")) {
                setActiveId((prev) => (prev === id ? prev : id))
                return
              }
              const score = sources.length
              if (score > bestAnyScore) { bestAnyScore = score; bestAny = id }
            }
            setActiveId(bestAny)
          } catch { /* optional */ }
        }, [idsKey])

        React.useEffect(() => {
          computeActiveId()
          const t = setInterval(computeActiveId, 3000)
          return () => clearInterval(t)
        }, [computeActiveId])

        const stateRef = React.useRef({ token: "", reporterId: "", activeId: null })
        stateRef.current.activeId = activeId

        const reportNow = React.useCallback(() => {
          const s = stateRef.current
          if (!s.token || !s.reporterId) return
          fetch(`${API}/focus?token=${encodeURIComponent(s.token)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              reporterId: s.reporterId,
              focused: document.hasFocus(),
              hidden: document.visibilityState === "hidden",
              activeSessionId: s.activeId,
            }),
          }).catch(() => {})
        }, [])

        React.useEffect(() => {
          const s = stateRef.current
          s.reporterId = "r-" + Math.random().toString(36).slice(2, 10)
          let disposed = false
          let es = null

          const reportWith = (override) => {
            if (!s.token || disposed) return
            fetch(`${API}/focus?token=${encodeURIComponent(s.token)}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                reporterId: s.reporterId,
                focused: document.hasFocus(),
                hidden: document.visibilityState === "hidden",
                activeSessionId: s.activeId,
                ...(override || {}),
              }),
            }).catch(() => {})
          }
          s.reportWith = reportWith

          const leaveBeacon = () => {
            if (!s.token) return
            try {
              navigator.sendBeacon(`${API}/focus?token=${encodeURIComponent(s.token)}`, JSON.stringify({
                reporterId: s.reporterId,
                focused: false,
                hidden: true,
                activeSessionId: s.activeId,
              }))
            } catch {}
          }

          fetch(`${API}/client-config`).then(readJson).then((cfg) => {
            if (disposed || !cfg || !cfg.token) return
            s.token = cfg.token
            reportWith()
            es = new EventSource(`${API}/events?token=${encodeURIComponent(s.token)}`)
            es.addEventListener("open-session", (ev) => {
              try {
                const data = JSON.parse(ev.data)
                if (!data || !data.sessionId) return
                const ws = ctx.get("uiWorkspace")
                if (ws && typeof ws.openSession === "function") ws.openSession(data.sessionId)
                try { window.focus() } catch {}
              } catch {}
            })
          }).catch(() => {})

          const onFocus = () => reportWith({ focused: true, hidden: document.visibilityState === "hidden" })
          const onBlur = () => reportWith({ focused: false, hidden: document.visibilityState === "hidden" })
          const onVis = () => reportWith()
          window.addEventListener("focus", onFocus)
          window.addEventListener("blur", onBlur)
          window.addEventListener("pagehide", leaveBeacon)
          document.addEventListener("visibilitychange", onVis)
          const timer = setInterval(() => reportWith(), 2500)

          return () => {
            disposed = true
            clearInterval(timer)
            window.removeEventListener("focus", onFocus)
            window.removeEventListener("blur", onBlur)
            window.removeEventListener("pagehide", leaveBeacon)
            document.removeEventListener("visibilitychange", onVis)
            leaveBeacon()
            if (es) { try { es.close() } catch {} }
          }
        }, [])

        React.useEffect(() => {
          if (stateRef.current.reportWith) stateRef.current.reportWith()
        }, [activeId])

        return null
      }

      ctx.effect(() => {
        try {
          return ctx.slots.inject("settings.section", () =>
            ctx.slots.register(
              { name: "settings.section", id: "dsh-progress-orb", order: 45, label: () => t("悬浮球助手"), locale: NS },
              SettingsPanel,
            ),
          )
        } catch (err) {
          console.error("[dsh-progress-orb] register settings.section failed:", err)
          return undefined
        }
      }, "dsh-progress-orb: settings section")

      ctx.effect(() => {
        try {
          return ctx.slots.inject("shell.overlay", () =>
            ctx.slots.register(
              { name: "shell.overlay", id: "dsh-progress-orb-reporter", order: 30 },
              FocusReporter,
            ),
          )
        } catch (err) {
          console.error("[dsh-progress-orb] register shell.overlay reporter failed:", err)
          return undefined
        }
      }, "dsh-progress-orb: focus reporter")
    }

    exports.name = NS
    exports.inject = ["slots", "locale"]
    exports.apply = apply
    return module.exports
  },
})
