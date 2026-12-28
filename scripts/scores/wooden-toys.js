// Every car is one stroke. They run evenly until one of them is late, and then they all stumble.
RM.music((m) => {
  m.title('Twenty-two cars').sound('clean')
  m.band({ xyl: 'xylophone', mar: 'marimba', bsn: 'bassoon', piz: 'pizzicato', knock: 'woodblock' })
  const round = ['C5', 'E5', 'G5', 'E5', 'D5', 'F5', 'A5', 'F5']
  for (let i = 0; i < 9; i++) m.note('xyl', 0.1 + i * 0.14, 0.12, round[i % 8], 52 + (i % 4 ? 0 : 12), 0.002)
  m.walk('bsn', 0.1, 0.56, ['C3', 'D3'], 60)
  // The red car.
  m.note('knock', 1.35, 0.05, 'C5', 92, 0.002); m.note('bsn', 1.38, 0.5, 'Ab2', 78, 0.002)
  // The strokes come closer together, slower and lower, and run backwards through the tune.
  let t = 1.95; for (let i = 0; i < 7; i++) { m.note('xyl', t, 0.12, round[(16 - i) % 8], 54 + i * 3, 0.003); t += 0.12 + i * 0.012 }
  m.note('knock', 3.05, 0.05, 'F5', 88, 0.002); m.chord('piz', 3.1, 0.3, ['C3', 'G3', 'Eb4'], 84, 0.002)
  for (let i = 0; i < 12; i++) m.note('mar', 3.55 + i * 0.2, 0.16, ['C5', 'Bb4', 'Ab4', 'G4', 'F4', 'Eb4'][i % 6], 56 + (i % 3 ? 0 : 14), 0.003)
  m.walk('bsn', 3.55, 0.4, ['C3', 'Ab2', 'F2', 'G2', 'C3', 'Ab2'], 68)
  m.chord('piz', 5.95, 0.4, ['C3', 'G3', 'C4', 'E4'], 86, 0.002); m.note('knock', 5.95, 0.05, 'C5', 80, 0.002)
})
