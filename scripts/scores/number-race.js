// Three runners. Toms that never stop, a tuba for the one who comes from behind, and brass when the shutter falls.
RM.music((m) => {
  m.title('Head start').sound('clean')
  m.band({ kit: 'drums', tk: { play: 'taiko', level: -2 }, tuba: 'tuba', tpt: 'muted-trumpet', br: 'brass', clap: { play: 'drums', level: -4 } })
  // The start: one stroke, and off.
  m.note('tk', 0.12, 0.4, 'D2', 96, 0.002); m.note('kit', 0.12, 0.1, 'block-high', 88, 0.002)
  // Two sprinters: short even steps, high up, never quite the same foot.
  const feet = ['stick', 'tap', 'stick', 'stick', 'tap', 'stick', 'slap', 'stick', 'tap', 'block-low', 'stick']
  for (let i = 0; i < 20; i++) if (i % 7 !== 5) m.note('clap', 0.3 + i * 0.233, 0.1, feet[(i * 4) % 11], 40 + i + (i % 3 ? 0 : 7), 0.004)
  // The gallop: three strokes and a breath, closer together the faster it gets. Every third stride throws one stroke away.
  let t = 0.42; let step = 0.4; let n = 0
  const drum = ['tom-low', 'tom-mid', 'tom-low', 'tom-high', 'tom-mid']
  while (t < 5.05) { const v = 50 + (t / 5) * 34; m.note('kit', t, 0.1, 'tom-low', v, 0.003); if (n % 3 !== 2) m.note('kit', t + step * 0.24, 0.1, drum[n % 5], v - 8, 0.003); if (n % 4 !== 3) m.note('kit', t + step * 0.48, 0.1, drum[(n * 2 + 1) % 5], v - 3, 0.003); t += step; step = Math.max(0.27, step * 0.965); n++ }
  m.line('tuba', 0.42, 0.4, [[0, 0.8, 'D2'], [2, 0.8, 'F2'], [4, 0.8, 'D2'], [6, 0.8, 'G2'], [8, 0.8, 'Ab2'], [9, 0.8, 'A2'], [10, 0.8, 'Bb2'], [11, 0.7, 'B2']], 74)
  m.line('tpt', 2.02, 0.4, [[0, 0.4, 'A4'], [0.5, 0.4, 'A4'], [1, 0.8, 'D5'], [3, 0.4, 'A4'], [3.5, 0.4, 'C5'], [4, 0.8, 'E5'], [6, 0.4, 'E5'], [6.5, 0.4, 'F5'], [7, 0.8, 'G5']], 58)
  // The finish camera: everything runs up to the line.
  m.pulse('kit', 5.15, 6.03, 0.0675, ['tom-low', 'tom-low', 'tom-mid', 'tom-low', 'tom-high', 'tom-mid', 'tom-mid', 'tom-high', 'tom-low', 'tom-high', 'tom-high', 'slap', 'tom-high'], 58, 100); m.run('tuba', 5.15, 0.11, ['D2', 'E2', 'F2', 'G2', 'A2', 'Bb2', 'C3', 'C#3'], 82, 0.1)
  // The photograph.
  m.chord('br', 6.09, 0.75, ['D3', 'A3', 'D4', 'F#4', 'A4'], 96, 0.002); m.note('kit', 6.09, 0.6, 'crash', 78, 0.002); m.note('tk', 6.09, 0.6, 'D2', 100, 0.002)
  for (const [i, k] of ['A5', 'F#5', 'D5'].entries()) m.note('tpt', 6.21 + i * 0.13, 0.12, k, 66)
})
