// Pictures of every screen, for looking at. node test/shots.ts <empty folder> [names] [widthxheight]
import fs from 'node:fs'
import path from 'node:path'
import { launch, root, shoot } from './app.ts'
const [home, only, size = '1440x900'] = process.argv.slice(2)
const want = (...n: string[]) => !only || only === 'all' || n.some((x) => only.split(',').includes(x))
const [w, h] = size.split('x').map(Number)
const films = path.join(home, 'videos/Projects')
fs.mkdirSync(films, { recursive: true }); fs.mkdirSync(path.join(home, 'data'), { recursive: true }); fs.mkdirSync(path.join(home, 'shots'), { recursive: true })
for (const d of fs.readdirSync(path.join(root, 'examples'))) { const from = path.join(root, 'examples', d); if (!fs.statSync(from).isDirectory()) continue; const to = path.join(films, JSON.parse(fs.readFileSync(path.join(from, 'project.json'), 'utf8')).id); if (!fs.existsSync(to)) fs.cpSync(from, to, { recursive: true }) }
fs.writeFileSync(path.join(home, 'data/settings.json'), JSON.stringify({ claudePath: path.join(root, 'test/fake-claude.mjs') }))
const { app, page, errors } = await launch(home)
page.setDefaultTimeout(6000)
await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(s[0], s[1]), [w, h])
await page.waitForTimeout(1500)
const shot = async (n: string) => { await shoot(app, page, path.join(home, 'shots', `${n}-${w}.png`)) }
const nav = (n: string) => page.getByRole('navigation').getByRole('button', { name: n }).click()
if (want('home')) { await shot('home') }
if (want('new')) { await page.getByRole('button', { name: 'More settings' }).click(); await page.waitForTimeout(700); await shot('new') }
for (const [n, label] of [['looks', 'Looks'], ['projects', 'Projects'], ['library', 'Library'], ['settings', 'Settings']]) if (want(n)) { await nav(label); await page.waitForTimeout(900); await shot(n) }
if (want('strip', 'desk', 'editor', 'export', 'glide')) {
  await nav('Projects'); await page.locator('.card', { hasText: 'Kindness' }).locator('.card-hit').click()
  await page.locator('.screen iframe[data-on]').waitFor(); await page.waitForTimeout(3500)
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700)
  if (want('strip')) { await shot('strip'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); await shot('strip-moving'); await page.waitForTimeout(500) }
  if (want('desk')) { await page.getByRole('radio', { name: 'Storyboard' }).click(); await page.waitForTimeout(900); await page.locator('.scene-card').nth(3).hover(); await page.waitForTimeout(300); await shot('desk'); await page.getByRole('radio', { name: 'Filmstrip' }).click(); await page.waitForTimeout(700) }
  if (want('editor', 'glide')) {
    await page.getByRole('radio', { name: 'Editor' }).click(); await page.waitForTimeout(140); if (want('glide')) await shot('glide'); await page.waitForTimeout(1500); await shot('editor')
    for (const t of ['Scenes', 'Layers', 'Audio', 'Assets']) { await page.getByRole('tab', { name: t }).click(); await page.waitForTimeout(400); await shot(`tab-${t.toLowerCase()}`) }
    await page.locator('.box').last().click({ force: true }).catch(() => {}); await page.waitForTimeout(500); await page.getByRole('button', { name: 'Direct', exact: true }).click(); await page.waitForTimeout(500); await shot('element')
    await page.locator('.clip[data-tone="narration"], .clip[data-tone="music"]').first().click(); await page.waitForTimeout(400); await shot('audio')
  }
  if (want('export')) { await page.keyboard.press('Control+e'); await page.waitForTimeout(500); await shot('export') }
}
console.log('errors', errors)
await app.close()
