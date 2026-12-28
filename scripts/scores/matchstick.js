// Otto thinks in tuba. The idea is brass, and the thimble of water comes on tiptoe.
RM.music((m) => {
  m.title('One bright idea').sound('old')
  m.band({ tuba: 'tuba', banjo: 'banjo', clar: 'clarinet', brass: 'brass', bells: 'glockenspiel', piz: 'pizzicato', kit: 'drums' })
  m.walk('tuba', 0.1, 0.46, ['F2', 'C2', 'F2', 'C2', 'Bb1'], 70)
  for (const t of [0.33, 0.79, 1.71, 2.17]) m.chord('banjo', t, 0.12, ['A3', 'C4', 'F4'], 52)
  m.line('clar', 0.1, 0.23, [[0, 1, 'F4'], [1, 0.8, 'Ab4'], [2, 1.6, 'G4'], [7, 0.8, 'Bb4'], [8, 1.6, 'Ab4']], 56, 0.6)
  m.note('kit', 1.24, 0.05, 'block-high', 86, 0.002)
  // Everybody stops. Something ticks in his head.
  m.note('clar', 2.65, 0.5, 'E5', 66, 0.002); m.pulse('kit', 2.88, 3.4, 0.09, ['block-low'], 26, 84)
  m.chord('brass', 3.45, 0.9, ['F3', 'A3', 'C4', 'F4', 'A4'], 94, 0.002); m.note('tuba', 3.45, 0.8, 'F1', 92, 0.002); m.note('kit', 3.45, 1.2, 'crash', 74, 0.002)
  m.run('bells', 3.5, 0.06, ['F5', 'A5', 'C6', 'F6', 'A6', 'C7'], 66, 0.3)
  // Bert knows how this ends.
  m.run('piz', 4.95, 0.13, ['C4', 'B3', 'Bb3', 'A3', 'Ab3'], 60, 0.1)
  m.note('clar', 5.62, 0.55, 'G4', 64, 0.003); m.note('tuba', 6.05, 0.4, 'C2', 78, 0.002); m.chord('banjo', 6.05, 0.4, ['E3', 'Bb3', 'C4'], 60, 0.002)
})
