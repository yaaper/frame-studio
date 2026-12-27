// Drives the real studio window through the system's own WebDriver: finds things by role and name, clicks, types and looks.
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'

type Step = { css: string } | { role: string; name?: Match; exact?: boolean } | { text: Match } | { title: string } | { nth: number } | { has?: Step[]; hasText?: Match }
type Match = { is: string } | { re: string; flags: string }
const match = (m: string | RegExp): Match => (typeof m === 'string' ? { is: m } : { re: m.source, flags: m.flags })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const freePort = () => new Promise<number>((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as net.AddressInfo; s.close(() => ok(port)) }) })

/** Runs inside the page. Finds elements the way a person names them: by role, label and words. */
const FIND = `(steps) => {
  const ROLES = { button: 'button,[role=button],input[type=button],input[type=submit]', radio: 'input[type=radio],[role=radio]', textbox: 'input:not([type]),input[type=text],input[type=search],textarea,[role=textbox]', combobox: 'select,[role=combobox]', dialog: 'dialog[open],[role=dialog]', heading: 'h1,h2,h3,h4,h5,h6,[role=heading]', navigation: 'nav,[role=navigation]' }
  const tidy = (s) => (s || '').replace(/\\s+/g, ' ').trim()
  const fits = (s, m, exact) => 're' in m ? new RegExp(m.re, m.flags).test(s) : exact ? s === m.is : s.toLowerCase().includes(m.is.toLowerCase())
  const seen = (e) => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none') return false } return getComputedStyle(e).visibility !== 'hidden' && !e.closest('[aria-hidden=true]') }
  const said = (e) => { let t = ''; for (const n of e.childNodes) { if (n.nodeType === 3) t += n.data; else if (n.nodeType === 1 && !n.matches('[aria-hidden=true],input,select,textarea')) t += n.matches('svg') ? '' : ' ' + (n.getAttribute('aria-label') || n.getAttribute('alt') || said(n)) + ' ' } return t }
  const nameOf = (e) => { const by = e.getAttribute('aria-labelledby'); if (by) return tidy(by.split(/\\s+/).map((i) => document.getElementById(i)?.textContent).join(' ')); const l = e.getAttribute('aria-label'); if (l) return tidy(l); if (e.labels?.length) return tidy([...e.labels].map(said).join(' ')); return tidy(said(e)) || tidy(e.getAttribute('title')) || tidy(e.getAttribute('placeholder')) }
  const walk = (steps, from) => {
    let at = from
    for (const s of steps) {
      if ('css' in s) at = [...new Set(at.flatMap((r) => [...r.querySelectorAll(s.css)]))]
      else if ('role' in s) at = [...new Set(at.flatMap((r) => [...r.querySelectorAll(ROLES[s.role] || '[role=' + s.role + ']')]))].filter((e) => seen(e) && (!s.name || fits(nameOf(e), s.name, s.exact)))
      else if ('text' in s) at = at.flatMap((r) => [...r.querySelectorAll('*')]).filter((e) => fits(tidy(e.textContent), s.text) && ![...e.children].some((c) => fits(tidy(c.textContent), s.text)))
      else if ('title' in s) at = at.flatMap((r) => [...r.querySelectorAll('[title]')]).filter((e) => e.title.toLowerCase().includes(s.title.toLowerCase()))
      else if ('nth' in s) { const e = at[s.nth < 0 ? at.length + s.nth : s.nth]; at = e ? [e] : [] }
      else at = at.filter((e) => (!s.hasText || fits(tidy(e.textContent), s.hasText)) && (!s.has || walk(s.has, [e]).length > 0))
    }
    return at
  }
  return walk(steps, [document])
}`
const SEEN = `(e) => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' }`
const KEYS: Record<string, string> = { Enter: '\uE007', Escape: '\uE00C', Space: ' ', ArrowLeft: '\uE012', ArrowUp: '\uE013', ArrowRight: '\uE014', ArrowDown: '\uE015', Home: '\uE011', End: '\uE010', Tab: '\uE004', Delete: '\uE017', Backspace: '\uE003', Control: '\uE009', Shift: '\uE008', Alt: '\uE00A' }

export class Page {
  private line: Promise<unknown> = Promise.resolve()
  private patience = 8000
  private held = false
  private spot = { x: 0, y: 0 }
  private base: string
  constructor(base: string) { this.base = base }
  setDefaultTimeout(ms: number) { this.patience = ms }
  get timeout() { return this.patience }
  async send(method: string, path: string, body?: object): Promise<any> {
    const r = await fetch(this.base + path, { method, body: body ? JSON.stringify(body) : undefined })
    const j = await r.json() as { value: any }
    if (!r.ok) throw new Error(`${j.value?.error ?? r.status}: ${j.value?.message ?? ''}`)
    return j.value
  }
  /** One thing at a time, because the driver has one place where it is. */
  turn<T>(fn: () => Promise<T>): Promise<T> { const n = this.line.then(fn, fn); this.line = n.catch(() => {}); return n }
  async script(code: string, args: unknown[]): Promise<any> {
    const r = await this.send('POST', '/execute/async', { script: `const done = arguments[arguments.length - 1], a = JSON.parse(arguments[0]); (async () => (${code})(...a))().then((v) => done(JSON.stringify({ v })), (e) => done(JSON.stringify({ e: String(e && e.message || e) })))`, args: [JSON.stringify(args)] })
    const { v, e } = JSON.parse(r)
    if (e !== undefined) throw new Error(e)
    return v
  }
  /** A script that takes long is left running and asked for later, so other things can happen meanwhile. */
  async evaluate<A, T>(fn: ((a: A) => T) | string, arg?: A): Promise<Awaited<T>> {
    const args = arg === undefined ? [] : [arg]
    const first = await this.turn(() => this.script(`async (...a) => { const w = window; const all = w.__going ??= new Map(); const id = (w.__no = (w.__no ?? 0) + 1); const p = (async () => (${String(fn)})(...a))().then((v) => ({ v: v === undefined ? null : v }), (e) => ({ e: String(e && e.message || e) })); const r = await Promise.race([p, new Promise((ok) => setTimeout(ok, 120))]); if (r) return r; p.then((r) => all.set(id, r)); return { id } }`, args))
    let r = first as { v?: unknown; e?: string; id?: number }
    while (r.id !== undefined) { const { id } = r; await sleep(40); r = (await this.turn(() => this.script('(id) => { const r = window.__going.get(id); window.__going.delete(id); return r ?? { id } }', [id]))) }
    if (r.e !== undefined) throw new Error(r.e)
    return r.v as Awaited<T>
  }
  /** The film inside the window. It is asked through the driver, because the window itself cannot look inside. */
  film = {
    evaluate: <A, T>(fn: (a: A) => T, arg?: A): Promise<Awaited<T>> => this.turn(async () => {
      const list = await this.send('POST', '/elements', { using: 'css selector', value: '.screen iframe[data-on]' })
      const el = list.at(-1) ?? (await this.send('POST', '/elements', { using: 'css selector', value: '.screen iframe' })).at(-1)
      if (!el) throw new Error('There is no film on screen')
      // Going into the film takes the keyboard along, which no person can do. It is given back afterwards,
      // also when the film was swapped for a newer one in the meantime.
      await this.script('() => { window.__held = document.activeElement }', [])
      await this.send('POST', '/frame', { id: el })
      try { return await this.script(String(fn), arg === undefined ? [] : [arg]) } finally {
        await this.send('POST', '/frame', { id: null })
        await this.script(`() => { const e = window.__held; if (document.activeElement?.tagName === 'IFRAME') document.activeElement.blur(); window.focus(); if (e?.isConnected && e !== document.body && e !== document.activeElement && e.tagName !== 'IFRAME') e.focus({ preventScroll: true }) }`, [])
      }
    })
  }
  waitForTimeout = sleep
  async waitForFunction<A>(fn: ((a: A) => unknown) | string, arg?: A | null, opt: { timeout?: number } = {}) {
    const end = Date.now() + (opt.timeout ?? 30000)
    for (;;) { if (await this.evaluate(fn as never, arg ?? undefined)) return; if (Date.now() > end) throw new Error(`Never became true: ${String(fn).slice(0, 160)}`); await sleep(60) }
  }
  locator(css: string, f?: { hasText?: string | RegExp }) { return new Locator(this, [{ css }, ...(f?.hasText != null ? [{ hasText: match(f.hasText) }] : [])]) }
  getByRole(role: string, o: { name?: string | RegExp; exact?: boolean } = {}) { return new Locator(this, []).getByRole(role, o) }
  getByText(t: string | RegExp) { return new Locator(this, [{ text: match(t) }]) }
  getByTitle(title: string) { return new Locator(this, [{ title }]) }
  private act(actions: object[]) { return this.turn(() => this.send('POST', '/actions', { actions })) }
  private pointer(steps: object[]) { return this.act([{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: steps }]) }
  private to = (x: number, y: number, duration = 0) => ({ type: 'pointerMove', duration, x: Math.round(x), y: Math.round(y), origin: 'viewport' })
  mouse = {
    move: async (x: number, y: number, o: { steps?: number } = {}) => {
      const n = o.steps ?? 1; const from = this.spot
      for (let i = 1; i <= n; i++) await this.pointer([this.to(from.x + ((x - from.x) * i) / n, from.y + ((y - from.y) * i) / n)])
      this.spot = { x, y }
    },
    down: async () => { this.held = true; await this.pointer([{ type: 'pointerDown', button: 0 }]) },
    up: async () => { this.held = false; await this.pointer([{ type: 'pointerUp', button: 0 }]) },
    click: async (x: number, y: number) => { this.spot = { x, y }; await this.pointer([this.to(x, y), { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]) },
    twice: async (x: number, y: number) => { this.spot = { x, y }; const c = [{ type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]; await this.pointer([this.to(x, y), ...c, ...c]) },
    wheel: (deltaX: number, deltaY: number) => this.act([{ type: 'wheel', id: 'wheel', actions: [{ type: 'scroll', x: Math.round(this.spot.x), y: Math.round(this.spot.y), deltaX, deltaY, duration: 0, origin: 'viewport' }] }])
  }
  keyboard = {
    press: (combo: string) => {
      const keys = (combo === '+' ? ['+'] : combo.split('+')).map((k) => KEYS[k] ?? k)
      return this.act([{ type: 'key', id: 'keys', actions: [...keys.map((value) => ({ type: 'keyDown', value })), ...keys.reverse().map((value) => ({ type: 'keyUp', value }))] }])
    }
  }
  async picture(file: string) { const png = await this.turn(() => this.send('GET', '/screenshot')); fs.writeFileSync(file, Buffer.from(png, 'base64')); return file }
  /** Makes the inside of the window exactly this large. */
  async resize(width: number, height: number) {
    for (let k = 0; k < 6; k++) {
      const [w, h] = await this.evaluate(() => [innerWidth, innerHeight])
      if (w === width && h === height) return
      const r = await this.turn(() => this.send('GET', '/window/rect'))
      await this.turn(() => this.send('POST', '/window/rect', { x: 0, y: 0, width: r.width + width - w, height: r.height + height - h }))
      await sleep(200)
    }
  }
}
type Wait = { timeout?: number; force?: boolean }
export class Locator {
  private page: Page
  private steps: Step[]
  constructor(page: Page, steps: Step[]) { this.page = page; this.steps = steps }
  private with(...s: Step[]) { return new Locator(this.page, [...this.steps, ...s]) }
  private told() { return JSON.stringify(this.steps) }
  locator(css: string, f?: { hasText?: string | RegExp }) { return this.with({ css }, ...(f?.hasText != null ? [{ hasText: match(f.hasText) }] : [])) }
  getByRole(role: string, o: { name?: string | RegExp; exact?: boolean } = {}) { return this.with({ role, name: o.name == null ? undefined : match(o.name), exact: o.exact }) }
  getByTitle(title: string) { return this.with({ title }) }
  filter(o: { has?: Locator; hasText?: string | RegExp }) { return this.with({ has: o.has?.steps, hasText: o.hasText == null ? undefined : match(o.hasText) }) }
  nth(nth: number) { return this.with({ nth }) }
  first() { return this.nth(0) }
  last() { return this.nth(-1) }
  /** Runs a function on what was found, right now. */
  private run<T>(body: string, ...a: unknown[]): Promise<T> { return this.page.evaluate(`([steps, ...a]) => { const all = (${FIND})(steps); const seen = ${SEEN}; return (${body})(all, seen, ...a) }`, [this.steps, ...a] as never) as Promise<T> }
  private async until<T>(body: string, a: unknown[] = [], ms = this.page.timeout): Promise<T> {
    const end = Date.now() + ms
    for (;;) { const r = await this.run<{ ok: T } | { no: string }>(body, ...a); if (r && 'ok' in r) return r.ok; if (Date.now() > end) throw new Error(`${(r as { no: string })?.no ?? 'not found'}: ${this.told()}`); await sleep(50) }
  }
  count() { return this.run<number>('(all) => all.length') }
  waitFor(o: { timeout?: number } = {}) { return this.until<void>('(all, seen) => all.some(seen) ? { ok: null } : { no: "never appeared" }', [], o.timeout) }
  isVisible() { return this.run<boolean>('(all, seen) => seen(all[0])') }
  boundingBox() { return this.until<{ x: number; y: number; width: number; height: number }>('(all) => { const e = all[0]; if (!e) return { no: "not found" }; const r = e.getBoundingClientRect(); return { ok: { x: r.x, y: r.y, width: r.width, height: r.height } } }') }
  private read<T>(what: string) { return this.until<T>(`(all) => all[0] ? { ok: ((e) => ${what})(all[0]) } : { no: "not found" }`) }
  innerText() { return this.read<string>('e.innerText') }
  inputValue() { return this.read<string>('e.value') }
  isChecked() { return this.read<boolean>('"checked" in e ? e.checked : e.getAttribute("aria-checked") === "true"') }
  isDisabled() { return this.read<boolean>('!!e.disabled || !!e.closest("fieldset[disabled]") || e.getAttribute("aria-disabled") === "true"') }
  getAttribute(n: string) { return this.read<string | null>(`e.getAttribute(${JSON.stringify(n)})`) }
  evaluate<T, A>(fn: (e: any, a: A) => T, arg?: A): Promise<Awaited<T>> { return this.until(`async (all, seen, a) => all[0] ? { ok: await (${String(fn)})(all[0], a) } : { no: "not found" }`, [arg]) }
  focus() { return this.read<void>('(e.focus(), null)') }
  blur() { return this.read<void>('(e.blur(), null)') }
  /** Where to press: in sight, standing still, switched on, and not covered by something else. */
  private async point(o: Wait = {}) {
    if (o.force) return this.until<[number, number]>('(all) => { const e = all[0]; if (!e) return { no: "not found" }; e.scrollIntoView({ block: "nearest", inline: "nearest" }); const r = e.getBoundingClientRect(); return { ok: [r.x + r.width / 2, r.y + r.height / 2] } }', [], o.timeout)
    return this.until<[number, number]>(`async (all, seen) => {
      const e = all[0]; if (!seen(e)) return { no: 'not on screen' }
      if (e.disabled) return { no: 'switched off' }
      const b = e.getBoundingClientRect(); if (b.x < 0 || b.y < 0 || b.right > innerWidth || b.bottom > innerHeight) e.scrollIntoView({ block: 'center', inline: 'center' })
      const one = e.getBoundingClientRect(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const r = e.getBoundingClientRect()
      if (Math.abs(one.x - r.x) + Math.abs(one.y - r.y) + Math.abs(one.width - r.width) > 0.5) return { no: 'still moving' }
      const x = (Math.max(0, r.x) + Math.min(innerWidth, r.right)) / 2, y = (Math.max(0, r.y) + Math.min(innerHeight, r.bottom)) / 2
      const hit = document.elementFromPoint(x, y); const label = hit?.closest('label')
      return hit && (e.contains(hit) || label?.control === e || [...(e.labels || [])].some((l) => l.contains(hit))) ? { ok: [x, y] } : (e.scrollIntoView({ block: 'center', inline: 'nearest' }), { no: 'covered by ' + (hit?.outerHTML.slice(0, 120) ?? 'nothing') })
    }`, [], o.timeout)
  }
  async click(o: Wait = {}) { const [x, y] = await this.point(o); await this.page.mouse.click(x, y) }
  async dblclick(o: Wait = {}) { const [x, y] = await this.point(o); await this.page.mouse.twice(x, y) }
  async hover(o: Wait = {}) { const [x, y] = await this.point(o); await this.page.mouse.move(x, y) }
  async press(key: string) { await this.focus(); await this.page.keyboard.press(key) }
  fill(text: string) { return this.until<void>(`(all, seen, text) => { const e = all[0]; if (!seen(e) || e.disabled) return { no: 'cannot be written in' }; e.focus(); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, text); e.dispatchEvent(new Event('input', { bubbles: true })); return { ok: null } }`, [text]) }
  selectOption(value: string) { return this.until<void>(`(all, seen, value) => { const e = all[0]; if (!seen(e) || e.disabled || ![...e.options].some((o) => o.value === value)) return { no: 'has no such choice' }; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, value); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return { ok: null } }`, [value]) }
  /** The system's own dragging cannot be driven from outside, so the page is sent the same events it would send. */
  async dragTo(to: Locator, o: { targetPosition?: { x: number; y: number } } = {}) {
    await this.page.evaluate(`async ([a, b, p]) => { const find = ${FIND}; const e = find(a)[0], t = find(b)[0]; const d = new DataTransfer(); const s = e.getBoundingClientRect(), r = t.getBoundingClientRect(); const x = r.x + (p ? p.x : r.width / 2), y = r.y + (p ? p.y : r.height / 2)
      const go = (n, on, x, y) => on.dispatchEvent(new DragEvent(n, { bubbles: true, cancelable: true, dataTransfer: d, clientX: x, clientY: y })); const rest = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      go('dragstart', e, s.x + s.width / 2, s.y + s.height / 2); await rest(); for (let i = 0; i < 3; i++) { go('dragover', document.elementFromPoint(x, y), x, y); await rest() } go('drop', document.elementFromPoint(x, y), x, y); go('dragend', e, x, y) }`, [this.steps, to.steps, o.targetPosition ?? null] as never)
  }
}

const driver = () => process.env.REEL_DRIVER ?? 'WebKitWebDriver'
export interface App { close(): Promise<void>; kill(): void; pid(): number }
/** Opens the studio and connects to its window. */
export async function open(program: string, env: Record<string, string>): Promise<{ app: App; page: Page; errors: string[] }> {
  const port = await freePort()
  const d: ChildProcess = spawn(driver(), [`--port=${port}`], { env: { ...env, TAURI_WEBVIEW_AUTOMATION: 'true' }, stdio: ['ignore', 'ignore', process.env.REEL_SAY ? 'inherit' : 'ignore'], detached: true })
  const over = new Promise<never>((_, no) => d.once('error', () => no(new Error('Tests need the page driver: sudo apt install webkit2gtk-driver, or set REEL_DRIVER'))))
  over.catch(() => {})
  const stop = () => { try { process.kill(-d.pid!, 'SIGKILL') } catch { /* gone */ } }
  process.setMaxListeners(60)
  process.on('exit', stop)
  const root = `http://127.0.0.1:${port}`
  await Promise.race([over, (async () => { for (let i = 0; i < 100; i++) { try { await fetch(`${root}/status`); return } catch { await sleep(50) } } throw new Error('The page driver did not start') })()])
  // A studio that never opens its window says so after a while, and does not hold up everything.
  const r = await fetch(`${root}/session`, { method: 'POST', signal: AbortSignal.timeout(45000), body: JSON.stringify({ capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: program, args: [] } } } }) }).catch((e) => { stop(); throw new Error(`The studio did not open its window: ${(e as Error).message}`) })
  const { value } = await r.json() as { value: { sessionId: string; error?: string; message?: string } }
  if (!value.sessionId) { stop(); throw new Error(`The studio did not open. ${value.error}: ${value.message}`) }
  const page = new Page(`${root}/session/${value.sessionId}`)
  await page.turn(() => page.send('POST', '/timeouts', { script: 120000 }))
  await page.waitForFunction(() => 'studio' in window)
  await page.evaluate(() => { const w = window as any; w.__errors = []; addEventListener('error', (e) => { if (!/^ResizeObserver loop/.test(e.message)) w.__errors.push(e.message) }); addEventListener('unhandledrejection', (e) => w.__errors.push(String(e.reason))); const old = console.error; console.error = (...a) => { w.__errors.push(a.map(String).join(' ')); old(...a) } })
  const errors: string[] = []
  const collect = () => page.evaluate(() => (window as any).__errors.splice(0) as string[]).then((l) => void errors.push(...l), () => {})
  const watch = setInterval(() => void collect(), 700)
  watch.unref()
  const pid = () => Number(fs.readFileSync(`/proc/${d.pid}/task/${d.pid}/children`, 'utf8').trim().split(/\s+/)[0])
  return {
    page, errors,
    app: {
      pid, kill: () => { clearInterval(watch); process.kill(pid(), 'SIGKILL') },
      close: async () => { clearInterval(watch); await Promise.race([page.send('DELETE', ''), sleep(3000)]).catch(() => {}); stop() }
    }
  }
}
