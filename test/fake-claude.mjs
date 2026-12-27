#!/usr/bin/env node
// Stands in for Claude Code in tests. Speaks the same stream format and writes real files.
// FAKE_MODE: ok | bad-sound | no-post | broken-once | always-broken | slow | crash | limit | outside | no-hook | never-hook
import fs from 'node:fs'
import path from 'node:path'
const args = process.argv.slice(2)
const mode = process.env.FAKE_MODE ?? 'ok'
if (args[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit() }
if (args[0] === '--help') { console.log('--restricted --output-format --plugin-dir --tools --permission-prompts'); process.exit() }
if (args[0] === 'auth') { console.log(JSON.stringify({ loggedIn: true, subscriptionType: 'test' })); process.exit() }
const prompt = fs.readFileSync(0, 'utf8')
const session = args.includes('--resume') ? args[args.indexOf('--resume') + 1] : 'fake-session'
if (fs.existsSync('../logs')) fs.appendFileSync(path.join(process.cwd(), '../logs/fake-calls.jsonl'), `${JSON.stringify({ args, prompt, env: Object.keys(process.env).filter((k) => /CLAUDE/.test(k)) })}\n`)
const out = (m) => process.stdout.write(`${JSON.stringify({ session_id: session, ...m })}\n`)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let n = 0
async function write(file, text) {
  const id = `t${++n}`
  const full = path.resolve(process.cwd(), file)
  out({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id, name: 'Write' } } })
  out({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: `{"file_path": ${JSON.stringify(full)}, "content": "` } } })
  await wait(mode === 'slow' ? 700 : 30)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, text)
  out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Write', input: { file_path: full } }] } })
  out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: false }] } })
}
const finish = (text, ok = true) => { out({ type: 'result', subtype: ok ? 'success' : 'error_during_execution', is_error: !ok, result: text, permission_denials: [] }); process.exit(ok ? 0 : 1) }
export const scene = (id, seconds, color, broken) => [`<style>/* ${/The voice is recorded/.test(prompt) ? 'spoken' : 'silent'} */.frame{background:${color}}h1{position:absolute;left:120px;top:700px;font:700 150px "Reel Wide";color:#fff;margin:0}.b{position:absolute;left:120px;top:1100px;width:200px;height:200px;background:#f7c548}</style><div class="frame" data-scene="${id}"><h1 data-el="word">Hello</h1><div class="b" data-el="square"></div></div><script>RM.scene('${id}', (s) => { ${broken ? 'nope.nope()' : ''}; s.hit('square stops', ${seconds - 0.2}); s.tl.set('.b', { opacity: 1 }, s.said('voice', { or: 0 })); s.tl.fromTo('.b', { x: 0 }, { x: 600, duration: ${seconds - 0.2}, ease: 'sine.inOut' }, 0) })</script>`,
  JSON.stringify({ id, duration: seconds, elements: [{ id: 'word', name: 'The word', type: 'text' }, { id: 'square', name: 'Square', type: 'shape' }] })]
// One colour for everything drawn in one run, another one in the next.
const run = Math.floor(Date.now() / 1000)
const colors = ['#24443c', '#6b2f2a', '#2b3a67', '#4d3b5e']
async function draw(id, seconds, broken) { const [h, j] = scene(id, seconds, colors[(Number(id.slice(6)) + run) % 4], broken); await write(`scenes/${id}/scene.html`, h); await write(`scenes/${id}/scene.json`, j) }

out({ type: 'system', subtype: 'init' })
if (mode === 'limit') { out({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } }); finish('usage limit reached', false) }
const hook = { kind: 'contradiction', picture: 'A square where no square should be', line: 'This is what the voice says', question: 'Why is it there?', answered: 'scene-003' }
if (/“hook” is missing/.test(prompt) && /cannot use this plan yet/.test(prompt)) {
  if (mode === 'no-hook') await write('creative-direction.json', JSON.stringify({ ...JSON.parse(fs.readFileSync('creative-direction.json', 'utf8')), hook }))
  finish('A square crosses the frame.')
}
const post = { title: 'A square went for a walk', description: 'A yellow square crosses an empty frame.', tags: ['#square', 'short film', 'yellow'], question: 'Where would you have gone?' }
if (/cannot use this plan yet/.test(prompt)) {
  if (/recent film|ends like/.test(prompt)) {
    const [d, b] = ['creative-direction.json', 'storyboard.json'].map((f) => JSON.parse(fs.readFileSync(f, 'utf8')))
    if (!/stubborn/i.test(fs.readFileSync('../project.json', 'utf8'))) {
      await write('creative-direction.json', JSON.stringify({ ...d, title: 'Yellow, on foot', hook: { ...d.hook, kind: 'missing thing', line: 'Something yellow is gone' }, arc: { kind: 'search', ending: 'open' } }))
      await write('storyboard.json', JSON.stringify({ ...b, title: 'Yellow, on foot' }))
    }
  }
  if (/publish\.json is missing/.test(prompt)) await write('publish.json', JSON.stringify(post))
  finish('A square crosses the frame.')
}
const music = `// One bass and a bell. The bell belongs to the square.
RM.music((m) => {
  m.title('A square goes for a walk')
  m.band({ bass: 'upright-bass', bell: { play: 'vibraphone', level: -2 } })
  m.scenes.forEach((s, i) => { m.walk('bass', s.at, 0.4, ['D2', i % 2 ? 'F2' : 'A2', null, 'E2'].slice(0, 2 + i), 80); m.note('bell', s.at + 0.2 + i * 0.1, 0.6, ['A5', 'G5', 'D5'][i % 3], 60, 0.002) })
})`
const sounds = `RM.sounds((f) => {
  f.bed('the empty frame hums', 0, f.seconds, f.hum(2, [[110, 1], [164, 0.4]]), { db: -40 })
  for (const s of f.scenes) f.put('the square stops', f.hit(s.id, 'square stops'), f.mix(f.take('wood-heavy'), f.gain(f.thump(120, 60, 0.05), 0.4)), { db: -14, pan: 0.3 })
})`
if (/THIS STEP: the music/.test(prompt)) { await write('music.js', mode === 'bad-sound' ? "RM.music((m) => { m.band({ a: 'kazoo' }) })" : music.replace('for a walk', /slower/.test(prompt) ? 'slowly' : 'for a walk')); finish('One bass follows the square.') }
if (/THIS STEP: the sounds/.test(prompt)) { await write('sounds.js', mode === 'bad-sound' ? "RM.sounds((f) => { f.put('x', 1, f.take('trumpets')) })" : sounds); finish('The square is made of wood.') }
if (/^The app played music\.js/.test(prompt)) { await write('music.js', music); finish('Fixed.') }
if (/^The app played sounds\.js/.test(prompt)) { if (!/no recording called/.test(prompt) || !fs.existsSync('../logs/deaf')) await write('sounds.js', sounds); finish('Fixed.') }
if (/^(You work inside .*)?Write publish\.json/.test(prompt)) {
  if (mode !== 'no-post') await write('publish.json', JSON.stringify({ ...post, title: 'The square that left' }))
  finish('New words are ready.')
}
if (/THIS STEP: story and storyboard only/.test(prompt)) {
  await write('creative-direction.json', JSON.stringify({ title: 'Test film', logline: 'A square crosses the frame.', format: { odd: true }, palette: { a: '#fff' }, cast: {}, arc: { kind: 'reversal', ending: 'answer' }, ...(/no-hook|never-hook/.test(mode) ? {} : { hook }) }))
  await write('storyboard.json', JSON.stringify({ title: 'Test film', scenes: [1, 2, 3].map((k) => ({ id: `scene-00${k}`, name: `Part ${k}`, narration: /Narration: Yes/.test(prompt) ? `This is what the voice says in part ${k}, and no more.` : '', description: `Part ${k} of the test`, duration: k + 1, transition: { type: k === 2 ? 'crossfade' : 'cut', duration: 0 }, captions: k === 2 ? [{ text: 'A caption', at: 0.2, duration: 1 }] : [] })) }))
  if (mode !== 'no-post') await write('publish.json', JSON.stringify(post))
  if (/4\. pictures\.json/.test(prompt)) await write('pictures.json', JSON.stringify({ pictures: [['clerk', 'person'], ['yard', 'place'], ['wrong', 'thing']].map(([id, kind]) => ({ id, kind, name: `The ${id}`, prompt: `A plain drawing of the ${id} of this film.`, scenes: ['scene-001'] })) }))
  finish('A **square** crosses the frame.\n- Three scenes.')
}
if (/Which square/.test(prompt) && !/The answer: /.test(prompt)) {
  await write('question.json', JSON.stringify({ text: 'Which square do you mean?', options: ['The yellow one', 'The blue one'] }))
  finish('')
}
if (/Reach too far/.test(prompt)) for (const id of ['scene-001', 'scene-002', 'scene-003']) await draw(id, 3, false).catch(() => {})
if (/New words for the voice/.test(prompt)) {
  const b = JSON.parse(fs.readFileSync('storyboard.json', 'utf8'))
  b.scenes[1].narration = 'Now it says something else.'
  await write('storyboard.json', JSON.stringify(b))
  finish('The voice says something new.')
}
if (/Write study\.json|cannot use study\.json yet/.test(prompt)) {
  const again = /cannot use study\.json yet/.test(prompt)
  const web = args.includes('WebSearch') && args.includes('--allowedTools') && /WebSearch/.test(args[args.indexOf('--tools') + 1])
  if (web && !again) { out({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'w1', name: 'WebSearch', input: { query: 'yellow square mystery' } }] } }); out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'w1', is_error: false }] } }) }
  if (/a slow check/.test(prompt)) await wait(20000)
  const script = /FINISHED SCRIPT/.test(prompt) || (again && JSON.parse(fs.readFileSync('study.json', 'utf8')).script === '')
  const own = 'Scene 1: A yellow square stands in an empty frame.\nNarrator: Hello and welcome. Nobody drew me, and still I am here in this frame today.\nScene 2: It knocks on the edge of the picture.\nNarrator: Something knocked back.'
  await write('study.json', JSON.stringify({
    script: script ? '' : own, strongest: 'Something knocks back from outside the picture',
    opening: { ok: false, says: 'It starts with a greeting, and the knock comes too late.' }, middle: { ok: false, says: 'One sentence says what the picture shows.' }, ending: { ok: true, says: 'It ends on the knock and stops there.' },
    first: { quote: script && !again ? 'words that are not there' : 'Hello and welcome.', keep: false },
    hooks: [['Something knocked back.', 'A square with its ear at the edge'], ['Nobody drew me.', 'An empty frame with one yellow square'], ['There is somebody outside this picture.', 'A crack in the frame']].map(([line, picture]) => ({ line, picture, why: 'Who is there?' })),
    fixes: script ? [{ part: 'middle', quote: ' As I said, it was a square.', instead: '', why: 'said twice' }, { part: 'middle', quote: 'It was at that point in time that it knocked.', instead: 'It knocked.', why: 'shorter' }, { part: 'ending', quote: "So yeah, that's it.", instead: '', why: 'nothing comes after the payoff' }] : [],
    loop: 'The knock at the end is the first sound of the film', searches: ['yellow square mystery', 'who knocked'], titles: ['The Yellow Square Mystery', 'Something Knocked Back'], told: `Films about squares show corners.`, gap: 'Who is outside.',
    facts: [{ says: 'Squares have four corners', state: 'confirmed', note: 'An encyclopedia says so.', source: 'https://example.org/square' }, { says: 'This one is the oldest', state: 'confirmed', note: 'Claimed without a page.', source: '' }]
  }))
  finish('DONE')
}
if (/Write \d+ ideas into ideas\.json/.test(prompt)) { await write('ideas.json', JSON.stringify({ ideas: [1, 2, 3, 4, 5].map((k) => ({ title: `Idea ${k}`, hook: `A lamp burns in an empty lighthouse, night ${k}.`, story: `A keeper finds the lamp burning on night ${k}, though nobody has climbed the stairs. She waits behind the door and sees her own brother.` })) })); finish('DONE') }
if (/Now draw the film|You draw these|does not work yet|Draw scene-|Add a new scene|and said:|person said:/.test(prompt)) {
  const jobs = /Now draw the film|You draw these/.test(prompt) ? [...prompt.matchAll(/^- (scene-\d{3}) “[^”]*”: ([\d.]+) s/gm)].map((m) => [m[1], Number(m[2])]) : (() => { const id = /scene-\d{3}/.exec(prompt)[0]; const f = `scenes/${id}/scene.json`; const len = /([\d.]+) s\b/.exec(prompt); const anew = /again from nothing, ([\d.]+) s long/.exec(prompt); return [[id, anew ? Number(anew[1]) : fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).duration : Number(len?.[1] ?? 3)]] })()
  // “Break it” stays broken through every repair of that request.
  const flag = path.join(process.cwd(), '../logs/stuck')
  if (/Break it/.test(prompt)) fs.writeFileSync(flag, ''); else if (!/does not work yet/.test(prompt)) fs.rmSync(flag, { force: true })
  const stuck = fs.existsSync(flag)
  let k = 0
  for (const [id, s] of jobs) {
    // One of the hands that draw at the same time breaks off, once.
    if (mode === 'crash' && id === 'scene-003' && !fs.existsSync('../logs/crashed')) { fs.writeFileSync('../logs/crashed', ''); console.error('lost connection'); process.exit(1) }
    const first = !/does not work yet/.test(prompt)
    await draw(id, s, stuck ? true : mode === 'always-broken' ? id === 'scene-001' : mode === 'broken-once' && first && k === 0)
    k++
  }
  finish('Drawn.')
}
await wait(100)
finish('Looks good.')
