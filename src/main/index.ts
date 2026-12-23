import { app, BrowserWindow, dialog, Menu, session } from 'electron'
import path from 'node:path'
import { claude } from './claude'
import { settings, writeLog } from './env'
import { cancelExport, isExporting } from './exporter'
import { wire } from './ipc'
import { stopAll } from './production'
import { closeChecks } from './checks'
import { handleScheme, registerScheme } from './protocol'
import { isMoving, stopMoving } from './storage'
import { isBusy } from './store'
import { runWorker } from './worker'
import { DATA_NAME, NAME } from '../shared/brand'

if (process.env.REEL_USER_DATA) app.setPath('userData', process.env.REEL_USER_DATA)
// Settings and saved films stay where they have always been, whatever the product is called.
app.setName(DATA_NAME)
registerScheme()
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

const job = app.commandLine.getSwitchValue('draw-frames')
if (job) runWorker(job)
else if (!app.requestSingleInstanceLock()) app.quit()
else start()

function start() {
  let win: BrowserWindow | null = null
  const dev = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL
  const home = dev ? `${dev}/` : 'reel://app/index.html'
  const trusted = (url: string) => (dev ? url.startsWith(`${dev}/`) : url.startsWith('reel://app/'))

  app.on('web-contents-created', (_e, wc) => {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.on('will-navigate', (e) => { if (e.url !== wc.getURL()) e.preventDefault() })
    wc.on('will-attach-webview', (e) => e.preventDefault())
  })
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.whenReady().then(() => {
    handleScheme()
    session.defaultSession.setPermissionRequestHandler((_wc, _p, done) => done(false))
    session.defaultSession.setPermissionCheckHandler(() => false)
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
    win = new BrowserWindow({
      width: 1440, height: 900, minWidth: 1080, minHeight: 680, show: false, backgroundColor: '#17191b', title: NAME, icon: path.join(import.meta.dirname, '../renderer/icon.png'),
      webPreferences: { preload: path.join(import.meta.dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, spellcheck: true }
    })
    wire(win, trusted)
    // Automatic checks on a real screen must not take the keyboard away from the person using it.
    win.once('ready-to-show', () => { if (process.env.REEL_QUIET) win?.showInactive(); else win?.show() })
    win.webContents.on('render-process-gone', (_e, d) => { writeLog(`Window stopped: ${d.reason}`); if (d.reason !== 'clean-exit') win?.webContents.reload() })
    let sure = false
    win.on('close', (e) => {
      if (sure || !(isBusy() || isExporting() || isMoving())) return
      e.preventDefault()
      const what = isMoving() ? 'Your films are still being moved.' : isExporting() ? 'An export is still running.' : 'Claude is still drawing.'
      if (dialog.showMessageBoxSync(win!, { type: 'question', message: `${what} Quit anyway?`, detail: isMoving() ? 'They stay in the old folder if you quit now.' : 'Finished scenes are saved. You can continue later.', buttons: ['Keep working', 'Quit'], defaultId: 0, cancelId: 0 }) === 1) { sure = true; win!.close() }
    })
    win.on('closed', () => { win = null; app.quit() })
    void win.loadURL(home)
    void claude.check().then((s) => win?.webContents.send('studio-event', 'claude.status', s))
    settings()
  })
  app.on('before-quit', () => { stopMoving(); stopAll(); cancelExport(); closeChecks() })
  app.on('window-all-closed', () => app.quit())
}
