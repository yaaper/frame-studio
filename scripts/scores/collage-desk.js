// He finished first. A town band that is a little too proud of him.
RM.music((m) => {
  m.title('Eleven miles').sound('old')
  m.band({ tuba: 'tuba', cl: 'clarinet', bjo: 'banjo', dr: 'drums-brushes', tb: 'trombone' })
  for (let i = 0; i < 6; i++) { m.note('tuba', 0.1 + i * 0.46, 0.2, i % 2 ? 'F2' : 'Bb1', 76); m.chord('bjo', 0.33 + i * 0.46, 0.12, ['Bb3', 'D4', 'F4'], 62) }
  m.line('cl', 0.1, 0.23, [[0, 1, 'F5'], [1, 1, 'G5'], [2, 1.6, 'Bb5'], [4, 1, 'A5'], [5, 1, 'G5'], [6, 1.6, 'F5'], [8, 1, 'D5'], [9, 1, 'F5']], 66)
  m.line('tb', 2.6, 0.2, [[0, 1.6, 'F3'], [1.6, 1.4, 'C3']], 84)
  for (let i = 0; i < 6; i++) { m.note('tuba', 3.3 + i * 0.46, 0.2, i % 2 ? 'F2' : 'Bb1', 84); m.chord('bjo', 3.53 + i * 0.46, 0.12, ['Bb3', 'D4', 'F4', 'Ab4'], 68) }
  m.line('cl', 3.3, 0.23, [[0, 1, 'Bb5'], [1, 1, 'D6'], [2, 1, 'C6'], [3, 1, 'Bb5'], [4, 2, 'F5'], [6, 1, 'G5'], [7, 1, 'A5'], [8, 3, 'Bb5']], 72)
})
