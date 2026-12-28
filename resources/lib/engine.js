/*
 * Frame Studio animation engine.
 *
 * A timeline here is a pure function of time. Each animated property is a track of segments, and
 * the value at time t is worked out from the track alone. Nothing depends on the previous frame, so
 * seeking forwards, backwards or straight to frame 700 always draws the same picture.
 */
;(function () {
  'use strict'
  const NS = 'http://www.w3.org/2000/svg'

  // ---- eases ---------------------------------------------------------------
  const pow = (n) => (p) => p ** n
  const BASE = {
    power1: pow(2), power2: pow(3), power3: pow(4), power4: pow(5),
    sine: (p) => 1 - Math.cos((p * Math.PI) / 2),
    expo: (p) => (2 ** (10 * p) - 1) / 1023,
    circ: (p) => 1 - Math.sqrt(1 - p * p)
  }
  const outOf = (f) => (p) => 1 - f(1 - p)
  const both = (f) => (p) => (p < 0.5 ? f(p * 2) / 2 : 1 - f((1 - p) * 2) / 2)
  const cache = {}
  function ease(name) {
    if (typeof name === 'function') return name
    if (name == null) name = 'power1.out'
    if (cache[name]) return cache[name]
    const m = /^([a-z]+\d?)(?:\.(inOut|in|out))?(?:\(([^)]*)\))?$/i.exec(String(name).trim())
    let f = null
    if (m) {
      const [, kind, way = 'out', raw] = m
      const a = raw ? raw.split(',').map(Number) : []
      if (kind === 'none' || kind === 'linear') f = (p) => p
      else if (kind === 'steps') f = (p) => Math.min(1, Math.floor(p * (a[0] || 1)) / (a[0] || 1))
      else {
        let g = BASE[kind]
        if (kind === 'back') { const s = a[0] || 1.70158; g = (p) => p * p * ((s + 1) * p - s) }
        if (kind === 'elastic') {
          const amp = Math.max(1, a[0] || 1)
          const per = a[1] || 0.4
          const s = (per / (2 * Math.PI)) * Math.asin(1 / amp)
          const o = (p) => (p === 0 || p === 1 ? p : amp * 2 ** (-10 * p) * Math.sin(((p - s) * 2 * Math.PI) / per) + 1)
          g = (p) => 1 - o(1 - p)
        }
        if (kind === 'bounce') {
          const o = (p) => { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375; return n * (p -= 2.625 / d) * p + 0.984375 }
          g = (p) => 1 - o(1 - p)
        }
        if (g) f = way === 'in' ? g : way === 'inOut' ? both(g) : outOf(g)
      }
    }
    if (!f) throw new Error(`Unknown ease "${name}"`)
    return (cache[name] = f)
  }

  // ---- values --------------------------------------------------------------
  const NUM = /(-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?)([a-z%]*)/gi
  const COLOR_KEYS = /color$|^fill$|^stroke$/i
  const UNITLESS = new Set(['opacity', 'fontWeight', 'zIndex', 'lineHeight', 'strokeDashoffset', 'strokeWidth', 'strokeOpacity', 'fillOpacity', 'flexGrow'])
  const MOVE = { x: 0, y: 0, xPercent: 0, yPercent: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 }
  const CONTROL = new Set(['duration', 'delay', 'ease', 'stagger', 'repeat', 'repeatDelay', 'yoyo', 'origin', 'transformOrigin', 'svgOrigin', 'attr', 'snap', 'immediateRender', 'overwrite'])
  const brush = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const colors = {}
  function rgba(v) {
    if (colors[v]) return colors[v]
    brush.canvas.width = brush.canvas.height = 1
    brush.clearRect(0, 0, 1, 1)
    brush.fillStyle = '#000'
    brush.fillStyle = v
    brush.fillRect(0, 0, 1, 1)
    const d = brush.getImageData(0, 0, 1, 1).data
    return (colors[v] = [d[0], d[1], d[2], d[3] / 255])
  }
  /** Returns p => value between two values of the same kind. */
  function between(a, b, key) {
    if (typeof a === 'number' && typeof b === 'number') return (p) => a + (b - a) * p
    if (key && COLOR_KEYS.test(key) && a && b && a !== 'none' && b !== 'none' && !/^(url|var)/.test(a + b)) {
      const [x, y] = [rgba(String(a)), rgba(String(b))]
      return (p) => { const c = clampP(p); return `rgba(${x.slice(0, 3).map((v, i) => Math.round(v + (y[i] - v) * c)).join(',')},${(x[3] + (y[3] - x[3]) * c).toFixed(3)})` }
    }
    const sa = String(a)
    const sb = String(b)
    const na = [...sa.matchAll(NUM)]
    const nb = [...sb.matchAll(NUM)]
    if (!na.length || na.length !== nb.length) return (p) => (p >= 0.999 ? b : a)
    const lit = sb.split(NUM).filter((_, i) => i % 3 === 0)
    const pairs = na.map((m, i) => [parseFloat(m[1]), parseFloat(nb[i][1]), nb[i][2] || m[2]])
    return (p) => pairs.reduce((s, [x, y, u], i) => s + `${+(x + (y - x) * p).toFixed(4)}${u}` + lit[i + 1], lit[0])
  }
  const clampP = (p) => Math.min(1, Math.max(0, p))

  // ---- targets -------------------------------------------------------------
  const isNode = (t) => t && t.nodeType === 1
  /** Per-element transform state, written once per frame however many properties move. */
  const moves = new WeakMap()
  function moveOf(el) {
    let m = moves.get(el)
    if (m) return m
    m = Object.assign({}, MOVE)
    const inSvg = el.namespaceURI === NS && el.tagName !== 'svg'
    if (inSvg && el.hasAttribute('transform')) {
      // Keep the drawing's own placement on a parent group, so animation adds to it.
      const g = document.createElementNS(NS, 'g')
      g.setAttribute('transform', el.getAttribute('transform'))
      el.removeAttribute('transform')
      el.parentNode.insertBefore(g, el)
      g.appendChild(el)
    }
    if (inSvg) {
      el.style.transformBox = 'fill-box'
      el.style.transformOrigin = '50% 50%'
    }
    moves.set(el, m)
    return m
  }
  function setOrigin(el, vars) {
    const o = vars.svgOrigin || vars.origin || vars.transformOrigin
    if (!o || !isNode(el)) return
    moveOf(el)
    const inSvg = el.namespaceURI === NS && el.tagName !== 'svg'
    const absolute = inSvg && (vars.svgOrigin || /^-?[\d.]+(px)?[ ,]+-?[\d.]+(px)?$/.test(String(o)))
    if (absolute) {
      const [x, y] = String(o).split(/[ ,]+/).map(parseFloat)
      el.style.transformBox = 'view-box'
      el.style.transformOrigin = `${x}px ${y}px`
    } else {
      if (inSvg) el.style.transformBox = 'fill-box'
      el.style.transformOrigin = String(o)
    }
  }
  function writeMove(el, m) {
    let s = ''
    if (m.xPercent || m.yPercent) s += `translate(${m.xPercent}%,${m.yPercent}%) `
    if (m.x || m.y) s += `translate(${+m.x.toFixed(3)}px,${+m.y.toFixed(3)}px) `
    if (m.rotation) s += `rotate(${+m.rotation.toFixed(4)}deg) `
    if (m.skewX || m.skewY) s += `skew(${m.skewX}deg,${m.skewY}deg) `
    if (m.scaleX !== 1 || m.scaleY !== 1) s += `scale(${+m.scaleX.toFixed(5)},${+m.scaleY.toFixed(5)})`
    el.style.transform = s || 'none'
  }
  const lengthy = (key, v) => (typeof v === 'number' && !UNITLESS.has(key) ? `${v}px` : v)

  function track(target, key, group) {
    if (!isNode(target)) {
      return { base: target[key], put: (v) => (target[key] = v), norm: (v) => v }
    }
    if (group === 'attr') return { base: target.getAttribute(key) || 0, put: (v) => target.setAttribute(key, v), norm: (v) => v }
    if (key in MOVE) {
      const m = moveOf(target)
      return { base: m[key], move: target, put: (v) => (m[key] = v), norm: (v) => (typeof v === 'string' ? parseFloat(v) : v) }
    }
    if (key === 'textContent') return { base: target.textContent, put: (v) => (target.textContent = v), norm: (v) => v, text: true }
    const css = key.startsWith('--')
    const computed = getComputedStyle(target)
    let base = css ? computed.getPropertyValue(key).trim() : computed[key]
    if (key === 'opacity' || key === 'fontWeight' || key === 'strokeWidth' || key === 'strokeDashoffset') base = parseFloat(base) || 0
    if (key === 'filter' && base === 'none') base = ''
    return { base, put: (v) => (css ? target.style.setProperty(key, v) : (target.style[key] = v)), norm: (v) => lengthy(key, v), filter: key === 'filter' }
  }

  // ---- timeline ------------------------------------------------------------
  class Timeline {
    constructor(scope) {
      this.scope = scope || document
      this.tracks = new Map() // target -> key -> { segments, ... }
      this.end = 0
      // When the story of the scene is over. What swings or turns on and on is not part of it.
      this.told = 0
      this.lastStart = 0
      this.ready = false
    }
    resolve(t) {
      if (t == null) throw new Error('A tween needs a target')
      if (typeof t === 'string') {
        const list = Array.from(this.scope.querySelectorAll(t))
        if (!list.length) throw new Error(`Nothing matches "${t}"`)
        return list
      }
      if (t instanceof NodeList || t instanceof HTMLCollection) return Array.from(t)
      return Array.isArray(t) ? t.flatMap((x) => this.resolve(x)) : [t]
    }
    at(pos) {
      if (pos == null) return this.end
      if (typeof pos === 'number') { if (!Number.isFinite(pos)) throw new Error('A tween was placed at a time that is not a number'); return Math.max(0, pos) }
      const m = /^([<>])?(?:([+-])=)?([\d.]*)$/.exec(String(pos).trim())
      if (!m) throw new Error(`Cannot place a tween at "${pos}"`)
      const from = m[1] === '<' ? this.lastStart : this.end
      return Math.max(0, from + (m[2] === '-' ? -1 : 1) * (parseFloat(m[3]) || 0))
    }
    add_(targets, from, to, pos, isSet) {
      const list = this.resolve(targets)
      const vars = to || from
      const start = this.at(pos) + (vars.delay || 0)
      const dur = isSet ? 0 : vars.duration == null ? 0.5 : Math.max(0, vars.duration)
      const st = vars.stagger
      const n = list.length
      const each = !st ? 0 : typeof st === 'number' ? st : st.each != null ? st.each : st.amount != null ? st.amount / Math.max(1, n - 1) : 0
      const way = st && typeof st === 'object' ? st.from : 'start'
      const order = (i) => (way === 'end' ? n - 1 - i : way === 'center' ? Math.abs(i - (n - 1) / 2) : way === 'random' ? ((i * 7919) % n) : typeof way === 'number' ? Math.abs(i - way) : i)
      const rep = vars.repeat ? (vars.repeat < 0 ? Infinity : vars.repeat) : 0
      const span = rep === Infinity ? dur : dur * (rep + 1) + (vars.repeatDelay || 0) * rep
      const e = ease(vars.ease)
      let last = start
      list.forEach((el, i) => {
        const s = start + order(i) * each
        last = Math.max(last, s + span)
        setOrigin(el, Object.assign({}, from, to))
        const put = (key, group, a, b) => {
          const val = (v) => (typeof v === 'function' ? v(i, el, list) : v)
          this.segment(el, key, group, { start: s, dur, ease: e, repeat: rep, gap: vars.repeatDelay || 0, yoyo: !!vars.yoyo, from: a === undefined ? undefined : val(a), to: b === undefined ? undefined : val(b), snap: vars.snap })
        }
        const keys = new Set([...Object.keys(from || {}), ...Object.keys(to || {})])
        for (const k of keys) {
          if (CONTROL.has(k)) continue
          const a = from ? from[k] : undefined
          const b = to ? to[k] : undefined
          if (k === 'scale') { put('scaleX', 'css', a, b); put('scaleY', 'css', a, b) } else put(k === 'rotate' ? 'rotation' : k, 'css', a, b)
        }
        const ats = new Set([...Object.keys((from && from.attr) || {}), ...Object.keys((to && to.attr) || {})])
        for (const k of ats) put(k, 'attr', from && from.attr ? from.attr[k] : undefined, to && to.attr ? to.attr[k] : undefined)
      })
      this.lastStart = start
      this.end = Math.max(this.end, last)
      this.told = Math.max(this.told, rep >= 2 ? start : last)
      return this
    }
    segment(el, key, group, seg) {
      let byKey = this.tracks.get(el)
      if (!byKey) this.tracks.set(el, (byKey = new Map()))
      const id = `${group}:${key}`
      let tr = byKey.get(id)
      if (!tr) byKey.set(id, (tr = Object.assign(track(el, key, group), { key, segs: [], last: undefined })))
      tr.segs.push(seg)
      this.ready = false
    }
    to(t, vars, pos) { return this.add_(t, null, vars, pos) }
    from(t, vars, pos) { return this.add_(t, vars, null, pos) }
    fromTo(t, a, b, pos) { return this.add_(t, a, b, pos) }
    set(t, vars, pos) { if (!isNode(t) && typeof t === 'object' && !Array.isArray(t) && !(t instanceof NodeList) && !Object.keys(t).length) { this.end = Math.max(this.end, this.at(pos)); return this } return this.add_(t, null, vars, pos, true) }
    duration() { return this.end }

    /** Resolve every open start value now that the whole track is known. */
    prepare() {
      for (const byKey of this.tracks.values()) {
        for (const tr of byKey.values()) {
          tr.segs.forEach((s, i) => (s.i = i))
          tr.segs.sort((a, b) => a.start - b.start || a.i - b.i)
          let prev = null
          for (const s of tr.segs) {
            const inherited = prev ? this.value(prev, s.start, tr) : tr.norm(tr.base)
            const a = s.from === undefined ? inherited : tr.norm(s.from)
            const b = s.to === undefined ? inherited : tr.norm(s.to)
            s.a = tr.filter && !a ? String(b).replace(NUM, (_, n, u) => (/brightness|contrast|saturate|opacity/.test(b) ? '1' : `0${u}`)) : a
            s.b = tr.filter && !b ? String(a).replace(NUM, (_, n, u) => (/brightness|contrast|saturate|opacity/.test(a) ? '1' : `0${u}`)) : b
            if (tr.text && !Number.isNaN(Number(s.a)) && !Number.isNaN(Number(s.b)) && String(s.b).trim() !== '' && s.dur > 0) {
              const f = between(Number(s.a), Number(s.b))
              const dec = (String(s.b).split('.')[1] || '').length
              s.mix = (p) => f(p).toFixed(dec)
            } else s.mix = between(s.a, s.b, tr.key)
            prev = s
          }
          const f = tr.segs[0]
          tr.before = f.from !== undefined ? f.a : tr.norm(tr.base)
        }
      }
      this.ready = true
    }
    value(s, t, tr) {
      if (s.dur === 0) return s.b
      const cycle = s.dur + s.gap
      let k = Math.floor((t - s.start) / cycle)
      if (k > s.repeat) k = s.repeat
      let p = clampP((t - s.start - k * cycle) / s.dur)
      if (s.yoyo && k % 2 === 1) p = 1 - p
      if (p === 0) return s.a
      if (p === 1) return s.b
      return s.mix(s.ease(p), tr)
    }
    /** Sets every value for a moment. With `only`, just those of one target. */
    seek(t, only) {
      if (!this.ready) this.prepare()
      const all = only ? [this.tracks.get(only)].filter(Boolean) : this.tracks.values()
      for (const byKey of all) {
        let moved = null
        for (const tr of byKey.values()) {
          let cur = null
          for (const s of tr.segs) { if (s.start <= t + 1e-7) cur = s; else break }
          const v = cur ? this.value(cur, t, tr) : tr.before
          if (v === tr.last) continue
          tr.last = v
          tr.put(v)
          if (tr.move) moved = tr.move
        }
        if (moved) writeMove(moved, moves.get(moved))
      }
    }
  }
  window.RMEngine = { Timeline, ease }
})()
