/*
 * Frame Studio player. Lays scenes, transitions, captions and layers on one clock.
 * The studio preview and the exporter both load this file, so they draw the same frames.
 */
;(function () {
  'use strict'
  const DATA = window.RM_DATA
  const { Timeline, ease } = window.RMEngine
  const params = new URLSearchParams(location.search)
  const solo = params.get('solo')
  const forExport = params.has('export')
  const stage = document.getElementById('stage')
  const make = (cls, parent, css) => { const d = document.createElement('div'); d.className = cls; if (css) d.style.cssText = css; (parent || stage).appendChild(d); return d }
  const clampP = (p) => Math.min(1, Math.max(0, p))

  const scenes = DATA.order.filter((s) => (solo ? s.id === solo : true)).map((s) => (solo ? Object.assign({}, s, { start: 0, tail: 0, enter: { type: 'cut', duration: 0 } }) : s))
  const total = solo ? (scenes[0] ? scenes[0].duration : 1) : DATA.duration

  // ---- scenes --------------------------------------------------------------
  scenes.forEach((s, i) => {
    s.slot = make('slot', stage, `z-index:${i + 1}`)
    const host = make('host', s.slot)
    const root = host.attachShadow({ mode: 'open' })
    const base = document.createElement('style')
    base.textContent = '.frame{position:absolute;inset:0;overflow:hidden}.wx{position:absolute;inset:0;width:100%;height:100%}.stamp{position:absolute;left:62px;top:206px;margin:0;padding:15px 30px 17px;background:#120d14;color:#fff6dc;border:5px solid #ffd84a;border-radius:15px;box-shadow:7px 8px 0 rgba(18,10,20,.5);font:800 58px/1 "Reel Text",sans-serif;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;rotate:-2deg}'
    root.appendChild(base)
    const src = document.querySelector(`template[data-art="${s.id}"]`)
    if (src) root.appendChild(src.content.cloneNode(true))
    s.root = root
    if (s.enter.type === 'dip') s.dip = make('dip', stage)
  })
  const inOut = ease('power3.inOut')
  const soft = ease('sine.inOut')
  function join(s, prev, t) {
    // How far this scene has arrived. 1 means fully in place.
    const p = s.enter.duration > 0 ? clampP((t - s.start) / s.enter.duration) : 1
    const st = s.slot.style
    const q = inOut(p)
    if (s.enter.type === 'crossfade') st.opacity = soft(p)
    else if (s.enter.type === 'blur') {
      // Out of focus, across, and back in: reads as a jump in time or place.
      const on = p < 1 && t >= s.start
      st.opacity = soft(clampP((p - 0.3) / 0.4))
      st.filter = on ? `blur(${((1 - soft(p)) * 34).toFixed(1)}px)` : ''
      st.transform = on ? `scale(${(1.12 - 0.12 * soft(p)).toFixed(4)})` : ''
      if (prev) { prev.slot.style.filter = on ? `blur(${(soft(p) * 34).toFixed(1)}px)` : ''; prev.slot.style.transform = on ? `scale(${(1 + 0.1 * soft(p)).toFixed(4)})` : '' }
    }
    else if (s.enter.type === 'wipe-left') st.clipPath = p < 1 ? `inset(0 0 0 ${(1 - q) * 100}%)` : ''
    else if (s.enter.type === 'wipe-up') st.clipPath = p < 1 ? `inset(${(1 - q) * 100}% 0 0 0)` : ''
    else if (s.enter.type === 'iris') st.clipPath = p < 1 ? `circle(${soft(p) * 112}% at 50% 45%)` : ''
    else if (s.enter.type === 'push') {
      st.transform = p < 1 ? `translateX(${(1 - q) * 100}%)` : ''
      if (prev) prev.slot.style.transform = p < 1 && t >= s.start ? `translateX(${-q * 100}%)` : ''
    } else if (s.enter.type === 'dip') {
      const half = s.enter.duration / 2
      const d = Math.abs(t - s.start)
      s.dip.style.opacity = d < half ? soft(1 - d / half) : 0
    }
  }

  // ---- layers and captions -------------------------------------------------
  const timed = []
  if (!solo) {
    DATA.layers.forEach((l, i) => {
      const box = make('layer', stage, `z-index:${200 + i};left:${l.x}px;top:${l.y}px;width:${l.width}px;font:${l.weight} ${l.fontSize}px/1.08 "${l.font}";text-align:${l.align};color:${l.color};opacity:${l.opacity};transform:translate(-50%,-50%) rotate(${l.rotation}deg)`)
      box.dataset.layer = l.id
      const inner = make('', box)
      if (l.kind === 'image' && l.file) { const img = new Image(); img.src = l.file; img.style.cssText = 'width:100%;display:block'; inner.appendChild(img) } else {
        const words = l.background ? make('', inner) : inner
        words.style.whiteSpace = 'pre-line'
        words.textContent = l.text
        if (l.stroke) words.style.cssText += `;-webkit-text-stroke:${l.strokeWidth * 2}px ${l.stroke};paint-order:stroke fill`
        if (l.background) words.style.cssText += `;display:inline-block;padding:.16em .4em .2em;background:${l.background}`
      }
      const tl = new Timeline(box)
      const from = { fade: { opacity: 0 }, rise: { opacity: 0, y: 80 }, pop: { opacity: 0, scale: 0.6 }, wipe: { clipPath: 'inset(0% 100% 0% 0%)' } }[l.enter]
      if (from) tl.fromTo(inner, from, Object.assign({ opacity: 1, y: 0, scale: 1, duration: 0.5, ease: l.enter === 'pop' ? 'back.out(1.7)' : 'power3.out' }, l.enter === 'wipe' ? { clipPath: 'inset(0% 0% 0% 0%)' } : {}), 0)
      timed.push({ el: box, start: l.start, end: l.start + l.duration, draw: (t) => tl.seek(t) })
    })
    DATA.captions.forEach((c) => {
      const box = make('caption', stage)
      const p = document.createElement('p')
      p.className = DATA.captionLook
      box.appendChild(p)
      const words = c.text.split(/\s+/)
      if (DATA.captionLook === 'spoken' || DATA.captionLook === 'paper') { timed.push({ el: box, start: c.start, end: c.start + c.duration, draw: spoken(p, words, c.duration, c.at) }); return }
      const spans = words.map((w, i) => { const e = document.createElement('span'); e.textContent = w; if (i) p.appendChild(document.createTextNode(' ')); p.appendChild(e); return e })
      const step = (c.duration * 0.8) / words.length
      const from = (i) => (c.at && c.at.length === words.length ? c.at[i] : i * step)
      timed.push({ el: box, start: c.start, end: c.start + c.duration, draw: (t) => {
        if (DATA.captionLook === 'words') spans.forEach((e, i) => (e.style.opacity = 0.28 + 0.72 * clampP((t - from(i)) / 0.12)))
        else p.style.opacity = clampP(t / 0.14)
        if (DATA.captionLook === 'strip' && !p.dataset.fit) {
          // Words that wrap leave the box wider than they are. Draw it in to the longest line.
          const r = document.createRange()
          r.selectNodeContents(p)
          const c = getComputedStyle(p)
          p.style.width = `${Math.ceil(r.getBoundingClientRect().width + parseFloat(c.paddingLeft) + parseFloat(c.paddingRight)) + 1}px`
          p.dataset.fit = '1'
        }
      } })
    })
  }

  /** A few words at a time, the one being said in its own colour. */
  function spoken(p, words, duration, said) {
    // “St.” and “J.” do not end a sentence.
    const bare = (w) => (/^(st|mr|mrs|ms|dr|jr|sr|prof|gen|lt|col|capt|sgt|mt|ft|no|vs|\p{L})\.$/iu.test(w) ? w.slice(0, -1) : w.replace(/["'”’»)\]]+$/, ''))
    // Longer words and the end of a phrase take longer to say.
    const weight = words.map((w) => 1.6 + w.replace(/[^\p{L}\p{N}]/gu, '').length * 0.42 + (/[.!?…]$/.test(bare(w)) ? 2.2 : /[,;:—–]$/.test(bare(w)) ? 1.1 : 0))
    const all = weight.reduce((a, b) => a + b, 0)
    let at = 0
    // Times measured on the recording come first. Without them, the length of the words has to do.
    const known = said && said.length === words.length
    const timing = words.map((w, i) => { if (known) return [said[i], i + 1 < said.length ? said[i + 1] : duration]; const from = at; at += (weight[i] / all) * duration; return [from, at] })
    // Break where the speaker breathes, then share what is left evenly, so no word is stranded.
    const parts = [[]]
    words.forEach((w, i) => { parts[parts.length - 1].push(i); if (i < words.length - 1 && /[.!?…,;:]$/.test(bare(w))) parts.push([]) })
    const size = (k) => k.reduce((n, i) => n + words[i].length + 1, -1)
    const groups = parts.flatMap((part) => {
      const share = (n) => {
        const out = [[]]
        let left = size(part)
        for (const i of part) {
          const g = out[out.length - 1]
          const goal = (left + 1) / (n - out.length + 1)
          if (g.length && out.length < n && size(g) + 1 + words[i].length / 2 > goal) { left -= size(g) + 1; out.push([i]) } else g.push(i)
        }
        return out
      }
      for (let n = 1; ; n++) { const out = share(n); if (n >= part.length || out.every((g) => g.length <= 4 && (g.length === 1 || size(g) <= 18))) return out }
    })
    let shown = -1
    let spans = []
    // Paper slips: each word is a piece of its own that is laid down when it is said. The one being said is cut from coloured paper.
    const slips = DATA.captionLook === 'paper'
    const cream = '#f4ead4'
    if (slips) p.style.cssText += ';line-height:1.42;filter:drop-shadow(3px 6px 0 rgba(12,18,30,.34))'
    const slip = (e, k) => { const r = (n) => { const v = Math.sin((k + 1) * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v) }; const cut = (n) => (r(n) * 7).toFixed(1); e.style.cssText = `display:inline-block;margin:0 .07em;padding:.02em .3em .08em;background:${cream};color:${DATA.captionColor};rotate:${((r(1) - 0.5) * 3.4).toFixed(2)}deg;translate:0 ${((r(2) - 0.5) * 7).toFixed(1)}px;clip-path:polygon(0 ${cut(3)}%,${30 + r(4) * 30}% ${cut(5)}%,100% ${cut(6)}%,${100 - r(7) * 1.6}% ${100 - r(8) * 7}%,${40 + r(9) * 30}% ${100 - r(10) * 5}%,${r(11) * 1.6}% ${100 - r(12) * 7}%)` }
    return (t) => {
      let g = groups.findIndex((k) => t < timing[k[k.length - 1]][1])
      if (g < 0) g = groups.length - 1
      if (g !== shown) {
        shown = g
        p.textContent = ''
        spans = groups[g].map((k, i) => { const e = document.createElement('span'); e.textContent = words[k]; if (i) p.appendChild(document.createTextNode(' ')); if (slips) slip(e, k); p.appendChild(e); return [e, k] })
      }
      if (slips) {
        for (const [e, k] of spans) { const u = clampP((t - timing[k][0] + 0.03) / 0.1); const on = t >= timing[k][0] && t < timing[k][1]; e.style.opacity = u > 0 ? 1 : 0; e.style.scale = (1.22 - 0.22 * u * (2 - u)).toFixed(3); e.style.background = on ? DATA.captionAccent : cream; e.style.color = on ? cream : DATA.captionColor }
        return
      }
      const pop = clampP((t - timing[groups[g][0]][0]) / 0.12)
      p.style.scale = (0.92 + 0.08 * pop * (2 - pop)).toFixed(3)
      for (const [e, k] of spans) e.style.color = t >= timing[k][0] && t < timing[k][1] ? DATA.captionAccent : ''
    }
  }

  // ---- clock ---------------------------------------------------------------
  let now = 0
  function seek(t) {
    now = Math.min(Math.max(0, t), total)
    // The final instant shows the last frame, not an empty stage.
    const at = Math.min(now, total - 0.5 / DATA.fps)
    scenes.forEach((s, i) => {
      // Starts and lengths are rounded, each for itself. A frame that falls between two scenes belongs to the later one.
      const on = at >= s.start - 5e-4 && at < s.start + s.duration + s.tail - 5e-4
      s.slot.style.display = on ? 'block' : 'none'
      if (on) {
        const l = window.RM.live.get(s.id)
        if (l) l.seek(Math.max(0, at - s.start))
      }
      if (on || s.dip) join(s, scenes[i - 1], at)
    })
    for (const c of timed) {
      const on = at >= c.start - 1e-6 && at < c.end - 1e-6
      c.el.style.display = on ? 'block' : 'none'
      if (on) c.draw(at - c.start)
    }
  }

  const boot = Promise.all([...DATA.fonts.map((f) => document.fonts.load(`${f.weight} 64px "${f.family}"`).catch(() => null)), ...Array.from(document.images).map((i) => (i.complete ? null : i.decode().catch(() => null)))]).then(() => {
    scenes.forEach((s) => window.RM.mount(s.id, s.root))
    seek(0)
  })
  window.RM.film = { seek, total, ready: boot, get time() { return now } }

  // ---- export --------------------------------------------------------------
  if (forExport) {
    // A strip under the picture spells out the frame number in black and white cells, so the
    // exporter can prove which frame it was handed before writing it.
    const cells = Array.from({ length: 16 }, (_, i) => make('', document.body, `position:fixed;left:${i * 16}px;top:${DATA.height}px;width:16px;height:16px;background:#000`))
    window.RM.film.frame = (n) => {
      seek(n / DATA.fps)
      cells.forEach((c, i) => (c.style.background = (n + 1) >> i & 1 ? '#fff' : '#000'))
      return n
    }
    return
  }

  // ---- sound ---------------------------------------------------------------
  let ac = null
  let bus = null
  let sources = []
  const buffers = new Map()
  let muted = false
  const load = (file) => {
    if (!buffers.has(file)) buffers.set(file, fetch(file).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => ac.decodeAudioData(b)).catch((e) => { window.RM.note(null, `Could not play ${file}: ${e.message}`); return null }))
    return buffers.get(file)
  }
  const clips = solo ? [] : DATA.audio
  function openSound() {
    if (ac || !clips.length) return
    ac = new AudioContext()
    bus = ac.createGain()
    const lim = ac.createDynamicsCompressor()
    lim.threshold.value = -3
    lim.ratio.value = 12
    bus.connect(lim).connect(ac.destination)
    bus.gain.value = muted ? 0 : 1
  }
  async function startSound(from, rate) {
    stopSound()
    if (!clips.length) return
    openSound()
    await ac.resume()
    const ready = await Promise.all(clips.map((c) => load(c.file)))
    if (!playing) return
    const lead = position()
    const t0 = ac.currentTime + 0.02
    clips.forEach((c, i) => {
      const buf = ready[i]
      const end = c.start + c.duration
      if (!buf || end <= lead) return
      const src = ac.createBufferSource()
      const g = ac.createGain()
      src.buffer = buf
      src.playbackRate.value = rate
      src.connect(g).connect(bus)
      const at = (t) => Math.max(t0, t0 + (t - lead) / rate)
      const level = (t) => c.volume * Math.min(1, c.fadeIn ? (t - c.start) / c.fadeIn : 1, c.fadeOut ? (end - t) / c.fadeOut : 1)
      const s = Math.max(lead, c.start)
      g.gain.setValueAtTime(Math.max(0, level(s)), at(s))
      if (c.fadeIn && c.start + c.fadeIn > s) g.gain.linearRampToValueAtTime(level(c.start + c.fadeIn), at(c.start + c.fadeIn))
      if (c.fadeOut) { const f = Math.max(s, end - c.fadeOut); g.gain.setValueAtTime(level(f), at(f)); g.gain.linearRampToValueAtTime(0, at(end)) }
      if (c.duck && c.duck.length) {
        // Straight lines between the points, the same curve that the export uses.
        const room = ac.createGain()
        const gain = (t) => { const k = c.duck.findIndex((q) => q[0] > t); if (k < 1) return k < 0 ? c.duck[c.duck.length - 1][1] : c.duck[0][1]; const [[a, x], [b, y]] = [c.duck[k - 1], c.duck[k]]; return x + ((y - x) * (t - a)) / Math.max(1e-6, b - a) }
        room.gain.setValueAtTime(gain(s), at(s))
        for (const [t, v] of c.duck) if (t > s) room.gain.linearRampToValueAtTime(v, at(t))
        g.disconnect()
        g.connect(room).connect(bus)
      }
      src.start(at(s), c.offset + (s - c.start), end - s)
      sources.push(src)
    })
  }
  function stopSound() {
    for (const s of sources) try { s.stop() } catch { /* already ended */ }
    sources = []
  }

  // ---- playback and the studio window ---------------------------------------
  let playing = false
  let rate = 1
  let t0 = 0
  let base = 0
  let until = null
  const position = () => (playing ? base + ((performance.now() - t0) / 1000) * rate : now)
  const send = (m) => window.parent !== window && window.parent.postMessage(Object.assign({ rm: 1 }, m), '*')
  function play(limit) {
    until = limit == null ? total : Math.min(limit, total)
    if (now >= until - 0.02) seek(limit == null ? 0 : Math.max(0, now - 0.02))
    base = now
    t0 = performance.now()
    playing = true
    startSound(now, rate)
    requestAnimationFrame(loop)
    send({ type: 'time', t: now, playing })
  }
  function pause() {
    if (!playing) return
    playing = false
    stopSound()
    send({ type: 'time', t: now, playing })
  }
  // Some page engines give an embedded page only half the screen's frames. The window around it gets all of them,
  // so it sets the beat, and the film falls back to its own when nobody does.
  let beat = -1e9
  function step() {
    if (!playing) return
    const t = position()
    if (t >= until) { seek(until === total ? total : until - 0.5 / DATA.fps); pause(); return }
    seek(t)
    send({ type: 'time', t: now, playing })
  }
  function loop() {
    if (!playing) return
    if (performance.now() - beat > 100) step()
    requestAnimationFrame(loop)
  }
  function elements(sceneId) {
    const list = sceneId ? window.RM.elements(sceneId) : []
    document.querySelectorAll('[data-layer]').forEach((l) => {
      const r = l.getBoundingClientRect()
      if (r.width) list.push({ id: `layer:${l.dataset.layer}`, x: r.x, y: r.y, w: r.width, h: r.height, text: null })
    })
    send({ type: 'elements', sceneId, list })
  }
  window.addEventListener('rm-error', (e) => send({ type: 'error', error: e.detail }))
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !e.data || e.data.rm !== 1) return
    const m = e.data
    if (m.type === 'beat') { beat = performance.now(); step() }
    else if (m.type === 'play') { rate = m.rate || 1; play(typeof m.until === 'number' ? m.until : null) }
    else if (m.type === 'pause') pause()
    else if (m.type === 'seek' && Number.isFinite(m.t)) {
      const was = playing
      if (was) { playing = false; stopSound() }
      seek(m.t)
      send({ type: 'time', t: now, playing: false })
      if (was && m.keep) play(null)
    } else if (m.type === 'mute') { muted = !!m.muted; if (bus) bus.gain.value = muted ? 0 : 1 }
    else if (m.type === 'override') { window.RM.override(m.sceneId, m.id, m.value); seek(now); elements(m.sceneId) }
    else if (m.type === 'layer') { const l = document.querySelector(`[data-layer="${CSS.escape(m.id)}"]`); if (l) Object.assign(l.style, m.style) }
    else if (m.type === 'elements') elements(m.sceneId)
  })
  boot.then(() => send({ type: 'ready', duration: total, errors: window.RM.errors }))
})()
