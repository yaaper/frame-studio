// A march for a ruler and a pencil. It walks straight on, and then somebody stands in the way.
RM.music((m) => {
  m.title('A straight line').sound('clean')
  m.band({ piz: 'pizzicato', mar: 'marimba', wood: 'woodblock', bsn: 'bassoon', cl: 'clarinet', harp: 'harp' })
  m.run('harp', 0.05, 0.07, ['D4', 'F#4', 'A4', 'D5', 'F#5'], 46, 0.4)
  for (let i = 0; i < 16; i++) { const at = 0.45 + i * 0.235; m.note('piz', at, 0.14, i % 4 === 0 ? 'D3' : i % 4 === 2 ? 'A2' : 'F#3', 62 + i * 2, 0.003); if (i % 2) m.chord('mar', at, 0.12, i < 8 ? ['F#4', 'A4'] : ['G4', 'B4'], 50 + i * 2) }
  m.line('bsn', 0.45, 0.235, [[0, 2, 'D3'], [2, 1, 'E3'], [3, 1, 'F#3'], [4, 3, 'A3'], [8, 2, 'B3'], [10, 1, 'A3'], [11, 1, 'G3'], [12, 3, 'E3']], 70)
  for (const [t, k] of [[1.12, 'G5'], [1.9, 'F5'], [2.42, 'E5'], [2.96, 'D5']]) m.note('wood', t, 0.05, k, 74, 0.002)
  m.note('wood', 3.8, 0.05, 'C6', 80, 0.002)
  m.chord('piz', 4.25, 0.3, ['D2', 'A2', 'Eb3'], 98, 0.002)
  m.line('cl', 4.85, 0.36, [[0, 1, 'A4'], [1, 1, 'D5'], [2, 3, 'F#5']], 62); m.chord('harp', 5.57, 1.1, ['D3', 'A3', 'F#4'], 46)
})
