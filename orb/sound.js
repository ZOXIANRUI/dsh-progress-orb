/*
 * Shared Web Audio notification synth (used by the orb window and settings preview).
 * Exposes window.OrbSound.play({ preset, volume, customSoundUrl, kind }) and clearCustomCache().
 */
(function (global) {
  'use strict'

  let audioCtx = null
  const bufferCache = new Map()

  function getContext() {
    if (!audioCtx || audioCtx.state === 'closed') {
      const Ctor = global.AudioContext || global.webkitAudioContext
      if (!Ctor) return null
      audioCtx = new Ctor({ latencyHint: 'interactive' })
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    return audioCtx
  }

  function note(ctx, dest, freq, startOffset, duration, peakGain, type = 'sine', harmonic = 0) {
    const t0 = ctx.currentTime + startOffset
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), t0 + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
    osc.connect(gain)
    gain.connect(dest)
    osc.start(t0)
    osc.stop(t0 + duration + 0.05)
    if (harmonic > 0) {
      const osc2 = ctx.createOscillator()
      const gain2 = ctx.createGain()
      osc2.type = 'sine'
      osc2.frequency.setValueAtTime(freq * 2, t0)
      gain2.gain.setValueAtTime(0.0001, t0)
      gain2.gain.exponentialRampToValueAtTime(Math.max(0.0005, peakGain * harmonic), t0 + 0.01)
      gain2.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.55)
      osc2.connect(gain2)
      gain2.connect(dest)
      osc2.start(t0)
      osc2.stop(t0 + duration)
    }
  }

  function playSynth(preset, volume, kind) {
    const ctx = getContext()
    if (!ctx) return Promise.resolve('no-context')
    const vol = Math.min(1, Math.max(0, Number(volume) || 0))
    if (vol <= 0) return Promise.resolve(ctx.state)

    const comp = ctx.createDynamicsCompressor()
    comp.threshold.setValueAtTime(-14, ctx.currentTime)
    comp.connect(ctx.destination)

    const isApproval = kind === 'approval'
    if (preset === 'soft') {
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(1800, ctx.currentTime)
      filter.connect(comp)
      note(ctx, filter, 587.33, 0, 0.45, 0.5 * vol, 'triangle', 0.1)
      note(ctx, filter, 880.0, 0.14, 0.55, 0.45 * vol, 'triangle', 0.1)
    } else if (preset === 'bell') {
      note(ctx, comp, 1046.5, 0, 1.2, 0.42 * vol, 'sine', 0.35)
      note(ctx, comp, 784.0, 0.22, 1.4, 0.38 * vol, 'sine', 0.3)
      note(ctx, comp, 1568.0, 0.22, 0.6, 0.12 * vol, 'sine', 0)
    } else {
      note(ctx, comp, 880.0, 0, 0.38, 0.5 * vol, 'sine', 0.2)
      note(ctx, comp, 1174.66, 0.13, 0.5, 0.5 * vol, 'sine', 0.2)
      if (isApproval) note(ctx, comp, 1318.5, 0.27, 0.55, 0.45 * vol, 'triangle', 0.15)
      else if (kind === 'question') {
        note(ctx, comp, 987.77, 0.28, 0.28, 0.42 * vol, 'triangle', 0.12)
        note(ctx, comp, 1318.5, 0.44, 0.52, 0.44 * vol, 'triangle', 0.12)
      }
    }
    return ctx.resume().then(() => ctx.state).catch(() => ctx.state)
  }

  async function playCustom(customSoundUrl, volume) {
    const ctx = getContext()
    if (!ctx) throw new Error('AudioContext 不可用')
    if (!customSoundUrl) throw new Error('未设置自定义音频文件路径')
    const vol = Math.min(1, Math.max(0, Number(volume) || 0))
    let buf = bufferCache.get(customSoundUrl)
    if (!buf) {
      const resp = await fetch(customSoundUrl)
      if (!resp.ok) {
        let detail = 'HTTP ' + resp.status
        try { const j = await resp.json(); if (j && j.error) detail = j.error } catch {}
        throw new Error(detail)
      }
      const bytes = await resp.arrayBuffer()
      buf = await ctx.decodeAudioData(bytes)
      bufferCache.set(customSoundUrl, buf)
    }
    await ctx.resume()
    const src = ctx.createBufferSource()
    src.buffer = buf
    const gain = ctx.createGain()
    gain.gain.value = vol
    src.connect(gain)
    gain.connect(ctx.destination)
    src.start(0)
    return ctx.state
  }

  function play(opts = {}) {
    const { preset = 'chime', volume = 0.8, customSoundUrl = '', kind = 'completed' } = opts
    if (preset === 'custom') {
      return playCustom(customSoundUrl, volume)
    }
    const effPreset = preset || 'chime'
    return playSynth(effPreset, volume, kind)
  }

  global.OrbSound = {
    play,
    clearCustomCache: () => bufferCache.clear(),
    getState: () => (audioCtx ? audioCtx.state : 'not-created'),
  }
})(window)
