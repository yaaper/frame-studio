// The same line. A drum that runs, turns, reaches the sea, and then only knows one beat.
RM.music((m) => {
  m.title('The same line').sound('old')
  m.band({ snare: 'drums', bone: 'trombone', low: 'double-bass', horn: 'french-horn', tim: 'timpani' })
  const roll = (from, to, step, v0, v1) => m.pulse('snare', from, to, step, ['stick', 'tap', 'tap', 'stick', 'tap'], v0, v1)
  roll(0.1, 1.85, 0.11, 46, 84); m.line('low', 0.1, 0.44, [[0, 0.9, 'D2'], [1, 0.9, 'D2'], [2, 0.9, 'F2'], [3, 0.9, 'G2']], 74)
  m.line('bone', 0.54, 0.44, [[0, 0.5, 'D3'], [0.5, 0.5, 'F3'], [1, 1, 'A3'], [2, 0.9, 'Bb3']], 66)
  // Blue pushes back, and both run for the coast.
  m.note('tim', 2.3, 0.5, 'A2', 92, 0.002); m.line('horn', 2.3, 0.25, [[0, 1, 'A3'], [1, 1, 'D4'], [2, 1, 'E4'], [3, 3, 'F4']], 68); roll(2.3, 3.85, 0.125, 74, 44)
  // One beat for each year, always the same, each one heavier.
  for (const [i, t] of [4.35, 5.05, 5.75].entries()) { m.chord('bone', t, 0.55, ['D2', 'A2', 'Eb3'], 72 + i * 10, 0.002); m.note('tim', t, 0.6, 'D2', 84 + i * 12, 0.002); m.note('snare', t, 0.1, 'tom-low', 76 + i * 12, 0.002); m.note('low', t, 0.55, 'D1', 80 + i * 10, 0.002) }
  m.note('low', 6.35, 0.6, 'D1', 50)
})
