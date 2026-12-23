// Draws the app icon at every size the desktop asks for, from icon.svg.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'
const root = path.join(import.meta.dirname, '..')
const svg = fs.readFileSync(path.join(root, 'src/renderer/public/icon.svg')).toString('base64')
const b = await chromium.launch({ channel: 'chrome' })
const page = await b.newPage()
fs.mkdirSync(path.join(root, 'build/icons'), { recursive: true })
for (const n of [16, 32, 48, 64, 128, 256, 512]) {
  await page.setViewportSize({ width: n, height: n })
  await page.setContent(`<style>*{margin:0}img{display:block;width:${n}px;height:${n}px}</style><img src="data:image/svg+xml;base64,${svg}">`)
  await page.screenshot({ path: path.join(root, `build/icons/${n}x${n}.png`), omitBackground: true })
}
await b.close()
fs.copyFileSync(path.join(root, 'build/icons/512x512.png'), path.join(root, 'build/icon.png'))
fs.copyFileSync(path.join(root, 'build/icons/256x256.png'), path.join(root, 'src/renderer/public/icon.png'))
