import { BrowserWindow, type NativeImage } from 'electron'

/**
 * Draws exact frames of a film in a hidden, sandboxed window. Every frame carries its own number in
 * a strip under the picture, and a frame is only handed over once that number matches.
 */
export class FrameSource {
  private win: BrowserWindow
  private want = -1
  private give: ((img: NativeImage) => void) | null = null
  readonly errors: string[] = []

  constructor(private w: number, private h: number) {
    this.win = new BrowserWindow({
      show: false, width: w, height: h + 16, useContentSize: true, frame: false, enableLargerThanScreen: true, backgroundColor: '#000000',
      webPreferences: { offscreen: { deviceScaleFactor: 1 } as never, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: false, spellcheck: false }
    })
    // New windows are cut down to the size of the screen. Resizing afterwards is not.
    this.win.setContentSize(w, h + 16)
    const wc = this.win.webContents
    wc.setFrameRate(120)
    wc.setAudioMuted(true)
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.on('will-navigate', (e) => e.preventDefault())
    wc.on('console-message', (e) => { if (e.level === 'error') this.errors.push(e.message.slice(0, 300)) })
    wc.on('paint', (_e, _dirty, img) => {
      if (!this.give || this.read(img) !== this.want) return
      const g = this.give
      this.give = null
      g(img)
    })
  }
  private read(img: NativeImage): number {
    const s = img.getSize()
    if (s.width < 256 || s.height < this.h + 16) return -1
    const px = img.crop({ x: 0, y: this.h, width: 256, height: 16 }).toBitmap()
    let n = 0
    for (let i = 0; i < 16; i++) if (px[(8 * 256 + i * 16 + 8) * 4 + 1] > 127) n |= 1 << i
    return n - 1
  }
  async open(url: string): Promise<{ errors: { sceneId: string | null; message: string }[]; built: Record<string, { natural: number; authored: number }>; total: number }> {
    this.errors.length = 0
    await this.win.loadURL(url)
    return this.win.webContents.executeJavaScript('RM.film.ready.then(() => ({ errors: RM.errors, built: RM.built, total: RM.film.total }))')
  }
  eval<T>(code: string): Promise<T> {
    return this.win.webContents.executeJavaScript(code)
  }
  async grab(n: number): Promise<NativeImage> {
    this.want = n
    const got = new Promise<NativeImage>((resolve) => (this.give = resolve))
    await this.win.webContents.executeJavaScript(`RM.film.frame(${n})`)
    const nudge = setInterval(() => this.win.isDestroyed() || this.win.webContents.invalidate(), 120)
    let timer: NodeJS.Timeout | undefined
    try {
      const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`Frame ${n} was not drawn in time`)), 15000)))
      const img = await Promise.race([got, late])
      return img.crop({ x: 0, y: 0, width: this.w, height: this.h })
    } finally {
      clearInterval(nudge)
      clearTimeout(timer)
    }
  }
  close() {
    if (!this.win.isDestroyed()) this.win.destroy()
  }
}
