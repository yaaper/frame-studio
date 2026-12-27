// Pictures of every screen, for looking at. node test/shots.ts <empty folder> [names] [widthxheight] [film] [light or dark]
// names: films, new, looks, library, results, settings, check, point, script, cutting, studio, export, or all. film: tall (made up, with a voice), wide (long, with chapters), or a part of the name of one of the examples.
import fs from 'node:fs'
import path from 'node:path'
import { launch, root, shoot } from './app.ts'
import { plantResults, plantStory } from './stories.ts'
const [home, only, size = '1440x900', film = 'tall', theme = 'light'] = process.argv.slice(2)
const want = (...n: string[]) => !only || only === 'all' || n.some((x) => only.split(',').includes(x))
const [w, h] = size.split('x').map(Number)
const films = path.join(home, 'videos/Projects')
fs.mkdirSync(films, { recursive: true }); fs.mkdirSync(path.join(home, 'data'), { recursive: true }); fs.mkdirSync(path.join(home, 'shots'), { recursive: true })
if (!fs.existsSync(path.join(films, 'short-story'))) {
  for (const d of fs.readdirSync(path.join(root, 'examples'))) { const from = path.join(root, 'examples', d); if (!fs.statSync(from).isDirectory()) continue; const to = path.join(films, JSON.parse(fs.readFileSync(path.join(from, 'project.json'), 'utf8')).id); if (!fs.existsSync(to)) fs.cpSync(from, to, { recursive: true }) }
  plantStory(home); plantStory(home, { wide: true })
}
fs.writeFileSync(path.join(home, 'data/settings.json'), JSON.stringify({ claudePath: path.join(root, 'test/fake-claude.mjs'), theme }))
plantResults(home)
const { app, page, errors } = await launch(home)
page.setDefaultTimeout(6000)
await page.resize(w, h)
await page.waitForTimeout(1500)
const shot = async (n: string) => { await shoot(page, path.join(home, 'shots', `${n}-${film}-${w}-${theme}.png`)) }
const nav = (n: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: n, exact: true }).click()
const part = async (n: string, fn: () => Promise<void>) => { try { await fn() } catch (e) { console.log(`${n}: ${(e as Error).message.slice(0, 300)}`); await shot(`${n}-stuck`) } }
if (want('films')) await part('films', async () => { await shot('films') })
for (const [n, label] of [['new', 'New film'], ['looks', 'Looks'], ['library', 'Library'], ['results', 'Results'], ['settings', 'Settings']]) if (want(n)) await part(n, async () => { await nav(label); await page.waitForTimeout(900); await shot(n); if (n === 'new') { await page.getByRole('button', { name: 'More settings' }).click(); await page.waitForTimeout(300); await shot('new-more') } })
if (want('check')) await part('check', async () => {
  await nav('New film'); await page.locator('.story').fill('Scene 1: A yellow square stands at a door.\nNarrator: Hello and welcome. Nobody had opened it for years, and everybody in the village knew why. As I said, it was a square.\nScene 2: It knocks.\nNarrator: It was at that point in time that it knocked.\nNarrator: So yeah, that\'s it.'); await page.getByRole('button', { name: 'Research and check', exact: true }).click()
  await page.locator('.chk').waitFor(); await page.getByRole('button', { name: 'Cut it' }).nth(0).click(); await page.getByRole('radio', { name: /Nobody drew me/ }).click(); await page.waitForTimeout(400); await shot('check')
  await page.locator('.chk-found').evaluate((e) => { e.scrollTop = 9999; return true }); await page.waitForTimeout(300); await shot('check-end'); await page.getByRole('button', { name: 'Back to the story' }).click()
})
if (want('point', 'script', 'cutting', 'studio', 'export')) {
  const name = film === 'tall' ? 'The dark suit' : film === 'wide' ? 'The man who jumped' : film
  await nav('All films'); await page.locator('.card', { hasText: name }).locator('.card-hit').click()
  await page.locator('.screen iframe[data-on]').waitFor({ timeout: 20000 }); await page.waitForTimeout(Number(process.env.WAIT ?? 3500))
  const mode = async (n: string) => { await page.getByRole('radio', { name: n, exact: true }).click(); await page.waitForTimeout(700) }
  for (let i = 0; i < 2; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(120) }
  await page.waitForTimeout(600)
  if (want('point')) await part('point', async () => {
    await mode('Point and Say'); await shot('point')
    const b = await page.locator('.ps-pins').boundingBox(); await page.mouse.click(b.x + b.width * 0.47, b.y + b.height * 0.6); await page.waitForTimeout(500); await page.locator('.ps-bubble textarea').fill('he should look back once'); await page.waitForTimeout(500); await shot('point-note'); await page.keyboard.press('Enter'); await page.waitForTimeout(400)
    await page.mouse.move(b.x + b.width * 0.55, b.y + b.height * 0.66); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.75, b.y + b.height * 0.8, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(400); await page.locator('.ps-bubble textarea').fill('bigger, and closer to us'); await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Whole film' }).click(); await page.waitForTimeout(200); await page.locator('.ps-own textarea').fill('a little slower everywhere'); await page.keyboard.press('Enter'); await page.waitForTimeout(500); await shot('point-notes')
  })
  if (want('script')) await part('script', async () => {
    await mode('Marked Script'); await shot('script')
    const x = await page.locator('article[data-on] .ms-said .w').nth(1).boundingBox(); const y = await page.locator('article[data-on] .ms-said .w').nth(3).boundingBox(); await page.mouse.move(x.x + 4, x.y + 8); await page.mouse.down(); await page.mouse.move(y.x + y.width - 4, y.y + 8, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(400); await page.locator('textarea.ms-hand').fill('say this almost in a whisper'); await page.keyboard.press('Enter'); await page.waitForTimeout(600); await shot('script-marks')
  })
  if (want('cutting')) await part('cutting', async () => { await mode('Cutting Room'); await page.waitForTimeout(1500); await shot('cutting') })
  if (want('studio')) await part('studio', async () => {
    await mode('Studio'); await page.waitForTimeout(900); await shot('studio')
    for (const t of ['Script', 'Media', 'Layers', 'Audio', 'Assets']) { await page.getByRole('tab', { name: t, exact: true }).click(); await page.waitForTimeout(400); await shot(`studio-${t.toLowerCase()}`) }
    await page.getByRole('tab', { name: 'Layers', exact: true }).click(); await page.locator('.layer-name').first().click(); await page.waitForTimeout(400); await shot('studio-part')
    if (await page.locator('.clip[data-tone="narration"], .clip[data-tone="music"]').count()) { await page.locator('.clip[data-tone="narration"], .clip[data-tone="music"]').first().click(); await page.waitForTimeout(400); await shot('studio-sound') }
  })
  if (want('export')) await part('export', async () => { await page.keyboard.press('Control+e'); await page.waitForTimeout(700); await shot('export') })
}
console.log('errors', errors)
await app.close()
