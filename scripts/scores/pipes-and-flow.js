// A pan for every tap, the fullest glass rings lowest. Then the band stops, and one note goes on dripping.
RM.music((m) => {
  m.title('Free trial').sound('clean')
  m.band({ pan: 'steel-drums', bass: 'finger-bass', clar: 'clarinet', shake: { play: 'drums', level: -9 }, drip: 'vibraphone' })
  m.walk('bass', 0.3, 0.32, ['C2', 'G2', 'A2', 'G2', 'F2', 'G2', 'A2', 'B2', 'C3', 'G2', 'E2', 'C2'], 72)
  for (let i = 0; i < 11; i++) m.note('shake', 0.46 + i * 0.32, 0.1, 'shaker', 40)
  m.line('clar', 0.62, 0.32, [[0, 0.5, 'G4'], [0.5, 0.5, 'A4'], [1, 1, 'C5'], [2, 0.5, 'E5'], [2.5, 1.2, 'D5']], 54)
  // The taps open from the middle.
  for (const [t, key] of [[2.09, 'E5'], [2.14, 'C5'], [2.18, 'G4'], [2.24, 'G5'], [2.38, 'C6']]) m.note('pan', t, 0.5, key, 70, 0.002)
  m.run('pan', 2.75, 0.16, ['G4', 'C5', 'E5', 'G5', 'E5', 'C5'], 52, 0.3)
  m.note('bass', 4.1, 0.5, 'C2', 66)
  for (const [t, v] of [[4.65, 62], [5.4, 72], [6.15, 56]]) m.note('drip', t, 0.8, 'Ab5', v, 0.002)
  m.note('bass', 5.78, 1, 'Ab1', 80, 0.002); m.note('clar', 5.85, 0.8, 'Eb4', 46)
})
